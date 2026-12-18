import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { AxiosError } from 'axios';
import { ArrowLeft, CheckCircle2, Radio, RefreshCw, XCircle } from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import { ErrorState } from '../../components/ui/ErrorState';
import { Modal } from '../../components/ui/Modal';
import { QrCodePreview } from '../../components/ui/QrCodePreview';
import { SkeletonCard } from '../../components/ui/Skeleton';
import { EstimationSourceBadge, TicketStatusBadge } from '../../components/ui/StatusBadge';
import { useToast } from '../../components/ui/ToastProvider';
import { useQueueRealtime, useSocket } from '../../hooks/useSocket';
import { ticketApi } from '../../services/ticketApi';
import type { ApiTicketDetail } from '../../types/api';
import { formatDurationSec, formatShortDateTime } from '../../utils/formatters';

const LIFECYCLE_STEPS = ['Joined', 'Waiting', 'Called', 'Serving', 'Served'] as const;

export function DigitalTicketPage() {
  const { ticketId } = useParams<{ ticketId?: string }>();
  const { showToast } = useToast();
  const { diagnostics } = useSocket();

  const [ticket, setTicket] = useState<ApiTicketDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [cancelModalOpen, setCancelModalOpen] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const syncTimerRef = useRef<number | null>(null);
  const calledToastShownForRef = useRef<string | null>(null);

  const loadTicket = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      setError(null);
      try {
        if (ticketId) {
          const data = await ticketApi.getById(ticketId);
          setTicket(data);
        } else {
          const my = await ticketApi.getMyTickets();
          setTicket(my.activeTickets[0] ?? my.historyTickets[0] ?? null);
        }
      } catch (err) {
        const axiosErr = err as AxiosError<{ error?: { message?: string } }>;
        setError(axiosErr.response?.data?.error?.message || 'Unable to load digital ticket.');
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [ticketId]
  );

  useEffect(() => {
    void loadTicket();
    return () => {
      if (syncTimerRef.current !== null) {
        window.clearTimeout(syncTimerRef.current);
      }
    };
  }, [loadTicket]);

  const scheduleAuthoritativeSync = useCallback(() => {
    if (syncTimerRef.current !== null) {
      window.clearTimeout(syncTimerRef.current);
    }
    syncTimerRef.current = window.setTimeout(() => {
      syncTimerRef.current = null;
      void loadTicket(true);
    }, 120);
  }, [loadTicket]);

  // Real-time Socket.IO subscription for this ticket's queue + reconnect REST resync
  useQueueRealtime(ticket?.queueId, (eventName, payload) => {
    if (
      eventName === 'ticket_called' &&
      payload &&
      typeof payload === 'object' &&
      'id' in payload &&
      (payload as { id?: string }).id === ticket?.id &&
      calledToastShownForRef.current !== ticket?.id
    ) {
      calledToastShownForRef.current = ticket?.id ?? null;
      showToast({
        title: `Ticket #${ticket?.ticketNumber} Called`,
        message: 'Please proceed to the service counter now.',
        tone: 'success',
      });
    }
    scheduleAuthoritativeSync();
  });

  const handleCancelTicket = async () => {
    if (!ticket) return;
    setCancelling(true);
    try {
      const updated = await ticketApi.cancel(ticket.id);
      setTicket(updated);
      setCancelModalOpen(false);
      showToast({
        title: 'Ticket cancelled',
        message: `Ticket #${updated.ticketNumber} has been cancelled.`,
        tone: 'info',
      });
    } catch (err) {
      const axiosErr = err as AxiosError<{ error?: { message?: string } }>;
      showToast({
        title: 'Cancellation failed',
        message: axiosErr.response?.data?.error?.message || 'Unable to cancel this ticket.',
        tone: 'error',
      });
    } finally {
      setCancelling(false);
    }
  };

  if (loading) {
    return <SkeletonCard />;
  }

  if (error) {
    return <ErrorState message={error} onRetry={() => void loadTicket()} />;
  }

  if (!ticket) {
    return (
      <EmptyState
        title="No active ticket found"
        description="Join an open queue to receive a live digital ticket."
        actionLabel="Join a Queue"
        onAction={() => {
          window.location.href = '/customer/join';
        }}
      />
    );
  }

  const activeStepIndex =
    ticket.status === 'SERVED'
      ? 4
      : ticket.status === 'SERVING'
        ? 3
        : ticket.status === 'CALLED'
          ? 2
          : ticket.status === 'WAITING'
            ? 1
            : 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/customer"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-[#0B162C]"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Customer Dashboard
        </Link>
        <Button variant="outline" size="sm" onClick={() => void loadTicket(true)}>
          <RefreshCw className="h-3.5 w-3.5" />
          Refresh Status
        </Button>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="lg:col-span-8">
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="bg-[#0B162C] px-6 py-6 text-white sm:px-8">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-sky-300">
                    {ticket.businessName}
                  </p>
                  <h1 className="mt-1 text-xl font-semibold sm:text-2xl">{ticket.queueName}</h1>
                </div>
                <TicketStatusBadge status={ticket.status} />
              </div>

              <div className="mt-6 flex flex-wrap items-end justify-between gap-4 border-t border-[#1E335A] pt-5">
                <div>
                  <p className="text-xs uppercase tracking-wider text-slate-300">Ticket Number</p>
                  <p className="tabular-nums mt-1 text-4xl font-bold tracking-tight text-white sm:text-5xl">
                    #{ticket.ticketNumber}
                  </p>
                </div>
                <div className="text-left sm:text-right">
                  <p className="text-xs text-slate-300">Joined At</p>
                  <p className="mt-0.5 text-sm font-medium text-white">
                    {formatShortDateTime(ticket.joinedAt)}
                  </p>
                  {ticket.nowServingTicketNumber !== null && (
                    <p className="mt-0.5 text-xs text-sky-300">
                      Now Serving: #{ticket.nowServingTicketNumber}
                    </p>
                  )}
                </div>
              </div>
            </div>

            <div className="p-6 sm:p-8">
              {ticket.status === 'CALLED' && (
                <div className="mb-6 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm font-medium text-amber-900">
                  Your ticket (#{ticket.ticketNumber}) has been called! Please proceed to the counter.
                </div>
              )}

              <div className="grid gap-4 sm:grid-cols-3">
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                  <p className="text-xs font-medium text-slate-500">Queue Position</p>
                  <p className="tabular-nums mt-1.5 text-2xl font-semibold text-[#0B162C]">
                    {ticket.queuePosition !== null ? `#${ticket.queuePosition}` : '—'}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">Current rank in queue</p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                  <p className="text-xs font-medium text-slate-500">People Ahead</p>
                  <p className="tabular-nums mt-1.5 text-2xl font-semibold text-[#0B162C]">
                    {ticket.peopleAhead !== null ? ticket.peopleAhead : '—'}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">Waiting + in-progress ahead</p>
                </div>
                <div className="rounded-xl border border-[#C9DCF6] bg-[#EEF4FC]/70 p-4">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-medium text-[#1D4696]">Estimated Wait</p>
                    <EstimationSourceBadge
                      source={ticket.estimationSource}
                      modelVersion={ticket.predictionModelVersion}
                    />
                  </div>
                  <p className="tabular-nums mt-1.5 text-2xl font-semibold text-[#0B162C]">
                    {ticket.status === 'WAITING'
                      ? formatDurationSec(ticket.estimatedWaitSeconds)
                      : '0 min'}
                  </p>
                  <p className="tabular-nums mt-1 text-xs text-slate-600">
                    Pace: {formatDurationSec(ticket.effectiveServiceTimeSec)}/ticket · Estimate only
                  </p>
                </div>
              </div>

              <div className="mt-8 border-t border-slate-100 pt-6">
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Ticket Lifecycle
                </p>
                <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-5 sm:gap-2">
                  {LIFECYCLE_STEPS.map((label, idx) => {
                    const completed = idx <= activeStepIndex;
                    return (
                      <div key={label} className="space-y-2">
                        <div
                          className={`h-1.5 rounded-full ${
                            completed ? 'bg-[#2558B8]' : 'bg-slate-200'
                          }`}
                        />
                        <div className="flex items-center gap-1">
                          <CheckCircle2
                            className={`h-3.5 w-3.5 shrink-0 ${
                              completed ? 'text-[#2558B8]' : 'text-slate-300'
                            }`}
                          />
                          <span
                            className={`truncate text-xs font-medium ${
                              completed ? 'text-slate-900' : 'text-slate-400'
                            }`}
                          >
                            {label}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-5">
                <p className="flex items-center gap-1.5 text-xs text-slate-500">
                  <Radio
                    className={`h-3.5 w-3.5 ${
                      diagnostics.connectionState === 'connected'
                        ? 'text-emerald-600'
                        : 'text-amber-500'
                    }`}
                  />
                  {diagnostics.connectionState === 'connected'
                    ? `Live real-time sync active${
                        diagnostics.latencyMs !== null ? ` (${diagnostics.latencyMs} ms)` : ''
                      }.`
                    : 'Connection interrupted — will automatically resynchronize when back online.'}
                </p>
                {ticket.status === 'WAITING' && (
                  <Button
                    variant="danger"
                    size="sm"
                    onClick={() => setCancelModalOpen(true)}
                  >
                    <XCircle className="h-4 w-4" />
                    Cancel Ticket
                  </Button>
                )}
              </div>
            </div>
          </div>
        </div>

        <div className="space-y-6 lg:col-span-4">
          <Card title="Counter Verification QR" subtitle="Present when called to the counter">
            <div className="flex flex-col items-center">
              <QrCodePreview
                value={`${window.location.origin}/q/${ticket.queuePublicCode}`}
                size={160}
                label={`Ticket #${ticket.ticketNumber}`}
              />
            </div>
          </Card>

          <Card title="Location Details">
            <p className="text-sm font-medium text-slate-900">{ticket.businessName}</p>
            <p className="mt-1 text-xs text-slate-500">{ticket.businessAddress}</p>
          </Card>
        </div>
      </div>

      <Modal
        open={cancelModalOpen}
        onClose={() => setCancelModalOpen(false)}
        title={`Cancel Ticket #${ticket.ticketNumber}?`}
        subtitle="Only WAITING tickets can be cancelled."
        size="sm"
        footer={
          <>
            <Button variant="outline" onClick={() => setCancelModalOpen(false)}>
              Keep Ticket
            </Button>
            <Button
              variant="danger"
              loading={cancelling}
              onClick={() => void handleCancelTicket()}
            >
              Confirm Cancel
            </Button>
          </>
        }
      >
        <p className="text-sm text-slate-600">
          You will release your spot in {ticket.queueName}. You may rejoin anytime while the queue is open.
        </p>
      </Modal>
    </div>
  );
}
