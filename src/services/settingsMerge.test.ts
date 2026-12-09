import { describe, expect, it } from 'vitest';
import { createSeed } from '../data/seed';
import { mergeSettings } from './settingsMerge';
describe('concurrent settings edits', () => {
  it('preserves changes on separate fields from two editors', () => {
    const original = createSeed().settings;
    const first = mergeSettings(original, { ...original, owner: 'Another owner' }, original);
    const merged = mergeSettings(original, { ...original, footer: 'New footer' }, first);
    expect(merged.owner).toBe('Another owner'); expect(merged.footer).toBe('New footer');
  });
  it('rejects overlapping edits and does not mutate either snapshot', () => {
    const original = createSeed().settings, latest = { ...original, owner: 'Other edit' };
    expect(() => mergeSettings(original, { ...original, owner: 'My edit' }, latest)).toThrow('owner');
    expect(latest.owner).toBe('Other edit');
  });
});
