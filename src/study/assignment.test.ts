import { describe, expect, it } from "vitest";
import { assignGroup, nextGroup } from "./assignment";

describe("assignment", () => {
  it("rotates Observe, Practice, Control", () => {
    expect(nextGroup(0)).toBe("observe");
    expect(nextGroup(1)).toBe("practice");
    expect(nextGroup(2)).toBe("control");
    expect(nextGroup(3)).toBe("observe");
  });

  it("keeps an existing code on the same group", () => {
    const first = assignGroup("ABC123", {}, 0);
    const again = assignGroup("ABC123", first.existing, first.counter);
    expect(again.group).toBe("observe");
    expect(again.counter).toBe(1);
  });

  it("counterbalances new codes", () => {
    let existing = {};
    let counter = 0;
    const groups = ["P1", "P2", "P3", "P4"].map((code) => {
      const r = assignGroup(code, existing, counter);
      existing = r.existing;
      counter = r.counter;
      return r.group;
    });
    expect(groups).toEqual(["observe", "practice", "control", "observe"]);
  });
});
