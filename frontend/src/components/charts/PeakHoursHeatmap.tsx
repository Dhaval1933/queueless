import type { LoadTier, PeakHeatmapCell } from '../../types/domain';

interface PeakHoursHeatmapProps {
  cells: PeakHeatmapCell[];
}

const TIER_CELL_CLASSES: Record<LoadTier, string> = {
  LOW: 'bg-slate-100 text-slate-700 border-slate-200',
  MODERATE: 'bg-[#DCE8FA] text-[#132342] border-[#C4D7F5]',
  PEAK: 'bg-[#5A87D6] text-white border-[#4473C7]',
  SURGE: 'bg-[#0B162C] text-white border-[#0B162C]',
};

export function PeakHoursHeatmap({ cells }: PeakHoursHeatmapProps) {
  const days = Array.from(new Set(cells.map((c) => c.day)));
  const hours = Array.from(new Set(cells.map((c) => c.hourLabel)));

  const cellMap = new Map<string, PeakHeatmapCell>();
  for (const cell of cells) {
    cellMap.set(`${cell.day}-${cell.hourLabel}`, cell);
  }

  return (
    <div className="space-y-4">
      <div className="overflow-x-auto pb-1">
        <div className="min-w-[640px]">
          <div
            className="grid gap-1.5 text-center text-[11px] font-medium text-slate-500"
            style={{
              gridTemplateColumns: `56px repeat(${Math.max(1, hours.length)}, minmax(0, 1fr))`,
            }}
          >
            <div />
            {hours.map((hour) => (
              <div key={hour} className="py-1">
                {hour}
              </div>
            ))}
          </div>
          <div className="mt-1 space-y-1.5">
            {days.map((day) => (
              <div
                key={day}
                className="grid items-center gap-1.5"
                style={{
                  gridTemplateColumns: `56px repeat(${Math.max(1, hours.length)}, minmax(0, 1fr))`,
                }}
              >
                <span className="text-xs font-medium text-slate-600">{day}</span>
                {hours.map((hour) => {
                  const cell = cellMap.get(`${day}-${hour}`);
                  if (!cell) return <div key={hour} className="h-9 rounded-md bg-slate-50" />;
                  return (
                    <div
                      key={hour}
                      title={`${day} ${hour}: ${cell.avgArrivals} arrivals/hr, ~${cell.avgWaitMin}m avg wait (${cell.loadTier})`}
                      className={`flex h-9 items-center justify-center rounded-md border text-xs font-medium tabular-nums transition-opacity hover:opacity-90 ${TIER_CELL_CLASSES[cell.loadTier]}`}
                    >
                      {cell.avgArrivals}
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3 text-xs text-slate-500">
        <span>Numbers represent average hourly arrivals per slot.</span>
        <div className="flex flex-wrap items-center gap-3">
          {(['LOW', 'MODERATE', 'PEAK', 'SURGE'] as LoadTier[]).map((tier) => (
            <span key={tier} className="flex items-center gap-1.5">
              <span className={`inline-block h-3 w-3 rounded border ${TIER_CELL_CLASSES[tier]}`} />
              <span className="capitalize">{tier.toLowerCase()}</span>
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}
