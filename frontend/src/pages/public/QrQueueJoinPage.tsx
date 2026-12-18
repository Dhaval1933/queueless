import { useCallback, useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { AxiosError } from 'axios';
import {
  AlertCircle,
  ArrowRight,
  Clock,
  MapPin,
  Radio,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { ErrorState } from '../../components/ui/ErrorState';
import { SkeletonCard } from '../../components/ui/Skeleton';
import { QueueStatusBadge } from '../../components/ui/StatusBadge';
import { useToast } from '../../components/ui/ToastProvider';
import { useAuth } from '../../hooks/useAuth';
import { queueApi } from '../../services/queueApi';
import { ticketApi } from '../../services/ticketApi';
import type { ApiPublicQueueInfo } from '../../types/api';
import { formatDurationSec } from '../../utils/formatters';

const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function QrQueueJoinPage() {
  const { publicCode } = useParams<{ publicCode: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  const { user, isAuthenticated, isLoading: authLoading } = useAuth();
  const { showToast } = useToast();

  const [queueInfo, setQueueInfo] = useState<ApiPublicQueueInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [joining, setJoining] = useState(false);
  const [joinError, setJoinError] = useState<string | null>(null);

  const loadQueueInfo = useCallback(async () => {
    if (!publicCode) return;
    setLoading(true);
    setError(null);
    try {
      const data = await queueApi.getPublicByCode(publicCode);
      setQueueInfo(data);
    } catch (err) {
      const axiosErr = err as AxiosError<{ error?: { message?: string } }>;
      setError(
        axiosErr.response?.data?.error?.message ||
          'This QR code is invalid, expired, or no longer available.'
      );
    } finally {
      setLoading(false);
    }
  }, [publicCode]);

  useEffect(() => {
    void loadQueueInfo();
  }, [loadQueueInfo]);

  const handleJoin = async () => {
    if (!publicCode) return;
    setJoinError(null);
    setJoining(true);
    try {
      const ticket = await ticketApi.joinByPublicCode(publicCode);
      showToast({
        title: `Ticket #${ticket.ticketNumber} issued`,
        message: `You joined ${ticket.queueName}.`,
        tone: 'success',
      });
      navigate(`/customer/tickets/${ticket.id}`);
    } catch (err) {
      const axiosErr = err as AxiosError<{ error?: { message?: string } }>;
      const msg =
        axiosErr.response?.data?.error?.message || 'Unable to join queue. Please try again.';
      setJoinError(msg);
      showToast({ title: 'Could not join queue', message: msg, tone: 'error' });
    } finally {
      setJoining(false);
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-3xl space-y-6 px-4 py-8 sm:px-6">
        <SkeletonCard />
      </div>
    );
  }

  if (error || !queueInfo) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-12 sm:px-6">
        <ErrorState
          title="Queue QR Unavailable"
          message={error || 'The scanned QR code could not be resolved.'}
          onRetry={() => void loadQueueInfo()}
        />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6 px-4 py-6 sm:px-6 sm:py-10">
      {/* Header Banner */}
      <div className="rounded-2xl border border-[#1E335A] bg-[#0B162C] p-6 text-white sm:p-8">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-sky-300">
              {queueInfo.business.name}
            </p>
            <h1 className="mt-1 text-2xl font-semibold tracking-tight sm:text-3xl">
              {queueInfo.name}
            </h1>
            {queueInfo.description && (
              <p className="mt-2 text-sm text-slate-300">{queueInfo.description}</p>
            )}
          </div>
          <QueueStatusBadge status={queueInfo.status} />
        </div>

        <div className="mt-4 flex items-center gap-2 text-xs text-slate-300">
          <MapPin className="h-3.5 w-3.5 shrink-0 text-sky-300" />
          <span>{queueInfo.business.address}</span>
        </div>

        <div className="mt-6 grid grid-cols-3 gap-3 rounded-xl bg-[#132342] p-4">
          <div>
            <p className="text-[11px] font-medium uppercase text-slate-300">Waiting</p>
            <p className="tabular-nums mt-1 flex items-center gap-1.5 text-xl font-semibold text-white">
              <Users className="h-4 w-4 text-sky-300" />
              {queueInfo.waitingCount}
            </p>
          </div>
          <div>
            <p className="text-[11px] font-medium uppercase text-slate-300">Est. Wait</p>
            <p className="tabular-nums mt-1 flex items-center gap-1.5 text-xl font-semibold text-white">
              <Clock className="h-4 w-4 text-sky-300" />
              {queueInfo.isJoinable ? formatDurationSec(queueInfo.estimatedWaitSeconds) : '—'}
            </p>
          </div>
          <div>
            <p className="text-[11px] font-medium uppercase text-slate-300">Now Serving</p>
            <p className="tabular-nums mt-1 flex items-center gap-1.5 text-xl font-semibold text-white">
              <Radio className="h-4 w-4 text-emerald-400" />
              {queueInfo.nowServingTicketNumber !== null
                ? `#${queueInfo.nowServingTicketNumber}`
                : '—'}
            </p>
          </div>
        </div>
      </div>

      {/* Action Card */}
      <Card
        title="Join Queue Virtually"
        subtitle="Receive your digital ticket number and live wait updates on your phone"
        action={<Badge tone="neutral">Code: {queueInfo.publicCode}</Badge>}
      >
        {!queueInfo.isJoinable && (
          <div className="mb-4 flex items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
            <span>
              This queue is currently <strong>{queueInfo.status}</strong> and is not accepting new tickets right now.
            </span>
          </div>
        )}

        {joinError && (
          <div
            role="alert"
            className="mb-4 flex items-start gap-2.5 rounded-lg border border-rose-200 bg-rose-50 p-3.5 text-xs text-rose-800"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
            <span>{joinError}</span>
          </div>
        )}

        {authLoading ? (
          <p className="text-sm text-slate-500">Checking session...</p>
        ) : isAuthenticated && user?.role === 'CUSTOMER' ? (
          <div className="space-y-4">
            <p className="text-sm text-slate-600">
              Signed in as <strong className="text-slate-900">{user.name}</strong> ({user.email}).
            </p>
            <Button
              variant="primary"
              size="lg"
              className="w-full"
              loading={joining}
              disabled={!queueInfo.isJoinable}
              onClick={() => void handleJoin()}
            >
              Join Queue &amp; Issue Ticket
              <ArrowRight className="h-4 w-4" />
            </Button>
          </div>
        ) : isAuthenticated && user ? (
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 text-xs text-slate-600">
            You are signed in as <strong>{user.role}</strong>. Please sign in with a Customer account to join this queue.
          </div>
        ) : (
          <div className="space-y-3">
            <p className="text-sm text-slate-600">
              Sign in or create a quick customer account to receive and track your digital ticket.
            </p>
            <div className="grid gap-2.5 sm:grid-cols-2">
              <Link to="/login" state={{ from: location }}>
                <Button variant="primary" size="lg" className="w-full" disabled={!queueInfo.isJoinable}>
                  Sign In to Join
                </Button>
              </Link>
              <Link to="/register" state={{ from: location }}>
                <Button variant="outline" size="lg" className="w-full" disabled={!queueInfo.isJoinable}>
                  Create Account
                </Button>
              </Link>
            </div>
          </div>
        )}

        <p className="mt-4 flex items-center gap-1.5 text-xs text-slate-500">
          <ShieldCheck className="h-4 w-4 shrink-0 text-[#2558B8]" />
          Active queue status is validated atomically on the server at join time.
        </p>
      </Card>

      {/* Business Info & Operating Hours */}
      {(queueInfo.business.description || queueInfo.business.operatingHours.length > 0) && (
        <Card title="Business & Service Information">
          {queueInfo.business.description && (
            <p className="text-sm text-slate-600">{queueInfo.business.description}</p>
          )}
          {queueInfo.business.operatingHours.length > 0 && (
            <div className="mt-4 grid gap-2 border-t border-slate-100 pt-4 text-xs sm:grid-cols-2">
              {queueInfo.business.operatingHours.map((h) => (
                <div key={h.dayOfWeek} className="flex justify-between rounded-md bg-slate-50 px-3 py-1.5">
                  <span className="font-medium text-slate-700">{DAY_NAMES[h.dayOfWeek]}</span>
                  <span className="tabular-nums text-slate-600">
                    {h.isClosed ? 'Closed' : `${h.openTime} – ${h.closeTime}`}
                  </span>
                </div>
              ))}
            </div>
          )}
        </Card>
      )}
    </div>
  );
}
