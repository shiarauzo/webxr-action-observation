import { describe, expect, it } from "vitest";
import { wrapText } from "./wrap-text";

function mockCtx(charW = 10): CanvasRenderingContext2D {
  return {
    measureText: (s: string) => ({ width: s.length * charW }),
  } as CanvasRenderingContext2D;
}

describe("wrapText", () => {
  it("keeps a short line", () => {
    expect(wrapText(mockCtx(), "hola", 100)).toEqual(["hola"]);
  });

  it("wraps on spaces before overflowing", () => {
    const lines = wrapText(mockCtx(), "uno dos tres", 80);
    expect(lines).toEqual(["uno dos", "tres"]);
    expect(lines.every((l) => l.length * 10 <= 80)).toBe(true);
  });

  it("breaks a long word instead of clipping", () => {
    const lines = wrapText(mockCtx(), "supercalifragilistico", 50);
    expect(lines.length).toBeGreaterThan(1);
    expect(lines.every((l) => l.length <= 5)).toBe(true);
  });
});
