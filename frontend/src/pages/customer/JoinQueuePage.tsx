import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { AxiosError } from 'axios';
import { AlertCircle, ArrowRight, Clock, ShieldCheck } from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import { ErrorState } from '../../components/ui/ErrorState';
import { FormField, SelectInput, TextInput } from '../../components/ui/FormFields';
import { SkeletonCard } from '../../components/ui/Skeleton';
import { QueueStatusBadge } from '../../components/ui/StatusBadge';
import { useToast } from '../../components/ui/ToastProvider';
import { queueApi } from '../../services/queueApi';
import { ticketApi } from '../../services/ticketApi';
import type { ApiQueue } from '../../types/api';
import { formatDurationSec } from '../../utils/formatters';

export function JoinQueuePage() {
  const { queueId } = useParams<{ queueId?: string }>();
  const navigate = useNavigate();
  const { showToast } = useToast();

  const [queues, setQueues] = useState<ApiQueue[]>([]);
  const [selectedQueueId, setSelectedQueueId] = useState(queueId || '');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [joining, setJoining] = useState(false);
  const [joinError, setJoinError] = useState<string | null>(null);
  const [publicCodeInput, setPublicCodeInput] = useState('');

  const loadQueues = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const active = await queueApi.listActive();
      setQueues(active);
      setSelectedQueueId((prev) => {
        if (queueId && active.some((q) => q._id === queueId)) return queueId;
        if (prev && active.some((q) => q._id === prev)) return prev;
        return active[0]?._id || '';
      });
    } catch (err) {
      const axiosErr = err as AxiosError<{ error?: { message?: string } }>;
      setLoadError(axiosErr.response?.data?.error?.message || 'Unable to load active queues.');
    } finally {
      setLoading(false);
    }
  }, [queueId]);

  useEffect(() => {
    void loadQueues();
  }, [loadQueues]);

  const selectedQueue = queues.find((q) => q._id === selectedQueueId) ?? null;

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedQueueId) return;

    setJoinError(null);
    setJoining(true);
    try {
      const ticket = await ticketApi.joinQueue(selectedQueueId);
      showToast({
        title: `Ticket #${ticket.ticketNumber} issued`,
        message: `Joined ${ticket.queueName}.`,
        tone: 'success',
      });
      navigate(`/customer/tickets/${ticket.id}`);
    } catch (err) {
      const axiosErr = err as AxiosError<{ error?: { message?: string } }>;
      const msg =
        axiosErr.response?.data?.error?.message || 'Unable to join queue. Please try again.';
      setJoinError(msg);
      showToast({ title: 'Could not join queue', message: msg, tone: 'error' });
    } finally {
      setJoining(false);
    }
  };

  if (loading) {
    return <SkeletonCard />;
  }

  if (loadError) {
    return <ErrorState message={loadError} onRetry={() => void loadQueues()} />;
  }

  if (queues.length === 0) {
    return (
      <EmptyState
        title="No open queues available"
        description="There are currently no OPEN queues accepting visitors."
        actionLabel="Refresh"
        onAction={() => void loadQueues()}
      />
    );
  }

  const bizName =
    selectedQueue && typeof selectedQueue.businessId !== 'string'
      ? selectedQueue.businessId.name
      : 'Service Location';

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-[#0B162C]">Join a Queue</h1>
        <p className="mt-1 text-sm text-slate-500">
          Select an open service queue to receive a sequential atomic ticket number.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <Card
          title="Select Open Queue"
          subtitle="You can hold one active ticket per queue at a time"
          className="lg:col-span-7"
        >
          {joinError && (
            <div
              role="alert"
              className="mb-4 flex items-start gap-2.5 rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
              <span>{joinError}</span>
            </div>
          )}

          <form onSubmit={handleJoin} className="space-y-4">
            <FormField label="Available Open Queues" htmlFor="join-queue-select" required>
              <SelectInput
                id="join-queue-select"
                value={selectedQueueId}
                onChange={(e) => {
                  setSelectedQueueId(e.target.value);
                  setJoinError(null);
                }}
              >
                {queues.map((q) => {
                  const name = typeof q.businessId === 'string' ? '' : `${q.businessId.name} — `;
                  return (
                    <option key={q._id} value={q._id}>
                      {name}
                      {q.name}
                    </option>
                  );
                })}
              </SelectInput>
            </FormField>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
              <span className="flex items-center gap-1.5 text-xs text-slate-500">
                <ShieldCheck className="h-4 w-4 text-[#2558B8]" />
                Atomic ticket allocation &amp; duplicate guard enabled
              </span>
              <Button type="submit" variant="primary" loading={joining} disabled={!selectedQueueId}>
                Join Queue &amp; Get Ticket
                <ArrowRight className="h-4 w-4" />
              </Button>
            </div>
          </form>
        </Card>

        {selectedQueue && (
          <Card
            title={selectedQueue.name}
            subtitle={bizName}
            action={<QueueStatusBadge status={selectedQueue.status} />}
            className="lg:col-span-5"
          >
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
                <div>
                  <p className="text-[11px] font-medium uppercase text-slate-500">
                    Current Counter
                  </p>
                  <p className="tabular-nums mt-1 text-xl font-semibold text-[#0B162C]">
                    #{selectedQueue.currentTicketCounter}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] font-medium uppercase text-slate-500">
                    Avg Service Time
                  </p>
                  <p className="tabular-nums mt-1 flex items-center gap-1.5 text-xl font-semibold text-[#0B162C]">
                    <Clock className="h-4 w-4 text-[#2558B8]" />
                    {formatDurationSec(selectedQueue.averageServiceTime)}
                  </p>
                </div>
              </div>
              {selectedQueue.description && (
                <p className="text-xs text-slate-600">{selectedQueue.description}</p>
              )}
              <Link
                to={`/q/${selectedQueue.publicCode}`}
                className="inline-block text-xs font-medium text-[#2558B8] hover:underline"
              >
                Open public QR join page →
              </Link>
              <div className="border-t border-slate-100 pt-3">
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const code = publicCodeInput.trim();
                    if (code) navigate(`/q/${encodeURIComponent(code)}`);
                  }}
                  className="flex gap-2"
                >
                  <TextInput
                    value={publicCodeInput}
                    onChange={(e) => setPublicCodeInput(e.target.value)}
                    placeholder="Enter queue code (e.g. ql_...)"
                    aria-label="Queue public code"
                  />
                  <Button type="submit" variant="outline" size="sm">
                    Open
                  </Button>
                </form>
              </div>
            </div>
          </Card>
        )}
      </div>
    </div>
  );
}
