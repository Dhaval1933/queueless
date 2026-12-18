export interface DatabaseHealth {
  connected: boolean;
  state: string;
  name: string | null;
}

export interface BackendHealthResponse {
  status: 'ok' | 'degraded';
  service: string;
  environment: string;
  uptimeSeconds: number;
  timestamp: string;
  database: DatabaseHealth;
}
