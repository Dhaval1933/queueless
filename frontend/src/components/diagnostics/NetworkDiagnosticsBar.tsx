import { useState } from 'react';
import { Activity, RefreshCw, Wifi, WifiOff } from 'lucide-react';
import { useSocket } from '../../hooks/useSocket';
import type { NetworkQuality, SocketConnectionState } from '../../types/realtime';
import { Button } from '../ui/Button';

const STATE_LABELS: Record<SocketConnectionState, string> = {
  connected: 'Live',
  connecting: 'Connecting',
  reconnecting: 'Reconnecting',
  disconnected: 'Disconnected',
  offline: 'Offline',
};

const QUALITY_DOT_CLASSES: Record<NetworkQuality, string> = {
  GOOD: 'bg-emerald-500',
  DEGRADED: 'bg-amber-500',
  OFFLINE: 'bg-rose-500',
};

const QUALITY_PILL_CLASSES: Record<NetworkQuality, string> = {
  GOOD: 'border-emerald-200 bg-emerald-50/70 text-emerald-800 hover:bg-emerald-100/70',
  DEGRADED: 'border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100',
  OFFLINE: 'border-rose-200 bg-rose-50 text-rose-800 hover:bg-rose-100',
};

export function NetworkDiagnosticsPill() {
  const { diagnostics, measurePingNow, triggerResync, reconnectNow } = useSocket();
  const [open, setOpen] = useState(false);
  const [pinging, setPinging] = useState(false);

  const handleManualPing = async () => {
    setPinging(true);
    try {
      await measurePingNow();
    } finally {
      setPinging(false);
    }
  };

  const stateLabel =
    diagnostics.connectionState === 'reconnecting' && diagnostics.reconnectAttempts > 0
      ? `Reconnecting (#${diagnostics.reconnectAttempts})`
      : STATE_LABELS[diagnostics.connectionState];

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-label="Network diagnostics"
        className={`inline-flex cursor-pointer items-center gap-2 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${QUALITY_PILL_CLASSES[diagnostics.quality]}`}
      >
        <span
          className={`h-2 w-2 rounded-full ${QUALITY_DOT_CLASSES[diagnostics.quality]} ${
            diagnostics.connectionState === 'reconnecting' ? 'animate-pulse' : ''
          }`}
        />
        <span className="hidden md:inline">{stateLabel}</span>
        {diagnostics.latencyMs !== null && diagnostics.connectionState === 'connected' && (
          <span className="tabular-nums text-[11px] opacity-80">{diagnostics.latencyMs} ms</span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 z-50 mt-2 w-80 max-w-[90vw] rounded-xl border border-slate-200 bg-white p-4 shadow-lg">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <Activity className="h-4 w-4 text-[#2558B8]" />
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-600">
                Realtime Diagnostics
              </span>
            </div>
            <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700">
              {diagnostics.quality}
            </span>
          </div>

          <dl className="mt-3 space-y-2 text-xs">
            <div className="flex items-center justify-between">
              <dt className="text-slate-500">Connection State</dt>
              <dd className="font-semibold text-slate-900">{stateLabel}</dd>
            </div>
            <div className="flex items-center justify-between">
              <dt className="text-slate-500">Transport</dt>
              <dd className="font-mono text-slate-800 uppercase">{diagnostics.transport}</dd>
            </div>
            <div className="flex items-center justify-between">
              <dt className="text-slate-500">Round-Trip Latency</dt>
              <dd className="tabular-nums font-semibold text-slate-900">
                {diagnostics.latencyMs !== null ? `${diagnostics.latencyMs} ms` : '—'}
              </dd>
            </div>
            <div className="flex items-center justify-between">
              <dt className="text-slate-500">Rolling Avg RTT</dt>
              <dd className="tabular-nums text-slate-800">
                {diagnostics.avgLatencyMs !== null ? `${diagnostics.avgLatencyMs} ms` : '—'}
              </dd>
            </div>
            <div className="flex items-center justify-between">
              <dt className="text-slate-500">Reconnect Attempts</dt>
              <dd className="tabular-nums text-slate-800">{diagnostics.reconnectAttempts}</dd>
            </div>
            <div className="flex items-center justify-between">
              <dt className="text-slate-500">Subscribed Queues</dt>
              <dd className="tabular-nums text-slate-800">{diagnostics.activeQueueRoomCount}</dd>
            </div>
            {diagnostics.lastPingAt && (
              <div className="flex items-center justify-between">
                <dt className="text-slate-500">Last Heartbeat</dt>
                <dd className="tabular-nums text-slate-600">
                  {new Date(diagnostics.lastPingAt).toLocaleTimeString()}
                </dd>
              </div>
            )}
          </dl>

          <div className="mt-4 flex items-center gap-2 border-t border-slate-100 pt-3">
            <Button
              variant="outline"
              size="sm"
              className="flex-1"
              loading={pinging}
              disabled={diagnostics.connectionState !== 'connected'}
              onClick={() => void handleManualPing()}
            >
              <Wifi className="h-3.5 w-3.5" />
              Ping Now
            </Button>
            <Button
              variant="primary"
              size="sm"
              className="flex-1"
              onClick={() => {
                if (diagnostics.connectionState === 'connected') {
                  triggerResync();
                } else {
                  reconnectNow();
                }
              }}
            >
              <RefreshCw className="h-3.5 w-3.5" />
              {diagnostics.connectionState === 'connected' ? 'Resync' : 'Reconnect'}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

export function ConnectivityBanner() {
  const { diagnostics, reconnectNow } = useSocket();

  if (diagnostics.connectionState === 'connected' || diagnostics.connectionState === 'connecting') {
    return null;
  }

  const isOffline = diagnostics.connectionState === 'offline';

  return (
    <div
      className={`border-b px-4 py-2.5 text-xs font-medium sm:px-6 lg:px-8 ${
        isOffline
          ? 'border-rose-200 bg-rose-50 text-rose-900'
          : 'border-amber-200 bg-amber-50 text-amber-900'
      }`}
    >
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <WifiOff className="h-4 w-4 shrink-0" />
          <span>
            {isOffline
              ? 'Browser offline. Live queue updates paused — state will resynchronize automatically when connectivity returns.'
              : diagnostics.connectionState === 'reconnecting'
                ? `Live connection interrupted. Reconnecting (attempt #${Math.max(1, diagnostics.reconnectAttempts)})...`
                : 'Live real-time channel disconnected. Reconnecting automatically to resynchronize queue data.'}
          </span>
        </div>
        <Button variant="outline" size="sm" onClick={reconnectNow}>
          <RefreshCw className="h-3.5 w-3.5" />
          Retry Connection
        </Button>
      </div>
    </div>
  );
}
