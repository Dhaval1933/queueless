import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Clock, Info, Radio, Users } from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { ErrorState } from '../../components/ui/ErrorState';
import { QrCodePreview } from '../../components/ui/QrCodePreview';
import {
  LoadTierBadge,
  PredictionSourceBadge,
  QueueStatusBadge,
} from '../../components/ui/StatusBadge';
import { PLACEHOLDER_QUEUES, PLACEHOLDER_TICKETS } from '../../data/placeholderData';
import { formatDurationSec } from '../../utils/formatters';

export function PublicQueueInfoPage() {
  const { queueId } = useParams<{ queueId: string }>();
  const navigate = useNavigate();

  const queue = PLACEHOLDER_QUEUES.find((q) => q.id === queueId) ?? PLACEHOLDER_QUEUES[0];

  if (!queue) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6">
        <ErrorState
          title="Queue not found"
          code="QUEUE_404"
          message={`Queue "${queueId}" could not be found.`}
          onRetry={() => navigate('/businesses')}
        />
      </div>
    );
  }

  const upcomingTickets = PLACEHOLDER_TICKETS.filter(
    (t) => t.queueId === queue.id && (t.status === 'WAITING' || t.status === 'CALLED')
  );

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to={`/businesses/${queue.businessId}`}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-[#0B162C]"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to {queue.businessName}
        </Link>
        <Badge tone="info" dot>
          Live Queue Board
        </Badge>
      </div>

      <div className="mt-4 grid gap-6 lg:grid-cols-12">
        {/* Left Main Wallboard */}
        <div className="space-y-6 lg:col-span-8">
          {/* Deep Navy Now Serving Banner */}
          <div className="rounded-2xl border border-[#1E335A] bg-[#0B162C] p-6 text-white sm:p-8">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-sky-300">
                  {queue.businessName}
                </p>
                <h1 className="mt-1 text-2xl font-semibold sm:text-3xl">{queue.name}</h1>
              </div>
              <div className="flex items-center gap-2">
                <LoadTierBadge tier={queue.loadTier} />
                <QueueStatusBadge status={queue.status} />
              </div>
            </div>

            <div className="mt-8 grid gap-4 rounded-xl bg-[#132342] p-5 sm:grid-cols-2 sm:items-center">
              <div>
                <p className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wider text-slate-300">
                  <Radio className="h-3.5 w-3.5 text-emerald-400" />
                  Now Serving
                </p>
                <p className="tabular-nums mt-2 text-4xl font-bold tracking-tight text-white sm:text-5xl">
                  {queue.nowServingCode ?? '—'}
                </p>
                <p className="mt-1 text-sm text-sky-200">
                  {queue.nowServingCounter ?? 'Awaiting next counter call'}
                </p>
              </div>
              <div className="border-t border-[#1E335A] pt-4 sm:border-t-0 sm:border-l sm:pt-0 sm:pl-6">
                <p className="text-xs font-medium uppercase tracking-wider text-slate-300">
                  Next Expected Wait
                </p>
                <p className="tabular-nums mt-2 text-3xl font-semibold text-white">
                  {queue.status === 'CLOSED' ? 'Closed' : formatDurationSec(queue.estimatedWaitSec)}
                </p>
                {queue.status !== 'CLOSED' && (
                  <p className="mt-1 text-xs text-slate-300">
                    Confidence interval: {formatDurationSec(queue.confidenceLowSec)} –{' '}
                    {formatDurationSec(queue.confidenceHighSec)}
                  </p>
                )}
              </div>
            </div>
          </div>

          {/* Key Queue Metrics */}
          <div className="grid gap-4 sm:grid-cols-3">
            <Card>
              <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
                Waiting Ahead
              </p>
              <p className="tabular-nums mt-2 flex items-center gap-2 text-2xl font-semibold text-[#0B162C]">
                <Users className="h-5 w-5 text-[#2558B8]" />
                {queue.waitingCount} / {queue.maxCapacity}
              </p>
            </Card>
            <Card>
              <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
                Active Staff
              </p>
              <p className="tabular-nums mt-2 text-2xl font-semibold text-[#0B162C]">
                {queue.activeStaffCount} counters
              </p>
            </Card>
            <Card>
              <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
                Avg Service Time
              </p>
              <p className="tabular-nums mt-2 flex items-center gap-2 text-2xl font-semibold text-[#0B162C]">
                <Clock className="h-5 w-5 text-[#2558B8]" />
                {formatDurationSec(queue.avgServiceTimeSec)}
              </p>
            </Card>
          </div>

          {/* Up Next Strip */}
          <Card
            title="Up Next in Queue"
            subtitle="Anonymized ticket codes approaching service call"
            action={<PredictionSourceBadge source={queue.predictionSource} />}
          >
            {upcomingTickets.length === 0 ? (
              <p className="text-sm text-slate-500">
                No waiting tickets right now — new arrivals will be served immediately.
              </p>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2">
                {upcomingTickets.map((tkt) => (
                  <div
                    key={tkt.id}
                    className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50/70 px-4 py-3"
                  >
                    <div>
                      <p className="tabular-nums text-sm font-semibold text-[#0B162C]">
                        {tkt.displayCode}
                      </p>
                      <p className="text-xs text-slate-500">
                        {tkt.status === 'CALLED'
                          ? `Called to ${tkt.counterLabel}`
                          : `Position #${tkt.positionAhead}`}
                      </p>
                    </div>
                    <Badge tone={tkt.status === 'CALLED' ? 'warning' : 'info'}>
                      {tkt.status === 'CALLED'
                        ? 'Called'
                        : formatDurationSec(tkt.estimatedWaitSec)}
                    </Badge>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>

        {/* Right Join & QR Column */}
        <div className="space-y-6 lg:col-span-4">
          <Card title="Join Virtually" subtitle="Reserve your place in line from your device">
            <div className="flex flex-col items-center text-center">
              <QrCodePreview value={queue.qrToken} size={172} label={queue.qrToken} />
              <p className="mt-4 text-xs leading-relaxed text-slate-500">
                Scan this QR code at the entrance or continue directly online to receive your digital ticket.
              </p>
              <Link to={`/customer/join/${queue.id}`} className="mt-5 w-full">
                <Button variant="primary" size="lg" className="w-full" disabled={queue.status === 'CLOSED'}>
                  Join This Queue
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </Link>
            </div>
          </Card>

          <Card title="Queue Guidelines">
            <ul className="space-y-2.5 text-xs leading-relaxed text-slate-600">
              <li className="flex items-start gap-2">
                <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#2558B8]" />
                <span>One active ticket per customer is permitted per queue.</span>
              </li>
              <li className="flex items-start gap-2">
                <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#2558B8]" />
                <span>Please arrive near your counter when you reach position #2.</span>
              </li>
              <li className="flex items-start gap-2">
                <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#2558B8]" />
                <span>Skipped tickets may be recalled up to 2 times before no-show.</span>
              </li>
            </ul>
          </Card>
        </div>
      </div>
    </div>
  );
}
