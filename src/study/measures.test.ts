import { describe, expect, it } from "vitest";
import {
  dimensionlessJerk,
  dist,
  nearestTarget,
  orderError,
  pathLength,
  pathRatio,
  scoreMovement,
  sequenceErrorCount,
} from "./measures";

describe("measures", () => {
  it("flags a sequence-order error", () => {
    expect(orderError(2, 2)).toBe(0);
    expect(orderError(2, 5)).toBe(1);
    expect(sequenceErrorCount([0, 1, 2], [0, 2, 1])).toBe(2);
  });

  it("computes path ratio of 1 for a straight line", () => {
    const start = { x: 0, y: 0, z: 0 };
    const end = { x: 1, y: 0, z: 0 };
    const samples = [
      { x: 0.25, y: 0, z: 0 },
      { x: 0.5, y: 0, z: 0 },
      { x: 0.75, y: 0, z: 0 },
    ];
    expect(pathLength(samples)).toBeCloseTo(0.5, 5);
    expect(pathRatio(samples, start, end)).toBeCloseTo(1, 3);
  });

  it("gives a detour a path ratio above 1", () => {
    const start = { x: 0, y: 0, z: 0 };
    const end = { x: 1, y: 0, z: 0 };
    const samples = [{ x: 0.5, y: 1, z: 0 }];
    expect(pathRatio(samples, start, end)).toBeGreaterThan(2);
  });

  it("gives a smooth min-jerk-like path a lower jerk than a zigzag", () => {
    const smooth = [];
    for (let i = 0; i <= 40; i += 1) {
      const t = i / 40;
      const s = 10 * t ** 3 - 15 * t ** 4 + 6 * t ** 5;
      smooth.push({ x: s, y: 0, z: 0, t: i * 16 });
    }
    const zig = [];
    for (let i = 0; i <= 40; i += 1) {
      zig.push({ x: i / 40, y: i % 2 === 0 ? 0.08 : -0.08, z: 0, t: i * 16 });
    }
    const js = dimensionlessJerk(smooth, 640, dist(smooth[0]!, smooth.at(-1)!));
    const jz = dimensionlessJerk(zig, 640, pathLength(zig));
    expect(jz).toBeGreaterThan(js);
  });

  it("scores a hit on the expected target", () => {
    const m = scoreMovement({
      start: { x: 0, y: 0, z: 0 },
      end: { x: 0.1, y: 0, z: 0 },
      target: { x: 0.1, y: 0, z: 0 },
      samples: [{ t: 100, x: 0.05, y: 0, z: 0 }],
      startedAt: 0,
      endedAt: 400,
      expectedTarget: 3,
      selectedTarget: 3,
      targetRadius: 0.04,
    });
    expect(m.order_error).toBe(0);
    expect(m.hit).toBe(1);
    expect(m.movement_time_ms).toBe(400);
    expect(m.endpoint_error).toBeLessThan(0.001);
  });

  it("picks the nearest target only inside the radius", () => {
    const targets = [
      { x: 0, y: 0, z: 0 },
      { x: 1, y: 0, z: 0 },
    ];
    expect(nearestTarget({ x: 0.01, y: 0, z: 0 }, targets, 0.05)).toBe(0);
    expect(nearestTarget({ x: 0.5, y: 0, z: 0 }, targets, 0.05)).toBe(-1);
  });
});
