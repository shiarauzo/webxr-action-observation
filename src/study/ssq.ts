import type { SsqAnswers, SsqScores } from "../types";

export interface SsqItem {
  id: string;
  label: string;
  subscale: "nausea" | "oculomotor" | "disorientation";
}

/** Kennedy et al. SSQ, 16 items, Spanish (Lima). Scale 0 none … 3 severe. */
export const SSQ_ITEMS: readonly SsqItem[] = [
  { id: "general", label: "Malestar general", subscale: "nausea" },
  { id: "fatigue", label: "Cansancio", subscale: "oculomotor" },
  { id: "headache", label: "Dolor de cabeza", subscale: "oculomotor" },
  { id: "eyestrain", label: "Molestia en los ojos", subscale: "oculomotor" },
  { id: "focus", label: "Dificultad para enfocar", subscale: "oculomotor" },
  { id: "saliva", label: "Más saliva de lo usual", subscale: "nausea" },
  { id: "sweating", label: "Sudor", subscale: "nausea" },
  { id: "nausea", label: "Náuseas", subscale: "nausea" },
  { id: "concentrate", label: "Dificultad para concentrarte", subscale: "oculomotor" },
  { id: "fullhead", label: "Cabeza pesada", subscale: "disorientation" },
  { id: "blurred", label: "Vista borrosa", subscale: "oculomotor" },
  { id: "dizzy_open", label: "Mareo con los ojos abiertos", subscale: "disorientation" },
  { id: "dizzy_closed", label: "Mareo con los ojos cerrados", subscale: "disorientation" },
  { id: "vertigo", label: "Vértigo", subscale: "disorientation" },
  { id: "stomach", label: "Estómago revuelto", subscale: "nausea" },
  { id: "burp", label: "Eructos", subscale: "nausea" },
];

const NAUSEA_IDS = new Set(["general", "saliva", "sweating", "nausea", "stomach", "burp"]);
const OCULO_IDS = new Set(["general", "fatigue", "headache", "eyestrain", "focus", "concentrate", "blurred"]);
const DIS_IDS = new Set(["focus", "nausea", "fullhead", "blurred", "dizzy_open", "dizzy_closed", "vertigo"]);

export const SSQ_SCALE = [
  { value: 0, label: "Nada" },
  { value: 1, label: "Leve" },
  { value: 2, label: "Moderado" },
  { value: 3, label: "Fuerte" },
] as const;

export function scoreSsq(answers: SsqAnswers): SsqScores {
  const sum = (ids: Set<string>) =>
    [...ids].reduce((s, id) => s + (answers[id] ?? 0), 0);
  const n = sum(NAUSEA_IDS) * 9.54;
  const o = sum(OCULO_IDS) * 7.58;
  const d = sum(DIS_IDS) * 13.92;
  return {
    nausea: round1(n),
    oculomotor: round1(o),
    disorientation: round1(d),
    total: round1(n + o + d),
  };
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

export function emptySsq(): SsqAnswers {
  const out: SsqAnswers = {};
  for (const item of SSQ_ITEMS) out[item.id] = 0;
  return out;
}
