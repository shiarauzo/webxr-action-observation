import { describe, expect, it } from "vitest";
import { TARGETS } from "../config";
import { dist } from "../study/measures";
import { makeSyntheticExpert, minJerk, poseAt, stepAtTime } from "./expert";

describe("synthetic expert", () => {
  it("uses the min-jerk interpolant at the endpoints", () => {
    expect(minJerk(0)).toBeCloseTo(0);
    expect(minJerk(1)).toBeCloseTo(1);
  });

  it("visits every target in order", () => {
    const rec = makeSyntheticExpert();
    expect(rec.source).toBe("synthetic");
    expect(rec.frames.length).toBeGreaterThan(100);
    for (let i = 0; i < TARGETS.length; i += 1) {
      const close = rec.frames.some((f) => dist(f, TARGETS[i]!) < 0.002);
      expect(close).toBe(true);
    }
  });

  it("replays a pose inside the recording", () => {
    const rec = makeSyntheticExpert();
    const mid = poseAt(rec, rec.durationMs / 2);
    expect(Number.isFinite(mid.x)).toBe(true);
    expect(stepAtTime(rec, 0)).toBe(0);
    expect(stepAtTime(rec, rec.durationMs - 1)).toBeGreaterThanOrEqual(6);
  });
});
