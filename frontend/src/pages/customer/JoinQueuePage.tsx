import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowRight, CheckCircle2, Clock, QrCode, ShieldCheck, Users } from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import {
  FormField,
  SelectInput,
  TextArea,
  TextInput,
  ToggleSwitch,
} from '../../components/ui/FormFields';
import { Modal } from '../../components/ui/Modal';
import { QrCodePreview } from '../../components/ui/QrCodePreview';
import { PredictionSourceBadge, QueueStatusBadge } from '../../components/ui/StatusBadge';
import { useToast } from '../../components/ui/ToastProvider';
import { PLACEHOLDER_QUEUES } from '../../data/placeholderData';
import { formatDurationSec } from '../../utils/formatters';

export function JoinQueuePage() {
  const { queueId } = useParams<{ queueId?: string }>();
  const navigate = useNavigate();
  const { showToast } = useToast();

  const openQueues = useMemo(() => PLACEHOLDER_QUEUES.filter((q) => q.status !== 'CLOSED'), []);
  const [selectedQueueId, setSelectedQueueId] = useState(
    queueId && PLACEHOLDER_QUEUES.some((q) => q.id === queueId)
      ? queueId
      : openQueues[0]?.id || 'q-101'
  );
  const [customerName, setCustomerName] = useState('Jordan Patel');
  const [phone, setPhone] = useState('+1 (555) 234-8910');
  const [note, setNote] = useState('');
  const [priorityRequest, setPriorityRequest] = useState(false);
  const [nameError, setNameError] = useState('');
  const [qrModalOpen, setQrModalOpen] = useState(false);
  const [confirmModalOpen, setConfirmModalOpen] = useState(false);

  const selectedQueue =
    PLACEHOLDER_QUEUES.find((q) => q.id === selectedQueueId) ?? PLACEHOLDER_QUEUES[0];

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customerName.trim()) {
      setNameError('Display name is required so staff can verify your ticket at the counter.');
      return;
    }
    setNameError('');
    setConfirmModalOpen(true);
    showToast({
      title: 'Join request validated (UI Preview)',
      message: `Prepared ticket preview for ${selectedQueue.name}.`,
      tone: 'success',
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#0B162C]">Join a Queue</h1>
          <p className="mt-1 text-sm text-slate-500">
            Select a queue or scan a lobby QR code to preview your digital ticket allocation.
          </p>
        </div>
        <Button variant="outline" onClick={() => setQrModalOpen(true)}>
          <QrCode className="h-4 w-4" />
          Scan QR Preview
        </Button>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Form Card */}
        <Card
          title="Visitor Check-In Details"
          subtitle="Form fields validate locally for Stage 2 UI development"
          className="lg:col-span-7"
        >
          <form onSubmit={handleSubmit} className="space-y-4">
            <FormField label="Service Queue" htmlFor="queue-select" required>
              <SelectInput
                id="queue-select"
                value={selectedQueueId}
                onChange={(e) => setSelectedQueueId(e.target.value)}
              >
                {PLACEHOLDER_QUEUES.map((q) => (
                  <option key={q.id} value={q.id} disabled={q.status === 'CLOSED'}>
                    {q.businessName} — {q.name} ({q.status})
                  </option>
                ))}
              </SelectInput>
            </FormField>

            <div className="grid gap-4 sm:grid-cols-2">
              <FormField label="Visitor Name" htmlFor="visitor-name" error={nameError} required>
                <TextInput
                  id="visitor-name"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="Your full name"
                />
              </FormField>
              <FormField
                label="Mobile Number (Optional)"
                htmlFor="visitor-phone"
                hint="Used for counter-call notifications"
              >
                <TextInput
                  id="visitor-phone"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+1 (555) 000-0000"
                />
              </FormField>
            </div>

            <FormField label="Visit Note (Optional)" htmlFor="visit-note">
              <TextArea
                id="visit-note"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Reason for visit or accessibility request..."
              />
            </FormField>

            <ToggleSwitch
              checked={priorityRequest}
              onChange={setPriorityRequest}
              label="Request Priority Assistance"
              description="Flags ticket for accessibility or urgent triage counter routing"
            />

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
              <span className="flex items-center gap-1.5 text-xs text-slate-500">
                <ShieldCheck className="h-4 w-4 text-[#2558B8]" />
                Idempotent submission prevents duplicate tickets
              </span>
              <Button type="submit" variant="primary" disabled={selectedQueue.status === 'CLOSED'}>
                Confirm &amp; Preview Ticket
                <ArrowRight className="h-4 w-4" />
              </Button>
            </div>
          </form>
        </Card>

        {/* Live Queue Summary Column */}
        <div className="space-y-4 lg:col-span-5">
          <Card
            title={selectedQueue.name}
            subtitle={selectedQueue.businessName}
            action={<QueueStatusBadge status={selectedQueue.status} />}
          >
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
                <div>
                  <p className="text-[11px] font-medium uppercase text-slate-500">People Ahead</p>
                  <p className="tabular-nums mt-1 flex items-center gap-1.5 text-xl font-semibold text-[#0B162C]">
                    <Users className="h-4 w-4 text-[#2558B8]" />
                    {selectedQueue.waitingCount}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] font-medium uppercase text-slate-500">Est. Wait</p>
                  <p className="tabular-nums mt-1 flex items-center gap-1.5 text-xl font-semibold text-[#0B162C]">
                    <Clock className="h-4 w-4 text-[#2558B8]" />
                    {formatDurationSec(selectedQueue.estimatedWaitSec)}
                  </p>
                </div>
              </div>

              <div className="flex items-center justify-between text-xs text-slate-600">
                <span>Confidence Range</span>
                <span className="tabular-nums font-medium text-slate-900">
                  {formatDurationSec(selectedQueue.confidenceLowSec)} –{' '}
                  {formatDurationSec(selectedQueue.confidenceHighSec)}
                </span>
              </div>
              <div className="flex items-center justify-between text-xs text-slate-600">
                <span>Active Counters</span>
                <span className="tabular-nums font-medium text-slate-900">
                  {selectedQueue.activeStaffCount} staff online
                </span>
              </div>
              <div className="flex items-center justify-between text-xs text-slate-600">
                <span>Forecast Engine</span>
                <PredictionSourceBadge source={selectedQueue.predictionSource} />
              </div>

              <div className="border-t border-slate-100 pt-3">
                <Link
                  to={`/queues/${selectedQueue.id}`}
                  className="text-xs font-medium text-[#2558B8] hover:underline"
                >
                  View public wallboard for this queue →
                </Link>
              </div>
            </div>
          </Card>
        </div>
      </div>

      {/* QR Scanner Preview Modal */}
      <Modal
        open={qrModalOpen}
        onClose={() => setQrModalOpen(false)}
        title="QR Code Check-In"
        subtitle="Sample lobby QR token mapped to General Outpatient Triage"
        footer={
          <>
            <Button variant="outline" onClick={() => setQrModalOpen(false)}>
              Close
            </Button>
            <Button
              variant="primary"
              onClick={() => {
                setSelectedQueueId('q-101');
                setQrModalOpen(false);
                showToast({
                  title: 'QR Token Resolved',
                  message: 'Loaded General Outpatient Triage (QL-NB-A101).',
                  tone: 'info',
                });
              }}
            >
              Use Sample QR Token
            </Button>
          </>
        }
      >
        <div className="flex flex-col items-center py-2 text-center">
          <QrCodePreview value={selectedQueue.qrToken} size={180} label={selectedQueue.qrToken} />
          <p className="mt-4 text-xs text-slate-500">
            In production, camera scanning resolves the opaque QR token directly via{' '}
            <code className="rounded bg-slate-100 px-1 py-0.5 text-slate-700">GET /api/v1/qr/:token</code>.
          </p>
        </div>
      </Modal>

      {/* Ticket Preview Modal */}
      <Modal
        open={confirmModalOpen}
        onClose={() => setConfirmModalOpen(false)}
        title="Queue Entry Preview"
        subtitle="Stage 2 UI confirmation (backend ticket allocation connects in Stage 4)"
        footer={
          <>
            <Button variant="outline" onClick={() => setConfirmModalOpen(false)}>
              Stay Here
            </Button>
            <Button
              variant="primary"
              onClick={() => {
                setConfirmModalOpen(false);
                navigate('/customer/tickets/tkt-101');
              }}
            >
              View Digital Ticket UI
            </Button>
          </>
        }
      >
        <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm">
          <div className="flex items-center gap-2 text-emerald-700">
            <CheckCircle2 className="h-4 w-4" />
            <span className="font-semibold">Ready for atomic ticket allocation</span>
          </div>
          <div className="grid grid-cols-2 gap-2 text-xs">
            <span className="text-slate-500">Queue</span>
            <span className="font-medium text-slate-900">{selectedQueue.name}</span>
            <span className="text-slate-500">Visitor</span>
            <span className="font-medium text-slate-900">{customerName}</span>
            <span className="text-slate-500">Priority</span>
            <span className="font-medium text-slate-900">
              {priorityRequest ? 'Priority Requested' : 'Standard'}
            </span>
            <span className="text-slate-500">Estimated Wait</span>
            <span className="tabular-nums font-medium text-slate-900">
              ~{formatDurationSec(selectedQueue.estimatedWaitSec)}
            </span>
          </div>
        </div>
      </Modal>
    </div>
  );
}
