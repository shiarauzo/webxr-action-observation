import { describe, expect, it } from "vitest";
import { isValidCode, normalizeCode, randomCode } from "./code";

describe("participant code", () => {
  it("makes a 6-character code", () => {
    expect(randomCode(new Uint8Array([1, 2, 3, 4, 5, 6]))).toHaveLength(6);
  });

  it("normalizes and accepts a code", () => {
    expect(normalizeCode(" ab-c12 ")).toBe("ABC12");
    expect(isValidCode("A2B3C4")).toBe(true);
    expect(isValidCode("no")).toBe(false);
  });
});
