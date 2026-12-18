import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, Clock, Radio, Wifi, XCircle } from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { Modal } from '../../components/ui/Modal';
import { QrCodePreview } from '../../components/ui/QrCodePreview';
import { PredictionSourceBadge, TicketStatusBadge } from '../../components/ui/StatusBadge';
import { useToast } from '../../components/ui/ToastProvider';
import { PLACEHOLDER_TICKETS } from '../../data/placeholderData';
import { formatDurationSec, formatShortTime } from '../../utils/formatters';

const LIFECYCLE_STEPS = ['Joined', 'Waiting', 'Called', 'Serving', 'Completed'] as const;

export function DigitalTicketPage() {
  const { ticketId } = useParams<{ ticketId?: string }>();
  const { showToast } = useToast();
  const [cancelModalOpen, setCancelModalOpen] = useState(false);

  const ticket =
    PLACEHOLDER_TICKETS.find((t) => t.id === ticketId) ?? PLACEHOLDER_TICKETS[0];

  const activeStepIndex =
    ticket.status === 'COMPLETED'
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
        <Badge tone="success" dot>
          Real-Time Sync Ready
        </Badge>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Main Digital Ticket Pass */}
        <div className="lg:col-span-8">
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            {/* Deep Navy Pass Header */}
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
                    {ticket.displayCode}
                  </p>
                </div>
                <div className="text-left sm:text-right">
                  <p className="text-xs text-slate-300">Holder</p>
                  <p className="mt-0.5 text-sm font-medium text-white">{ticket.customerName}</p>
                  <p className="mt-0.5 text-xs text-slate-400">
                    Issued at {formatShortTime(ticket.joinedAt)}
                  </p>
                </div>
              </div>
            </div>

            {/* Ticket Live Metrics */}
            <div className="p-6 sm:p-8">
              <div className="grid gap-4 sm:grid-cols-3">
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                  <p className="text-xs font-medium text-slate-500">Position Ahead</p>
                  <p className="tabular-nums mt-1.5 text-2xl font-semibold text-[#0B162C]">
                    {ticket.positionAhead}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">Tickets before your turn</p>
                </div>
                <div className="rounded-xl border border-[#C9DCF6] bg-[#EEF4FC]/70 p-4">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-medium text-[#1D4696]">Estimated Wait</p>
                    <PredictionSourceBadge source={ticket.predictionSource} />
                  </div>
                  <p className="tabular-nums mt-1.5 text-2xl font-semibold text-[#0B162C]">
                    {formatDurationSec(ticket.estimatedWaitSec)}
                  </p>
                  <p className="tabular-nums mt-1 text-xs text-slate-600">
                    Range: {formatDurationSec(ticket.confidenceLowSec)} –{' '}
                    {formatDurationSec(ticket.confidenceHighSec)}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                  <p className="text-xs font-medium text-slate-500">Assigned Counter</p>
                  <p className="mt-1.5 text-2xl font-semibold text-[#0B162C]">
                    {ticket.counterLabel ?? 'Pending'}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">Updates when called</p>
                </div>
              </div>

              {/* 5-Stage Lifecycle Stepper */}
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
                  <Clock className="h-3.5 w-3.5 text-slate-400" />
                  Keep this tab open or bookmark the link to monitor live calls.
                </p>
                <Button
                  variant="danger"
                  size="sm"
                  onClick={() => setCancelModalOpen(true)}
                  disabled={['COMPLETED', 'CANCELLED', 'NO_SHOW', 'SERVING'].includes(
                    ticket.status
                  )}
                >
                  <XCircle className="h-4 w-4" />
                  Cancel Ticket
                </Button>
              </div>
            </div>
          </div>
        </div>

        {/* Side Column: QR Pass & Network Diagnostics Preview */}
        <div className="space-y-6 lg:col-span-4">
          <Card title="Counter Verification QR" subtitle="Present when called to the desk">
            <div className="flex flex-col items-center">
              <QrCodePreview value={`${ticket.id}:${ticket.displayCode}`} size={160} label={ticket.displayCode} />
            </div>
          </Card>

          <Card
            title="Connection Diagnostics"
            subtitle="Live channel health preview"
            action={<Badge tone="success" dot>Good</Badge>}
          >
            <div className="space-y-3 text-xs">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-slate-500">
                  <Wifi className="h-3.5 w-3.5 text-[#2558B8]" />
                  Transport
                </span>
                <span className="font-medium text-slate-900">WebSocket</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-slate-500">
                  <Radio className="h-3.5 w-3.5 text-[#2558B8]" />
                  Round-Trip Latency
                </span>
                <span className="tabular-nums font-medium text-slate-900">42 ms</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-500">Subscribed Room</span>
                <span className="font-mono text-[11px] text-slate-700">ticket:{ticket.id}</span>
              </div>
            </div>
          </Card>
        </div>
      </div>

      {/* Cancel Confirmation Modal */}
      <Modal
        open={cancelModalOpen}
        onClose={() => setCancelModalOpen(false)}
        title={`Cancel ticket ${ticket.displayCode}?`}
        subtitle="You will forfeit your current position in General Outpatient Triage."
        size="sm"
        footer={
          <>
            <Button variant="outline" onClick={() => setCancelModalOpen(false)}>
              Keep Ticket
            </Button>
            <Button
              variant="danger"
              onClick={() => {
                setCancelModalOpen(false);
                showToast({
                  title: 'Cancellation UI Preview',
                  message: `Live cancellation for ${ticket.displayCode} will connect to POST /tickets/:id/cancel.`,
                  tone: 'warning',
                });
              }}
            >
              Confirm Cancel
            </Button>
          </>
        }
      >
        <p className="text-sm text-slate-600">
          If you still need service later today, you will need to rejoin the queue and receive a new sequence number.
        </p>
      </Modal>
    </div>
  );
}
