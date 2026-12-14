export type Group = "observe" | "practice" | "control";
export type SessionDay = "day0" | "day1";
export type Phase =
  | "consent"
  | "code"
  | "instructions"
  | "ready"
  | "training"
  | "test"
  | "ssq"
  | "done";
export type InputMode = "desktop" | "webxr";
export type Route = "/" | "/day1" | "/researcher" | "/data";

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface Sample {
  t: number;
  x: number;
  y: number;
  z: number;
}

export interface PoseSample extends Sample {
  qx: number;
  qy: number;
  qz: number;
  qw: number;
}

export interface ExpertRecording {
  version: 1;
  source: "synthetic" | "researcher";
  hz: number;
  recordedAt: string;
  sequence: number[];
  targets: Vec3[];
  frames: PoseSample[];
  durationMs: number;
}

export interface TrialRow {
  participant_code: string;
  group: Group;
  day: SessionDay;
  phase: "training" | "test";
  sequence_rep: number;
  step: number;
  expected_target: number;
  selected_target: number;
  order_error: 0 | 1;
  hit: 0 | 1;
  movement_time_ms: number;
  endpoint_error: number;
  path_length: number;
  path_ratio: number;
  smoothness_jerk: number;
  start_x: number;
  start_y: number;
  start_z: number;
  end_x: number;
  end_y: number;
  end_z: number;
  target_x: number;
  target_y: number;
  target_z: number;
  input_mode: InputMode;
  timestamp: string;
}

export interface SsqAnswers {
  [itemId: string]: 0 | 1 | 2 | 3;
}

export interface SsqScores {
  nausea: number;
  oculomotor: number;
  disorientation: number;
  total: number;
}

export interface SessionRecord {
  participant_code: string;
  group: Group;
  consentAt: string;
  inputMode: InputMode;
  demo: boolean;
  day0?: {
    startedAt: string;
    finishedAt?: string;
    trainingReps: number;
    testReps: number;
    ssq?: SsqAnswers;
    ssqScores?: SsqScores;
  };
  day1?: {
    startedAt: string;
    finishedAt?: string;
    testReps: number;
    ssq?: SsqAnswers;
    ssqScores?: SsqScores;
  };
  trials: TrialRow[];
}

export interface MovementInput {
  start: Vec3;
  end: Vec3;
  target: Vec3;
  samples: Sample[];
  startedAt: number;
  endedAt: number;
  expectedTarget: number;
  selectedTarget: number;
  targetRadius: number;
}
