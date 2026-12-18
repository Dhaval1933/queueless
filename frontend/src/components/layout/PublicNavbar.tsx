import { useState } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { Menu, X } from 'lucide-react';
import { Button } from '../ui/Button';

const NAV_LINKS = [
  { label: 'Overview', to: '/' },
  { label: 'Explore Queues', to: '/businesses' },
  { label: 'Customer Portal', to: '/customer' },
  { label: 'Staff Console', to: '/staff' },
  { label: 'Admin Suite', to: '/admin' },
];

export function PublicNavbar() {
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200/90 bg-white/95 backdrop-blur-sm">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        <Link to="/" className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#0B162C] text-sm font-bold text-white">
            Q
          </span>
          <div className="flex items-baseline gap-1.5">
            <span className="text-base font-semibold tracking-tight text-[#0B162C]">
              QueueLess
            </span>
            <span className="rounded bg-[#EEF4FC] px-1.5 py-0.5 text-[11px] font-semibold text-[#2558B8]">
              2.0
            </span>
          </div>
        </Link>

        <nav className="hidden items-center gap-1 lg:flex" aria-label="Primary navigation">
          {NAV_LINKS.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/'}
              className={({ isActive }) =>
                `rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                  isActive
                    ? 'bg-[#EEF4FC] text-[#2558B8]'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`
              }
            >
              {item.label}
            </NavLink>
          ))}
        </nav>

        <div className="hidden items-center gap-2.5 lg:flex">
          <Link to="/customer/join">
            <Button variant="outline" size="sm">
              Join by QR
            </Button>
          </Link>
          <Link to="/businesses">
            <Button variant="primary" size="sm">
              Find a Queue
            </Button>
          </Link>
        </div>

        <button
          type="button"
          onClick={() => setMobileOpen((prev) => !prev)}
          aria-label="Toggle navigation menu"
          className="inline-flex items-center justify-center rounded-lg border border-slate-200 p-2 text-slate-700 hover:bg-slate-100 lg:hidden"
        >
          {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {mobileOpen && (
        <div className="border-t border-slate-200 bg-white px-4 py-4 lg:hidden">
          <nav className="flex flex-col gap-1">
            {NAV_LINKS.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                onClick={() => setMobileOpen(false)}
                className={({ isActive }) =>
                  `rounded-lg px-3 py-2.5 text-sm font-medium ${
                    isActive
                      ? 'bg-[#EEF4FC] text-[#2558B8]'
                      : 'text-slate-700 hover:bg-slate-100'
                  }`
                }
              >
                {item.label}
              </NavLink>
            ))}
          </nav>
          <div className="mt-4 grid grid-cols-2 gap-2 border-t border-slate-100 pt-4">
            <Link to="/customer/join" onClick={() => setMobileOpen(false)}>
              <Button variant="outline" className="w-full">
                Join by QR
              </Button>
            </Link>
            <Link to="/businesses" onClick={() => setMobileOpen(false)}>
              <Button variant="primary" className="w-full">
                Find a Queue
              </Button>
            </Link>
          </div>
        </div>
      )}
    </header>
  );
}
