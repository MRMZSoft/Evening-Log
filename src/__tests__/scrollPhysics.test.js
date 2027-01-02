import { describe, expect, it } from 'vitest';
import {
  computeElasticOffset,
  computeFlingImpulse,
  createElasticPullController,
} from '../hooks/useElasticOverscroll';
import { computeScrollThumbMetrics } from '../components/ui/SubtleScrollIndicator';

describe('computeElasticOffset', () => {
  it('returns 0 for zero or invalid deltas', () => {
    expect(computeElasticOffset(0)).toBe(0);
    expect(computeElasticOffset(Number.NaN)).toBe(0);
  });

  it('applies smooth monotonic resistance strictly capped below maxOffset', () => {
    const small = computeElasticOffset(40);
    const medium = computeElasticOffset(140);
    const huge = computeElasticOffset(2000);
    expect(small).toBeGreaterThan(10);
    expect(medium).toBeGreaterThan(small);
    expect(huge).toBeGreaterThan(medium);
    expect(huge).toBeLessThanOrEqual(56);
    expect(computeElasticOffset(-140)).toBeCloseTo(-medium, 6);
  });
});

describe('computeFlingImpulse', () => {
  it('ignores slow scroll speeds and produces bounded bounce for fast flings', () => {
    expect(computeFlingImpulse(0.1)).toBe(0);
    expect(computeFlingImpulse(-0.2)).toBe(0);
    expect(computeFlingImpulse(-1.0)).toBeGreaterThanOrEqual(7);
    expect(computeFlingImpulse(-5.0)).toBe(20);
    expect(computeFlingImpulse(5.0)).toBe(-20);
  });
});

describe('createElasticPullController (multi-frame touch drag)', () => {
  it('engages on top boundary pull, translates across frames, and springs back on release', () => {
    const ctrl = createElasticPullController();
    ctrl.start(180, 200);
    // Frame 1: crosses threshold at top=0 -> engages dragging without self-cancelling
    const f1 = ctrl.move(180, 208, { top: 0, maxTop: 600 });
    expect(ctrl.isDragging()).toBe(true);
    expect(f1.preventDefault).toBe(true);

    // Frame 2: pulls down 120px past anchor -> clearly noticeable elastic offset (~32px)
    const f2 = ctrl.move(180, 328, { top: 0, maxTop: 600 });
    expect(f2.preventDefault).toBe(true);
    expect(f2.changed).toBe(true);
    expect(f2.offset).toBeGreaterThan(25);
    expect(f2.offset).toBeLessThanOrEqual(56);

    // Release triggers spring back
    expect(ctrl.end().shouldSpring).toBe(true);
    expect(ctrl.isDragging()).toBe(false);
  });

  it('engages on bottom pull even with high-DPR subpixel scroll gap', () => {
    const ctrl = createElasticPullController();
    ctrl.start(180, 500);
    const f1 = ctrl.move(180, 490, { top: 598.2, maxTop: 600 });
    expect(ctrl.isDragging()).toBe(true);
    expect(f1.preventDefault).toBe(true);

    const f2 = ctrl.move(180, 370, { top: 598.2, maxTop: 600 });
    expect(f2.offset).toBeLessThan(-25);
    expect(f2.offset).toBeGreaterThanOrEqual(-56);
    expect(ctrl.end().shouldSpring).toBe(true);
  });

  it('never intercepts horizontal swipes or mid-page normal scrolling', () => {
    const horiz = createElasticPullController();
    horiz.start(100, 300);
    const hStep = horiz.move(140, 305, { top: 0, maxTop: 600 });
    expect(hStep.preventDefault).toBe(false);
    expect(horiz.isDragging()).toBe(false);

    const mid = createElasticPullController();
    mid.start(180, 300);
    const mStep = mid.move(180, 420, { top: 200, maxTop: 600 });
    expect(mStep.preventDefault).toBe(false);
    expect(mid.isDragging()).toBe(false);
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
