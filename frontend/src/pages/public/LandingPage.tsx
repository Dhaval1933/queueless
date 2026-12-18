import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  ArrowRight,
  BarChart3,
  CheckCircle2,
  Clock,
  LockKeyhole,
  QrCode,
  Radio,
  ShieldCheck,
  Sparkles,
  Users,
  Wifi,
} from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { Tabs } from '../../components/ui/Tabs';
import { QueueStatusBadge } from '../../components/ui/StatusBadge';
import { PLACEHOLDER_QUEUES } from '../../data/placeholderData';
import { formatDurationSec } from '../../utils/formatters';

const CAPABILITIES = [
  {
    icon: <Radio className="h-5 w-5" />,
    title: 'Real-Time Socket Synchronization',
    description:
      'Every ticket transition, counter call, and position change propagates across customer phones and staff consoles in under 150ms.',
  },
  {
    icon: <Sparkles className="h-5 w-5" />,
    title: 'ML Wait-Time Prediction',
    description:
      'Gradient-boosted models evaluate queue depth, active counters, and rolling service variance with automatic heuristic fallback.',
  },
  {
    icon: <QrCode className="h-5 w-5" />,
    title: 'Frictionless QR Check-In',
    description:
      'Visitors scan a lobby QR code to join a virtual line from any mobile browser—zero app downloads or kiosk bottlenecks.',
  },
  {
    icon: <LockKeyhole className="h-5 w-5" />,
    title: 'Atomic Multi-Counter Allocation',
    description:
      'Database-level atomic claims prevent duplicate ticket numbers and eliminate double-calling across concurrent staff desks.',
  },
  {
    icon: <BarChart3 className="h-5 w-5" />,
    title: 'Peak-Hour & Staffing Analytics',
    description:
      '7×24 congestion heatmaps and staffing gap recommendations help operations managers align counter capacity before surges hit.',
  },
  {
    icon: <Wifi className="h-5 w-5" />,
    title: 'Network Diagnostics & Auto-Resync',
    description:
      'Continuous RTT monitoring, exponential backoff, and sequence-verified snapshots keep mobile tickets accurate on flaky networks.',
  },
];

const ROLE_SHOWCASE = {
  customer: {
    eyebrow: 'For Visitors & Patients',
    headline: 'Wait anywhere with a live digital pass and calibrated ETA.',
    description:
      'Customers see real-time queue depth before joining, scan in via QR, track exact positions ahead, and receive counter-call alerts without hovering in crowded lobbies.',
    bullets: [
      'Instant queue preview with live waiting count and ML confidence band',
      'Digital ticket pass with 5-stage lifecycle progress and QR verification',
      'One-tap self-cancellation and searchable visit history',
    ],
    ctaLabel: 'Open Customer Portal',
    ctaTo: '/customer',
    previewTitle: 'Active Ticket · A-045',
    previewMetrics: [
      { label: 'Ahead in Line', value: '3 people' },
      { label: 'ML Estimated Wait', value: '11 min' },
      { label: 'Confidence Band', value: '9–13 min' },
    ],
  },
  staff: {
    eyebrow: 'For Counter & Frontline Staff',
    headline: 'Coordinate multi-counter operations with zero collisions.',
    description:
      'Frontline staff check into counters, call the next waiting visitor atomically, manage recalls or skips cleanly, and keep throughput steady during peak windows.',
    bullets: [
      'Single-click Call Next, Start Serving, Complete, Recall, Skip, and No-Show',
      'Real-time waiting customer roster with priority tags and elapsed wait timers',
      'Counter presence toggle feeding directly into live ML wait forecasts',
    ],
    ctaLabel: 'Open Staff Console',
    ctaTo: '/staff',
    previewTitle: 'Counter 2 · Active Desk',
    previewMetrics: [
      { label: 'Currently Serving', value: 'A-042' },
      { label: 'Waiting in Queue', value: '14 tickets' },
      { label: 'Avg Service Pace', value: '3m 40s' },
    ],
  },
  admin: {
    eyebrow: 'For Operations & Business Admins',
    headline: 'Turn historical queue telemetry into staffing precision.',
    description:
      'Configure multiple locations and queues, rotate printable QR codes, assign staff permissions, and inspect ML-driven peak-hour and staffing forecasts.',
    bullets: [
      'Centralized business, queue capacity, SLA target, and staff assignment controls',
      '7×24 peak-hour congestion heatmaps and actual-vs-predicted wait tracking',
      'Hourly staff gap recommendations with projected wait-time savings',
    ],
    ctaLabel: 'Open Admin Suite',
    ctaTo: '/admin',
    previewTitle: 'Operations Summary',
    previewMetrics: [
      { label: 'SLA Attainment', value: '92.4%' },
      { label: 'Model Accuracy (MAE)', value: '1.8 min' },
      { label: 'Peak Staffing Gap', value: '+2 counters' },
    ],
  },
} as const;

export function LandingPage() {
  const [selectedRole, setSelectedRole] = useState<'customer' | 'staff' | 'admin'>('customer');
  const roleData = ROLE_SHOWCASE[selectedRole];
  const featuredQueues = PLACEHOLDER_QUEUES.slice(0, 3);

  return (
    <div>
      {/* Hero Section */}
      <section className="border-b border-slate-200 bg-white">
        <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 sm:py-20 lg:px-8 lg:py-24">
          <div className="grid items-center gap-12 lg:grid-cols-12">
            <div className="lg:col-span-6">
              <div className="inline-flex items-center gap-2 rounded-full border border-[#C9DCF6] bg-[#EEF4FC] px-3 py-1 text-xs font-medium text-[#1D4696]">
                <span className="h-1.5 w-1.5 rounded-full bg-[#2558B8]" />
                QueueLess 2.0 · Real-Time Queue Orchestration
              </div>
              <h1 className="mt-5 text-3xl font-semibold tracking-tight text-[#0B162C] sm:text-5xl sm:leading-[1.12]">
                Eliminate physical waiting lines with intelligent queue control.
              </h1>
              <p className="mt-5 max-w-xl text-base leading-relaxed text-slate-600 sm:text-lg">
                Give customers QR-based virtual tickets with ML-predicted wait times while equipping frontline teams and operations leaders with synchronized multi-counter tools.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-3">
                <Link to="/businesses">
                  <Button variant="primary" size="lg">
                    Explore Live Queues
                    <ArrowRight className="h-4 w-4" />
                  </Button>
                </Link>
                <Link to="/staff">
                  <Button variant="outline" size="lg">
                    Open Staff Console
                  </Button>
                </Link>
                <Link to="/admin/analytics">
                  <Button variant="ghost" size="lg">
                    View Analytics
                  </Button>
                </Link>
              </div>

              <dl className="mt-10 grid grid-cols-3 gap-4 border-t border-slate-200 pt-6">
                <div>
                  <dt className="text-xs font-medium text-slate-500">Sync Latency</dt>
                  <dd className="tabular-nums mt-1 text-lg font-semibold text-[#0B162C]">&lt; 150ms</dd>
                </div>
                <div>
                  <dt className="text-xs font-medium text-slate-500">ETA Engine</dt>
                  <dd className="tabular-nums mt-1 text-lg font-semibold text-[#0B162C]">ML + Fallback</dd>
                </div>
                <div>
                  <dt className="text-xs font-medium text-slate-500">Ticket Safety</dt>
                  <dd className="tabular-nums mt-1 text-lg font-semibold text-[#0B162C]">Atomic Lock</dd>
                </div>
              </dl>
            </div>

            {/* Crisp Product UI Preview */}
            <div className="lg:col-span-6">
              <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-lg">
                <div className="flex items-center justify-between border-b border-[#1E335A] bg-[#0B162C] px-5 py-3.5 text-white">
                  <div className="flex items-center gap-2.5">
                    <span className="h-2.5 w-2.5 rounded-full bg-emerald-400" />
                    <span className="text-xs font-semibold tracking-wide uppercase text-slate-200">
                      Live Queue Board · Northbridge Clinic
                    </span>
                  </div>
                  <span className="rounded bg-[#132342] px-2 py-0.5 text-[11px] font-medium text-sky-200">
                    WebSocket Connected
                  </span>
                </div>

                <div className="p-5">
                  <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-slate-50 p-4">
                    <div>
                      <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
                        Now Serving
                      </p>
                      <div className="mt-1 flex items-baseline gap-2.5">
                        <span className="tabular-nums text-3xl font-bold tracking-tight text-[#0B162C]">
                          A-042
                        </span>
                        <span className="text-sm font-medium text-slate-600">at Counter 2</span>
                      </div>
                    </div>
                    <div className="rounded-lg border border-[#C9DCF6] bg-[#EEF4FC] px-3.5 py-2 text-right">
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-[#1D4696]">
                        ML Forecast
                      </p>
                      <p className="tabular-nums text-sm font-semibold text-[#0B162C]">
                        ~11 min <span className="font-normal text-slate-500">(9–13m)</span>
                      </p>
                    </div>
                  </div>

                  <div className="mt-4 space-y-2.5">
                    {featuredQueues.map((q) => (
                      <div
                        key={q.id}
                        className="flex items-center justify-between gap-3 rounded-lg border border-slate-200/80 px-3.5 py-2.5"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-slate-900">{q.name}</p>
                          <p className="text-xs text-slate-500">
                            {q.waitingCount} waiting · {q.activeStaffCount} active staff
                          </p>
                        </div>
                        <div className="flex shrink-0 items-center gap-2.5">
                          <span className="tabular-nums text-xs font-semibold text-slate-700">
                            {formatDurationSec(q.estimatedWaitSec)}
                          </span>
                          <QueueStatusBadge status={q.status} />
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3.5 text-xs text-slate-500">
                    <span className="flex items-center gap-1.5">
                      <Activity className="h-3.5 w-3.5 text-[#2558B8]" />
                      Synced across 3 service counters
                    </span>
                    <Link
                      to="/queues/q-101"
                      className="font-medium text-[#2558B8] hover:text-[#1D4696]"
                    >
                      Open public board →
                    </Link>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Operational Benchmarks Strip */}
      <section className="border-b border-slate-200 bg-slate-50">
        <div className="mx-auto grid max-w-7xl divide-y divide-slate-200 px-4 sm:grid-cols-2 sm:divide-x sm:divide-y-0 sm:px-6 lg:grid-cols-4 lg:px-8">
          {[
            { label: 'Perceived Lobby Crowding', value: '-42%', sub: 'Virtual wait with mobile pass' },
            { label: 'ETA Prediction Error', value: '1.8 min', sub: 'Median MAE on active queues' },
            { label: 'Duplicate Call Incidents', value: '0', sub: 'Atomic MongoDB queue claims' },
            { label: 'Supported Portals', value: '4 Views', sub: 'Public, Customer, Staff, Admin' },
          ].map((stat) => (
            <div key={stat.label} className="px-4 py-6 sm:px-6">
              <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
                {stat.label}
              </p>
              <p className="tabular-nums mt-1.5 text-2xl font-semibold text-[#0B162C]">
                {stat.value}
              </p>
              <p className="mt-1 text-xs text-slate-500">{stat.sub}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Core Capabilities */}
      <section className="border-b border-slate-200 bg-white py-16 sm:py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl">
            <Badge tone="info">Platform Architecture</Badge>
            <h2 className="mt-3 text-2xl font-semibold tracking-tight text-[#0B162C] sm:text-3xl">
              Engineered for high-throughput service environments.
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-slate-600 sm:text-base">
              Built for clinics, retail banks, municipal centers, and campus hubs where accurate wait expectations and conflict-free staff handoffs matter.
            </p>
          </div>

          <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {CAPABILITIES.map((item) => (
              <div
                key={item.title}
                className="rounded-xl border border-slate-200 bg-white p-6 transition-colors hover:border-slate-300"
              >
                <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#EEF4FC] text-[#2558B8]">
                  {item.icon}
                </div>
                <h3 className="mt-4 text-base font-semibold text-[#0B162C]">{item.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">{item.description}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Interactive Role Workspace Showcase */}
      <section className="border-b border-slate-200 bg-slate-50 py-16 sm:py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div>
              <Badge tone="neutral">Dedicated Portals</Badge>
              <h2 className="mt-3 text-2xl font-semibold tracking-tight text-[#0B162C] sm:text-3xl">
                One system, tailored to every role.
              </h2>
            </div>
            <Tabs
              value={selectedRole}
              onChange={(val) => setSelectedRole(val as 'customer' | 'staff' | 'admin')}
              options={[
                { id: 'customer', label: 'Customer' },
                { id: 'staff', label: 'Staff' },
                { id: 'admin', label: 'Admin' },
              ]}
            />
          </div>

          <div className="mt-8 grid items-center gap-8 rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 lg:grid-cols-12">
            <div className="lg:col-span-7">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#2558B8]">
                {roleData.eyebrow}
              </p>
              <h3 className="mt-2 text-xl font-semibold text-[#0B162C] sm:text-2xl">
                {roleData.headline}
              </h3>
              <p className="mt-3 text-sm leading-relaxed text-slate-600">
                {roleData.description}
              </p>
              <ul className="mt-5 space-y-2.5">
                {roleData.bullets.map((bullet) => (
                  <li key={bullet} className="flex items-start gap-2.5 text-sm text-slate-700">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#2558B8]" />
                    <span>{bullet}</span>
                  </li>
                ))}
              </ul>
              <div className="mt-6">
                <Link to={roleData.ctaTo}>
                  <Button variant="primary">
                    {roleData.ctaLabel}
                    <ArrowRight className="h-4 w-4" />
                  </Button>
                </Link>
              </div>
            </div>

            <div className="lg:col-span-5">
              <div className="rounded-xl border border-[#1E335A] bg-[#0B162C] p-6 text-white">
                <div className="flex items-center justify-between border-b border-[#1E335A] pb-3.5">
                  <span className="text-sm font-semibold">{roleData.previewTitle}</span>
                  <ShieldCheck className="h-4 w-4 text-sky-300" />
                </div>
                <div className="mt-4 space-y-3">
                  {roleData.previewMetrics.map((metric) => (
                    <div
                      key={metric.label}
                      className="flex items-center justify-between rounded-lg bg-[#132342] px-4 py-3"
                    >
                      <span className="text-xs text-slate-300">{metric.label}</span>
                      <span className="tabular-nums text-sm font-semibold text-white">
                        {metric.value}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* How It Works */}
      <section className="border-b border-slate-200 bg-white py-16 sm:py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="text-center">
            <h2 className="text-2xl font-semibold tracking-tight text-[#0B162C] sm:text-3xl">
              From arrival to service completion in three steps
            </h2>
            <p className="mx-auto mt-2.5 max-w-xl text-sm text-slate-600">
              Designed for rapid adoption without specialized hardware.
            </p>
          </div>

          <div className="mt-10 grid gap-6 md:grid-cols-3">
            {[
              {
                step: '01',
                icon: <QrCode className="h-5 w-5" />,
                title: 'Scan QR or Browse Directory',
                body: 'Visitors pick a location from the public directory or scan an entrance QR code to inspect live wait times before joining.',
              },
              {
                step: '02',
                icon: <Clock className="h-5 w-5" />,
                title: 'Track Live Position & ML ETA',
                body: 'An atomic digital ticket displays exact queue position, calibrated ML arrival windows, and network sync status.',
              },
              {
                step: '03',
                icon: <Users className="h-5 w-5" />,
                title: 'Serve & Measure Performance',
                body: 'Staff call the next ticket atomically across counters while admins review SLA metrics and hourly staffing recommendations.',
              },
            ].map((item) => (
              <div
                key={item.step}
                className="rounded-xl border border-slate-200 bg-slate-50/70 p-6"
              >
                <div className="flex items-center justify-between">
                  <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-white text-[#2558B8] shadow-2xs ring-1 ring-slate-200">
                    {item.icon}
                  </span>
                  <span className="tabular-nums text-xs font-semibold text-slate-400">
                    STEP {item.step}
                  </span>
                </div>
                <h3 className="mt-4 text-base font-semibold text-[#0B162C]">{item.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">{item.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Closing CTA Banner */}
      <section className="bg-slate-50 py-14 sm:py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col items-start justify-between gap-6 rounded-2xl bg-[#0B162C] px-6 py-10 text-white sm:px-10 lg:flex-row lg:items-center">
            <div className="max-w-2xl">
              <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">
                Explore every QueueLess 2.0 workspace today.
              </h2>
              <p className="mt-2 text-sm text-slate-300 sm:text-base">
                Jump directly into the live business directory, customer digital ticket, frontline staff console, or admin analytics dashboard.
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <Link to="/businesses">
                <Button variant="primary" size="lg">
                  Browse Businesses
                </Button>
              </Link>
              <Link to="/admin">
                <Button
                  variant="outline"
                  size="lg"
                  className="border-[#1E335A] bg-[#132342] text-white hover:bg-[#1E335A] hover:text-white"
                >
                  Open Admin Overview
                </Button>
              </Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
