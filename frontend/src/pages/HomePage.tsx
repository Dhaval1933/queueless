import { useCallback, useEffect, useState } from 'react';
import { apiClient } from '../services/apiClient';
import type { BackendHealthResponse } from '../types/health';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { Spinner } from '../components/ui/Spinner';

export function HomePage() {
  const [health, setHealth] = useState<BackendHealthResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const checkBackendHealth = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await apiClient.get<BackendHealthResponse>('/health');
      setHealth(response.data);
    } catch {
      setHealth(null);
      setError('Unable to reach backend /api/health endpoint.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void checkBackendHealth();
  }, [checkBackendHealth]);

  return (
    <div className="space-y-6">
      <Card
        title="QueueLess 2.0 Monorepo"
        subtitle="Stage 1 scaffolding is ready. Business modules will be added in upcoming stages."
      >
        <div className="grid gap-4 sm:grid-cols-3">
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
            <p className="text-xs font-medium uppercase tracking-wider text-slate-500">Frontend</p>
            <p className="mt-1 font-semibold text-slate-900">React + Vite + TS</p>
            <p className="mt-1 text-xs text-slate-600">Tailwind CSS, Router, Axios, Socket.IO</p>
          </div>
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
            <p className="text-xs font-medium uppercase tracking-wider text-slate-500">Backend</p>
            <p className="mt-1 font-semibold text-slate-900">Node + Express + TS</p>
            <p className="mt-1 text-xs text-slate-600">Mongoose, Socket.IO, Centralized Errors</p>
          </div>
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
            <p className="text-xs font-medium uppercase tracking-wider text-slate-500">ML Service</p>
            <p className="mt-1 font-semibold text-slate-900">Python + FastAPI</p>
            <p className="mt-1 text-xs text-slate-600">Pandas, NumPy, Scikit-learn</p>
          </div>
        </div>
      </Card>

      <Card
        title="Backend Connectivity"
        subtitle="Live check against GET /api/health"
      >
        <div className="flex flex-wrap items-center justify-between gap-4">
          {loading ? (
            <div className="flex items-center gap-2 text-sm text-slate-600">
              <Spinner size="sm" />
              <span>Checking backend health...</span>
            </div>
          ) : error ? (
            <div className="flex items-center gap-3">
              <Badge tone="danger">Disconnected</Badge>
              <span className="text-sm text-rose-700">{error}</span>
            </div>
          ) : health ? (
            <div className="flex flex-wrap items-center gap-3">
              <Badge tone={health.status === 'ok' ? 'success' : 'warning'}>
                {health.status.toUpperCase()}
              </Badge>
              <span className="text-sm text-slate-700">
                Database: <strong>{health.database.state}</strong>
                {health.database.name ? ` (${health.database.name})` : ''}
              </span>
            </div>
          ) : null}

          <Button variant="outline" onClick={() => void checkBackendHealth()} disabled={loading}>
            Refresh Status
          </Button>
        </div>
      </Card>
    </div>
  );
}
