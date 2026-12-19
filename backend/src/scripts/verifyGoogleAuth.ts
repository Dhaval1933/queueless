import assert from 'node:assert/strict';
import { connectDatabase, disconnectDatabase } from '../config/database';
import { env } from '../config/env';
import { AppError } from '../middleware/errorHandler';
import { RefreshToken, User, syncAllModelIndexes } from '../models';
import { authService, type GoogleTokenPayload } from '../services/auth.service';

async function run() {
  const runId = `gauth_${Date.now()}`;
  const googleEmail = `${runId}.new@example.com`;
  const googleSub = `sub_${runId}_new`;
  const localEmail = `${runId}.local@example.com`;
  const localSub = `sub_${runId}_local`;

  const createdUserIds: string[] = [];
  const originalClientId = env.googleClientId;

  await connectDatabase();
  try {
    await syncAllModelIndexes();

    // 1. Missing GOOGLE_CLIENT_ID -> 503 GOOGLE_AUTH_NOT_CONFIGURED
    env.googleClientId = '';
    await assert.rejects(
      () => authService.authenticateWithGoogle({ credential: 'x'.repeat(30), role: 'CUSTOMER' }),
      (err: unknown) => {
        assert.ok(err instanceof AppError);
        assert.equal(err.statusCode, 503);
        assert.equal(err.code, 'GOOGLE_AUTH_NOT_CONFIGURED');
        return true;
      }
    );
    console.log('PASS 1: Missing GOOGLE_CLIENT_ID returns 503 GOOGLE_AUTH_NOT_CONFIGURED');

    // 2. Invalid Google credential -> 401 INVALID_GOOGLE_TOKEN
    env.googleClientId = 'test-client-id.apps.googleusercontent.com';
    await assert.rejects(
      () =>
        authService.authenticateWithGoogle(
          { credential: 'invalid.google.idtoken.value' },
          async () => {
            throw new Error('Wrong number of segments in token');
          }
        ),
      (err: unknown) => {
        assert.ok(err instanceof AppError);
        assert.equal(err.statusCode, 401);
        assert.equal(err.code, 'INVALID_GOOGLE_TOKEN');
        return true;
      }
    );
    console.log('PASS 2: Invalid Google credential returns 401 INVALID_GOOGLE_TOKEN');

    // 3. Unverified Google email -> 401 GOOGLE_EMAIL_UNVERIFIED
    await assert.rejects(
      () =>
        authService.authenticateWithGoogle(
          { credential: 'valid.shape.token.value.here' },
          async (): Promise<GoogleTokenPayload> => ({
            sub: `unverified_${runId}`,
            email: `unverified.${runId}@example.com`,
            emailVerified: false,
            name: 'Unverified User',
          })
        ),
      (err: unknown) => {
        assert.ok(err instanceof AppError);
        assert.equal(err.statusCode, 401);
        assert.equal(err.code, 'GOOGLE_EMAIL_UNVERIFIED');
        return true;
      }
    );
    console.log('PASS 3: Unverified Google email returns 401 GOOGLE_EMAIL_UNVERIFIED');

    // 4. Verified Google token creates new user with requested role and no password
    const createdSession = await authService.authenticateWithGoogle(
      { credential: 'mock.verified.google.token.1', role: 'ADMIN' },
      async (): Promise<GoogleTokenPayload> => ({
        sub: googleSub,
        email: googleEmail,
        emailVerified: true,
        name: 'Google Admin Tester',
        picture: 'https://example.com/avatar.png',
      })
    );
    createdUserIds.push(createdSession.user.id);

    assert.equal(createdSession.isNewUser, true);
    assert.equal(createdSession.user.email, googleEmail);
    assert.equal(createdSession.user.role, 'ADMIN');
    assert.equal(createdSession.user.authProvider, 'google');
    assert.equal(createdSession.user.avatarUrl, 'https://example.com/avatar.png');
    assert.ok(createdSession.accessToken.length > 20);
    assert.ok(createdSession.refreshToken.length > 20);

    const dbUser = await User.findById(createdSession.user.id).select('+password').exec();
    assert.ok(dbUser);
    assert.equal(dbUser.googleId, googleSub);
    assert.equal(dbUser.password, undefined);
    console.log('PASS 4: Verified Google token creates new Google-only user with JWT & refresh token');

    // 5. Subsequent sign-in logs in existing user and preserves original role
    const repeatSession = await authService.authenticateWithGoogle(
      { credential: 'mock.verified.google.token.2', role: 'CUSTOMER' },
      async (): Promise<GoogleTokenPayload> => ({
        sub: googleSub,
        email: googleEmail,
        emailVerified: true,
        name: 'Google Admin Tester',
      })
    );
    assert.equal(repeatSession.isNewUser, false);
    assert.equal(repeatSession.user.id, createdSession.user.id);
    assert.equal(repeatSession.user.role, 'ADMIN');
    console.log('PASS 5: Repeat Google sign-in reuses account and preserves existing role');

    // 6. Password login on Google-only account -> 401 GOOGLE_AUTH_ONLY
    await assert.rejects(
      () => authService.login({ email: googleEmail, password: 'SomePassword123' }),
      (err: unknown) => {
        assert.ok(err instanceof AppError);
        assert.equal(err.statusCode, 401);
        assert.equal(err.code, 'GOOGLE_AUTH_ONLY');
        return true;
      }
    );
    console.log('PASS 6: Password login on Google-only account returns 401 GOOGLE_AUTH_ONLY');

    // 7. Existing local user links Google ID on matching verified email without changing role
    const localSession = await authService.register({
      name: 'Local Staff User',
      email: localEmail,
      password: 'Password123!',
      role: 'STAFF',
    });
    createdUserIds.push(localSession.user.id);

    const linkedSession = await authService.authenticateWithGoogle(
      { credential: 'mock.verified.google.token.3', role: 'ADMIN' },
      async (): Promise<GoogleTokenPayload> => ({
        sub: localSub,
        email: localEmail,
        emailVerified: true,
        name: 'Local Staff User',
        picture: 'https://example.com/local-avatar.png',
      })
    );
    assert.equal(linkedSession.isNewUser, false);
    assert.equal(linkedSession.user.id, localSession.user.id);
    assert.equal(linkedSession.user.role, 'STAFF');
    assert.equal(linkedSession.user.avatarUrl, 'https://example.com/local-avatar.png');

    const linkedDbUser = await User.findById(localSession.user.id).exec();
    assert.ok(linkedDbUser);
    assert.equal(linkedDbUser.googleId, localSub);
    console.log('PASS 7: Existing local account links googleId cleanly without role escalation');

    console.log('\nAll Google Auth verification checks passed (7/7).');
  } finally {
    env.googleClientId = originalClientId;
    if (createdUserIds.length > 0) {
      await RefreshToken.deleteMany({ userId: { $in: createdUserIds } });
      await User.deleteMany({ _id: { $in: createdUserIds } });
    }
    await disconnectDatabase();
  }
}

run().catch((err) => {
  console.error('Google Auth verification failed:', err);
  process.exit(1);
});
