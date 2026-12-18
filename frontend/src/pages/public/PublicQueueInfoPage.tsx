import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { AxiosError } from 'axios';
import { ArrowLeft, ArrowRight, Clock } from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { ErrorState } from '../../components/ui/ErrorState';
import { QrCodePreview } from '../../components/ui/QrCodePreview';
import { SkeletonCard } from '../../components/ui/Skeleton';
import { QueueStatusBadge } from '../../components/ui/StatusBadge';
import { queueApi } from '../../services/queueApi';
import type { ApiQueue } from '../../types/api';
import { formatDurationSec } from '../../utils/formatters';

export function PublicQueueInfoPage() {
  const { queueId } = useParams<{ queueId: string }>();
  const [queue, setQueue] = useState<ApiQueue | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadQueue = useCallback(async () => {
    if (!queueId) return;
    setLoading(true);
    setError(null);
    try {
      const data = await queueApi.getById(queueId);
      setQueue(data);
    } catch (err) {
      const axiosErr = err as AxiosError<{ error?: { message?: string } }>;
      setError(axiosErr.response?.data?.error?.message || 'Unable to load queue details.');
    } finally {
      setLoading(false);
    }
  }, [queueId]);

  useEffect(() => {
    void loadQueue();
  }, [loadQueue]);

  if (loading) {
    return (
      <div className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6">
        <SkeletonCard />
      </div>
    );
  }

  if (error || !queue) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6">
        <ErrorState
          title="Queue unavailable"
          message={error || 'The requested queue could not be found.'}
          onRetry={() => void loadQueue()}
        />
      </div>
    );
  }

  const bizObj = typeof queue.businessId === 'string' ? null : queue.businessId;
  const businessId = bizObj ? bizObj._id : (queue.businessId as string);
  const businessName = bizObj ? bizObj.name : 'Service Location';

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to={`/businesses/${businessId}`}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-[#0B162C]"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to {businessName}
        </Link>
        <Badge tone="info" dot>
          Queue Information
        </Badge>
      </div>

      <div className="mt-4 grid gap-6 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-8">
          <div className="rounded-2xl border border-[#1E335A] bg-[#0B162C] p-6 text-white sm:p-8">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-sky-300">
                  {businessName}
                </p>
                <h1 className="mt-1 text-2xl font-semibold sm:text-3xl">{queue.name}</h1>
                {queue.description && (
                  <p className="mt-2 text-sm text-slate-300">{queue.description}</p>
                )}
              </div>
              <QueueStatusBadge status={queue.status} />
            </div>

            <div className="mt-8 grid gap-4 rounded-xl bg-[#132342] p-5 sm:grid-cols-2">
              <div>
                <p className="text-xs font-medium uppercase tracking-wider text-slate-300">
                  Default Service Duration
                </p>
                <p className="tabular-nums mt-2 flex items-center gap-2 text-3xl font-semibold text-white">
                  <Clock className="h-6 w-6 text-sky-300" />
                  {formatDurationSec(queue.averageServiceTime)}
                </p>
              </div>
              <div className="border-t border-[#1E335A] pt-4 sm:border-t-0 sm:border-l sm:pt-0 sm:pl-6">
                <p className="text-xs font-medium uppercase tracking-wider text-slate-300">
                  Current Ticket Counter
                </p>
                <p className="tabular-nums mt-2 text-3xl font-semibold text-white">
                  #{queue.currentTicketCounter}
                </p>
              </div>
            </div>
          </div>
        </div>

        <div className="space-y-6 lg:col-span-4">
          <Card title="Join Virtually" subtitle="Reserve your place in this queue">
            <div className="flex flex-col items-center text-center">
              <QrCodePreview
                value={`${window.location.origin}/q/${queue.publicCode}`}
                size={160}
                label={queue.publicCode}
              />
              <p className="mt-4 text-xs text-slate-500">
                Scan this QR code or continue directly to receive an atomic ticket number and live wait updates.
              </p>
              <Link to={`/q/${queue.publicCode}`} className="mt-5 w-full">
                <Button variant="primary" size="lg" className="w-full" disabled={queue.status !== 'OPEN'}>
                  Join This Queue
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </Link>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
