import { useCallback, useEffect, useMemo, useState } from 'react';
import { AxiosError } from 'axios';
import { Building2, Clock, Plus, Search } from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { DataTable, type DataTableColumn } from '../../components/ui/DataTable';
import {
  FormField,
  TextArea,
  TextInput,
  ToggleSwitch,
} from '../../components/ui/FormFields';
import { Modal } from '../../components/ui/Modal';
import { useToast } from '../../components/ui/ToastProvider';
import { businessApi } from '../../services/businessApi';
import type { ApiBusiness, OperatingHour } from '../../types/api';

const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

const buildDefaultOperatingHours = (existing: OperatingHour[] = []): OperatingHour[] => {
  const byDay = new Map(existing.map((item) => [item.dayOfWeek, item]));
  return DAY_NAMES.map((_, dayOfWeek) => {
    const found = byDay.get(dayOfWeek);
    if (found) return { ...found };
    return {
      dayOfWeek,
      openTime: '09:00',
      closeTime: '17:00',
      isClosed: dayOfWeek === 0 || dayOfWeek === 6,
    };
  });
};

export function BusinessManagementPage() {
  const { showToast } = useToast();
  const [businesses, setBusinesses] = useState<ApiBusiness[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingBiz, setEditingBiz] = useState<ApiBusiness | null>(null);
  const [name, setName] = useState('');
  const [address, setAddress] = useState('');
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [hoursModalBiz, setHoursModalBiz] = useState<ApiBusiness | null>(null);
  const [hoursDraft, setHoursDraft] = useState<OperatingHour[]>([]);
  const [savingHours, setSavingHours] = useState(false);
  const [hoursError, setHoursError] = useState<string | null>(null);

  const fetchBusinesses = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await businessApi.listMine();
      setBusinesses(data);
    } catch (err) {
      const axiosErr = err as AxiosError<{ error?: { message?: string } }>;
      setError(axiosErr.response?.data?.error?.message || 'Failed to load your businesses.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchBusinesses();
  }, [fetchBusinesses]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return businesses;
    return businesses.filter(
      (b) => b.name.toLowerCase().includes(q) || b.address.toLowerCase().includes(q)
    );
  }, [businesses, search]);

  const openCreateModal = () => {
    setEditingBiz(null);
    setName('');
    setAddress('');
    setDescription('');
    setFormError(null);
    setModalOpen(true);
  };

  const openEditModal = (biz: ApiBusiness) => {
    setEditingBiz(biz);
    setName(biz.name);
    setAddress(biz.address);
    setDescription(biz.description);
    setFormError(null);
    setModalOpen(true);
  };

  const openHoursModal = (biz: ApiBusiness) => {
    setHoursModalBiz(biz);
    setHoursDraft(buildDefaultOperatingHours(biz.operatingHours));
    setHoursError(null);
  };

  const handleSaveBusiness = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (name.trim().length < 2 || address.trim().length < 4) {
      setFormError('Business name (min 2 chars) and address (min 4 chars) are required.');
      return;
    }

    setSubmitting(true);
    try {
      if (editingBiz) {
        await businessApi.update(editingBiz.id, {
          name: name.trim(),
          address: address.trim(),
          description: description.trim(),
        });
        showToast({
          title: 'Business updated',
          message: `${name.trim()} details saved.`,
          tone: 'success',
        });
      } else {
        await businessApi.create({
          name: name.trim(),
          address: address.trim(),
          description: description.trim(),
          operatingHours: buildDefaultOperatingHours(),
        });
        showToast({
          title: 'Business created',
          message: `${name.trim()} is now active.`,
          tone: 'success',
        });
      }
      setModalOpen(false);
      await fetchBusinesses();
    } catch (err) {
      const axiosErr = err as AxiosError<{ error?: { message?: string } }>;
      setFormError(axiosErr.response?.data?.error?.message || 'Unable to save business.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveOperatingHours = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!hoursModalBiz) return;
    setHoursError(null);

    for (const entry of hoursDraft) {
      if (!entry.isClosed && entry.openTime >= entry.closeTime) {
        setHoursError(`${DAY_NAMES[entry.dayOfWeek]}: close time must be after open time.`);
        return;
      }
    }

    setSavingHours(true);
    try {
      await businessApi.updateOperatingHours(hoursModalBiz.id, hoursDraft);
      showToast({
        title: 'Operating hours updated',
        message: `Saved weekly schedule for ${hoursModalBiz.name}.`,
        tone: 'success',
      });
      setHoursModalBiz(null);
      await fetchBusinesses();
    } catch (err) {
      const axiosErr = err as AxiosError<{ error?: { message?: string } }>;
      setHoursError(
        axiosErr.response?.data?.error?.message || 'Unable to update operating hours.'
      );
    } finally {
      setSavingHours(false);
    }
  };

  const columns: DataTableColumn<ApiBusiness>[] = [
    {
      key: 'name',
      header: 'Business',
      render: (row) => (
        <div className="flex items-center gap-3">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#EEF4FC] text-[#2558B8]">
            <Building2 className="h-4 w-4" />
          </span>
          <div>
            <p className="font-semibold text-slate-900">{row.name}</p>
            <p className="text-xs text-slate-500">{row.address}</p>
          </div>
        </div>
      ),
    },
    {
      key: 'queues',
      header: 'Queues',
      render: (row) => (
        <div className="flex items-center gap-2">
          <Badge tone="info">{row.activeQueueCount} open</Badge>
          <span className="tabular-nums text-xs text-slate-500">{row.queueCount} total</span>
        </div>
      ),
    },
    {
      key: 'hours',
      header: 'Schedule',
      render: (row) => {
        const openDays = row.operatingHours.filter((h) => !h.isClosed).length;
        return (
          <span className="text-xs text-slate-600">
            {row.operatingHours.length === 0
              ? 'Not configured'
              : `${openDays} open days / week`}
          </span>
        );
      },
    },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      render: (row) => (
        <div className="flex justify-end gap-1.5">
          <Button variant="outline" size="sm" onClick={() => openHoursModal(row)}>
            <Clock className="h-3.5 w-3.5" />
            Hours
          </Button>
          <Button variant="ghost" size="sm" onClick={() => openEditModal(row)}>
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
            Business Management
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Create and manage your organization locations and weekly operating hours.
          </p>
        </div>
        <Button variant="primary" onClick={openCreateModal}>
          <Plus className="h-4 w-4" />
          Add Business
        </Button>
      </div>

      <Card>
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <TextInput
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search your businesses by name or address..."
            className="pl-9"
          />
        </div>
      </Card>

      <DataTable
        columns={columns}
        data={filtered}
        keyExtractor={(row) => row.id}
        isLoading={loading}
        error={error}
        onRetry={() => void fetchBusinesses()}
        emptyTitle={businesses.length === 0 ? 'No businesses yet' : 'No matching businesses'}
        emptyDescription={
          businesses.length === 0
            ? 'Create your first business location to start setting up queues and staff.'
            : 'Try clearing your search filter.'
        }
        emptyActionLabel={businesses.length === 0 ? 'Create Business' : 'Reset Search'}
        onEmptyAction={businesses.length === 0 ? openCreateModal : () => setSearch('')}
      />

      {/* Create / Edit Business Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingBiz ? `Edit ${editingBiz.name}` : 'Create Business'}
        subtitle="Saved directly to MongoDB under your Admin ownership"
        footer={
          <>
            <Button variant="outline" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" form="business-form" variant="primary" loading={submitting}>
              {editingBiz ? 'Save Changes' : 'Create Business'}
            </Button>
          </>
        }
      >
        <form id="business-form" onSubmit={handleSaveBusiness} className="space-y-4">
          {formError && <p className="text-xs font-medium text-rose-600">{formError}</p>}
          <FormField label="Business Name" htmlFor="biz-name" required>
            <TextInput
              id="biz-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Northbridge Medical Clinic"
            />
          </FormField>
          <FormField label="Address" htmlFor="biz-addr" required>
            <TextInput
              id="biz-addr"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="420 Meridian Ave, Seattle, WA"
            />
          </FormField>
          <FormField label="Description" htmlFor="biz-desc">
            <TextArea
              id="biz-desc"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Services offered at this location..."
            />
          </FormField>
        </form>
      </Modal>

      {/* Operating Hours Modal */}
      <Modal
        open={Boolean(hoursModalBiz)}
        onClose={() => setHoursModalBiz(null)}
        title={hoursModalBiz ? `Operating Hours — ${hoursModalBiz.name}` : ''}
        subtitle="Configure 24-hour open/close schedule for each weekday"
        size="lg"
        footer={
          <>
            <Button variant="outline" onClick={() => setHoursModalBiz(null)}>
              Cancel
            </Button>
            <Button type="submit" form="hours-form" variant="primary" loading={savingHours}>
              Save Schedule
            </Button>
          </>
        }
      >
        <form id="hours-form" onSubmit={handleSaveOperatingHours} className="space-y-3">
          {hoursError && <p className="text-xs font-medium text-rose-600">{hoursError}</p>}
          {hoursDraft.map((entry, idx) => (
            <div
              key={entry.dayOfWeek}
              className="grid items-center gap-3 rounded-lg border border-slate-200 p-3 sm:grid-cols-12"
            >
              <span className="text-sm font-medium text-slate-900 sm:col-span-3">
                {DAY_NAMES[entry.dayOfWeek]}
              </span>
              <div className="sm:col-span-3">
                <ToggleSwitch
                  checked={!entry.isClosed}
                  onChange={(open) => {
                    const next = [...hoursDraft];
                    next[idx] = { ...entry, isClosed: !open };
                    setHoursDraft(next);
                  }}
                  label={entry.isClosed ? 'Closed' : 'Open'}
                />
              </div>
              <div className="flex items-center gap-2 sm:col-span-6">
                <TextInput
                  type="time"
                  value={entry.openTime}
                  disabled={entry.isClosed}
                  onChange={(e) => {
                    const next = [...hoursDraft];
                    next[idx] = { ...entry, openTime: e.target.value };
                    setHoursDraft(next);
                  }}
                />
                <span className="text-xs text-slate-400">to</span>
                <TextInput
                  type="time"
                  value={entry.closeTime}
                  disabled={entry.isClosed}
                  onChange={(e) => {
                    const next = [...hoursDraft];
                    next[idx] = { ...entry, closeTime: e.target.value };
                    setHoursDraft(next);
                  }}
                />
              </div>
            </div>
          ))}
        </form>
      </Modal>
    </div>
  );
}
