import { useCallback, useEffect, useState } from 'react';
import { AxiosError } from 'axios';
import { Plus, Trash2, UserCheck } from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { DataTable, type DataTableColumn } from '../../components/ui/DataTable';
import { FormField, SelectInput, TextInput } from '../../components/ui/FormFields';
import { Modal } from '../../components/ui/Modal';
import { useToast } from '../../components/ui/ToastProvider';
import { businessApi } from '../../services/businessApi';
import { queueApi } from '../../services/queueApi';
import type { ApiBusiness, ApiBusinessStaff, ApiQueue } from '../../types/api';

export function StaffManagementPage() {
  const { showToast } = useToast();
  const [businesses, setBusinesses] = useState<ApiBusiness[]>([]);
  const [selectedBusinessId, setSelectedBusinessId] = useState<string>('');
  const [queues, setQueues] = useState<ApiQueue[]>([]);
  const [staffList, setStaffList] = useState<ApiBusinessStaff[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [addModalOpen, setAddModalOpen] = useState(false);
  const [staffEmail, setStaffEmail] = useState('');
  const [selectedQueueIds, setSelectedQueueIds] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [assignModalStaff, setAssignModalStaff] = useState<ApiBusinessStaff | null>(null);
  const [removeTarget, setRemoveTarget] = useState<ApiBusinessStaff | null>(null);

  const loadBusinessContext = useCallback(async (businessId: string) => {
    const [queueItems, staffItems] = await Promise.all([
      queueApi.listByBusiness(businessId),
      businessApi.listStaff(businessId),
    ]);
    setQueues(queueItems);
    setStaffList(staffItems);
  }, []);

  const loadInitial = useCallback(
    async (preferredBizId?: string) => {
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
          await loadBusinessContext(targetBizId);
        } else {
          setQueues([]);
          setStaffList([]);
        }
      } catch (err) {
        const axiosErr = err as AxiosError<{ error?: { message?: string } }>;
        setError(axiosErr.response?.data?.error?.message || 'Failed to load staff assignments.');
      } finally {
        setLoading(false);
      }
    },
    [loadBusinessContext]
  );

  useEffect(() => {
    void loadInitial();
  }, [loadInitial]);

  const handleSelectBusiness = async (businessId: string) => {
    setSelectedBusinessId(businessId);
    setLoading(true);
    setError(null);
    try {
      await loadBusinessContext(businessId);
    } catch (err) {
      const axiosErr = err as AxiosError<{ error?: { message?: string } }>;
      setError(axiosErr.response?.data?.error?.message || 'Failed to load staff.');
    } finally {
      setLoading(false);
    }
  };

  const toggleQueueSelection = (queueId: string) => {
    setSelectedQueueIds((prev) =>
      prev.includes(queueId) ? prev.filter((id) => id !== queueId) : [...prev, queueId]
    );
  };

  const openAddModal = () => {
    setStaffEmail('');
    setSelectedQueueIds([]);
    setFormError(null);
    setAddModalOpen(true);
  };

  const openAssignModal = (member: ApiBusinessStaff) => {
    setAssignModalStaff(member);
    setSelectedQueueIds(member.assignedQueues.map((q) => q._id));
    setFormError(null);
  };

  const handleAddStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!staffEmail.trim()) {
      setFormError('Staff user email is required.');
      return;
    }

    setSubmitting(true);
    try {
      await businessApi.addStaff(selectedBusinessId, {
        email: staffEmail.trim(),
        assignedQueues: selectedQueueIds,
      });
      showToast({
        title: 'Staff member added',
        message: `${staffEmail.trim()} assigned to business.`,
        tone: 'success',
      });
      setAddModalOpen(false);
      await loadBusinessContext(selectedBusinessId);
    } catch (err) {
      const axiosErr = err as AxiosError<{ error?: { message?: string } }>;
      setFormError(axiosErr.response?.data?.error?.message || 'Unable to add staff member.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveQueueAssignments = async () => {
    if (!assignModalStaff) return;
    setFormError(null);
    setSubmitting(true);
    try {
      await businessApi.assignStaffQueues(
        selectedBusinessId,
        assignModalStaff._id,
        selectedQueueIds
      );
      showToast({
        title: 'Queue assignments updated',
        message: `Updated queues for ${assignModalStaff.userId.name}.`,
        tone: 'success',
      });
      setAssignModalStaff(null);
      await loadBusinessContext(selectedBusinessId);
    } catch (err) {
      const axiosErr = err as AxiosError<{ error?: { message?: string } }>;
      setFormError(axiosErr.response?.data?.error?.message || 'Unable to assign queues.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRemoveStaff = async () => {
    if (!removeTarget) return;
    setSubmitting(true);
    try {
      await businessApi.removeStaff(selectedBusinessId, removeTarget._id);
      showToast({
        title: 'Staff removed',
        message: `${removeTarget.userId.name} removed from business.`,
        tone: 'info',
      });
      setRemoveTarget(null);
      await loadBusinessContext(selectedBusinessId);
    } catch (err) {
      const axiosErr = err as AxiosError<{ error?: { message?: string } }>;
      showToast({
        title: 'Removal failed',
        message: axiosErr.response?.data?.error?.message || 'Unable to remove staff member.',
        tone: 'error',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const columns: DataTableColumn<ApiBusinessStaff>[] = [
    {
      key: 'user',
      header: 'Staff Member',
      render: (row) => (
        <div>
          <p className="font-semibold text-slate-900">{row.userId.name}</p>
          <p className="text-xs text-slate-500">{row.userId.email}</p>
        </div>
      ),
    },
    {
      key: 'queues',
      header: 'Assigned Queues',
      render: (row) =>
        row.assignedQueues.length === 0 ? (
          <span className="text-xs text-slate-400">No queues assigned</span>
        ) : (
          <div className="flex flex-wrap gap-1.5">
            {row.assignedQueues.map((q) => (
              <Badge key={q._id} tone="info">
                {q.name}
              </Badge>
            ))}
          </div>
        ),
    },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      render: (row) => (
        <div className="flex justify-end gap-1.5">
          <Button variant="outline" size="sm" onClick={() => openAssignModal(row)}>
            <UserCheck className="h-3.5 w-3.5" />
            Assign Queues
          </Button>
          <Button variant="ghost" size="sm" onClick={() => setRemoveTarget(row)}>
            <Trash2 className="h-3.5 w-3.5 text-rose-600" />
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
            Staff Management
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Add registered STAFF accounts to your business and scope their assigned queues.
          </p>
        </div>
        <Button variant="primary" onClick={openAddModal} disabled={!selectedBusinessId}>
          <Plus className="h-4 w-4" />
          Add Staff Member
        </Button>
      </div>

      <Card>
        <FormField label="Select Business Location" htmlFor="stf-biz-select">
          <SelectInput
            id="stf-biz-select"
            value={selectedBusinessId}
            disabled={businesses.length === 0}
            onChange={(e) => void handleSelectBusiness(e.target.value)}
          >
            {businesses.length === 0 ? (
              <option value="">No businesses found</option>
            ) : (
              businesses.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))
            )}
          </SelectInput>
        </FormField>
      </Card>

      <DataTable
        columns={columns}
        data={staffList}
        keyExtractor={(row) => row._id}
        isLoading={loading}
        error={error}
        onRetry={() => void loadInitial(selectedBusinessId)}
        emptyTitle="No staff assigned yet"
        emptyDescription="Add a registered user with the STAFF role to grant queue access."
        emptyActionLabel={selectedBusinessId ? 'Add Staff Member' : undefined}
        onEmptyAction={selectedBusinessId ? openAddModal : undefined}
      />

      {/* Add Staff Modal */}
      <Modal
        open={addModalOpen}
        onClose={() => setAddModalOpen(false)}
        title="Add Staff Member"
        subtitle="The user must already have an account with role STAFF"
        footer={
          <>
            <Button variant="outline" onClick={() => setAddModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" form="add-staff-form" variant="primary" loading={submitting}>
              Add Staff
            </Button>
          </>
        }
      >
        <form id="add-staff-form" onSubmit={handleAddStaff} className="space-y-4">
          {formError && <p className="text-xs font-medium text-rose-600">{formError}</p>}
          <FormField label="Staff User Email" htmlFor="add-stf-email" required>
            <TextInput
              id="add-stf-email"
              type="email"
              value={staffEmail}
              onChange={(e) => setStaffEmail(e.target.value)}
              placeholder="staff@organization.com"
            />
          </FormField>
          <div>
            <p className="mb-2 text-sm font-medium text-slate-700">Assigned Queues</p>
            {queues.length === 0 ? (
              <p className="text-xs text-slate-500">
                No queues exist for this business yet. You can assign queues later.
              </p>
            ) : (
              <div className="space-y-2">
                {queues.map((q) => (
                  <label
                    key={q._id}
                    className="flex cursor-pointer items-center justify-between rounded-lg border border-slate-200 px-3 py-2 text-sm hover:bg-slate-50"
                  >
                    <span className="flex items-center gap-2.5">
                      <input
                        type="checkbox"
                        checked={selectedQueueIds.includes(q._id)}
                        onChange={() => toggleQueueSelection(q._id)}
                        className="h-4 w-4 rounded border-slate-300 text-[#2558B8]"
                      />
                      <span className="font-medium text-slate-900">{q.name}</span>
                    </span>
                    <Badge tone="neutral">{q.status}</Badge>
                  </label>
                ))}
              </div>
            )}
          </div>
        </form>
      </Modal>

      {/* Assign Queues Modal */}
      <Modal
        open={Boolean(assignModalStaff)}
        onClose={() => setAssignModalStaff(null)}
        title={assignModalStaff ? `Assign Queues — ${assignModalStaff.userId.name}` : ''}
        subtitle="Staff operators can only view and manage their assigned queues"
        footer={
          <>
            <Button variant="outline" onClick={() => setAssignModalStaff(null)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              loading={submitting}
              onClick={() => void handleSaveQueueAssignments()}
            >
              Save Assignments
            </Button>
          </>
        }
      >
        <div className="space-y-2">
          {formError && <p className="text-xs font-medium text-rose-600">{formError}</p>}
          {queues.length === 0 ? (
            <p className="text-sm text-slate-500">No queues available in this business.</p>
          ) : (
            queues.map((q) => (
              <label
                key={q._id}
                className="flex cursor-pointer items-center justify-between rounded-lg border border-slate-200 px-3 py-2 text-sm hover:bg-slate-50"
              >
                <span className="flex items-center gap-2.5">
                  <input
                    type="checkbox"
                    checked={selectedQueueIds.includes(q._id)}
                    onChange={() => toggleQueueSelection(q._id)}
                    className="h-4 w-4 rounded border-slate-300 text-[#2558B8]"
                  />
                  <span className="font-medium text-slate-900">{q.name}</span>
                </span>
                <Badge tone="neutral">{q.status}</Badge>
              </label>
            ))
          )}
        </div>
      </Modal>

      {/* Remove Confirmation Modal */}
      <Modal
        open={Boolean(removeTarget)}
        onClose={() => setRemoveTarget(null)}
        title="Remove Staff Member?"
        subtitle={
          removeTarget ? `${removeTarget.userId.name} (${removeTarget.userId.email})` : undefined
        }
        size="sm"
        footer={
          <>
            <Button variant="outline" onClick={() => setRemoveTarget(null)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              loading={submitting}
              onClick={() => void handleRemoveStaff()}
            >
              Remove Staff
            </Button>
          </>
        }
      >
        <p className="text-sm text-slate-600">
          They will immediately lose access to all queues belonging to this business.
        </p>
      </Modal>
    </div>
  );
}
