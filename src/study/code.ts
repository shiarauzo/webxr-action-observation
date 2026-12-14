const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

export function randomCode(bytes?: Uint8Array): string {
  const src = bytes ?? crypto.getRandomValues(new Uint8Array(6));
  let out = "";
  for (let i = 0; i < 6; i += 1) {
    out += ALPHABET[src[i]! % ALPHABET.length];
  }
  return out;
}

export function normalizeCode(raw: string): string {
  return raw.trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
}

export function isValidCode(raw: string): boolean {
  const code = normalizeCode(raw);
  return code.length === 6 && [...code].every((c) => ALPHABET.includes(c) || "01ILO".includes(c));
}
