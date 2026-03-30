import { createClient } from "@supabase/supabase-js";

const URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";

export const supabase = URL && KEY
  ? createClient(URL, KEY, { realtime: { params: { eventsPerSecond: 10 } } })
  : null;

export const isConfigured = Boolean(URL && KEY);

// ── Generic helpers ──────────────────────────────────────────

export async function dbGetAll(table: string): Promise<any[]> {
  if (!supabase) return [];
  const { data, error } = await supabase.from(table).select("*");
  if (error) { console.error(`db.getAll(${table}):`, error.message); return []; }
  return data ?? [];
}

export async function dbUpsert(table: string, id: string, payload: any): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase
    .from(table)
    .upsert({ id, data: payload, updated_at: new Date().toISOString() }, { onConflict: "id" });
  if (error) console.error(`db.upsert(${table}, ${id}):`, error.message);
}

export async function dbInsert(table: string, payload: any): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase.from(table).insert({ data: payload });
  if (error) console.error(`db.insert(${table}):`, error.message);
}

export async function dbDelete(table: string, id: string): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase.from(table).delete().eq("id", id);
  if (error) console.error(`db.delete(${table}, ${id}):`, error.message);
}

// ── Subscribe to realtime changes ────────────────────────────
export function dbSubscribe(table: string, cb: () => void) {
  if (!supabase) return () => {};
  const channel = supabase
    .channel(`rt:${table}`)
    .on("postgres_changes", { event: "*", schema: "public", table }, cb)
    .subscribe();
  return () => channel.unsubscribe();
}
