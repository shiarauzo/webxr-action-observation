import type { MovementInput, TrialRow, Vec3 } from "../types";

export function dist(a: Vec3, b: Vec3): number {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  const dz = a.z - b.z;
  return Math.hypot(dx, dy, dz);
}

export function pathLength(samples: Vec3[]): number {
  let len = 0;
  for (let i = 1; i < samples.length; i += 1) {
    const prev = samples[i - 1];
    const cur = samples[i];
    if (!prev || !cur) continue;
    len += dist(prev, cur);
  }
  return len;
}

/** Path ratio: travelled / straight-line. 1 is perfectly straight. */
export function pathRatio(samples: Vec3[], start: Vec3, end: Vec3): number {
  const travelled = pathLength([start, ...samples, end]);
  const straight = dist(start, end);
  if (straight < 1e-6) return travelled < 1e-6 ? 1 : Number.POSITIVE_INFINITY;
  return travelled / straight;
}

/**
 * Dimensionless jerk: sqrt(0.5 * ∫jerk² dt * T⁵ / L²).
 * Lower is smoother. Uses 3D position samples with timestamps in ms (`t`).
 */
export function dimensionlessJerk(
  samples: Array<Vec3 & { t?: number }>,
  durationMs: number,
  length: number
): number {
  if (samples.length < 5 || durationMs < 16 || length < 1e-6) return 0;
  const times: number[] = [];
  for (let i = 0; i < samples.length; i += 1) {
    const s = samples[i];
    if (!s) continue;
    times.push(typeof s.t === "number" ? s.t : (i / (samples.length - 1)) * durationMs);
  }
  const vx: number[] = [];
  const vy: number[] = [];
  const vz: number[] = [];
  for (let i = 1; i < samples.length; i += 1) {
    const dt = (times[i]! - times[i - 1]!) / 1000;
    if (dt <= 1e-6) {
      vx.push(0);
      vy.push(0);
      vz.push(0);
      continue;
    }
    vx.push((samples[i]!.x - samples[i - 1]!.x) / dt);
    vy.push((samples[i]!.y - samples[i - 1]!.y) / dt);
    vz.push((samples[i]!.z - samples[i - 1]!.z) / dt);
  }
  const ax: number[] = [];
  const ay: number[] = [];
  const az: number[] = [];
  for (let i = 1; i < vx.length; i += 1) {
    const dt = (times[i + 1]! - times[i]!) / 1000;
    if (dt <= 1e-6) {
      ax.push(0);
      ay.push(0);
      az.push(0);
      continue;
    }
    ax.push((vx[i]! - vx[i - 1]!) / dt);
    ay.push((vy[i]! - vy[i - 1]!) / dt);
    az.push((vz[i]! - vz[i - 1]!) / dt);
  }
  const jx: number[] = [];
  const jy: number[] = [];
  const jz: number[] = [];
  for (let i = 1; i < ax.length; i += 1) {
    const dt = (times[i + 2]! - times[i + 1]!) / 1000;
    if (dt <= 1e-6) {
      jx.push(0);
      jy.push(0);
      jz.push(0);
      continue;
    }
    jx.push((ax[i]! - ax[i - 1]!) / dt);
    jy.push((ay[i]! - ay[i - 1]!) / dt);
    jz.push((az[i]! - az[i - 1]!) / dt);
  }
  let acc = 0;
  for (let i = 0; i < jx.length; i += 1) {
    const dt = (times[i + 3]! - times[i + 2]!) / 1000;
    const j2 = jx[i]! ** 2 + jy[i]! ** 2 + jz[i]! ** 2;
    acc += j2 * Math.max(dt, 0);
  }
  const T = durationMs / 1000;
  const value = Math.sqrt(Math.max(0, 0.5 * acc * T ** 5) / length ** 2);
  return Number.isFinite(value) ? value : 0;
}

export function orderError(expected: number, selected: number): 0 | 1 {
  return expected === selected ? 0 : 1;
}

export function scoreMovement(input: MovementInput): {
  order_error: 0 | 1;
  hit: 0 | 1;
  movement_time_ms: number;
  endpoint_error: number;
  path_length: number;
  path_ratio: number;
  smoothness_jerk: number;
} {
  const mt = Math.max(0, input.endedAt - input.startedAt);
  const endpoint = dist(input.end, input.target);
  const samples = input.samples;
  const length = pathLength([input.start, ...samples, input.end]);
  const ratio = pathRatio(samples, input.start, input.end);
  const jerk = dimensionlessJerk(
    [{ ...input.start, t: 0 }, ...samples.map((s) => ({ ...s, t: s.t - input.startedAt })), { ...input.end, t: mt }],
    mt,
    length
  );
  return {
    order_error: orderError(input.expectedTarget, input.selectedTarget),
    hit: endpoint <= input.targetRadius * 1.0001 ? 1 : 0,
    movement_time_ms: Math.round(mt),
    endpoint_error: round(endpoint, 5),
    path_length: round(length, 5),
    path_ratio: round(Number.isFinite(ratio) ? ratio : 0, 4),
    smoothness_jerk: round(jerk, 4),
  };
}

export function sequenceErrorCount(expected: number[], produced: number[]): number {
  const n = Math.max(expected.length, produced.length);
  let errors = 0;
  for (let i = 0; i < n; i += 1) {
    if (expected[i] !== produced[i]) errors += 1;
  }
  return errors;
}

export function nearestTarget(
  point: Vec3,
  targets: readonly Vec3[],
  radius: number
): number {
  let best = -1;
  let bestD = Infinity;
  for (let i = 0; i < targets.length; i += 1) {
    const d = dist(point, targets[i]!);
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  }
  return bestD <= radius ? best : -1;
}

export function round(n: number, d = 4): number {
  if (!Number.isFinite(n)) return 0;
  const f = 10 ** d;
  return Math.round(n * f) / f;
}

export function whatHowMeans(rows: TrialRow[]): { what: number; how: HowMeans } {
  if (!rows.length) {
    return {
      what: 0,
      how: { movement_time_ms: 0, endpoint_error: 0, path_ratio: 0, smoothness_jerk: 0 },
    };
  }
  const n = rows.length;
  return {
    what: rows.reduce((s, r) => s + r.order_error, 0) / n,
    how: {
      movement_time_ms: rows.reduce((s, r) => s + r.movement_time_ms, 0) / n,
      endpoint_error: rows.reduce((s, r) => s + r.endpoint_error, 0) / n,
      path_ratio: rows.reduce((s, r) => s + r.path_ratio, 0) / n,
      smoothness_jerk: rows.reduce((s, r) => s + r.smoothness_jerk, 0) / n,
    },
  };
}

export interface HowMeans {
  movement_time_ms: number;
  endpoint_error: number;
  path_ratio: number;
  smoothness_jerk: number;
}
