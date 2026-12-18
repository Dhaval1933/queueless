import type { ReactNode } from 'react';
import { Badge, type BadgeTone } from './Badge';

interface StatCardProps {
  label: string;
  value: string | number;
  icon?: ReactNode;
  delta?: string;
  deltaTone?: BadgeTone;
  helper?: string;
}

export function StatCard({
  label,
  value,
  icon,
  delta,
  deltaTone = 'neutral',
  helper,
}: StatCardProps) {
  return (
    <div className="rounded-xl border border-slate-200/90 bg-white p-5 shadow-2xs">
      <div className="flex items-start justify-between gap-3">
        <p className="text-xs font-medium uppercase tracking-wider text-slate-500">{label}</p>
        {icon && (
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#EEF4FC] text-[#2558B8]">
            {icon}
          </div>
        )}
      </div>
      <div className="mt-3 flex items-baseline justify-between gap-2">
        <p className="tabular-nums text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl">
          {value}
        </p>
        {delta && <Badge tone={deltaTone}>{delta}</Badge>}
      </div>
      {helper && <p className="mt-1.5 text-xs text-slate-500">{helper}</p>}
    </div>
  );
}
