import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AxiosError } from 'axios';
import { ArrowRight, Clock, MapPin, Search, Users } from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import { ErrorState } from '../../components/ui/ErrorState';
import { TextInput } from '../../components/ui/FormFields';
import { SkeletonCard } from '../../components/ui/Skeleton';
import { businessApi } from '../../services/businessApi';
import type { ApiBusiness } from '../../types/api';

export function BusinessDiscoveryPage() {
  const [search, setSearch] = useState('');
  const [businesses, setBusinesses] = useState<ApiBusiness[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchBusinesses = useCallback(async (query?: string) => {
    setLoading(true);
    setError(null);
    try {
      const data = await businessApi.listPublic(query);
      setBusinesses(data);
    } catch (err) {
      const axiosErr = err as AxiosError<{ error?: { message?: string } }>;
      setError(axiosErr.response?.data?.error?.message || 'Unable to load businesses.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchBusinesses();
  }, [fetchBusinesses]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void fetchBusinesses(search);
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="flex flex-col justify-between gap-4 border-b border-slate-200 pb-6 sm:flex-row sm:items-end">
        <div>
          <Badge tone="info">Public Directory</Badge>
          <h1 className="mt-2.5 text-2xl font-semibold tracking-tight text-[#0B162C] sm:text-3xl">
            Discover Live Businesses &amp; Queues
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Browse registered service locations and view their active virtual queues.
          </p>
        </div>
        <Link to="/register">
          <Button variant="outline">Create Account</Button>
        </Link>
      </div>

      <Card className="mt-6">
        <form onSubmit={handleSearchSubmit} className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <TextInput
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by business name, address, or description..."
              className="pl-9"
              aria-label="Search businesses"
            />
          </div>
          <div className="flex gap-2">
            <Button type="submit" variant="primary">
              Search
            </Button>
            {search && (
              <Button
                variant="outline"
                onClick={() => {
                  setSearch('');
                  void fetchBusinesses('');
                }}
              >
                Clear
              </Button>
            )}
          </div>
        </form>
      </Card>

      <div className="mt-6">
        {loading ? (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            <SkeletonCard />
            <SkeletonCard />
            <SkeletonCard />
          </div>
        ) : error ? (
          <ErrorState message={error} onRetry={() => void fetchBusinesses(search)} />
        ) : businesses.length === 0 ? (
          <EmptyState
            title="No businesses registered yet"
            description={
              search
                ? `No businesses matched "${search}".`
                : 'No businesses are currently listed in the directory.'
            }
            actionLabel={search ? 'Reset Search' : 'Refresh'}
            onAction={() => {
              setSearch('');
              void fetchBusinesses('');
            }}
          />
        ) : (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {businesses.map((biz) => {
              const openDays = biz.operatingHours.filter((h) => !h.isClosed).length;
              return (
                <article
                  key={biz.id}
                  className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 shadow-2xs transition-colors hover:border-slate-300"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <Badge tone={biz.activeQueueCount > 0 ? 'success' : 'neutral'} dot>
                        {biz.activeQueueCount > 0 ? 'Active Queues' : 'No Open Queues'}
                      </Badge>
                    </div>

                    <h2 className="mt-3.5 text-lg font-semibold text-[#0B162C]">{biz.name}</h2>
                    <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
                      {biz.description || 'Service location managed on QueueLess 2.0.'}
                    </p>

                    <div className="mt-4 space-y-1.5 text-xs text-slate-500">
                      <p className="flex items-center gap-1.5">
                        <MapPin className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                        <span>{biz.address}</span>
                      </p>
                      <p className="flex items-center gap-1.5">
                        <Clock className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                        <span>
                          {biz.operatingHours.length === 0
                            ? 'Schedule pending'
                            : `${openDays} open days / week`}
                        </span>
                      </p>
                    </div>
                  </div>

                  <div className="mt-5 border-t border-slate-100 pt-4">
                    <div className="mb-4 grid grid-cols-2 gap-3 rounded-lg bg-slate-50 p-3">
                      <div>
                        <p className="text-[11px] font-medium text-slate-500">Open Queues</p>
                        <p className="tabular-nums mt-0.5 flex items-center gap-1 text-sm font-semibold text-slate-900">
                          <Users className="h-3.5 w-3.5 text-[#2558B8]" />
                          {biz.activeQueueCount}
                        </p>
                      </div>
                      <div>
                        <p className="text-[11px] font-medium text-slate-500">Total Queues</p>
                        <p className="tabular-nums mt-0.5 text-sm font-semibold text-slate-900">
                          {biz.queueCount}
                        </p>
                      </div>
                    </div>

                    <Link to={`/businesses/${biz.id}`}>
                      <Button variant="navy" className="w-full">
                        View Queues
                        <ArrowRight className="h-4 w-4" />
                      </Button>
                    </Link>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
