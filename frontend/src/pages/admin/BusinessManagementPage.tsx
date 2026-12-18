import { useMemo, useState } from 'react';
import { Building2, Plus, Search } from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { DataTable, type DataTableColumn } from '../../components/ui/DataTable';
import {
  FormField,
  SelectInput,
  TextArea,
  TextInput,
  ToggleSwitch,
} from '../../components/ui/FormFields';
import { Modal } from '../../components/ui/Modal';
import { useToast } from '../../components/ui/ToastProvider';
import { PLACEHOLDER_BUSINESSES } from '../../data/placeholderData';
import type { Business, BusinessCategory } from '../../types/domain';
import { formatDurationSec } from '../../utils/formatters';

export function BusinessManagementPage() {
  const { showToast } = useToast();
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'ALL' | BusinessCategory>('ALL');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingBiz, setEditingBiz] = useState<Business | null>(null);

  const [name, setName] = useState('');
  const [category, setCategory] = useState<BusinessCategory>('Clinic');
  const [city, setCity] = useState('');
  const [address, setAddress] = useState('');
  const [description, setDescription] = useState('');
  const [slaMinutes, setSlaMinutes] = useState('15');
  const [isActive, setIsActive] = useState(true);
  const [formError, setFormError] = useState('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return PLACEHOLDER_BUSINESSES.filter((b) => {
      if (categoryFilter !== 'ALL' && b.category !== categoryFilter) return false;
      if (!q) return true;
      return b.name.toLowerCase().includes(q) || b.city.toLowerCase().includes(q);
    });
  }, [search, categoryFilter]);

  const openCreateModal = () => {
    setEditingBiz(null);
    setName('');
    setCategory('Clinic');
    setCity('');
    setAddress('');
    setDescription('');
    setSlaMinutes('15');
    setIsActive(true);
    setFormError('');
    setModalOpen(true);
  };

  const openEditModal = (biz: Business) => {
    setEditingBiz(biz);
    setName(biz.name);
    setCategory(biz.category);
    setCity(biz.city);
    setAddress(biz.address);
    setDescription(biz.description);
    setSlaMinutes(String(Math.round(biz.slaTargetWaitSec / 60)));
    setIsActive(biz.isActive);
    setFormError('');
    setModalOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !address.trim()) {
      setFormError('Business name and address are required.');
      return;
    }
    setModalOpen(false);
    showToast({
      title: editingBiz ? 'Business Updated (Preview)' : 'Business Created (Preview)',
      message: `${name} settings validated. Backend persistence connects in Stage 3.`,
      tone: 'success',
    });
  };

  const columns: DataTableColumn<Business>[] = [
    {
      key: 'name',
      header: 'Location',
      render: (row) => (
        <div className="flex items-center gap-3">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#EEF4FC] text-[#2558B8]">
            <Building2 className="h-4 w-4" />
          </span>
          <div>
            <p className="font-semibold text-slate-900">{row.name}</p>
            <p className="text-xs text-slate-500">{row.city}</p>
          </div>
        </div>
      ),
    },
    {
      key: 'category',
      header: 'Category',
      render: (row) => <Badge tone="neutral">{row.category}</Badge>,
    },
    {
      key: 'hours',
      header: 'Operating Hours',
      render: (row) => <span className="text-xs text-slate-600">{row.operatingHours}</span>,
    },
    {
      key: 'sla',
      header: 'SLA Target',
      render: (row) => (
        <span className="tabular-nums text-xs font-medium text-slate-800">
          {formatDurationSec(row.slaTargetWaitSec)}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (row) => (
        <Badge tone={row.isActive ? 'success' : 'danger'} dot>
          {row.isActive ? 'Active' : 'Inactive'}
        </Badge>
      ),
    },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      render: (row) => (
        <Button variant="outline" size="sm" onClick={() => openEditModal(row)}>
          Edit
        </Button>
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
            Configure organization locations, operating hours, and SLA wait thresholds.
          </p>
        </div>
        <Button variant="primary" onClick={openCreateModal}>
          <Plus className="h-4 w-4" />
          Add Business
        </Button>
      </div>

      <Card>
        <div className="grid gap-4 sm:grid-cols-12">
          <div className="relative sm:col-span-8">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <TextInput
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search businesses or cities..."
              className="pl-9"
            />
          </div>
          <div className="sm:col-span-4">
            <SelectInput
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value as 'ALL' | BusinessCategory)}
            >
              <option value="ALL">All Categories</option>
              <option value="Clinic">Clinic</option>
              <option value="Banking">Banking</option>
              <option value="Retail">Retail</option>
              <option value="Government">Government</option>
              <option value="Campus">Campus</option>
            </SelectInput>
          </div>
        </div>
      </Card>

      <DataTable
        columns={columns}
        data={filtered}
        keyExtractor={(row) => row.id}
        emptyTitle="No businesses found"
        emptyDescription="Adjust your search filter or create a new business location."
        emptyActionLabel="Reset Filters"
        onEmptyAction={() => {
          setSearch('');
          setCategoryFilter('ALL');
        }}
      />

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingBiz ? `Edit ${editingBiz.name}` : 'Create Business Location'}
        subtitle="Configure core business profile and SLA rules"
        footer={
          <>
            <Button variant="outline" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" form="business-form" variant="primary">
              {editingBiz ? 'Save Changes' : 'Create Business'}
            </Button>
          </>
        }
      >
        <form id="business-form" onSubmit={handleSave} className="space-y-4">
          {formError && <p className="text-xs font-medium text-rose-600">{formError}</p>}
          <FormField label="Business Name" htmlFor="biz-name" required>
            <TextInput
              id="biz-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Northbridge Medical Clinic"
            />
          </FormField>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Category" htmlFor="biz-cat">
              <SelectInput
                id="biz-cat"
                value={category}
                onChange={(e) => setCategory(e.target.value as BusinessCategory)}
              >
                <option value="Clinic">Clinic</option>
                <option value="Banking">Banking</option>
                <option value="Retail">Retail</option>
                <option value="Government">Government</option>
                <option value="Campus">Campus</option>
              </SelectInput>
            </FormField>
            <FormField label="SLA Target Wait (min)" htmlFor="biz-sla">
              <TextInput
                id="biz-sla"
                type="number"
                min={1}
                value={slaMinutes}
                onChange={(e) => setSlaMinutes(e.target.value)}
              />
            </FormField>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Street Address" htmlFor="biz-addr" required>
              <TextInput
                id="biz-addr"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
              />
            </FormField>
            <FormField label="City / Region" htmlFor="biz-city">
              <TextInput id="biz-city" value={city} onChange={(e) => setCity(e.target.value)} />
            </FormField>
          </div>
          <FormField label="Description" htmlFor="biz-desc">
            <TextArea
              id="biz-desc"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </FormField>
          <ToggleSwitch
            checked={isActive}
            onChange={setIsActive}
            label="Location Active"
            description="Controls public visibility in the discovery directory"
          />
        </form>
      </Modal>
    </div>
  );
}
