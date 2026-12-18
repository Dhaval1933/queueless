import { Badge, type BadgeTone } from './Badge';
import type { EstimationSource } from '../../types/api';
import type { LoadTier, PredictionSource, QueueStatus, TicketStatus } from '../../types/domain';

const QUEUE_STATUS_MAP: Record<QueueStatus, { label: string; tone: BadgeTone }> = {
  OPEN: { label: 'Open', tone: 'success' },
  PAUSED: { label: 'Paused', tone: 'warning' },
  CLOSED: { label: 'Closed', tone: 'danger' },
};

const TICKET_STATUS_MAP: Record<TicketStatus, { label: string; tone: BadgeTone }> = {
  WAITING: { label: 'Waiting', tone: 'info' },
  CALLED: { label: 'Called', tone: 'warning' },
  SERVING: { label: 'Serving', tone: 'navy' },
  SERVED: { label: 'Served', tone: 'success' },
  COMPLETED: { label: 'Completed', tone: 'success' },
  SKIPPED: { label: 'Skipped', tone: 'neutral' },
  NO_SHOW: { label: 'No-Show', tone: 'danger' },
  CANCELLED: { label: 'Cancelled', tone: 'neutral' },
};

const LOAD_TIER_MAP: Record<LoadTier, { label: string; tone: BadgeTone }> = {
  LOW: { label: 'Low Load', tone: 'success' },
  MODERATE: { label: 'Moderate', tone: 'info' },
  PEAK: { label: 'Peak Hour', tone: 'warning' },
  SURGE: { label: 'Surge', tone: 'danger' },
};

export function QueueStatusBadge({ status }: { status: QueueStatus }) {
  const cfg = QUEUE_STATUS_MAP[status];
  return (
    <Badge tone={cfg.tone} dot>
      {cfg.label}
    </Badge>
  );
}

export function TicketStatusBadge({ status }: { status: TicketStatus }) {
  const cfg = TICKET_STATUS_MAP[status];
  return (
    <Badge tone={cfg.tone} dot>
      {cfg.label}
    </Badge>
  );
}

export function LoadTierBadge({ tier }: { tier: LoadTier }) {
  const cfg = LOAD_TIER_MAP[tier];
  return <Badge tone={cfg.tone}>{cfg.label}</Badge>;
}

export function PredictionSourceBadge({ source }: { source: PredictionSource }) {
  return source === 'ML' ? (
    <Badge tone="info">ML ETA</Badge>
  ) : (
    <Badge tone="neutral">Heuristic ETA</Badge>
  );
}

export function EstimationSourceBadge({
  source,
  modelVersion,
}: {
  source: EstimationSource;
  modelVersion?: string | null;
}) {
  if (source === 'ML_MODEL') {
    return (
      <Badge tone="info">
        {modelVersion ? `ML Estimate (${modelVersion})` : 'ML Estimate'}
      </Badge>
    );
  }
  if (source === 'ROLLING_AVERAGE') {
    return <Badge tone="neutral">Rolling Avg Estimate</Badge>;
  }
  return <Badge tone="neutral">Default Estimate</Badge>;
}
