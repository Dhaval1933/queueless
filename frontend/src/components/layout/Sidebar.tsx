import { Link, NavLink } from 'react-router-dom';
import {
  BarChart3,
  Building2,
  ClipboardList,
  Clock,
  Globe,
  LayoutDashboard,
  ListChecks,
  QrCode,
  Ticket,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import type { ReactNode } from 'react';

export type WorkspacePortal = 'customer' | 'staff' | 'admin';

interface NavItem {
  label: string;
  to: string;
  icon: ReactNode;
  end?: boolean;
}

const PORTAL_NAV: Record<WorkspacePortal, { title: string; items: NavItem[] }> = {
  customer: {
    title: 'Customer Portal',
    items: [
      { label: 'Dashboard', to: '/customer', icon: <LayoutDashboard className="h-4 w-4" />, end: true },
      { label: 'Join Queue', to: '/customer/join', icon: <QrCode className="h-4 w-4" /> },
      { label: 'Digital Ticket', to: '/customer/tickets/tkt-101', icon: <Ticket className="h-4 w-4" /> },
      { label: 'Ticket History', to: '/customer/history', icon: <Clock className="h-4 w-4" /> },
    ],
  },
  staff: {
    title: 'Staff Operations',
    items: [
      { label: 'Staff Dashboard', to: '/staff', icon: <LayoutDashboard className="h-4 w-4" />, end: true },
      { label: 'Queue Console', to: '/staff/queues/q-101', icon: <ListChecks className="h-4 w-4" /> },
      { label: 'Waiting List', to: '/staff/waiting', icon: <Users className="h-4 w-4" /> },
    ],
  },
  admin: {
    title: 'Admin Suite',
    items: [
      { label: 'Overview', to: '/admin', icon: <LayoutDashboard className="h-4 w-4" />, end: true },
      { label: 'Businesses', to: '/admin/businesses', icon: <Building2 className="h-4 w-4" /> },
      { label: 'Queues & QR', to: '/admin/queues', icon: <ClipboardList className="h-4 w-4" /> },
      { label: 'Staff', to: '/admin/staff', icon: <UserCheck className="h-4 w-4" /> },
      { label: 'Analytics & ML', to: '/admin/analytics', icon: <BarChart3 className="h-4 w-4" /> },
    ],
  },
};

const PORTAL_SWITCH_LINKS: { label: string; to: string; portal: WorkspacePortal | 'public' }[] = [
  { label: 'Public', to: '/', portal: 'public' },
  { label: 'Customer', to: '/customer', portal: 'customer' },
  { label: 'Staff', to: '/staff', portal: 'staff' },
  { label: 'Admin', to: '/admin', portal: 'admin' },
];

interface SidebarProps {
  portal: WorkspacePortal;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export function Sidebar({ portal, mobileOpen, onCloseMobile }: SidebarProps) {
  const config = PORTAL_NAV[portal];

  const content = (
    <div className="flex h-full flex-col bg-[#0B162C] text-slate-200">
      <div className="flex h-16 items-center justify-between border-b border-[#1E335A] px-5">
        <Link to="/" className="flex items-center gap-2.5" onClick={onCloseMobile}>
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#2558B8] text-sm font-bold text-white">
            Q
          </span>
          <div>
            <p className="text-sm font-semibold leading-none text-white">QueueLess 2.0</p>
            <p className="mt-1 text-[11px] text-slate-400">{config.title}</p>
          </div>
        </Link>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close sidebar"
          className="rounded-lg p-1.5 text-slate-400 hover:bg-[#132342] hover:text-white lg:hidden"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-3 py-4">
        <p className="px-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
          Navigation
        </p>
        <nav className="mt-2 space-y-1" aria-label={`${config.title} navigation`}>
          {config.items.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              onClick={onCloseMobile}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                  isActive
                    ? 'bg-[#2558B8] text-white'
                    : 'text-slate-300 hover:bg-[#132342] hover:text-white'
                }`
              }
            >
              {item.icon}
              <span>{item.label}</span>
            </NavLink>
          ))}
        </nav>

        <div className="mt-8 border-t border-[#1E335A] pt-4">
          <p className="px-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Quick Directory
          </p>
          <Link
            to="/businesses"
            onClick={onCloseMobile}
            className="mt-2 flex items-center gap-3 rounded-lg px-3 py-2 text-sm text-slate-300 hover:bg-[#132342] hover:text-white"
          >
            <Globe className="h-4 w-4" />
            <span>Public Businesses</span>
          </Link>
        </div>
      </div>

      <div className="border-t border-[#1E335A] p-3">
        <p className="px-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
          Switch Workspace
        </p>
        <div className="mt-2 grid grid-cols-2 gap-1.5">
          {PORTAL_SWITCH_LINKS.map((item) => {
            const active = item.portal === portal;
            return (
              <Link
                key={item.portal}
                to={item.to}
                onClick={onCloseMobile}
                className={`rounded-md px-2.5 py-1.5 text-center text-xs font-medium transition-colors ${
                  active
                    ? 'bg-[#1E335A] text-white'
                    : 'bg-[#132342]/60 text-slate-300 hover:bg-[#132342] hover:text-white'
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </div>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden w-64 shrink-0 border-r border-[#1E335A] lg:block">{content}</aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-[#0B162C]/60 backdrop-blur-[1px]"
            onClick={onCloseMobile}
          />
          <aside className="relative z-10 w-64 max-w-[82vw] shadow-2xl">{content}</aside>
        </div>
      )}
    </>
  );
}
