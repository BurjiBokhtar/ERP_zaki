import { createClient } from "@supabase/supabase-js";

const URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";

export const supabase = URL && KEY
  ? createClient(URL, KEY, {
      realtime: { params: { eventsPerSecond: 10 } },
      auth: { persistSession: false },
    })
  : null;

export const isConfigured = Boolean(URL && KEY);

if (typeof window !== "undefined") {
  if (!isConfigured) {
    console.warn("⚠️ Supabase not configured - using localStorage only");
  } else {
    console.log("✅ Supabase configured:", URL.slice(0, 40) + "...");
  }
}

// ── Generic helpers ───────────────────────────────────────────

export async function dbGetAll(table: string): Promise<any[]> {
  if (!supabase) return [];
  const { data, error } = await supabase.from(table).select("*");
  if (error) {
    console.error(`❌ db.getAll(${table}):`, error.message, error.code);
    return [];
  }
  return data ?? [];
}

export async function dbUpsert(table: string, id: string, payload: any): Promise<boolean> {
  if (!supabase) return false;
  const { error } = await supabase
    .from(table)
    .upsert(
      { id, data: payload, updated_at: new Date().toISOString() },
      { onConflict: "id" }
    );
  if (error) {
    console.error(`❌ db.upsert(${table}, ${id}):`, error.message, error.code);
    return false;
  }
  return true;
}

export async function dbInsert(table: string, payload: any): Promise<boolean> {
  if (!supabase) return false;
  // Use payload.id as the row id for upsert (ensures no duplicates)
  const id = payload.id ?? (Date.now().toString());
  const { error } = await supabase
    .from(table)
    .upsert(
      { id, data: payload, updated_at: new Date().toISOString() },
      { onConflict: "id" }
    );
  if (error) {
    console.error(`❌ db.insert(${table}, ${id}):`, error.message, error.code);
    return false;
  }
  return true;
}

export async function dbDelete(table: string, id: string): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase.from(table).delete().eq("id", id);
  if (error) console.error(`❌ db.delete(${table}, ${id}):`, error.message);
}

// ── Realtime subscription ─────────────────────────────────────
export function dbSubscribe(table: string, cb: () => void) {
  if (!supabase) return () => {};
  const channel = supabase
    .channel(`rt:${table}`)
    .on("postgres_changes", { event: "*", schema: "public", table }, cb)
    .subscribe();
  return () => channel.unsubscribe();
}
