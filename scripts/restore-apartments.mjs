// One-off data-repair script: rebuilds the `apartments` table rows from each
// project's `aptLayout`, and marks apartments "sold" (with client/contract
// info) where a matching contract already exists — so existing payments and
// contracts keep pointing at valid apartment rows.
//
// Run once: node scripts/restore-apartments.mjs
// Safe to re-run (upsert on id).

import { createClient } from "@supabase/supabase-js";
import { readFileSync } from "fs";
import { fileURLToPath } from "url";
import { dirname, join } from "path";

const __dirname = dirname(fileURLToPath(import.meta.url));

function loadEnvLocal() {
  const raw = readFileSync(join(__dirname, "..", ".env.local"), "utf8");
  const env = {};
  for (const line of raw.split("\n")) {
    const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (m) env[m[1]] = m[2].trim();
  }
  return env;
}

const env = loadEnvLocal();
const URL = env.NEXT_PUBLIC_SUPABASE_URL;
const KEY = env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
if (!URL || !KEY) throw new Error("Missing Supabase URL/KEY in .env.local");

const supabase = createClient(URL, KEY);

function buildApts(project) {
  const layout = project.aptLayout;
  if (!layout || layout.length === 0) return [];
  const sorted = [...layout].sort(
    (a, b) => (a.block ?? 1) - (b.block ?? 1) || a.floor - b.floor || (a.section ?? 1) - (b.section ?? 1)
  );
  let num = 1;
  return sorted.map((cell) => ({
    id: `${project.id}-${cell.floor}-${cell.block}-${cell.section}`,
    projectId: project.id,
    number: num++,
    floor: cell.floor,
    section: cell.section,
    block: cell.block,
    area: cell.area,
    rooms: cell.rooms,
    pricePerSqm: cell.pricePerSqm ?? project.pricePerSqm,
    status: "free",
    contractCurrency: "TJS",
    previousOwners: [],
  }));
}

async function main() {
  const { data: projectRows, error: projErr } = await supabase.from("projects").select("*");
  if (projErr) throw projErr;
  const { data: contractRows, error: contractErr } = await supabase.from("contracts").select("*");
  if (contractErr) throw contractErr;
  const { data: existingApts, error: aptErr } = await supabase.from("apartments").select("id");
  if (aptErr) throw aptErr;

  const existingIds = new Set((existingApts ?? []).map((r) => r.id));
  const contractsByAptId = new Map((contractRows ?? []).map((r) => [r.id, r.data]));

  let totalGenerated = 0;
  let totalSold = 0;
  let totalSkippedExisting = 0;

  for (const row of projectRows ?? []) {
    const project = row.data;
    const apts = buildApts(project);
    if (apts.length === 0) {
      console.log(`Project ${project.id} (${project.name}): no aptLayout, skipped`);
      continue;
    }

    const toUpsert = [];
    for (const apt of apts) {
      if (existingIds.has(apt.id)) {
        totalSkippedExisting++;
        continue; // never overwrite an apartment row that already exists
      }
      const contract = contractsByAptId.get(apt.id);
      if (contract) {
        apt.status = "sold";
        apt.client = contract.clientName;
        apt.clientPhone = contract.clientPhone;
        apt.clientPassport = contract.clientPassport;
        apt.clientAddress = contract.clientAddress;
        apt.contractId = contract.id;
        apt.contractDate = contract.contractDate;
        totalSold++;
      }
      toUpsert.push({ id: apt.id, data: apt, updated_at: new Date().toISOString() });
    }

    totalGenerated += toUpsert.length;
    if (toUpsert.length === 0) {
      console.log(`Project ${project.id} (${project.name}): all ${apts.length} apartments already exist, nothing to do`);
      continue;
    }

    const { error: upsertErr } = await supabase.from("apartments").upsert(toUpsert, { onConflict: "id" });
    if (upsertErr) throw upsertErr;
    console.log(`Project ${project.id} (${project.name}): inserted ${toUpsert.length} apartments (${apts.length} total in layout)`);
  }

  console.log(`\nDone. Generated/inserted: ${totalGenerated}, marked sold: ${totalSold}, already existed (skipped): ${totalSkippedExisting}`);
}

main().catch((e) => {
  console.error("FAILED:", e);
  process.exit(1);
});
