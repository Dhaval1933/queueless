import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AxiosError } from 'axios';
import { ArrowRight, Clock, QrCode, RefreshCw, Ticket as TicketIcon } from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { DataTable, type DataTableColumn } from '../../components/ui/DataTable';
import { EmptyState } from '../../components/ui/EmptyState';
import { ErrorState } from '../../components/ui/ErrorState';
import { SkeletonCard, SkeletonStatGrid } from '../../components/ui/Skeleton';
import { StatCard } from '../../components/ui/StatCard';
import {
  EstimationSourceBadge,
  QueueStatusBadge,
  TicketStatusBadge,
} from '../../components/ui/StatusBadge';
import { useQueueRealtime, useSocket } from '../../hooks/useSocket';
import { queueApi } from '../../services/queueApi';
import { ticketApi } from '../../services/ticketApi';
import type { ApiQueue, ApiTicketDetail } from '../../types/api';
import { formatDurationSec, formatShortDateTime } from '../../utils/formatters';

export function CustomerDashboardPage() {
  const navigate = useNavigate();
  const [activeTickets, setActiveTickets] = useState<ApiTicketDetail[]>([]);
  const [historyTickets, setHistoryTickets] = useState<ApiTicketDetail[]>([]);
  const [openQueues, setOpenQueues] = useState<ApiQueue[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const syncTimerRef = useRef<number | null>(null);
  const { diagnostics } = useSocket();
  const mountedResyncRef = useRef(diagnostics.resyncGeneration);

  const loadDashboard = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setError(null);
    try {
      const [myTickets, active] = await Promise.all([
        ticketApi.getMyTickets(),
        queueApi.listActive(),
      ]);
      setActiveTickets(myTickets.activeTickets);
      setHistoryTickets(myTickets.historyTickets);
      setOpenQueues(active);
    } catch (err) {
      const axiosErr = err as AxiosError<{ error?: { message?: string } }>;
      setError(axiosErr.response?.data?.error?.message || 'Unable to load customer dashboard.');
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadDashboard();
    return () => {
      if (syncTimerRef.current !== null) {
        window.clearTimeout(syncTimerRef.current);
      }
    };
  }, [loadDashboard]);

  const scheduleDashboardSync = useCallback(() => {
    if (syncTimerRef.current !== null) {
      window.clearTimeout(syncTimerRef.current);
    }
    syncTimerRef.current = window.setTimeout(() => {
      syncTimerRef.current = null;
      void loadDashboard(true);
    }, 150);
  }, [loadDashboard]);

  const primaryActive = activeTickets[0] ?? null;

  useQueueRealtime(primaryActive?.queueId, () => {
    scheduleDashboardSync();
  });

  useEffect(() => {
    if (diagnostics.resyncGeneration > mountedResyncRef.current) {
      mountedResyncRef.current = diagnostics.resyncGeneration;
      scheduleDashboardSync();
    }
  }, [diagnostics.resyncGeneration, scheduleDashboardSync]);

  const servedCount = historyTickets.filter((t) => t.status === 'SERVED').length;

  const historyColumns: DataTableColumn<ApiTicketDetail>[] = [
    {
      key: 'number',
      header: 'Ticket #',
      render: (row) => (
        <span className="tabular-nums font-semibold text-[#0B162C]">#{row.ticketNumber}</span>
      ),
    },
    {
      key: 'service',
      header: 'Business & Queue',
      render: (row) => (
        <div>
          <p className="font-medium text-slate-900">{row.businessName}</p>
          <p className="text-xs text-slate-500">{row.queueName}</p>
        </div>
      ),
    },
    {
      key: 'joined',
      header: 'Joined',
      render: (row) => (
        <span className="text-xs text-slate-600">{formatShortDateTime(row.joinedAt)}</span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (row) => <TicketStatusBadge status={row.status} />,
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#0B162C]">
            Customer Dashboard
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Track your live queue position, estimated wait time, and visit history.
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => void loadDashboard()} disabled={loading}>
            <RefreshCw className="h-4 w-4" />
            Refresh
          </Button>
          <Link to="/customer/join">
            <Button variant="primary">
              <QrCode className="h-4 w-4" />
              Join a Queue
            </Button>
          </Link>
        </div>
      </div>

      {error && <ErrorState message={error} onRetry={() => void loadDashboard()} />}

      {loading ? (
        <SkeletonCard />
      ) : primaryActive ? (
        <div className="flex flex-col justify-between gap-5 rounded-2xl border border-[#1E335A] bg-[#0B162C] p-6 text-white lg:flex-row lg:items-center">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2.5">
              <TicketStatusBadge status={primaryActive.status} />
              {primaryActive.status === 'WAITING' && (
                <EstimationSourceBadge
                  source={primaryActive.estimationSource}
                  modelVersion={primaryActive.predictionModelVersion}
                />
              )}
              <span className="text-xs text-slate-300">{primaryActive.businessName}</span>
            </div>
            <div className="flex flex-wrap items-baseline gap-3">
              <span className="tabular-nums text-3xl font-bold tracking-tight">
                Ticket #{primaryActive.ticketNumber}
              </span>
              <span className="text-sm text-slate-300">{primaryActive.queueName}</span>
            </div>
            <p className="text-sm text-slate-300">
              {primaryActive.status === 'WAITING' ? (
                <>
                  Position:{' '}
                  <strong className="tabular-nums text-white">
                    #{primaryActive.queuePosition}
                  </strong>{' '}
                  · People ahead:{' '}
                  <strong className="tabular-nums text-white">{primaryActive.peopleAhead}</strong> ·
                  Est. predicted wait:{' '}
                  <strong className="tabular-nums text-white">
                    {formatDurationSec(primaryActive.estimatedWaitSeconds)}
                  </strong>{' '}
                  <span className="text-xs text-slate-400">(estimate only)</span>
                </>
              ) : primaryActive.status === 'CALLED' ? (
                <strong className="text-amber-300">
                  Your ticket has been called! Proceed to the service desk.
                </strong>
              ) : (
                <strong className="text-emerald-300">You are currently being served.</strong>
              )}
            </p>
          </div>
          <Link to={`/customer/tickets/${primaryActive.id}`}>
            <Button variant="primary" size="lg">
              Open Digital Ticket
              <ArrowRight className="h-4 w-4" />
            </Button>
          </Link>
        </div>
      ) : (
        <EmptyState
          title="No active ticket"
          description="Join an open queue below to receive a sequential ticket number and live wait estimate."
          actionLabel="Browse Open Queues"
          onAction={() => navigate('/customer/join')}
        />
      )}

      {loading ? (
        <SkeletonStatGrid count={3} />
      ) : (
        <div className="grid gap-4 sm:grid-cols-3">
          <StatCard
            label="Active Tickets"
            value={activeTickets.length}
            icon={<TicketIcon className="h-4 w-4" />}
            helper="Across open queues"
          />
          <StatCard
            label="Completed Visits"
            value={servedCount}
            icon={<Clock className="h-4 w-4" />}
            helper="Marked SERVED"
          />
          <StatCard
            label="Open Queues Available"
            value={openQueues.length}
            delta={openQueues.length > 0 ? 'Ready' : 'None'}
            deltaTone={openQueues.length > 0 ? 'success' : 'neutral'}
            icon={<QrCode className="h-4 w-4" />}
          />
        </div>
      )}

      {/* Available Open Queues */}
      <Card
        title="Available Active Queues"
        subtitle="Queues currently OPEN and accepting new visitors"
        action={
          <Link to="/customer/join" className="text-xs font-medium text-[#2558B8] hover:underline">
            Join page →
          </Link>
        }
      >
        {loading ? (
          <p className="text-sm text-slate-500">Loading active queues...</p>
        ) : openQueues.length === 0 ? (
          <p className="text-sm text-slate-500">No active queues are open right now.</p>
        ) : (
          <div className="divide-y divide-slate-100">
            {openQueues.slice(0, 6).map((q) => {
              const bizName =
                typeof q.businessId === 'string' ? 'Partner Location' : q.businessId.name;
              return (
                <div
                  key={q._id}
                  className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-slate-900">{q.name}</p>
                    <p className="text-xs text-slate-500">
                      {bizName} · Default {formatDurationSec(q.averageServiceTime)}
                    </p>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <Badge tone="neutral">Counter #{q.currentTicketCounter}</Badge>
                    <QueueStatusBadge status={q.status} />
                    <Link to={`/customer/join/${q._id}`}>
                      <Button variant="outline" size="sm">
                        Join
                      </Button>
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Card>

      {/* Recent Ticket History */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-[#0B162C]">Recent Ticket History</h2>
          <Link to="/customer/history" className="text-xs font-medium text-[#2558B8] hover:underline">
            Full history →
          </Link>
        </div>
        <DataTable
          columns={historyColumns}
          data={historyTickets.slice(0, 5)}
          keyExtractor={(row) => row.id}
          isLoading={loading}
          emptyTitle="No past tickets yet"
          emptyDescription="Completed, cancelled, skipped, and no-show tickets appear here."
          onRowClick={(row) => navigate(`/customer/tickets/${row.id}`)}
        />
      </div>
    </div>
  );
}
