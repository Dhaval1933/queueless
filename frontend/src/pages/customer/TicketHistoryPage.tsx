import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AxiosError } from 'axios';
import { Search } from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { DataTable, type DataTableColumn } from '../../components/ui/DataTable';
import { SelectInput, TextInput } from '../../components/ui/FormFields';
import { Modal } from '../../components/ui/Modal';
import { TicketStatusBadge } from '../../components/ui/StatusBadge';
import { ticketApi } from '../../services/ticketApi';
import type { ApiTicketDetail } from '../../types/api';
import type { TicketStatus } from '../../types/domain';
import { formatDurationSec, formatShortDateTime } from '../../utils/formatters';

export function TicketHistoryPage() {
  const navigate = useNavigate();
  const [tickets, setTickets] = useState<ApiTicketDetail[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | TicketStatus>('ALL');
  const [selectedTicket, setSelectedTicket] = useState<ApiTicketDetail | null>(null);

  const loadHistory = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await ticketApi.getMyTickets();
      setTickets([...data.activeTickets, ...data.historyTickets]);
    } catch (err) {
      const axiosErr = err as AxiosError<{ error?: { message?: string } }>;
      setError(axiosErr.response?.data?.error?.message || 'Unable to fetch ticket history.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadHistory();
  }, [loadHistory]);

  const filteredTickets = useMemo(() => {
    const query = search.trim().toLowerCase();
    return tickets.filter((t) => {
      if (statusFilter !== 'ALL' && t.status !== statusFilter) return false;
      if (!query) return true;
      return (
        String(t.ticketNumber).includes(query) ||
        t.businessName.toLowerCase().includes(query) ||
        t.queueName.toLowerCase().includes(query)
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
      key: 'business',
      header: 'Business & Queue',
      render: (row) => (
        <div>
          <p className="font-medium text-slate-900">{row.businessName}</p>
          <p className="text-xs text-slate-500">{row.queueName}</p>
        </div>
      ),
    },
    {
      key: 'joined',
      header: 'Joined',
      render: (row) => (
        <span className="text-xs text-slate-600">{formatShortDateTime(row.joinedAt)}</span>
      ),
    },
    {
      key: 'est',
      header: 'Position / Wait',
      render: (row) => (
        <span className="tabular-nums text-xs text-slate-700">
          {row.status === 'WAITING' && row.queuePosition !== null
            ? `#${row.queuePosition} (~${formatDurationSec(row.estimatedWaitSeconds)})`
            : '—'}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (row) => <TicketStatusBadge status={row.status} />,
    },
    {
      key: 'action',
      header: 'Actions',
      align: 'right',
      render: (row) => (
        <Button
          variant="ghost"
          size="sm"
          onClick={(e) => {
            e.stopPropagation();
            setSelectedTicket(row);
          }}
        >
          Details
        </Button>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-[#0B162C]">Ticket History</h1>
        <p className="mt-1 text-sm text-slate-500">
          Review all active and past tickets issued to your account.
        </p>
      </div>

      <Card>
        <div className="grid gap-4 sm:grid-cols-12">
          <div className="relative sm:col-span-8">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <TextInput
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by ticket number, business, or queue..."
              className="pl-9"
            />
          </div>
          <div className="sm:col-span-4">
            <SelectInput
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'ALL' | TicketStatus)}
            >
              <option value="ALL">All Statuses</option>
              <option value="WAITING">Waiting</option>
              <option value="CALLED">Called</option>
              <option value="SERVING">Serving</option>
              <option value="SERVED">Served</option>
              <option value="SKIPPED">Skipped</option>
              <option value="CANCELLED">Cancelled</option>
              <option value="NO_SHOW">No-Show</option>
            </SelectInput>
          </div>
        </div>
      </Card>

      <DataTable
        columns={columns}
        data={filteredTickets}
        keyExtractor={(row) => row.id}
        isLoading={loading}
        error={error}
        onRetry={() => void loadHistory()}
        emptyTitle="No ticket records found"
        emptyDescription="Join an open queue to see your tickets here."
        emptyActionLabel="Join Queue"
        onEmptyAction={() => navigate('/customer/join')}
        onRowClick={(row) => setSelectedTicket(row)}
      />

      <Modal
        open={Boolean(selectedTicket)}
        onClose={() => setSelectedTicket(null)}
        title={selectedTicket ? `Ticket #${selectedTicket.ticketNumber}` : ''}
        subtitle={
          selectedTicket
            ? `${selectedTicket.businessName} · ${selectedTicket.queueName}`
            : undefined
        }
        footer={
          <>
            <Button variant="outline" onClick={() => setSelectedTicket(null)}>
              Close
            </Button>
            {selectedTicket && (
              <Button
                variant="primary"
                onClick={() => navigate(`/customer/tickets/${selectedTicket.id}`)}
              >
                Open Pass
              </Button>
            )}
          </>
        }
      >
        {selectedTicket && (
          <div className="space-y-3 text-sm">
            <div className="flex items-center justify-between">
              <span className="text-slate-500">Status</span>
              <TicketStatusBadge status={selectedTicket.status} />
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-500">Joined</span>
              <span className="tabular-nums text-slate-900">
                {formatShortDateTime(selectedTicket.joinedAt)}
              </span>
            </div>
            {selectedTicket.calledAt && (
              <div className="flex items-center justify-between">
                <span className="text-slate-500">Called</span>
                <span className="tabular-nums text-slate-900">
                  {formatShortDateTime(selectedTicket.calledAt)}
                </span>
              </div>
            )}
            {selectedTicket.servingStartedAt && (
              <div className="flex items-center justify-between">
                <span className="text-slate-500">Serving Started</span>
                <span className="tabular-nums text-slate-900">
                  {formatShortDateTime(selectedTicket.servingStartedAt)}
                </span>
              </div>
            )}
            {selectedTicket.servedAt && (
              <div className="flex items-center justify-between">
                <span className="text-slate-500">Served</span>
                <span className="tabular-nums text-slate-900">
                  {formatShortDateTime(selectedTicket.servedAt)}
                </span>
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
