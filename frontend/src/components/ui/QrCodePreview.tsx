import { useEffect, useState } from 'react';
import QRCode from 'qrcode';

interface QrCodePreviewProps {
  value: string;
  size?: number;
  label?: string;
}

export function QrCodePreview({ value, size = 176, label }: QrCodePreviewProps) {
  const [dataUrl, setDataUrl] = useState<string>('');

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(value, {
      margin: 2,
      width: Math.max(size * 2, 320),
      errorCorrectionLevel: 'M',
      color: { dark: '#0B162C', light: '#FFFFFF' },
    })
      .then((url) => {
        if (active) setDataUrl(url);
      })
      .catch(() => {
        if (active) setDataUrl('');
      });

    return () => {
      active = false;
    };
  }, [value, size]);

  return (
    <div className="inline-flex flex-col items-center rounded-xl border border-slate-200 bg-white p-3.5">
      {dataUrl ? (
        <img
          src={dataUrl}
          width={size}
          height={size}
          alt={label ? `QR code for ${label}` : `QR code for ${value}`}
          className="rounded-md bg-white"
        />
      ) : (
        <div
          style={{ width: size, height: size }}
          className="flex items-center justify-center rounded-md bg-slate-100 text-xs text-slate-400"
        >
          Generating QR...
        </div>
      )}
      {label && (
        <span className="mt-2 font-mono text-[11px] font-medium text-slate-600">{label}</span>
      )}
    </div>
  );
}
