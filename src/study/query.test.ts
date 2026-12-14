import { describe, expect, it } from "vitest";
import { parseFlags, parseRoute } from "./query";

describe("routes", () => {
  it("parses study routes", () => {
    expect(parseRoute("/")).toBe("/");
    expect(parseRoute("/day1")).toBe("/day1");
    expect(parseRoute("/day1/")).toBe("/day1");
    expect(parseRoute("/researcher")).toBe("/researcher");
    expect(parseRoute("/data")).toBe("/data");
    expect(parseRoute("/nope")).toBe("/");
  });

  it("reads demo and group flags", () => {
    expect(parseFlags("?demo=1&group=observe")).toEqual({
      demo: true,
      group: "observe",
      fps: false,
    });
  });
});
