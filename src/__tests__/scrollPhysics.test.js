import { describe, expect, it } from 'vitest';
import { computeElasticOffset } from '../hooks/useElasticOverscroll';
import { computeScrollThumbMetrics } from '../components/ui/SubtleScrollIndicator';

describe('computeElasticOffset', () => {
  it('returns 0 for zero or invalid deltas', () => {
    expect(computeElasticOffset(0)).toBe(0);
    expect(computeElasticOffset(Number.NaN)).toBe(0);
  });

  it('applies smooth monotonic resistance strictly capped below maxOffset', () => {
    const small = computeElasticOffset(30);
    const medium = computeElasticOffset(120);
    const huge = computeElasticOffset(2000);
    expect(small).toBeGreaterThan(0);
    expect(medium).toBeGreaterThan(small);
    expect(huge).toBeGreaterThan(medium);
    expect(huge).toBeLessThanOrEqual(28);
    expect(computeElasticOffset(-120)).toBeCloseTo(-medium, 6);
  });
});

describe('computeScrollThumbMetrics', () => {
  it('hides indicator when content does not overflow', () => {
    expect(
      computeScrollThumbMetrics({
        scrollTop: 0,
        scrollHeight: 600,
        clientHeight: 600,
        trackHeight: 500,
      }).visible
    ).toBe(false);
  });

  it('computes proportional thumb height and clamped top/bottom offsets', () => {
    const top = computeScrollThumbMetrics({
      scrollTop: 0,
      scrollHeight: 1800,
      clientHeight: 600,
      trackHeight: 450,
    });
    expect(top.visible).toBe(true);
    expect(top.height).toBe(150);
    expect(top.offset).toBe(0);

    const bottom = computeScrollThumbMetrics({
      scrollTop: 1200,
      scrollHeight: 1800,
      clientHeight: 600,
      trackHeight: 450,
    });
    expect(bottom.offset).toBe(300);
  });
});
