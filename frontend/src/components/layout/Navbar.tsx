import { Link } from 'react-router-dom';
import { Badge } from '../ui/Badge';

export function Navbar() {
  return (
    <header className="border-b border-slate-200 bg-white">
      <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3 sm:px-6">
        <Link to="/" className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600 text-sm font-bold text-white">
            Q
          </span>
          <span className="text-lg font-semibold tracking-tight text-slate-900">
            QueueLess 2.0
          </span>
        </Link>
        <Badge tone="neutral">Stage 1 Foundation</Badge>
      </div>
    </header>
  );
}
