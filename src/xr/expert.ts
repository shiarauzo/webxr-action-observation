import {
  EXPERT_DWELL_S,
  EXPERT_HZ,
  EXPERT_REACH_S,
  EXPERT_START_S,
  SEQUENCE,
  TARGETS,
} from "../config";
import type { ExpertRecording, PoseSample, Vec3 } from "../types";

/** Flash & Hogan 1985 min-jerk interpolant, τ in [0, 1]. */
export function minJerk(tau: number): number {
  const t = Math.min(1, Math.max(0, tau));
  return 10 * t ** 3 - 15 * t ** 4 + 6 * t ** 5;
}

function lerp(a: Vec3, b: Vec3, t: number): Vec3 {
  return {
    x: a.x + (b.x - a.x) * t,
    y: a.y + (b.y - a.y) * t,
    z: a.z + (b.z - a.z) * t,
  };
}

function identityQuat() {
  return { qx: 0, qy: 0, qz: 0, qw: 1 };
}

/**
 * Synthetic expert in task-root local space. Not participant data.
 * Starts at a rest pose, then min-jerk reaches through the fixed 8-target sequence.
 */
export function makeSyntheticExpert(): ExpertRecording {
  const start: Vec3 = { x: 0, y: -0.18, z: 0.08 };
  const poses: Vec3[] = [start];
  for (const i of SEQUENCE) poses.push(TARGETS[i]!);

  const frames: PoseSample[] = [];
  const dt = 1000 / EXPERT_HZ;
  let t = 0;
  const q = identityQuat();

  const push = (p: Vec3) => {
    frames.push({ t: Math.round(t), x: p.x, y: p.y, z: p.z, ...q });
  };

  for (let i = 0; i < EXPERT_START_S * EXPERT_HZ; i += 1) {
    push(start);
    t += dt;
  }

  for (let s = 0; s < poses.length - 1; s += 1) {
    const a = poses[s]!;
    const b = poses[s + 1]!;
    const n = Math.max(2, Math.round(EXPERT_REACH_S * EXPERT_HZ));
    for (let i = 1; i <= n; i += 1) {
      push(lerp(a, b, minJerk(i / n)));
      t += dt;
    }
    const dwell = Math.round(EXPERT_DWELL_S * EXPERT_HZ);
    for (let i = 0; i < dwell; i += 1) {
      push(b);
      t += dt;
    }
  }

  return {
    version: 1,
    source: "synthetic",
    hz: EXPERT_HZ,
    recordedAt: "synthetic",
    sequence: [...SEQUENCE],
    targets: TARGETS.map((p) => ({ ...p })),
    frames,
    durationMs: Math.round(t),
  };
}

export function poseAt(rec: ExpertRecording, timeMs: number): PoseSample {
  const frames = rec.frames;
  if (!frames.length) {
    return { t: 0, x: 0, y: 0, z: 0, qx: 0, qy: 0, qz: 0, qw: 1 };
  }
  const t = ((timeMs % rec.durationMs) + rec.durationMs) % rec.durationMs;
  let lo = 0;
  let hi = frames.length - 1;
  while (lo < hi) {
    const mid = Math.floor((lo + hi) / 2);
    if (frames[mid]!.t < t) lo = mid + 1;
    else hi = mid;
  }
  const b = frames[lo]!;
  const a = frames[Math.max(0, lo - 1)]!;
  if (b.t === a.t) return b;
  const u = Math.min(1, Math.max(0, (t - a.t) / (b.t - a.t)));
  return {
    t,
    x: a.x + (b.x - a.x) * u,
    y: a.y + (b.y - a.y) * u,
    z: a.z + (b.z - a.z) * u,
    qx: a.qx + (b.qx - a.qx) * u,
    qy: a.qy + (b.qy - a.qy) * u,
    qz: a.qz + (b.qz - a.qz) * u,
    qw: a.qw + (b.qw - a.qw) * u,
  };
}

export function stepAtTime(rec: ExpertRecording, timeMs: number): number {
  const t = ((timeMs % rec.durationMs) + rec.durationMs) % rec.durationMs;
  const startMs = EXPERT_START_S * 1000;
  if (t < startMs) return 0;
  const per = (EXPERT_REACH_S + EXPERT_DWELL_S) * 1000;
  const idx = Math.floor((t - startMs) / per);
  return Math.min(SEQUENCE.length - 1, Math.max(0, idx));
}
