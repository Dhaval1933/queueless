import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AxiosError } from 'axios';
import {
  Copy,
  Download,
  Pause,
  Play,
  Plus,
  PowerOff,
  Printer,
  QrCode,
  RefreshCw,
} from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { DataTable, type DataTableColumn } from '../../components/ui/DataTable';
import { FormField, SelectInput, TextArea, TextInput } from '../../components/ui/FormFields';
import { Modal } from '../../components/ui/Modal';
import { Spinner } from '../../components/ui/Spinner';
import { QueueStatusBadge } from '../../components/ui/StatusBadge';
import { useToast } from '../../components/ui/ToastProvider';
import { businessApi } from '../../services/businessApi';
import { queueApi } from '../../services/queueApi';
import type { ApiBusiness, ApiQueue, ApiQueueQrResponse } from '../../types/api';
import type { QueueStatus } from '../../types/domain';
import { formatDurationSec } from '../../utils/formatters';

export function QueueManagementPage() {
  const { showToast } = useToast();
  const [businesses, setBusinesses] = useState<ApiBusiness[]>([]);
  const [selectedBusinessId, setSelectedBusinessId] = useState<string>('');
  const [queues, setQueues] = useState<ApiQueue[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionBusyId, setActionBusyId] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingQueue, setEditingQueue] = useState<ApiQueue | null>(null);
  const [queueName, setQueueName] = useState('');
  const [queueDescription, setQueueDescription] = useState('');
  const [avgServiceSec, setAvgServiceSec] = useState('300');
  const [initialStatus, setInitialStatus] = useState<QueueStatus>('OPEN');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [qrModalQueueId, setQrModalQueueId] = useState<string | null>(null);
  const [qrData, setQrData] = useState<ApiQueueQrResponse | null>(null);
  const [qrLoading, setQrLoading] = useState(false);
  const [qrRotating, setQrRotating] = useState(false);

  const loadBusinessesAndQueues = useCallback(async (preferredBizId?: string) => {
    setLoading(true);
    setError(null);
    try {
      const owned = await businessApi.listMine();
      setBusinesses(owned);
      const targetBizId =
        preferredBizId && owned.some((b) => b.id === preferredBizId)
          ? preferredBizId
          : owned[0]?.id || '';
      setSelectedBusinessId(targetBizId);

      if (targetBizId) {
        const list = await queueApi.listByBusiness(targetBizId);
        setQueues(list);
      } else {
        setQueues([]);
      }
    } catch (err) {
      const axiosErr = err as AxiosError<{ error?: { message?: string } }>;
      setError(axiosErr.response?.data?.error?.message || 'Failed to load queues.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadBusinessesAndQueues();
  }, [loadBusinessesAndQueues]);

  const handleSelectBusiness = async (businessId: string) => {
    setSelectedBusinessId(businessId);
    setLoading(true);
    setError(null);
    try {
      const list = await queueApi.listByBusiness(businessId);
      setQueues(list);
    } catch (err) {
      const axiosErr = err as AxiosError<{ error?: { message?: string } }>;
      setError(axiosErr.response?.data?.error?.message || 'Failed to load queues.');
    } finally {
      setLoading(false);
    }
  };

  const openCreateModal = () => {
    setEditingQueue(null);
    setQueueName('');
    setQueueDescription('');
    setAvgServiceSec('300');
    setInitialStatus('OPEN');
    setFormError(null);
    setModalOpen(true);
  };

  const openEditModal = (queue: ApiQueue) => {
    setEditingQueue(queue);
    setQueueName(queue.name);
    setQueueDescription(queue.description);
    setAvgServiceSec(String(queue.averageServiceTime));
    setFormError(null);
    setModalOpen(true);
  };

  const handleSaveQueue = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const parsedSeconds = Number.parseInt(avgServiceSec, 10);
    if (queueName.trim().length < 2) {
      setFormError('Queue name must be at least 2 characters.');
      return;
    }
    if (Number.isNaN(parsedSeconds) || parsedSeconds < 10 || parsedSeconds > 14400) {
      setFormError('Default service duration must be between 10 and 14400 seconds.');
      return;
    }

    setSaving(true);
    try {
      if (editingQueue) {
        await queueApi.update(editingQueue._id, {
          name: queueName.trim(),
          description: queueDescription.trim(),
          averageServiceTime: parsedSeconds,
        });
        showToast({
          title: 'Queue updated',
          message: `${queueName.trim()} settings saved.`,
          tone: 'success',
        });
      } else {
        await queueApi.create(selectedBusinessId, {
          name: queueName.trim(),
          description: queueDescription.trim(),
          averageServiceTime: parsedSeconds,
          status: initialStatus,
        });
        showToast({
          title: 'Queue created',
          message: `${queueName.trim()} is ready.`,
          tone: 'success',
        });
      }
      setModalOpen(false);
      await handleSelectBusiness(selectedBusinessId);
    } catch (err) {
      const axiosErr = err as AxiosError<{ error?: { message?: string } }>;
      setFormError(axiosErr.response?.data?.error?.message || 'Unable to save queue.');
    } finally {
      setSaving(false);
    }
  };

  const handleLifecycle = async (
    queue: ApiQueue,
    action: 'activate' | 'pause' | 'resume' | 'close'
  ) => {
    setActionBusyId(queue._id);
    try {
      const updated = await queueApi[action](queue._id);
      setQueues((prev) => prev.map((q) => (q._id === updated._id ? updated : q)));
      showToast({
        title: `Queue ${updated.status.toLowerCase()}`,
        message: `${updated.name} is now ${updated.status}.`,
        tone: 'success',
      });
    } catch (err) {
      const axiosErr = err as AxiosError<{ error?: { message?: string } }>;
      showToast({
        title: 'Transition failed',
        message: axiosErr.response?.data?.error?.message || 'Unable to change queue status.',
        tone: 'error',
      });
    } finally {
      setActionBusyId(null);
    }
  };

  const openQrModal = async (queue: ApiQueue) => {
    setQrModalQueueId(queue._id);
    setQrData(null);
    setQrLoading(true);
    try {
      const data = await queueApi.getQr(queue._id, window.location.origin);
      setQrData(data);
    } catch (err) {
      const axiosErr = err as AxiosError<{ error?: { message?: string } }>;
      showToast({
        title: 'QR generation failed',
        message: axiosErr.response?.data?.error?.message || 'Unable to load queue QR code.',
        tone: 'error',
      });
      setQrModalQueueId(null);
    } finally {
      setQrLoading(false);
    }
  };

  const handleRotateQr = async () => {
    if (!qrModalQueueId) return;
    setQrRotating(true);
    try {
      const rotated = await queueApi.rotateQr(qrModalQueueId, window.location.origin);
      setQrData(rotated);
      setQueues((prev) =>
        prev.map((q) => (q._id === qrModalQueueId ? { ...q, publicCode: rotated.publicCode } : q))
      );
      showToast({
        title: 'QR code rotated',
        message: 'Previous QR links are now invalidated.',
        tone: 'info',
      });
    } catch (err) {
      const axiosErr = err as AxiosError<{ error?: { message?: string } }>;
      showToast({
        title: 'Rotation failed',
        message: axiosErr.response?.data?.error?.message || 'Unable to rotate QR code.',
        tone: 'error',
      });
    } finally {
      setQrRotating(false);
    }
  };

  const handleDownloadPng = () => {
    if (!qrData) return;
    const link = document.createElement('a');
    link.href = qrData.qrPngDataUrl;
    link.download = `${qrData.publicCode}-qr.png`;
    link.click();
  };

  const handleDownloadSvg = () => {
    if (!qrData) return;
    const blob = new Blob([qrData.qrSvg], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${qrData.publicCode}-qr.svg`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleCopyJoinUrl = async () => {
    if (!qrData) return;
    try {
      await navigator.clipboard.writeText(qrData.joinUrl);
      showToast({ title: 'Join URL copied', message: qrData.joinUrl, tone: 'success' });
    } catch {
      showToast({ title: 'Copy failed', message: 'Copy manually from the box.', tone: 'warning' });
    }
  };

  const columns: DataTableColumn<ApiQueue>[] = [
    {
      key: 'name',
      header: 'Queue',
      render: (row) => (
        <div>
          <p className="font-semibold text-slate-900">{row.name}</p>
          <p className="text-xs text-slate-500">{row.description || 'No description'}</p>
        </div>
      ),
    },
    {
      key: 'duration',
      header: 'Default Service Time',
      render: (row) => (
        <span className="tabular-nums text-xs font-medium text-slate-800">
          {formatDurationSec(row.averageServiceTime)} ({row.averageServiceTime}s)
        </span>
      ),
    },
    {
      key: 'counter',
      header: 'Ticket Counter',
      render: (row) => (
        <span className="tabular-nums text-xs font-medium text-slate-700">
          #{row.currentTicketCounter}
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
      header: 'Lifecycle & Edit',
      align: 'right',
      render: (row) => {
        const busy = actionBusyId === row._id;
        return (
          <div className="flex flex-wrap justify-end gap-1.5">
            {row.status === 'OPEN' && (
              <Button
                variant="outline"
                size="sm"
                disabled={busy}
                onClick={() => void handleLifecycle(row, 'pause')}
              >
                <Pause className="h-3.5 w-3.5" />
                Pause
              </Button>
            )}
            {row.status === 'PAUSED' && (
              <Button
                variant="primary"
                size="sm"
                disabled={busy}
                onClick={() => void handleLifecycle(row, 'resume')}
              >
                <Play className="h-3.5 w-3.5" />
                Resume
              </Button>
            )}
            {row.status === 'CLOSED' && (
              <Button
                variant="primary"
                size="sm"
                disabled={busy}
                onClick={() => void handleLifecycle(row, 'activate')}
              >
                <Play className="h-3.5 w-3.5" />
                Activate
              </Button>
            )}
            {row.status !== 'CLOSED' && (
              <Button
                variant="danger"
                size="sm"
                disabled={busy}
                onClick={() => void handleLifecycle(row, 'close')}
              >
                <PowerOff className="h-3.5 w-3.5" />
                Close
              </Button>
            )}
            <Button variant="outline" size="sm" onClick={() => void openQrModal(row)}>
              <QrCode className="h-3.5 w-3.5" />
              QR
            </Button>
            <Button variant="ghost" size="sm" onClick={() => openEditModal(row)}>
              Edit
            </Button>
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
            Queue Management
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Create queues, configure default service durations, and control queue availability.
          </p>
        </div>
        <Button variant="primary" onClick={openCreateModal} disabled={!selectedBusinessId}>
          <Plus className="h-4 w-4" />
          Create Queue
        </Button>
      </div>

      <Card>
        <FormField label="Select Business Location" htmlFor="qm-biz-select">
          <SelectInput
            id="qm-biz-select"
            value={selectedBusinessId}
            disabled={businesses.length === 0}
            onChange={(e) => void handleSelectBusiness(e.target.value)}
          >
            {businesses.length === 0 ? (
              <option value="">No businesses found</option>
            ) : (
              businesses.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name} ({b.address})
                </option>
              ))
            )}
          </SelectInput>
        </FormField>
      </Card>

      <DataTable
        columns={columns}
        data={queues}
        keyExtractor={(row) => row._id}
        isLoading={loading}
        error={error}
        onRetry={() => void loadBusinessesAndQueues(selectedBusinessId)}
        emptyTitle={
          businesses.length === 0 ? 'Create a business first' : 'No queues for this business'
        }
        emptyDescription={
          businesses.length === 0
            ? 'You need at least one business before creating queues.'
            : 'Create your first queue to configure service duration and status.'
        }
        emptyActionLabel={businesses.length > 0 ? 'Create Queue' : undefined}
        onEmptyAction={businesses.length > 0 ? openCreateModal : undefined}
      />

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingQueue ? `Edit ${editingQueue.name}` : 'Create Queue'}
        footer={
          <>
            <Button variant="outline" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" form="queue-form" variant="primary" loading={saving}>
              {editingQueue ? 'Save Queue' : 'Create Queue'}
            </Button>
          </>
        }
      >
        <form id="queue-form" onSubmit={handleSaveQueue} className="space-y-4">
          {formError && <p className="text-xs font-medium text-rose-600">{formError}</p>}
          <FormField label="Queue Name" htmlFor="q-name" required>
            <TextInput
              id="q-name"
              value={queueName}
              onChange={(e) => setQueueName(e.target.value)}
              placeholder="e.g. General Triage"
            />
          </FormField>
          <FormField label="Description" htmlFor="q-desc">
            <TextArea
              id="q-desc"
              value={queueDescription}
              onChange={(e) => setQueueDescription(e.target.value)}
              placeholder="What visitors use this queue for..."
            />
          </FormField>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField
              label="Default Service Duration (sec)"
              htmlFor="q-dur"
              hint="10 to 14400 seconds (e.g. 300 = 5 min)"
              required
            >
              <TextInput
                id="q-dur"
                type="number"
                min={10}
                max={14400}
                value={avgServiceSec}
                onChange={(e) => setAvgServiceSec(e.target.value)}
              />
            </FormField>
            {!editingQueue && (
              <FormField label="Initial Status" htmlFor="q-status">
                <SelectInput
                  id="q-status"
                  value={initialStatus}
                  onChange={(e) => setInitialStatus(e.target.value as QueueStatus)}
                >
                  <option value="OPEN">OPEN</option>
                  <option value="PAUSED">PAUSED</option>
                  <option value="CLOSED">CLOSED</option>
                </SelectInput>
              </FormField>
            )}
          </div>
        </form>
      </Modal>

      {/* Scannable QR Code Modal */}
      <Modal
        open={Boolean(qrModalQueueId)}
        onClose={() => setQrModalQueueId(null)}
        title={qrData ? `Queue QR — ${qrData.queueName}` : 'Loading QR Code...'}
        subtitle={qrData ? qrData.businessName : undefined}
        size="md"
        footer={
          qrData ? (
            <>
              <Button
                variant="outline"
                size="sm"
                loading={qrRotating}
                onClick={() => void handleRotateQr()}
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Rotate Code
              </Button>
              <Button variant="outline" size="sm" onClick={handleDownloadSvg}>
                <Download className="h-3.5 w-3.5" />
                SVG
              </Button>
              <Button variant="outline" size="sm" onClick={handleDownloadPng}>
                <Download className="h-3.5 w-3.5" />
                PNG
              </Button>
              {qrModalQueueId && (
                <Link to={`/admin/queues/${qrModalQueueId}/qr/print`}>
                  <Button variant="navy" size="sm">
                    <Printer className="h-3.5 w-3.5" />
                    Print Poster
                  </Button>
                </Link>
              )}
            </>
          ) : (
            <Button variant="outline" onClick={() => setQrModalQueueId(null)}>
              Close
            </Button>
          )
        }
      >
        {qrLoading ? (
          <div className="flex items-center justify-center py-12">
            <Spinner />
          </div>
        ) : qrData ? (
          <div className="flex flex-col items-center text-center">
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <img
                src={qrData.qrPngDataUrl}
                alt={`QR code for ${qrData.queueName}`}
                className="h-52 w-52"
              />
            </div>
            <p className="mt-3 font-mono text-xs font-semibold text-[#0B162C]">
              Public Code: {qrData.publicCode}
            </p>
            <div className="mt-3 flex w-full items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-left">
              <span className="min-w-0 flex-1 truncate font-mono text-xs text-slate-600">
                {qrData.joinUrl}
              </span>
              <Button variant="ghost" size="sm" onClick={() => void handleCopyJoinUrl()}>
                <Copy className="h-3.5 w-3.5" />
                Copy
              </Button>
            </div>
          </div>
        ) : null}
      </Modal>
    </div>
  );
}
