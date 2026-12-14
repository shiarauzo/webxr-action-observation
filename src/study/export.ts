import type { SessionRecord, TrialRow } from "../types";

export const TRIAL_COLUMNS: (keyof TrialRow)[] = [
  "participant_code",
  "group",
  "day",
  "phase",
  "sequence_rep",
  "step",
  "expected_target",
  "selected_target",
  "order_error",
  "hit",
  "movement_time_ms",
  "endpoint_error",
  "path_length",
  "path_ratio",
  "smoothness_jerk",
  "start_x",
  "start_y",
  "start_z",
  "end_x",
  "end_y",
  "end_z",
  "target_x",
  "target_y",
  "target_z",
  "input_mode",
  "timestamp",
];

export function csvEscape(value: unknown): string {
  const s = value == null ? "" : String(value);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function trialsToCsv(trials: TrialRow[]): string {
  const lines = [TRIAL_COLUMNS.join(",")];
  for (const row of trials) {
    lines.push(TRIAL_COLUMNS.map((c) => csvEscape(row[c])).join(","));
  }
  return lines.join("\n");
}

export function sessionsToCsv(sessions: SessionRecord[]): string {
  return trialsToCsv(sessions.flatMap((s) => s.trials));
}

export function sessionPayload(session: SessionRecord) {
  return {
    ...session,
    csv: trialsToCsv(session.trials),
  };
}

export function ssqToCsv(sessions: SessionRecord[]): string {
  const cols = [
    "participant_code",
    "group",
    "day",
    "nausea",
    "oculomotor",
    "disorientation",
    "total",
  ];
  const lines = [cols.join(",")];
  for (const s of sessions) {
    if (s.day0?.ssqScores) {
      const sc = s.day0.ssqScores;
      lines.push(
        [s.participant_code, s.group, "day0", sc.nausea, sc.oculomotor, sc.disorientation, sc.total]
          .map(csvEscape)
          .join(",")
      );
    }
    if (s.day1?.ssqScores) {
      const sc = s.day1.ssqScores;
      lines.push(
        [s.participant_code, s.group, "day1", sc.nausea, sc.oculomotor, sc.disorientation, sc.total]
          .map(csvEscape)
          .join(",")
      );
    }
  }
  return lines.join("\n");
}

export function downloadText(filename: string, text: string, mime: string) {
  const blob = new Blob([text], { type: mime });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  URL.revokeObjectURL(a.href);
}
