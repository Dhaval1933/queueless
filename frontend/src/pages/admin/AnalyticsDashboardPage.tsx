import { useCallback, useEffect, useMemo, useState } from 'react';
import { AxiosError } from 'axios';
import {
  Activity,
  AlertTriangle,
  Clock,
  Download,
  RefreshCw,
  Sparkles,
  TrendingUp,
  UserCheck,
  Users,
} from 'lucide-react';
import { DailyTrafficChart } from '../../components/charts/DailyTrafficChart';
import { OutcomeBreakdownChart } from '../../components/charts/OutcomeBreakdownChart';
import { PeakHoursHeatmap } from '../../components/charts/PeakHoursHeatmap';
import { ThroughputBarChart } from '../../components/charts/ThroughputBarChart';
import { WaitTimeTrendChart } from '../../components/charts/WaitTimeTrendChart';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { DataTable, type DataTableColumn } from '../../components/ui/DataTable';
import { EmptyState } from '../../components/ui/EmptyState';
import { ErrorState } from '../../components/ui/ErrorState';
import { SelectInput, TextInput } from '../../components/ui/FormFields';
import { SkeletonCard, SkeletonStatGrid } from '../../components/ui/Skeleton';
import { StatCard } from '../../components/ui/StatCard';
import { LoadTierBadge } from '../../components/ui/StatusBadge';
import { useToast } from '../../components/ui/ToastProvider';
import { analyticsApi } from '../../services/analyticsApi';
import { businessApi } from '../../services/businessApi';
import type {
  ApiBusiness,
  ApiBusinessAnalyticsDashboard,
  ApiMlServiceStatus,
  ApiStaffRecommendationItem,
} from '../../types/api';
import type { OutcomeSlice, WaitTrendPoint } from '../../types/domain';

function formatDateInput(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function AnalyticsDashboardPage() {
  const { showToast } = useToast();

  const [businesses, setBusinesses] = useState<ApiBusiness[]>([]);
  const [selectedBusinessId, setSelectedBusinessId] = useState('');
  const [selectedQueueId, setSelectedQueueId] = useState('');
  const [presetDays, setPresetDays] = useState<'7' | '30' | '90' | 'custom'>('30');
  const [startDate, setStartDate] = useState(() =>
    formatDateInput(new Date(Date.now() - 30 * 24 * 60 * 60 * 1000))
  );
  const [endDate, setEndDate] = useState(() => formatDateInput(new Date()));

  const [mlStatus, setMlStatus] = useState<ApiMlServiceStatus | null>(null);
  const [dashboard, setDashboard] = useState<ApiBusinessAnalyticsDashboard | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingBi, setLoadingBi] = useState(false);
  const [exportingCsv, setExportingCsv] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchBiDashboard = useCallback(
    async (
      businessId: string,
      opts: { queueId?: string; startDate: string; endDate: string }
    ) => {
      setLoadingBi(true);
      setError(null);
      try {
        const result = await analyticsApi.getBusinessDashboard(businessId, {
          queueId: opts.queueId || undefined,
          startDate: opts.startDate,
          endDate: opts.endDate,
        });
        setDashboard(result);
      } catch (err) {
        const axiosErr = err as AxiosError<{ error?: { message?: string } }>;
        setError(
          axiosErr.response?.data?.error?.message || 'Unable to load business analytics.'
        );
      } finally {
        setLoadingBi(false);
      }
    },
    []
  );

  const loadInitial = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [owned, status] = await Promise.all([
        businessApi.listMine(),
        analyticsApi.getMlStatus().catch(() => null),
      ]);
      setBusinesses(owned);
      setMlStatus(status);

      const firstBizId = owned[0]?.id || '';
      setSelectedBusinessId(firstBizId);
      setSelectedQueueId('');

      if (firstBizId) {
        await fetchBiDashboard(firstBizId, {
          queueId: '',
          startDate,
          endDate,
        });
      } else {
        setDashboard(null);
      }
    } catch (err) {
      const axiosErr = err as AxiosError<{ error?: { message?: string } }>;
      setError(axiosErr.response?.data?.error?.message || 'Unable to initialize analytics.');
    } finally {
      setLoading(false);
    }
  }, [endDate, fetchBiDashboard, startDate]);

  useEffect(() => {
    void loadInitial();
  }, [loadInitial]);

  const handlePresetDaysChange = (val: '7' | '30' | '90' | 'custom') => {
    setPresetDays(val);
    if (val === 'custom') return;
    const daysNum = Number(val);
    const nextEnd = formatDateInput(new Date());
    const nextStart = formatDateInput(new Date(Date.now() - daysNum * 24 * 60 * 60 * 1000));
    setStartDate(nextStart);
    setEndDate(nextEnd);
    if (selectedBusinessId) {
      void fetchBiDashboard(selectedBusinessId, {
        queueId: selectedQueueId,
        startDate: nextStart,
        endDate: nextEnd,
      });
    }
  };

  const handleExportCsv = async () => {
    if (!selectedBusinessId) return;
    setExportingCsv(true);
    try {
      await analyticsApi.downloadBusinessCsv(selectedBusinessId, {
        queueId: selectedQueueId || undefined,
        startDate,
        endDate,
      });
      showToast({
        title: 'CSV exported',
        message: 'Business intelligence report downloaded.',
        tone: 'success',
      });
    } catch (err) {
      const axiosErr = err as AxiosError<{ error?: { message?: string } }>;
      showToast({
        title: 'Export failed',
        message: axiosErr.response?.data?.error?.message || 'Unable to download CSV report.',
        tone: 'error',
      });
    } finally {
      setExportingCsv(false);
    }
  };

  const hourlyChartData: WaitTrendPoint[] = useMemo(() => {
    if (!dashboard) return [];
    return dashboard.hourlyTraffic.map((h) => ({
      hour: h.hour,
      actualWaitMin: h.actualWaitMin ?? 0,
      predictedWaitMin: h.predictedWaitMin ?? h.actualWaitMin ?? 0,
      arrivals: h.arrivals,
      completed: h.served,
    }));
  }, [dashboard]);

  const outcomeSlices: OutcomeSlice[] = useMemo(() => {
    if (!dashboard) return [];
    return dashboard.outcomeBreakdown.map((item) => ({
      name: item.name,
      value: item.value,
      color: item.color,
    }));
  }, [dashboard]);

  const staffRecColumns: DataTableColumn<ApiStaffRecommendationItem>[] = [
    {
      key: 'window',
      header: 'Time Window',
      render: (row) => (
        <span className="tabular-nums font-semibold text-[#0B162C]">{row.window}</span>
      ),
    },
    {
      key: 'arrivals',
      header: 'Expected Arrivals/hr',
      render: (row) => <span className="tabular-nums text-slate-700">{row.expectedArrivalsPerHr}</span>,
    },
    {
      key: 'staff',
      header: 'Staffing (Now -> Rec)',
      render: (row) => (
        <span className="tabular-nums font-medium text-slate-800">
          {row.currentStaff} → <strong className="text-[#2558B8]">{row.recommendedStaff}</strong>
        </span>
      ),
    },
    {
      key: 'gap',
      header: 'Gap',
      render: (row) =>
        row.gap > 0 ? (
          <Badge tone="danger">+{row.gap} needed</Badge>
        ) : (
          <Badge tone="success">Optimal</Badge>
        ),
    },
    {
      key: 'util',
      header: 'Utilization',
      render: (row) => (
        <span className="tabular-nums text-xs font-medium text-slate-700">
          {row.currentUtilizationPct}%
        </span>
      ),
    },
    {
      key: 'tier',
      header: 'Load Tier',
      render: (row) => <LoadTierBadge tier={row.loadTier} />,
    },
    {
      key: 'reason',
      header: 'Why Recommended',
      render: (row) => (
        <p className="max-w-md text-xs leading-relaxed text-slate-600">{row.reason}</p>
      ),
    },
  ];

  if (loading) {
    return (
      <div className="space-y-6">
        <SkeletonStatGrid count={4} />
        <SkeletonCard />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header & Controls */}
      <div className="flex flex-col justify-between gap-4 border-b border-slate-200 pb-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-2xl font-semibold tracking-tight text-[#0B162C]">
                Analytics &amp; Business Intelligence
              </h1>
              {mlStatus?.available && mlStatus.modelLoaded ? (
                <Badge tone="info" dot>
                  ML Online · {mlStatus.modelVersion}
                </Badge>
              ) : (
                <Badge tone="warning" dot>
                  Baseline Fallback Active
                </Badge>
              )}
            </div>
            <p className="mt-1 text-sm text-slate-500">
              Throughput, utilization, cancellation &amp; no-show rates, peak-hour diagnostics, and explainable staffing guidance scoped to your owned business.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={!selectedBusinessId || loadingBi}
              onClick={() =>
                selectedBusinessId &&
                void fetchBiDashboard(selectedBusinessId, {
                  queueId: selectedQueueId,
                  startDate,
                  endDate,
                })
              }
            >
              <RefreshCw className="h-4 w-4" />
              Refresh
            </Button>
            <Button
              variant="navy"
              size="sm"
              loading={exportingCsv}
              disabled={!selectedBusinessId || !dashboard}
              onClick={() => void handleExportCsv()}
            >
              <Download className="h-4 w-4" />
              Export CSV
            </Button>
          </div>
        </div>

        {/* Filter Bar */}
        <div className="grid gap-3 rounded-xl border border-slate-200 bg-white p-3.5 sm:grid-cols-2 lg:grid-cols-5">
          <div>
            <label className="mb-1 block text-[11px] font-medium text-slate-500">Business</label>
            <SelectInput
              value={selectedBusinessId}
              onChange={(e) => {
                const nextBiz = e.target.value;
                setSelectedBusinessId(nextBiz);
                setSelectedQueueId('');
                if (nextBiz) {
                  void fetchBiDashboard(nextBiz, {
                    queueId: '',
                    startDate,
                    endDate,
                  });
                } else {
                  setDashboard(null);
                }
              }}
              aria-label="Filter by business"
            >
              {businesses.length === 0 ? (
                <option value="">No businesses</option>
              ) : (
                businesses.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))
              )}
            </SelectInput>
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-medium text-slate-500">Queue Scope</label>
            <SelectInput
              value={selectedQueueId}
              disabled={!dashboard || dashboard.queues.length === 0}
              onChange={(e) => {
                const nextQ = e.target.value;
                setSelectedQueueId(nextQ);
                if (selectedBusinessId) {
                  void fetchBiDashboard(selectedBusinessId, {
                    queueId: nextQ,
                    startDate,
                    endDate,
                  });
                }
              }}
              aria-label="Filter by queue"
            >
              <option value="">All Business Queues</option>
              {(dashboard?.queues ?? []).map((q) => (
                <option key={q.id} value={q.id}>
                  {q.name}
                </option>
              ))}
            </SelectInput>
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-medium text-slate-500">Range Preset</label>
            <SelectInput
              value={presetDays}
              onChange={(e) =>
                handlePresetDaysChange(e.target.value as '7' | '30' | '90' | 'custom')
              }
              aria-label="Date range preset"
            >
              <option value="7">Last 7 days</option>
              <option value="30">Last 30 days</option>
              <option value="90">Last 90 days</option>
              <option value="custom">Custom dates</option>
            </SelectInput>
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-medium text-slate-500">From Date</label>
            <TextInput
              type="date"
              value={startDate}
              onChange={(e) => {
                const nextStart = e.target.value;
                setPresetDays('custom');
                setStartDate(nextStart);
                if (selectedBusinessId && nextStart && endDate && nextStart <= endDate) {
                  void fetchBiDashboard(selectedBusinessId, {
                    queueId: selectedQueueId,
                    startDate: nextStart,
                    endDate,
                  });
                }
              }}
              aria-label="Start date"
            />
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-medium text-slate-500">To Date</label>
            <TextInput
              type="date"
              value={endDate}
              onChange={(e) => {
                const nextEnd = e.target.value;
                setPresetDays('custom');
                setEndDate(nextEnd);
                if (selectedBusinessId && startDate && nextEnd && startDate <= nextEnd) {
                  void fetchBiDashboard(selectedBusinessId, {
                    queueId: selectedQueueId,
                    startDate,
                    endDate: nextEnd,
                  });
                }
              }}
              aria-label="End date"
            />
          </div>
        </div>
      </div>

      {error && (
        <ErrorState
          message={error}
          onRetry={() =>
            selectedBusinessId &&
            void fetchBiDashboard(selectedBusinessId, {
              queueId: selectedQueueId,
              startDate,
              endDate,
            })
          }
        />
      )}

      {!selectedBusinessId ? (
        <EmptyState
          title="No business registered"
          description="Create a business first to view aggregated analytics and staff recommendations."
        />
      ) : loadingBi || !dashboard ? (
        <SkeletonStatGrid count={4} />
      ) : (
        <>
          {/* KPI Row 1: Volume, Wait & Service Duration */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard
              label="Total Customers Served"
              value={dashboard.summary.totalServed}
              delta={`${dashboard.summary.totalTickets} total tickets`}
              deltaTone="info"
              icon={<UserCheck className="h-4 w-4" />}
            />
            <StatCard
              label="Currently Waiting"
              value={dashboard.summary.totalWaitingNow}
              delta={`${dashboard.summary.activeStaffCount} assigned staff`}
              deltaTone={dashboard.summary.totalWaitingNow > 0 ? 'warning' : 'neutral'}
              icon={<Users className="h-4 w-4" />}
            />
            <StatCard
              label="Avg Waiting Time"
              value={
                dashboard.summary.avgWaitingTimeMin !== null
                  ? `${dashboard.summary.avgWaitingTimeMin} min`
                  : '—'
              }
              icon={<Clock className="h-4 w-4" />}
              helper="Across completed visits"
            />
            <StatCard
              label="Avg Service Duration"
              value={
                dashboard.summary.avgServiceDurationMin !== null
                  ? `${dashboard.summary.avgServiceDurationMin} min`
                  : '—'
              }
              icon={<Activity className="h-4 w-4" />}
              helper="Completed handle time"
            />
          </div>

          {/* KPI Row 2: Utilization, Attrition & Prediction Calibration */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard
              label="Queue Utilization"
              value={`${dashboard.summary.queueUtilizationPct}%`}
              delta={dashboard.summary.queueUtilizationPct >= 85 ? 'High load' : 'Target <= 80%'}
              deltaTone={dashboard.summary.queueUtilizationPct >= 85 ? 'warning' : 'success'}
              icon={<TrendingUp className="h-4 w-4" />}
            />
            <StatCard
              label="Cancellation Rate"
              value={`${dashboard.summary.cancellationRatePct}%`}
              delta={`${dashboard.summary.totalCancelled} cancelled`}
              deltaTone={dashboard.summary.cancellationRatePct > 15 ? 'warning' : 'neutral'}
            />
            <StatCard
              label="No-Show Rate"
              value={`${dashboard.summary.noShowRatePct}%`}
              delta={`${dashboard.summary.totalNoShow} no-shows`}
              deltaTone={dashboard.summary.noShowRatePct > 10 ? 'danger' : 'neutral'}
            />
            <StatCard
              label="Actual vs Predicted MAE"
              value={
                dashboard.summary.maeMinutes !== null
                  ? `${dashboard.summary.maeMinutes} min`
                  : '—'
              }
              delta={
                dashboard.summary.evaluatedPredictionCount > 0
                  ? `${dashboard.summary.evaluatedPredictionCount} samples (RMSE ${dashboard.summary.rmseMinutes}m)`
                  : 'Awaiting completed forecasts'
              }
              deltaTone={dashboard.summary.maeMinutes !== null ? 'success' : 'neutral'}
              icon={<Sparkles className="h-4 w-4" />}
            />
          </div>

          {/* Traffic Charts */}
          {dashboard.summary.totalTickets === 0 ? (
            <EmptyState
              title="No queue activity in this date range"
              description="Adjust the date filter or serve customers in this queue to populate hourly traffic, daily trends, peak heatmaps, and staff recommendations."
            />
          ) : (
            <>
              <div className="grid gap-6 lg:grid-cols-12">
                <Card
                  title="Hourly Traffic (Arrivals vs. Served)"
                  subtitle="Aggregated arrivals and completions by hour of day"
                  className="lg:col-span-6"
                >
                  <ThroughputBarChart data={hourlyChartData} height={280} />
                </Card>
                <Card
                  title="Daily Traffic Volume"
                  subtitle="Daily arrivals and served throughput across selected range"
                  className="lg:col-span-6"
                >
                  <DailyTrafficChart data={dashboard.dailyTraffic} height={280} />
                </Card>
              </div>

              <div className="grid gap-6 lg:grid-cols-12">
                <Card
                  title="Actual vs. Predicted Wait Time"
                  subtitle="Compares real completed waiting time against join-time forecasts"
                  className="lg:col-span-8"
                >
                  <WaitTimeTrendChart data={hourlyChartData} height={270} />
                </Card>
                <Card
                  title="Ticket Outcome Breakdown"
                  subtitle="Share of terminal lifecycle statuses"
                  className="lg:col-span-4"
                >
                  {outcomeSlices.length > 0 ? (
                    <OutcomeBreakdownChart data={outcomeSlices} height={205} />
                  ) : (
                    <p className="text-sm text-slate-500">No terminal ticket outcomes yet.</p>
                  )}
                </Card>
              </div>

              {/* Peak-Hour Analysis & Honest Forecasting */}
              <Card
                title="Peak-Hour Analysis & Traffic Forecast"
                subtitle="Observed high-traffic hours paired with strict data-sufficiency guardrails"
                action={
                  <Badge tone={dashboard.forecast.reliable ? 'success' : 'warning'}>
                    {dashboard.forecast.reliable ? 'Forecast Reliable' : 'Insufficient Forecast Data'}
                  </Badge>
                }
              >
                <div className="space-y-5">
                  <div
                    className={`flex items-start gap-3 rounded-xl border p-4 text-xs ${
                      dashboard.forecast.reliable
                        ? 'border-emerald-200 bg-emerald-50/70 text-emerald-900'
                        : 'border-amber-200 bg-amber-50/80 text-amber-900'
                    }`}
                  >
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                    <div>
                      <p className="font-semibold">
                        {dashboard.forecast.reliable
                          ? 'Seasonal Weighted Hourly Forecast Active'
                          : 'Forecast Withheld — Insufficient Operational History'}
                      </p>
                      <p className="mt-1">{dashboard.forecast.message}</p>
                    </div>
                  </div>

                  {dashboard.peakHours.length > 0 && (
                    <div className="flex flex-wrap gap-2.5">
                      {dashboard.peakHours.map((pk) => (
                        <div
                          key={pk.hour}
                          className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs"
                        >
                          <span className="tabular-nums font-semibold text-[#0B162C]">
                            {pk.hour}
                          </span>
                          <span className="text-slate-600">
                            {pk.avgArrivalsPerDay} / day ({pk.totalArrivals} total)
                          </span>
                          <LoadTierBadge tier={pk.loadTier} />
                        </div>
                      ))}
                    </div>
                  )}

                  {dashboard.heatmap.length > 0 && (
                    <PeakHoursHeatmap
                      cells={dashboard.heatmap.map((cell) => ({
                        day: cell.day,
                        hourLabel: cell.hourLabel,
                        avgArrivals: cell.avgArrivals,
                        avgWaitMin: cell.avgWaitMin,
                        loadTier: cell.loadTier,
                      }))}
                    />
                  )}
                </div>
              </Card>

              {/* Explainable Staff Recommendations */}
              <div className="space-y-3">
                <div>
                  <h2 className="text-base font-semibold text-[#0B162C]">
                    Explainable Staff Recommendations
                  </h2>
                  <p className="text-xs text-slate-500">
                    Rule-based capacity sizing targeting ≤ 80% staff utilization using expected arrivals/hr, observed service duration, and current assigned staff.
                  </p>
                </div>
                <DataTable
                  columns={staffRecColumns}
                  data={dashboard.staffRecommendations}
                  keyExtractor={(row) => row.id}
                  emptyTitle="No staffing adjustments required"
                  emptyDescription="Observed hourly traffic is empty or within capacity."
                />
              </div>
            </>
          )}
        </>
      )}
    </div>
  );
}
