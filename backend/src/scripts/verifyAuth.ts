import assert from 'node:assert/strict';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import app from '../app';
import { connectDatabase, disconnectDatabase } from '../config/database';
import { env } from '../config/env';
import {
  Business,
  BusinessStaff,
  RefreshToken,
  User,
  syncAllModelIndexes,
} from '../models';

interface JsonApiResponse {
  status: number;
  headers: Headers;
  body: Record<string, unknown>;
}

const requestJson = async (
  baseUrl: string,
  path: string,
  options: {
    method?: string;
    body?: unknown;
    token?: string;
    cookie?: string;
  } = {}
): Promise<JsonApiResponse> => {
  const headers: Record<string, string> = {};
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (options.token) {
    headers.Authorization = `Bearer ${options.token}`;
  }
  if (options.cookie) {
    headers.Cookie = options.cookie;
  }

  const response = await fetch(`${baseUrl}${path}`, {
    method: options.method ?? 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });

  const body = (await response.json()) as Record<string, unknown>;
  return {
    status: response.status,
    headers: response.headers,
    body,
  };
};

const extractRefreshCookie = (headers: Headers): string => {
  const setCookie = headers.get('set-cookie');
  assert.ok(setCookie, 'Expected Set-Cookie header on auth response');
  assert.ok(setCookie.includes('HttpOnly'), 'Refresh cookie must be HttpOnly');
  const pair = setCookie.split(';')[0];
  assert.ok(pair.startsWith('ql_refresh_token='), 'Expected ql_refresh_token cookie');
  return pair;
};

const runAuthVerification = async (): Promise<void> => {
  await connectDatabase();
  await syncAllModelIndexes();

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address() as AddressInfo;
  const baseUrl = `http://127.0.0.1:${address.port}/api`;

  const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const createdUserIds: mongoose.Types.ObjectId[] = [];
  const createdBusinessIds: mongoose.Types.ObjectId[] = [];
  const createdStaffIds: mongoose.Types.ObjectId[] = [];

  try {
    // 1. Reject invalid registration input
    const badReg = await requestJson(baseUrl, '/auth/register', {
      method: 'POST',
      body: { name: 'A', email: 'not-an-email', password: '123', role: 'CUSTOMER' },
    });
    assert.equal(badReg.status, 400);
    assert.equal((badReg.body.error as { code: string }).code, 'VALIDATION_ERROR');
    console.log('[verify:auth] PASS: Invalid registration rejected (400 VALIDATION_ERROR).');

    // 2. Register Admin A, Admin B, Staff A, Customer C
    const adminAEmail = `auth-admin-a-${suffix}@queueless.test`;
    const adminBEmail = `auth-admin-b-${suffix}@queueless.test`;
    const staffAEmail = `auth-staff-a-${suffix}@queueless.test`;
    const customerEmail = `auth-cust-${suffix}@queueless.test`;
    const password = 'Password123!';

    const regAdminA = await requestJson(baseUrl, '/auth/register', {
      method: 'POST',
      body: { name: 'Admin A', email: adminAEmail, password, role: 'ADMIN' },
    });
    assert.equal(regAdminA.status, 201);
    const adminAData = regAdminA.body.data as {
      user: { id: string; role: string; password?: string };
      accessToken: string;
    };
    assert.equal(adminAData.user.role, 'ADMIN');
    assert.equal(adminAData.user.password, undefined, 'Password hash must never be returned');
    extractRefreshCookie(regAdminA.headers);
    createdUserIds.push(new mongoose.Types.ObjectId(adminAData.user.id));

    const regAdminB = await requestJson(baseUrl, '/auth/register', {
      method: 'POST',
      body: { name: 'Admin B', email: adminBEmail, password, role: 'ADMIN' },
    });
    assert.equal(regAdminB.status, 201);
    const adminBData = regAdminB.body.data as { user: { id: string }; accessToken: string };
    createdUserIds.push(new mongoose.Types.ObjectId(adminBData.user.id));

    const regStaffA = await requestJson(baseUrl, '/auth/register', {
      method: 'POST',
      body: { name: 'Staff A', email: staffAEmail, password, role: 'STAFF' },
    });
    assert.equal(regStaffA.status, 201);
    const staffAData = regStaffA.body.data as { user: { id: string }; accessToken: string };
    createdUserIds.push(new mongoose.Types.ObjectId(staffAData.user.id));

    const regCust = await requestJson(baseUrl, '/auth/register', {
      method: 'POST',
      body: { name: 'Customer C', email: customerEmail, password, role: 'CUSTOMER' },
    });
    assert.equal(regCust.status, 201);
    const custData = regCust.body.data as { user: { id: string }; accessToken: string };
    createdUserIds.push(new mongoose.Types.ObjectId(custData.user.id));
    console.log('[verify:auth] PASS: Registered ADMIN, STAFF, and CUSTOMER with HttpOnly cookies.');

    // 3. Duplicate registration rejected
    const dupReg = await requestJson(baseUrl, '/auth/register', {
      method: 'POST',
      body: { name: 'Dup User', email: customerEmail.toUpperCase(), password, role: 'CUSTOMER' },
    });
    assert.equal(dupReg.status, 409);
    assert.equal((dupReg.body.error as { code: string }).code, 'EMAIL_ALREADY_EXISTS');
    console.log('[verify:auth] PASS: Duplicate email registration rejected (409 EMAIL_ALREADY_EXISTS).');

    // 4. Valid login + rate limit headers check
    const validLogin = await requestJson(baseUrl, '/auth/login', {
      method: 'POST',
      body: { email: customerEmail, password },
    });
    assert.equal(validLogin.status, 200);
    assert.ok(
      validLogin.headers.get('ratelimit') ?? validLogin.headers.get('ratelimit-limit'),
      'Expected RateLimit header on /auth/login'
    );
    const loginData = validLogin.body.data as {
      user: { id: string; password?: string };
      accessToken: string;
    };
    assert.equal(loginData.user.password, undefined);
    const custCookie = extractRefreshCookie(validLogin.headers);
    console.log('[verify:auth] PASS: Valid login succeeded with JWT + HttpOnly cookie + rate-limit header.');

    // 5. Invalid password rejected
    const badLogin = await requestJson(baseUrl, '/auth/login', {
      method: 'POST',
      body: { email: customerEmail, password: 'WrongPassword999' },
    });
    assert.equal(badLogin.status, 401);
    assert.equal((badLogin.body.error as { code: string }).code, 'INVALID_CREDENTIALS');
    console.log('[verify:auth] PASS: Invalid password rejected (401 INVALID_CREDENTIALS).');

    // 6. Missing JWT rejected
    const missingJwt = await requestJson(baseUrl, '/auth/me');
    assert.equal(missingJwt.status, 401);
    assert.equal((missingJwt.body.error as { code: string }).code, 'UNAUTHENTICATED');
    console.log('[verify:auth] PASS: Missing JWT rejected (401 UNAUTHENTICATED).');

    // 7. Expired JWT rejected
    const expiredJwt = jwt.sign(
      { sub: custData.user.id, email: customerEmail, role: 'CUSTOMER', jti: 'expired-test' },
      env.jwtAccessSecret,
      { algorithm: 'HS256', expiresIn: -10 }
    );
    const expiredRes = await requestJson(baseUrl, '/auth/me', { token: expiredJwt });
    assert.equal(expiredRes.status, 401);
    assert.equal((expiredRes.body.error as { code: string }).code, 'TOKEN_EXPIRED');
    console.log('[verify:auth] PASS: Expired JWT rejected (401 TOKEN_EXPIRED).');

    // 8. Role-based authorization checks
    const custAdminAttempt = await requestJson(baseUrl, '/auth/admin-only', {
      token: custData.accessToken,
    });
    assert.equal(custAdminAttempt.status, 403);
    assert.equal((custAdminAttempt.body.error as { code: string }).code, 'FORBIDDEN');

    const staffAdminAttempt = await requestJson(baseUrl, '/auth/admin-only', {
      token: staffAData.accessToken,
    });
    assert.equal(staffAdminAttempt.status, 403);

    const adminAllowed = await requestJson(baseUrl, '/auth/admin-only', {
      token: adminAData.accessToken,
    });
    assert.equal(adminAllowed.status, 200);
    console.log('[verify:auth] PASS: Role-based middleware enforced (CUSTOMER/STAFF 403, ADMIN 200).');

    // 9. Business-level authorization & cross-business prevention
    const bizA = await Business.create({
      name: `Auth Business A ${suffix}`,
      address: '10 Alpha Street',
      ownerId: adminAData.user.id,
    });
    const bizB = await Business.create({
      name: `Auth Business B ${suffix}`,
      address: '20 Beta Street',
      ownerId: adminBData.user.id,
    });
    createdBusinessIds.push(
      bizA._id as mongoose.Types.ObjectId,
      bizB._id as mongoose.Types.ObjectId
    );

    const staffAssign = await BusinessStaff.create({
      businessId: bizA._id,
      userId: staffAData.user.id,
      assignedQueues: [],
    });
    createdStaffIds.push(staffAssign._id as mongoose.Types.ObjectId);

    const adminAOwnBiz = await requestJson(baseUrl, `/auth/businesses/${String(bizA._id)}/access`, {
      token: adminAData.accessToken,
    });
    assert.equal(adminAOwnBiz.status, 200);

    const staffAOwnBiz = await requestJson(baseUrl, `/auth/businesses/${String(bizA._id)}/access`, {
      token: staffAData.accessToken,
    });
    assert.equal(staffAOwnBiz.status, 200);

    const adminACrossBiz = await requestJson(baseUrl, `/auth/businesses/${String(bizB._id)}/access`, {
      token: adminAData.accessToken,
    });
    assert.equal(adminACrossBiz.status, 403);
    assert.equal(
      (adminACrossBiz.body.error as { code: string }).code,
      'CROSS_BUSINESS_FORBIDDEN'
    );

    const staffACrossBiz = await requestJson(baseUrl, `/auth/businesses/${String(bizB._id)}/access`, {
      token: staffAData.accessToken,
    });
    assert.equal(staffACrossBiz.status, 403);
    assert.equal(
      (staffACrossBiz.body.error as { code: string }).code,
      'CROSS_BUSINESS_FORBIDDEN'
    );

    const custOnBiz = await requestJson(baseUrl, `/auth/businesses/${String(bizA._id)}/access`, {
      token: custData.accessToken,
    });
    assert.equal(custOnBiz.status, 403);
    console.log('[verify:auth] PASS: Cross-business access blocked for ADMIN, STAFF, and CUSTOMER.');

    // 10. Current user profile (/me) includes memberships
    const adminMe = await requestJson(baseUrl, '/auth/me', { token: adminAData.accessToken });
    assert.equal(adminMe.status, 200);
    const adminMeData = adminMe.body.data as {
      memberships: { ownedBusinessIds: string[] };
    };
    assert.ok(adminMeData.memberships.ownedBusinessIds.includes(String(bizA._id)));
    console.log('[verify:auth] PASS: GET /api/auth/me returned profile & business memberships.');

    // 11. Refresh rotation & reuse detection + Logout
    const refreshed = await requestJson(baseUrl, '/auth/refresh', {
      method: 'POST',
      cookie: custCookie,
    });
    assert.equal(refreshed.status, 200);
    const rotatedCookie = extractRefreshCookie(refreshed.headers);
    assert.notEqual(rotatedCookie, custCookie, 'Refresh token should rotate on each refresh');

    const reuseAttempt = await requestJson(baseUrl, '/auth/refresh', {
      method: 'POST',
      cookie: custCookie,
    });
    assert.equal(reuseAttempt.status, 401);
    assert.equal((reuseAttempt.body.error as { code: string }).code, 'SESSION_REVOKED');

    // Fresh login then logout
    const freshLogin = await requestJson(baseUrl, '/auth/login', {
      method: 'POST',
      body: { email: customerEmail, password },
    });
    const activeCookie = extractRefreshCookie(freshLogin.headers);
    const logoutRes = await requestJson(baseUrl, '/auth/logout', {
      method: 'POST',
      cookie: activeCookie,
    });
    assert.equal(logoutRes.status, 200);

    const postLogoutRefresh = await requestJson(baseUrl, '/auth/refresh', {
      method: 'POST',
      cookie: activeCookie,
    });
    assert.equal(postLogoutRefresh.status, 401);
    console.log('[verify:auth] PASS: Refresh rotation, reuse revocation, and logout verified.');

    console.log('[verify:auth] ALL STAGE 4 AUTH & AUTHORIZATION CHECKS PASSED.');
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    const cleanupTasks: Promise<unknown>[] = [];
    if (createdUserIds.length > 0) {
      cleanupTasks.push(RefreshToken.deleteMany({ userId: { $in: createdUserIds } }));
      cleanupTasks.push(User.deleteMany({ _id: { $in: createdUserIds } }));
    }
    if (createdStaffIds.length > 0) {
      cleanupTasks.push(BusinessStaff.deleteMany({ _id: { $in: createdStaffIds } }));
    }
    if (createdBusinessIds.length > 0) {
      cleanupTasks.push(Business.deleteMany({ _id: { $in: createdBusinessIds } }));
    }
    await Promise.all(cleanupTasks);
    await disconnectDatabase();
  }
};

runAuthVerification().catch((err) => {
  console.error('[verify:auth] FAILED:', err);
  process.exit(1);
});
