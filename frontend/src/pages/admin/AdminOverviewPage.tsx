import { Link } from 'react-router-dom';
import { Activity, AlertTriangle, ArrowRight, CheckCircle2, Clock, Users } from 'lucide-react';
import { ThroughputBarChart } from '../../components/charts/ThroughputBarChart';
import { WaitTimeTrendChart } from '../../components/charts/WaitTimeTrendChart';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { DataTable, type DataTableColumn } from '../../components/ui/DataTable';
import { StatCard } from '../../components/ui/StatCard';
import { LoadTierBadge, QueueStatusBadge } from '../../components/ui/StatusBadge';
import { PLACEHOLDER_QUEUES, PLACEHOLDER_WAIT_TRENDS } from '../../data/placeholderData';
import type { QueueItem } from '../../types/domain';
import { formatDurationSec } from '../../utils/formatters';

export function AdminOverviewPage() {
  const columns: DataTableColumn<QueueItem>[] = [
    {
      key: 'name',
      header: 'Queue',
      render: (row) => (
        <div>
          <p className="font-medium text-slate-900">{row.name}</p>
          <p className="text-xs text-slate-500">{row.businessName}</p>
        </div>
      ),
    },
    {
      key: 'waiting',
      header: 'Waiting',
      render: (row) => (
        <span className="tabular-nums font-medium text-slate-800">
          {row.waitingCount} / {row.maxCapacity}
        </span>
      ),
    },
    {
      key: 'staff',
      header: 'Active Staff',
      render: (row) => <span className="tabular-nums text-slate-700">{row.activeStaffCount}</span>,
    },
    {
      key: 'eta',
      header: 'ML ETA',
      render: (row) => (
        <span className="tabular-nums font-medium text-slate-900">
          {row.status === 'CLOSED' ? '—' : formatDurationSec(row.estimatedWaitSec)}
        </span>
      ),
    },
    {
      key: 'load',
      header: 'Load Tier',
      render: (row) => <LoadTierBadge tier={row.loadTier} />,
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
            Cross-location queue performance, SLA compliance, and operational alerts.
          </p>
        </div>
        <div className="flex flex-wrap gap-2.5">
          <Link to="/admin/queues">
            <Button variant="outline">Manage Queues</Button>
          </Link>
          <Link to="/admin/analytics">
            <Button variant="primary">
              Open ML Analytics
              <ArrowRight className="h-4 w-4" />
            </Button>
          </Link>
        </div>
      </div>

      {/* Executive KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Served Today"
          value={301}
          delta="+9.4%"
          deltaTone="success"
          icon={<Users className="h-4 w-4" />}
          helper="Across 5 active locations"
        />
        <StatCard
          label="Avg Wait Time"
          value="9m 48s"
          delta="-1.4m vs avg"
          deltaTone="success"
          icon={<Clock className="h-4 w-4" />}
          helper="ML prediction MAE: 1.8m"
        />
        <StatCard
          label="No-Show Rate"
          value="6.8%"
          delta="Within limit"
          deltaTone="neutral"
          icon={<Activity className="h-4 w-4" />}
          helper="Target threshold < 8.0%"
        />
        <StatCard
          label="SLA Attainment"
          value="92.4%"
          delta="Target 90%"
          deltaTone="info"
          icon={<CheckCircle2 className="h-4 w-4" />}
          helper="Tickets served under SLA"
        />
      </div>

      {/* Staffing Alert Banner */}
      <div className="flex flex-col justify-between gap-4 rounded-xl border border-amber-200 bg-amber-50/70 p-4 sm:flex-row sm:items-center">
        <div className="flex items-start gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-amber-100 text-amber-800">
            <AlertTriangle className="h-4 w-4" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <p className="text-sm font-semibold text-amber-950">
                Staffing Gap Detected · 10:00 – 12:00 Peak Window
              </p>
              <Badge tone="warning">Surge</Badge>
            </div>
            <p className="mt-0.5 text-xs text-amber-900">
              Driver &amp; ID Renewals and General Outpatient Triage are projected to exceed SLA targets without +2 additional counters.
            </p>
          </div>
        </div>
        <Link to="/admin/analytics" className="shrink-0">
          <Button variant="outline" size="sm">
            Review Recommendations
          </Button>
        </Link>
      </div>

      {/* Charts Grid */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card
          title="Actual vs. ML Predicted Wait"
          subtitle="Hourly rolling average across active service queues"
        >
          <WaitTimeTrendChart data={PLACEHOLDER_WAIT_TRENDS} />
        </Card>
        <Card
          title="Hourly Arrivals vs. Served"
          subtitle="Intake volume compared to completed ticket throughput"
        >
          <ThroughputBarChart data={PLACEHOLDER_WAIT_TRENDS} />
        </Card>
      </div>

      {/* Live Queue Health Table */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-[#0B162C]">Queue Health Summary</h2>
          <Link to="/admin/queues" className="text-xs font-medium text-[#2558B8] hover:underline">
            Configure queues →
          </Link>
        </div>
        <DataTable
          columns={columns}
          data={PLACEHOLDER_QUEUES.slice(0, 6)}
          keyExtractor={(row) => row.id}
        />
      </div>
    </div>
  );
}
