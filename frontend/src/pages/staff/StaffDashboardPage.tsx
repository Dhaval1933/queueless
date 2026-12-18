import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AxiosError } from 'axios';
import { ArrowRight, Clock, ListChecks, Pause, Play, PowerOff } from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import { ErrorState } from '../../components/ui/ErrorState';
import { SkeletonCard, SkeletonStatGrid } from '../../components/ui/Skeleton';
import { StatCard } from '../../components/ui/StatCard';
import { QueueStatusBadge } from '../../components/ui/StatusBadge';
import { useToast } from '../../components/ui/ToastProvider';
import { queueApi } from '../../services/queueApi';
import type { ApiQueue } from '../../types/api';
import { formatDurationSec } from '../../utils/formatters';

export function StaffDashboardPage() {
  const { showToast } = useToast();
  const [queues, setQueues] = useState<ApiQueue[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyQueueId, setBusyQueueId] = useState<string | null>(null);

  const loadAssignedQueues = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await queueApi.listAssigned();
      setQueues(data);
    } catch (err) {
      const axiosErr = err as AxiosError<{ error?: { message?: string } }>;
      setError(axiosErr.response?.data?.error?.message || 'Failed to load assigned queues.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAssignedQueues();
  }, [loadAssignedQueues]);

  const handleTransition = async (
    queue: ApiQueue,
    action: 'activate' | 'pause' | 'resume' | 'close'
  ) => {
    setBusyQueueId(queue._id);
    try {
      const updated = await queueApi[action](queue._id);
      setQueues((prev) => prev.map((q) => (q._id === updated._id ? updated : q)));
      showToast({
        title: `Queue ${updated.status}`,
        message: `${updated.name} transitioned to ${updated.status}.`,
        tone: 'success',
      });
    } catch (err) {
      const axiosErr = err as AxiosError<{ error?: { message?: string } }>;
      showToast({
        title: 'Action failed',
        message: axiosErr.response?.data?.error?.message || 'Unable to update queue status.',
        tone: 'error',
      });
    } finally {
      setBusyQueueId(null);
    }
  };

  const openCount = queues.filter((q) => q.status === 'OPEN').length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#0B162C]">
            Staff Operations Dashboard
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Manage assigned service queues, call next customers, and control queue availability.
          </p>
        </div>
        <div className="flex gap-2">
          <Link to="/staff/waiting">
            <Button variant="outline">Waiting List</Button>
          </Link>
          {queues[0] && (
            <Link to={`/staff/queues/${queues[0]._id}`}>
              <Button variant="primary">
                Open Queue Console
                <ArrowRight className="h-4 w-4" />
              </Button>
            </Link>
          )}
        </div>
      </div>

      {error && <ErrorState message={error} onRetry={() => void loadAssignedQueues()} />}

      {loading ? (
        <SkeletonStatGrid count={3} />
      ) : (
        <div className="grid gap-4 sm:grid-cols-3">
          <StatCard
            label="Assigned Queues"
            value={queues.length}
            icon={<ListChecks className="h-4 w-4" />}
          />
          <StatCard
            label="Open Queues"
            value={openCount}
            delta={openCount > 0 ? 'Active' : 'None'}
            deltaTone={openCount > 0 ? 'success' : 'neutral'}
            icon={<Play className="h-4 w-4" />}
          />
          <StatCard
            label="Paused / Closed"
            value={queues.length - openCount}
            icon={<Clock className="h-4 w-4" />}
          />
        </div>
      )}

      {loading ? (
        <div className="grid gap-4 md:grid-cols-2">
          <SkeletonCard />
          <SkeletonCard />
        </div>
      ) : queues.length === 0 ? (
        <EmptyState
          title="No queues assigned yet"
          description="Ask your Business Admin to assign one or more queues to your staff account."
          actionLabel="Refresh"
          onAction={() => void loadAssignedQueues()}
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {queues.map((q) => {
            const bizName =
              typeof q.businessId === 'string' ? 'Assigned Business' : q.businessId.name;
            const busy = busyQueueId === q._id;
            return (
              <Card
                key={q._id}
                title={q.name}
                subtitle={bizName}
                action={<QueueStatusBadge status={q.status} />}
              >
                <div className="space-y-4">
                  <div className="grid grid-cols-2 gap-3 rounded-lg bg-slate-50 p-3">
                    <div>
                      <p className="text-[11px] font-medium text-slate-500">Default Service</p>
                      <p className="tabular-nums text-base font-semibold text-[#0B162C]">
                        {formatDurationSec(q.averageServiceTime)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] font-medium text-slate-500">Ticket Counter</p>
                      <p className="tabular-nums text-base font-semibold text-[#0B162C]">
                        #{q.currentTicketCounter}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap gap-2">
                      {q.status === 'OPEN' && (
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={busy}
                          onClick={() => void handleTransition(q, 'pause')}
                        >
                          <Pause className="h-3.5 w-3.5" />
                          Pause
                        </Button>
                      )}
                      {q.status === 'PAUSED' && (
                        <Button
                          variant="primary"
                          size="sm"
                          disabled={busy}
                          onClick={() => void handleTransition(q, 'resume')}
                        >
                          <Play className="h-3.5 w-3.5" />
                          Resume
                        </Button>
                      )}
                      {q.status === 'CLOSED' && (
                        <Button
                          variant="primary"
                          size="sm"
                          disabled={busy}
                          onClick={() => void handleTransition(q, 'activate')}
                        >
                          <Play className="h-3.5 w-3.5" />
                          Activate
                        </Button>
                      )}
                      {q.status !== 'CLOSED' && (
                        <Button
                          variant="danger"
                          size="sm"
                          disabled={busy}
                          onClick={() => void handleTransition(q, 'close')}
                        >
                          <PowerOff className="h-3.5 w-3.5" />
                          Close
                        </Button>
                      )}
                    </div>
                    <Link to={`/staff/queues/${q._id}`}>
                      <Button variant="navy" size="sm">
                        Open Console
                        <ArrowRight className="h-3.5 w-3.5" />
                      </Button>
                    </Link>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
