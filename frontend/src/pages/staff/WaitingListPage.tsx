import { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { DataTable, type DataTableColumn } from '../../components/ui/DataTable';
import { SelectInput, TextInput } from '../../components/ui/FormFields';
import { Modal } from '../../components/ui/Modal';
import { TicketStatusBadge } from '../../components/ui/StatusBadge';
import { useToast } from '../../components/ui/ToastProvider';
import { PLACEHOLDER_QUEUES, PLACEHOLDER_TICKETS } from '../../data/placeholderData';
import type { Ticket } from '../../types/domain';
import { formatDurationSec, formatShortTime } from '../../utils/formatters';

export function WaitingListPage() {
  const { showToast } = useToast();
  const [search, setSearch] = useState('');
  const [queueFilter, setQueueFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ACTIVE');
  const [inspectTicket, setInspectTicket] = useState<Ticket | null>(null);

  const tickets = useMemo(() => {
    const query = search.trim().toLowerCase();
    return PLACEHOLDER_TICKETS.filter((t) => {
      if (queueFilter !== 'ALL' && t.queueId !== queueFilter) return false;
      if (statusFilter === 'ACTIVE' && !['WAITING', 'CALLED', 'SKIPPED'].includes(t.status)) {
        return false;
      }
      if (statusFilter !== 'ACTIVE' && statusFilter !== 'ALL' && t.status !== statusFilter) {
        return false;
      }
      if (!query) return true;
      return (
        t.displayCode.toLowerCase().includes(query) ||
        t.customerName.toLowerCase().includes(query) ||
        t.queueName.toLowerCase().includes(query)
      );
    });
  }, [search, queueFilter, statusFilter]);

  const columns: DataTableColumn<Ticket>[] = [
    {
      key: 'code',
      header: 'Ticket',
      render: (row) => (
        <div className="flex items-center gap-2">
          <span className="tabular-nums font-semibold text-[#0B162C]">{row.displayCode}</span>
          {row.priority === 'PRIORITY' && <Badge tone="warning">Priority</Badge>}
        </div>
      ),
    },
    {
      key: 'customer',
      header: 'Visitor',
      render: (row) => (
        <div>
          <p className="font-medium text-slate-900">{row.customerName}</p>
          {row.customerNote && <p className="text-xs text-slate-500">{row.customerNote}</p>}
        </div>
      ),
    },
    {
      key: 'queue',
      header: 'Queue',
      render: (row) => <span className="text-xs text-slate-700">{row.queueName}</span>,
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
          {row.estimatedWaitSec > 0 ? formatDurationSec(row.estimatedWaitSec) : 'Now'}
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
      render: (row) => (
        <div className="flex justify-end gap-1.5">
          <Button
            variant="outline"
            size="sm"
            onClick={(e) => {
              e.stopPropagation();
              showToast({
                title: 'Call / Recall Preview',
                message: `Dispatched call notification for ${row.displayCode}.`,
                tone: 'info',
              });
            }}
          >
            Call
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={(e) => {
              e.stopPropagation();
              setInspectTicket(row);
            }}
          >
            Details
          </Button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-[#0B162C]">
          Waiting Customer List
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Live operational roster of waiting, called, and skipped visitors across queues.
        </p>
      </div>

      <Card>
        <div className="grid gap-4 md:grid-cols-12">
          <div className="relative md:col-span-5">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <TextInput
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search ticket number or visitor name..."
              className="pl-9"
            />
          </div>
          <div className="md:col-span-4">
            <SelectInput value={queueFilter} onChange={(e) => setQueueFilter(e.target.value)}>
              <option value="ALL">All Queues</option>
              {PLACEHOLDER_QUEUES.map((q) => (
                <option key={q.id} value={q.id}>
                  {q.name}
                </option>
              ))}
            </SelectInput>
          </div>
          <div className="md:col-span-3">
            <SelectInput value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option value="ACTIVE">Active (Waiting / Called / Skipped)</option>
              <option value="WAITING">Waiting Only</option>
              <option value="CALLED">Called Only</option>
              <option value="SKIPPED">Skipped Only</option>
              <option value="ALL">All States</option>
            </SelectInput>
          </div>
        </div>
      </Card>

      <DataTable
        columns={columns}
        data={tickets}
        keyExtractor={(row) => row.id}
        emptyTitle="No customers in selected view"
        emptyDescription="There are no tickets matching these queue and status filters."
        emptyActionLabel="Show Active Roster"
        onEmptyAction={() => {
          setSearch('');
          setQueueFilter('ALL');
          setStatusFilter('ACTIVE');
        }}
        onRowClick={(row) => setInspectTicket(row)}
      />

      <Modal
        open={Boolean(inspectTicket)}
        onClose={() => setInspectTicket(null)}
        title={inspectTicket ? `${inspectTicket.displayCode} — ${inspectTicket.customerName}` : ''}
        subtitle={inspectTicket?.queueName}
        footer={
          <Button variant="outline" onClick={() => setInspectTicket(null)}>
            Close
          </Button>
        }
      >
        {inspectTicket && (
          <div className="space-y-3 text-sm">
            <div className="flex items-center justify-between">
              <span className="text-slate-500">Status</span>
              <TicketStatusBadge status={inspectTicket.status} />
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-500">Priority</span>
              <span className="font-medium text-slate-900">{inspectTicket.priority}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-500">Recall Count</span>
              <span className="tabular-nums font-medium text-slate-900">
                {inspectTicket.recallCount}
              </span>
            </div>
            {inspectTicket.customerNote && (
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700">
                Note: {inspectTicket.customerNote}
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
