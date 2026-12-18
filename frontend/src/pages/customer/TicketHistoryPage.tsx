import { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { DataTable, type DataTableColumn } from '../../components/ui/DataTable';
import { SelectInput, TextInput } from '../../components/ui/FormFields';
import { Modal } from '../../components/ui/Modal';
import { TicketStatusBadge } from '../../components/ui/StatusBadge';
import { Tabs } from '../../components/ui/Tabs';
import { PLACEHOLDER_TICKETS } from '../../data/placeholderData';
import type { Ticket, TicketStatus } from '../../types/domain';
import { formatDurationSec, formatShortDateTime } from '../../utils/formatters';

export function TicketHistoryPage() {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | TicketStatus>('ALL');
  const [viewMode, setViewMode] = useState<'normal' | 'loading' | 'empty' | 'error'>('normal');
  const [selectedTicket, setSelectedTicket] = useState<Ticket | null>(null);

  const filteredTickets = useMemo(() => {
    if (viewMode === 'empty') return [];
    const query = search.trim().toLowerCase();
    return PLACEHOLDER_TICKETS.filter((t) => {
      if (statusFilter !== 'ALL' && t.status !== statusFilter) return false;
      if (!query) return true;
      return (
        t.displayCode.toLowerCase().includes(query) ||
        t.businessName.toLowerCase().includes(query) ||
        t.queueName.toLowerCase().includes(query)
      );
    });
  }, [search, statusFilter, viewMode]);

  const columns: DataTableColumn<Ticket>[] = [
    {
      key: 'code',
      header: 'Ticket',
      render: (row) => (
        <span className="tabular-nums font-semibold text-[#0B162C]">{row.displayCode}</span>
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
      header: 'Issued',
      render: (row) => (
        <span className="text-xs text-slate-600">{formatShortDateTime(row.joinedAt)}</span>
      ),
    },
    {
      key: 'wait',
      header: 'Wait Time',
      render: (row) => (
        <span className="tabular-nums text-xs font-medium text-slate-700">
          {row.actualWaitSec
            ? formatDurationSec(row.actualWaitSec)
            : row.estimatedWaitSec
              ? `~${formatDurationSec(row.estimatedWaitSec)}`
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
      header: 'Details',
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
          Inspect
        </Button>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#0B162C]">Ticket History</h1>
          <p className="mt-1 text-sm text-slate-500">
            Review past and active visits, wait durations, and state transitions.
          </p>
        </div>
        <Tabs
          value={viewMode}
          onChange={(v) => setViewMode(v as 'normal' | 'loading' | 'empty' | 'error')}
          options={[
            { id: 'normal', label: 'Data' },
            { id: 'loading', label: 'Skeleton' },
            { id: 'empty', label: 'Empty' },
            { id: 'error', label: 'Error' },
          ]}
        />
      </div>

      <Card>
        <div className="grid gap-4 sm:grid-cols-12">
          <div className="relative sm:col-span-8">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <TextInput
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by ticket code, business, or queue..."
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
              <option value="COMPLETED">Completed</option>
              <option value="CANCELLED">Cancelled</option>
              <option value="SKIPPED">Skipped</option>
              <option value="NO_SHOW">No-Show</option>
            </SelectInput>
          </div>
        </div>
      </Card>

      <DataTable
        columns={columns}
        data={filteredTickets}
        keyExtractor={(row) => row.id}
        isLoading={viewMode === 'loading'}
        error={
          viewMode === 'error'
            ? 'Unable to fetch ticket history from server. Check network connection and retry.'
            : null
        }
        onRetry={() => setViewMode('normal')}
        emptyTitle="No ticket records match"
        emptyDescription="Clear your search filter or join a queue to generate a new ticket."
        emptyActionLabel="Reset View"
        onEmptyAction={() => {
          setViewMode('normal');
          setStatusFilter('ALL');
          setSearch('');
        }}
        onRowClick={(row) => setSelectedTicket(row)}
      />

      <Modal
        open={Boolean(selectedTicket)}
        onClose={() => setSelectedTicket(null)}
        title={selectedTicket ? `Ticket ${selectedTicket.displayCode}` : ''}
        subtitle={
          selectedTicket
            ? `${selectedTicket.businessName} · ${selectedTicket.queueName}`
            : undefined
        }
        footer={
          <Button variant="outline" onClick={() => setSelectedTicket(null)}>
            Close
          </Button>
        }
      >
        {selectedTicket && (
          <div className="space-y-4">
            <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-sm">
              <span className="text-slate-600">Current Status</span>
              <TicketStatusBadge status={selectedTicket.status} />
            </div>
            <div>
              <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
                State Transition Audit
              </p>
              <div className="space-y-2">
                {selectedTicket.stateHistory.map((entry, idx) => (
                  <div
                    key={idx}
                    className="flex items-center justify-between rounded-lg border border-slate-100 px-3 py-2 text-xs"
                  >
                    <div>
                      <span className="font-semibold text-slate-900">
                        {entry.from ? `${entry.from} → ${entry.to}` : entry.to}
                      </span>
                      <p className="text-slate-500">Actor: {entry.actor}</p>
                    </div>
                    <span className="tabular-nums text-slate-500">
                      {formatShortDateTime(entry.at)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
