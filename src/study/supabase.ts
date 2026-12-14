import type { SessionRecord } from "../types";

export function supabaseConfig(): { url: string; key: string } | null {
  const url = import.meta.env.VITE_SUPABASE_URL?.replace(/\/$/, "");
  const key = import.meta.env.VITE_SUPABASE_ANON_KEY;
  if (!url || !key) return null;
  return { url, key };
}

async function rest<T>(
  path: string,
  init: RequestInit & { query?: string } = {}
): Promise<T> {
  const cfg = supabaseConfig();
  if (!cfg) throw new Error("Supabase no está configurado");
  const url = `${cfg.url}/rest/v1/${path}${init.query ? `?${init.query}` : ""}`;
  const res = await fetch(url, {
    ...init,
    headers: {
      apikey: cfg.key,
      Authorization: `Bearer ${cfg.key}`,
      "Content-Type": "application/json",
      Prefer: "return=representation",
      ...(init.headers ?? {}),
    },
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Supabase ${res.status}: ${text.slice(0, 180)}`);
  }
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

export async function uploadSession(session: SessionRecord): Promise<void> {
  if (!supabaseConfig()) return;
  await rest("sessions", {
    method: "POST",
    headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
    body: JSON.stringify({
      participant_code: session.participant_code,
      group_name: session.group,
      payload: session,
      updated_at: new Date().toISOString(),
    }),
  });
}

export async function fetchSession(code: string): Promise<SessionRecord | null> {
  if (!supabaseConfig()) return null;
  const rows = await rest<Array<{ payload: SessionRecord }>>("sessions", {
    method: "GET",
    query: `participant_code=eq.${encodeURIComponent(code)}&select=payload`,
  });
  return rows[0]?.payload ?? null;
}
