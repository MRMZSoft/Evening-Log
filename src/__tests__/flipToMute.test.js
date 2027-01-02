import { describe, expect, it } from 'vitest';
import {
  createFlipToMuteDetector,
  isFlatFaceDownPosture,
  isUprightViewingPosture,
} from '../hooks/useFlipToMute';

describe('flip-to-mute posture helpers', () => {
  it('distinguishes upright viewing vs flat face-down resting', () => {
    expect(isUprightViewingPosture(45, 5)).toBe(true);
    expect(isUprightViewingPosture(0, 0)).toBe(true);
    expect(isUprightViewingPosture(160, 0)).toBe(false);

    expect(isFlatFaceDownPosture(178, 2)).toBe(true);
    expect(isFlatFaceDownPosture(-175, -8)).toBe(true);
    // Tilted overhead bed-viewing angles must NOT count as flat face-down
    expect(isFlatFaceDownPosture(155, 5)).toBe(false);
    expect(isFlatFaceDownPosture(172, 24)).toBe(false);
  });
});

describe('createFlipToMuteDetector (anti-bed-viewing)', () => {
  it('does NOT trigger if already held overhead/face-down when playback starts', () => {
    const det = createFlipToMuteDetector({ holdMs: 1000 });
    expect(det.onOrientation({ beta: 176, gamma: 2, now: 0 })).toBe(false);
    expect(det.onOrientation({ beta: 176, gamma: 2, now: 1500 })).toBe(false);
    expect(det.onOrientation({ beta: 176, gamma: 2, now: 3000 })).toBe(false);
  });

  it('triggers after arming upright, flipping flat face-down, and holding still', () => {
    const det = createFlipToMuteDetector({ holdMs: 1000 });
    // Arm from normal upright holding
    expect(det.onOrientation({ beta: 50, gamma: 4, now: 0 })).toBe(false);
    // Flip flat onto desk
    expect(det.onOrientation({ beta: 178, gamma: 1, now: 300 })).toBe(false);
    expect(det.onOrientation({ beta: 178.5, gamma: 1.2, now: 900 })).toBe(false);
    expect(det.onOrientation({ beta: 178.2, gamma: 1.1, now: 1350 })).toBe(true);
    // Does not fire repeatedly until lifted upright again
    expect(det.onOrientation({ beta: 178.2, gamma: 1.1, now: 3000 })).toBe(false);
    // Lifting upright re-arms cleanly
    expect(det.onOrientation({ beta: 40, gamma: 0, now: 3500 })).toBe(false);
    expect(det.onOrientation({ beta: -177, gamma: -2, now: 4000 })).toBe(false);
    expect(det.onOrientation({ beta: -177, gamma: -2, now: 5100 })).toBe(true);
  });

  it('resets hold timer when user is swaying in mid-air or touching screen in bed', () => {
    const det = createFlipToMuteDetector({ holdMs: 1000 });
    det.onOrientation({ beta: 45, gamma: 0, now: 0 });
    // User lies back holding phone near flat, but hand sways (> 3.5 deg)
    expect(det.onOrientation({ beta: 170, gamma: 2, now: 500 })).toBe(false);
    expect(det.onOrientation({ beta: 175, gamma: 7, now: 1100 })).toBe(false);
    expect(det.onOrientation({ beta: 171, gamma: 3, now: 1600 })).toBe(false);

    // Linear hand acceleration also resets hold
    det.onOrientation({ beta: 178, gamma: 0, now: 2000 });
    det.onMotion({ ax: 0.9, ay: 0.2, az: 0.1 });
    expect(det.onOrientation({ beta: 178, gamma: 0, now: 3100 })).toBe(false);

    // Touching screen blocks trigger during touch + cooldown
    det.onInteractionStart(3200);
    det.onInteractionEnd(3300);
    expect(det.onOrientation({ beta: 178, gamma: 0, now: 4000 })).toBe(false);
    expect(det.onOrientation({ beta: 178, gamma: 0, now: 4600 })).toBe(false);
    expect(det.onOrientation({ beta: 178, gamma: 0, now: 5700 })).toBe(true);
  });
});
