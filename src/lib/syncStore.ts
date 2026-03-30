// ═══════════════════════════════════════════════════════
// Синхронизация Zustand Store ↔ Supabase
// Все данные автоматически сохраняются в базу
// и получаются при загрузке страницы
// ═══════════════════════════════════════════════════════
"use client";
import { supabase, dbUpsert as upsertRow, dbInsert as insertRow, dbDelete as deleteRow, dbSubscribe as subscribeToTable } from "./supabase";

// ── Загрузить все данные из Supabase в store ────────────
export async function loadFromSupabase(set: any) {
  try {
    const [
      { data: projects },
      { data: apartments },
      { data: payments },
      { data: contracts },
      { data: stock },
      { data: stockMovements },
      { data: batches },
      { data: financeTx },
      { data: employees },
      { data: salaryPayments },
      { data: invoices },
      { data: suppliers },
      { data: taxRecords },
      { data: users },
    ] = await Promise.all([
      supabase.from("projects").select("data").order("id"),
      supabase.from("apartments").select("data, project_id"),
      supabase.from("payments").select("data").order("created_at"),
      supabase.from("contracts").select("apt_id, data"),
      supabase.from("stock").select("data"),
      supabase.from("stock_movements").select("data").order("created_at", {ascending:false}).limit(500),
      supabase.from("batches").select("data").order("updated_at", {ascending:false}),
      supabase.from("finance_tx").select("data").order("created_at", {ascending:false}).limit(1000),
      supabase.from("employees").select("data"),
      supabase.from("salary_payments").select("data"),
      supabase.from("invoices").select("data"),
      supabase.from("suppliers").select("data"),
      supabase.from("tax_records").select("data"),
      supabase.from("users").select("data"),
    ]);

    // Build aptsByProject map
    const aptsByProject: Record<number, any[]> = {};
    (apartments ?? []).forEach((row: any) => {
      const apt = row.data;
      if (!aptsByProject[apt.projectId]) aptsByProject[apt.projectId] = [];
      aptsByProject[apt.projectId].push(apt);
    });

    // Build payments map
    const paymentsMap: Record<string, any[]> = {};
    (payments ?? []).forEach((row: any) => {
      const p = row.data;
      if (!paymentsMap[p.aptId]) paymentsMap[p.aptId] = [];
      paymentsMap[p.aptId].push(p);
    });

    // Build contracts map
    const contractsMap: Record<string, any> = {};
    (contracts ?? []).forEach((row: any) => { contractsMap[row.apt_id] = row.data; });

    set({
      projects:       (projects??[]).map((r:any) => r.data),
      aptsByProject,
      payments:       paymentsMap,
      contracts:      contractsMap,
      stock:          (stock??[]).map((r:any) => r.data),
      stockMovements: (stockMovements??[]).map((r:any) => r.data),
      batches:        (batches??[]).map((r:any) => r.data),
      financeTx:      (financeTx??[]).map((r:any) => r.data),
      employees:      (employees??[]).map((r:any) => r.data),
      salaryPayments: (salaryPayments??[]).map((r:any) => r.data),
      invoices:       (invoices??[]).map((r:any) => r.data),
      suppliers:      (suppliers??[]).map((r:any) => r.data),
      taxRecords:     (taxRecords??[]).map((r:any) => r.data),
      users:          (users??[]).map((r:any) => r.data),
      _dbLoaded:      true,
    });

    console.log("✅ Данные загружены из Supabase");
  } catch (err) {
    console.error("❌ Ошибка загрузки из Supabase:", err);
  }
}

// ── Сохранить проект ────────────────────────────────────
export const syncProject = (p: any) =>
  upsertRow("projects", String(p.id), p);

// ── Сохранить квартиру ──────────────────────────────────
export const syncApt = (apt: any) =>
  upsertRow("apartments", apt.id, apt);

// ── Сохранить пардохт ───────────────────────────────────
export const syncPayment = (pay: any) =>
  upsertRow("payments", `${pay.aptId}-${pay.id}`, pay);

export const deletePaymentDB = (aptId: string, payId: number) =>
  deleteRow("payments", `${aptId}-${payId}`);

// ── Сохранить шартнома ──────────────────────────────────
export async function syncContract(contract: any) {
  const { error } = await supabase.from("contracts")
    .upsert({ apt_id: contract.aptId, data: contract, updated_at: new Date().toISOString() });
  if (error) console.error("syncContract:", error);
}

// ── Сохранить мол (склад) ───────────────────────────────
export const syncStock = (item: any) =>
  upsertRow("stock", item.id, item);

export const deleteStockDB = (id: string) =>
  deleteRow("stock", id);

// ── Сохранить движение склада ───────────────────────────
export const syncStockMovement = (mv: any) =>
  insertRow("stock_movements", mv);

// ── Сохранить дархост ───────────────────────────────────
export const syncBatch = (batch: any) =>
  upsertRow("batches", batch.id, batch);

// ── Сохранить финанс транзакция ─────────────────────────
export const syncTx = (tx: any) =>
  upsertRow("finance_tx", tx.id, tx);

export const deleteTxDB = (id: string) =>
  deleteRow("finance_tx", id);

// ── Сохранить корманд ───────────────────────────────────
export const syncEmployee = (e: any) =>
  upsertRow("employees", e.id, e);

export const deleteEmployeeDB = (id: string) =>
  deleteRow("employees", id);

// ── Маош ────────────────────────────────────────────────
export const syncSalaryPayment = (p: any) =>
  upsertRow("salary_payments", p.id, p);

// ── Счёт-фактура ────────────────────────────────────────
export const syncInvoice = (inv: any) =>
  upsertRow("invoices", inv.id, inv);

export const deleteInvoiceDB = (id: string) =>
  deleteRow("invoices", id);

// ── Таъминкор ───────────────────────────────────────────
export const syncSupplier = (s: any) =>
  upsertRow("suppliers", s.id, s);

export const deleteSupplierDB = (id: string) =>
  deleteRow("suppliers", id);

// ── Андоз ───────────────────────────────────────────────
export const syncTaxRecord = (t: any) =>
  upsertRow("tax_records", t.id, t);

// ── Корбар ──────────────────────────────────────────────
export const syncUser = (u: any) =>
  upsertRow("users", u.id, u);

// ── Подписка на real-time обновления ───────────────────
export function setupRealtimeSync(reloadCallback: () => void) {
  const tables = ["projects","apartments","payments","stock","batches","finance_tx"];
  const channels = tables.map(t => subscribeToTable(t, reloadCallback)) as any[];
  return () => channels.forEach(ch => { if(ch && typeof ch.unsubscribe === "function") ch.unsubscribe(); });
}
