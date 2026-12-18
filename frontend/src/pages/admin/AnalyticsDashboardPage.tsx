import { useState } from 'react';
import { Activity, Clock, Sparkles, Users } from 'lucide-react';
import { OutcomeBreakdownChart } from '../../components/charts/OutcomeBreakdownChart';
import { PeakHoursHeatmap } from '../../components/charts/PeakHoursHeatmap';
import { ThroughputBarChart } from '../../components/charts/ThroughputBarChart';
import { WaitTimeTrendChart } from '../../components/charts/WaitTimeTrendChart';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { DataTable, type DataTableColumn } from '../../components/ui/DataTable';
import { SelectInput } from '../../components/ui/FormFields';
import { StatCard } from '../../components/ui/StatCard';
import { LoadTierBadge } from '../../components/ui/StatusBadge';
import { useToast } from '../../components/ui/ToastProvider';
import {
  PLACEHOLDER_OUTCOMES,
  PLACEHOLDER_PEAK_HEATMAP,
  PLACEHOLDER_QUEUES,
  PLACEHOLDER_STAFF_RECOMMENDATIONS,
  PLACEHOLDER_WAIT_TRENDS,
} from '../../data/placeholderData';
import type { StaffRecommendation } from '../../types/domain';

export function AnalyticsDashboardPage() {
  const { showToast } = useToast();
  const [selectedQueueId, setSelectedQueueId] = useState(PLACEHOLDER_QUEUES[0].id);
  const [timeframe, setTimeframe] = useState('30d');

  const staffRecColumns: DataTableColumn<StaffRecommendation>[] = [
    {
      key: 'window',
      header: 'Time Window',
      render: (row) => (
        <span className="tabular-nums font-semibold text-[#0B162C]">{row.window}</span>
      ),
    },
    {
      key: 'arrivals',
      header: 'Forecast Arrivals/hr',
      render: (row) => (
        <span className="tabular-nums text-slate-700">{row.predictedArrivalsPerHr}</span>
      ),
    },
    {
      key: 'current',
      header: 'Current Staff',
      render: (row) => <span className="tabular-nums text-slate-700">{row.currentStaff}</span>,
    },
    {
      key: 'recommended',
      header: 'Recommended',
      render: (row) => (
        <span className="tabular-nums font-semibold text-[#2558B8]">{row.recommendedStaff}</span>
      ),
    },
    {
      key: 'gap',
      header: 'Staffing Gap',
      render: (row) =>
        row.gap > 0 ? (
          <Badge tone="danger">+{row.gap} needed</Badge>
        ) : (
          <Badge tone="success">Optimal</Badge>
        ),
    },
    {
      key: 'impact',
      header: 'Projected Wait Saved',
      render: (row) => (
        <span className="tabular-nums text-xs font-medium text-emerald-700">
          {row.projectedWaitReductionMin > 0 ? `-${row.projectedWaitReductionMin} min` : '—'}
        </span>
      ),
    },
    {
      key: 'tier',
      header: 'Load Tier',
      render: (row) => <LoadTierBadge tier={row.loadTier} />,
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 border-b border-slate-200 pb-5 lg:flex-row lg:items-center">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-semibold tracking-tight text-[#0B162C]">
              Analytics &amp; ML Forecasting
            </h1>
            <Badge tone="info">Model v1.0 Preview</Badge>
          </div>
          <p className="mt-1 text-sm text-slate-500">
            Wait-time accuracy, peak-hour congestion heatmaps, and Erlang-C staffing recommendations.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <SelectInput
            value={selectedQueueId}
            onChange={(e) => setSelectedQueueId(e.target.value)}
            className="w-full sm:w-60"
            aria-label="Queue analytics filter"
          >
            {PLACEHOLDER_QUEUES.slice(0, 6).map((q) => (
              <option key={q.id} value={q.id}>
                {q.name}
              </option>
            ))}
          </SelectInput>
          <SelectInput
            value={timeframe}
            onChange={(e) => setTimeframe(e.target.value)}
            className="w-full sm:w-36"
            aria-label="Timeframe"
          >
            <option value="7d">Last 7 days</option>
            <option value="30d">Last 30 days</option>
            <option value="90d">Last 90 days</option>
          </SelectInput>
          <Button
            variant="navy"
            onClick={() =>
              showToast({
                title: 'Retrain Trigger Preview',
                message: 'Async ML retraining will invoke POST /api/v1/admin/ml/retrain.',
                tone: 'info',
              })
            }
          >
            <Sparkles className="h-4 w-4" />
            Trigger Retrain
          </Button>
        </div>
      </div>

      {/* Analytics KPIs */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Peak Arrival Rate"
          value="48 / hr"
          delta="11:00 – 12:00"
          deltaTone="warning"
          icon={<Activity className="h-4 w-4" />}
        />
        <StatCard
          label="ML Model MAE"
          value="1.8 min"
          delta="R² 0.89"
          deltaTone="success"
          icon={<Sparkles className="h-4 w-4" />}
        />
        <StatCard
          label="Peak Staffing Gap"
          value="+2 Staff"
          delta="4 surge slots"
          deltaTone="danger"
          icon={<Users className="h-4 w-4" />}
        />
        <StatCard
          label="Avg SLA Attainment"
          value="92.4%"
          delta="Target 90%"
          deltaTone="info"
          icon={<Clock className="h-4 w-4" />}
        />
      </div>

      {/* Primary Charts */}
      <div className="grid gap-6 lg:grid-cols-12">
        <Card
          title="Actual vs. ML Predicted Wait Time"
          subtitle="Tracks prediction calibration across operating hours"
          className="lg:col-span-8"
        >
          <WaitTimeTrendChart data={PLACEHOLDER_WAIT_TRENDS} height={290} />
        </Card>
        <Card
          title="Ticket Outcome Breakdown"
          subtitle="Share of terminal lifecycle states"
          className="lg:col-span-4"
        >
          <OutcomeBreakdownChart data={PLACEHOLDER_OUTCOMES} height={205} />
        </Card>
      </div>

      {/* Throughput & Peak-Hour Heatmap */}
      <div className="grid gap-6 lg:grid-cols-12">
        <Card
          title="Hourly Intake vs. Completions"
          subtitle="Identifies backlog buildup windows"
          className="lg:col-span-5"
        >
          <ThroughputBarChart data={PLACEHOLDER_WAIT_TRENDS} height={300} />
        </Card>
        <Card
          title="Weekly Peak-Hour Congestion Heatmap"
          subtitle="7-day × operating-hour arrival intensity classification"
          className="lg:col-span-7"
        >
          <PeakHoursHeatmap cells={PLACEHOLDER_PEAK_HEATMAP} />
        </Card>
      </div>

      {/* Staff Recommendations Table */}
      <div className="space-y-3">
        <div>
          <h2 className="text-base font-semibold text-[#0B162C]">
            Hourly Staff Recommendations
          </h2>
          <p className="text-xs text-slate-500">
            Recommended counter allocation to keep utilization ≤ 80% and meet SLA wait targets.
          </p>
        </div>
        <DataTable
          columns={staffRecColumns}
          data={PLACEHOLDER_STAFF_RECOMMENDATIONS}
          keyExtractor={(row) => row.id}
        />
      </div>
    </div>
  );
}
