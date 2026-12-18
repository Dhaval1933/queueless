import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, Clock, QrCode, Ticket as TicketIcon } from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { DataTable, type DataTableColumn } from '../../components/ui/DataTable';
import { TextInput } from '../../components/ui/FormFields';
import { StatCard } from '../../components/ui/StatCard';
import { QueueStatusBadge, TicketStatusBadge } from '../../components/ui/StatusBadge';
import { useToast } from '../../components/ui/ToastProvider';
import { PLACEHOLDER_QUEUES, PLACEHOLDER_TICKETS } from '../../data/placeholderData';
import type { Ticket } from '../../types/domain';
import { formatDurationSec, formatShortDateTime } from '../../utils/formatters';

export function CustomerDashboardPage() {
  const navigate = useNavigate();
  const { showToast } = useToast();
  const [qrInput, setQrInput] = useState('');

  const activeTicket = PLACEHOLDER_TICKETS[0];
  const recentHistory = PLACEHOLDER_TICKETS.filter((t) =>
    ['COMPLETED', 'CANCELLED', 'NO_SHOW'].includes(t.status)
  );
  const openQueues = PLACEHOLDER_QUEUES.filter((q) => q.status === 'OPEN').slice(0, 4);

  const handleQuickQr = (e: React.FormEvent) => {
    e.preventDefault();
    const token = qrInput.trim().toUpperCase();
    const matched = PLACEHOLDER_QUEUES.find(
      (q) => q.qrToken.toUpperCase() === token || q.code.toUpperCase() === token
    );
    if (matched) {
      navigate(`/customer/join/${matched.id}`);
      return;
    }
    showToast({
      title: 'QR token preview',
      message: token
        ? `No placeholder queue matched "${token}". Opening general Join Queue screen.`
        : 'Opening Join Queue selector.',
      tone: 'info',
    });
    navigate('/customer/join');
  };

  const historyColumns: DataTableColumn<Ticket>[] = [
    {
      key: 'code',
      header: 'Ticket',
      render: (row) => (
        <span className="tabular-nums font-semibold text-[#0B162C]">{row.displayCode}</span>
      ),
    },
    {
      key: 'service',
      header: 'Business & Queue',
      render: (row) => (
        <div>
          <p className="font-medium text-slate-900">{row.businessName}</p>
          <p className="text-xs text-slate-500">{row.queueName}</p>
        </div>
      ),
    },
    {
      key: 'date',
      header: 'Date',
      render: (row) => <span className="text-xs text-slate-600">{formatShortDateTime(row.joinedAt)}</span>,
    },
    {
      key: 'wait',
      header: 'Actual Wait',
      render: (row) => (
        <span className="tabular-nums text-xs font-medium text-slate-700">
          {row.actualWaitSec ? formatDurationSec(row.actualWaitSec) : '—'}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (row) => <TicketStatusBadge status={row.status} />,
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#0B162C]">
            Customer Dashboard
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Track your active virtual ticket, join via QR, or browse open queues.
          </p>
        </div>
        <Link to="/customer/join">
          <Button variant="primary">
            <QrCode className="h-4 w-4" />
            Join a Queue
          </Button>
        </Link>
      </div>

      {/* Active Ticket Banner */}
      {activeTicket && (
        <div className="flex flex-col justify-between gap-5 rounded-2xl border border-[#1E335A] bg-[#0B162C] p-6 text-white lg:flex-row lg:items-center">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2.5">
              <Badge tone="info">Active Pass</Badge>
              <span className="text-xs text-slate-300">{activeTicket.businessName}</span>
            </div>
            <div className="flex flex-wrap items-baseline gap-3">
              <span className="tabular-nums text-3xl font-bold tracking-tight">
                {activeTicket.displayCode}
              </span>
              <span className="text-sm text-slate-300">{activeTicket.queueName}</span>
            </div>
            <p className="text-sm text-slate-300">
              Position ahead:{' '}
              <strong className="tabular-nums text-white">{activeTicket.positionAhead}</strong> ·
              ML Estimated Wait:{' '}
              <strong className="tabular-nums text-white">
                {formatDurationSec(activeTicket.estimatedWaitSec)}
              </strong>
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Link to={`/customer/tickets/${activeTicket.id}`}>
              <Button variant="primary" size="lg">
                Open Digital Ticket
                <ArrowRight className="h-4 w-4" />
              </Button>
            </Link>
          </div>
        </div>
      )}

      {/* KPI Row */}
      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard
          label="Active Tickets"
          value={1}
          icon={<TicketIcon className="h-4 w-4" />}
          helper="1 ticket currently in WAITING state"
        />
        <StatCard
          label="Visits This Month"
          value={4}
          delta="+1 vs Nov"
          deltaTone="info"
          icon={<Clock className="h-4 w-4" />}
          helper="Across 4 partner locations"
        />
        <StatCard
          label="Avg Actual Wait"
          value="5m 30s"
          delta="Below SLA"
          deltaTone="success"
          icon={<QrCode className="h-4 w-4" />}
          helper="Based on completed visits"
        />
      </div>

      {/* Quick QR Join + Nearby Open Queues */}
      <div className="grid gap-6 lg:grid-cols-12">
        <Card
          title="Quick Join by QR Token"
          subtitle="Enter a lobby token (e.g. QL-NB-A101) to jump straight to check-in"
          className="lg:col-span-5"
        >
          <form onSubmit={handleQuickQr} className="space-y-3">
            <TextInput
              value={qrInput}
              onChange={(e) => setQrInput(e.target.value)}
              placeholder="e.g. QL-NB-A101"
              aria-label="Queue QR token"
            />
            <div className="flex flex-wrap gap-2">
              <Button type="submit" variant="navy" className="flex-1">
                Resolve &amp; Join
              </Button>
              <Link to="/businesses">
                <Button variant="outline">Browse Directory</Button>
              </Link>
            </div>
          </form>
        </Card>

        <Card
          title="Open Queues Near You"
          subtitle="Shortest ML-estimated wait times right now"
          className="lg:col-span-7"
          action={
            <Link to="/businesses" className="text-xs font-medium text-[#2558B8] hover:underline">
              View all →
            </Link>
          }
        >
          <div className="divide-y divide-slate-100">
            {openQueues.map((q) => (
              <div key={q.id} className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-slate-900">{q.name}</p>
                  <p className="text-xs text-slate-500">
                    {q.businessName} · {q.waitingCount} waiting
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <span className="tabular-nums text-xs font-semibold text-slate-700">
                    ~{formatDurationSec(q.estimatedWaitSec)}
                  </span>
                  <QueueStatusBadge status={q.status} />
                  <Link to={`/customer/join/${q.id}`}>
                    <Button variant="outline" size="sm">
                      Join
                    </Button>
                  </Link>
                </div>
              </div>
            ))}
          </div>
        </Card>
      </div>

      {/* Recent History */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-[#0B162C]">Recent Visit History</h2>
          <Link to="/customer/history" className="text-xs font-medium text-[#2558B8] hover:underline">
            Full history →
          </Link>
        </div>
        <DataTable
          columns={historyColumns}
          data={recentHistory}
          keyExtractor={(row) => row.id}
          onRowClick={() => navigate('/customer/history')}
        />
      </div>
    </div>
  );
}
