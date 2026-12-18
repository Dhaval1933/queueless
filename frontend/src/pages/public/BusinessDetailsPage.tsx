import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Clock, MapPin, ShieldCheck, Users } from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { ErrorState } from '../../components/ui/ErrorState';
import {
  LoadTierBadge,
  PredictionSourceBadge,
  QueueStatusBadge,
} from '../../components/ui/StatusBadge';
import { PLACEHOLDER_BUSINESSES, PLACEHOLDER_QUEUES } from '../../data/placeholderData';
import { formatDurationSec } from '../../utils/formatters';

export function BusinessDetailsPage() {
  const { businessId } = useParams<{ businessId: string }>();
  const navigate = useNavigate();

  const business = PLACEHOLDER_BUSINESSES.find((b) => b.id === businessId);

  if (!business) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6">
        <ErrorState
          title="Business not found"
          code="BIZ_404"
          message={`No business matched identifier "${businessId}".`}
          onRetry={() => navigate('/businesses')}
        />
      </div>
    );
  }

  const queues = PLACEHOLDER_QUEUES.filter((q) => q.businessId === business.id);

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <Link
        to="/businesses"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-[#0B162C]"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to Businesses
      </Link>

      {/* Business Overview Header */}
      <Card className="mt-4">
        <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-center">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="neutral">{business.category}</Badge>
              <Badge tone={business.isActive ? 'success' : 'danger'} dot>
                {business.isActive ? 'Operating Now' : 'Currently Closed'}
              </Badge>
            </div>
            <h1 className="mt-3 text-2xl font-semibold tracking-tight text-[#0B162C] sm:text-3xl">
              {business.name}
            </h1>
            <p className="mt-2 max-w-2xl text-sm text-slate-600">{business.description}</p>
            <div className="mt-4 flex flex-wrap gap-x-6 gap-y-2 text-xs text-slate-500">
              <span className="flex items-center gap-1.5">
                <MapPin className="h-3.5 w-3.5 text-slate-400" />
                {business.address}, {business.city}
              </span>
              <span className="flex items-center gap-1.5">
                <Clock className="h-3.5 w-3.5 text-slate-400" />
                {business.operatingHours} ({business.timezone})
              </span>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:min-w-[320px]">
            <div>
              <p className="text-[11px] font-medium uppercase text-slate-500">Queues</p>
              <p className="tabular-nums mt-1 text-xl font-semibold text-[#0B162C]">
                {queues.length}
              </p>
            </div>
            <div>
              <p className="text-[11px] font-medium uppercase text-slate-500">Counters</p>
              <p className="tabular-nums mt-1 text-xl font-semibold text-[#0B162C]">
                {business.activeCounters}
              </p>
            </div>
            <div>
              <p className="text-[11px] font-medium uppercase text-slate-500">SLA Target</p>
              <p className="tabular-nums mt-1 text-xl font-semibold text-[#0B162C]">
                {formatDurationSec(business.slaTargetWaitSec)}
              </p>
            </div>
          </div>
        </div>
      </Card>

      {/* Queues List */}
      <div className="mt-8">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-semibold text-[#0B162C]">Service Queues</h2>
          <span className="flex items-center gap-1.5 text-xs text-slate-500">
            <ShieldCheck className="h-4 w-4 text-[#2558B8]" />
            Atomic ticket allocation enabled
          </span>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          {queues.map((queue) => (
            <Card key={queue.id}>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="rounded-md bg-[#0B162C] px-2 py-0.5 font-mono text-xs font-semibold text-white">
                      {queue.prefix}
                    </span>
                    <h3 className="text-base font-semibold text-[#0B162C]">{queue.name}</h3>
                  </div>
                  <p className="mt-1 font-mono text-xs text-slate-500">Code: {queue.code}</p>
                </div>
                <div className="flex items-center gap-2">
                  <LoadTierBadge tier={queue.loadTier} />
                  <QueueStatusBadge status={queue.status} />
                </div>
              </div>

              <div className="mt-4 grid grid-cols-3 gap-3 rounded-lg border border-slate-200 bg-slate-50/80 p-3.5">
                <div>
                  <p className="text-[11px] font-medium text-slate-500">Waiting</p>
                  <p className="tabular-nums mt-0.5 flex items-center gap-1 text-base font-semibold text-slate-900">
                    <Users className="h-3.5 w-3.5 text-[#2558B8]" />
                    {queue.waitingCount}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] font-medium text-slate-500">Estimated Wait</p>
                  <p className="tabular-nums mt-0.5 text-base font-semibold text-slate-900">
                    {queue.status === 'CLOSED'
                      ? 'Closed'
                      : formatDurationSec(queue.estimatedWaitSec)}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] font-medium text-slate-500">Active Staff</p>
                  <p className="tabular-nums mt-0.5 text-base font-semibold text-slate-900">
                    {queue.activeStaffCount}
                  </p>
                </div>
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                <PredictionSourceBadge source={queue.predictionSource} />
                <div className="flex items-center gap-2">
                  <Link to={`/queues/${queue.id}`}>
                    <Button variant="outline" size="sm">
                      Queue Info
                    </Button>
                  </Link>
                  <Link to={`/customer/join/${queue.id}`}>
                    <Button
                      variant="primary"
                      size="sm"
                      disabled={queue.status === 'CLOSED'}
                    >
                      Join Queue
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Button>
                  </Link>
                </div>
              </div>
            </Card>
          ))}
        </div>
      </div>
    </div>
  );
}
