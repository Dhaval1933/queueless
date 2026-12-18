import { AlertTriangle } from 'lucide-react';
import { Button } from './Button';

interface ErrorStateProps {
  title?: string;
  message: string;
  code?: string;
  onRetry?: () => void;
}

export function ErrorState({
  title = 'Unable to load data',
  message,
  code,
  onRetry,
}: ErrorStateProps) {
  return (
    <div className="flex flex-col items-start justify-between gap-4 rounded-xl border border-rose-200 bg-rose-50/70 p-5 sm:flex-row sm:items-center">
      <div className="flex items-start gap-3.5">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-rose-100 text-rose-700">
          <AlertTriangle className="h-5 w-5" />
        </div>
        <div>
          <div className="flex items-center gap-2">
            <h3 className="text-sm font-semibold text-rose-950">{title}</h3>
            {code && (
              <span className="rounded bg-rose-100 px-1.5 py-0.5 font-mono text-[11px] text-rose-800">
                {code}
              </span>
            )}
          </div>
          <p className="mt-1 text-sm text-rose-800">{message}</p>
        </div>
      </div>
      {onRetry && (
        <Button variant="outline" size="sm" onClick={onRetry}>
          Try Again
        </Button>
      )}
    </div>
  );
}
