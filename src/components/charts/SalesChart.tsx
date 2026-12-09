import { memo, useEffect, useId, useMemo, useRef, useState, type CSSProperties } from 'react';
import { useReducedMotion } from '../../hooks/useSurfaceReveal';
import { whenVisible } from '../../services/motion';
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { money } from '../../utils/format';
const axisMoney = (value: number) => value >= 10_000_000 ? `₹${Number((value / 10_000_000).toFixed(1))}Cr` : value >= 100_000 ? `₹${Number((value / 100_000).toFixed(1))}L` : value >= 1000 ? `₹${Number((value / 1000).toFixed(1))}k` : `₹${value}`;
function SalesChart({ data, height = 260 }: { data: { label: string; sales: number }[]; height?: number }) {
  const ref = useRef<HTMLDivElement>(null), [visible, setVisible] = useState(false);
  const reduced = useReducedMotion(), gradient = useId();
  useEffect(() => { if (ref.current) return whenVisible(ref.current, () => setVisible(true)); }, []);
  const chartData = useMemo(() => visible || reduced ? data : data.map(point => ({ ...point, sales: 0 })), [data, visible, reduced]);
  return <div ref={ref} className="sales-chart" style={{ height, '--chart-height': `${height}px` } as CSSProperties} role="img" aria-label={`Sales chart. ${data.map(d => `${d.label}: ${money(d.sales)}`).join('; ')}`}><ResponsiveContainer width="100%" height="100%" minWidth={0}><AreaChart data={chartData} margin={{ top: 12, right: 12, bottom: 0, left: 0 }}><defs><linearGradient id={gradient} x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="var(--accent)" stopOpacity={0.24} /><stop offset="100%" stopColor="var(--accent)" stopOpacity={0.02} /></linearGradient></defs><CartesianGrid strokeDasharray="3 5" vertical={false} stroke="var(--border)" /><XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fill: 'var(--text-muted)', fontSize: 12 }} minTickGap={28} dy={8} /><YAxis width={70} tickLine={false} axisLine={false} tick={{ fill: 'var(--text-muted)', fontSize: 12 }} tickFormatter={axisMoney} /><Tooltip formatter={value => [money(Number(value)), 'Sales']} contentStyle={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 'var(--radius-md)', fontSize: 14, color: 'var(--text)' }} /><Area type="monotone" dataKey="sales" stroke="var(--accent-text)" strokeWidth={2} fill={`url(#${gradient})`} fillOpacity={1} isAnimationActive={visible && !reduced && data.length <= 120} animationDuration={640} animationBegin={40} animationEasing="ease-out" activeDot={{ r: 4, stroke: 'var(--surface)', strokeWidth: 2 }} /></AreaChart></ResponsiveContainer></div>;
}
export default memo(SalesChart);
