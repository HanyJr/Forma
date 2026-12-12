import { describe, expect, it } from 'vitest';
import { photoStatus, sortedSets, weightNear } from '../src/engine/photos';
import { emptyState } from '../src/state/defaults';

describe('progress photos', () => {
  it('asks for starting photos when there are none', () => {
    const s = emptyState();
    const ps = photoStatus(s, '2026-12-13');
    expect(ps.due).toBe(true);
    expect(ps.first).toBe(true);
  });
  it('is due again after 4 weeks, not before', () => {
    const s = { ...emptyState(), photos: [{ id: 'aaaa1', date: '2026-12-01', shots: { front: 'x1234' } }] };
    expect(photoStatus(s, '2026-12-28').due).toBe(false);
    expect(photoStatus(s, '2026-12-29').due).toBe(true);
    expect(photoStatus(s, '2026-12-13').nextDate).toBe('2026-12-29');
  });
  it('respects "Later" and ignores empty sets', () => {
    const s = { ...emptyState(), photoSnooze: '2026-12-16', photos: [{ id: 'aaaa1', date: '2026-10-01', shots: {} }] };
    expect(sortedSets(s)).toHaveLength(0);
    expect(photoStatus(s, '2026-12-13').due).toBe(false);
    expect(photoStatus(s, '2026-12-16').due).toBe(true);
  });
  it('labels a set with the nearest weigh-in within 10 days', () => {
    const s = { ...emptyState(), weights: [{ date: '2026-12-01', kg: 56 }, { date: '2026-12-10', kg: 56.6 }] };
    expect(weightNear(s, '2026-12-12')).toBe(56.6);
    expect(weightNear(s, '2027-01-30')).toBeUndefined();
  });
});
