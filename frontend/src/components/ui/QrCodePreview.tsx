import { useMemo } from 'react';

interface QrCodePreviewProps {
  value: string;
  size?: number;
  label?: string;
}

function isFinderModule(row: number, col: number, grid: number): boolean {
  const inTopLeft = row < 7 && col < 7;
  const inTopRight = row < 7 && col >= grid - 7;
  const inBottomLeft = row >= grid - 7 && col < 7;

  const checkBox = (r: number, c: number) =>
    r === 0 || r === 6 || c === 0 || c === 6 || (r >= 2 && r <= 4 && c >= 2 && c <= 4);

  if (inTopLeft) return checkBox(row, col);
  if (inTopRight) return checkBox(row, col - (grid - 7));
  if (inBottomLeft) return checkBox(row - (grid - 7), col);
  return false;
}

function isFinderArea(row: number, col: number, grid: number): boolean {
  return (
    (row < 8 && col < 8) ||
    (row < 8 && col >= grid - 8) ||
    (row >= grid - 8 && col < 8)
  );
}

export function QrCodePreview({ value, size = 156, label }: QrCodePreviewProps) {
  const grid = 21;

  const cells = useMemo(() => {
    let seed = 2166136261;
    for (let i = 0; i < value.length; i++) {
      seed ^= value.charCodeAt(i);
      seed = Math.imul(seed, 16777619);
    }

    const matrix: boolean[][] = [];
    for (let r = 0; r < grid; r++) {
      const row: boolean[] = [];
      for (let c = 0; c < grid; c++) {
        if (isFinderArea(r, c, grid)) {
          row.push(isFinderModule(r, c, grid));
        } else {
          const hash = Math.imul(seed ^ (r * 31 + c * 17), 2654435761) >>> 0;
          row.push((hash & 3) === 0 || (hash & 7) === 5);
        }
      }
      matrix.push(row);
    }
    return matrix;
  }, [value]);

  const cellSize = 10;
  const viewSize = grid * cellSize;

  return (
    <div className="inline-flex flex-col items-center rounded-xl border border-slate-200 bg-white p-3.5">
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${viewSize} ${viewSize}`}
        role="img"
        aria-label={`QR code for ${value}`}
        className="rounded-md bg-white"
      >
        {cells.map((row, rIdx) =>
          row.map((filled, cIdx) =>
            filled ? (
              <rect
                key={`${rIdx}-${cIdx}`}
                x={cIdx * cellSize}
                y={rIdx * cellSize}
                width={cellSize}
                height={cellSize}
                fill="#0B162C"
              />
            ) : null
          )
        )}
      </svg>
      {label && (
        <span className="mt-2 font-mono text-[11px] font-medium text-slate-600">{label}</span>
      )}
    </div>
  );
}
