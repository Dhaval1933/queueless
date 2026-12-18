import { Link, Outlet } from 'react-router-dom';
import { PublicNavbar } from './PublicNavbar';

export function PublicLayout() {
  return (
    <div className="flex min-h-screen flex-col bg-slate-50 text-slate-900">
      <PublicNavbar />
      <main className="flex-1">
        <Outlet />
      </main>
      <footer className="border-t border-[#1E335A] bg-[#0B162C] text-slate-300">
        <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
          <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <div className="flex items-center gap-2.5">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#2558B8] text-sm font-bold text-white">
                  Q
                </span>
                <span className="text-base font-semibold text-white">QueueLess 2.0</span>
              </div>
              <p className="mt-3 text-sm leading-relaxed text-slate-400">
                Real-time virtual queue orchestration with ML wait-time prediction and multi-counter synchronization.
              </p>
            </div>
            <div>
              <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Public
              </h4>
              <ul className="mt-3 space-y-2 text-sm">
                <li>
                  <Link to="/businesses" className="hover:text-white">
                    Discover Businesses
                  </Link>
                </li>
                <li>
                  <Link to="/businesses/biz-1" className="hover:text-white">
                    Sample Clinic Detail
                  </Link>
                </li>
                <li>
                  <Link to="/queues/q-101" className="hover:text-white">
                    Public Queue Wallboard
                  </Link>
                </li>
              </ul>
            </div>
            <div>
              <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Customer &amp; Staff
              </h4>
              <ul className="mt-3 space-y-2 text-sm">
                <li>
                  <Link to="/customer" className="hover:text-white">
                    Customer Dashboard
                  </Link>
                </li>
                <li>
                  <Link to="/customer/tickets/tkt-101" className="hover:text-white">
                    Live Digital Ticket
                  </Link>
                </li>
                <li>
                  <Link to="/staff" className="hover:text-white">
                    Staff Console
                  </Link>
                </li>
                <li>
                  <Link to="/staff/waiting" className="hover:text-white">
                    Waiting Customer List
                  </Link>
                </li>
              </ul>
            </div>
            <div>
              <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Administration
              </h4>
              <ul className="mt-3 space-y-2 text-sm">
                <li>
                  <Link to="/admin" className="hover:text-white">
                    Admin Overview
                  </Link>
                </li>
                <li>
                  <Link to="/admin/businesses" className="hover:text-white">
                    Business Management
                  </Link>
                </li>
                <li>
                  <Link to="/admin/queues" className="hover:text-white">
                    Queue Management
                  </Link>
                </li>
                <li>
                  <Link to="/admin/analytics" className="hover:text-white">
                    ML &amp; Peak Analytics
                  </Link>
                </li>
              </ul>
            </div>
          </div>
          <div className="mt-10 flex flex-col items-start justify-between gap-3 border-t border-[#1E335A] pt-6 text-xs text-slate-400 sm:flex-row sm:items-center">
            <p>© 2026 QueueLess 2.0 Platform. Stage 2 UI Architecture.</p>
            <p>React · TypeScript · Tailwind CSS · Real-Time SaaS Interface</p>
          </div>
        </div>
      </footer>
    </div>
  );
}
