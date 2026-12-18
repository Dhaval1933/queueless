import { env } from '../config/env';
import { DatabaseStatus, getDatabaseStatus } from '../config/database';

export interface HealthStatusPayload {
  status: 'ok' | 'degraded';
  service: string;
  environment: string;
  uptimeSeconds: number;
  timestamp: string;
  database: DatabaseStatus;
}

export const getHealthStatus = async (): Promise<HealthStatusPayload> => {
  const database = await getDatabaseStatus();

  return {
    status: database.connected ? 'ok' : 'degraded',
    service: 'queueless-backend',
    environment: env.nodeEnv,
    uptimeSeconds: Number(process.uptime().toFixed(2)),
    timestamp: new Date().toISOString(),
    database,
  };
};
