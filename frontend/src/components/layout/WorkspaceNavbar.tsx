import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Bell, ExternalLink, LogOut, Menu } from 'lucide-react';
import { PLACEHOLDER_NOTIFICATIONS } from '../../data/placeholderData';
import { useAuth } from '../../hooks/useAuth';
import { NetworkDiagnosticsPill } from '../diagnostics/NetworkDiagnosticsBar';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { ThemeToggle } from '../ui/ThemeToggle';
import type { WorkspacePortal } from './Sidebar';

interface WorkspaceNavbarProps {
  portal: WorkspacePortal;
  onOpenMobileSidebar: () => void;
}

const PORTAL_LABELS: Record<WorkspacePortal, string> = {
  customer: 'Customer Workspace',
  staff: 'Staff Operations Console',
  admin: 'Admin Management Suite',
};

export function WorkspaceNavbar({ portal, onOpenMobileSidebar }: WorkspaceNavbarProps) {
  const { user, logout } = useAuth();
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState(PLACEHOLDER_NOTIFICATIONS);

  const unreadCount = notifications.filter((n) => n.unread).length;

  const markAllRead = () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, unread: false })));
  };

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white">
      <div className="flex h-16 items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onOpenMobileSidebar}
            aria-label="Open navigation sidebar"
            className="inline-flex items-center justify-center rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
          >
            <Menu className="h-5 w-5" />
          </button>
          <div>
            <p className="text-sm font-semibold text-slate-900">{PORTAL_LABELS[portal]}</p>
            <p className="hidden text-xs text-slate-500 sm:block">
              {user ? `Signed in as ${user.name}` : 'QueueLess 2.0'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5 sm:gap-3">
          <NetworkDiagnosticsPill />

          {user && (
            <Badge tone="info" className="hidden sm:inline-flex">
              {user.role}
            </Badge>
          )}

          <Link
            to="/businesses"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <span className="hidden sm:inline">Public Directory</span>
            <span className="sm:hidden">Public</span>
            <ExternalLink className="h-3.5 w-3.5" />
          </Link>

          <div className="relative">
            <button
              type="button"
              onClick={() => setNotifOpen((prev) => !prev)}
              aria-label="Toggle notifications"
              className="relative inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50"
            >
              <Bell className="h-4 w-4" />
              {unreadCount > 0 && (
                <span className="absolute -top-1 -right-1 flex h-4 w-4 items-center justify-center rounded-full bg-[#2558B8] text-[10px] font-semibold text-white">
                  {unreadCount}
                </span>
              )}
            </button>

            {notifOpen && (
              <div className="absolute right-0 mt-2 w-80 max-w-[90vw] rounded-xl border border-slate-200 bg-white shadow-lg">
                <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
                  <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Notifications
                  </span>
                  {unreadCount > 0 && (
                    <button
                      type="button"
                      onClick={markAllRead}
                      className="text-xs font-medium text-[#2558B8] hover:underline"
                    >
                      Mark all read
                    </button>
                  )}
                </div>
                <div className="divide-y divide-slate-100">
                  {notifications.map((item) => (
                    <div
                      key={item.id}
                      className={`px-4 py-3 ${item.unread ? 'bg-[#EEF4FC]/50' : 'bg-white'}`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-semibold text-slate-900">{item.title}</p>
                        <span className="text-[11px] text-slate-400">{item.timeAgo}</span>
                      </div>
                      <p className="mt-1 text-xs text-slate-600">{item.message}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          <ThemeToggle />

          <Button
            variant="ghost"
            size="sm"
            onClick={() => void logout()}
            className="hidden sm:inline-flex"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign Out
          </Button>
        </div>
      </div>
    </header>
  );
}
