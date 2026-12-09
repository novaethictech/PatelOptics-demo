import type { ReactNode } from 'react';
import AnimatedNumber from './AnimatedNumber';
import { useSurfaceReveal } from '../hooks/useSurfaceReveal';
import { money, number } from '../utils/format';

/** Summary animations are shared across the workspace and never rerender the page. */
export default function OverviewMetric({ label, value, monetary = false, detail, icon, tone = '', history, trend }: {
  label: string; value: number; monetary?: boolean; detail: string; icon: ReactNode;
  tone?: string; history?: number[]; trend?: string;
}) {
  const ref = useSurfaceReveal<HTMLDivElement>();
  const format = (amount: number) => monetary ? money(amount) : number(Math.round(amount));
  const max = Math.max(1, ...(history || []));
  const points = history?.map((amount, i) => `${i * 96 / Math.max(1, history.length - 1)},${28 - amount / max * 24}`).join(' ');
  return <div ref={ref} className={`metric overview-metric ${tone}`} data-monetary={monetary || undefined} data-wide-value={monetary && format(value).length >= 14 || undefined}>
    <div className="metric-top"><span>{label}</span><span className="metric-icon">{icon}</span></div>
    <strong><AnimatedNumber value={value} monetary={monetary} /></strong>
    <div className="metric-detail">{detail}</div>
    <div className="metric-context">{trend && <span className="metric-trend">{trend}</span>}{points && <svg viewBox="0 0 100 32" className="metric-sparkline" role="img" aria-label={`Last 7 days: ${history!.map(format).join(', ')}`}><polyline pathLength={1} points={points} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>}</div>
  </div>;
}
