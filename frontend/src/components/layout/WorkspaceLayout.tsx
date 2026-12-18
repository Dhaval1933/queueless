import { useState } from 'react';
import { Outlet } from 'react-router-dom';
import { ConnectivityBanner } from '../diagnostics/NetworkDiagnosticsBar';
import { Sidebar, type WorkspacePortal } from './Sidebar';
import { WorkspaceNavbar } from './WorkspaceNavbar';

interface WorkspaceLayoutProps {
  portal: WorkspacePortal;
}

export function WorkspaceLayout({ portal }: WorkspaceLayoutProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <div className="flex min-h-screen bg-slate-50 text-slate-900">
      <Sidebar
        portal={portal}
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
      />
      <div className="flex min-w-0 flex-1 flex-col">
        <WorkspaceNavbar portal={portal} onOpenMobileSidebar={() => setMobileOpen(true)} />
        <ConnectivityBanner />
        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:px-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
