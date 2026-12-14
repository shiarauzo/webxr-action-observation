import type { Group } from "./types";

export const APP_NAME = "webxr-action-observation";
export const STORAGE_PREFIX = "xr-ao:";

/** 8 targets, always the same order. Local space of the task root, metres. */
export const TARGETS: ReadonlyArray<{ x: number; y: number; z: number }> = [
  { x: -0.12, y: 0.11, z: -0.05 },
  { x: 0.09, y: 0.13, z: 0.06 },
  { x: 0.15, y: 0.01, z: -0.07 },
  { x: 0.07, y: -0.11, z: 0.05 },
  { x: -0.09, y: -0.13, z: -0.04 },
  { x: -0.15, y: 0.0, z: 0.08 },
  { x: 0.01, y: 0.07, z: 0.11 },
  { x: 0.11, y: -0.05, z: -0.1 },
];

export const SEQUENCE = [0, 1, 2, 3, 4, 5, 6, 7] as const;

export const TARGET_RADIUS = 0.035;
export const CURSOR_RADIUS = 0.012;
export const VIEW_DISTANCE = 0.58;
export const VIEW_DROP = -0.1;
export const RAY_LENGTH = 0.22;

export const TRAINING_REPS = 8;
export const TEST_REPS = 4;
export const DEMO_TRAINING_REPS = 2;
export const DEMO_TEST_REPS = 1;

export const GROUPS: readonly Group[] = ["observe", "practice", "control"];

export const EXPERT_HZ = 72;
export const SAMPLE_HZ = 72;
export const MAX_SAMPLES_PER_MOVE = 220;
export const TRAIL_MAX = 240;
export const TRAIL_SAMPLE_M = 0.004;

/** Min-jerk expert: seconds per reach and dwell at the target. */
export const EXPERT_REACH_S = 0.55;
export const EXPERT_DWELL_S = 0.18;
export const EXPERT_START_S = 0.35;

export const HIT_GRACE = 1;

export function protocolCounts(demo: boolean) {
  return {
    trainingReps: demo ? DEMO_TRAINING_REPS : TRAINING_REPS,
    testReps: demo ? DEMO_TEST_REPS : TEST_REPS,
  };
}
