import { useMemo, useState } from 'react';
import { Plus, QrCode, RefreshCw } from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { DataTable, type DataTableColumn } from '../../components/ui/DataTable';
import { FormField, SelectInput, TextInput } from '../../components/ui/FormFields';
import { Modal } from '../../components/ui/Modal';
import { QrCodePreview } from '../../components/ui/QrCodePreview';
import { QueueStatusBadge } from '../../components/ui/StatusBadge';
import { useToast } from '../../components/ui/ToastProvider';
import { PLACEHOLDER_BUSINESSES, PLACEHOLDER_QUEUES } from '../../data/placeholderData';
import type { QueueItem, QueueStatus } from '../../types/domain';
import { formatDurationSec } from '../../utils/formatters';

export function QueueManagementPage() {
  const { showToast } = useToast();
  const [businessFilter, setBusinessFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | QueueStatus>('ALL');
  const [formModalOpen, setFormModalOpen] = useState(false);
  const [qrModalQueue, setQrModalQueue] = useState<QueueItem | null>(null);
  const [editingQueue, setEditingQueue] = useState<QueueItem | null>(null);

  const [queueName, setQueueName] = useState('');
  const [queuePrefix, setQueuePrefix] = useState('A');
  const [queueCapacity, setQueueCapacity] = useState('50');
  const [queueBusinessId, setQueueBusinessId] = useState(PLACEHOLDER_BUSINESSES[0].id);

  const filtered = useMemo(() => {
    return PLACEHOLDER_QUEUES.filter((q) => {
      if (businessFilter !== 'ALL' && q.businessId !== businessFilter) return false;
      if (statusFilter !== 'ALL' && q.status !== statusFilter) return false;
      return true;
    });
  }, [businessFilter, statusFilter]);

  const openCreate = () => {
    setEditingQueue(null);
    setQueueName('');
    setQueuePrefix('Q');
    setQueueCapacity('40');
    setQueueBusinessId(PLACEHOLDER_BUSINESSES[0].id);
    setFormModalOpen(true);
  };

  const openEdit = (q: QueueItem) => {
    setEditingQueue(q);
    setQueueName(q.name);
    setQueuePrefix(q.prefix);
    setQueueCapacity(String(q.maxCapacity));
    setQueueBusinessId(q.businessId);
    setFormModalOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    setFormModalOpen(false);
    showToast({
      title: editingQueue ? 'Queue Updated (Preview)' : 'Queue Created (Preview)',
      message: `${queueName || 'New Queue'} configuration validated.`,
      tone: 'success',
    });
  };

  const columns: DataTableColumn<QueueItem>[] = [
    {
      key: 'name',
      header: 'Queue',
      render: (row) => (
        <div className="flex items-center gap-2.5">
          <span className="rounded bg-[#0B162C] px-2 py-0.5 font-mono text-xs font-semibold text-white">
            {row.prefix}
          </span>
          <div>
            <p className="font-semibold text-slate-900">{row.name}</p>
            <p className="text-xs text-slate-500">{row.businessName}</p>
          </div>
        </div>
      ),
    },
    {
      key: 'capacity',
      header: 'Waiting / Cap',
      render: (row) => (
        <span className="tabular-nums text-xs font-medium text-slate-800">
          {row.waitingCount} / {row.maxCapacity}
        </span>
      ),
    },
    {
      key: 'staff',
      header: 'Staff',
      render: (row) => (
        <span className="tabular-nums text-xs text-slate-700">{row.activeStaffCount}</span>
      ),
    },
    {
      key: 'eta',
      header: 'Est. Wait',
      render: (row) => (
        <span className="tabular-nums text-xs font-medium text-slate-800">
          {row.status === 'CLOSED' ? '—' : formatDurationSec(row.estimatedWaitSec)}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (row) => <QueueStatusBadge status={row.status} />,
    },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      render: (row) => (
        <div className="flex justify-end gap-1.5">
          <Button variant="outline" size="sm" onClick={() => setQrModalQueue(row)}>
            <QrCode className="h-3.5 w-3.5" />
            QR
          </Button>
          <Button variant="ghost" size="sm" onClick={() => openEdit(row)}>
            Edit
          </Button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#0B162C]">
            Queue &amp; QR Management
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Create service queues, adjust capacity limits, and rotate lobby QR tokens.
          </p>
        </div>
        <Button variant="primary" onClick={openCreate}>
          <Plus className="h-4 w-4" />
          Create Queue
        </Button>
      </div>

      <Card>
        <div className="grid gap-4 sm:grid-cols-2">
          <SelectInput value={businessFilter} onChange={(e) => setBusinessFilter(e.target.value)}>
            <option value="ALL">All Businesses</option>
            {PLACEHOLDER_BUSINESSES.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </SelectInput>
          <SelectInput
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'ALL' | QueueStatus)}
          >
            <option value="ALL">All Statuses</option>
            <option value="OPEN">Open</option>
            <option value="PAUSED">Paused</option>
            <option value="CLOSED">Closed</option>
          </SelectInput>
        </div>
      </Card>

      <DataTable columns={columns} data={filtered} keyExtractor={(row) => row.id} />

      {/* Create / Edit Queue Modal */}
      <Modal
        open={formModalOpen}
        onClose={() => setFormModalOpen(false)}
        title={editingQueue ? `Edit ${editingQueue.name}` : 'Create Service Queue'}
        footer={
          <>
            <Button variant="outline" onClick={() => setFormModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" form="queue-form" variant="primary">
              {editingQueue ? 'Save Queue' : 'Create Queue'}
            </Button>
          </>
        }
      >
        <form id="queue-form" onSubmit={handleSave} className="space-y-4">
          <FormField label="Business" htmlFor="q-biz">
            <SelectInput
              id="q-biz"
              value={queueBusinessId}
              onChange={(e) => setQueueBusinessId(e.target.value)}
            >
              {PLACEHOLDER_BUSINESSES.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </SelectInput>
          </FormField>
          <FormField label="Queue Name" htmlFor="q-name" required>
            <TextInput
              id="q-name"
              value={queueName}
              onChange={(e) => setQueueName(e.target.value)}
              placeholder="e.g. General Outpatient Triage"
            />
          </FormField>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Ticket Prefix" htmlFor="q-prefix" required>
              <TextInput
                id="q-prefix"
                maxLength={3}
                value={queuePrefix}
                onChange={(e) => setQueuePrefix(e.target.value.toUpperCase())}
              />
            </FormField>
            <FormField label="Max Waiting Capacity" htmlFor="q-cap" required>
              <TextInput
                id="q-cap"
                type="number"
                min={5}
                value={queueCapacity}
                onChange={(e) => setQueueCapacity(e.target.value)}
              />
            </FormField>
          </div>
        </form>
      </Modal>

      {/* QR Code Preview Modal */}
      <Modal
        open={Boolean(qrModalQueue)}
        onClose={() => setQrModalQueue(null)}
        title={qrModalQueue ? `Lobby QR — ${qrModalQueue.name}` : ''}
        subtitle={qrModalQueue?.businessName}
        size="sm"
        footer={
          <>
            <Button variant="outline" onClick={() => setQrModalQueue(null)}>
              Close
            </Button>
            <Button
              variant="navy"
              onClick={() => {
                if (!qrModalQueue) return;
                showToast({
                  title: 'QR Token Rotated (Preview)',
                  message: `Previous token ${qrModalQueue.qrToken} would be invalidated immediately.`,
                  tone: 'info',
                });
                setQrModalQueue(null);
              }}
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Rotate Token
            </Button>
          </>
        }
      >
        {qrModalQueue && (
          <div className="flex flex-col items-center py-2 text-center">
            <QrCodePreview
              value={qrModalQueue.qrToken}
              size={188}
              label={qrModalQueue.qrToken}
            />
            <p className="mt-4 text-xs text-slate-500">
              Display at check-in kiosks or waiting room signage. Rotating invalidates older photos of the QR code.
            </p>
          </div>
        )}
      </Modal>
    </div>
  );
}
