import { Link } from 'react-router-dom';
import { ShieldAlert } from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { getHomeRouteForRole } from '../../context/AuthContext';
import { useAuth } from '../../hooks/useAuth';

export function UnauthorizedPage() {
  const { user, logout } = useAuth();

  return (
    <div className="mx-auto max-w-lg px-4 py-16 sm:px-6">
      <Card>
        <div className="flex flex-col items-center text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-rose-50 text-rose-600">
            <ShieldAlert className="h-6 w-6" />
          </div>
          <h1 className="mt-4 text-xl font-semibold text-[#0B162C]">Access Restricted</h1>
          <p className="mt-2 text-sm text-slate-600">
            {user
              ? `Your current account role (${user.role}) does not have permission to view this workspace.`
              : 'You do not have permission to view this workspace.'}
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            {user ? (
              <Link to={getHomeRouteForRole(user.role)}>
                <Button variant="primary">Go to My Workspace</Button>
              </Link>
            ) : (
              <Link to="/login">
                <Button variant="primary">Sign In</Button>
              </Link>
            )}
            <Link to="/">
              <Button variant="outline">Back Home</Button>
            </Link>
            {user && (
              <Button variant="ghost" onClick={() => void logout()}>
                Sign Out
              </Button>
            )}
          </div>
        </div>
      </Card>
    </div>
  );
}
