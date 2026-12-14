import { STORAGE_PREFIX } from "../config";
import type { ExpertRecording, Group, SessionRecord } from "../types";

const SESSIONS = `${STORAGE_PREFIX}sessions`;
const ASSIGN = `${STORAGE_PREFIX}assignment-counter`;
const GROUPS = `${STORAGE_PREFIX}groups`;
const EXPERT = `${STORAGE_PREFIX}expert`;

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJson(key: string, value: unknown) {
  localStorage.setItem(key, JSON.stringify(value));
}

export function loadSessions(): Record<string, SessionRecord> {
  return readJson(SESSIONS, {});
}

export function saveSession(session: SessionRecord) {
  const all = loadSessions();
  all[session.participant_code] = session;
  writeJson(SESSIONS, all);
}

export function getSession(code: string): SessionRecord | undefined {
  return loadSessions()[code];
}

export function loadAssignmentState(): { counter: number; existing: Record<string, Group> } {
  return {
    counter: readJson(ASSIGN, 0),
    existing: readJson(GROUPS, {}),
  };
}

export function saveAssignmentState(counter: number, existing: Record<string, Group>) {
  writeJson(ASSIGN, counter);
  writeJson(GROUPS, existing);
}

export function loadExpert(): ExpertRecording | null {
  return readJson(EXPERT, null);
}

export function saveExpert(rec: ExpertRecording) {
  writeJson(EXPERT, rec);
}

export function allSessionsList(): SessionRecord[] {
  return Object.values(loadSessions()).sort((a, b) =>
    a.participant_code.localeCompare(b.participant_code)
  );
}

export function clearAllLocalData() {
  localStorage.removeItem(SESSIONS);
  localStorage.removeItem(ASSIGN);
  localStorage.removeItem(GROUPS);
  localStorage.removeItem(EXPERT);
}
