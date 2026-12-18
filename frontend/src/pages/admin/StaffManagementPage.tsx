import { useMemo, useState } from 'react';
import { Plus, Search } from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { DataTable, type DataTableColumn } from '../../components/ui/DataTable';
import { FormField, SelectInput, TextInput } from '../../components/ui/FormFields';
import { Modal } from '../../components/ui/Modal';
import { useToast } from '../../components/ui/ToastProvider';
import { PLACEHOLDER_BUSINESSES, PLACEHOLDER_STAFF } from '../../data/placeholderData';
import type { StaffMember } from '../../types/domain';
import { formatDurationSec } from '../../utils/formatters';

export function StaffManagementPage() {
  const { showToast } = useToast();
  const [search, setSearch] = useState('');
  const [businessFilter, setBusinessFilter] = useState('ALL');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingStaff, setEditingStaff] = useState<StaffMember | null>(null);

  const [staffName, setStaffName] = useState('');
  const [staffEmail, setStaffEmail] = useState('');
  const [counterLabel, setCounterLabel] = useState('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return PLACEHOLDER_STAFF.filter((s) => {
      if (businessFilter !== 'ALL' && s.businessId !== businessFilter) return false;
      if (!q) return true;
      return (
        s.name.toLowerCase().includes(q) ||
        s.email.toLowerCase().includes(q) ||
        s.counterLabel.toLowerCase().includes(q)
      );
    });
  }, [search, businessFilter]);

  const openCreate = () => {
    setEditingStaff(null);
    setStaffName('');
    setStaffEmail('');
    setCounterLabel('Counter 1');
    setModalOpen(true);
  };

  const openEdit = (member: StaffMember) => {
    setEditingStaff(member);
    setStaffName(member.name);
    setStaffEmail(member.email);
    setCounterLabel(member.counterLabel);
    setModalOpen(true);
  };

  const columns: DataTableColumn<StaffMember>[] = [
    {
      key: 'name',
      header: 'Staff Member',
      render: (row) => (
        <div>
          <p className="font-semibold text-slate-900">{row.name}</p>
          <p className="text-xs text-slate-500">{row.email}</p>
        </div>
      ),
    },
    {
      key: 'business',
      header: 'Location & Counter',
      render: (row) => (
        <div>
          <p className="text-xs font-medium text-slate-800">{row.businessName}</p>
          <p className="text-xs text-slate-500">{row.counterLabel}</p>
        </div>
      ),
    },
    {
      key: 'queues',
      header: 'Assigned Queues',
      render: (row) => (
        <div className="flex flex-wrap gap-1">
          {row.assignedQueueNames.map((qName) => (
            <Badge key={qName} tone="neutral">
              {qName}
            </Badge>
          ))}
        </div>
      ),
    },
    {
      key: 'served',
      header: 'Served Today',
      render: (row) => (
        <span className="tabular-nums text-xs font-semibold text-slate-800">
          {row.servedToday} ({formatDurationSec(row.avgServiceSec)} avg)
        </span>
      ),
    },
    {
      key: 'presence',
      header: 'Presence',
      render: (row) => (
        <Badge
          tone={
            row.presence === 'ACTIVE'
              ? 'success'
              : row.presence === 'BREAK'
                ? 'warning'
                : 'neutral'
          }
          dot
        >
          {row.presence}
        </Badge>
      ),
    },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      render: (row) => (
        <Button variant="outline" size="sm" onClick={() => openEdit(row)}>
          Manage
        </Button>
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
            Assign counter operators to service queues and monitor daily throughput.
          </p>
        </div>
        <Button variant="primary" onClick={openCreate}>
          <Plus className="h-4 w-4" />
          Add Staff Member
        </Button>
      </div>

      <Card>
        <div className="grid gap-4 sm:grid-cols-12">
          <div className="relative sm:col-span-8">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <TextInput
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search staff name, email, or counter..."
              className="pl-9"
            />
          </div>
          <div className="sm:col-span-4">
            <SelectInput value={businessFilter} onChange={(e) => setBusinessFilter(e.target.value)}>
              <option value="ALL">All Locations</option>
              {PLACEHOLDER_BUSINESSES.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </SelectInput>
          </div>
        </div>
      </Card>

      <DataTable columns={columns} data={filtered} keyExtractor={(row) => row.id} />

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingStaff ? `Manage ${editingStaff.name}` : 'Add Staff Member'}
        footer={
          <>
            <Button variant="outline" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              onClick={() => {
                setModalOpen(false);
                showToast({
                  title: editingStaff ? 'Staff Updated (Preview)' : 'Staff Added (Preview)',
                  message: `${staffName || 'Operator'} assignment validated.`,
                  tone: 'success',
                });
              }}
            >
              Save Assignment
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <FormField label="Full Name" htmlFor="stf-name" required>
            <TextInput
              id="stf-name"
              value={staffName}
              onChange={(e) => setStaffName(e.target.value)}
              placeholder="e.g. Maya Lin"
            />
          </FormField>
          <FormField label="Work Email" htmlFor="stf-email" required>
            <TextInput
              id="stf-email"
              type="email"
              value={staffEmail}
              onChange={(e) => setStaffEmail(e.target.value)}
              placeholder="operator@organization.com"
            />
          </FormField>
          <FormField label="Default Counter Label" htmlFor="stf-counter">
            <TextInput
              id="stf-counter"
              value={counterLabel}
              onChange={(e) => setCounterLabel(e.target.value)}
            />
          </FormField>
        </div>
      </Modal>
    </div>
  );
}
