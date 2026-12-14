import { GROUPS } from "../config";
import type { Group } from "../types";

export const ASSIGNMENT_KEY = "assignment-counter";

/** Round-robin Observe → Practice → Control. Existing codes keep their group. */
export function nextGroup(counter: number): Group {
  const i = ((counter % GROUPS.length) + GROUPS.length) % GROUPS.length;
  return GROUPS[i]!;
}

export function assignGroup(
  code: string,
  existing: Record<string, Group>,
  counter: number
): { group: Group; counter: number; existing: Record<string, Group> } {
  const known = existing[code];
  if (known) {
    return { group: known, counter, existing };
  }
  const group = nextGroup(counter);
  return {
    group,
    counter: counter + 1,
    existing: { ...existing, [code]: group },
  };
}
