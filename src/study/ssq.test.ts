import { describe, expect, it } from "vitest";
import { emptySsq, scoreSsq, SSQ_ITEMS } from "./ssq";

describe("ssq", () => {
  it("has 16 items", () => {
    expect(SSQ_ITEMS).toHaveLength(16);
  });

  it("scores zeros as zero", () => {
    expect(scoreSsq(emptySsq())).toEqual({
      nausea: 0,
      oculomotor: 0,
      disorientation: 0,
      total: 0,
    });
  });

  it("weights nausea, oculomotor and disorientation", () => {
    const answers = emptySsq();
    answers.nausea = 3;
    const s = scoreSsq(answers);
    expect(s.nausea).toBeCloseTo(3 * 9.54, 1);
    expect(s.disorientation).toBeCloseTo(3 * 13.92, 1);
    expect(s.total).toBeGreaterThan(s.nausea);
  });
});
