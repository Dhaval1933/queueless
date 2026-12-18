import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { AxiosError } from 'axios';
import { ArrowLeft, ArrowRight, Clock, MapPin } from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import { ErrorState } from '../../components/ui/ErrorState';
import { SkeletonCard } from '../../components/ui/Skeleton';
import { QueueStatusBadge } from '../../components/ui/StatusBadge';
import { businessApi } from '../../services/businessApi';
import type { ApiBusiness, ApiQueue } from '../../types/api';
import { formatDurationSec } from '../../utils/formatters';

const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function BusinessDetailsPage() {
  const { businessId } = useParams<{ businessId: string }>();
  const [business, setBusiness] = useState<ApiBusiness | null>(null);
  const [queues, setQueues] = useState<ApiQueue[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadDetails = useCallback(async () => {
    if (!businessId) return;
    setLoading(true);
    setError(null);
    try {
      const details = await businessApi.getDetails(businessId);
      setBusiness(details.business);
      setQueues(details.queues);
    } catch (err) {
      const axiosErr = err as AxiosError<{ error?: { message?: string } }>;
      setError(axiosErr.response?.data?.error?.message || 'Unable to load business details.');
    } finally {
      setLoading(false);
    }
  }, [businessId]);

  useEffect(() => {
    void loadDetails();
  }, [loadDetails]);

  if (loading) {
    return (
      <div className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
        <SkeletonCard />
        <SkeletonCard />
      </div>
    );
  }

  if (error || !business) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6">
        <ErrorState
          title="Business unavailable"
          message={error || 'The requested business could not be found.'}
          onRetry={() => void loadDetails()}
        />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <Link
        to="/businesses"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-[#0B162C]"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to Businesses
      </Link>

      <Card className="mt-4">
        <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-start">
          <div>
            <Badge tone={business.activeQueueCount > 0 ? 'success' : 'neutral'} dot>
              {business.activeQueueCount} Open Queues
            </Badge>
            <h1 className="mt-3 text-2xl font-semibold tracking-tight text-[#0B162C] sm:text-3xl">
              {business.name}
            </h1>
            <p className="mt-2 max-w-2xl text-sm text-slate-600">
              {business.description || 'Service location managed on QueueLess 2.0.'}
            </p>
            <div className="mt-4 flex flex-wrap gap-x-6 gap-y-2 text-xs text-slate-500">
              <span className="flex items-center gap-1.5">
                <MapPin className="h-3.5 w-3.5 text-slate-400" />
                {business.address}
              </span>
            </div>
          </div>

          {business.operatingHours.length > 0 && (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 sm:min-w-[290px]">
              <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-500">
                <Clock className="h-3.5 w-3.5" />
                Operating Hours
              </p>
              <div className="space-y-1 text-xs">
                {business.operatingHours.map((h) => (
                  <div key={h.dayOfWeek} className="flex justify-between gap-4">
                    <span className="font-medium text-slate-700">{DAY_NAMES[h.dayOfWeek]}</span>
                    <span className="tabular-nums text-slate-600">
                      {h.isClosed ? 'Closed' : `${h.openTime} – ${h.closeTime}`}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </Card>

      <div className="mt-8">
        <h2 className="mb-4 text-lg font-semibold text-[#0B162C]">Service Queues</h2>
        {queues.length === 0 ? (
          <EmptyState
            title="No queues configured"
            description="This business has not opened any service queues yet."
          />
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {queues.map((queue) => (
              <Card key={queue._id}>
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h3 className="text-base font-semibold text-[#0B162C]">{queue.name}</h3>
                    <p className="mt-1 text-xs text-slate-500">
                      {queue.description || 'General service queue'}
                    </p>
                  </div>
                  <QueueStatusBadge status={queue.status} />
                </div>

                <div className="mt-4 grid grid-cols-2 gap-3 rounded-lg border border-slate-200 bg-slate-50/80 p-3.5">
                  <div>
                    <p className="text-[11px] font-medium text-slate-500">Default Service Time</p>
                    <p className="tabular-nums mt-0.5 text-base font-semibold text-slate-900">
                      {formatDurationSec(queue.averageServiceTime)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] font-medium text-slate-500">Tickets Issued</p>
                    <p className="tabular-nums mt-0.5 text-base font-semibold text-slate-900">
                      {queue.currentTicketCounter}
                    </p>
                  </div>
                </div>

                <div className="mt-4 flex justify-end gap-2">
                  <Link to={`/q/${queue.publicCode}`}>
                    <Button variant="primary" size="sm">
                      Open Queue &amp; Join
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Button>
                  </Link>
                </div>
              </Card>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
