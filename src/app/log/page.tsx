"use client";
import { useState, useEffect } from "react";
import Navbar from "@/components/layout/Navbar";
import { useAuthStore } from "@/lib/authStore";

import { useStore } from "@/lib/store";

export default function LogPage() {
  const [search, setSearch] = useState("");
  const [modFilter, setModFilter] = useState("all");
  const [mounted, setMounted] = useState(false);
  useEffect(() => { useStore.persist.rehydrate();
    setMounted(true); }, []);
  const { logs, projects } = useStore();
  const { hasAccess , isLoggedIn } = useAuthStore();
  if (!mounted) return null;
  if (!isLoggedIn) { return null; }
  if (!hasAccess("log","view")) return (
    <div className="min-h-screen bg-[#f7f7f5] flex flex-col items-center justify-center gap-4">
      <div className="text-4xl">🔒</div>
      <div className="text-[15px] font-semibold">Дастрасӣ маҳдуд</div>
      <div className="text-[12px] text-gray-400">Журнал — дастрасӣ нест</div>
    </div>
  );

  const filtered = logs.filter(l => {
    const matchSearch = !search || l.action.toLowerCase().includes(search.toLowerCase()) || l.detail.toLowerCase().includes(search.toLowerCase()) || l.userName.toLowerCase().includes(search.toLowerCase());
    const matchMod = modFilter === "all" || l.module === modFilter;
    return matchSearch && matchMod;
  });

  const modules = ["all", "crm", "production", "warehouse", "finance", "tasks", "users", "auth"];
  const modLabels: Record<string, string> = { all:"Ҳама", crm:"Фурӯш", production:"Истеҳсол", warehouse:"Склад", finance:"Молия", tasks:"Вазифаҳо", users:"Корбарон", auth:"Вуруд" };

  return (
    <div className="min-h-screen bg-[#f7f7f5] pb-16 sm:pb-0">
      <Navbar />
      <div className="max-w-5xl mx-auto px-6 py-6">
        <div className="mb-5">
          <h1 className="text-[18px] font-semibold">Журнали амалиёт</h1>
          <p className="text-[12px] text-gray-400 mt-1">Ҳамаи тағйиротҳо сабт мешаванд · {logs.length} запис</p>
        </div>

        {/* Filters */}
        <div className="flex gap-3 mb-5">
          <input className="flex-1 px-4 py-2.5 border border-gray-200 rounded-xl text-[12px] bg-white"
            placeholder="Ҷустуҷӯ..." value={search} onChange={e => setSearch(e.target.value)} />
          <select className="px-3 py-2.5 border border-gray-200 rounded-xl text-[12px] bg-white"
            value={modFilter} onChange={e => setModFilter(e.target.value)}>
            {modules.map(m => <option key={m} value={m}>{modLabels[m]}</option>)}
          </select>
        </div>

        {/* Log list */}
        <div className="bg-white border border-gray-100 rounded-2xl overflow-hidden">
          {filtered.length === 0 && (
            <div className="text-center text-gray-400 text-[13px] py-12">Ягон амалиёт ёфт нашуд</div>
          )}
          {filtered.map((l, i) => (
            <div key={l.id} className={`flex items-start gap-4 px-5 py-3.5 ${i < filtered.length - 1 ? "border-b border-gray-50" : ""} hover:bg-gray-50 transition-colors`}>
              <div className="w-2 h-2 rounded-full mt-2 flex-shrink-0" style={{ background: l.color }} />
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2">
                  <span className="text-[12px] font-medium">{l.action}</span>
                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-gray-100 text-gray-400">{modLabels[l.module] ?? l.module}</span>
                </div>
                <div className="text-[11px] text-gray-400 mt-0.5 truncate">{l.detail}</div>
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-gray-100 text-gray-500 inline-block mt-1">{l.userName}</span>
              </div>
              <div className="text-[11px] text-gray-300 whitespace-nowrap flex-shrink-0">
                {new Date(l.timestamp).toLocaleDateString("ru", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" })}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
