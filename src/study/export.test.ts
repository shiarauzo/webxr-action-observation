import { describe, expect, it } from "vitest";
import type { TrialRow } from "../types";
import { csvEscape, trialsToCsv } from "./export";

const row = (over: Partial<TrialRow> = {}): TrialRow => ({
  participant_code: "ABC123",
  group: "practice",
  day: "day0",
  phase: "test",
  sequence_rep: 1,
  step: 1,
  expected_target: 0,
  selected_target: 0,
  order_error: 0,
  hit: 1,
  movement_time_ms: 500,
  endpoint_error: 0.01,
  path_length: 0.2,
  path_ratio: 1.1,
  smoothness_jerk: 12,
  start_x: 0,
  start_y: 0,
  start_z: 0,
  end_x: 0.1,
  end_y: 0,
  end_z: 0,
  target_x: 0.1,
  target_y: 0,
  target_z: 0,
  input_mode: "desktop",
  timestamp: "2026-01-01T00:00:00.000Z",
  ...over,
});

describe("export", () => {
  it("escapes commas and quotes", () => {
    expect(csvEscape('a,b')).toBe('"a,b"');
    expect(csvEscape('say "hi"')).toBe('"say ""hi"""');
  });

  it("writes a header and one data row", () => {
    const csv = trialsToCsv([row()]);
    const lines = csv.split("\n");
    expect(lines[0]).toContain("order_error");
    expect(lines[0]).toContain("smoothness_jerk");
    expect(lines).toHaveLength(2);
    expect(lines[1]).toContain("ABC123");
  });
});
