import { describe, expect, it } from "vitest";
import json from "../vercel.json";

describe("vercel.json", () => {
  it("sets xr-spatial-tracking for this origin", () => {
    const h = json.headers[0]?.headers.find((x) => x.key === "Permissions-Policy");
    expect(h?.value).toBe("xr-spatial-tracking=(self)");
  });

  it("rewrites SPA routes to index.html", () => {
    expect(json.rewrites.some((r) => r.destination === "/index.html")).toBe(true);
  });
});
