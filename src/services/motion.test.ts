import { afterEach, beforeEach, expect, it, vi } from 'vitest';

let frames: Map<number, FrameRequestCallback>, media: EventTarget & { matches: boolean }, doc: EventTarget & { hidden: boolean }, win: EventTarget;
beforeEach(() => {
  vi.resetModules(); frames = new Map(); let nextId = 0;
  media = Object.assign(new EventTarget(), { matches: false });
  doc = Object.assign(new EventTarget(), { hidden: false }); win = new EventTarget();
  vi.stubGlobal('window', win); vi.stubGlobal('document', doc);
  vi.stubGlobal('matchMedia', () => media);
  vi.stubGlobal('performance', { now: () => 0 });
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => { frames.set(++nextId, callback); return nextId; });
  vi.stubGlobal('cancelAnimationFrame', (id: number) => frames.delete(id));
});
afterEach(() => { vi.unstubAllGlobals(); });
function flush(time: number) { const callbacks = [...frames.values()]; frames.clear(); callbacks.forEach(callback => callback(time)); }

it('shares one frame between counters, reaches exact totals and stops scheduling', async () => {
  const { animateProgress } = await import('./motion');
  const first = vi.fn(), second = vi.fn();
  animateProgress(first); animateProgress(second);
  expect(frames.size).toBe(1); expect(first).toHaveBeenLastCalledWith(0);
  flush(310); expect(first).toHaveBeenLastCalledWith(.875); expect(second).toHaveBeenLastCalledWith(.875);
  expect(frames.size).toBe(1);
  flush(620); expect(first).toHaveBeenLastCalledWith(1); expect(second).toHaveBeenLastCalledWith(1); expect(frames.size).toBe(0);
});
it('cancels unmounted counters and finalizes immediately for reduced motion and printing', async () => {
  const { animateProgress } = await import('./motion');
  const removed = vi.fn(), visible = vi.fn();
  const cancel = animateProgress(removed); animateProgress(visible); cancel();
  media.matches = true; media.dispatchEvent(new Event('change'));
  expect(removed).toHaveBeenCalledTimes(1); expect(visible).toHaveBeenLastCalledWith(1); expect(frames.size).toBe(0);
  const reduced = vi.fn(); animateProgress(reduced); expect(reduced).toHaveBeenCalledExactlyOnceWith(1);
  media.matches = false; const printed = vi.fn(); animateProgress(printed);
  win.dispatchEvent(new Event('beforeprint')); expect(printed).toHaveBeenLastCalledWith(1); expect(frames.size).toBe(0);
});
it('finishes hidden-tab work instead of leaving an animation loop running', async () => {
  const { animateProgress } = await import('./motion'); const update = vi.fn();
  animateProgress(update); doc.hidden = true; doc.dispatchEvent(new Event('visibilitychange'));
  expect(update).toHaveBeenLastCalledWith(1); expect(frames.size).toBe(0);
});
