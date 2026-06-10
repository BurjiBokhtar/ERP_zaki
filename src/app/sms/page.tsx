"use client";
import React, { useState, useEffect } from "react";
import Navbar from "@/components/layout/Navbar";
import { useStore } from "@/lib/store";
import { useAuthStore } from "@/lib/authStore";
import { useLangStore } from "@/lib/langStore";
import { t as tr } from "@/lib/i18n";
import { exportToExcel } from "@/lib/exportExcel";
import { exportToPDF } from "@/lib/exportPdf";
import ExportButtons from "@/components/ExportButtons";

// ── Types ──────────────────────────────────────────────────
interface SmsConfig { apiKey: string; senderName: string; }
interface SmsRecord {
  id: string; date: string; phone: string; client: string;
  text: string; status: "ok" | "error" | "pending"; error?: string;
}
interface Template { id: string; name: string; text: string; }

const CONFIG_KEY   = "burji-sms-config-v2";
const HISTORY_KEY  = "burji-sms-history-v2";
const TEMPLATE_KEY = "burji-sms-templates-v2";

const loadJSON = (key: string, def: any) => {
  if (typeof window === "undefined") return def;
  try { return JSON.parse(localStorage.getItem(key) || "null") ?? def; }
  catch { return def; }
};
const saveJSON = (key: string, val: any) => {
  if (typeof window !== "undefined") localStorage.setItem(key, JSON.stringify(val));
};

const DEFAULT_TEMPLATES: Template[] = [
  { id: "t1", name: "Пардохт тасдиқ", text: "Муҳтарам {name}, пардохти {amount} TJS қабул гардид. Ташаккур!" },
  { id: "t2", name: "Ёдрас пардохт",  text: "Муҳтарам {name}, пардохти навбатии {monthly} TJS то {date}. Тамос: {phone}." },
  { id: "t3", name: "Шартнома тайёр", text: "Муҳтарам {name}, шартномаи хариди хонаи №{apt} тайёр аст. Офис: {phone}." },
  { id: "t4", name: "Ёдрас автоматӣ", text: "Муҳтарам {name}, пардохти моҳонаи хонаи №{apt} — {monthly} TJS. Офис: {phone}." },
];

// ── Format phone for payom.tj ────────────────────────────
// payom.tj typically wants: 992XXXXXXXXX (no +, no spaces)
// Returns +992XXXXXXXXX format for payom.tj API
function formatPhone(raw: string): string {
  if (!raw) return "";
  let p = raw.replace(/\D/g, "");
  if (p.startsWith("00")) p = p.slice(2);
  if (p.startsWith("0"))  p = "992" + p.slice(1);
  if (p.length === 9)     p = "992" + p;
  return "+" + p; // payom.tj requires +992XXXXXXXXX
}

// Returns display format: +992 XX XXX-XXXX
function displayPhone(raw: string): string {
  if (!raw) return "";
  const p = formatPhone(raw);
  if (p.length === 12 && p.startsWith("992")) {
    return `+992 ${p.slice(3,5)} ${p.slice(5,8)}-${p.slice(8,12)}`;
  }
  return raw.startsWith("+") ? raw : `+${p}`;
}

// ── Send SMS via payom.tj ─────────────────────────────────
async function sendSMS(
  phone: string, text: string, config: SmsConfig
): Promise<{ ok: boolean; error?: string; raw?: any }> {
  const formattedPhone = formatPhone(phone);
  // payom.tj API format (based on their endpoint)
  try {
    // Use Next.js API route as proxy (avoids CORS)
    const res = await fetch("/api/sms", {
      method:  "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        phone:  formattedPhone,
        text:   text,
        sender: config.senderName || "BurjiBohtar",
        apiKey: config.apiKey.trim(),
      }),
    });

    const raw = await res.json().catch(() => ({ status: res.status }));
    if (raw.ok) return { ok: true, raw };
    return {
      ok: false,
      error: raw?.error || raw?.data?.message || `HTTP ${res.status}`,
      raw,
    };
  } catch (e: any) {
    return { ok: false, error: e?.message || "Хатои шабака" };
  }
}

// ── Main Page ─────────────────────────────────────────────
export default function SmsPage() {
  const [mounted, setMounted]       = useState(false);
  const [tab, setTab]               = useState<"queue"|"history"|"templates"|"settings">("queue");
  const [config, setConfig]         = useState<SmsConfig>({ apiKey: "", senderName: "BurjiBohtar" });
  const [history, setHistory]       = useState<SmsRecord[]>([]);
  const [templates, setTemplates]   = useState<Template[]>(DEFAULT_TEMPLATES);
  const [sending, setSending]       = useState(false);
  const [selClients, setSelClients] = useState<Set<string>>(new Set());
  const [tmplId, setTmplId]         = useState("t1");
  const [customText, setCustomText] = useState("");
  const [useCustom, setUseCustom]   = useState(false);
  const [search, setSearch]         = useState("");
  const [filterStatus, setFilterStatus] = useState("all");

  // Config: apiKey saved
  const [cfgKey, setCfgKey]         = useState("");
  const [cfgSender, setCfgSender]   = useState("BurjiBohtar");

  useEffect(() => {
    useAuthStore.persist.rehydrate();
    useStore.persist.rehydrate();
    const st2 = useStore.getState(); if (!st2._dbLoaded && !st2._loading) { st2.loadFromDB(); }
    const cfg = loadJSON(CONFIG_KEY, { apiKey: "", senderName: "BurjiBohtar" });
    setConfig(cfg);
    setCfgKey(cfg.apiKey || "");
    setCfgSender(cfg.senderName || "BurjiBohtar");
    setHistory(loadJSON(HISTORY_KEY, []));
    setTemplates(loadJSON(TEMPLATE_KEY, DEFAULT_TEMPLATES));
    setMounted(true);
  }, []);

  const { isLoggedIn, hasAccess, currentUser } = useAuthStore();
  const { lang } = useLangStore();
  const { payments, contracts } = useStore();
  const allApts = Object.values(useStore.getState().aptsByProject || {}).flat() as any[];

  if (!mounted || !isLoggedIn) return null;
  if (!hasAccess("sms", "view")) return (
    <div className="min-h-screen bg-[#f7f7f5] flex flex-col items-center justify-center gap-3">
      <div className="text-4xl">🔒</div>
      <div className="text-[15px] font-semibold">Дастрасӣ маҳдуд</div>
    </div>
  );

  const canEdit = hasAccess("sms", "edit");

  // Clients with phone numbers
  const clients = allApts
    .filter((a: any) => a.client && a.clientPhone)
    .filter((a: any) => {
      if (!search) return true;
      return (
        a.client.toLowerCase().includes(search.toLowerCase()) ||
        a.clientPhone.includes(search)
      );
    });

  const selTemplate = templates.find(t => t.id === tmplId) || templates[0];

  const buildText = (apt: any, customTpl?: string): string => {
    const pays  = (payments[apt.id] || []);
    const paid  = pays.reduce((s: number, p: any) => s + p.sumTJS, 0);
    const cont  = contracts?.[apt.id];
    const total = cont?.totalTJS || (apt.area * apt.pricePerSqm) || 0;
    const debt  = Math.max(0, total - paid);
    const lastPay = pays.at(-1);
    const months = cont?.installmentMonths || 1;
    const monthly = cont ? Math.round((total - (total * (cont.downPaymentPct||30)/100)) / months) : 0;

    const base = customTpl ?? (useCustom ? customText : (selTemplate?.text || ""));
    return base
      .replace(/{name}/g,    apt.client || "")
      .replace(/{phone}/g,   "+992 37 888-66-66")
      .replace(/{apt}/g,     apt.number || "")
      .replace(/{amount}/g,  (lastPay?.sumTJS || 0).toLocaleString("ru"))
      .replace(/{debt}/g,    debt.toLocaleString("ru"))
      .replace(/{total}/g,   total.toLocaleString("ru"))
      .replace(/{monthly}/g, monthly.toLocaleString("ru"))
      .replace(/{date}/g,    new Date(Date.now() + 7*864e5).toLocaleDateString("ru"));
  };;

  const toggleClient = (id: string) => {
    setSelClients(prev => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  };

  // ── Auto reminder: group by phone, one SMS per client ──────
  const sendReminders = async () => {
    if (!config.apiKey) { alert("API ключро дар Танзимот ворид кунед"); setTab("settings"); return; }

    const todayDay = new Date().getDate();

    // Find apts with debt AND contract day in ±3 days
    const qualifying = clients.filter((apt: any) => {
      const cont = contracts?.[apt.id];
      if (!cont?.contractDate) return false;
      const contractDay = new Date(cont.contractDate).getDate();
      const diff = Math.abs(todayDay - contractDay);
      if (diff > 3 && diff < 28) return false;
      const paid = (payments[apt.id] || []).reduce((s: number, p: any) => s + p.sumTJS, 0);
      const total = cont.totalTJS || (apt.area * apt.pricePerSqm) || 0;
      return Math.max(0, total - paid) > 0;
    });

    if (qualifying.length === 0) {
      alert("Имрӯз (±3 рӯз) қарздорони навбатӣ ёфт нашуд");
      return;
    }

    // Group by phone → one SMS per phone number
    const byPhone: Record<string, any[]> = {};
    qualifying.forEach((apt: any) => {
      const phone = apt.clientPhone || "";
      if (!phone) return;
      if (!byPhone[phone]) byPhone[phone] = [];
      byPhone[phone].push(apt);
    });
    const groups = Object.entries(byPhone);

    // Preview
    const preview = groups.map(([phone, apts]) => {
      const aptNums = apts.map((a: any) => {
        const cont = contracts?.[a.id];
        const total = cont?.totalTJS || 0;
        const monthly = cont ? Math.round((total - total*(cont.downPaymentPct||30)/100) / (cont.installmentMonths||1)) : 0;
        return `кв.${a.number} — ${monthly.toLocaleString("ru")} TJS`;
      }).join(", ");
      return `${apts[0].client} (${displayPhone(phone)}): ${aptNums}`;
    }).join("\n");

    if (!window.confirm(`${groups.length} нафар мизоҷ (${qualifying.length} хона):\n\n${preview}\n\nSMS фиристода шавад?`)) return;

    setSending(true);
    const newRecs: SmsRecord[] = [];
    const reminderTpl = templates.find(t => t.id === "t4")?.text ||
      "Муҳтарам {name}, пардохти моҳонаи хонаи №{apt} — {monthly} TJS. Офис: {phone}.";

    for (const [phone, apts] of groups) {
      let text = "";
      if (apts.length === 1) {
        text = buildText(apts[0], reminderTpl);
      } else {
        const aptLines = apts.map((a: any) => {
          const cont = contracts?.[a.id];
          const total = cont?.totalTJS || 0;
          const monthly = cont ? Math.round((total - total*(cont.downPaymentPct||30)/100) / (cont.installmentMonths||1)) : 0;
          return `хона №${a.number}: ${monthly.toLocaleString("ru")} TJS`;
        }).join(", ");
        text = `Муҳтарам ${apts[0].client}, пардохти моҳона: ${aptLines}. Офис: +992 37 888-66-66.`;
      }
      const result = await sendSMS(phone, text, config);
      newRecs.push({
        id: `sms-${Date.now()}-${phone}`,
        date: new Date().toLocaleString("ru"),
        phone, client: apts[0].client, text,
        status: result.ok ? "ok" : "error",
        error: result.error,
      });
      await new Promise(r => setTimeout(r, 300));
    }

    const updated = [...newRecs, ...history].slice(0, 500);
    setHistory(updated); saveJSON(HISTORY_KEY, updated);
    setSending(false); setTab("history");
  };
  const sendAll = async () => {
    if (!config.apiKey) { alert("API ключро дар Танзимот ворид кунед"); setTab("settings"); return; }
    const targets = clients.filter((a: any) => selClients.has(a.id));
    if (!targets.length) { alert("Ягон мизоҷ интихоб нашудааст"); return; }
    if (!window.confirm(`${targets.length} нафар мизоҷ ба SMS фиристода мешавад?`)) return;

    setSending(true);
    const newRecs: SmsRecord[] = [];

    for (const apt of targets) {
      const text = buildText(apt);
      const result = await sendSMS(apt.clientPhone, text, config);
      const rec: SmsRecord = {
        id: `sms-${Date.now()}-${apt.id}`,
        date: new Date().toLocaleString("ru"),
        phone: apt.clientPhone,
        client: apt.client,
        text,
        status: result.ok ? "ok" : "error",
        error: result.error,
      };
      newRecs.push(rec);
      await new Promise(r => setTimeout(r, 300)); // rate limit
    }

    const updated = [...newRecs, ...history].slice(0, 500);
    setHistory(updated);
    saveJSON(HISTORY_KEY, updated);
    setSending(false);
    setSelClients(new Set());
    setTab("history");
  };

  const saveConfig = () => {
    const cfg = { apiKey: cfgKey.trim(), senderName: cfgSender.trim() || "BurjiBohtar" };
    setConfig(cfg);
    saveJSON(CONFIG_KEY, cfg);
    alert("✅ Танзимот сабт шуд");
  };

  const filteredHistory = history.filter(h =>
    (filterStatus === "all" || h.status === filterStatus) &&
    (!search || h.client.toLowerCase().includes(search.toLowerCase()) || h.phone.includes(search))
  );

  const exportHistoryExcel = () => {
    exportToExcel({
      sheetName: "SMS",
      headers: ["Сана", "Мизоҷ", "Телефон", "Матн", "Ҳолат", "Хато"],
      colWidths: [16, 22, 16, 45, 12, 25],
      rows: filteredHistory.map(h => [h.date, h.client, displayPhone(h.phone), h.text, h.status==="ok"?"Муваффақ":"Хатогӣ", h.error??""]),
    }, "sms-tarix.xlsx");
  };

  const exportHistoryPDF = () => {
    exportToPDF({
      title: `💬 Таърихи SMS`,
      subtitle: `Бо санаи чоп: ${new Date().toLocaleDateString("ru")} · Ҳамагӣ: ${filteredHistory.length}`,
      columns: [
        { label: "Сана" }, { label: "Мизоҷ" }, { label: "Телефон" }, { label: "Матн" }, { label: "Ҳолат", align: "right" },
      ],
      rows: filteredHistory.map(h => [h.date, h.client, displayPhone(h.phone), h.text, h.status==="ok"?"Муваффақ":"Хатогӣ"]),
      summary: [
        { label: "Муваффақ", value: String(okCount), color: "#16a34a" },
        { label: "Хатогӣ", value: String(errCount), color: "#dc2626" },
      ],
    });
  };

  const okCount   = history.filter(h => h.status === "ok").length;
  const errCount  = history.filter(h => h.status === "error").length;
  const weekCount = history.filter(h => {
    const d = new Date(h.date);
    return (Date.now() - d.getTime()) < 7*864e5;
  }).length;

  const inp = "w-full px-3 py-2 border border-gray-100 rounded-xl text-[12px] focus:outline-none focus:border-gray-300";
  const TABS = [
    ["queue",     "📤", tr("sms_tab_queue",lang)],
    ["history",   "📋", tr("sms_tab_history",lang)],
    ["templates", "✏️", tr("sms_tab_templates",lang)],
    ["settings",  "⚙️", tr("sms_tab_settings",lang)],
  ];

  return (
    <div className="min-h-screen bg-[#f7f7f5]">
      <Navbar/>
      <div className="max-w-4xl mx-auto px-4 py-5">

        {/* Header */}
        <div className="flex items-center justify-between mb-5 flex-wrap gap-3">
          <div>
            <h1 className="text-[18px] font-semibold">💬 {tr("page_title_sms",lang)}</h1>
            <p className="text-[12px] text-gray-400 mt-0.5">payom.tj · {config.senderName}</p>
          </div>
          <div className="flex gap-2">
            {!config.apiKey && (
              <div className="px-3 py-1.5 bg-amber-50 border border-amber-200 rounded-xl text-[11px] text-amber-700">
                ⚠️ API ключ танзим нашудааст
              </div>
            )}
          </div>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-3 gap-3 mb-5">
          {[
            { l: "Умумӣ фиристода", v: history.length, c: "text-gray-700" },
            { l: "Ин ҳафта",        v: weekCount,       c: "text-blue-600" },
            { l: "Хатогӣ",          v: errCount,        c: errCount>0?"text-red-500":"text-gray-400" },
          ].map(s => (
            <div key={s.l} className="bg-white border border-gray-100 rounded-2xl px-4 py-3">
              <div className="text-[10px] text-gray-400 mb-1">{s.l}</div>
              <div className={`text-[20px] font-bold ${s.c}`}>{s.v}</div>
            </div>
          ))}
        </div>

        {/* Tabs */}
        <div style={{display:"flex",justifyContent:"center",marginBottom:20}}>
          {TABS.map(([k,icon,l]) => (
            <button key={k} onClick={() => setTab(k as any)}
              className={`px-4 py-2 rounded-lg text-[12px] font-medium transition-all ${tab===k?"bg-white shadow-sm text-[#1a1a1a]":"text-gray-500 hover:text-gray-700"}`}>
              {icon} {l}
            </button>
          ))}
        </div>

        {/* ── QUEUE TAB ── */}
        {tab === "queue" && (
          <div className="space-y-4">
            {/* Template selector */}
            <div className="bg-white border border-gray-100 rounded-2xl p-4">
              <div className="text-[12px] font-semibold mb-3">1. Шаблон интихоб кунед</div>
              <div className="flex flex-col gap-2">
                {templates.map(t => (
                  <label key={t.id} className={`flex items-start gap-3 p-3 rounded-xl border cursor-pointer transition-all ${!useCustom&&tmplId===t.id?"border-[#1a1a1a] bg-gray-50":"border-gray-100 hover:border-gray-200"}`}>
                    <input type="radio" checked={!useCustom && tmplId===t.id}
                      onChange={() => { setTmplId(t.id); setUseCustom(false); }}
                      className="mt-0.5"/>
                    <div>
                      <div className="text-[12px] font-medium">{t.name}</div>
                      <div className="text-[11px] text-gray-400 mt-0.5">{t.text.slice(0,80)}...</div>
                    </div>
                  </label>
                ))}
                <label className={`flex items-start gap-3 p-3 rounded-xl border cursor-pointer transition-all ${useCustom?"border-[#1a1a1a] bg-gray-50":"border-gray-100 hover:border-gray-200"}`}>
                  <input type="radio" checked={useCustom} onChange={() => setUseCustom(true)} className="mt-0.5"/>
                  <div className="flex-1">
                    <div className="text-[12px] font-medium">Матни худсохта</div>
                    {useCustom && (
                      <textarea rows={3} className={inp+" mt-2 resize-none"}
                        value={customText} onChange={e=>setCustomText(e.target.value)}
                        placeholder="Матнро ворид кунед... {name} {amount} {debt} {apt} {date}"/>
                    )}
                  </div>
                </label>
              </div>
              <div className="mt-3 text-[10px] text-gray-400 bg-gray-50 rounded-lg px-3 py-2">
                Вожаҳо: <code>{"{name}"}</code> ном · <code>{"{amount}"}</code> охирин пардохт ·
                <code>{"{debt}"}</code> қарз · <code>{"{apt}"}</code> квартира · <code>{"{date}"}</code> сана
              </div>
            </div>

            {/* Client selector */}
            <div className="bg-white border border-gray-100 rounded-2xl overflow-hidden">
              <div className="flex items-center justify-between px-4 py-3 border-b border-gray-50">
                <div className="text-[12px] font-semibold">2. Мизоҷон интихоб кунед</div>
                <div className="flex gap-2">
                  <button onClick={() => setSelClients(new Set(clients.map((a:any)=>a.id)))}
                    className="text-[11px] text-blue-600 hover:underline">Ҳама</button>
                  <button onClick={() => setSelClients(new Set())}
                    className="text-[11px] text-gray-400 hover:underline">Тоза</button>
                </div>
              </div>
              <div className="px-4 py-3 border-b border-gray-50">
                <input className={inp} placeholder="🔍 Ҷустуҷӯ..." value={search}
                  onChange={e=>setSearch(e.target.value)}/>
              </div>
              <div className="max-h-72 overflow-y-auto">
                {clients.length === 0 && (
                  <div className="text-center py-8 text-gray-400 text-[13px]">
                    Мизоҷ бо рақами телефон ёфт нашуд
                  </div>
                )}
                {clients.map((apt: any) => {
                  const isSel = selClients.has(apt.id);
                  return (
                    <div key={apt.id} onClick={() => toggleClient(apt.id)}
                      className={`flex items-center gap-3 px-4 py-3 border-b border-gray-50 cursor-pointer transition-colors ${isSel?"bg-blue-50":"hover:bg-gray-50"}`}>
                      <div className={`w-4 h-4 rounded-md border-2 flex items-center justify-center flex-shrink-0 ${isSel?"bg-[#1a1a1a] border-[#1a1a1a]":"border-gray-300"}`}>
                        {isSel && <div className="text-white text-[8px] font-bold">✓</div>}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="text-[12px] font-medium">{apt.client}</div>
                        <div className="text-[11px] text-gray-400">{displayPhone(apt.clientPhone)} · кв.{apt.number}</div>
                      </div>
                      {isSel && (
                        <div className="text-[10px] text-gray-400 truncate max-w-[180px]">
                          {buildText(apt).slice(0,50)}...
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Send button */}
            {canEdit && (
              <div className="space-y-2">
                {/* Auto reminder button */}
                <button onClick={sendReminders} disabled={sending}
                  className="w-full py-3 bg-blue-600 text-white rounded-2xl text-[13px] font-semibold hover:bg-blue-700 disabled:opacity-40 disabled:cursor-not-allowed transition-all">
                  {sending ? "⏳ Фиристода истодааст..." : "🔔 Ёдрасномаи автоматӣ (±3 рӯз)"}
                </button>
                <div className="text-[10px] text-gray-400 text-center">
                  Ба онҳое ки имрӯз ±3 рӯз пардохти навбатӣ доранд ва қарздоранд
                </div>
                {/* Manual send button */}
                <button onClick={sendAll} disabled={sending || selClients.size===0}
                  className="w-full py-3 bg-[#1a1a1a] text-white rounded-2xl text-[13px] font-semibold hover:bg-gray-800 disabled:opacity-40 disabled:cursor-not-allowed transition-all">
                  {sending
                    ? "⏳ Фиристода истодааст..."
                    : `📤 Фиристодани дастӣ (${selClients.size} нафар)`
                  }
                </button>
              </div>
            )}
          </div>
        )}

        {/* ── HISTORY TAB ── */}
        {tab === "history" && (
          <div className="space-y-3">
            <div className="flex gap-2 flex-wrap">
              <input className={inp+" flex-1 min-w-[200px]"} placeholder="🔍 Ҷустуҷӯ..."
                value={search} onChange={e=>setSearch(e.target.value)}/>
              {["all","ok","error"].map(s => (
                <button key={s} onClick={() => setFilterStatus(s)}
                  className={`px-3 py-2 rounded-xl text-[11px] border transition-all ${filterStatus===s?"bg-[#1a1a1a] text-white border-transparent":"border-gray-100 text-gray-500 hover:border-gray-200"}`}>
                  {s==="all"?"Ҳама":s==="ok"?"✅ Муваффақ":"❌ Хатогӣ"}
                </button>
              ))}
              {history.length > 0 && (
                <button onClick={() => { if(window.confirm("Таърих тоза карда мешавад?")) { setHistory([]); saveJSON(HISTORY_KEY,[]); }}}
                  className="px-3 py-2 rounded-xl text-[11px] border border-red-100 text-red-400 hover:bg-red-50">
                  🗑 Тоза
                </button>
              )}
            </div>

            <div className="bg-white border border-gray-100 rounded-2xl overflow-hidden">
              <div className="px-4 py-3 border-b border-gray-50 flex items-center justify-between">
                <span className="text-[12px] font-semibold">
                  Таърихи фиристодашуда ({filteredHistory.length})
                </span>
                <div className="flex items-center gap-3">
                  <div className="flex gap-3 text-[11px]">
                    <span className="text-green-600">✅ {okCount}</span>
                    <span className="text-red-500">❌ {errCount}</span>
                  </div>
                  {filteredHistory.length>0 && <ExportButtons onPdf={exportHistoryPDF} onExcel={exportHistoryExcel}/>}
                </div>
              </div>
              {filteredHistory.length === 0 ? (
                <div className="text-center py-12 text-gray-400">
                  <div className="text-3xl mb-2">📭</div>
                  <div className="text-[13px]">Таърих холӣ аст</div>
                </div>
              ) : (
                <table className="w-full text-[12px]">
                  <thead>
                    <tr className="bg-gray-50 text-[10px] text-gray-400 uppercase">
                      <th className="text-left px-4 py-2.5">Сана</th>
                      <th className="text-left px-4 py-2.5">Мизоҷ</th>
                      <th className="text-left px-4 py-2.5">Телефон</th>
                      <th className="text-left px-4 py-2.5">Матн</th>
                      <th className="text-right px-4 py-2.5">Ҳолат</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredHistory.map((h,i) => (
                      <tr key={h.id} className={`border-b border-gray-50 ${i%2===1?"bg-gray-50/30":""}`}>
                        <td className="px-4 py-3 text-gray-400 whitespace-nowrap">{h.date}</td>
                        <td className="px-4 py-3 font-medium">{h.client}</td>
                        <td className="px-4 py-3 text-gray-500">{displayPhone(h.phone)}</td>
                        <td className="px-4 py-3 text-gray-500 max-w-[220px] truncate" title={h.text}>{h.text}</td>
                        <td className="px-4 py-3 text-right">
                          {h.status === "ok"
                            ? <span className="text-green-600 font-medium">✅ Муваффақ</span>
                            : <span className="text-red-500 font-medium" title={h.error}>❌ Хатогӣ</span>
                          }
                          {h.error && (
                            <div className="text-[9px] text-red-400 mt-0.5">{h.error.slice(0,40)}</div>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        )}

        {/* ── TEMPLATES TAB ── */}
        {tab === "templates" && (
          <div className="space-y-3">
            {templates.map((t,i) => (
              <div key={t.id} className="bg-white border border-gray-100 rounded-2xl p-4">
                <div className="flex items-center gap-2 mb-2">
                  <input className={inp+" flex-1"} value={t.name}
                    onChange={e => {
                      const updated = templates.map((x,j) => j===i ? {...x,name:e.target.value} : x);
                      setTemplates(updated); saveJSON(TEMPLATE_KEY, updated);
                    }}/>
                  {templates.length > 1 && (
                    <button onClick={() => {
                      const updated = templates.filter((_,j)=>j!==i);
                      setTemplates(updated); saveJSON(TEMPLATE_KEY,updated);
                    }} className="px-3 py-2 border border-red-100 text-red-400 rounded-xl text-[11px] hover:bg-red-50">✕</button>
                  )}
                </div>
                <textarea rows={3} className={inp+" resize-none"} value={t.text}
                  onChange={e => {
                    const updated = templates.map((x,j) => j===i ? {...x,text:e.target.value} : x);
                    setTemplates(updated); saveJSON(TEMPLATE_KEY,updated);
                  }}/>
                <div className="text-[10px] text-gray-400 mt-1">
                  {t.text.length} белгӣ · вожаҳо: {"{name} {amount} {debt} {apt} {date}"}
                </div>
              </div>
            ))}
            <button onClick={() => {
              const newT: Template = { id: `t${Date.now()}`, name: "Шаблони нав", text: "Муҳтарам {name}," };
              const updated = [...templates, newT];
              setTemplates(updated); saveJSON(TEMPLATE_KEY, updated);
            }} className="w-full py-2.5 border border-dashed border-gray-200 rounded-2xl text-[12px] text-gray-400 hover:border-gray-300 hover:text-gray-500">
              + Шаблони нав илова кардан
            </button>
          </div>
        )}

        {/* ── SETTINGS TAB ── */}
        {tab === "settings" && (
          <div className="bg-white border border-gray-100 rounded-2xl p-5 space-y-4">
            <div className="text-[13px] font-semibold">API — payom.tj</div>

            <div className="bg-gray-50 rounded-xl px-4 py-3 text-[11px] font-mono text-gray-500 space-y-1">
              <div>POST https://gateway.payom.tj/api/message</div>
              <div>Authorization: Bearer <span className="text-amber-600">API_KEY</span></div>
              <div className="text-[10px] text-gray-400 mt-1 font-sans">
                Рақами телефон: автоматӣ ба формати 992XXXXXXXXX табдил мешавад
              </div>
            </div>

            <div>
              <label className="text-[11px] text-gray-400 block mb-1">API Ключ (Bearer Token)*</label>
              <input type="password" className={inp} value={cfgKey}
                onChange={e=>setCfgKey(e.target.value)}
                placeholder="API ключро ворид кунед..."/>
            </div>

            <div>
              <label className="text-[11px] text-gray-400 block mb-1">senderName (имени отправителя)</label>
              <input className={inp} value={cfgSender} onChange={e=>setCfgSender(e.target.value)}
                placeholder="BurjiBohtar"/>
              <div className="text-[10px] text-gray-400 mt-1">
                Бояд дар payom.tj сабт шуда бошад
              </div>
            </div>

            <button onClick={saveConfig}
              className="w-full py-2.5 bg-[#1a1a1a] text-white rounded-xl text-[12px] font-semibold hover:bg-gray-800">
              💾 Сабт кардан
            </button>

            {/* Test SMS */}
            <div className="border-t border-gray-100 pt-4">
              <div className="text-[12px] font-medium mb-2">SMS озмоишӣ</div>
              <TestSMS config={{ apiKey: cfgKey, senderName: cfgSender }}/>
            </div>

            {/* Error help */}
            <div className="border-t border-gray-100 pt-4">
              <div className="text-[11px] font-medium text-gray-500 mb-2">Агар хатогӣ бошад:</div>
              <div className="space-y-1.5 text-[11px] text-gray-400">
                <div>• API ключро аз кабинети payom.tj нав гиред</div>
                <div>• senderName бояд дар payom.tj тасдиқ шуда бошад</div>
                <div>• Рақамро бо +992 ё 992 ворид кунед — худкор иваз мешавад</div>
                <div>• Ба payom.tj занг занед: барои тасдиқи senderName</div>
              </div>
            </div>
          </div>
        )}

      </div>
    </div>
  );
}

// ── Test SMS Component ────────────────────────────────────
function TestSMS({ config }: { config: SmsConfig }) {
  const [phone, setPhone]   = useState("");
  const [text, setText]     = useState("Тест SMS аз Бурҷи Бохтар");
  const [result, setResult] = useState<string>("");
  const [loading, setLoading] = useState(false);

  const inp = "w-full px-3 py-2 border border-gray-100 rounded-xl text-[12px]";

  const test = async () => {
    if (!config.apiKey) { setResult("❌ Аввал API ключро ворид кунед"); return; }
    if (!phone) { setResult("❌ Рақами телефонро ворид кунед"); return; }
    setLoading(true); setResult("");
    const res = await sendSMS(phone, text, config);
    setResult(res.ok
      ? `✅ Муваффақ фиристода шуд! (${formatPhone(phone)})`
      : `❌ Хатогӣ: ${res.error} | Raw: ${JSON.stringify(res.raw)}`
    );
    setLoading(false);
  };

  return (
    <div className="space-y-2">
      <input className={inp} value={phone} onChange={e=>setPhone(e.target.value)}
        placeholder="+992 90 XXX-XX-XX"/>
      <input className={inp} value={text} onChange={e=>setText(e.target.value)}/>
      <button onClick={test} disabled={loading}
        className="w-full py-2 border border-gray-200 rounded-xl text-[12px] hover:bg-gray-50 disabled:opacity-40">
        {loading ? "⏳ Фиристода истодааст..." : "📤 Тест фиристодан"}
      </button>
      {result && (
        <div className={`text-[11px] px-3 py-2 rounded-lg ${result.startsWith("✅")?"bg-green-50 text-green-700":"bg-red-50 text-red-600"}`}>
          {result}
        </div>
      )}
    </div>
  );
}
