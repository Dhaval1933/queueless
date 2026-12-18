import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, CheckCircle2, Clock, Users } from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { SelectInput } from '../../components/ui/FormFields';
import { StatCard } from '../../components/ui/StatCard';
import { QueueStatusBadge } from '../../components/ui/StatusBadge';
import { useToast } from '../../components/ui/ToastProvider';
import { PLACEHOLDER_QUEUES } from '../../data/placeholderData';
import { formatDurationSec } from '../../utils/formatters';

export function StaffDashboardPage() {
  const { showToast } = useToast();
  const [counterLabel, setCounterLabel] = useState('Counter 2');
  const [presence, setPresence] = useState<'ACTIVE' | 'BREAK'>('ACTIVE');

  const assignedQueues = PLACEHOLDER_QUEUES.slice(0, 3);
  const totalWaiting = assignedQueues.reduce((acc, q) => acc + q.waitingCount, 0);

  const togglePresence = () => {
    const next = presence === 'ACTIVE' ? 'BREAK' : 'ACTIVE';
    setPresence(next);
    showToast({
      title: next === 'ACTIVE' ? 'Counter Checked In' : 'Counter On Break',
      message: `${counterLabel} status updated (UI preview).`,
      tone: next === 'ACTIVE' ? 'success' : 'info',
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#0B162C]">
            Staff Operations Dashboard
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Northbridge Medical Clinic · Assigned frontline queues and active desk controls.
          </p>
        </div>
        <Link to="/staff/queues/q-101">
          <Button variant="primary">
            Open Active Console
            <ArrowRight className="h-4 w-4" />
          </Button>
        </Link>
      </div>

      {/* Counter Presence Bar */}
      <Card>
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div className="flex items-center gap-3">
            <Badge tone={presence === 'ACTIVE' ? 'success' : 'warning'} dot>
              {presence === 'ACTIVE' ? 'Active on Desk' : 'On Break'}
            </Badge>
            <div>
              <p className="text-sm font-semibold text-slate-900">Maya Lin · Staff Operator</p>
              <p className="text-xs text-slate-500">
                Desk presence directly updates active staff counts in ML wait predictions.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <SelectInput
              value={counterLabel}
              onChange={(e) => setCounterLabel(e.target.value)}
              className="w-36"
              aria-label="Counter label"
            >
              <option value="Counter 1">Counter 1</option>
              <option value="Counter 2">Counter 2</option>
              <option value="Counter 3">Counter 3</option>
              <option value="Lab Bay 1">Lab Bay 1</option>
            </SelectInput>
            <Button
              variant={presence === 'ACTIVE' ? 'outline' : 'primary'}
              onClick={togglePresence}
            >
              {presence === 'ACTIVE' ? 'Take Break' : 'Resume Desk'}
            </Button>
          </div>
        </div>
      </Card>

      {/* Shift KPIs */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Waiting in Assigned"
          value={totalWaiting}
          icon={<Users className="h-4 w-4" />}
          helper="Across 3 clinic queues"
        />
        <StatCard
          label="Currently Serving"
          value="A-042"
          delta="Counter 2"
          deltaTone="navy"
          helper="Elapsed: 4m 12s"
        />
        <StatCard
          label="Served Today"
          value={28}
          icon={<CheckCircle2 className="h-4 w-4" />}
          delta="+12% pace"
          deltaTone="success"
        />
        <StatCard
          label="Avg Service Time"
          value="3m 30s"
          icon={<Clock className="h-4 w-4" />}
          helper="Target: 4m 00s"
        />
      </div>

      {/* Assigned Queues */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-[#0B162C]">Assigned Queues</h2>
          <Link to="/staff/waiting" className="text-xs font-medium text-[#2558B8] hover:underline">
            View full waiting list →
          </Link>
        </div>

        <div className="grid gap-4 md:grid-cols-3">
          {assignedQueues.map((q) => (
            <Card
              key={q.id}
              title={q.name}
              subtitle={`Prefix ${q.prefix} · ${q.code}`}
              action={<QueueStatusBadge status={q.status} />}
            >
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-3 rounded-lg bg-slate-50 p-3">
                  <div>
                    <p className="text-[11px] font-medium text-slate-500">Waiting</p>
                    <p className="tabular-nums text-lg font-semibold text-[#0B162C]">
                      {q.waitingCount}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] font-medium text-slate-500">ML ETA</p>
                    <p className="tabular-nums text-lg font-semibold text-[#0B162C]">
                      {formatDurationSec(q.estimatedWaitSec)}
                    </p>
                  </div>
                </div>
                <div className="flex items-center justify-between text-xs text-slate-500">
                  <span>Now Serving</span>
                  <span className="tabular-nums font-semibold text-slate-900">
                    {q.nowServingCode ?? 'None'}
                  </span>
                </div>
                <Link to={`/staff/queues/${q.id}`} className="block pt-1">
                  <Button variant="navy" size="sm" className="w-full">
                    Manage Queue
                  </Button>
                </Link>
              </div>
            </Card>
          ))}
        </div>
      </div>
    </div>
  );
}
