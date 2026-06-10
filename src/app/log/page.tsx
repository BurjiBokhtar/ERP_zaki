"use client";
import React, { useState, useEffect } from "react";
import Navbar from "@/components/layout/Navbar";
import { useAuthStore } from "@/lib/authStore";
import { useLangStore } from "@/lib/langStore";
import { t as tr } from "@/lib/i18n";
import { useStore } from "@/lib/store";
import { exportToExcel } from "@/lib/exportExcel";
import { exportToPDF } from "@/lib/exportPdf";
import ExportButtons from "@/components/ExportButtons";

const MOD_LABELS: Record<string,string> = {
  all:"Ҳама", crm:"Фурӯш", production:"Истеҳсол",
  warehouse:"Склад", finance:"Молия", tasks:"Вазифаҳо",
  users:"Корбарон", auth:"Вуруд",
};
const MOD_COLORS: Record<string,string> = {
  crm:"#22c55e", production:"#f59e0b", warehouse:"#3b82f6",
  finance:"#8b5cf6", tasks:"#f97316", users:"#ec4899", auth:"#94a3b8",
};

export default function LogPage() {
  const [search,   setSearch]   = useState("");
  const [modFilter,setModFilter]= useState("all");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo,   setDateTo]   = useState("");
  const [mounted,  setMounted]  = useState(false);

  useEffect(()=>{
    useStore.persist.rehydrate();
    useAuthStore.persist.rehydrate();
    setMounted(true);
    // Грузим данные из Supabase в фоне
    const st = useStore.getState();
    if (!st._dbLoaded && !st._loading) { st.loadFromDB(); }
  },[]);

  const { logs } = useStore();
  const { hasAccess, isLoggedIn } = useAuthStore();
  const { lang } = useLangStore();

  if(!mounted||!isLoggedIn) return null;
  if(!hasAccess("log","view")) return (
    <div className="min-h-screen bg-[#f7f7f5] flex flex-col items-center justify-center gap-4">
      <div className="text-4xl">🔒</div>
      <div className="text-[15px] font-semibold">Дастрасӣ маҳдуд</div>
    </div>
  );

  const filtered = logs.filter(l => {
    if(modFilter!=="all" && l.module!==modFilter) return false;
    if(dateFrom && l.timestamp < dateFrom) return false;
    if(dateTo   && l.timestamp > dateTo+"T23:59:59") return false;
    if(search){
      const s=search.toLowerCase();
      return (l.action||"").toLowerCase().includes(s)||
             (l.detail||"").toLowerCase().includes(s)||
             (l.userName||"").toLowerCase().includes(s);
    }
    return true;
  });

  const exportLogs = () => {
    exportToExcel({
      sheetName:"Журнал",
      headers:["Сана","Вақт","Модул","Амалиёт","Тафсилот","Корманд"],
      colWidths:[12,8,12,20,35,18],
      rows: filtered.map(l=>{
        const d = new Date(l.timestamp);
        return[
          d.toLocaleDateString("ru"),
          d.toLocaleTimeString("ru",{hour:"2-digit",minute:"2-digit"}),
          MOD_LABELS[l.module]??l.module,
          l.action, l.detail||"", l.userName||"",
        ];
      }),
    },"jurnal.xlsx");
  };

  const exportLogsPDF = () => {
    exportToPDF({
      title: `📋 ${tr("page_title_log",lang)}`,
      subtitle: `Бо санаи чоп: ${new Date().toLocaleDateString("ru")} · Ҳамагӣ амалиёт: ${filtered.length}`,
      columns: [
        { label:"Сана" }, { label:"Вақт" }, { label:"Модул" }, { label:"Амалиёт" }, { label:"Тафсилот" }, { label:"Корманд" },
      ],
      rows: filtered.map(l=>{
        const d = new Date(l.timestamp);
        return[
          d.toLocaleDateString("ru"),
          d.toLocaleTimeString("ru",{hour:"2-digit",minute:"2-digit"}),
          MOD_LABELS[l.module]??l.module,
          l.action, l.detail||"", l.userName||"",
        ];
      }),
    });
  };

  return(
    <div className="min-h-screen bg-[#f7f7f5]">
      <Navbar/>
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-6">

        {/* Header */}
        <div className="flex items-center justify-between mb-5 flex-wrap gap-3">
          <div>
            <h1 className="text-[18px] font-semibold">{tr("page_title_log",lang)}</h1>
            <p className="text-[12px] text-gray-400 mt-0.5">
              {filtered.length} из {logs.length} амалиёт
            </p>
          </div>
          <ExportButtons onPdf={exportLogsPDF} onExcel={exportLogs}/>
        </div>

        {/* Filters */}
        <div className="bg-white border border-gray-100 rounded-2xl p-4 mb-4 space-y-3">
          <div className="flex gap-2 flex-wrap">
            {Object.entries(MOD_LABELS).map(([k,v])=>(
              <button key={k} onClick={()=>setModFilter(k)}
                className={`px-3 py-1.5 rounded-xl text-[11px] font-medium border transition-all ${modFilter===k?"bg-[#1a1a1a] text-white border-transparent":"bg-white border-gray-100 text-gray-500 hover:border-gray-200"}`}>
                {v}
              </button>
            ))}
          </div>
          <div className="flex gap-2 flex-wrap">
            <input className="flex-1 min-w-[180px] px-3 py-2 border border-gray-100 rounded-xl text-[12px]"
              placeholder="🔍 Ҷустуҷӯ..." value={search} onChange={e=>setSearch(e.target.value)}/>
            <input type="date" className="px-3 py-2 border border-gray-100 rounded-xl text-[12px]"
              value={dateFrom} onChange={e=>setDateFrom(e.target.value)} title="Аз"/>
            <input type="date" className="px-3 py-2 border border-gray-100 rounded-xl text-[12px]"
              value={dateTo} onChange={e=>setDateTo(e.target.value)} title="То"/>
            {(search||dateFrom||dateTo||modFilter!=="all")&&(
              <button onClick={()=>{setSearch("");setDateFrom("");setDateTo("");setModFilter("all");}}
                className="px-3 py-2 border border-gray-100 rounded-xl text-[12px] text-gray-400 hover:bg-gray-50">
                Тоза
              </button>
            )}
          </div>
        </div>

        {/* Log list */}
        <div className="bg-white border border-gray-100 rounded-2xl overflow-hidden">
          {filtered.length===0 && (
            <div className="text-center py-16 text-gray-400">
              <div className="text-4xl mb-3">📋</div>
              <div className="text-[14px]">Амалиёт ёфт нашуд</div>
              <div className="text-[12px] mt-1">
                {logs.length===0
                  ? "Ҳанӯз ягон амалиёт сабт нашудааст. Лоиҳа, контракт ё пардохт илова кунед."
                  : "Филтрро тағйир диҳед"}
              </div>
            </div>
          )}
          {filtered.map((l,i)=>{
            const color = MOD_COLORS[l.module]??"#94a3b8";
            const d = new Date(l.timestamp);
            const timeStr = isNaN(d.getTime()) ? l.timestamp||"" :
              d.toLocaleDateString("ru",{day:"numeric",month:"short"}) + " " +
              d.toLocaleTimeString("ru",{hour:"2-digit",minute:"2-digit"});
            return(
              <div key={l.id||i}
                className={`flex items-start gap-3 px-5 py-3 ${i<filtered.length-1?"border-b border-gray-50":""} hover:bg-gray-50 transition-colors`}>
                {/* Color dot */}
                <div className="w-2 h-2 rounded-full mt-2 flex-shrink-0" style={{background:color}}/>
                {/* Module badge */}
                <div className="w-16 flex-shrink-0 mt-0.5">
                  <span className="text-[9px] px-1.5 py-0.5 rounded-md font-medium"
                    style={{background:color+"20",color}}>
                    {MOD_LABELS[l.module]??l.module}
                  </span>
                </div>
                {/* Content */}
                <div className="flex-1 min-w-0">
                  <div className="text-[12px] font-medium">{l.action}</div>
                  {l.detail && <div className="text-[11px] text-gray-400 mt-0.5 truncate">{l.detail}</div>}
                  {l.userName && (
                    <span className="text-[10px] text-gray-400 mt-0.5 inline-block">
                      👤 {l.userName}
                    </span>
                  )}
                </div>
                {/* Time */}
                <div className="text-[10px] text-gray-300 whitespace-nowrap flex-shrink-0 mt-0.5">{timeStr}</div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
