/** A single frame loop for read-only counters. No workspace React renders per frame. */
type Tween = { start: number; duration: number; update: (progress: number) => void };
const tweens = new Set<Tween>();
let frame = 0;
const mediaQuery = '(prefers-reduced-motion: reduce), print';
export const motionDisabled = () => typeof matchMedia !== 'function' || matchMedia(mediaQuery).matches;
export function subscribeMotion(listener: () => void) {
  const media = matchMedia(mediaQuery);
  media.addEventListener('change', listener);
  return () => media.removeEventListener('change', listener);
}

function tick(time: number) {
  frame = 0;
  for (const tween of tweens) {
    const progress = Math.min(1, Math.max(0, (time - tween.start) / tween.duration));
    tween.update(1 - (1 - progress) ** 3);
    if (progress === 1) tweens.delete(tween);
  }
  if (tweens.size) frame = requestAnimationFrame(tick);
}
export function animateProgress(update: Tween['update'], duration = 620) {
  if (motionDisabled() || document.hidden) { update(1); return () => {}; }
  const tween = { start: performance.now(), duration, update };
  tweens.add(tween); update(0);
  if (!frame) frame = requestAnimationFrame(tick);
  return () => { tweens.delete(tween); if (!tweens.size) { cancelAnimationFrame(frame); frame = 0; } };
}

const pending = new Map<Element, () => void>();
let observer: IntersectionObserver | undefined;
/** One observer, once per mounted summary. Offscreen numbers remain exact until revealed. */
export function whenVisible(element: Element, reveal: () => void) {
  if (motionDisabled() || typeof IntersectionObserver === 'undefined') { reveal(); return () => {}; }
  observer ||= new IntersectionObserver(entries => {
    for (const entry of entries) if (entry.isIntersecting) {
      const callback = pending.get(entry.target);
      pending.delete(entry.target); observer?.unobserve(entry.target); callback?.();
    }
  }, { threshold: 0.12 });
  pending.set(element, reveal); observer.observe(element);
  return () => { pending.delete(element); observer?.unobserve(element); };
}

function finishCounters() {
  for (const tween of tweens) tween.update(1);
  tweens.clear(); cancelAnimationFrame(frame); frame = 0;
}
if (typeof window !== 'undefined') {
  window.addEventListener('beforeprint', finishCounters);
  document.addEventListener('visibilitychange', () => { if (document.hidden) finishCounters(); });
  if (typeof matchMedia === 'function') subscribeMotion(() => { if (motionDisabled()) finishCounters(); });
}
