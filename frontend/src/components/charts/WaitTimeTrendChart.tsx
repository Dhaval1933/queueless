import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { WaitTrendPoint } from '../../types/domain';

interface WaitTimeTrendChartProps {
  data: WaitTrendPoint[];
  height?: number;
}

export function WaitTimeTrendChart({ data, height = 270 }: WaitTimeTrendChartProps) {
  return (
    <div style={{ width: '100%', height }}>
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
          <XAxis
            dataKey="hour"
            tick={{ fill: '#64748B', fontSize: 12 }}
            axisLine={{ stroke: '#E2E8F0' }}
            tickLine={false}
          />
          <YAxis
            tick={{ fill: '#64748B', fontSize: 12 }}
            axisLine={false}
            tickLine={false}
            unit="m"
          />
          <Tooltip
            contentStyle={{
              backgroundColor: '#FFFFFF',
              borderColor: '#E2E8F0',
              borderRadius: '8px',
              fontSize: '12px',
            }}
          />
          <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '8px' }} />
          <Line
            type="monotone"
            dataKey="actualWaitMin"
            name="Actual Wait (min)"
            stroke="#0B162C"
            strokeWidth={2.25}
            dot={{ r: 3, fill: '#0B162C' }}
            activeDot={{ r: 5 }}
          />
          <Line
            type="monotone"
            dataKey="predictedWaitMin"
            name="ML Predicted (min)"
            stroke="#2558B8"
            strokeWidth={2}
            strokeDasharray="5 4"
            dot={{ r: 2.5, fill: '#2558B8' }}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
