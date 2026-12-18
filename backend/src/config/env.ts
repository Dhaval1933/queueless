import dotenv from 'dotenv';

dotenv.config();

const parsePort = (rawPort: string | undefined, fallback: number): number => {
  if (!rawPort) return fallback;
  const parsed = Number.parseInt(rawPort, 10);
  if (Number.isNaN(parsed) || parsed <= 0 || parsed > 65535) {
    throw new Error(`Invalid PORT environment variable: ${rawPort}`);
  }
  return parsed;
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
  mlServiceUrl: string;
  mlInternalApiKey: string;
}

export const env: EnvConfig = {
  nodeEnv: process.env.NODE_ENV?.trim() || 'development',
  port: parsePort(process.env.PORT, 5000),
  mongodbUri: requireEnv('MONGODB_URI'),
  corsOrigin: process.env.CORS_ORIGIN?.trim() || 'http://localhost:5173',
  mlServiceUrl: process.env.ML_SERVICE_URL?.trim() || 'http://localhost:8000',
  mlInternalApiKey: process.env.ML_INTERNAL_API_KEY?.trim() || '',
};
