import { useSurfaceReveal } from '../hooks/useSurfaceReveal';

export default function AnimatedProgress({ value, label, tone }: { value: number; label: string; tone: string }) {
  const ref = useSurfaceReveal<HTMLDivElement>();
  const percent = Math.max(0, Math.min(100, Number.isFinite(value) ? value : 0));
  return <div ref={ref} className="bar-track animated-progress" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Number(percent.toFixed(1))}><span className={tone} style={{ width: `${percent}%` }} /></div>;
}
