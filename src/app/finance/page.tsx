"use client";
import React, { useState, useEffect, useRef } from "react";
import Navbar from "@/components/layout/Navbar";
import { useStore } from "@/lib/store";
import { useAuthStore } from "@/lib/authStore";
import { exportToExcel } from "@/lib/exportExcel";
import { today } from "@/lib/utils";
import { useLangStore } from "@/lib/langStore";
import { t as tr } from "@/lib/i18n";
import type { TxCategory } from "@/types";

// ── Helpers ──────────────────────────────────────────────────
const fmtM = (n:number) => n>=1e6?(n/1e6).toFixed(2)+" М TJS":n>=1000?(n/1000).toFixed(1)+" К TJS":n.toLocaleString("ru")+" TJS";
const fmtDate = (d:string) => d ? new Date(d).toLocaleDateString("ru",{day:"2-digit",month:"2-digit",year:"2-digit"}) : "—";
const fmtShort = (n:number) => { const a=Math.abs(n),s=n<0?"−":""; return a>=1e6?s+(a/1e6).toFixed(2)+" М":a>=1e3?s+(a/1e3).toFixed(1)+" К":s+Math.round(a).toLocaleString("ru"); };

// ── Count-up animation helpers (mirrors CRM page pattern) ─────
function useCntUp(target:number, active:boolean, dur=900){
  const [v,setV]=useState(0);
  const raf=useRef<number>();
  useEffect(()=>{
    if(!active){ setV(0); return; }
    const start=performance.now();
    const from=0;
    const tick=(now:number)=>{
      const p=Math.min((now-start)/dur,1);
      const eased=1-Math.pow(1-p,3);
      setV(from+(target-from)*eased);
      if(p<1) raf.current=requestAnimationFrame(tick);
    };
    raf.current=requestAnimationFrame(tick);
    return ()=>{ if(raf.current) cancelAnimationFrame(raf.current); };
  },[target,active,dur]);
  return v;
}
function FinAnimNum({value,active,fmt,style}:{value:number,active:boolean,fmt:(n:number)=>string,style?:React.CSSProperties}){
  const v=useCntUp(value,active);
  return <span style={{...style,opacity:active?1:0,animation:active?"crm-num-in .5s ease both":"none",display:"inline-block"}}>{fmt(v)}</span>;
}
// ── Mini sparkline (trend) ────────────────────────────────────
function Sparkline({data,color,active}:{data:number[],color:string,active:boolean}){
  const max=Math.max(...data,1);
  const n=data.length;
  const pts=data.map((v,i)=>`${n>1?(i/(n-1))*100:50},${28-(v/max)*24-2}`).join(" ");
  const fillPts=`0,30 ${pts} 100,30`;
  return (
    <svg viewBox="0 0 100 30" width="68" height="30" preserveAspectRatio="none" style={{overflow:"visible"}}>
      <polygon points={fillPts} fill={color} opacity={.12}/>
      <polyline points={pts} fill="none" stroke={color} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"
        style={{strokeDasharray:240,strokeDashoffset:active?0:240,transition:"stroke-dashoffset 1.1s cubic-bezier(.2,.8,.25,1)"}}/>
    </svg>
  );
}

// ── Base categories ───────────────────────────────────────────
const BASE_CATS: Record<string,{label:string;type:"income"|"expense"|"both";color:string}> = {
  sales:        { label:"Фурӯши хона",          type:"income",  color:"#22c55e" },
  production:   { label:"Истеҳсолот",            type:"income",  color:"#f59e0b" },
  Stock:        { label:"Саҳмгузорон",           type:"income",  color:"#f59e0b" },
  investors:    { label:"Маблағи сармоягузорон",  type:"income",  color:"#10b981" },
  concrete:     { label:"Фурӯши бетон",          type:"income",  color:"#64748b" },
  loan_in:      { label:"Қарз аз шаҳрвандон",   type:"income",  color:"#8b5cf6" },
  rental:       { label:"Аз ҳисоби иҷора",       type:"income",  color:"#06b6d4" },
  other_income: { label:"Даромади иловагӣ",      type:"income",  color:"#a3e635" },
  purchase:     { label:"Харид (Анбор)",          type:"expense", color:"#3b82f6" },
  materials:    { label:"Ашёи хом",              type:"expense", color:"#6366f1" },
  salaries:     { label:"Маош",                  type:"expense", color:"#8b5cf6" },
  transport:    { label:"Нақлиёт",               type:"expense", color:"#f97316" },
  utilities:    { label:"Коммуналӣ",             type:"expense", color:"#06b6d4" },
  admin:        { label:"Идора",                 type:"expense", color:"#94a3b8" },
  agent:        { label:"Таъминотчиён",          type:"expense", color:"#ec4899" },
  other:        { label:"Дигар",                 type:"both",    color:"#e2e8f0" },
};

// ── Custom cats ───────────────────────────────────────────────
const CUSTOM_KEY = "burji-custom-cats-v2";
const loadCats = () => { try { const l=localStorage.getItem(CUSTOM_KEY); return l?JSON.parse(l):{}; } catch { return {}; } };
const saveCats = (d:any) => {
  try {
    localStorage.setItem(CUSTOM_KEY, JSON.stringify(d));
    import("@/lib/supabase").then(({ dbUpsert }) => { dbUpsert("settings","custom-cats",{cats:d}); }).catch(()=>{});
  } catch {}
};

// ── Custom objects ────────────────────────────────────────────
const OBJ_KEY = "burji-custom-objects-v1";
const loadObjs = ():string[] => { try{ return JSON.parse(localStorage.getItem(OBJ_KEY)||"[]"); }catch{ return []; } };
const saveObjs = (d:string[]) => { try{ localStorage.setItem(OBJ_KEY,JSON.stringify(d)); }catch{} };

const TABS = [
  ["ledger",   "📒", "fin_tab_ledger"],
  ["cashflow", "💵", "fin_tab_cashflow"],
  ["debts",    "⏳", "fin_tab_debts"],
  ["agents",   "🚚", "fin_tab_agents"],
  ["salary",   "👥", "fin_tab_salary"],
  ["invoices", "🧾", "fin_tab_invoices"],
  ["taxes",    "🏛", "fin_tab_taxes"],
  ["settings", "⚙️", "fin_tab_settings"],
];

export default function FinancePage() {
  const [tab,        setTab]       = useState("ledger");
  const [mounted,    setMounted]   = useState(false);
  const [customCats, setCustomCats]= useState<Record<string,any>>({});
  const [customObjs, setCustomObjs]= useState<string[]>([]);
  const [showAdd,    setShowAdd]   = useState(false);
  const [kpiActive,  setKpiActive] = useState(false);
  const [period,     setPeriod]    = useState<"today"|"month"|"year"|"all">("today");
  const [curView,    setCurView]   = useState<"TJS"|"USD">("TJS");
  const [objSearch,  setObjSearch] = useState("");
  const [reportProj, setReportProj] = useState("all");
  const [reportCat,  setReportCat]  = useState("all");
  const [reportFrom, setReportFrom] = useState("");
  const [reportTo,   setReportTo]   = useState("");

  useEffect(()=>{
    const t=setTimeout(()=>setKpiActive(true),150);
    return ()=>clearTimeout(t);
  },[]);

  useEffect(()=>{
    setMounted(true);
    useAuthStore.persist.rehydrate();
    useStore.persist.rehydrate();
    setCustomCats(loadCats());
    setCustomObjs(loadObjs());

    // Load custom cats from Supabase
    import("@/lib/supabase").then(({ dbGetAll }) => {
      dbGetAll("settings").then((rows:any[]) => {
        const row = rows.find((r:any)=>r.id==="custom-cats"||r.data?.cats);
        if (row?.data?.cats && Object.keys(row.data.cats).length>0) {
          setCustomCats(row.data.cats);
          localStorage.setItem(CUSTOM_KEY, JSON.stringify(row.data.cats));
        }
      }).catch(()=>{});
    }).catch(()=>{});

    // Загрузка авансов агентов из Supabase через store
    const s = useStore.getState() as any;
    if (s.loadAgentAdvances) s.loadAgentAdvances();
  },[]);

  const {
    financeTx, addTx, deleteTx, usdRate,
    employees, salaryPayments, addEmployee, updateEmployee, deleteEmployee,
    generateMonthlySalaries, paySalary, updateSalaryPayment,
    invoices, addInvoice, updateInvoice, payInvoice, deleteInvoice,
    taxRecords, addTaxRecord, payTax,
    initialBalance, setInitialBalance,
    projects, suppliers, stock, stockMovements, addStockIn,
    getApts, payments, contracts,
    agentAdvances,       // авансы из Supabase через store
    addAgentAdvance,     // сохраняет в Supabase с правильной обёрткой {id,data}
  } = useStore();

  const { currentUser, hasAccess, isLoggedIn } = useAuthStore();
  const { lang } = useLangStore();

  const finAllowedPids = currentUser?.allowedProjects;
  const financeOnlyOwn = currentUser?.financeOnlyOwnProjects;
  const visibleFinanceTx = (finAllowedPids&&finAllowedPids.length>0&&financeOnlyOwn)
    ? financeTx.filter((t:any)=>!t.projectId||finAllowedPids.includes(t.projectId))
    : financeTx;

  if(!mounted||!isLoggedIn) return null;

  const canEdit = hasAccess("finance","edit");
  const isAdmin = hasAccess("finance","admin")||currentUser?.role==="admin";

  const ALL_CATS = { ...BASE_CATS, ...customCats };
  const ALL_OBJS = [
    ...projects.filter((p:any)=>p.status==="active").map((p:any)=>({id:String(p.id),label:p.name})),
    ...customObjs.map(o=>({id:o,label:o})),
  ];

  // Расходы агентов — ищем по agentId, category=agent, или createdBy совпадает с именем агента
  const {users:_authUsers} = useAuthStore.getState();
  const agentUserIds = _authUsers.filter((u:any)=>u.role==="agent").map((u:any)=>u.id);
  const agentNames = employees
    .filter((e:any)=>e.isActive!==false)
    .map((e:any)=>e.name);
  const agentExp = visibleFinanceTx.filter((t:any)=>
    t.type==="expense" && (
      t.category==="agent" ||
      t.agentId ||
      agentNames.includes(t.createdBy)
    )
  );

  const allIncome   = visibleFinanceTx.filter((t:any)=>t.type==="income") .reduce((a:number,t:any)=>a+t.amountTJS,0);
  const allExpense  = visibleFinanceTx.filter((t:any)=>t.type==="expense").reduce((a:number,t:any)=>a+t.amountTJS,0);
  const agentTotal  = agentExp.reduce((s:number,t:any)=>s+(t.amountTJS||0),0);
  const totalBalance= (initialBalance?.cash??0)+(initialBalance?.card??0)+allIncome-allExpense;
  // Per-currency USD
  const incUSD  = visibleFinanceTx.filter((t:any)=>t.type==="income"  && t.currency==="USD").reduce((a:number,t:any)=>a+t.amount,0);
  const expUSD  = visibleFinanceTx.filter((t:any)=>t.type==="expense" && t.currency==="USD").reduce((a:number,t:any)=>a+t.amount,0);
  const balUSD  = incUSD - expUSD;
  const fmtU=(n:number)=>{const a=Math.abs(n),s=n<0?"−$":"$";return a>=1e6?s+(a/1e6).toFixed(2)+" М":a>=1e3?s+(a/1e3).toFixed(1)+" К":s+Math.round(a).toLocaleString("ru");}

  // ── Period filter (Сегодня / Месяц / Год / Всё время) ─────
  const todayStr = today();
  const ymToday  = todayStr.slice(0,7);
  const yToday   = todayStr.slice(0,4);
  const periodLabel = period==="today"?"Имрӯз":period==="month"?"Ин моҳ":period==="year"?"Ин сол":"Ҳамаи вақт";
  const prevLabel   = period==="today"?"ба рӯзи гузашта":period==="month"?"ба моҳи гузашта":period==="year"?"ба соли гузашта":"";
  const inCurPeriod=(d:string)=>{
    if(!d) return false;
    if(period==="today") return d===todayStr;
    if(period==="month") return d.slice(0,7)===ymToday;
    if(period==="year")  return d.slice(0,4)===yToday;
    return true;
  };
  const inPrevPeriod=(d:string)=>{
    if(!d) return false;
    if(period==="today"){ const dt=new Date(todayStr); dt.setDate(dt.getDate()-1); return d===dt.toISOString().slice(0,10); }
    if(period==="month"){ const [yy,mm]=ymToday.split("-").map(Number); const pm=mm===1?12:mm-1; const py=mm===1?yy-1:yy; return d.slice(0,7)===`${py}-${String(pm).padStart(2,"0")}`; }
    if(period==="year")  return d.slice(0,4)===String(Number(yToday)-1);
    return false;
  };
  const periodTx = visibleFinanceTx.filter((t:any)=>inCurPeriod(t.date));
  const prevTx   = visibleFinanceTx.filter((t:any)=>inPrevPeriod(t.date));
  const pInc  = periodTx.filter((t:any)=>t.type==="income") .reduce((a:number,t:any)=>a+t.amountTJS,0);
  const pExp  = periodTx.filter((t:any)=>t.type==="expense").reduce((a:number,t:any)=>a+t.amountTJS,0);
  const pIncCnt = periodTx.filter((t:any)=>t.type==="income").length;
  const pExpCnt = periodTx.filter((t:any)=>t.type==="expense").length;
  const pIncUSD = periodTx.filter((t:any)=>t.type==="income"  && t.currency==="USD").reduce((a:number,t:any)=>a+t.amount,0);
  const pExpUSD = periodTx.filter((t:any)=>t.type==="expense" && t.currency==="USD").reduce((a:number,t:any)=>a+t.amount,0);
  const pNet  = pInc-pExp;
  const prevInc = prevTx.filter((t:any)=>t.type==="income") .reduce((a:number,t:any)=>a+t.amountTJS,0);
  const prevExp = prevTx.filter((t:any)=>t.type==="expense").reduce((a:number,t:any)=>a+t.amountTJS,0);
  const prevNet = prevInc-prevExp;
  const changePct = (period!=="all" && prevNet!==0) ? Math.round((pNet-prevNet)/Math.abs(prevNet)*100) : null;

  // last 6 months trend buckets (for sparklines)
  const trendMonths = Array.from({length:6},(_,i)=>{
    const d=new Date(todayStr); d.setMonth(d.getMonth()-(5-i));
    const key=d.toISOString().slice(0,7);
    const inc=visibleFinanceTx.filter((t:any)=>t.type==="income" &&t.date?.startsWith(key)).reduce((s:number,t:any)=>s+t.amountTJS,0);
    const exp=visibleFinanceTx.filter((t:any)=>t.type==="expense"&&t.date?.startsWith(key)).reduce((s:number,t:any)=>s+t.amountTJS,0);
    return {key,inc,exp};
  });

  // ── Debts: Нам должны (debtors) / Мы должны (creditors) ───
  const owedToUs = (()=>{
    let total=0;
    (projects||[]).filter((p:any)=>!p.status||p.status==="active").forEach((proj:any)=>{
      const apts=getApts?.(proj.id)||[];
      apts.filter((a:any)=>a.status==="sold"||a.status==="res").forEach((a:any)=>{
        const contract=contracts?.[a.id];
        const totalC=contract?.totalTJS||a.area*(a.pricePerSqm||0);
        const paid=(payments?.[a.id]||[]).reduce((s:number,p:any)=>s+p.sumTJS,0);
        const debt=totalC-paid;
        if(debt>100) total+=debt;
      });
    });
    return total;
  })();
  const weOwe = (stockMovements||[]).filter((m:any)=>m.type==="in"&&m.paymentStatus==="debt").reduce((s:number,m:any)=>s+(m.totalCost||0),0);
  const netDebt = owedToUs - weOwe;

  // ── Custom report filters (object / category / date range) ──
  const reportHasFilter = reportProj!=="all" || reportCat!=="all" || !!reportFrom || !!reportTo;
  const reportTx = reportHasFilter
    ? visibleFinanceTx.filter((t:any)=>{
        if(reportProj!=="all" && String(t.projectId)!==reportProj) return false;
        if(reportCat!=="all" && t.category!==reportCat) return false;
        if(reportFrom && t.date < reportFrom) return false;
        if(reportTo && t.date > reportTo) return false;
        return true;
      })
    : periodTx;
  const reportInc = reportTx.filter((t:any)=>t.type==="income") .reduce((a:number,t:any)=>a+t.amountTJS,0);
  const reportExp = reportTx.filter((t:any)=>t.type==="expense").reduce((a:number,t:any)=>a+t.amountTJS,0);
  const reportLabel = (()=>{
    if(!reportHasFilter) return periodLabel;
    const parts:string[]=[];
    parts.push(reportFrom||reportTo ? `${reportFrom||"…"} – ${reportTo||"…"}` : periodLabel);
    if(reportProj!=="all"){ const p=projects.find((x:any)=>String(x.id)===reportProj); if(p) parts.push(p.name); }
    if(reportCat!=="all"){ const c=ALL_CATS[reportCat]; if(c) parts.push(c.label); }
    return parts.join(" · ");
  })();

  // ── Period report export (PDF / Excel) ────────────────────
  const exportReportExcel = () => {
    exportToExcel({
      sheetName:"Ҳисобот",
      headers:["Сана","Навъ","Категория","Тавсиф","Объект","Маблағ TJS","Кӣ"],
      colWidths:[12,10,16,28,18,14,16],
      rows: reportTx.map((t:any)=>{
        const p = projects.find((x:any)=>x.id===t.projectId);
        const cat = ALL_CATS[t.category];
        return [t.date, t.type==="income"?"Даромад":"Харҷ", cat?.label??t.category, t.description??"", p?.name??"", t.type==="income"?t.amountTJS:-t.amountTJS, t.createdBy??""];
      }),
    }, `hisobot-${period}.xlsx`);
  };

  const exportReportPDF = () => {
    const iframe=document.createElement("iframe");
    iframe.style.cssText="position:fixed;top:-9999px;left:-9999px;width:0;height:0;border:0;";
    document.body.appendChild(iframe);
    const doc=iframe.contentWindow?.document; if(!doc) return;
    const rowsHtml = reportTx.map((t:any)=>{
      const p = projects.find((x:any)=>x.id===t.projectId);
      const cat = ALL_CATS[t.category];
      const sum = t.type==="income" ? t.amountTJS : -t.amountTJS;
      return `<tr><td>${t.date}</td><td>${t.type==="income"?"Даромад":"Харҷ"}</td><td>${cat?.label??t.category}</td><td>${t.description??""}</td><td>${p?.name??"-"}</td><td style="text-align:right;color:${sum<0?"#dc2626":"#15803d"}">${sum.toLocaleString("ru")}</td><td>${t.createdBy??""}</td></tr>`;
    }).join("");
    doc.write(`<!DOCTYPE html><html><head><meta charset="utf-8"><title>Ҳисоботи молиявӣ</title><style>
      @page{size:A4 landscape;margin:10mm}
      body{font-family:Arial,sans-serif;font-size:11px;color:#1a1a1a}
      h1{font-size:16px;margin:0 0 4px}
      p{font-size:11px;color:#64748b;margin:0 0 14px}
      table{width:100%;border-collapse:collapse}
      th,td{border:1px solid #e2e8f0;padding:5px 8px;text-align:left}
      th{background:#f1f5f9;font-size:10px;text-transform:uppercase;letter-spacing:.5px;color:#64748b}
      .sum{margin-top:14px;display:flex;gap:24px;font-size:12px}
      .sum b{font-size:14px}
    </style></head><body>
      <h1>📊 Ҳисоботи молиявӣ — ${reportLabel}</h1>
      <p>Бо санаи чоп: ${today()} · Ҳамагӣ амалиёт: ${reportTx.length}</p>
      <table><thead><tr><th>Сана</th><th>Навъ</th><th>Категория</th><th>Тавсиф</th><th>Объект</th><th style="text-align:right">Маблағ TJS</th><th>Кӣ</th></tr></thead>
      <tbody>${rowsHtml || `<tr><td colspan="7" style="text-align:center;color:#94a3b8">Маълумот нест</td></tr>`}</tbody></table>
      <div class="sum">
        <span>↑ Даромад: <b style="color:#15803d">${reportInc.toLocaleString("ru")} TJS</b></span>
        <span>↓ Харҷ: <b style="color:#dc2626">${reportExp.toLocaleString("ru")} TJS</b></span>
        <span>Тавозун: <b style="color:${(reportInc-reportExp)>=0?"#15803d":"#dc2626"}">${(reportInc-reportExp).toLocaleString("ru")} TJS</b></span>
      </div>
    </body></html>`);
    doc.close();
    setTimeout(()=>{ iframe.contentWindow?.print(); setTimeout(()=>document.body.removeChild(iframe),2000); },400);
  };

  // ── Agent helpers ─────────────────────────────────────────
  const addAgentExp = (e:any) => {
    // Сохраняем в financeTx с agentId — так читает agent/page.tsx
    addTx({
      date: e.date,
      type: "expense",
      category: "agent" as TxCategory,
      amount: e.amount,
      currency: "TJS",
      amountTJS: e.amount,
      description: `${e.createdBy}: ${e.description}`,
      projectId: e.projectId,
      createdBy: e.createdBy,
      agentId: e.agentId,
    } as any);
  };

  const addAgentAdv = (a:any) => {
    // Используем store.addAgentAdvance — правильный формат {id, data} для Supabase
    addAgentAdvance(a);
  };

  const delAgentExp = (id:string) => {
    if(!isAdmin) return;
    deleteTx(id);
  };

  const delAgent = (agentId:string, agentName:string) => {
    if(!isAdmin) return;
    if(!window.confirm(`«${agentName}» ҳазф карда шавад?\nТамоми авансҳо ва харҷҳои ӯ низ нест мешаванд.`)) return;
    // Удаляем расходы из financeTx
    agentExp
      .filter((t:any)=>t.agentId===agentId||t.createdBy?.includes(agentName))
      .forEach((t:any)=>deleteTx(t.id));
    // Удаляем авансы из Supabase
    import("@/lib/supabase").then(({ dbDelete })=>{
      (agentAdvances as any[])
        .filter((a:any)=>a.agentId===agentId)
        .forEach((a:any)=>dbDelete("agent_advances",a.id));
    }).catch(()=>{});
    deleteEmployee(agentId);
  };

  // ── Category helpers ──────────────────────────────────────
  const addCat=(key:string,label:string,type:"income"|"expense"|"both",color:string)=>{
    const u={...customCats,[key]:{label,type,color}}; setCustomCats(u); saveCats(u);
  };
  const removeCat=(key:string)=>{ const u={...customCats}; delete u[key]; setCustomCats(u); saveCats(u); };
  const addObj=(name:string)=>{ const u=[...customObjs,name]; setCustomObjs(u); saveObjs(u); };
  const removeObj=(name:string)=>{ const u=customObjs.filter(o=>o!==name); setCustomObjs(u); saveObjs(u); };

  return (
    <div className="min-h-screen bg-[#f7f7f5]">
      <style>{`
        @keyframes crm-fade-up { from{opacity:0;transform:translateY(14px)} to{opacity:1;transform:translateY(0)} }
        @keyframes crm-num-in { from{opacity:0;transform:translateY(6px)} to{opacity:1;transform:translateY(0)} }
        @keyframes fin-shimmer { 0%{transform:translateX(-100%)} 100%{transform:translateX(100%)} }
        @keyframes fin-hero-pan { 0%{background-position:0% 50%} 50%{background-position:100% 50%} 100%{background-position:0% 50%} }
        @keyframes fin-orb-float { 0%,100%{transform:translate(0,0)} 50%{transform:translate(-14px,18px)} }
        @keyframes fin-orb-float2 { 0%,100%{transform:translate(0,0)} 50%{transform:translate(16px,-14px)} }
        .fin-fade-up { animation: crm-fade-up .5s ease both; }
        .fin-hero { background:linear-gradient(115deg,#15803d,#16a34a,#22c55e,#15803d); background-size:300% 300%; animation:fin-hero-pan 14s ease infinite; box-shadow:0 14px 40px rgba(21,128,61,.28); }
        .fin-hero-orb { animation: fin-orb-float 9s ease-in-out infinite; }
        .fin-hero-orb2 { animation: fin-orb-float2 11s ease-in-out infinite; }
        .fin-glass-tile { background:rgba(255,255,255,.12); border:1px solid rgba(255,255,255,.18); border-radius:16px; padding:12px 14px; backdrop-filter:blur(6px); transition:transform .2s, background .2s; }
        .fin-glass-tile:hover { transform:translateY(-3px); background:rgba(255,255,255,.18); }
        .fin-cta-btn-light { background:rgba(255,255,255,.18); border:1px solid rgba(255,255,255,.35); color:#fff; padding:10px 18px; border-radius:12px; font-size:12px; font-weight:700; cursor:pointer; backdrop-filter:blur(6px); transition:all .18s; position:relative; overflow:hidden; }
        .fin-cta-btn-light::after { content:""; position:absolute; inset:0; background:linear-gradient(105deg,transparent 35%,rgba(255,255,255,.35) 50%,transparent 65%); background-size:200% 100%; animation: fin-shimmer 2.6s ease-in-out infinite; }
        .fin-cta-btn-light span { position:relative; z-index:1; }
        .fin-cta-btn-light:hover { background:rgba(255,255,255,.28); transform:translateY(-2px); box-shadow:0 8px 22px rgba(0,0,0,.15); }
        .fin-nav-wrap { display:flex; justify-content:center; overflow-x:auto; -webkit-overflow-scrolling:touch; }
        .fin-nav-track { display:inline-flex; gap:2px; background:#fff; border:1px solid #eef0f2; border-radius:14px; padding:4px; box-shadow:0 2px 10px rgba(0,0,0,.04); }
        .fin-nav-tab { padding:8px 15px; border-radius:10px; font-size:11.5px; white-space:nowrap; border:none; cursor:pointer; font-family:inherit; color:#94a3b8; font-weight:500; background:transparent; transition:all .2s; position:relative; }
        .fin-nav-tab:hover { color:#16a34a; background:rgba(22,163,74,.06); }
        .fin-nav-tab.active { color:#fff; font-weight:700; background:linear-gradient(135deg,#15803d,#22c55e); box-shadow:0 4px 14px rgba(34,197,94,.35); }
        .fin-stat-card { background:#fff; border:1px solid #f1f5f9; border-radius:16px; padding:12px 16px; position:relative; overflow:hidden; transition:transform .2s, box-shadow .2s; }
        .fin-stat-card:hover { transform:translateY(-3px); box-shadow:0 10px 28px rgba(0,0,0,.07); }
        .fin-tab-pill { padding:6px 12px; border-radius:10px; font-size:11px; white-space:nowrap; flex-shrink:0; border:none; cursor:pointer; font-family:inherit; transition:all .15s; background:transparent; color:#6b7280; font-weight:400; }
        .fin-tab-pill.active { background:linear-gradient(135deg,#064e3b,#16a34a); color:#fff; font-weight:600; box-shadow:0 4px 14px rgba(22,163,74,.3); }
        @keyframes fin-cta-pulse { 0%,100%{box-shadow:0 4px 14px rgba(22,163,74,.3)} 50%{box-shadow:0 4px 22px rgba(74,222,128,.55)} }
        .fin-cta-btn { background:linear-gradient(135deg,#064e3b,#16a34a); transition:transform .15s, box-shadow .15s; box-shadow:0 4px 14px rgba(22,163,74,.25); position:relative; overflow:hidden; animation: fin-cta-pulse 2.6s ease-in-out infinite; }
        .fin-cta-btn::after { content:""; position:absolute; inset:0; background:linear-gradient(105deg,transparent 35%,rgba(255,255,255,.3) 50%,transparent 65%); background-size:200% 100%; animation: fin-shimmer 2.4s ease-in-out infinite; }
        .fin-cta-btn:hover { transform:translateY(-2px) scale(1.03); box-shadow:0 8px 26px rgba(22,163,74,.45); }
        .fin-cta-btn span { position:relative; z-index:1; }
        .fin-btn-grad { background:linear-gradient(135deg,#064e3b,#16a34a) !important; transition:transform .15s, box-shadow .15s; }
        .fin-btn-grad:hover { transform:translateY(-1px); box-shadow:0 6px 16px rgba(22,163,74,.3); }
        @keyframes fin-modal-in { from{opacity:0; transform:translateY(24px) scale(.97)} to{opacity:1; transform:translateY(0) scale(1)} }
        @keyframes fin-overlay-in { from{opacity:0} to{opacity:1} }
        .fin-modal-overlay { animation: fin-overlay-in .2s ease both; backdrop-filter:blur(2px); }
        .fin-modal-card { animation: fin-modal-in .32s cubic-bezier(.2,.8,.25,1) both; }
        .fin-modal-head { background:linear-gradient(135deg,#052e16 0%,#064e3b 45%,#065f46 100%); position:relative; overflow:hidden; }
        .fin-modal-head::after { content:""; position:absolute; top:-60%; right:-15%; width:160px; height:160px; border-radius:50%; background:radial-gradient(circle,rgba(74,222,128,.3),transparent 70%); pointer-events:none; }
        .fin-type-btn { position:relative; flex:1; padding:13px 10px; border-radius:14px; font-size:12.5px; font-weight:600; border:1.5px solid #e5e7eb; background:#fff; color:#94a3b8; cursor:pointer; transition:all .18s; overflow:hidden; }
        .fin-type-btn.active-income { border-color:#16a34a; background:linear-gradient(135deg,#f0fdf4,#dcfce7); color:#15803d; box-shadow:0 4px 14px rgba(22,163,74,.18); transform:translateY(-1px); }
        .fin-type-btn.active-expense { border-color:#dc2626; background:linear-gradient(135deg,#fef2f2,#fee2e2); color:#b91c1c; box-shadow:0 4px 14px rgba(220,38,38,.16); transform:translateY(-1px); }
        .fin-type-btn:hover:not(.active-income):not(.active-expense) { border-color:#cbd5e1; color:#64748b; }
        .fin-pay-btn { padding:7px 6px; border-radius:10px; font-size:10px; font-weight:600; border:1.5px solid #e2e8f0; background:#fff; color:#64748b; cursor:pointer; transition:all .15s; }
        .fin-pay-btn.active { background:linear-gradient(135deg,#1d4ed8,#2563eb); color:#fff; border-color:transparent; box-shadow:0 4px 12px rgba(37,99,235,.3); transform:translateY(-1px); }
        .fin-input { width:100%; padding:9px 12px; border:1.5px solid #eef0f2; border-radius:12px; font-size:12px; transition:border-color .15s, box-shadow .15s; outline:none; }
        .fin-input:focus { border-color:#16a34a; box-shadow:0 0 0 3px rgba(22,163,74,.12); }
        .fin-save-btn { background:linear-gradient(135deg,#064e3b,#16a34a); color:#fff; transition:transform .15s, box-shadow .15s; box-shadow:0 4px 16px rgba(22,163,74,.3); position:relative; overflow:hidden; }
        .fin-save-btn:hover { transform:translateY(-2px); box-shadow:0 8px 24px rgba(22,163,74,.4); }
        .fin-save-btn:active { transform:translateY(0) scale(.98); }
        .fin-cancel-btn { transition:all .15s; }
        .fin-cancel-btn:hover { background:#f8fafc; border-color:#cbd5e1; }
        .fin-period-track { display:inline-flex; gap:2px; background:#fff; border:1px solid #eef0f2; border-radius:14px; padding:4px; box-shadow:0 2px 10px rgba(0,0,0,.04); }
        .fin-period-pill { padding:8px 16px; border-radius:10px; font-size:11.5px; white-space:nowrap; border:none; cursor:pointer; font-family:inherit; color:#94a3b8; font-weight:600; background:transparent; transition:all .2s; }
        .fin-period-pill:hover { color:#16a34a; background:rgba(22,163,74,.06); }
        .fin-period-pill.active { color:#fff; background:linear-gradient(135deg,#15803d,#22c55e); box-shadow:0 4px 14px rgba(34,197,94,.32); }
        .fin-cur-track { display:inline-flex; gap:2px; background:#fff; border:1px solid #eef0f2; border-radius:12px; padding:3px; box-shadow:0 2px 10px rgba(0,0,0,.04); }
        .fin-cur-pill { padding:7px 14px; border-radius:9px; font-size:11px; font-weight:700; border:none; cursor:pointer; font-family:inherit; color:#94a3b8; background:transparent; transition:all .18s; }
        .fin-cur-pill.active { color:#fff; background:linear-gradient(135deg,#15803d,#22c55e); box-shadow:0 3px 10px rgba(34,197,94,.3); }
        .fin-badge-soft { display:inline-flex; align-items:center; gap:6px; background:rgba(255,255,255,.16); border:1px solid rgba(255,255,255,.26); color:#fff; font-size:11px; font-weight:700; padding:6px 12px; border-radius:999px; backdrop-filter:blur(6px); }
        .fin-badge-change { display:inline-flex; align-items:center; gap:6px; font-size:11px; font-weight:800; padding:6px 12px; border-radius:999px; }
        .fin-badge-change.down { background:rgba(127,29,29,.35); color:#fecaca; border:1px solid rgba(254,202,202,.35); }
        .fin-badge-change.up { background:rgba(20,83,45,.35); color:#bbf7d0; border:1px solid rgba(187,247,208,.35); }
        .fin-search-wrap { position:relative; }
        .fin-search-input { width:100%; padding:12px 16px 12px 42px; border:1.5px solid #eef0f2; border-radius:14px; font-size:12.5px; outline:none; transition:border-color .15s, box-shadow .15s; background:#fff; }
        .fin-search-input:focus { border-color:#16a34a; box-shadow:0 0 0 3px rgba(22,163,74,.1); }
        .fin-white-card { background:#fff; border:1px solid #f1f5f9; border-left-width:3px; border-radius:18px; padding:16px 18px; transition:transform .2s, box-shadow .2s; position:relative; overflow:hidden; }
        .fin-white-card:hover { transform:translateY(-3px); box-shadow:0 14px 32px rgba(0,0,0,.07); }
        .fin-white-card.bd-income { border-left-color:#22c55e; }
        .fin-white-card.bd-expense { border-left-color:#ef4444; }
        .fin-white-card.bd-cash { border-left-color:#22c55e; }
        .fin-white-card.bd-debt { border-left-color:#f59e0b; }

        /* ── Finance vertical sidebar nav ── */
        .fin-sidenav {
          display:flex; flex-direction:column; gap:4px;
          background:#fff; border:1px solid #e8e8e5; border-radius:22px;
          padding:10px; box-shadow:0 2px 14px rgba(0,0,0,.05);
          position:sticky; top:82px; min-width:192px;
        }
        .fin-sidenav-cta {
          display:flex; align-items:center; gap:9px;
          padding:11px 14px; border-radius:14px; border:none; cursor:pointer;
          background:linear-gradient(135deg,#15803d,#22c55e); background-size:200% 100%;
          color:#fff; font-size:12.5px; font-weight:700; font-family:inherit;
          box-shadow:0 4px 16px rgba(34,197,94,.4); margin-bottom:6px;
          animation:fin-cta-pulse 2.6s ease-in-out infinite;
          transition:transform .18s, box-shadow .18s; position:relative; overflow:hidden;
        }
        .fin-sidenav-cta::after { content:""; position:absolute; inset:0; background:linear-gradient(105deg,transparent 35%,rgba(255,255,255,.3) 50%,transparent 65%); background-size:200% 100%; animation:fin-shimmer 2.4s ease-in-out infinite; }
        .fin-sidenav-cta:hover { transform:translateY(-2px); box-shadow:0 8px 24px rgba(34,197,94,.5); }
        .fin-sidenav-cta span { position:relative; z-index:1; }
        .fin-sidenav-sep { height:1px; background:#f1f5f9; margin:4px 6px; }
        .fin-sidenav-tab {
          display:flex; align-items:center; gap:10px;
          padding:10px 12px; border-radius:12px; border:none; cursor:pointer;
          background:transparent; color:#6b7280; font-size:12.5px; font-weight:600;
          font-family:inherit; text-align:left; transition:background .18s,color .18s,transform .15s;
          position:relative; overflow:hidden;
        }
        .fin-sidenav-tab:hover { background:#f0fdf4; color:#16a34a; transform:translateX(2px); }
        .fin-sidenav-ic {
          width:34px; height:34px; border-radius:10px; display:flex; align-items:center;
          justify-content:center; font-size:16px; flex-shrink:0; background:#f8fafc;
          transition:background .2s, transform .25s;
        }
        .fin-sidenav-tab.active {
          background:linear-gradient(115deg,#15803d,#16a34a,#22c55e,#15803d);
          background-size:300% 300%; animation:fin-hero-pan 14s ease infinite;
          color:#fff; box-shadow:0 6px 18px rgba(22,163,74,.32); transform:translateX(4px);
        }
        .fin-sidenav-tab.active .fin-sidenav-ic { background:rgba(255,255,255,.2); transform:scale(1.08) rotate(-5deg); }
        .fin-sidenav-tab.active::before { content:""; position:absolute; left:0; top:10%; bottom:10%; width:3px; border-radius:3px; background:#fff; opacity:.8; }
        .fin-sidenav-arrow { margin-left:auto; font-size:12px; opacity:0; transform:translateX(-4px); transition:opacity .18s,transform .18s; }
        .fin-sidenav-tab.active .fin-sidenav-arrow { opacity:1; transform:translateX(0); }
        @media(max-width:860px){
          .fin-sidenav { flex-direction:row; position:static; overflow-x:auto; min-width:unset; width:100%; padding:6px; }
          .fin-sidenav-tab { white-space:nowrap; }
          .fin-sidenav-sep { display:none; }
        }

        /* ── Side action rail (report filters + export buttons) ── */
        .fin-side-rail {
          flex:1 1 220px; background:#fff; border:1px solid #f1f5f9; border-radius:18px;
          padding:14px; display:flex; flex-direction:column; gap:7px; justify-content:center;
        }
        .fin-side-rail-label { font-size:9px; color:#94a3b8; font-weight:700; letter-spacing:.5px; text-transform:uppercase; }
        .fin-side-rail-hint { font-size:9.5px; color:#cbd5e1; margin-top:2px; }
        .fin-side-rail-sep { height:1px; background:#f1f5f9; margin:2px 0; }
        .fin-report-select, .fin-report-date {
          width:100%; font-family:inherit; font-size:11px; padding:7px 9px;
          border:1px solid #e2e8f0; border-radius:10px; background:#f8fafc;
          color:#1a1a1a; outline:none; cursor:pointer; transition:border-color .15s;
        }
        .fin-report-date { cursor:text; }
        .fin-report-select:focus, .fin-report-date:focus { border-color:#16a34a; }
        .fin-report-clear {
          font-size:10.5px; color:#dc2626; background:#fef2f2; border:1px solid #fee2e2;
          border-radius:10px; padding:6px 9px; cursor:pointer; font-family:inherit; font-weight:600;
        }
        .fin-side-btn {
          display:flex; align-items:center; gap:10px; width:100%;
          padding:9px 12px; border-radius:12px; border:1px solid #f1f5f9; background:#f8fafc;
          color:#1a1a1a; font-size:12px; font-weight:600; font-family:inherit; cursor:pointer;
          transition:transform .15s, box-shadow .15s, background .15s, color .15s;
        }
        .fin-side-btn:hover {
          transform:translateX(3px);
          background:linear-gradient(115deg,#15803d,#16a34a,#22c55e);
          color:#fff; box-shadow:0 8px 20px rgba(22,163,74,.3);
        }
        .fin-side-btn-ic { font-size:15px; }
      `}</style>
      <Navbar/>
      <div className="max-w-7xl mx-auto px-3 sm:px-5 py-4">

        {/* ── Top bar: period filter + currency toggle + CTA ── */}
        <div className="flex flex-wrap items-center justify-between gap-3 mb-3 fin-fade-up">
          <div className="fin-period-track">
            {([["today","fin_period_today"],["month","fin_period_month"],["year","fin_period_year"],["all","fin_period_all"]] as const).map(([k,key])=>(
              <button key={k} onClick={()=>setPeriod(k)} className={`fin-period-pill${period===k?" active":""}`}>{tr(key,lang)}</button>
            ))}
          </div>
          <div className="flex items-center gap-2">
            <div className="fin-cur-track">
              {(["TJS","USD"] as const).map(c=>(
                <button key={c} onClick={()=>setCurView(c)} className={`fin-cur-pill${curView===c?" active":""}`}>{c}</button>
              ))}
            </div>
          </div>
        </div>

        {/* ── Vibrant living-gradient hero — period summary ── */}
        <div className="fin-fade-up fin-hero" style={{borderRadius:22,padding:"20px 22px",marginBottom:16,position:"relative",overflow:"hidden"}}>
          <div className="fin-hero-orb" style={{position:"absolute",top:"-45%",right:"-8%",width:300,height:300,borderRadius:"50%",background:"radial-gradient(circle,rgba(255,255,255,.35),transparent 70%)",pointerEvents:"none"}}/>
          <div className="fin-hero-orb2" style={{position:"absolute",bottom:"-50%",left:"10%",width:220,height:220,borderRadius:"50%",background:"radial-gradient(circle,rgba(255,255,255,.18),transparent 70%)",pointerEvents:"none"}}/>

          <div className="flex flex-wrap items-start justify-between gap-3" style={{position:"relative",zIndex:1}}>
            <div>
              <div style={{fontSize:10,color:"rgba(255,255,255,.65)",fontWeight:700,letterSpacing:1.2}}>💰 {tr("fin_cash_balance",lang).toUpperCase()} · {periodLabel}</div>
              <div className="flex items-baseline gap-2 flex-wrap" style={{marginTop:6}}>
                <span style={{fontSize:32,fontWeight:800,color:"#fff",letterSpacing:-.5}}><FinAnimNum value={totalBalance} active={kpiActive} fmt={(n)=>fmtShort(n)}/></span>
                <span style={{fontSize:13,fontWeight:700,color:"rgba(255,255,255,.7)"}}>TJS</span>
                <span style={{width:1,height:20,background:"rgba(255,255,255,.25)"}}/>
                <span style={{fontSize:22,fontWeight:800,color:"#fff"}}><FinAnimNum value={balUSD} active={kpiActive} fmt={(n)=>fmtU(n)}/></span>
                <span style={{fontSize:13,fontWeight:700,color:"rgba(255,255,255,.7)"}}>USD</span>
              </div>
              <p style={{color:"rgba(255,255,255,.7)",fontSize:11,marginTop:4}}>Баъд аз пешпардохти таъминкунандагон</p>
              {changePct!==null && (
                <span className={`fin-badge-change ${changePct<0?"down":"up"}`} style={{marginTop:8,display:"inline-flex"}}>
                  {changePct<0?"↓":"↑"} {changePct>0?"+":""}{changePct}% {prevLabel}
                </span>
              )}
            </div>
          </div>

          {/* Income / Expense glass cards for the period */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-4" style={{position:"relative",zIndex:1}}>
            <div className="fin-glass-tile fin-fade-up" style={{animationDelay:".08s"}}>
              <div className="flex items-center gap-2">
                <span style={{width:32,height:32,borderRadius:10,background:"rgba(255,255,255,.92)",color:"#15803d",display:"flex",alignItems:"center",justifyContent:"center",fontSize:16,fontWeight:900,boxShadow:"0 2px 8px rgba(0,0,0,.12)"}}>↑</span>
                <span style={{fontSize:10,color:"rgba(255,255,255,.85)",fontWeight:700,letterSpacing:.5}}>{tr("fin_income",lang).toUpperCase()}</span>
              </div>
              <div style={{fontSize:25,fontWeight:800,color:"#fff",marginTop:8}}>
                <FinAnimNum value={curView==="TJS"?pInc:pIncUSD} active={kpiActive} fmt={curView==="TJS"?((n)=>fmtM(n)):((n)=>fmtU(n))}/>
              </div>
              <div style={{fontSize:11,color:"rgba(255,255,255,.75)",marginTop:3}}>{pIncCnt} амалиёт</div>
            </div>
            <div className="fin-glass-tile fin-fade-up" style={{animationDelay:".14s"}}>
              <div className="flex items-center gap-2">
                <span style={{width:32,height:32,borderRadius:10,background:"rgba(255,255,255,.92)",color:"#dc2626",display:"flex",alignItems:"center",justifyContent:"center",fontSize:16,fontWeight:900,boxShadow:"0 2px 8px rgba(0,0,0,.12)"}}>↓</span>
                <span style={{fontSize:10,color:"rgba(255,255,255,.85)",fontWeight:700,letterSpacing:.5}}>{tr("fin_expense",lang).toUpperCase()}</span>
              </div>
              <div style={{fontSize:25,fontWeight:800,color:"#fff",marginTop:8}}>
                <FinAnimNum value={curView==="TJS"?pExp:pExpUSD} active={kpiActive} fmt={curView==="TJS"?((n)=>fmtM(n)):((n)=>fmtU(n))}/>
              </div>
              <div style={{fontSize:11,color:"rgba(255,255,255,.75)",marginTop:3}}>{pExpCnt} амалиёт</div>
            </div>
          </div>

          {/* Income vs Expense ratio bar */}
          <div style={{position:"relative",zIndex:1,marginTop:16}}>
            <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",marginBottom:6}}>
              <span style={{fontSize:10,color:"rgba(255,255,255,.6)",fontWeight:700,letterSpacing:1}}>{tr("fin_income",lang).toUpperCase()} VS {tr("fin_expense",lang).toUpperCase()}</span>
              <span style={{fontSize:11,fontWeight:800,color:"#fff"}}>{(pInc+pExp)?Math.round(pInc/(pInc+pExp||1)*100):50}%</span>
            </div>
            <div style={{height:9,borderRadius:6,overflow:"hidden",display:"flex",background:"rgba(255,255,255,.18)"}}>
              <div style={{height:"100%",width:kpiActive?`${(pInc+pExp)?(pInc/(pInc+pExp||1))*100:50}%`:"0%",background:"linear-gradient(90deg,#bbf7d0,#fff)",transition:"width 1.1s cubic-bezier(.2,.8,.25,1)",borderRadius:"6px 0 0 6px"}}/>
              <div style={{height:"100%",flex:1,background:"rgba(127,29,29,.55)",transition:"width 1.1s cubic-bezier(.2,.8,.25,1)"}}/>
            </div>
            <div className="flex items-center justify-between mt-1.5">
              <span style={{fontSize:10,color:"rgba(255,255,255,.75)"}}>↑ {fmtShort(pInc)} TJS</span>
              <span style={{fontSize:10,color:"rgba(255,255,255,.75)"}}>↓ {fmtShort(pExp)} TJS</span>
            </div>
          </div>
        </div>

        {/* ── Object search ── */}
        <div className="fin-search-wrap mb-4 fin-fade-up" style={{animationDelay:".05s"}}>
          <span style={{position:"absolute",left:14,top:"50%",transform:"translateY(-50%)",fontSize:14,color:"#94a3b8"}}>🔎</span>
          <input value={objSearch} onChange={e=>setObjSearch(e.target.value)} placeholder="Ҳамаи объектҳо…" className="fin-search-input"/>
        </div>

        {/* ── Trends + Debts + side action rail (no duplication with hero) ── */}
        <div className="flex flex-wrap gap-3 mb-5 items-stretch">
          <div className="fin-white-card bd-income fin-fade-up" style={{animationDelay:".08s",flex:"2 1 320px"}}>
            <div style={{fontSize:9,color:"#94a3b8",fontWeight:700,letterSpacing:.5,marginBottom:8}}>📈 {tr("fin_income",lang).toUpperCase()} / {tr("fin_expense",lang).toUpperCase()} · 6 {lang==="ru"?"мес.":lang==="en"?"months":"моҳ"}</div>
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-2">
                <span style={{width:10,height:10,borderRadius:3,background:"#22c55e",display:"inline-block"}}/>
                <span style={{fontSize:11,color:"#64748b"}}>{tr("fin_income",lang)}</span>
                <Sparkline data={trendMonths.map((m:any)=>m.inc)} color="#22c55e" active={kpiActive}/>
              </div>
              <div className="flex items-center gap-2">
                <span style={{width:10,height:10,borderRadius:3,background:"#ef4444",display:"inline-block"}}/>
                <span style={{fontSize:11,color:"#64748b"}}>{tr("fin_expense",lang)}</span>
                <Sparkline data={trendMonths.map((m:any)=>m.exp)} color="#ef4444" active={kpiActive}/>
              </div>
            </div>
          </div>

          <div className="fin-white-card bd-debt fin-fade-up" style={{animationDelay:".14s",flex:"1 1 220px"}}>
            <div style={{fontSize:9,color:"#94a3b8",fontWeight:700,letterSpacing:.5}}>⏳ {tr("fin_debtors",lang).toUpperCase()} / {tr("fin_creditors",lang).toUpperCase()}</div>
            <div className="flex items-center gap-5 mt-1.5">
              <div>
                <div style={{fontSize:9,color:"#16a34a",fontWeight:700}}>{tr("fin_owed_to_us",lang)}</div>
                <div style={{fontSize:16,fontWeight:800,color:"#15803d"}}><FinAnimNum value={owedToUs} active={kpiActive} fmt={(n)=>fmtShort(n)}/></div>
              </div>
              <div style={{width:1,height:30,background:"#f1f5f9"}}/>
              <div>
                <div style={{fontSize:9,color:"#dc2626",fontWeight:700}}>{tr("fin_we_owe",lang)}</div>
                <div style={{fontSize:16,fontWeight:800,color:"#dc2626"}}><FinAnimNum value={weOwe} active={kpiActive} fmt={(n)=>fmtShort(n)}/></div>
              </div>
            </div>
            <div style={{fontSize:10,color:"#94a3b8",marginTop:6}}>{tr("net_label",lang)}: <span style={{fontWeight:800,color:netDebt>=0?"#15803d":"#dc2626"}}>{fmtShort(netDebt)} TJS</span></div>
          </div>

          {/* Side action rail — report filters + export */}
          <div className="fin-side-rail fin-fade-up" style={{animationDelay:".2s"}}>
            <div className="fin-side-rail-label">📑 {lang==="ru"?"Параметры отчёта":lang==="en"?"Report filters":"Параметрҳои ҳисобот"}</div>
            <select className="fin-report-select" value={reportProj} onChange={e=>setReportProj(e.target.value)}>
              <option value="all">{lang==="ru"?"Все объекты":lang==="en"?"All objects":"Ҳамаи объектҳо"}</option>
              {projects.map((p:any)=><option key={p.id} value={String(p.id)}>{p.name}</option>)}
            </select>
            <select className="fin-report-select" value={reportCat} onChange={e=>setReportCat(e.target.value)}>
              <option value="all">{lang==="ru"?"Все категории":lang==="en"?"All categories":"Ҳамаи категорияҳо"}</option>
              {Object.entries(ALL_CATS).map(([k,c]:any)=><option key={k} value={k}>{c.label}</option>)}
            </select>
            <div style={{display:"flex",gap:4}}>
              <input type="date" className="fin-report-date" value={reportFrom} onChange={e=>setReportFrom(e.target.value)} style={{flex:1}} title={lang==="ru"?"С даты":lang==="en"?"From date":"Аз сана"}/>
              <input type="date" className="fin-report-date" value={reportTo} onChange={e=>setReportTo(e.target.value)} style={{flex:1}} title={lang==="ru"?"По дату":lang==="en"?"To date":"То сана"}/>
            </div>
            {reportHasFilter && (
              <button className="fin-report-clear" onClick={()=>{setReportProj("all");setReportCat("all");setReportFrom("");setReportTo("");}}>
                ✕ {lang==="ru"?"Сбросить фильтры":lang==="en"?"Clear filters":"Тоза кардани филтр"}
              </button>
            )}
            <div className="fin-side-rail-sep"/>
            <button onClick={exportReportPDF} className="fin-side-btn">
              <span className="fin-side-btn-ic">📄</span><span>{tr("btn_export_pdf",lang)}</span>
            </button>
            <button onClick={exportReportExcel} className="fin-side-btn">
              <span className="fin-side-btn-ic">📊</span><span>{tr("btn_export_excel",lang)}</span>
            </button>
            <div className="fin-side-rail-hint">{reportLabel} · {reportTx.length} {lang==="ru"?"операций":lang==="en"?"records":"амалиёт"}</div>
          </div>
        </div>

        {/* ── Sidebar nav + content ── */}
        <div style={{display:"flex",gap:18,alignItems:"flex-start"}}>
          <nav className="fin-sidenav">
            {canEdit&&<button onClick={()=>setShowAdd(true)} className="fin-sidenav-cta"><span>＋ {tr("btn_new_op",lang)}</span></button>}
            <div className="fin-sidenav-sep"/>
            {TABS.map(([k,icon,key])=>(
              <button key={k} onClick={()=>setTab(k)} className={`fin-sidenav-tab${tab===k?" active":""}`}>
                <span className="fin-sidenav-ic">{icon}</span>
                <span>{tr(key,lang)}</span>
                <span className="fin-sidenav-arrow">→</span>
              </button>
            ))}
          </nav>

          <div style={{flex:1,minWidth:0}}>
            {tab==="ledger"    && <LedgerPanel financeTx={visibleFinanceTx} ALL_CATS={ALL_CATS} projects={projects} canEdit={canEdit} isAdmin={isAdmin} deleteTx={deleteTx}/>}
            {tab==="cashflow"  && <CashFlowPanel financeTx={visibleFinanceTx} projects={projects} initialBalance={initialBalance}/>}
            {tab==="debts"     && <DebtsPanel
                owedToUs={owedToUs} weOwe={weOwe} netDebt={netDebt}
                creditorsProps={{stockMovements, stock, suppliers, financeTx, addTx, userName:currentUser?.name??""}}
                debtorsProps={{payments, contracts, projects, getApts}}
              />}
            {tab==="agents"    && <AgentsPanel
                agentExp={agentExp}
                agentAdv={agentAdvances}
                employees={employees}
                projects={projects}
                isAdmin={isAdmin} canEdit={canEdit}
                currentUser={currentUser}
                onAddExp={addAgentExp}
                onAddAdv={addAgentAdv}
                onDelExp={delAgentExp}
                onDelAgent={delAgent}
                addEmployee={addEmployee}
                stock={stock} addStockIn={addStockIn}
                suppliers={suppliers} addTx={addTx} usdRate={usdRate}
              />}
            {tab==="salary"    && <SalaryPanel employees={employees} salaryPayments={salaryPayments} canEdit={canEdit} isAdmin={isAdmin} addEmployee={addEmployee} updateEmployee={updateEmployee} deleteEmployee={deleteEmployee} generateMonthlySalaries={generateMonthlySalaries} paySalary={paySalary} updateSalaryPayment={updateSalaryPayment} currentUser={currentUser}/>}
            {tab==="invoices"  && <InvoicesPanel invoices={invoices} suppliers={suppliers} projects={projects} canEdit={canEdit} addInvoice={addInvoice} updateInvoice={updateInvoice} payInvoice={payInvoice} deleteInvoice={deleteInvoice} currentUser={currentUser}/>}
            {tab==="taxes"     && <TaxesPanel taxRecords={taxRecords} canEdit={canEdit} addTaxRecord={addTaxRecord} payTax={payTax}/>}
            {tab==="settings"  && isAdmin && <SettingsPanel ALL_CATS={ALL_CATS} BASE_CATS={BASE_CATS} customCats={customCats} customObjs={customObjs} ALL_OBJS={ALL_OBJS} onAddCat={addCat} onRemoveCat={removeCat} onAddObj={addObj} onRemoveObj={removeObj} initialBalance={initialBalance} setInitialBalance={setInitialBalance}/>}
          </div>
        </div>
      </div>

      {showAdd && <AddTxModal projects={projects} ALL_CATS={ALL_CATS} ALL_OBJS={ALL_OBJS} stock={stock} suppliers={suppliers}
        onClose={()=>setShowAdd(false)}
        onAdd={(tx:any,stockIn?:any)=>{
          if(stockIn&&stockIn.itemId&&stockIn.qty>0){
            addStockIn(stockIn.itemId,stockIn.qty,stockIn.price,stockIn.suppId,tx.description||"Харид");
            if(stockIn.paymentStatus!=="debt") addTx(tx);
            else addTx({...tx,amount:0,amountTJS:0,description:`[Қарз] ${tx.description}`});
          } else { addTx(tx); }
          setShowAdd(false);
        }}
        userName={currentUser?.name??""}/>}
    </div>
  );
}

// ── LEDGER PANEL ──────────────────────────────────────────────
function LedgerPanel({financeTx,ALL_CATS,projects,canEdit,isAdmin,deleteTx}:any) {
  const [dateFrom,setDateFrom]=useState("");
  const [dateTo,  setDateTo]  =useState("");
  const [fCat,    setFCat]    =useState("all");
  const [fType,   setFType]   =useState("all");
  const [fProj,   setFProj]   =useState("all");
  const [search,  setSearch]  =useState("");

  const filtered = financeTx.filter((t:any)=>{
    if(fType!=="all"&&t.type!==fType) return false;
    if(fCat!=="all"&&t.category!==fCat) return false;
    if(fProj!=="all"&&String(t.projectId)!==fProj) return false;
    if(dateFrom&&t.date<dateFrom) return false;
    if(dateTo&&t.date>dateTo) return false;
    if(search&&!t.description?.toLowerCase().includes(search.toLowerCase())) return false;
    return true;
  });

  const totalIn  = filtered.filter((t:any)=>t.type==="income").reduce((s:number,t:any)=>s+t.amountTJS,0);
  const totalOut = filtered.filter((t:any)=>t.type==="expense").reduce((s:number,t:any)=>s+t.amountTJS,0);

  const printLedger=()=>{
    const iframe=document.createElement("iframe");
    iframe.style.cssText="position:fixed;top:-9999px;left:-9999px;width:0;height:0;border:0;";
    document.body.appendChild(iframe);
    const doc=iframe.contentWindow?.document; if(!doc)return;
    doc.open();
    doc.write(`<!DOCTYPE html><html><head><meta charset="utf-8"><style>
@page{size:A4 landscape;margin:10mm}body{font-family:Arial,sans-serif;font-size:9pt}
h3{margin:0 0 6px}table{width:100%;border-collapse:collapse}
th{background:#f5f5f5;padding:4px 6px;border:1px solid #ccc;font-size:8pt;text-align:left}
td{padding:3px 6px;border:1px solid #ddd;font-size:8pt}
.inc{color:#16a34a;font-weight:600}.exp{color:#dc2626;font-weight:600}
</style></head><body>
<h3>ҶДММ «БУРҶИ БОХТАР» — Дафтари молиявӣ</h3>
<table><tr><th>Сана</th><th>Навъ</th><th>Категория</th><th>Тавсиф</th><th>Объект</th><th>Маблағ</th><th>Кӣ</th></tr>
${filtered.map((t:any)=>{
  const proj=projects.find((p:any)=>p.id===t.projectId);
  const cat=ALL_CATS[t.category];
  return`<tr><td>${t.date}</td><td class="${t.type==="income"?"inc":"exp"}">${t.type==="income"?"Даромад":"Харҷ"}</td><td>${cat?.label??t.category}</td><td>${t.description??""}</td><td>${proj?.name??""}</td><td class="${t.type==="income"?"inc":"exp"}">${t.type==="income"?"+":"-"}${t.amountTJS.toLocaleString()}</td><td>${t.createdBy??""}</td></tr>`;
}).join("")}
<tr><td colspan="5" style="font-weight:700;text-align:right">Даромад:</td><td class="inc">${totalIn.toLocaleString()}</td><td></td></tr>
<tr><td colspan="5" style="font-weight:700;text-align:right">Харҷ:</td><td class="exp">${totalOut.toLocaleString()}</td><td></td></tr>
</table></body></html>`);
    doc.close();
    setTimeout(()=>{iframe.contentWindow?.print();setTimeout(()=>document.body.removeChild(iframe),2000);},400);
  };

  return(
    <div className="bg-white border border-gray-100 rounded-2xl overflow-hidden">
      <div className="px-4 py-3 border-b border-gray-100 flex flex-wrap gap-2 items-center">
        <input placeholder="🔍 Ҷустуҷӯ..." className="px-3 py-1.5 border border-gray-200 rounded-lg text-[11px] w-36" value={search} onChange={e=>setSearch(e.target.value)}/>
        <select className="px-2 py-1.5 border border-gray-200 rounded-lg text-[11px]" value={fType} onChange={e=>setFType(e.target.value)}>
          <option value="all">Ҳама</option><option value="income">Даромад</option><option value="expense">Харҷ</option>
        </select>
        <select className="px-2 py-1.5 border border-gray-200 rounded-lg text-[11px]" value={fCat} onChange={e=>setFCat(e.target.value)}>
          <option value="all">Ҳама категория</option>
          {Object.entries(ALL_CATS).map(([k,v]:any)=><option key={k} value={k}>{v.label}</option>)}
        </select>
        <select className="px-2 py-1.5 border border-gray-200 rounded-lg text-[11px]" value={fProj} onChange={e=>setFProj(e.target.value)}>
          <option value="all">Ҳама объект</option>
          {projects.filter((p:any)=>p.status==="active").map((p:any)=><option key={p.id} value={String(p.id)}>{p.name}</option>)}
        </select>
        <input type="date" className="px-2 py-1.5 border border-gray-200 rounded-lg text-[11px]" value={dateFrom} onChange={e=>setDateFrom(e.target.value)}/>
        <input type="date" className="px-2 py-1.5 border border-gray-200 rounded-lg text-[11px]" value={dateTo} onChange={e=>setDateTo(e.target.value)}/>
        {(dateFrom||dateTo||fCat!=="all"||fType!=="all"||fProj!=="all"||search)&&
          <button onClick={()=>{setDateFrom("");setDateTo("");setFCat("all");setFType("all");setFProj("all");setSearch("");}} className="px-2 py-1.5 border border-red-200 text-red-500 rounded-lg text-[11px]">✕</button>}
        <div className="ml-auto flex gap-2">
          <span className="text-[11px] text-green-600 font-semibold">+{totalIn.toLocaleString()}</span>
          <span className="text-[11px] text-red-500 font-semibold">-{totalOut.toLocaleString()}</span>
          <button onClick={printLedger} className="px-3 py-1.5 border border-gray-200 rounded-lg text-[11px] hover:bg-gray-50">🖨</button>
          <button onClick={()=>exportToExcel({sheetName:"Молия",headers:["Сана","Навъ","Категория","Тавсиф","Объект","Маблағ","Кӣ"],rows:filtered.map((t:any)=>{const p=projects.find((x:any)=>x.id===t.projectId);const cat=ALL_CATS[t.category];return[t.date,t.type==="income"?"Даромад":"Харҷ",cat?.label??t.category,t.description??"",p?.name??"",t.type==="income"?t.amountTJS:-t.amountTJS,t.createdBy??""];})},"moliya.xlsx")} className="px-3 py-1.5 border border-gray-200 rounded-lg text-[11px] hover:bg-gray-50">📊</button>
        </div>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-[12px]">
          <thead><tr className="border-b border-gray-100 bg-gray-50">
            {["Сана","Навъ","Категория","Тавсиф","Объект","Маблағ","Кӣ",""].map(h=>(
              <th key={h} className="text-left py-2.5 px-3 text-gray-400 font-medium whitespace-nowrap">{h}</th>
            ))}
          </tr></thead>
          <tbody>
            {filtered.length===0&&<tr><td colSpan={8} className="text-center py-12 text-gray-400 text-[12px]">Амалиётҳо нест</td></tr>}
            {filtered.slice(0,200).map((t:any)=>{
              const proj=projects.find((p:any)=>p.id===t.projectId);
              const cat=ALL_CATS[t.category];
              return(
                <tr key={t.id} className="border-b border-gray-50 hover:bg-gray-50">
                  <td className="py-2 px-3 text-gray-500 whitespace-nowrap">{fmtDate(t.date)}</td>
                  <td className="py-2 px-3"><span className={`text-[10px] px-2 py-0.5 rounded-full font-medium ${t.type==="income"?"bg-green-50 text-green-700":"bg-red-50 text-red-600"}`}>{t.type==="income"?"Даромад":"Харҷ"}</span></td>
                  <td className="py-2 px-3"><span className="text-[10px] px-2 py-0.5 rounded-full" style={{background:(cat?.color??"#ccc")+"22",color:cat?.color??"#666"}}>{cat?.label??t.category}</span></td>
                  <td className="py-2 px-3 max-w-[180px] truncate">{t.description}</td>
                  <td className="py-2 px-3 text-gray-500 text-[11px]">{proj?.name??""}</td>
                  <td className={`py-2 px-3 font-semibold whitespace-nowrap ${t.type==="income"?"text-green-600":"text-red-600"}`}>{t.type==="income"?"+":"-"}{t.amountTJS.toLocaleString()}</td>
                  <td className="py-2 px-3 text-gray-400 text-[11px] whitespace-nowrap">{t.createdBy}</td>
                  <td className="py-2 px-3">{isAdmin&&<button onClick={()=>{if(window.confirm("Ҳазф?"))deleteTx(t.id);}} className="text-gray-300 hover:text-red-400 text-[11px]">🗑</button>}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ── OVERVIEW PANEL ────────────────────────────────────────────
function OverviewPanel({financeTx,agentExp,ALL_CATS,projects,initialBalance}:any) {
  const months = Array.from({length:6},(_,i)=>{
    const d=new Date(); d.setMonth(d.getMonth()-(5-i));
    const key=d.toISOString().slice(0,7);
    const label=d.toLocaleDateString("ru",{month:"short"});
    const inc=financeTx.filter((t:any)=>t.type==="income"&&t.date?.startsWith(key)).reduce((s:number,t:any)=>s+t.amountTJS,0);
    const exp=financeTx.filter((t:any)=>t.type==="expense"&&t.date?.startsWith(key)).reduce((s:number,t:any)=>s+t.amountTJS,0);
    return {label,inc,exp,net:inc-exp};
  });
  const byCat = Object.entries(
    financeTx.filter((t:any)=>t.type==="expense")
      .reduce((a:any,t:any)=>({...a,[t.category]:(a[t.category]||0)+t.amountTJS}),{})
  ).sort((a:any,b:any)=>(b[1] as number)-(a[1] as number)) as [string,number][];
  const totalExp = financeTx.filter((t:any)=>t.type==="expense").reduce((s:number,t:any)=>s+t.amountTJS,0);

  return(
    <div className="flex flex-col gap-4">
      <div className="bg-white border border-gray-100 rounded-2xl overflow-hidden">
        <div className="px-5 py-3 border-b border-gray-100 text-[13px] font-semibold">P&L аз рӯи объект</div>
        <table className="w-full text-[12px]">
          <thead><tr className="border-b border-gray-100">{["Объект","Даромад","Харҷ","Фоида","Маржа"].map(h=><th key={h} className="text-left py-2.5 px-4 text-gray-400 font-medium">{h}</th>)}</tr></thead>
          <tbody>
            {projects.filter((p:any)=>p.status==="active").map((p:any)=>{
              const inc=financeTx.filter((t:any)=>t.type==="income"&&t.projectId===p.id).reduce((s:number,t:any)=>s+t.amountTJS,0);
              const exp=financeTx.filter((t:any)=>t.type==="expense"&&t.projectId===p.id).reduce((s:number,t:any)=>s+t.amountTJS,0);
              const pr=inc-exp; const m=inc>0?Math.round(pr/inc*100):0;
              return(<tr key={p.id} className="border-b border-gray-50 hover:bg-gray-50">
                <td className="py-2.5 px-4 font-medium">{p.icon} {p.name}</td>
                <td className="py-2.5 px-4 text-green-600 font-semibold">{inc>0?fmtM(inc):"—"}</td>
                <td className="py-2.5 px-4 text-red-500">{exp>0?fmtM(exp):"—"}</td>
                <td className={`py-2.5 px-4 font-bold ${pr>=0?"text-blue-600":"text-red-600"}`}>{fmtM(pr)}</td>
                <td className="py-2.5 px-4"><span className={`text-[10px] px-2 py-0.5 rounded-full ${m>=20?"bg-green-50 text-green-700":m>=0?"bg-amber-50 text-amber-700":"bg-red-50 text-red-600"}`}>{m}%</span></td>
              </tr>);
            })}
          </tbody>
        </table>
      </div>
      <div className="bg-white border border-gray-100 rounded-2xl overflow-hidden">
        <div className="px-5 py-3 border-b border-gray-100 text-[13px] font-semibold">Cash Flow — 6 моҳ</div>
        <table className="w-full text-[12px]">
          <thead><tr className="border-b border-gray-100">{["Моҳ","Даромад","Харҷ","Соф"].map(h=><th key={h} className="text-left py-2.5 px-4 text-gray-400 font-medium">{h}</th>)}</tr></thead>
          <tbody>{months.map(m=>(<tr key={m.label} className="border-b border-gray-50 hover:bg-gray-50"><td className="py-2.5 px-4 font-medium">{m.label}</td><td className="py-2.5 px-4 text-green-600">{m.inc>0?fmtM(m.inc):"—"}</td><td className="py-2.5 px-4 text-red-500">{m.exp>0?fmtM(m.exp):"—"}</td><td className={`py-2.5 px-4 font-bold ${m.net>=0?"text-blue-600":"text-red-600"}`}>{fmtM(m.net)}</td></tr>))}</tbody>
        </table>
      </div>
      <div className="bg-white border border-gray-100 rounded-2xl p-5">
        <div className="text-[13px] font-semibold mb-4">Харҷ аз рӯи категория</div>
        <div className="space-y-2">
          {byCat.map(([cat,val]:any)=>{
            const pct=totalExp>0?Math.round(val/totalExp*100):0;
            const info=ALL_CATS[cat];
            return(<div key={cat} className="flex items-center gap-3">
              <div className="w-2.5 h-2.5 rounded-sm flex-shrink-0" style={{background:info?.color??"#ccc"}}/>
              <span className="text-[12px] w-32 flex-shrink-0">{info?.label??cat}</span>
              <div className="flex-1 h-1.5 bg-gray-100 rounded-full overflow-hidden"><div className="h-full rounded-full" style={{width:`${pct}%`,background:info?.color??"#ccc"}}/></div>
              <span className="text-[11px] text-gray-400 w-8">{pct}%</span>
              <span className="text-[11px] font-medium w-24 text-right">{fmtM(val)}</span>
            </div>);
          })}
        </div>
      </div>
    </div>
  );
}

// ── AGENTS PANEL ──────────────────────────────────────────────
function AgentsPanel({agentExp,agentAdv,employees,projects,isAdmin,canEdit,currentUser,onAddExp,onAddAdv,onDelExp,onDelAgent,addEmployee,stock,addStockIn,suppliers,addTx,usdRate}:any) {
  const [view,setView]=useState("overview");
  const [showAddExp,setShowAddExp]=useState(false);
  const [showAddAdv,setShowAddAdv]=useState(false);
  const [showAddAgent,setShowAddAgent]=useState(false);
  const [fAgent,setFAgent]=useState("all");
  const [df,setDf]=useState("");
  const [dt,setDt]=useState("");
  const [agentSearch,setAgentSearch]=useState("");

  const agents=(employees as any[]).filter((e:any)=>e.isActive!==false);
  const myId=currentUser?.id;
  const isAgent=!isAdmin&&!canEdit;

  // Расходы агента фильтруем по agentId или createdBy
  const visibleExp = isAgent
    ? (agentExp as any[]).filter(e=>e.agentId===myId||e.createdBy===currentUser?.name)
    : (agentExp as any[]);

  const filtered=(visibleExp as any[]).filter(e=>{
    if(fAgent!=="all"&&e.agentId!==fAgent) return false;
    if(df&&e.date<df) return false;
    if(dt&&e.date>dt) return false;
    return true;
  });

  const totalAdv=(agentAdv as any[]).reduce((s:number,a:any)=>s+a.amount,0);
  const totalExp=(agentExp as any[]).reduce((s:number,e:any)=>s+(e.amountTJS||e.amount||0),0);

  const {users:authUsers}=useAuthStore.getState();
  const agentStats=agents.map((a:any)=>{
    // Ищем auth-пользователя по linkedEmployeeId ИЛИ по имени (на случай несоответствия id)
    const linkedUser=authUsers.find((u:any)=>
      u.linkedEmployeeId===a.id ||
      (u.role==="agent" && u.name===a.name)
    );
    const userId=linkedUser?.id;
    const empId=a.id;
    const agentFirstName=a.name?.split(" ")[0]; // "Jamshed" из "Jamshed Rashidov"

    // Все возможные идентификаторы этого агента
    const matchExp=(x:any)=>{
      if(userId && x.agentId===userId) return true;     // точное совпадение userId
      if(x.agentId===empId) return true;                // совпадение empId
      if(x.createdBy===a.name) return true;             // полное имя
      if(agentFirstName && x.createdBy===agentFirstName) return true; // только имя
      if(a.name && x.description?.startsWith(a.name+":")) return true; // "Имя: описание"
      return false;
    };

    const matchAdv=(x:any)=>{
      if(userId && x.agentId===userId) return true;
      if(x.agentId===empId) return true;
      return false;
    };

    const adv=(agentAdv as any[]).filter(matchAdv).reduce((s:number,x:any)=>s+x.amount,0);
    const exp=(agentExp as any[]).filter(matchExp).reduce((s:number,x:any)=>s+(x.amountTJS||x.amount||0),0);

    return{agent:a,adv,exp,balance:adv-exp};
  });

  const printReport=()=>{
    const iframe=document.createElement("iframe");
    iframe.style.cssText="position:fixed;top:-9999px;left:-9999px;width:0;height:0;border:0;";
    document.body.appendChild(iframe);
    const doc=iframe.contentWindow?.document; if(!doc)return;
    doc.open();
    doc.write(`<!DOCTYPE html><html><head><meta charset="utf-8"><style>@page{size:A4;margin:12mm}body{font-family:Arial,sans-serif;font-size:9pt}table{width:100%;border-collapse:collapse}th{background:#f5f5f5;padding:4px 8px;border:1px solid #ccc}td{padding:4px 8px;border:1px solid #ddd}.tot{font-weight:700}</style></head><body>
<h3>ҶДММ «БУРҶИ БОХТАР» — Харҷи таъминотчиён</h3>
<table><tr><th>Сана</th><th>Таъминотчӣ</th><th>Тавсиф</th><th>Объект</th><th>Маблағ</th></tr>
${filtered.map((e:any)=>{const a=agents.find((x:any)=>x.id===e.agentId);const p=(projects as any[]).find((x:any)=>x.id===e.projectId);return`<tr><td>${e.date}</td><td>${a?.name??e.createdBy??"-"}</td><td>${e.description}</td><td>${p?.name??"-"}</td><td class="tot">${(e.amountTJS||e.amount||0).toLocaleString()} TJS</td></tr>`;}).join("")}
<tr><td colspan="4" class="tot" style="text-align:right">ҶАМЪ:</td><td class="tot">${filtered.reduce((s:number,e:any)=>s+(e.amountTJS||e.amount||0),0).toLocaleString()} TJS</td></tr>
</table></body></html>`);
    doc.close();
    setTimeout(()=>{iframe.contentWindow?.print();setTimeout(()=>document.body.removeChild(iframe),2000);},400);
  };

  return(
    <div>
      <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
        <div className="text-[14px] font-semibold">🚚 Таъминотчиён</div>
        <div className="flex gap-2 flex-wrap">
          <button onClick={()=>exportToExcel({sheetName:"Таъминотчиён",headers:["Сана","Таъминотчӣ","Тавсиф","Объект","Маблағ"],rows:filtered.map((e:any)=>{const a=agents.find((x:any)=>x.id===e.agentId);const p=(projects as any[]).find((x:any)=>x.id===e.projectId);return[e.date,a?.name??e.createdBy??"-",e.description??"",p?.name??"-",e.amountTJS||e.amount||0];})},"taminotchiyon.xlsx")} className="px-3 py-2 border border-gray-200 rounded-xl text-[11px] bg-white hover:bg-gray-50">📊 Excel</button>
          <button onClick={printReport} className="px-3 py-2 border border-gray-200 rounded-xl text-[11px] bg-white hover:bg-gray-50">🖨 PDF</button>
          {isAdmin&&<button onClick={()=>setShowAddAgent(true)} className="px-3 py-2 border border-blue-200 text-blue-700 rounded-xl text-[11px] bg-blue-50">+ Таъминотчӣ</button>}
          {isAdmin&&<button onClick={()=>setShowAddAdv(true)} className="px-3 py-2 bg-blue-600 text-white rounded-xl text-[11px] font-medium">💵 Аванс</button>}
          <button onClick={()=>setShowAddExp(true)} className="px-3 py-2 fin-btn-grad text-white rounded-xl text-[11px] font-medium">+ Харҷ</button>
        </div>
      </div>

      {!isAgent&&(
        <div className="grid grid-cols-3 gap-2 mb-4">
          {[
            {l:"Аванс",    v:totalAdv,         c:"text-blue-600"},
            {l:"Харҷ",     v:totalExp,          c:"text-red-600"},
            {l:"Боқимонда",v:totalAdv-totalExp, c:(totalAdv-totalExp)>=0?"text-green-600":"text-red-600"},
          ].map(k=>(
            <div key={k.l} className="bg-white border border-gray-100 rounded-xl p-3 text-center">
              <div className="text-[10px] text-gray-400">{k.l}</div>
              <div className={`text-[14px] font-bold ${k.c}`}>{k.v.toLocaleString()} TJS</div>
            </div>
          ))}
        </div>
      )}

      {!isAgent&&(
        <div className="flex gap-1 mb-4">
          {[["overview","Баланс"],["expenses","Харҷҳо"],["advances","Авансҳо"]].map(([k,l])=>(
            <button key={k} onClick={()=>setView(k)} className={`px-3 py-2 rounded-lg text-[11px] ${view===k?"fin-btn-grad text-white":"bg-white border border-gray-200"}`}>{l}</button>
          ))}
        </div>
      )}

      {!isAgent&&view==="overview"&&(
        <div>
          {agents.length>4&&(
            <input value={agentSearch} onChange={e=>setAgentSearch(e.target.value)} placeholder="🔎 Ҷустуҷӯи таъминотчӣ..." className="w-full sm:w-72 px-3 py-2 border border-gray-200 rounded-xl text-[12px] mb-3 outline-none focus:border-green-400"/>
          )}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {agents.length===0&&<div className="col-span-3 text-center py-10 text-gray-400 text-[12px]">Таъминотчиён нест. «+ Таъминотчӣ» клик кунед.</div>}
          {agents.length>0&&agentStats.filter(({agent}:any)=>!agentSearch||agent.name?.toLowerCase().includes(agentSearch.toLowerCase())).length===0&&
            <div className="col-span-3 text-center py-10 text-gray-400 text-[12px]">Ҳеҷ чиз ёфт нашуд</div>}
          {agentStats.filter(({agent}:any)=>!agentSearch||agent.name?.toLowerCase().includes(agentSearch.toLowerCase())).map(({agent,adv,exp,balance}:any)=>{
            const pct=adv>0?Math.min(100,Math.round(exp/adv*100)):0;
            return(
              <div key={agent.id} className={`bg-white border rounded-2xl p-4 ${balance<adv*0.2&&adv>0?"border-amber-200":"border-gray-100"}`}>
                <div className="flex items-center gap-3 mb-3">
                  <div className="w-10 h-10 rounded-xl fin-btn-grad flex items-center justify-center text-white text-[12px] font-bold">
                    {(agent.name||"?").split(" ").map((n:string)=>n[0]).join("").slice(0,2)}
                  </div>
                  <div>
                    <div className="text-[13px] font-semibold">{agent.name}</div>
                    <div className="text-[11px] text-gray-400">{agent.position||agent.department}</div>
                  </div>
                </div>
                <div className="space-y-1 text-[12px] mb-3">
                  <div className="flex justify-between"><span className="text-gray-400">Аванс:</span><span className="text-blue-600 font-medium">{adv.toLocaleString()}</span></div>
                  <div className="flex justify-between"><span className="text-gray-400">Харҷ:</span><span className="text-red-500">−{exp.toLocaleString()}</span></div>
                  <div className="flex justify-between pt-1 border-t border-gray-50"><span className="font-medium">Боқимонда:</span><span className={`font-bold ${balance>=0?"text-green-600":"text-red-600"}`}>{balance.toLocaleString()} TJS</span></div>
                </div>
                {adv>0&&<div className="w-full h-1.5 bg-gray-100 rounded-full overflow-hidden mb-2"><div className={`h-full rounded-full ${pct>90?"bg-red-500":pct>70?"bg-amber-400":"bg-green-500"}`} style={{width:`${pct}%`}}/></div>}
                {isAdmin&&(
                  <button onClick={()=>onDelAgent(agent.id,agent.name)} className="mt-1 w-full py-1.5 border border-red-100 text-red-400 rounded-xl text-[11px] hover:bg-red-50 hover:text-red-600 transition-colors">
                    🗑 Ҳазф кардан
                  </button>
                )}
              </div>
            );
          })}
        </div>
        </div>
      )}

      {(isAgent||view==="expenses")&&(
        <div>
          {!isAgent&&(
            <div className="flex flex-wrap gap-2 mb-3">
              <select className="px-3 py-2 border border-gray-200 rounded-xl text-[11px] bg-white" value={fAgent} onChange={e=>setFAgent(e.target.value)}>
                <option value="all">Ҳама таъминотчиён</option>
                {agents.map((a:any)=><option key={a.id} value={a.id}>{a.name}</option>)}
              </select>
              <input type="date" className="px-3 py-2 border border-gray-200 rounded-xl text-[11px] bg-white" value={df} onChange={e=>setDf(e.target.value)}/>
              <input type="date" className="px-3 py-2 border border-gray-200 rounded-xl text-[11px] bg-white" value={dt} onChange={e=>setDt(e.target.value)}/>
            </div>
          )}
          <div className="bg-white border border-gray-100 rounded-2xl overflow-hidden">
            <div className="px-4 py-3 border-b border-gray-100 flex justify-between">
              <span className="text-[12px] font-semibold">{filtered.length} амалиёт</span>
              <span className="text-[12px] font-bold text-red-600">−{filtered.reduce((s:number,e:any)=>s+(e.amountTJS||e.amount||0),0).toLocaleString()} TJS</span>
            </div>
            <div className="divide-y divide-gray-50">
              {filtered.length===0&&<div className="text-center py-10 text-gray-400 text-[12px]">Амалиётҳо нест</div>}
              {filtered.map((e:any)=>{
                const a=agents.find((x:any)=>x.id===e.agentId);
                const p=(projects as any[]).find((x:any)=>x.id===e.projectId);
                return(
                  <div key={e.id} className="px-4 py-3 flex items-start gap-3">
                    <div className="w-8 h-8 rounded-xl bg-pink-50 flex items-center justify-center text-pink-600 text-[10px] font-bold flex-shrink-0 mt-0.5">
                      {(a?.name||e.createdBy||"?").split(" ").map((n:string)=>n[0]).join("").slice(0,2)}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="text-[12px] font-medium">{e.description}</div>
                      <div className="text-[10px] text-gray-400">{e.date} · {a?.name||e.createdBy}{p?` · ${p.name}`:""}</div>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-[13px] font-bold text-red-600 whitespace-nowrap">−{(e.amountTJS||e.amount||0).toLocaleString()}</span>
                      {isAdmin&&<button onClick={()=>onDelExp(e.id)} className="text-gray-300 hover:text-red-400 text-[11px]">🗑</button>}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {!isAgent&&view==="advances"&&(
        <div className="bg-white border border-gray-100 rounded-2xl overflow-hidden">
          <div className="divide-y divide-gray-50">
            {agentAdv.length===0&&<div className="text-center py-10 text-gray-400 text-[12px]">Авансҳо нест</div>}
            {(agentAdv as any[]).map((a:any)=>{
              const agent=agents.find((e:any)=>e.id===a.agentId);
              return(
                <div key={a.id} className="px-4 py-3 flex items-center gap-3">
                  <div className="w-8 h-8 rounded-xl bg-blue-50 flex items-center justify-center text-blue-600 text-[10px] font-bold">
                    {(agent?.name||"-").split(" ").map((n:string)=>n[0]).join("").slice(0,2)}
                  </div>
                  <div className="flex-1">
                    <div className="text-[12px] font-medium">{agent?.name??"-"}</div>
                    <div className="text-[10px] text-gray-400">{a.date} · {a.givenBy}</div>
                  </div>
                  <span className="text-[13px] font-bold text-blue-600">+{a.amount.toLocaleString()}</span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {showAddExp&&<AddExpModal agents={agents} projects={projects} currentUser={currentUser} onClose={()=>setShowAddExp(false)} onAdd={onAddExp}/>}
      {showAddAdv&&isAdmin&&<AddAdvModal agents={agents} currentUser={currentUser} onClose={()=>setShowAddAdv(false)} onAdd={onAddAdv}/>}
      {showAddAgent&&isAdmin&&<AddAgentModal addEmployee={addEmployee} onClose={()=>setShowAddAgent(false)}/>}
    </div>
  );
}

// ── ADD EXP MODAL ─────────────────────────────────────────────
function AddExpModal({agents,projects,currentUser,onClose,onAdd}:any) {
  const [form,setForm]=useState({agentId:currentUser?.id??"",description:"",amount:"",projectId:"",date:today(),receiptNote:"",qty:"",unit:"",unitPrice:""});
  const [err,setErr]=useState("");
  const inp="w-full px-3 py-2.5 border border-gray-100 rounded-xl text-[13px]";
  const auto=+form.qty>0&&+form.unitPrice>0?+form.qty*+form.unitPrice:null;
  const save=()=>{
    if(!form.agentId||!form.description){setErr("Ҳамаи майдонҳоро пур кунед");return;}
    const amount=auto??+form.amount;
    if(!amount){setErr("Маблағ ворид кунед");return;}
    onAdd({agentId:form.agentId,description:form.description,amount,projectId:form.projectId?+form.projectId:undefined,date:form.date,category:"agent",unit:form.unit,qty:+form.qty||undefined,unitPrice:+form.unitPrice||undefined,receiptNote:form.receiptNote,createdBy:currentUser?.name??""});
    onClose();
  };
  return(
    <div className="fixed inset-0 bg-black/50 z-50 flex items-end sm:items-center justify-center">
      <div className="bg-white w-full sm:max-w-sm rounded-t-2xl sm:rounded-2xl shadow-xl overflow-y-auto" style={{maxHeight:"90vh"}}>
        <div className="flex items-center justify-between px-5 py-4 border-b sticky top-0 bg-white"><span className="text-[15px] font-semibold">+ Харҷи нав</span><button onClick={onClose} className="text-gray-400 text-xl">✕</button></div>
        <div className="p-5 space-y-3">
          {err&&<div className="bg-red-50 border border-red-200 rounded-xl px-3 py-2 text-[12px] text-red-700">{err}</div>}
          <div><label className="text-[11px] text-gray-400 block mb-1">Таъминотчӣ*</label>
            <select className={inp} value={form.agentId} onChange={e=>setForm(f=>({...f,agentId:e.target.value}))}>
              <option value="">— интихоб кунед —</option>
              {agents.map((a:any)=><option key={a.id} value={a.id}>{a.name}</option>)}
            </select></div>
          <div><label className="text-[11px] text-gray-400 block mb-1">Чӣ харидем*</label>
            <input className={inp} value={form.description} onChange={e=>setForm(f=>({...f,description:e.target.value}))} placeholder="Арматура Ø16..."/></div>
          <div className="grid grid-cols-3 gap-2">
            <div><label className="text-[11px] text-gray-400 block mb-1">Миқдор</label><input type="number" inputMode="numeric" className={inp} value={form.qty} onChange={e=>setForm(f=>({...f,qty:e.target.value}))} placeholder="0"/></div>
            <div><label className="text-[11px] text-gray-400 block mb-1">Воҳид</label><input className={inp} value={form.unit} onChange={e=>setForm(f=>({...f,unit:e.target.value}))} placeholder="т,м²..."/></div>
            <div><label className="text-[11px] text-gray-400 block mb-1">Нарх/воҳид</label><input type="number" inputMode="numeric" className={inp} value={form.unitPrice} onChange={e=>setForm(f=>({...f,unitPrice:e.target.value}))} placeholder="0"/></div>
          </div>
          {auto&&<div className="bg-blue-50 rounded-xl px-3 py-2 text-[12px] text-blue-700">Автоматӣ: {auto.toLocaleString()} TJS</div>}
          {!auto&&<div><label className="text-[11px] text-gray-400 block mb-1">Маблағ (TJS)*</label><input type="number" inputMode="numeric" className={inp} value={form.amount} onChange={e=>setForm(f=>({...f,amount:e.target.value}))} placeholder="0"/></div>}
          <div><label className="text-[11px] text-gray-400 block mb-1">Объект</label>
            <select className={inp} value={form.projectId} onChange={e=>setForm(f=>({...f,projectId:e.target.value}))}>
              <option value="">— умумӣ —</option>
              {projects.filter((p:any)=>p.status==="active").map((p:any)=><option key={p.id} value={String(p.id)}>{p.icon} {p.name}</option>)}
            </select></div>
          <div><label className="text-[11px] text-gray-400 block mb-1">Сана</label><input type="date" className={inp} value={form.date} onChange={e=>setForm(f=>({...f,date:e.target.value}))}/></div>
          <div><label className="text-[11px] text-gray-400 block mb-1">Рақами чек</label><input className={inp} value={form.receiptNote} onChange={e=>setForm(f=>({...f,receiptNote:e.target.value}))} placeholder="Чек №..."/></div>
        </div>
        <div className="px-5 pb-8 flex gap-2">
          <button onClick={onClose} className="flex-1 py-3 border border-gray-200 rounded-xl text-[13px]">Бекор</button>
          <button onClick={save} className="flex-1 py-3 fin-btn-grad text-white rounded-xl text-[13px] font-semibold">Сабт кардан</button>
        </div>
      </div>
    </div>
  );
}

// ── ADD ADV MODAL ─────────────────────────────────────────────
function AddAdvModal({agents,currentUser,onClose,onAdd}:any) {
  const {users}=useAuthStore();
  const [form,setForm]=useState({agentId:"",amount:"",currency:"TJS",date:today(),note:""});
  const inp="w-full px-3 py-2.5 border border-gray-100 rounded-xl text-[13px]";
  // Каждый таъминотчӣ должен попасть в список ровно один раз — используем id
  // привязанного аккаунта (если есть), иначе id сотрудника. Раньше при наличии
  // хотя бы одного связанного аккаунта остальные агенты без аккаунта пропадали.
  const options=(agents as any[]).map((a:any)=>{
    const linked=(users as any[]).find((u:any)=>u.role==="agent"&&u.isActive!==false&&u.linkedEmployeeId===a.id);
    return {id:linked?.id??a.id, name:a.name};
  });
  return(
    <div className="fixed inset-0 bg-black/50 z-50 flex items-end sm:items-center justify-center">
      <div className="bg-white w-full sm:max-w-sm rounded-t-2xl sm:rounded-2xl shadow-xl p-5">
        <div className="flex items-center justify-between mb-4"><span className="text-[15px] font-semibold">💵 Аванс додан</span><button onClick={onClose} className="text-gray-400 text-xl">✕</button></div>
        <div className="space-y-3">
          <div><label className="text-[11px] text-gray-400 block mb-1">Таъминотчӣ*</label>
            <select className={inp} value={form.agentId} onChange={e=>setForm(f=>({...f,agentId:e.target.value}))}>
              <option value="">— интихоб —</option>
              {options.map((a:any)=><option key={a.id} value={a.id}>{a.name}</option>)}
            </select></div>
          <div><label className="text-[11px] text-gray-400 block mb-1">Валюта</label>
            <div className="grid grid-cols-2 gap-2">
              {(["TJS","USD"] as const).map(cur=>(
                <button key={cur} type="button" onClick={()=>setForm(f=>({...f,currency:cur}))}
                  className={`py-2 rounded-xl text-[13px] font-medium border transition-all ${form.currency===cur?"fin-btn-grad text-white border-transparent":"border-gray-200 text-gray-500"}`}>{cur}</button>
              ))}
            </div></div>
          <div><label className="text-[11px] text-gray-400 block mb-1">Маблағ ({form.currency})*</label>
            <input type="number" inputMode="numeric" className={inp} value={form.amount} onChange={e=>setForm(f=>({...f,amount:e.target.value}))} placeholder="0"/></div>
          <div><label className="text-[11px] text-gray-400 block mb-1">Сана</label>
            <input type="date" className={inp} value={form.date} onChange={e=>setForm(f=>({...f,date:e.target.value}))}/></div>
          <div><label className="text-[11px] text-gray-400 block mb-1">Эзоҳ</label>
            <input className={inp} value={form.note} onChange={e=>setForm(f=>({...f,note:e.target.value}))}/></div>
        </div>
        <div className="flex gap-2 mt-4">
          <button onClick={onClose} className="flex-1 py-3 border border-gray-200 rounded-xl text-[13px]">Бекор</button>
          <button onClick={()=>{
            if(!form.agentId||!form.amount)return;
            onAdd({agentId:form.agentId,amount:+form.amount,currency:form.currency,date:form.date,note:form.note,givenBy:currentUser?.name??""});
            onClose();
          }} className="flex-1 py-3 bg-blue-600 text-white rounded-xl text-[13px] font-semibold">Додан</button>
        </div>
      </div>
    </div>
  );
}

// ── ADD AGENT MODAL ───────────────────────────────────────────
function AddAgentModal({addEmployee,onClose}:any) {
  const [name,setName]=useState("");
  const [pos,setPos]=useState("Таъминотчӣ");
  const [phone,setPhone]=useState("");
  const [email,setEmail]=useState("");
  const [password,setPassword]=useState("");
  const [done,setDone]=useState(false);
  const [createdInfo,setCreatedInfo]=useState<any>(null);
  const {addUser}=useAuthStore();
  const inp="w-full px-3 py-2 border border-gray-100 rounded-xl text-[12px]";

  const save=async()=>{
    if(!name||!email||!password){alert("Ном, email ва паролро ворид кунед");return;}
    const empId="emp"+Date.now();
    addEmployee({id:empId,name,position:pos||"Таъминотчӣ",department:"production",salaryType:"fixed",salaryAmount:0,phone,hireDate:today(),isActive:true});
    await addUser({name,initials:name.split(" ").map((n:string)=>n[0]).join("").slice(0,2).toUpperCase(),
      role:"agent",email,password,phone,isActive:true,
      access:{crm:"none",production:"none",warehouse:"none",finance:"none",tasks:"none",sms:"none",log:"none",users:"none",settings:"none"},
      linkedEmployeeId:empId,
    });
    setCreatedInfo({email,password,name});
    setDone(true);
  };

  return(
    <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl w-full max-w-sm shadow-xl p-5">
        {done?(
          <div>
            <div className="text-center mb-4"><div className="text-3xl mb-2">✅</div><div className="text-[14px] font-semibold">{createdInfo.name} илова шуд</div></div>
            <div className="bg-gray-50 rounded-xl p-4 text-[12px] space-y-2 mb-4">
              <div className="flex justify-between"><span className="text-gray-400">Email:</span><span className="font-mono font-medium">{createdInfo.email}</span></div>
              <div className="flex justify-between"><span className="text-gray-400">Парол:</span><span className="font-mono font-medium">{createdInfo.password}</span></div>
              <div className="text-[11px] text-amber-600 mt-2">⚠️ Ин маълумотро ба таъминотчӣ диҳед</div>
            </div>
            <button onClick={onClose} className="w-full py-2 fin-btn-grad text-white rounded-xl text-[12px] font-semibold">Тайёр</button>
          </div>
        ):(
          <>
            <div className="flex items-center justify-between mb-4"><span className="text-[14px] font-semibold">+ Таъминотчии нав</span><button onClick={onClose} className="text-gray-400 text-xl">✕</button></div>
            <div className="space-y-3">
              <div><label className="text-[11px] text-gray-400 block mb-1">Ном*</label><input className={inp} value={name} onChange={e=>setName(e.target.value)} placeholder="Рустамов Алиҷон"/></div>
              <div><label className="text-[11px] text-gray-400 block mb-1">Мансаб</label><input className={inp} value={pos} onChange={e=>setPos(e.target.value)} placeholder="Таъминотчӣ"/></div>
              <div><label className="text-[11px] text-gray-400 block mb-1">Телефон</label><input className={inp} value={phone} onChange={e=>setPhone(e.target.value)} placeholder="+992 9XX XX-XX-XX"/></div>
              <div className="border-t border-gray-100 pt-3">
                <div className="text-[11px] font-medium text-gray-500 mb-2">🔐 Аккаунт барои вуруд</div>
                <div className="space-y-2">
                  <div><label className="text-[11px] text-gray-400 block mb-1">Email*</label><input className={inp} value={email} onChange={e=>setEmail(e.target.value)} placeholder="rustamov@burji.tj" type="email"/></div>
                  <div><label className="text-[11px] text-gray-400 block mb-1">Парол*</label><input className={inp} value={password} onChange={e=>setPassword(e.target.value)} placeholder="min 6 белгӣ"/></div>
                </div>
              </div>
            </div>
            <div className="flex gap-2 mt-4">
              <button onClick={onClose} className="flex-1 py-2 border border-gray-200 rounded-xl text-[12px]">Бекор</button>
              <button onClick={save} className="flex-1 py-2 fin-btn-grad text-white rounded-xl text-[12px] font-semibold">Сохтан</button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

// ── SALARY PANEL ──────────────────────────────────────────────
function SalaryPanel({employees,salaryPayments,canEdit,isAdmin,addEmployee,updateEmployee,deleteEmployee,generateMonthlySalaries,paySalary,updateSalaryPayment,currentUser}:any) {
  const [view,setView]=useState("list");
  const [month,setMonth]=useState(new Date().toISOString().slice(0,7));
  const [form,setForm]=useState<any>({name:"",position:"",department:"office",salaryType:"fixed",salaryAmount:0,phone:"",hireDate:today(),isActive:true});
  const [editEmp,setEditEmp]=useState<any>(null);
  const inp="w-full px-3 py-2 border border-gray-100 rounded-xl text-[12px]";
  const pays=salaryPayments.filter((p:any)=>p.month===month);
  const paidTotal=pays.filter((p:any)=>p.isPaid).reduce((s:number,p:any)=>s+p.netAmount,0);
  const unpaidTotal=pays.filter((p:any)=>!p.isPaid).reduce((s:number,p:any)=>s+p.netAmount,0);
  const save=()=>{if(!form.name)return;if(editEmp)updateEmployee(editEmp.id,form);else addEmployee(form);setEditEmp(null);setView("list");setForm({name:"",position:"",department:"office",salaryType:"fixed",salaryAmount:0,phone:"",hireDate:today(),isActive:true});};
  return(
    <div>
      <div className="flex gap-2 mb-4 flex-wrap">
        {[["list","Кормандон"],["pays","Маош"],["add","+ Корманди нав"]].map(([k,l])=>(<button key={k} onClick={()=>{setView(k);if(k!=="add")setEditEmp(null);}} className={`px-4 py-2 rounded-xl text-[12px] ${view===k?"fin-btn-grad text-white":"border border-gray-200"}`}>{l}</button>))}
        {view==="pays"&&<><input type="month" className="px-3 py-2 border border-gray-200 rounded-xl text-[12px]" value={month} onChange={e=>setMonth(e.target.value)}/>{canEdit&&<button onClick={()=>generateMonthlySalaries(month)} className="px-4 py-2 bg-purple-600 text-white rounded-xl text-[12px]">⚡ Авто</button>}</>}
      </div>
      {view==="list"&&<div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">{employees.map((e:any)=>(<div key={e.id} className="bg-white border border-gray-100 rounded-2xl p-4"><div className="flex justify-between mb-2"><div><div className="text-[13px] font-semibold">{e.name}</div><div className="text-[11px] text-gray-400">{e.position}</div></div>{isAdmin&&<div className="flex gap-1"><button onClick={()=>{setEditEmp(e);setForm({...e});setView("add");}} className="w-7 h-7 border border-gray-200 rounded-lg flex items-center justify-center text-[10px]">✏️</button><button onClick={()=>{if(window.confirm(`«${e.name}» ҳазф?`))deleteEmployee(e.id);}} className="w-7 h-7 border border-red-100 rounded-lg flex items-center justify-center text-[10px] hover:bg-red-50">🗑</button></div>}</div><div className="text-[14px] font-bold">{e.salaryAmount.toLocaleString()} TJS</div></div>))} {employees.length===0&&<div className="col-span-3 text-center py-10 text-gray-400 text-[12px]">Кормандон нест</div>}</div>}
      {view==="pays"&&<div><div className="grid grid-cols-3 gap-2 mb-4">{[{l:"Ҷамъ",v:paidTotal+unpaidTotal},{l:"Пардохт",v:paidTotal,c:"text-green-600"},{l:"Нопардохт",v:unpaidTotal,c:unpaidTotal>0?"text-red-600":"text-green-600"}].map(k=>(<div key={k.l} className="bg-white border border-gray-100 rounded-xl p-3 text-center"><div className="text-[10px] text-gray-400">{k.l}</div><div className={`text-[13px] font-bold ${(k as any).c??""}`}>{k.v.toLocaleString()} TJS</div></div>))}</div><div className="bg-white border border-gray-100 rounded-2xl overflow-hidden"><table className="w-full text-[12px]"><thead><tr className="border-b border-gray-100">{["Корманд","Маош","Бонус","Ҷарима","Соф","Ҳолат",""].map(h=><th key={h} className="text-left py-2.5 px-3 text-gray-400 font-medium">{h}</th>)}</tr></thead><tbody>{pays.length===0&&<tr><td colSpan={7} className="text-center py-8 text-gray-400">«Авто» кнопка клик кунед</td></tr>}{pays.map((p:any)=>{const emp=employees.find((e:any)=>e.id===p.employeeId);return(<tr key={p.id} className="border-b border-gray-50"><td className="py-2.5 px-3 font-medium">{emp?.name??"-"}</td><td className="py-2.5 px-3">{p.baseAmount.toLocaleString()}</td><td className="py-2.5 px-3 text-green-600">{p.bonus>0?"+"+p.bonus:"-"}</td><td className="py-2.5 px-3 text-red-500">{p.deductions>0?"-"+p.deductions:"-"}</td><td className="py-2.5 px-3 font-bold">{p.netAmount.toLocaleString()} TJS</td><td className="py-2.5 px-3"><span className={`text-[10px] px-2 py-0.5 rounded-full ${p.isPaid?"bg-green-50 text-green-700":"bg-amber-50 text-amber-700"}`}>{p.isPaid?"✓ Пардохт":"Кутиш"}</span></td><td className="py-2.5 px-3">{!p.isPaid&&canEdit&&<button onClick={()=>paySalary(p.id)} className="text-[11px] px-3 py-1 bg-green-50 text-green-700 border border-green-200 rounded-lg">Пардохт</button>}</td></tr>);})}</tbody></table></div></div>}
      {(view==="add"||editEmp)&&<div className="bg-white border border-gray-100 rounded-2xl p-5 max-w-lg"><div className="text-[14px] font-semibold mb-4">{editEmp?"Таҳрир":"Корманди нав"}</div><div className="space-y-3"><div><label className="text-[11px] text-gray-400 block mb-1">Ном*</label><input className={inp} value={form.name} onChange={e=>setForm((f:any)=>({...f,name:e.target.value}))}/></div><div className="grid grid-cols-2 gap-2"><div><label className="text-[11px] text-gray-400 block mb-1">Мансаб</label><input className={inp} value={form.position} onChange={e=>setForm((f:any)=>({...f,position:e.target.value}))}/></div><div><label className="text-[11px] text-gray-400 block mb-1">Маош (TJS)</label><input type="number" className={inp} value={form.salaryAmount} onChange={e=>setForm((f:any)=>({...f,salaryAmount:+e.target.value}))}/></div></div><div><label className="text-[11px] text-gray-400 block mb-1">Телефон</label><input className={inp} value={form.phone||""} onChange={e=>setForm((f:any)=>({...f,phone:e.target.value}))}/></div><label className="flex items-center gap-2 text-[12px]"><input type="checkbox" checked={form.isActive} onChange={e=>setForm((f:any)=>({...f,isActive:e.target.checked}))}/>Фаъол</label></div><div className="flex gap-2 mt-4"><button onClick={()=>{setView("list");setEditEmp(null);}} className="flex-1 py-2 border border-gray-200 rounded-xl text-[12px]">Бекор</button><button onClick={save} className="flex-1 py-2 fin-btn-grad text-white rounded-xl text-[12px] font-semibold">Сабт</button></div></div>}
    </div>
  );
}

// ── INVOICES PANEL ────────────────────────────────────────────
function InvoicesPanel({invoices,suppliers,projects,canEdit,addInvoice,updateInvoice,payInvoice,deleteInvoice,currentUser}:any) {
  const [filter,setFilter]=useState("all");
  const [showAdd,setShowAdd]=useState(false);
  const [payId,setPayId]=useState<string|null>(null);
  const [payAmt,setPayAmt]=useState("");
  const list=invoices.filter((i:any)=>filter==="all"||i.status===filter||i.type===filter);
  const SCLS:Record<string,string>={draft:"bg-gray-100 text-gray-600",sent:"bg-blue-50 text-blue-700",partial:"bg-amber-50 text-amber-700",paid:"bg-green-50 text-green-700",overdue:"bg-red-50 text-red-700"};
  const SLBL:Record<string,string>={draft:"Черновик",sent:"Фиристода",partial:"Қисман",paid:"Пардохт",overdue:"Таъхир"};
  return(<div>
    <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
      <div className="flex gap-1 flex-wrap">{[["all","Ҳама"],["incoming","Воридӣ"],["outgoing","Хуруҷӣ"],["overdue","Таъхир"],["paid","Пардохт"]].map(([k,l])=>(<button key={k} onClick={()=>setFilter(k)} className={`px-3 py-1.5 rounded-lg text-[11px] border ${filter===k?"fin-btn-grad text-white border-transparent":"border-gray-200"}`}>{l}</button>))}</div>
      {canEdit&&<button onClick={()=>setShowAdd(true)} className="px-4 py-2 fin-btn-grad text-white rounded-xl text-[12px]">+ Счёт</button>}
    </div>
    <div className="bg-white border border-gray-100 rounded-2xl overflow-hidden">
      <table className="w-full text-[12px]"><thead><tr className="border-b border-gray-100">{["№","Намуд","Таъминкор","Сана","Мӯҳлат","Ҷамъ","Пардохт","Ҳолат",""].map(h=><th key={h} className="text-left py-2.5 px-3 text-gray-400 font-medium">{h}</th>)}</tr></thead>
      <tbody>{list.length===0&&<tr><td colSpan={9} className="text-center py-8 text-gray-400">Счётҳо нест</td></tr>}{list.map((inv:any)=>{const ov=new Date(inv.dueDate)<new Date()&&inv.status!=="paid";const sk=ov?"overdue":inv.status;return(<tr key={inv.id} className="border-b border-gray-50 hover:bg-gray-50"><td className="py-2.5 px-3 font-mono">{inv.number}</td><td className="py-2.5 px-3"><span className={`text-[10px] px-2 py-0.5 rounded-full ${inv.type==="incoming"?"bg-red-50 text-red-700":"bg-green-50 text-green-700"}`}>{inv.type==="incoming"?"Воридӣ":"Хуруҷӣ"}</span></td><td className="py-2.5 px-3 font-medium">{inv.supplierName}</td><td className="py-2.5 px-3 text-gray-500">{inv.date}</td><td className={`py-2.5 px-3 ${ov?"text-red-600 font-medium":""}`}>{inv.dueDate}</td><td className="py-2.5 px-3 font-semibold">{inv.totalAmount.toLocaleString()}</td><td className="py-2.5 px-3 text-green-600">{inv.paidAmount.toLocaleString()}</td><td className="py-2.5 px-3"><span className={`text-[10px] px-2 py-0.5 rounded-full font-medium ${SCLS[sk]??""}`}>{SLBL[sk]??sk}</span></td><td className="py-2.5 px-3 flex gap-1">{inv.status!=="paid"&&canEdit&&<button onClick={()=>{setPayId(inv.id);setPayAmt(String(inv.totalAmount-inv.paidAmount));}} className="text-[10px] px-2 py-0.5 bg-green-50 text-green-700 border border-green-200 rounded">Пардохт</button>}<button onClick={()=>{if(window.confirm("Ҳазф?"))deleteInvoice(inv.id);}} className="text-[10px] text-red-400 hover:text-red-600">🗑</button></td></tr>);})}</tbody></table>
    </div>
    {payId&&<div className="fixed inset-0 bg-black/30 z-50 flex items-center justify-center p-4"><div className="bg-white rounded-2xl w-full max-w-sm p-5"><div className="text-[14px] font-semibold mb-4">Пардохти счёт</div><input type="number" className="w-full px-3 py-2 border border-gray-100 rounded-xl text-[12px] mb-4" value={payAmt} onChange={e=>setPayAmt(e.target.value)}/><div className="flex gap-2"><button onClick={()=>setPayId(null)} className="flex-1 py-2 border border-gray-200 rounded-xl text-[12px]">Бекор</button><button onClick={()=>{payInvoice(payId,+payAmt);setPayId(null);}} className="flex-1 py-2 bg-green-600 text-white rounded-xl text-[12px] font-semibold">✓ Пардохт</button></div></div></div>}
    {showAdd&&<AddInvModal onClose={()=>setShowAdd(false)} onAdd={(inv:any)=>{addInvoice({...inv,paidAmount:0,status:"sent",createdBy:currentUser?.name??""});setShowAdd(false);}} suppliers={suppliers} projects={projects}/>}
  </div>);
}

function AddInvModal({onClose,onAdd,suppliers,projects}:any) {
  const n=Math.floor(Math.random()*900)+100;
  const [form,setForm]=useState<any>({number:`СФ-2026-${n}`,type:"incoming",supplierName:"",supplierId:"",date:today(),dueDate:"",projectId:"",notes:"",items:[{id:"1",name:"",unit:"дона",qty:1,price:0,total:0}]});
  const inp="w-full px-3 py-2 border border-gray-100 rounded-xl text-[12px]";
  const upd=(idx:number,k:string,v:any)=>{const it=[...form.items];it[idx]={...it[idx],[k]:v};if(k==="qty"||k==="price")it[idx].total=it[idx].qty*it[idx].price;setForm((p:any)=>({...p,items:it}));};
  const total=form.items.reduce((a:number,i:any)=>a+i.total,0);
  return(<div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4"><div className="bg-white rounded-2xl w-full max-w-lg shadow-xl overflow-y-auto" style={{maxHeight:"90vh"}}>
    <div className="flex items-center justify-between px-5 py-4 border-b sticky top-0 bg-white"><span className="text-[14px] font-semibold">Счёт-фактура</span><button onClick={onClose} className="text-gray-400 text-xl">✕</button></div>
    <div className="p-5 space-y-3">
      <div className="grid grid-cols-2 gap-2"><div><label className="text-[11px] text-gray-400 block mb-1">№</label><input className={inp} value={form.number} onChange={e=>setForm((p:any)=>({...p,number:e.target.value}))}/></div><div><label className="text-[11px] text-gray-400 block mb-1">Сана</label><input type="date" className={inp} value={form.date} onChange={e=>setForm((p:any)=>({...p,date:e.target.value}))}/></div></div>
      <div><label className="text-[11px] text-gray-400 block mb-1">Таъминкор/Харидор*</label><input className={inp} value={form.supplierName} onChange={e=>setForm((p:any)=>({...p,supplierName:e.target.value}))} placeholder="Ном..."/></div>
      <div className="grid grid-cols-2 gap-2"><div><label className="text-[11px] text-gray-400 block mb-1">Мӯҳлат</label><input type="date" className={inp} value={form.dueDate} onChange={e=>setForm((p:any)=>({...p,dueDate:e.target.value}))}/></div><div><label className="text-[11px] text-gray-400 block mb-1">Объект</label><select className={inp} value={form.projectId} onChange={e=>setForm((p:any)=>({...p,projectId:+e.target.value||undefined}))}><option value="">—</option>{projects.map((p:any)=><option key={p.id} value={p.id}>{p.name}</option>)}</select></div></div>
      <div>{form.items.map((item:any,idx:number)=>(<div key={idx} className="grid grid-cols-12 gap-1 items-center mb-1"><input className="col-span-4 px-2 py-1.5 border border-gray-100 rounded-lg text-[11px]" value={item.name} onChange={e=>upd(idx,"name",e.target.value)} placeholder="Ном..."/><input className="col-span-2 px-2 py-1.5 border border-gray-100 rounded-lg text-[11px]" value={item.unit} onChange={e=>upd(idx,"unit",e.target.value)}/><input type="number" className="col-span-2 px-2 py-1.5 border border-gray-100 rounded-lg text-[11px]" value={item.qty} onChange={e=>upd(idx,"qty",+e.target.value)}/><input type="number" className="col-span-2 px-2 py-1.5 border border-gray-100 rounded-lg text-[11px]" value={item.price} onChange={e=>upd(idx,"price",+e.target.value)}/><div className="col-span-1 text-[10px] text-center">{item.total>0?item.total.toLocaleString():""}</div><button onClick={()=>setForm((p:any)=>({...p,items:p.items.filter((_:any,i:number)=>i!==idx)}))} className="col-span-1 text-red-400 text-[11px]">✕</button></div>))}<button onClick={()=>setForm((p:any)=>({...p,items:[...p.items,{id:Date.now()+"",name:"",unit:"дона",qty:1,price:0,total:0}]}))} className="text-[11px] text-blue-600 hover:underline">+ Хат</button></div>
      <div className="bg-gray-50 rounded-xl px-4 py-2 flex justify-between text-[12px]"><span>Ҷамъ:</span><span className="font-bold">{total.toLocaleString()} TJS</span></div>
    </div>
    <div className="px-5 pb-5 flex gap-2"><button onClick={onClose} className="flex-1 py-2 border border-gray-200 rounded-xl text-[12px]">Бекор</button><button onClick={()=>{if(!form.supplierName||!form.dueDate)return;onAdd({...form,totalAmount:total,items:form.items.filter((i:any)=>i.name)});}} className="flex-1 py-2 fin-btn-grad text-white rounded-xl text-[12px] font-semibold">Сохтан</button></div>
  </div></div>);
}

// ── TAXES PANEL ───────────────────────────────────────────────
function TaxesPanel({taxRecords,canEdit,addTaxRecord,payTax}:any) {
  const [showAdd,setShowAdd]=useState(false);
  const [form,setForm]=useState({type:"income_tax",name:"",period:"",amount:0,dueDate:""});
  const inp="w-full px-3 py-2 border border-gray-100 rounded-xl text-[12px]";
  const TLBL:Record<string,string>={income_tax:"Андози даромад",vat:"ААИ",salary_tax:"Андози маош",property_tax:"Андози амвол",other:"Дигар"};
  return(<div>
    <div className="flex items-center justify-between mb-4"><div className="text-[14px] font-semibold">Андозҳо</div>{canEdit&&<button onClick={()=>setShowAdd(true)} className="px-4 py-2 fin-btn-grad text-white rounded-xl text-[12px]">+ Андоз</button>}</div>
    <div className="bg-white border border-gray-100 rounded-2xl overflow-hidden">
      <table className="w-full text-[12px]"><thead><tr className="border-b border-gray-100">{["Намуд","Давра","Маблағ","Мӯҳлат","Ҳолат",""].map(h=><th key={h} className="text-left py-2.5 px-4 text-gray-400 font-medium">{h}</th>)}</tr></thead>
      <tbody>{taxRecords.length===0&&<tr><td colSpan={6} className="text-center py-8 text-gray-400">Андозҳо нест</td></tr>}{taxRecords.map((t:any)=>{const ov=!t.isPaid&&new Date(t.dueDate)<new Date();return(<tr key={t.id} className="border-b border-gray-50 hover:bg-gray-50"><td className="py-2.5 px-4 font-medium">{t.name||TLBL[t.type]||t.type}</td><td className="py-2.5 px-4 text-gray-500">{t.period}</td><td className="py-2.5 px-4 font-semibold">{t.amount.toLocaleString()} TJS</td><td className={`py-2.5 px-4 ${ov?"text-red-600 font-medium":""}`}>{t.dueDate}</td><td className="py-2.5 px-4"><span className={`text-[10px] px-2 py-0.5 rounded-full ${t.isPaid?"bg-green-50 text-green-700":ov?"bg-red-50 text-red-700":"bg-amber-50 text-amber-700"}`}>{t.isPaid?"✓":ov?"Таъхир":"Кутиш"}</span></td><td className="py-2.5 px-4">{!t.isPaid&&canEdit&&<button onClick={()=>payTax(t.id)} className="text-[11px] px-3 py-1 bg-green-50 text-green-700 border border-green-200 rounded-lg">Пардохт</button>}</td></tr>);})}</tbody></table>
    </div>
    {showAdd&&<div className="fixed inset-0 bg-black/30 z-50 flex items-center justify-center p-4"><div className="bg-white rounded-2xl w-full max-w-sm p-5"><div className="flex items-center justify-between mb-4"><span className="text-[14px] font-semibold">+ Андоз</span><button onClick={()=>setShowAdd(false)} className="text-gray-400 text-xl">✕</button></div><div className="space-y-3"><div><label className="text-[11px] text-gray-400 block mb-1">Намуд</label><select className={inp} value={form.type} onChange={e=>setForm(f=>({...f,type:e.target.value}))}>{Object.entries(TLBL).map(([k,l])=><option key={k} value={k}>{l}</option>)}</select></div><div><label className="text-[11px] text-gray-400 block mb-1">Ном</label><input className={inp} value={form.name} onChange={e=>setForm(f=>({...f,name:e.target.value}))} placeholder="ААИ Q1 2026"/></div><div className="grid grid-cols-2 gap-2"><div><label className="text-[11px] text-gray-400 block mb-1">Давра</label><input className={inp} value={form.period} onChange={e=>setForm(f=>({...f,period:e.target.value}))} placeholder="Q1 2026"/></div><div><label className="text-[11px] text-gray-400 block mb-1">Маблағ</label><input type="number" className={inp} value={form.amount} onChange={e=>setForm(f=>({...f,amount:+e.target.value}))}/></div></div><div><label className="text-[11px] text-gray-400 block mb-1">Мӯҳлат</label><input type="date" className={inp} value={form.dueDate} onChange={e=>setForm(f=>({...f,dueDate:e.target.value}))}/></div></div><div className="flex gap-2 mt-4"><button onClick={()=>setShowAdd(false)} className="flex-1 py-2 border border-gray-200 rounded-xl text-[12px]">Бекор</button><button onClick={()=>{if(!form.amount||!form.dueDate)return;addTaxRecord(form);setShowAdd(false);setForm({type:"income_tax",name:"",period:"",amount:0,dueDate:""});}} className="flex-1 py-2 fin-btn-grad text-white rounded-xl text-[12px] font-semibold">Илова</button></div></div></div>}
  </div>);
}

// ── SETTINGS PANEL ────────────────────────────────────────────
function SettingsPanel({ALL_CATS,BASE_CATS,customCats,customObjs,ALL_OBJS,onAddCat,onRemoveCat,onAddObj,onRemoveObj,initialBalance,setInitialBalance}:any) {
  const [newCatLabel,setNewCatLabel]=useState("");
  const [newCatType,setNewCatType]=useState<"income"|"expense"|"both">("expense");
  const [newCatColor,setNewCatColor]=useState("#6366f1");
  const [newObj,setNewObj]=useState("");
  const [cash,setCash]=useState(String(initialBalance?.cash??0));
  const [card,setCard]=useState(String(initialBalance?.card??0));
  const [saved,setSaved]=useState(false);
  const inp="w-full px-3 py-2 border border-gray-100 rounded-xl text-[12px]";
  const saveBalance=()=>{setInitialBalance(+cash||0,+card||0);setSaved(true);setTimeout(()=>setSaved(false),2000);};
  return(<div className="flex flex-col gap-4">
    <div className="bg-white border border-gray-100 rounded-2xl p-5"><div className="text-[13px] font-semibold mb-3">💼 Балансаи ибтидоӣ</div><div className="grid grid-cols-2 gap-3 mb-3"><div><label className="text-[11px] text-gray-400 block mb-1">💵 Касса</label><input type="number" className={inp} value={cash} onChange={e=>setCash(e.target.value)}/></div><div><label className="text-[11px] text-gray-400 block mb-1">🏦 Банк</label><input type="number" className={inp} value={card} onChange={e=>setCard(e.target.value)}/></div></div><button onClick={saveBalance} className={`w-full py-2 rounded-xl text-[12px] font-semibold ${saved?"bg-green-600 text-white":"fin-btn-grad text-white"}`}>{saved?"✓ Сабт шуд!":"Сабт кардан"}</button></div>
    <div className="bg-white border border-gray-100 rounded-2xl p-5"><div className="text-[13px] font-semibold mb-3">🏗 Объектҳои иловагӣ</div>
      <div className="flex gap-2 mb-3"><input className="flex-1 px-3 py-2 border border-gray-100 rounded-xl text-[12px]" value={newObj} onChange={e=>setNewObj(e.target.value)} placeholder="Масалан: Иҷора, ТРЗ..."/><button onClick={()=>{if(!newObj.trim())return;onAddObj(newObj.trim());setNewObj("");}} className="px-4 py-2 fin-btn-grad text-white rounded-xl text-[12px]">+ Илова</button></div>
      <div className="flex flex-wrap gap-2">{customObjs.map((o:string)=>(<div key={o} className="flex items-center gap-1.5 px-3 py-1.5 bg-gray-100 rounded-full text-[11px]"><span>{o}</span><button onClick={()=>onRemoveObj(o)} className="text-gray-400 hover:text-red-400">✕</button></div>))}</div>
      {customObjs.length===0&&<div className="text-[11px] text-gray-400">Иловагӣ объектҳо нест</div>}
    </div>
    <div className="bg-white border border-gray-100 rounded-2xl p-5"><div className="text-[13px] font-semibold mb-3">🏷 Категорияҳои иловагӣ</div>
      <div className="grid grid-cols-3 gap-2 mb-3">
        <input className="px-3 py-2 border border-gray-100 rounded-xl text-[12px]" value={newCatLabel} onChange={e=>setNewCatLabel(e.target.value)} placeholder="Ном..."/>
        <select className="px-3 py-2 border border-gray-100 rounded-xl text-[12px]" value={newCatType} onChange={e=>setNewCatType(e.target.value as any)}><option value="expense">Харҷ</option><option value="income">Даромад</option><option value="both">Ҳар ду</option></select>
        <div className="flex gap-2"><input type="color" className="w-10 h-10 border border-gray-100 rounded-xl cursor-pointer" value={newCatColor} onChange={e=>setNewCatColor(e.target.value)}/><button onClick={()=>{if(!newCatLabel.trim())return;onAddCat("cat_"+Date.now(),newCatLabel.trim(),newCatType,newCatColor);setNewCatLabel("");}} className="flex-1 px-3 py-2 fin-btn-grad text-white rounded-xl text-[12px]">+</button></div>
      </div>
      <div className="flex flex-col gap-2">{Object.entries(customCats).map(([key,cat]:any)=>(<div key={key} className="flex items-center justify-between px-3 py-2 rounded-xl" style={{background:cat.color+"18"}}><div className="flex items-center gap-2"><div className="w-2.5 h-2.5 rounded-sm" style={{background:cat.color}}/><span className="text-[12px] font-medium">{cat.label}</span><span className="text-[10px] text-gray-400">{cat.type==="income"?"Даромад":cat.type==="expense"?"Харҷ":"Ҳар ду"}</span></div><button onClick={()=>onRemoveCat(key)} className="text-gray-300 hover:text-red-400 text-[11px]">🗑</button></div>))}</div>
      <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-2">{Object.entries(BASE_CATS).map(([k,v]:any)=>(<div key={k} className="flex items-center gap-1.5 px-2 py-1.5 bg-gray-50 rounded-lg"><div className="w-2 h-2 rounded-sm" style={{background:v.color}}/><span className="text-[11px]">{v.label}</span></div>))}</div>
    </div>
  </div>);
}

// ── ADD TX MODAL ──────────────────────────────────────────────
function AddTxModal({projects,ALL_CATS,ALL_OBJS,stock,suppliers,onClose,onAdd,userName}:any) {
  const [form,setForm]=useState({
    type:"expense" as "income"|"expense",
    category:"purchase",amount:"",description:"",date:today(),
    projectId:"",method:"Ғайринақдӣ",
    stockItemId:"",stockQty:"",stockSuppId:"",stockPrice:"",
    paymentStatus:"paid" as "paid"|"debt"|"advance",
    paidAmount:"",
  });
  const inp="w-full px-3 py-2 border border-gray-100 rounded-xl text-[12px]";
  const ff=(k:string)=>(v:any)=>setForm((p:any)=>({...p,[k]:v}));
  const cats=Object.entries(ALL_CATS).filter(([,v]:any)=>v.type==="both"||v.type===form.type);
  const isPurchase=form.category==="purchase";
  const selectedStock=stock?.find((s:any)=>s.id===form.stockItemId);
  const unitPrice=+form.stockPrice||selectedStock?.pricePerUnit||0;
  const autoAmount=isPurchase&&form.stockQty&&unitPrice?(+form.stockQty*unitPrice).toFixed(0):form.amount;

  const save=()=>{
    const amt=isPurchase?+(autoAmount||form.amount):+form.amount;
    if(!amt){alert("Маблағро ворид кунед");return;}
    const desc=isPurchase&&selectedStock?`${selectedStock.name} ${form.stockQty}${selectedStock.unit}`:form.description;
    if(!desc){alert("Тавсифро ворид кунед");return;}
    const pid=form.projectId?+form.projectId:undefined;
    const tx={type:form.type,category:form.category as any,amount:amt,currency:"TJS" as any,amountTJS:amt,description:desc,date:form.date,projectId:pid,createdBy:userName,method:form.method};
    const stockIn=isPurchase&&form.stockItemId&&form.stockQty?{itemId:form.stockItemId,qty:+form.stockQty,price:unitPrice,suppId:form.stockSuppId,date:form.date,paymentStatus:form.paymentStatus,paidAmount:form.paymentStatus==="advance"?+form.paidAmount||0:undefined}:undefined;
    onAdd(tx,stockIn);
  };

  return(
    <div className="fin-modal-overlay fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
      <div className="fin-modal-card bg-white rounded-2xl w-full max-w-md shadow-2xl max-h-[90vh] overflow-y-auto">
        <div className="fin-modal-head flex items-center justify-between px-5 py-4 sticky top-0 z-10">
          <span style={{color:"#fff",fontSize:14,fontWeight:700,position:"relative",zIndex:1}}>💰 Амалиёти нав</span>
          <button onClick={onClose} style={{color:"rgba(255,255,255,.7)",fontSize:20,position:"relative",zIndex:1,lineHeight:1}} className="hover:text-white transition-colors">✕</button>
        </div>
        <div className="p-5 space-y-3">
          <div className="flex gap-2">
            {(["income","expense"] as const).map(t=>(
              <button key={t} onClick={()=>{ff("type")(t);ff("category")(t==="income"?"sales":"purchase");}}
                className={`fin-type-btn ${form.type===t?(t==="income"?"active-income":"active-expense"):""}`}>
                {t==="income"?"💰 Даромад":"💸 Харҷ / Харид"}
              </button>
            ))}
          </div>
          <div><label className="text-[11px] text-gray-400 block mb-1">Категория</label>
            <select className="fin-input" value={form.category} onChange={e=>ff("category")(e.target.value)}>
              {cats.map(([k,v]:any)=><option key={k} value={k}>{v.label}</option>)}
            </select></div>
          {isPurchase&&(
            <div className="bg-blue-50 border border-blue-100 rounded-xl p-3 space-y-2 fin-fade-up">
              <div className="text-[11px] font-semibold text-blue-700">📦 Маводи харидашуда → Анбор</div>
              <select className="fin-input" value={form.stockItemId} onChange={e=>ff("stockItemId")(e.target.value)}>
                <option value="">— Мол интихоб кунед —</option>
                {stock?.map((s:any)=><option key={s.id} value={s.id}>{s.icon} {s.name} · {s.currentQty} {s.unit}</option>)}
              </select>
              <div className="grid grid-cols-2 gap-2">
                <div><label className="text-[10px] text-gray-500 block mb-1">Миқдор</label><input type="number" className="fin-input" value={form.stockQty} onChange={e=>ff("stockQty")(e.target.value)} placeholder="0"/></div>
                <div><label className="text-[10px] text-gray-500 block mb-1">Нарх/ягон</label><input type="number" className="fin-input" value={form.stockPrice} onChange={e=>ff("stockPrice")(e.target.value)} placeholder={String(selectedStock?.pricePerUnit||0)}/></div>
              </div>
              {form.stockQty&&unitPrice>0&&<div className="text-[12px] font-semibold text-blue-800 bg-white rounded-lg px-3 py-2 fin-fade-up">💰 Ҷамъ: {(+form.stockQty*unitPrice).toLocaleString()} TJS</div>}
              <div><label className="text-[10px] text-gray-500 block mb-1">Ҳолати пардохт</label>
                <div className="grid grid-cols-3 gap-1.5">
                  {([["paid","✅ Пардохт"],["debt","🔴 Қарз"],["advance","⬆️ Аванс"]] as const).map(([v,l])=>(
                    <button key={v} type="button" onClick={()=>ff("paymentStatus")(v)}
                      className={`fin-pay-btn ${form.paymentStatus===v?"active":""}`}>{l}</button>
                  ))}
                </div></div>
              {form.paymentStatus==="advance"&&<div className="fin-fade-up"><label className="text-[10px] text-gray-500 block mb-1">Аванс миқдор</label><input type="number" className="fin-input" value={form.paidAmount} onChange={e=>ff("paidAmount")(e.target.value)} placeholder="0"/></div>}
              {form.paymentStatus==="debt"&&<div className="text-[11px] text-amber-700 bg-amber-50 rounded-lg px-3 py-2 fin-fade-up">⚠️ Товар ба анбор меравад, қарз дар Кредиторка зафт мешавад</div>}
              <select className="fin-input" value={form.stockSuppId} onChange={e=>ff("stockSuppId")(e.target.value)}>
                <option value="">— Таъминкор —</option>
                {suppliers?.map((s:any)=><option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </div>
          )}
          {!isPurchase&&<div><label className="text-[11px] text-gray-400 block mb-1">Маблағ (TJS)*</label><input type="number" className="fin-input" value={form.amount} onChange={e=>ff("amount")(e.target.value)} placeholder="0"/></div>}
          <div><label className="text-[11px] text-gray-400 block mb-1">{isPurchase?"Қайд (ихтиёрӣ)":"Тавсиф*"}</label><input className="fin-input" value={form.description} onChange={e=>ff("description")(e.target.value)} placeholder={isPurchase?"Иловагӣ...":"Тавсиф..."}/></div>
          <div><label className="text-[11px] text-gray-400 block mb-1">Объект</label><select className="fin-input" value={form.projectId} onChange={e=>ff("projectId")(e.target.value)}><option value="">—</option>{ALL_OBJS.map((o:any)=><option key={o.id} value={o.id}>{o.label}</option>)}</select></div>
          <div className="grid grid-cols-2 gap-2">
            <div><label className="text-[11px] text-gray-400 block mb-1">Сана</label><input type="date" className="fin-input" value={form.date} onChange={e=>ff("date")(e.target.value)}/></div>
            <div><label className="text-[11px] text-gray-400 block mb-1">Усул</label><select className="fin-input" value={form.method} onChange={e=>ff("method")(e.target.value)}><option>Ғайринақдӣ</option><option>Нақдӣ</option><option>Бартер</option></select></div>
          </div>
        </div>
        <div className="px-5 pb-5 flex gap-2 sticky bottom-0 bg-white border-t border-gray-50 pt-3">
          <button onClick={onClose} className="fin-cancel-btn flex-1 py-2.5 border border-gray-200 rounded-xl text-[12px] text-gray-500">Бекор</button>
          <button onClick={save} className="fin-save-btn flex-1 py-2.5 rounded-xl text-[12px] font-semibold border-none cursor-pointer">
            {isPurchase?form.paymentStatus==="debt"?"💾 Сабт → Қарз":form.paymentStatus==="advance"?"💾 Аванс":"💾 Сабт → Анбор":"💾 Сабт"}
          </button>
        </div>
      </div>
    </div>
  );
}

// ── CASH FLOW PANEL ───────────────────────────────────────────
function CashFlowPanel({financeTx,projects,initialBalance}:any) {
  const CASH_FLOW_START="2026-01-01";
  const [selMonth,setSelMonth]=useState<string|null>(null);
  const txFiltered=(financeTx||[]).filter((t:any)=>t.date>=CASH_FLOW_START);
  const byMonth:Record<string,{income:number;expense:number;txs:any[]}>={};
  txFiltered.forEach((t:any)=>{
    const m=(t.date||"").slice(0,7); if(!m)return;
    if(!byMonth[m])byMonth[m]={income:0,expense:0,txs:[]};
    if(t.type==="income")byMonth[m].income+=t.amountTJS||0;
    else byMonth[m].expense+=t.amountTJS||0;
    byMonth[m].txs.push(t);
  });
  const months=Object.keys(byMonth).sort();
  const initBal=(initialBalance?.cash||0)+(initialBalance?.card||0);
  let runBal=initBal;
  const monthRows=months.map(m=>{
    const open=runBal; runBal=runBal+byMonth[m].income-byMonth[m].expense;
    return{month:m,open,income:byMonth[m].income,expense:byMonth[m].expense,close:runBal,txs:byMonth[m].txs};
  });
  const totalIncome=monthRows.reduce((s,r)=>s+r.income,0);
  const totalExpense=monthRows.reduce((s,r)=>s+r.expense,0);
  const finalBal=initBal+totalIncome-totalExpense;
  const fmt=(n:number)=>n.toLocaleString("ru");
  const mLabel=(m:string)=>{const[y,mo]=m.split("-");const names=["","Янв","Фев","Мар","Апр","Май","Июн","Июл","Авг","Сен","Окт","Ноя","Дек"];return`${names[+mo]} ${y}`;};
  const [chartActive,setChartActive]=useState(false);
  useEffect(()=>{ const t=setTimeout(()=>setChartActive(true),150); return ()=>clearTimeout(t); },[]);
  const maxFlow=Math.max(...monthRows.map(r=>Math.max(r.income,r.expense)),1);
  return(
    <div className="space-y-4">
      <div className="grid grid-cols-4 gap-3">
        {[{label:"Балансии ибтидоӣ",val:initBal,color:"text-gray-700",icon:"💼"},{label:"Умумии даромад",val:totalIncome,color:"text-green-600",icon:"📈"},{label:"Умумии харҷ",val:totalExpense,color:"text-red-500",icon:"📉"},{label:"Балансии ҷорӣ",val:finalBal,color:finalBal>=0?"text-blue-600":"text-red-600",icon:"🏦"}].map((s,i)=>(
          <div key={s.label} className="fin-fade-up bg-white border border-gray-100 rounded-2xl px-4 py-3" style={{animationDelay:`${i*0.06}s`}}>
            <div className="text-[10px] text-gray-400 mb-1">{s.icon} {s.label}</div>
            <div className={`text-[16px] font-bold ${s.color}`}>{fmt(s.val)} TJS</div>
          </div>
        ))}
      </div>

      {/* Graphical bar chart — income vs expense per month */}
      {monthRows.length>0&&(
        <div className="fin-fade-up bg-white border border-gray-100 rounded-2xl p-5" style={{animationDelay:".12s"}}>
          <div className="flex items-center justify-between mb-4">
            <span className="text-[13px] font-semibold">📊 Графики ҷараёни пул (моҳ ба моҳ)</span>
            <div style={{display:"flex",gap:14,fontSize:10,color:"#94a3b8"}}>
              <span><span style={{display:"inline-block",width:8,height:8,borderRadius:2,background:"linear-gradient(135deg,#16a34a,#4ade80)",marginRight:4}}/>Даромад</span>
              <span><span style={{display:"inline-block",width:8,height:8,borderRadius:2,background:"linear-gradient(135deg,#dc2626,#fca5a5)",marginRight:4}}/>Харҷ</span>
            </div>
          </div>
          <div style={{display:"flex",alignItems:"flex-end",gap:14,height:160,overflowX:"auto",paddingBottom:4}}>
            {monthRows.map((r,i)=>(
              <div key={r.month} style={{display:"flex",flexDirection:"column",alignItems:"center",gap:6,minWidth:46,flex:"1 0 auto"}}>
                <div style={{display:"flex",alignItems:"flex-end",gap:3,height:120}}>
                  <div title={`Даромад: ${fmt(r.income)}`} style={{width:14,borderRadius:"4px 4px 0 0",background:"linear-gradient(180deg,#4ade80,#16a34a)",height:chartActive?`${Math.max(4,r.income/maxFlow*120)}px`:"0px",transition:`height .8s cubic-bezier(.2,.8,.25,1) ${i*0.05}s`}}/>
                  <div title={`Харҷ: ${fmt(r.expense)}`} style={{width:14,borderRadius:"4px 4px 0 0",background:"linear-gradient(180deg,#fca5a5,#dc2626)",height:chartActive?`${Math.max(4,r.expense/maxFlow*120)}px`:"0px",transition:`height .8s cubic-bezier(.2,.8,.25,1) ${i*0.05+0.08}s`}}/>
                </div>
                <span style={{fontSize:10,color:"#94a3b8",fontWeight:600,whiteSpace:"nowrap"}}>{mLabel(r.month)}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="bg-white border border-gray-100 rounded-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-3 border-b border-gray-50">
          <span className="text-[13px] font-semibold">Cash Flow — аз {CASH_FLOW_START}</span>
          <span className="text-[11px] text-gray-400">{months.length} моҳ</span>
        </div>
        <table className="w-full text-[12px]">
          <thead><tr className="bg-gray-50 text-[10px] text-gray-400 uppercase">
            <th className="text-left px-4 py-2.5">Моҳ</th><th className="text-right px-4 py-2.5">Боз. баланс</th>
            <th className="text-right px-4 py-2.5 text-green-600">Даромад</th><th className="text-right px-4 py-2.5 text-red-500">Харҷ</th>
            <th className="text-right px-4 py-2.5">Соф</th><th className="text-right px-4 py-2.5">Баст. баланс</th>
          </tr></thead>
          <tbody>
            {monthRows.length===0&&<tr><td colSpan={6} className="text-center py-10 text-gray-400">Маълумот аз {CASH_FLOW_START} мавҷуд нест</td></tr>}
            {monthRows.map(r=>{
              const net=r.income-r.expense;
              const isSel=selMonth===r.month;
              const dailyRows=isSel?Object.entries(r.txs.reduce((a:any,t:any)=>{const d=t.date||"";if(!a[d])a[d]={income:0,expense:0};if(t.type==="income")a[d].income+=t.amountTJS||0;else a[d].expense+=t.amountTJS||0;return a;},{})).sort(([a],[b])=>a.localeCompare(b)):[];
              return(
                <React.Fragment key={r.month}>
                  <tr className={`border-b border-gray-50 cursor-pointer transition-colors ${isSel?"bg-blue-50":"hover:bg-gray-50"}`} onClick={()=>setSelMonth(isSel?null:r.month)}>
                    <td className="px-4 py-3 font-medium">{mLabel(r.month)}</td>
                    <td className="px-4 py-3 text-right text-gray-500">{fmt(r.open)}</td>
                    <td className="px-4 py-3 text-right text-green-600 font-medium">+{fmt(r.income)}</td>
                    <td className="px-4 py-3 text-right text-red-500 font-medium">−{fmt(r.expense)}</td>
                    <td className={`px-4 py-3 text-right font-semibold ${net>=0?"text-green-600":"text-red-500"}`}>{net>=0?"+":""}{fmt(net)}</td>
                    <td className="px-4 py-3 text-right font-bold">{fmt(r.close)}</td>
                  </tr>
                  {isSel&&dailyRows.map(([d,v]:any)=>(
                    <tr key={d} className="bg-blue-50/50 border-b border-blue-100/50 text-[11px]">
                      <td className="px-4 py-1.5 pl-8 text-gray-500">{d}</td><td/>
                      <td className="px-4 py-1.5 text-right text-green-500">{v.income>0?`+${fmt(v.income)}`:"—"}</td>
                      <td className="px-4 py-1.5 text-right text-red-400">{v.expense>0?`−${fmt(v.expense)}`:"—"}</td>
                      <td className="px-4 py-1.5 text-right text-gray-600">{fmt(v.income-v.expense)}</td><td/>
                    </tr>
                  ))}
                </React.Fragment>
              );
            })}
          </tbody>
          {monthRows.length>0&&<tfoot><tr className="bg-gray-50 font-bold border-t-2 border-gray-200">
            <td className="px-4 py-3">Ҷамъ</td>
            <td className="px-4 py-3 text-right text-gray-500">{fmt(initBal)}</td>
            <td className="px-4 py-3 text-right text-green-600">+{fmt(totalIncome)}</td>
            <td className="px-4 py-3 text-right text-red-500">−{fmt(totalExpense)}</td>
            <td className={`px-4 py-3 text-right ${(totalIncome-totalExpense)>=0?"text-green-600":"text-red-500"}`}>{fmt(totalIncome-totalExpense)}</td>
            <td className="px-4 py-3 text-right text-blue-600">{fmt(finalBal)}</td>
          </tr></tfoot>}
        </table>
      </div>
    </div>
  );
}

// ── DEBTS PANEL (merged: Дебиторка + Кредиторка) ──────────────
function DebtsPanel({owedToUs,weOwe,netDebt,creditorsProps,debtorsProps}:any) {
  const [sub,setSub]=useState<"debtors"|"creditors">("debtors");
  const { lang } = useLangStore();
  const fmt=(n:number)=>n.toLocaleString("ru");
  return (
    <div className="space-y-4">
      {/* Summary strip + internal switch */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="grid grid-cols-3 gap-3 flex-1 min-w-[260px]">
          <div className="bg-green-50 rounded-2xl px-4 py-3">
            <div className="text-[10px] text-gray-500 mb-1">{tr("fin_owed_to_us",lang)}</div>
            <div className="text-[16px] font-bold text-green-600">{fmt(owedToUs)} TJS</div>
          </div>
          <div className="bg-red-50 rounded-2xl px-4 py-3">
            <div className="text-[10px] text-gray-500 mb-1">{tr("fin_we_owe",lang)}</div>
            <div className="text-[16px] font-bold text-red-600">{fmt(weOwe)} TJS</div>
          </div>
          <div className={`${netDebt>=0?"bg-blue-50":"bg-amber-50"} rounded-2xl px-4 py-3`}>
            <div className="text-[10px] text-gray-500 mb-1">{tr("net_label",lang)}</div>
            <div className={`text-[16px] font-bold ${netDebt>=0?"text-blue-600":"text-amber-600"}`}>{fmt(netDebt)} TJS</div>
          </div>
        </div>
        <div className="fin-nav-track" style={{flexShrink:0}}>
          <button onClick={()=>setSub("debtors")}   className={`fin-nav-tab${sub==="debtors"?" active":""}`}>📋 {tr("fin_debtors",lang)}</button>
          <button onClick={()=>setSub("creditors")} className={`fin-nav-tab${sub==="creditors"?" active":""}`}>🔴 {tr("fin_creditors",lang)}</button>
        </div>
      </div>

      {sub==="debtors"   && <DebtorsPanel {...debtorsProps}/>}
      {sub==="creditors" && <CreditorsPanel {...creditorsProps}/>}
    </div>
  );
}

// ── CREDITORS PANEL ───────────────────────────────────────────
function CreditorsPanel({stockMovements,stock,suppliers,financeTx,addTx,userName}:any) {
  const debtMvs=(stockMovements||[]).filter((m:any)=>m.type==="in"&&m.paymentStatus==="debt");
  const advMvs=(stockMovements||[]).filter((m:any)=>m.type==="in"&&m.paymentStatus==="advance");
  const totalDebt=debtMvs.reduce((s:number,m:any)=>s+(m.totalCost||0),0);
  const fmt=(n:number)=>n.toLocaleString("ru");
  const [paying,setPaying]=React.useState<string|null>(null);
  const [payAmt,setPayAmt]=React.useState("");
  const payDebt=(mv:any)=>{
    const amt=+payAmt||mv.totalCost||0;
    addTx({date:new Date().toISOString().slice(0,10),type:"expense",category:"purchase",amount:amt,currency:"TJS",amountTJS:amt,description:`Қарз пардохт: ${stock?.find((s:any)=>s.id===mv.itemId)?.name||""}`,createdBy:userName});
    setPaying(null);setPayAmt("");
  };
  return(
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 px-1">
        <span className="text-[11px] text-gray-500">Қарзи умумӣ: <b className="text-red-600">{fmt(totalDebt)} TJS</b></span>
        <span className="text-[11px] text-gray-500">Авансҳо: <b className="text-blue-600">{advMvs.length}</b></span>
        <span className="text-[11px] text-gray-500">Воридотҳои қарзӣ: <b className="text-amber-600">{debtMvs.length}</b></span>
      </div>
      {debtMvs.length>0&&<div className="bg-white border border-gray-100 rounded-2xl overflow-hidden">
        <div className="px-5 py-3 border-b border-gray-50 flex items-center justify-between">
          <span className="text-[13px] font-semibold text-red-600">🔴 Қарзҳо</span>
          <div className="flex gap-1.5">
            <button onClick={()=>exportToExcel({sheetName:"Кредиторка",headers:["Маҳсулот","Миқдор","Сана","Таъминкунанда","Маблағ"],rows:debtMvs.map((mv:any)=>{const item=stock?.find((s:any)=>s.id===mv.itemId);const supp=suppliers?.find((s:any)=>s.id===mv.supplierId);return[item?.name||"",`${mv.qty} ${item?.unit||""}`,mv.date,supp?.name||"",mv.totalCost||0];})},"kreditorka.xlsx")} className="px-2.5 py-1 border border-gray-200 rounded-lg text-[10px] hover:bg-gray-50">📊 Excel</button>
            <button onClick={()=>{
              const iframe=document.createElement("iframe");
              iframe.style.cssText="position:fixed;top:-9999px;left:-9999px;width:0;height:0;border:0;";
              document.body.appendChild(iframe);
              const doc=iframe.contentWindow?.document; if(!doc)return;
              doc.open();
              doc.write(`<!DOCTYPE html><html><head><meta charset="utf-8"><style>
@page{size:A4 landscape;margin:10mm}body{font-family:Arial,sans-serif;font-size:9pt}
h3{margin:0 0 6px}table{width:100%;border-collapse:collapse}
th{background:#f5f5f5;padding:4px 6px;border:1px solid #ccc;font-size:8pt;text-align:left}
td{padding:3px 6px;border:1px solid #ddd;font-size:8pt}
.r{color:#dc2626;font-weight:600}
</style></head><body>
<h3>ҶДММ «БУРҶИ БОХТАР» — Кредиторка (қарз ба таъминкунандагон)</h3>
<table><tr><th>Маҳсулот</th><th>Миқдор</th><th>Сана</th><th>Таъминкунанда</th><th>Маблағ</th></tr>
${debtMvs.map((mv:any)=>{const item=stock?.find((s:any)=>s.id===mv.itemId);const supp=suppliers?.find((s:any)=>s.id===mv.supplierId);return`<tr><td>${item?.name||""}</td><td>${mv.qty} ${item?.unit||""}</td><td>${mv.date}</td><td>${supp?.name||""}</td><td class="r">${fmt(mv.totalCost||0)}</td></tr>`;}).join("")}
<tr><td colspan="4" style="font-weight:700;text-align:right">Ҷамъ:</td><td class="r">${fmt(totalDebt)}</td></tr>
</table></body></html>`);
              doc.close();
              setTimeout(()=>{iframe.contentWindow?.print();setTimeout(()=>document.body.removeChild(iframe),2000);},400);
            }} className="px-2.5 py-1 border border-gray-200 rounded-lg text-[10px] hover:bg-gray-50">🖨 PDF</button>
          </div>
        </div>
        {debtMvs.map((mv:any)=>{const item=stock?.find((s:any)=>s.id===mv.itemId);const supp=suppliers?.find((s:any)=>s.id===mv.supplierId);return(
          <div key={mv.id} className="px-5 py-3.5 border-b border-gray-50 last:border-0">
            {paying===mv.id?(
              <div className="flex gap-2 items-center"><input type="number" className="flex-1 px-3 py-2 border border-gray-100 rounded-xl text-[12px]" value={payAmt} onChange={e=>setPayAmt(e.target.value)} placeholder={String(mv.totalCost||0)}/><button onClick={()=>payDebt(mv)} className="px-4 py-2 bg-green-600 text-white rounded-xl text-[12px]">✓ Пардохт</button><button onClick={()=>setPaying(null)} className="px-3 py-2 border border-gray-200 rounded-xl text-[12px]">✕</button></div>
            ):(
              <div className="flex items-center gap-3"><div className="flex-1"><div className="text-[12px] font-medium">{item?.icon} {item?.name}</div><div className="text-[11px] text-gray-400">{mv.qty} {item?.unit} · {mv.date}{supp?` · ${supp.name}`:""}</div></div><div className="text-[13px] font-bold text-red-600">{fmt(mv.totalCost||0)} TJS</div><button onClick={()=>{setPaying(mv.id);setPayAmt(String(mv.totalCost||0));}} className="px-3 py-1.5 bg-green-50 text-green-700 border border-green-200 rounded-xl text-[11px]">💳 Пардохт</button></div>
            )}
          </div>
        );})}
      </div>}
      {debtMvs.length===0&&advMvs.length===0&&<div className="text-center py-16 text-gray-400"><div className="text-4xl mb-3">✅</div><div className="text-[14px]">Қарз ва авансҳо мавҷуд нест</div></div>}
    </div>
  );
}

// ── DEBTORS PANEL ─────────────────────────────────────────────
function DebtorsPanel({payments,contracts,projects,getApts}:any) {
  const activeProjects=(projects||[]).filter((p:any)=>!p.status||p.status==="active");
  const debtors:any[]=[];
  activeProjects.forEach((proj:any)=>{
    const apts=getApts?.(proj.id)||[];
    apts.filter((a:any)=>a.status==="sold"||a.status==="res").forEach((a:any)=>{
      const contract=contracts?.[a.id];
      const total=contract?.totalTJS||a.area*(a.pricePerSqm||0);
      const paid=(payments?.[a.id]||[]).reduce((s:number,p:any)=>s+p.sumTJS,0);
      const debt=total-paid;
      if(debt>100) debtors.push({a,proj,total,paid,debt});
    });
  });
  debtors.sort((x,y)=>y.debt-x.debt);
  const totalDebt=debtors.reduce((s,d)=>s+d.debt,0);
  const fmt=(n:number)=>n.toLocaleString("ru");
  return(
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 px-1">
        <span className="text-[11px] text-gray-500">Умумии дебиторка: <b className="text-amber-600">{fmt(totalDebt)} TJS</b></span>
        <span className="text-[11px] text-gray-500">Харидорон: <b className="text-green-600">{debtors.length}</b></span>
        <span className="text-[11px] text-gray-500">Миёнаи пардохт: <b className="text-blue-600">{debtors.length>0?Math.round(debtors.reduce((s,d)=>s+(d.paid/d.total*100),0)/debtors.length):0}%</b></span>
      </div>
      <div className="bg-white border border-gray-100 rounded-2xl overflow-hidden">
        <div className="px-5 py-3 border-b border-gray-50 flex items-center justify-between">
          <span className="text-[13px] font-semibold">📋 Харидорон, ки қарздоранд</span>
          {debtors.length>0&&<div className="flex gap-1.5">
            <button onClick={()=>exportToExcel({sheetName:"Дебиторка",headers:["Харидор","Телефон","Объект","Квартира","Нарх","Пардохт","Боқимонда","%"],rows:debtors.map(({a,proj,total,paid,debt}:any)=>[a.client||"—",a.clientPhone||"",proj.name,String(a.number),total,paid,debt,Math.round(paid/total*100)])},"debitorka.xlsx")} className="px-2.5 py-1 border border-gray-200 rounded-lg text-[10px] hover:bg-gray-50">📊 Excel</button>
            <button onClick={()=>{
              const iframe=document.createElement("iframe");
              iframe.style.cssText="position:fixed;top:-9999px;left:-9999px;width:0;height:0;border:0;";
              document.body.appendChild(iframe);
              const doc=iframe.contentWindow?.document; if(!doc)return;
              doc.open();
              doc.write(`<!DOCTYPE html><html><head><meta charset="utf-8"><style>
@page{size:A4 landscape;margin:10mm}body{font-family:Arial,sans-serif;font-size:9pt}
h3{margin:0 0 6px}table{width:100%;border-collapse:collapse}
th{background:#f5f5f5;padding:4px 6px;border:1px solid #ccc;font-size:8pt;text-align:left}
td{padding:3px 6px;border:1px solid #ddd;font-size:8pt}
.r{color:#dc2626;font-weight:600}.g{color:#16a34a;font-weight:600}
</style></head><body>
<h3>ҶДММ «БУРҶИ БОХТАР» — Дебиторка (қарзи харидорон)</h3>
<table><tr><th>Харидор</th><th>Телефон</th><th>Объект · Кв</th><th>Нарх</th><th>Пардохт</th><th>Боқимонда</th><th>%</th></tr>
${debtors.map(({a,proj,total,paid,debt}:any)=>`<tr><td>${a.client||"—"}</td><td>${a.clientPhone||""}</td><td>${proj.name} · кв.${a.number}</td><td>${fmt(total)}</td><td class="g">${fmt(paid)}</td><td class="r">${fmt(debt)}</td><td>${Math.round(paid/total*100)}%</td></tr>`).join("")}
<tr><td colspan="5" style="font-weight:700;text-align:right">Ҷамъ:</td><td class="r">${fmt(totalDebt)}</td><td></td></tr>
</table></body></html>`);
              doc.close();
              setTimeout(()=>{iframe.contentWindow?.print();setTimeout(()=>document.body.removeChild(iframe),2000);},400);
            }} className="px-2.5 py-1 border border-gray-200 rounded-lg text-[10px] hover:bg-gray-50">🖨 PDF</button>
          </div>}
        </div>
        {debtors.length===0?(
          <div className="text-center py-12 text-gray-400"><div className="text-3xl mb-2">✅</div><div className="text-[13px]">Ҳамаи харидорон тоза ҳисобанд</div></div>
        ):(
          <table className="w-full text-[12px]">
            <thead><tr className="bg-gray-50 text-[10px] text-gray-400 uppercase">
              <th className="text-left px-4 py-2.5">Харидор</th><th className="text-left px-4 py-2.5">Объект · Кв</th>
              <th className="text-right px-4 py-2.5">Нарх</th><th className="text-right px-4 py-2.5 text-green-600">Пардохт</th>
              <th className="text-right px-4 py-2.5 text-red-500">Боқимонда</th><th className="text-right px-4 py-2.5">%</th>
            </tr></thead>
            <tbody>
              {debtors.map(({a,proj,total,paid,debt},i)=>{const pct=Math.round(paid/total*100);return(
                <tr key={a.id} className={`border-b border-gray-50 hover:bg-gray-50 ${i%2===1?"bg-gray-50/30":""}`}>
                  <td className="px-4 py-3"><div className="font-medium">{a.client||"—"}</div><div className="text-[10px] text-gray-400">{a.clientPhone||""}</div></td>
                  <td className="px-4 py-3 text-gray-500">{proj.name} · кв.{a.number}</td>
                  <td className="px-4 py-3 text-right">{fmt(total)}</td>
                  <td className="px-4 py-3 text-right text-green-600 font-medium">{fmt(paid)}</td>
                  <td className="px-4 py-3 text-right text-red-500 font-bold">{fmt(debt)}</td>
                  <td className="px-4 py-3 text-right"><div className="flex items-center gap-1 justify-end"><div className="w-12 h-1.5 bg-gray-100 rounded-full"><div className="h-full bg-green-400 rounded-full" style={{width:`${pct}%`}}/></div><span className="text-[10px] text-gray-500">{pct}%</span></div></td>
                </tr>
              );})}
            </tbody>
            <tfoot><tr className="bg-gray-50 font-bold border-t-2 border-gray-200">
              <td colSpan={3} className="px-4 py-3">Ҷамъ</td>
              <td className="px-4 py-3 text-right text-green-600">{fmt(debtors.reduce((s,d)=>s+d.paid,0))}</td>
              <td className="px-4 py-3 text-right text-red-500">{fmt(totalDebt)}</td><td/>
            </tr></tfoot>
          </table>
        )}
      </div>
    </div>
  );
}
