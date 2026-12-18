import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { AxiosError } from 'axios';
import { ArrowLeft, Download, Printer } from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { ErrorState } from '../../components/ui/ErrorState';
import { SkeletonCard } from '../../components/ui/Skeleton';
import { queueApi } from '../../services/queueApi';
import type { ApiQueueQrResponse } from '../../types/api';

export function QueueQrPrintPage() {
  const { queueId } = useParams<{ queueId: string }>();
  const [qrData, setQrData] = useState<ApiQueueQrResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadQr = useCallback(async () => {
    if (!queueId) return;
    setLoading(true);
    setError(null);
    try {
      const data = await queueApi.getQr(queueId, window.location.origin);
      setQrData(data);
    } catch (err) {
      const axiosErr = err as AxiosError<{ error?: { message?: string } }>;
      setError(axiosErr.response?.data?.error?.message || 'Unable to load printable QR poster.');
    } finally {
      setLoading(false);
    }
  }, [queueId]);

  useEffect(() => {
    void loadQr();
  }, [loadQr]);

  const handleDownloadPng = () => {
    if (!qrData) return;
    const link = document.createElement('a');
    link.href = qrData.qrPngDataUrl;
    link.download = `${qrData.publicCode}-qr.png`;
    link.click();
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-2xl p-6">
        <SkeletonCard />
      </div>
    );
  }

  if (error || !qrData) {
    return (
      <div className="mx-auto max-w-2xl p-6">
        <ErrorState message={error || 'QR poster unavailable.'} onRetry={() => void loadQr()} />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-100 p-4 sm:p-8 print:bg-white print:p-0">
      {/* Screen-Only Action Bar */}
      <div className="mx-auto mb-6 flex max-w-2xl flex-wrap items-center justify-between gap-3 print:hidden">
        <Link
          to="/admin/queues"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-700 hover:text-[#0B162C]"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Queue Management
        </Link>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={handleDownloadPng}>
            <Download className="h-4 w-4" />
            Download PNG
          </Button>
          <Button variant="primary" size="sm" onClick={() => window.print()}>
            <Printer className="h-4 w-4" />
            Print Poster
          </Button>
        </div>
      </div>

      {/* Print-Friendly Poster */}
      <div className="mx-auto max-w-2xl overflow-hidden rounded-2xl border border-slate-300 bg-white shadow-sm print:max-w-none print:rounded-none print:border-0 print:shadow-none">
        <div className="bg-[#0B162C] px-8 py-8 text-center text-white">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-sky-300">
            QueueLess 2.0 · Virtual Check-In
          </p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight">{qrData.businessName}</h1>
          <p className="mt-1.5 text-lg text-slate-200">{qrData.queueName}</p>
        </div>

        <div className="flex flex-col items-center px-8 py-10 text-center">
          <p className="text-base font-semibold text-[#0B162C]">
            Scan with your phone camera to join the queue
          </p>
          <p className="mt-1 text-sm text-slate-500">
            Track your live position and estimated wait time from anywhere.
          </p>

          <div className="mt-6 rounded-2xl border-2 border-[#0B162C] bg-white p-4">
            <img
              src={qrData.qrPngDataUrl}
              alt={`QR code for ${qrData.queueName}`}
              className="h-64 w-64 sm:h-72 sm:w-72"
            />
          </div>

          <div className="mt-6 rounded-lg border border-slate-200 bg-slate-50 px-5 py-3">
            <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
              Queue Code
            </p>
            <p className="mt-0.5 font-mono text-lg font-bold text-[#0B162C]">
              {qrData.publicCode}
            </p>
          </div>

          <p className="mt-4 max-w-md break-all font-mono text-xs text-slate-400">
            {qrData.joinUrl}
          </p>
        </div>
      </div>
    </div>
  );
}
