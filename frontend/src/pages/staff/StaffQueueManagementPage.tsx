import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { AxiosError } from 'axios';
import {
  CheckCircle2,
  PauseCircle,
  PhoneCall,
  Play,
  RefreshCw,
  SkipForward,
  UserX,
} from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import { ErrorState } from '../../components/ui/ErrorState';
import { SelectInput } from '../../components/ui/FormFields';
import { SkeletonCard } from '../../components/ui/Skeleton';
import {
  EstimationSourceBadge,
  QueueStatusBadge,
  TicketStatusBadge,
} from '../../components/ui/StatusBadge';
import { useToast } from '../../components/ui/ToastProvider';
import { useQueueRealtime } from '../../hooks/useSocket';
import { queueApi } from '../../services/queueApi';
import { ticketApi } from '../../services/ticketApi';
import type { ApiQueue, ApiQueueTicketsResponse, ApiTicketDetail } from '../../types/api';
import { formatDurationSec, formatShortTime } from '../../utils/formatters';

export function StaffQueueManagementPage() {
  const { queueId } = useParams<{ queueId?: string }>();
  const navigate = useNavigate();
  const { showToast } = useToast();

  const [assignedQueues, setAssignedQueues] = useState<ApiQueue[]>([]);
  const [selectedQueueId, setSelectedQueueId] = useState(queueId || '');
  const [queueData, setQueueData] = useState<ApiQueueTicketsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionBusy, setActionBusy] = useState(false);
  const syncTimerRef = useRef<number | null>(null);

  const loadQueueState = useCallback(async (targetQueueId: string, silent = false) => {
    if (!silent) setLoading(true);
    setError(null);
    try {
      const data = await ticketApi.listQueueTickets(targetQueueId);
      setQueueData(data);
    } catch (err) {
      const axiosErr = err as AxiosError<{ error?: { message?: string } }>;
      setError(axiosErr.response?.data?.error?.message || 'Unable to load queue tickets.');
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  const loadInitial = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const assigned = await queueApi.listAssigned();
      setAssignedQueues(assigned);
      const targetId =
        queueId && assigned.some((q) => q._id === queueId)
          ? queueId
          : assigned[0]?._id || '';
      setSelectedQueueId(targetId);

      if (targetId) {
        await loadQueueState(targetId, true);
      } else {
        setQueueData(null);
      }
    } catch (err) {
      const axiosErr = err as AxiosError<{ error?: { message?: string } }>;
      setError(axiosErr.response?.data?.error?.message || 'Unable to load assigned queues.');
    } finally {
      setLoading(false);
    }
  }, [queueId, loadQueueState]);

  useEffect(() => {
    void loadInitial();
    return () => {
      if (syncTimerRef.current !== null) {
        window.clearTimeout(syncTimerRef.current);
      }
    };
  }, [loadInitial]);

  const scheduleQueueSync = useCallback(() => {
    if (!selectedQueueId) return;
    if (syncTimerRef.current !== null) {
      window.clearTimeout(syncTimerRef.current);
    }
    syncTimerRef.current = window.setTimeout(() => {
      syncTimerRef.current = null;
      void loadQueueState(selectedQueueId, true);
    }, 120);
  }, [selectedQueueId, loadQueueState]);

  useQueueRealtime(selectedQueueId || null, () => {
    scheduleQueueSync();
  });

  const runAction = async (fn: () => Promise<unknown>, successTitle: string) => {
    if (!selectedQueueId) return;
    setActionBusy(true);
    try {
      await fn();
      showToast({ title: successTitle, tone: 'success' });
      await loadQueueState(selectedQueueId, true);
    } catch (err) {
      const axiosErr = err as AxiosError<{ error?: { message?: string } }>;
      showToast({
        title: 'Action failed',
        message: axiosErr.response?.data?.error?.message || 'Operation could not complete.',
        tone: 'error',
      });
    } finally {
      setActionBusy(false);
    }
  };

  if (loading) {
    return <SkeletonCard />;
  }

  if (error) {
    return <ErrorState message={error} onRetry={() => void loadInitial()} />;
  }

  if (assignedQueues.length === 0) {
    return (
      <EmptyState
        title="No assigned queues"
        description="You do not have any queues assigned yet. Contact your Business Admin."
      />
    );
  }

  const queue = queueData?.queue;
  const tickets = queueData?.tickets ?? [];
  const servingTicket: ApiTicketDetail | null = queueData?.nowServing ?? null;
  const calledTickets = tickets.filter((t) => t.status === 'CALLED');
  const waitingTickets = tickets.filter((t) => t.status === 'WAITING');

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 border-b border-slate-200 pb-5 lg:flex-row lg:items-center">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-semibold tracking-tight text-[#0B162C]">
              Queue Management Console
            </h1>
            {queue && <QueueStatusBadge status={queue.status} />}
          </div>
          {queue && (
            <p className="mt-1 text-sm text-slate-500">
              {typeof queue.businessId === 'string' ? '' : `${queue.businessId.name} · `}
              {queue.name} · Pace: {formatDurationSec(queueData?.effectiveServiceTimeSec ?? queue.averageServiceTime)}
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <SelectInput
            value={selectedQueueId}
            onChange={(e) => {
              const nextId = e.target.value;
              setSelectedQueueId(nextId);
              navigate(`/staff/queues/${nextId}`);
              void loadQueueState(nextId);
            }}
            className="w-full sm:w-64"
            aria-label="Select assigned queue"
          >
            {assignedQueues.map((q) => (
              <option key={q._id} value={q._id}>
                {q.name} ({q.status})
              </option>
            ))}
          </SelectInput>
          <Button
            variant="outline"
            size="sm"
            onClick={() => selectedQueueId && void loadQueueState(selectedQueueId, true)}
          >
            <RefreshCw className="h-4 w-4" />
            Refresh
          </Button>
          {queue && queue.status === 'OPEN' && (
            <Button
              variant="outline"
              size="sm"
              disabled={actionBusy}
              onClick={() => void runAction(() => queueApi.pause(queue._id), 'Queue paused')}
            >
              <PauseCircle className="h-4 w-4" />
              Pause
            </Button>
          )}
          {queue && queue.status === 'PAUSED' && (
            <Button
              variant="primary"
              size="sm"
              disabled={actionBusy}
              onClick={() => void runAction(() => queueApi.resume(queue._id), 'Queue resumed')}
            >
              <Play className="h-4 w-4" />
              Resume
            </Button>
          )}
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left Operational Controls */}
        <div className="space-y-6 lg:col-span-7">
          {queueData?.queueWaitEstimate && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#C9DCF6] bg-[#EEF4FC]/70 px-4 py-3">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-semibold uppercase tracking-wider text-[#1D4696]">
                    Queue-Wide Wait Estimate (New Join)
                  </span>
                  <EstimationSourceBadge
                    source={queueData.queueWaitEstimate.estimationSource}
                    modelVersion={queueData.queueWaitEstimate.modelVersion}
                  />
                </div>
                <p className="mt-1 text-xs text-slate-600">
                  {queueData.queueWaitEstimate.peopleAheadForNewJoin} active ahead ·{' '}
                  {queueData.queueWaitEstimate.activeStaffCount} assigned staff · Estimate only
                </p>
              </div>
              <p className="tabular-nums text-xl font-bold text-[#0B162C]">
                ~{formatDurationSec(queueData.queueWaitEstimate.estimatedWaitSeconds)}
              </p>
            </div>
          )}

          <Card
            title="Now Serving"
            subtitle="Only one SERVING ticket is permitted per queue"
            action={
              <Button
                variant="primary"
                disabled={actionBusy || waitingTickets.length === 0 || queue?.status === 'CLOSED'}
                onClick={() =>
                  selectedQueueId &&
                  void runAction(() => ticketApi.callNext(selectedQueueId), 'Called next ticket')
                }
              >
                <PhoneCall className="h-4 w-4" />
                Call Next ({waitingTickets.length} waiting)
              </Button>
            }
          >
            {servingTicket ? (
              <div className="space-y-4">
                <div className="rounded-xl border border-[#1E335A] bg-[#0B162C] p-5 text-white">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="text-xs font-medium uppercase tracking-wider text-sky-300">
                        Currently Serving
                      </p>
                      <div className="mt-1 flex items-baseline gap-3">
                        <span className="tabular-nums text-4xl font-bold tracking-tight">
                          #{servingTicket.ticketNumber}
                        </span>
                        <span className="text-sm text-slate-300">
                          {servingTicket.customerName || 'Customer'}
                        </span>
                      </div>
                    </div>
                    <TicketStatusBadge status={servingTicket.status} />
                  </div>
                  <div className="mt-4 flex flex-wrap gap-4 border-t border-[#1E335A] pt-3 text-xs text-slate-300">
                    <span>Joined: {formatShortTime(servingTicket.joinedAt)}</span>
                    {servingTicket.servingStartedAt && (
                      <span>Started: {formatShortTime(servingTicket.servingStartedAt)}</span>
                    )}
                  </div>
                </div>

                <Button
                  variant="primary"
                  disabled={actionBusy}
                  onClick={() =>
                    void runAction(
                      () => ticketApi.complete(servingTicket.id),
                      `Ticket #${servingTicket.ticketNumber} marked SERVED`
                    )
                  }
                >
                  <CheckCircle2 className="h-4 w-4" />
                  Mark Served
                </Button>
              </div>
            ) : (
              <EmptyState
                title="No ticket currently SERVING"
                description="Call a waiting ticket and click Start Serving when the customer arrives."
              />
            )}
          </Card>

          {/* Called Tickets Awaiting Desk Arrival */}
          <Card
            title="Called Tickets"
            subtitle="Transition CALLED tickets to SERVING, SKIPPED, or NO_SHOW"
          >
            {calledTickets.length === 0 ? (
              <p className="text-sm text-slate-500">
                No tickets currently in CALLED state. Click &ldquo;Call Next&rdquo; to call the next waiting visitor.
              </p>
            ) : (
              <div className="space-y-3">
                {calledTickets.map((t) => (
                  <div
                    key={t.id}
                    className="flex flex-col justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:flex-row sm:items-center"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="tabular-nums text-lg font-bold text-[#0B162C]">
                          #{t.ticketNumber}
                        </span>
                        <TicketStatusBadge status={t.status} />
                      </div>
                      <p className="mt-1 text-xs text-slate-600">
                        {t.customerName || 'Customer'} · Called{' '}
                        {t.calledAt ? formatShortTime(t.calledAt) : ''}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <Button
                        variant="primary"
                        size="sm"
                        disabled={actionBusy || Boolean(servingTicket)}
                        onClick={() =>
                          void runAction(
                            () => ticketApi.serve(t.id),
                            `Started serving #${t.ticketNumber}`
                          )
                        }
                      >
                        <Play className="h-3.5 w-3.5" />
                        Start Serving
                      </Button>
                      <Button
                        variant="secondary"
                        size="sm"
                        disabled={actionBusy}
                        onClick={() =>
                          void runAction(() => ticketApi.skip(t.id), `Skipped #${t.ticketNumber}`)
                        }
                      >
                        <SkipForward className="h-3.5 w-3.5" />
                        Skip
                      </Button>
                      <Button
                        variant="danger"
                        size="sm"
                        disabled={actionBusy}
                        onClick={() =>
                          void runAction(
                            () => ticketApi.markNoShow(t.id),
                            `Marked #${t.ticketNumber} NO_SHOW`
                          )
                        }
                      >
                        <UserX className="h-3.5 w-3.5" />
                        No-Show
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>

        {/* Right Waiting List Preview */}
        <div className="space-y-6 lg:col-span-5">
          <Card
            title="Waiting Line"
            subtitle="Sequential FIFO order"
            action={
              <Link
                to="/staff/waiting"
                className="text-xs font-medium text-[#2558B8] hover:underline"
              >
                Full roster →
              </Link>
            }
          >
            {waitingTickets.length === 0 ? (
              <p className="text-sm text-slate-500">No customers currently waiting.</p>
            ) : (
              <div className="divide-y divide-slate-100">
                {waitingTickets.map((t) => (
                  <div
                    key={t.id}
                    className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="tabular-nums font-semibold text-[#0B162C]">
                          #{t.ticketNumber}
                        </span>
                        <span className="text-xs font-medium text-slate-800">
                          {t.customerName || 'Customer'}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500">
                        Joined {formatShortTime(t.joinedAt)}
                      </p>
                    </div>
                    <Badge tone="info">
                      Pos #{t.queuePosition} (~{formatDurationSec(t.estimatedWaitSeconds)})
                    </Badge>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}
