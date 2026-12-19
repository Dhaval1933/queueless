import dotenv from 'dotenv';

dotenv.config();

const parsePositiveInt = (
  rawValue: string | undefined,
  fallback: number,
  name: string
): number => {
  if (!rawValue) return fallback;
  const parsed = Number.parseInt(rawValue, 10);
  if (Number.isNaN(parsed) || parsed <= 0) {
    throw new Error(`Invalid ${name} environment variable: ${rawValue}`);
  }
  return parsed;
};

const parsePort = (rawPort: string | undefined, fallback: number): number => {
  const parsed = parsePositiveInt(rawPort, fallback, 'PORT');
  if (parsed > 65535) {
    throw new Error(`Invalid PORT environment variable: ${rawPort}`);
  }
  return parsed;
};

const parseDurationDays = (raw: string | undefined, fallbackDays: number): number => {
  if (!raw) return fallbackDays;
  const match = raw.trim().match(/^(\d+)d$/i);
  if (match) return Number.parseInt(match[1], 10);
  const numeric = Number.parseInt(raw, 10);
  return Number.isNaN(numeric) || numeric <= 0 ? fallbackDays : numeric;
};

const requireEnv = (name: string): string => {
  const value = process.env[name]?.trim();
  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
};

export interface EnvConfig {
  nodeEnv: string;
  port: number;
  mongodbUri: string;
  corsOrigin: string;
  corsOrigins: string[];
  publicAppUrl: string;
  jwtAccessSecret: string;
  jwtRefreshSecret: string;
  jwtAccessExpiresIn: string;
  jwtRefreshExpiresIn: string;
  jwtRefreshDays: number;
  cookieSameSite: 'lax' | 'strict' | 'none';
  bcryptSaltRounds: number;
  defaultFallbackServiceTimeSec: number;
  rollingHistoryMinSamples: number;
  rollingHistoryWindow: number;
  mlServiceUrl: string;
  mlInternalApiKey: string;
  mlRequestTimeoutMs: number;
  mlCacheTtlMs: number;
  googleClientId: string;
}

const rawCorsOrigin = process.env.CORS_ORIGIN?.trim() || 'http://localhost:5173';
const parsedCorsOrigins = rawCorsOrigin
  .split(',')
  .map((item) => item.trim())
  .filter(Boolean);

const nodeEnvValue = process.env.NODE_ENV?.trim() || 'development';
const jwtAccessSecretValue = requireEnv('JWT_ACCESS_SECRET');
const jwtRefreshSecretValue = requireEnv('JWT_REFRESH_SECRET');

if (nodeEnvValue === 'production') {
  if (jwtAccessSecretValue.length < 32 || jwtRefreshSecretValue.length < 32) {
    throw new Error('Production JWT secrets must be at least 32 characters long');
  }
  if (jwtAccessSecretValue === jwtRefreshSecretValue) {
    throw new Error('JWT_ACCESS_SECRET and JWT_REFRESH_SECRET must be distinct in production');
  }
}

const rawSameSite = process.env.COOKIE_SAME_SITE?.trim().toLowerCase();
const parsedCookieSameSite: 'lax' | 'strict' | 'none' =
  rawSameSite === 'strict' || rawSameSite === 'none' || rawSameSite === 'lax'
    ? rawSameSite
    : nodeEnvValue === 'production'
      ? 'none'
      : 'lax';

export const env: EnvConfig = {
  nodeEnv: nodeEnvValue,
  port: parsePort(process.env.PORT, 5000),
  mongodbUri: requireEnv('MONGODB_URI'),
  corsOrigin: parsedCorsOrigins[0] || 'http://localhost:5173',
  corsOrigins: parsedCorsOrigins,
  publicAppUrl:
    process.env.PUBLIC_APP_URL?.trim() ||
    parsedCorsOrigins[0] ||
    'http://localhost:5173',
  jwtAccessSecret: jwtAccessSecretValue,
  jwtRefreshSecret: jwtRefreshSecretValue,
  jwtAccessExpiresIn: process.env.JWT_ACCESS_EXPIRES_IN?.trim() || '15m',
  jwtRefreshExpiresIn: process.env.JWT_REFRESH_EXPIRES_IN?.trim() || '7d',
  jwtRefreshDays: parseDurationDays(process.env.JWT_REFRESH_EXPIRES_IN, 7),
  cookieSameSite: parsedCookieSameSite,
  bcryptSaltRounds: parsePositiveInt(process.env.BCRYPT_SALT_ROUNDS, 12, 'BCRYPT_SALT_ROUNDS'),
  defaultFallbackServiceTimeSec: parsePositiveInt(
    process.env.DEFAULT_FALLBACK_SERVICE_TIME_SEC,
    300,
    'DEFAULT_FALLBACK_SERVICE_TIME_SEC'
  ),
  rollingHistoryMinSamples: parsePositiveInt(
    process.env.ROLLING_HISTORY_MIN_SAMPLES,
    3,
    'ROLLING_HISTORY_MIN_SAMPLES'
  ),
  rollingHistoryWindow: parsePositiveInt(
    process.env.ROLLING_HISTORY_WINDOW,
    20,
    'ROLLING_HISTORY_WINDOW'
  ),
  mlServiceUrl: process.env.ML_SERVICE_URL?.trim() || 'http://localhost:8000',
  mlInternalApiKey: process.env.ML_INTERNAL_API_KEY?.trim() || '',
  mlRequestTimeoutMs: parsePositiveInt(
    process.env.ML_REQUEST_TIMEOUT_MS,
    1500,
    'ML_REQUEST_TIMEOUT_MS'
  ),
  mlCacheTtlMs: parsePositiveInt(process.env.ML_CACHE_TTL_MS, 10000, 'ML_CACHE_TTL_MS'),
  googleClientId: process.env.GOOGLE_CLIENT_ID?.trim() || '',
};
