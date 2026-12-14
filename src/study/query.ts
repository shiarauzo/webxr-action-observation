export function parseFlags(search = typeof location !== "undefined" ? location.search : ""): {
  demo: boolean;
  group: "observe" | "practice" | "control" | null;
  fps: boolean;
} {
  const q = new URLSearchParams(search);
  const g = q.get("group");
  return {
    demo: q.has("demo") || q.get("demo") === "1",
    group: g === "observe" || g === "practice" || g === "control" ? g : null,
    fps: q.has("fps"),
  };
}

export function parseRoute(pathname: string): "/" | "/day1" | "/researcher" | "/data" {
  const p = pathname.replace(/\/$/, "") || "/";
  if (p === "/day1") return "/day1";
  if (p === "/researcher") return "/researcher";
  if (p === "/data") return "/data";
  return "/";
}
