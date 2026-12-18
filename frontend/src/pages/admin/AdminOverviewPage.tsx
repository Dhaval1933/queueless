import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AxiosError } from 'axios';
import { ArrowRight, Building2, ClipboardList, PauseCircle, PlayCircle } from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { DataTable, type DataTableColumn } from '../../components/ui/DataTable';
import { ErrorState } from '../../components/ui/ErrorState';
import { SkeletonStatGrid } from '../../components/ui/Skeleton';
import { StatCard } from '../../components/ui/StatCard';
import { QueueStatusBadge } from '../../components/ui/StatusBadge';
import { businessApi } from '../../services/businessApi';
import { queueApi } from '../../services/queueApi';
import type { ApiBusiness, ApiQueue } from '../../types/api';
import { formatDurationSec } from '../../utils/formatters';

interface QueueRow extends ApiQueue {
  businessName: string;
}

export function AdminOverviewPage() {
  const [businesses, setBusinesses] = useState<ApiBusiness[]>([]);
  const [queues, setQueues] = useState<QueueRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const owned = await businessApi.listMine();
      setBusinesses(owned);

      const perBusinessQueues = await Promise.all(
        owned.map(async (biz) => {
          const items = await queueApi.listByBusiness(biz.id);
          return items.map((q) => ({ ...q, businessName: biz.name }));
        })
      );
      setQueues(perBusinessQueues.flat());
    } catch (err) {
      const axiosErr = err as AxiosError<{ error?: { message?: string } }>;
      setError(axiosErr.response?.data?.error?.message || 'Failed to load admin overview.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  const openQueuesCount = queues.filter((q) => q.status === 'OPEN').length;
  const pausedOrClosedCount = queues.filter((q) => q.status !== 'OPEN').length;

  const columns: DataTableColumn<QueueRow>[] = [
    {
      key: 'name',
      header: 'Queue',
      render: (row) => (
        <div>
          <p className="font-semibold text-slate-900">{row.name}</p>
          <p className="text-xs text-slate-500">{row.businessName}</p>
        </div>
      ),
    },
    {
      key: 'duration',
      header: 'Default Service Duration',
      render: (row) => (
        <span className="tabular-nums text-xs font-medium text-slate-800">
          {formatDurationSec(row.averageServiceTime)}
        </span>
      ),
    },
    {
      key: 'counter',
      header: 'Ticket Counter',
      render: (row) => (
        <span className="tabular-nums text-xs font-medium text-slate-700">
          #{row.currentTicketCounter}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (row) => <QueueStatusBadge status={row.status} />,
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#0B162C]">Admin Overview</h1>
          <p className="mt-1 text-sm text-slate-500">
            Live summary of your owned businesses, active queues, and staff operations.
          </p>
        </div>
        <div className="flex flex-wrap gap-2.5">
          <Link to="/admin/businesses">
            <Button variant="outline">Manage Businesses</Button>
          </Link>
          <Link to="/admin/queues">
            <Button variant="primary">
              Manage Queues
              <ArrowRight className="h-4 w-4" />
            </Button>
          </Link>
        </div>
      </div>

      {error && <ErrorState message={error} onRetry={() => void loadOverview()} />}

      {loading ? (
        <SkeletonStatGrid count={4} />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard
            label="Owned Businesses"
            value={businesses.length}
            icon={<Building2 className="h-4 w-4" />}
            helper="Registered under your admin account"
          />
          <StatCard
            label="Total Queues"
            value={queues.length}
            icon={<ClipboardList className="h-4 w-4" />}
            helper="Across all owned locations"
          />
          <StatCard
            label="Open Queues"
            value={openQueuesCount}
            delta={openQueuesCount > 0 ? 'Accepting' : 'None'}
            deltaTone={openQueuesCount > 0 ? 'success' : 'neutral'}
            icon={<PlayCircle className="h-4 w-4" />}
          />
          <StatCard
            label="Paused / Closed"
            value={pausedOrClosedCount}
            icon={<PauseCircle className="h-4 w-4" />}
            helper="Can be resumed or activated anytime"
          />
        </div>
      )}

      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-[#0B162C]">Your Queues</h2>
          <Link to="/admin/staff" className="text-xs font-medium text-[#2558B8] hover:underline">
            Assign staff →
          </Link>
        </div>
        <DataTable
          columns={columns}
          data={queues}
          keyExtractor={(row) => row._id}
          isLoading={loading}
          emptyTitle="No queues configured yet"
          emptyDescription="Create a business first, then configure your service queues."
          emptyActionLabel="Create Business"
          onEmptyAction={() => {
            window.location.href = '/admin/businesses';
          }}
        />
      </div>
    </div>
  );
}
