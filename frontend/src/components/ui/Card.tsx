import type { ReactNode } from 'react';

interface CardProps {
  title?: string;
  subtitle?: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
  noPadding?: boolean;
}

export function Card({
  title,
  subtitle,
  action,
  children,
  className = '',
  noPadding = false,
}: CardProps) {
  return (
    <section
      className={`rounded-xl border border-slate-200/90 bg-white shadow-2xs ${noPadding ? '' : 'p-5 sm:p-6'} ${className}`}
    >
      {(title || subtitle || action) && (
        <header
          className={`flex flex-wrap items-start justify-between gap-3 ${noPadding ? 'border-b border-slate-100 px-5 py-4 sm:px-6' : 'mb-4'}`}
        >
          <div className="min-w-0">
            {title && <h2 className="text-base font-semibold text-slate-900">{title}</h2>}
            {subtitle && <p className="mt-0.5 text-sm text-slate-500">{subtitle}</p>}
          </div>
          {action && <div className="shrink-0">{action}</div>}
        </header>
      )}
      {children}
    </section>
  );
}
