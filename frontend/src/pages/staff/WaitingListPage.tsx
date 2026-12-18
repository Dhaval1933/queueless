import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AxiosError } from 'axios';
import { RefreshCw, Search } from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { DataTable, type DataTableColumn } from '../../components/ui/DataTable';
import { SelectInput, TextInput } from '../../components/ui/FormFields';
import { TicketStatusBadge } from '../../components/ui/StatusBadge';
import { useToast } from '../../components/ui/ToastProvider';
import { useQueueRealtime } from '../../hooks/useSocket';
import { queueApi } from '../../services/queueApi';
import { ticketApi } from '../../services/ticketApi';
import type { ApiQueue, ApiTicketDetail } from '../../types/api';
import type { TicketStatus } from '../../types/domain';
import { formatDurationSec, formatShortTime } from '../../utils/formatters';

export function WaitingListPage() {
  const { showToast } = useToast();
  const [assignedQueues, setAssignedQueues] = useState<ApiQueue[]>([]);
  const [selectedQueueId, setSelectedQueueId] = useState('');
  const [tickets, setTickets] = useState<ApiTicketDetail[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ACTIVE' | 'ALL' | TicketStatus>('ACTIVE');
  const [busyId, setBusyId] = useState<string | null>(null);
  const syncTimerRef = useRef<number | null>(null);

  const loadTickets = useCallback(async (queueId: string, silent = false) => {
    if (!silent) setLoading(true);
    setError(null);
    try {
      const data = await ticketApi.listQueueTickets(queueId);
      setTickets(data.tickets);
    } catch (err) {
      const axiosErr = err as AxiosError<{ error?: { message?: string } }>;
      setError(axiosErr.response?.data?.error?.message || 'Unable to load queue tickets.');
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  const loadInitial = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const assigned = await queueApi.listAssigned();
      setAssignedQueues(assigned);
      const targetId = assigned[0]?._id || '';
      setSelectedQueueId(targetId);
      if (targetId) {
        await loadTickets(targetId, true);
      } else {
        setTickets([]);
      }
    } catch (err) {
      const axiosErr = err as AxiosError<{ error?: { message?: string } }>;
      setError(axiosErr.response?.data?.error?.message || 'Unable to load assigned queues.');
    } finally {
      setLoading(false);
    }
  }, [loadTickets]);

  useEffect(() => {
    void loadInitial();
    return () => {
      if (syncTimerRef.current !== null) {
        window.clearTimeout(syncTimerRef.current);
      }
    };
  }, [loadInitial]);

  const scheduleTicketsSync = useCallback(() => {
    if (!selectedQueueId) return;
    if (syncTimerRef.current !== null) {
      window.clearTimeout(syncTimerRef.current);
    }
    syncTimerRef.current = window.setTimeout(() => {
      syncTimerRef.current = null;
      void loadTickets(selectedQueueId, true);
    }, 120);
  }, [selectedQueueId, loadTickets]);

  useQueueRealtime(selectedQueueId || null, () => {
    scheduleTicketsSync();
  });

  const handleAction = async (
    ticketId: string,
    fn: () => Promise<ApiTicketDetail>,
    label: string
  ) => {
    setBusyId(ticketId);
    try {
      await fn();
      showToast({ title: label, tone: 'success' });
      if (selectedQueueId) await loadTickets(selectedQueueId, true);
    } catch (err) {
      const axiosErr = err as AxiosError<{ error?: { message?: string } }>;
      showToast({
        title: 'Transition failed',
        message: axiosErr.response?.data?.error?.message || 'Unable to update ticket.',
        tone: 'error',
      });
    } finally {
      setBusyId(null);
    }
  };

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return tickets.filter((t) => {
      if (statusFilter === 'ACTIVE' && !['WAITING', 'CALLED', 'SERVING'].includes(t.status)) {
        return false;
      }
      if (statusFilter !== 'ACTIVE' && statusFilter !== 'ALL' && t.status !== statusFilter) {
        return false;
      }
      if (!query) return true;
      return (
        String(t.ticketNumber).includes(query) ||
        (t.customerName?.toLowerCase().includes(query) ?? false) ||
        (t.customerEmail?.toLowerCase().includes(query) ?? false)
      );
    });
  }, [tickets, search, statusFilter]);

  const columns: DataTableColumn<ApiTicketDetail>[] = [
    {
      key: 'number',
      header: 'Ticket #',
      render: (row) => (
        <span className="tabular-nums font-semibold text-[#0B162C]">#{row.ticketNumber}</span>
      ),
    },
    {
      key: 'customer',
      header: 'Customer',
      render: (row) => (
        <div>
          <p className="font-medium text-slate-900">{row.customerName || 'Customer'}</p>
          {row.customerEmail && <p className="text-xs text-slate-500">{row.customerEmail}</p>}
        </div>
      ),
    },
    {
      key: 'joined',
      header: 'Joined',
      render: (row) => (
        <span className="tabular-nums text-xs text-slate-600">{formatShortTime(row.joinedAt)}</span>
      ),
    },
    {
      key: 'eta',
      header: 'Est. Wait',
      render: (row) => (
        <span className="tabular-nums text-xs font-medium text-slate-700">
          {row.status === 'WAITING' ? formatDurationSec(row.estimatedWaitSeconds) : '—'}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (row) => <TicketStatusBadge status={row.status} />,
    },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      render: (row) => {
        const busy = busyId === row.id;
        return (
          <div className="flex flex-wrap justify-end gap-1.5">
            {row.status === 'CALLED' && (
              <>
                <Button
                  variant="primary"
                  size="sm"
                  disabled={busy}
                  onClick={() =>
                    void handleAction(row.id, () => ticketApi.serve(row.id), 'Serving started')
                  }
                >
                  Serve
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={busy}
                  onClick={() =>
                    void handleAction(row.id, () => ticketApi.skip(row.id), 'Ticket skipped')
                  }
                >
                  Skip
                </Button>
                <Button
                  variant="danger"
                  size="sm"
                  disabled={busy}
                  onClick={() =>
                    void handleAction(
                      row.id,
                      () => ticketApi.markNoShow(row.id),
                      'Marked no-show'
                    )
                  }
                >
                  No-Show
                </Button>
              </>
            )}
            {row.status === 'SERVING' && (
              <Button
                variant="primary"
                size="sm"
                disabled={busy}
                onClick={() =>
                  void handleAction(row.id, () => ticketApi.complete(row.id), 'Marked SERVED')
                }
              >
                Mark Served
              </Button>
            )}
          </div>
        );
      },
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#0B162C]">
            Waiting Customer List
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Live ticket roster for your assigned service queues.
          </p>
        </div>
        <Button
          variant="outline"
          onClick={() => selectedQueueId && void loadTickets(selectedQueueId)}
          disabled={!selectedQueueId || loading}
        >
          <RefreshCw className="h-4 w-4" />
          Refresh
        </Button>
      </div>

      <Card>
        <div className="grid gap-4 md:grid-cols-12">
          <div className="relative md:col-span-5">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <TextInput
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search ticket # or customer..."
              className="pl-9"
            />
          </div>
          <div className="md:col-span-4">
            <SelectInput
              value={selectedQueueId}
              disabled={assignedQueues.length === 0}
              onChange={(e) => {
                const next = e.target.value;
                setSelectedQueueId(next);
                void loadTickets(next);
              }}
            >
              {assignedQueues.length === 0 ? (
                <option value="">No assigned queues</option>
              ) : (
                assignedQueues.map((q) => (
                  <option key={q._id} value={q._id}>
                    {q.name}
                  </option>
                ))
              )}
            </SelectInput>
          </div>
          <div className="md:col-span-3">
            <SelectInput
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(e.target.value as 'ACTIVE' | 'ALL' | TicketStatus)
              }
            >
              <option value="ACTIVE">Active (Waiting / Called / Serving)</option>
              <option value="WAITING">Waiting Only</option>
              <option value="CALLED">Called Only</option>
              <option value="SERVING">Serving Only</option>
              <option value="ALL">All Statuses</option>
            </SelectInput>
          </div>
        </div>
      </Card>

      <DataTable
        columns={columns}
        data={filtered}
        keyExtractor={(row) => row.id}
        isLoading={loading}
        error={error}
        onRetry={() => selectedQueueId && void loadTickets(selectedQueueId)}
        emptyTitle="No tickets in this view"
        emptyDescription="There are no tickets matching your selected queue and status filter."
      />
    </div>
  );
}
