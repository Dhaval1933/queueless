import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  CheckCircle2,
  PauseCircle,
  PhoneCall,
  Play,
  RotateCcw,
  SkipForward,
  UserX,
  Users,
} from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { SelectInput } from '../../components/ui/FormFields';
import { Modal } from '../../components/ui/Modal';
import { QueueStatusBadge, TicketStatusBadge } from '../../components/ui/StatusBadge';
import { useToast } from '../../components/ui/ToastProvider';
import { PLACEHOLDER_QUEUES, PLACEHOLDER_TICKETS } from '../../data/placeholderData';
import type { QueueStatus } from '../../types/domain';
import { formatDurationSec, formatShortTime } from '../../utils/formatters';

export function StaffQueueManagementPage() {
  const { queueId } = useParams<{ queueId?: string }>();
  const navigate = useNavigate();
  const { showToast } = useToast();

  const queue =
    PLACEHOLDER_QUEUES.find((q) => q.id === queueId) ?? PLACEHOLDER_QUEUES[0];
  const [queueStatus, setQueueStatus] = useState<QueueStatus>(queue.status);
  const [closeModalOpen, setCloseModalOpen] = useState(false);
  const [noShowModalOpen, setNoShowModalOpen] = useState(false);

  const activeTicket =
    PLACEHOLDER_TICKETS.find((t) => t.queueId === queue.id && t.status === 'SERVING') ??
    PLACEHOLDER_TICKETS[1];
  const calledTicket = PLACEHOLDER_TICKETS.find(
    (t) => t.queueId === queue.id && t.status === 'CALLED'
  );
  const nextWaiting = PLACEHOLDER_TICKETS.filter(
    (t) => t.queueId === queue.id && t.status === 'WAITING'
  );

  const triggerActionToast = (title: string, message: string, tone: 'info' | 'success' | 'warning' = 'info') => {
    showToast({ title, message, tone });
  };

  return (
    <div className="space-y-6">
      {/* Header & Queue Switcher */}
      <div className="flex flex-col justify-between gap-4 border-b border-slate-200 pb-5 lg:flex-row lg:items-center">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-semibold tracking-tight text-[#0B162C]">
              Queue Management Console
            </h1>
            <QueueStatusBadge status={queueStatus} />
          </div>
          <p className="mt-1 text-sm text-slate-500">
            {queue.businessName} · {queue.name} ({queue.code})
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <SelectInput
            value={queue.id}
            onChange={(e) => navigate(`/staff/queues/${e.target.value}`)}
            className="w-full sm:w-64"
            aria-label="Select queue"
          >
            {PLACEHOLDER_QUEUES.slice(0, 5).map((q) => (
              <option key={q.id} value={q.id}>
                {q.name} ({q.prefix})
              </option>
            ))}
          </SelectInput>
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              const next = queueStatus === 'OPEN' ? 'PAUSED' : 'OPEN';
              setQueueStatus(next);
              triggerActionToast(
                `Queue ${next === 'OPEN' ? 'Resumed' : 'Paused'}`,
                `${queue.name} status set to ${next} (UI preview).`,
                next === 'OPEN' ? 'success' : 'warning'
              );
            }}
          >
            <PauseCircle className="h-4 w-4" />
            {queueStatus === 'OPEN' ? 'Pause Queue' : 'Resume Queue'}
          </Button>
          <Button variant="danger" size="sm" onClick={() => setCloseModalOpen(true)}>
            Close Queue
          </Button>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left Operational Desk */}
        <div className="space-y-6 lg:col-span-7">
          {/* Primary Call Next & Active Ticket Card */}
          <Card
            title="Active Counter Desk · Counter 2"
            subtitle="Atomic Call Next and single-ticket lifecycle actions"
            action={
              <Button
                variant="primary"
                onClick={() =>
                  triggerActionToast(
                    'Call Next Triggered',
                    'Atomic claim preview: next waiting ticket A-044 -> Counter 2.',
                    'success'
                  )
                }
              >
                <PhoneCall className="h-4 w-4" />
                Call Next Ticket
              </Button>
            }
          >
            <div className="rounded-xl border border-[#1E335A] bg-[#0B162C] p-5 text-white">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-medium uppercase tracking-wider text-sky-300">
                    Active Ticket
                  </p>
                  <div className="mt-1 flex items-baseline gap-3">
                    <span className="tabular-nums text-4xl font-bold tracking-tight">
                      {activeTicket.displayCode}
                    </span>
                    <span className="text-sm text-slate-300">{activeTicket.customerName}</span>
                  </div>
                </div>
                <TicketStatusBadge status={activeTicket.status} />
              </div>
              <div className="mt-4 flex flex-wrap gap-4 border-t border-[#1E335A] pt-3 text-xs text-slate-300">
                <span>Joined: {formatShortTime(activeTicket.joinedAt)}</span>
                <span>Counter: {activeTicket.counterLabel ?? 'Counter 2'}</span>
                <span>Priority: {activeTicket.priority}</span>
              </div>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
              <Button
                variant="primary"
                onClick={() =>
                  triggerActionToast(
                    'Service Completed',
                    `Completed ${activeTicket.displayCode} and recorded service duration.`,
                    'success'
                  )
                }
              >
                <CheckCircle2 className="h-4 w-4" />
                Complete
              </Button>
              <Button
                variant="outline"
                onClick={() =>
                  triggerActionToast(
                    'Serving Started',
                    `Marked ${calledTicket?.displayCode ?? activeTicket.displayCode} as SERVING.`,
                    'info'
                  )
                }
              >
                <Play className="h-4 w-4" />
                Start Serving
              </Button>
              <Button
                variant="outline"
                onClick={() =>
                  triggerActionToast(
                    'Customer Recalled',
                    `Sent recall alert for ${calledTicket?.displayCode ?? activeTicket.displayCode}.`,
                    'info'
                  )
                }
              >
                <RotateCcw className="h-4 w-4" />
                Recall
              </Button>
              <Button
                variant="secondary"
                onClick={() =>
                  triggerActionToast(
                    'Ticket Skipped',
                    `Moved ${calledTicket?.displayCode ?? activeTicket.displayCode} to SKIPPED list.`,
                    'warning'
                  )
                }
              >
                <SkipForward className="h-4 w-4" />
                Skip
              </Button>
              <Button variant="danger" onClick={() => setNoShowModalOpen(true)}>
                <UserX className="h-4 w-4" />
                No-Show
              </Button>
            </div>
          </Card>

          {/* Recently Called Card */}
          {calledTicket && (
            <Card
              title="Awaiting Arrival at Counter"
              subtitle="Recently called ticket pending check-in"
              action={<TicketStatusBadge status={calledTicket.status} />}
            >
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <p className="tabular-nums text-xl font-bold text-[#0B162C]">
                    {calledTicket.displayCode} · {calledTicket.customerName}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    Called to {calledTicket.counterLabel} · Recalls: {calledTicket.recallCount}
                  </p>
                </div>
                <div className="flex gap-2">
                  <Button
                    variant="navy"
                    size="sm"
                    onClick={() =>
                      triggerActionToast(
                        'Serving Started',
                        `${calledTicket.displayCode} is now SERVING at ${calledTicket.counterLabel}.`,
                        'success'
                      )
                    }
                  >
                    Serve Now
                  </Button>
                </div>
              </div>
            </Card>
          )}
        </div>

        {/* Right Waiting Preview & Queue Telemetry */}
        <div className="space-y-6 lg:col-span-5">
          <Card
            title="Next in Line"
            subtitle="Ordered by priority and atomic sequence number"
            action={
              <Link
                to="/staff/waiting"
                className="text-xs font-medium text-[#2558B8] hover:underline"
              >
                Full list →
              </Link>
            }
          >
            <div className="divide-y divide-slate-100">
              {nextWaiting.map((t) => (
                <div
                  key={t.id}
                  className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="tabular-nums font-semibold text-[#0B162C]">
                        {t.displayCode}
                      </span>
                      {t.priority === 'PRIORITY' && <Badge tone="warning">Priority</Badge>}
                    </div>
                    <p className="text-xs text-slate-500">
                      {t.customerName} · Joined {formatShortTime(t.joinedAt)}
                    </p>
                  </div>
                  <span className="tabular-nums text-xs font-medium text-slate-600">
                    ETA {formatDurationSec(t.estimatedWaitSec)}
                  </span>
                </div>
              ))}
            </div>
          </Card>

          <Card title="Queue Telemetry">
            <div className="space-y-3 text-sm">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-2 text-slate-500">
                  <Users className="h-4 w-4 text-[#2558B8]" />
                  Capacity Usage
                </span>
                <span className="tabular-nums font-semibold text-slate-900">
                  {queue.waitingCount} / {queue.maxCapacity}
                </span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                <div
                  className="h-full rounded-full bg-[#2558B8]"
                  style={{
                    width: `${Math.min(100, Math.round((queue.waitingCount / queue.maxCapacity) * 100))}%`,
                  }}
                />
              </div>
              <div className="flex items-center justify-between pt-1 text-xs text-slate-600">
                <span>Active Staff</span>
                <span className="tabular-nums font-semibold text-slate-900">
                  {queue.activeStaffCount} counters
                </span>
              </div>
              <div className="flex items-center justify-between text-xs text-slate-600">
                <span>Rolling Avg Service</span>
                <span className="tabular-nums font-semibold text-slate-900">
                  {formatDurationSec(queue.avgServiceTimeSec)}
                </span>
              </div>
            </div>
          </Card>
        </div>
      </div>

      {/* Close Queue Confirmation Modal */}
      <Modal
        open={closeModalOpen}
        onClose={() => setCloseModalOpen(false)}
        title={`Close ${queue.name}?`}
        subtitle="New customers will no longer be able to join this queue."
        size="sm"
        footer={
          <>
            <Button variant="outline" onClick={() => setCloseModalOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              onClick={() => {
                setQueueStatus('CLOSED');
                setCloseModalOpen(false);
                triggerActionToast(
                  'Queue Closed',
                  `${queue.name} is now CLOSED (UI preview).`,
                  'warning'
                );
              }}
            >
              Confirm Close
            </Button>
          </>
        }
      >
        <p className="text-sm text-slate-600">
          Existing waiting tickets can still be served or cancelled cleanly by staff.
        </p>
      </Modal>

      {/* No-Show Confirmation Modal */}
      <Modal
        open={noShowModalOpen}
        onClose={() => setNoShowModalOpen(false)}
        title="Mark Ticket as No-Show?"
        subtitle="This transitions the ticket to a terminal NO_SHOW state."
        size="sm"
        footer={
          <>
            <Button variant="outline" onClick={() => setNoShowModalOpen(false)}>
              Keep Active
            </Button>
            <Button
              variant="danger"
              onClick={() => {
                setNoShowModalOpen(false);
                triggerActionToast(
                  'Marked No-Show',
                  `${calledTicket?.displayCode ?? activeTicket.displayCode} recorded as NO_SHOW.`,
                  'warning'
                );
              }}
            >
              Confirm No-Show
            </Button>
          </>
        }
      >
        <p className="text-sm text-slate-600">
          Consider using Recall or Skip if the visitor may still be walking to the counter.
        </p>
      </Modal>
    </div>
  );
}
