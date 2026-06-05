"use client";
import React, { useState, useEffect } from "react";
import Navbar from "@/components/layout/Navbar";
import { useStore } from "@/lib/store";
import { useAuthStore } from "@/lib/authStore";
import { exportToExcel } from "@/lib/exportExcel";
import { today } from "@/lib/utils";

const fmt  = (n: number) => n.toLocaleString("ru") + " TJS";
const fmtM = (n: number) => n >= 1e6 ? (n/1e6).toFixed(2)+" М TJS" : n >= 1000 ? (n/1000).toFixed(1)+" К TJS" : n.toLocaleString("ru")+" TJS";

interface AgentExpense {
  id: string; agentId: string; date: string; description: string;
  amount: number; projectId?: number; category: string;
  receiptNote?: string; createdBy: string;
}
interface AgentAdvance {
  id: string; agentId: string; date: string;
  amount: number; note?: string; givenBy: string;
}

const STORAGE_KEY = "burji-agents-v1";
const loadData = () => {
  if (typeof window === "undefined") return { expenses: [], advances: [] };
  try { return JSON.parse(localStorage.getItem(STORAGE_KEY) || '{"expenses":[],"advances":[]}'); }
  catch { return { expenses: [], advances: [] }; }
};
const saveData = (d: any) => {
  if (typeof window === "undefined") return;
  localStorage.setItem(STORAGE_KEY, JSON.stringify(d));
};

export default function AgentsPage() {
  const [mounted,    setMounted]    = useState(false);
  const [tab,        setTab]        = useState("overview");
  const [expenses,   setExpenses]   = useState<AgentExpense[]>([]);
  const [advances,   setAdvances]   = useState<AgentAdvance[]>([]);
  const [showExp,    setShowExp]    = useState(false);
  const [showAdv,    setShowAdv]    = useState(false);
  const [filterAgent,setFAgent]     = useState("all");
  const [filterProj, setFProj]      = useState("all");
  const [dateFrom,   setDateFrom]   = useState("");
  const [dateTo,     setDateTo]     = useState("");

  useEffect(() => {
    setMounted(true);
    useAuthStore.persist.rehydrate();
    const d = loadData();
    setExpenses(d.expenses || []);
    setAdvances(d.advances || []);
  }, []);

  const { projects, employees } = useStore();
  const { currentUser, hasAccess } = useAuthStore();
  if (!mounted) return null;

  const agents = employees.filter((e: any) => e.isActive !== false);
  const canEdit = hasAccess("finance","edit") || currentUser?.role === "admin";

  const addExpense = (exp: Omit<AgentExpense,"id">) => {
    const n = { ...exp, id:"exp"+Date.now() };
    const u = [n, ...expenses];
    setExpenses(u); saveData({ expenses:u, advances });
  };
  const addAdvance = (adv: Omit<AgentAdvance,"id">) => {
    const n = { ...adv, id:"adv"+Date.now() };
    const u = [n, ...advances];
    setAdvances(u); saveData({ expenses, advances:u });
  };
  const delExpense = (id: string) => {
    const u = expenses.filter(e=>e.id!==id);
    setExpenses(u); saveData({ expenses:u, advances });
  };

  const agentStats = agents.map((agent: any) => {
    const adv = advances.filter(a=>a.agentId===agent.id).reduce((s,a)=>s+a.amount,0);
    const exp = expenses.filter(e=>e.agentId===agent.id).reduce((s,e)=>s+e.amount,0);
    return { agent, adv, exp, balance: adv - exp };
  });

  const filtered = expenses.filter(e => {
    if (filterAgent!=="all" && e.agentId!==filterAgent) return false;
    if (filterProj!=="all"  && String(e.projectId)!==filterProj) return false;
    if (dateFrom && e.date < dateFrom) return false;
    if (dateTo   && e.date > dateTo)   return false;
    return true;
  });

  const totalAdv  = advances.reduce((s,a)=>s+a.amount,0);
  const totalExp  = expenses.reduce((s,e)=>s+e.amount,0);

  const printReport = () => {
    const iframe = document.createElement("iframe");
    iframe.style.cssText = "position:fixed;top:-9999px;left:-9999px;width:0;height:0;border:0;";
    document.body.appendChild(iframe);
    const doc = iframe.contentWindow?.document;
    if (!doc) return;
    const aName = filterAgent!=="all" ? agents.find((a:any)=>a.id===filterAgent)?.name??"Ҳама" : "Ҳама снабженцҳо";
    const pName = filterProj!=="all"  ? (projects as any[]).find(p=>String(p.id)===filterProj)?.name??"Ҳама" : "Ҳама объектҳо";
    doc.open();
    doc.write(`<!DOCTYPE html><html><head><meta charset="utf-8"><style>
@page{size:A4;margin:12mm}body{font-family:Arial,sans-serif;font-size:10pt;}
h2{margin:0 0 4px;}table{width:100%;border-collapse:collapse;margin:8px 0;}
th{background:#f5f5f5;padding:5px 8px;border:1px solid #ccc;text-align:left;font-size:9pt;}
td{padding:5px 8px;border:1px solid #ddd;font-size:9pt;}.tot{font-weight:700;}
</style></head><body>
<h2>ҶДММ «БУРҶИ БОХТАР» — Харҷи снабженцҳо</h2>
<div style="font-size:9pt;color:#555;margin-bottom:8px">${aName} · ${pName} · ${dateFrom||"—"} то ${dateTo||"—"}</div>
<table><tr><th>Сана</th><th>Снабженец</th><th>Тавсиф</th><th>Объект</th><th>Маблағ</th></tr>
${filtered.map(e=>{
  const a=(agents as any[]).find(x=>x.id===e.agentId);
  const p=(projects as any[]).find(x=>x.id===e.projectId);
  return `<tr><td>${e.date}</td><td>${a?.name??"-"}</td><td>${e.description}</td><td>${p?.name??"-"}</td><td class="tot">${e.amount.toLocaleString()} TJS</td></tr>`;
}).join("")}
<tr><td colspan="4" class="tot" style="text-align:right">ҶАМЪ:</td><td class="tot">${filtered.reduce((s,e)=>s+e.amount,0).toLocaleString()} TJS</td></tr>
</table></body></html>`);
    doc.close();
    setTimeout(()=>{ iframe.contentWindow?.print(); setTimeout(()=>document.body.removeChild(iframe),2000); },400);
  };

  return (
    <div className="min-h-screen bg-[#f7f7f5]">
      <Navbar/>
      <div className="max-w-5xl mx-auto px-3 sm:px-6 py-4">

        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <div>
            <h1 className="text-[17px] font-semibold">🧾 Снабженцҳо</h1>
            <p className="text-[11px] text-gray-400">{agents.length} нафар · {expenses.length} амалиёт</p>
          </div>
          <div className="flex gap-2 flex-wrap">
            <button onClick={printReport} className="px-3 py-2 border border-gray-200 rounded-xl text-[11px] bg-white hover:bg-gray-50">🖨 Чоп</button>
            <button onClick={()=>exportToExcel({sheetName:"Харҷ",headers:["Сана","Снабженец","Тавсиф","Объект","Маблағ"],rows:filtered.map(e=>[e.date,(agents as any[]).find(a=>a.id===e.agentId)?.name??"-",e.description,(projects as any[]).find((p:any)=>p.id===e.projectId)?.name??"-",e.amount])},"snabzhenets.xlsx")} className="px-3 py-2 border border-gray-200 rounded-xl text-[11px] bg-white hover:bg-gray-50">📊 Excel</button>
            {canEdit && <button onClick={()=>setShowAdv(true)} className="px-3 py-2 bg-blue-600 text-white rounded-xl text-[11px] font-medium">💵 Аванс</button>}
            <button onClick={()=>setShowExp(true)} className="px-3 py-2 bg-[#1a1a1a] text-white rounded-xl text-[11px] font-medium">+ Харҷ</button>
          </div>
        </div>

        {/* KPI */}
        <div className="grid grid-cols-3 gap-2 sm:gap-3 mb-4">
          {[
            {l:"Умумии аванс", v:fmtM(totalAdv), c:"text-blue-600"},
            {l:"Умумии харҷ",  v:fmtM(totalExp), c:"text-red-600"},
            {l:"Боқимонда",    v:fmtM(totalAdv-totalExp), c:(totalAdv-totalExp)>=0?"text-green-600":"text-red-600"},
          ].map(k=>(
            <div key={k.l} className="bg-white border border-gray-100 rounded-2xl p-3 text-center">
              <div className="text-[10px] text-gray-400">{k.l}</div>
              <div className={`text-[14px] sm:text-[16px] font-bold ${k.c}`}>{k.v}</div>
            </div>
          ))}
        </div>

        {/* Tabs */}
        <div style={{display:"flex",justifyContent:"center",marginBottom:20}}>
          {[["overview","Снабженцҳо"],["expenses","Харҷҳо"],["advances","Авансҳо"]].map(([k,l])=>(
            <button key={k} onClick={()=>setTab(k)} className={`px-3 py-2 rounded-lg text-[11px] transition-all ${tab===k?"bg-white font-medium shadow-sm":"text-gray-500"}`}>{l}</button>
          ))}
        </div>

        {/* OVERVIEW */}
        {tab==="overview"&&(
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {agents.length===0&&<div className="col-span-3 text-center py-16 text-gray-400 text-[12px]"><div className="text-3xl mb-2">👷</div>Кормандон нест.<br/>Дар «Молия → Маош» илова кунед.</div>}
            {agentStats.map(({agent,adv,exp,balance}:any)=>{
              const pct = adv>0 ? Math.min(100,Math.round(exp/adv*100)) : 0;
              return (
                <div key={agent.id} className={`bg-white border rounded-2xl p-4 ${balance<adv*0.2&&adv>0?"border-amber-200":"border-gray-100"}`}>
                  <div className="flex items-center gap-3 mb-3">
                    <div className="w-10 h-10 rounded-xl bg-[#1a1a1a] flex items-center justify-center text-white text-[12px] font-bold flex-shrink-0">
                      {agent.name.split(" ").map((n:string)=>n[0]).join("").slice(0,2)}
                    </div>
                    <div>
                      <div className="text-[13px] font-semibold">{agent.name}</div>
                      <div className="text-[11px] text-gray-400">{agent.position}</div>
                    </div>
                  </div>
                  <div className="space-y-1.5 text-[12px] mb-3">
                    <div className="flex justify-between"><span className="text-gray-400">Аванс:</span><span className="font-medium text-blue-600">{fmt(adv)}</span></div>
                    <div className="flex justify-between"><span className="text-gray-400">Харҷ:</span><span className="font-medium text-red-600">−{fmt(exp)}</span></div>
                    <div className="flex justify-between pt-1.5 border-t border-gray-50"><span className="font-medium text-gray-600">Боқимонда:</span><span className={`font-bold text-[13px] ${balance>=0?"text-green-600":"text-red-600"}`}>{fmt(balance)}</span></div>
                  </div>
                  {adv>0&&<>
                    <div className="w-full h-2 bg-gray-100 rounded-full overflow-hidden mb-1">
                      <div className={`h-full rounded-full ${pct>90?"bg-red-500":pct>70?"bg-amber-400":"bg-green-500"}`} style={{width:`${pct}%`}}/>
                    </div>
                    <div className="text-[10px] text-gray-400">{pct}% сарф шуд</div>
                  </>}
                </div>
              );
            })}
          </div>
        )}

        {/* EXPENSES */}
        {tab==="expenses"&&(
          <div>
            <div className="flex flex-wrap gap-2 mb-3">
              <select className="px-3 py-2 border border-gray-200 rounded-xl text-[11px] bg-white" value={filterAgent} onChange={e=>setFAgent(e.target.value)}>
                <option value="all">Ҳама снабженцҳо</option>
                {(agents as any[]).map((a:any)=><option key={a.id} value={a.id}>{a.name}</option>)}
              </select>
              <select className="px-3 py-2 border border-gray-200 rounded-xl text-[11px] bg-white" value={filterProj} onChange={e=>setFProj(e.target.value)}>
                <option value="all">Ҳама объектҳо</option>
                {(projects as any[]).filter((p:any)=>p.status==="active").map((p:any)=><option key={p.id} value={String(p.id)}>{p.name}</option>)}
              </select>
              <input type="date" className="px-3 py-2 border border-gray-200 rounded-xl text-[11px] bg-white" value={dateFrom} onChange={e=>setDateFrom(e.target.value)}/>
              <input type="date" className="px-3 py-2 border border-gray-200 rounded-xl text-[11px] bg-white" value={dateTo} onChange={e=>setDateTo(e.target.value)}/>
              {(filterAgent!=="all"||filterProj!=="all"||dateFrom||dateTo)&&
                <button onClick={()=>{setFAgent("all");setFProj("all");setDateFrom("");setDateTo("");}} className="px-3 py-2 border border-red-200 text-red-500 rounded-xl text-[11px]">✕ Тоза</button>}
            </div>
            <div className="bg-white border border-gray-100 rounded-2xl overflow-hidden">
              <div className="px-4 py-3 border-b border-gray-100 flex justify-between">
                <span className="text-[12px] font-semibold">{filtered.length} амалиёт</span>
                <span className="text-[12px] font-bold text-red-600">−{fmtM(filtered.reduce((s,e)=>s+e.amount,0))}</span>
              </div>
              <div className="divide-y divide-gray-50">
                {filtered.length===0&&<div className="text-center py-10 text-gray-400 text-[12px]">Амалиётҳо нест</div>}
                {filtered.map(e=>{
                  const a=(agents as any[]).find(x=>x.id===e.agentId);
                  const p=(projects as any[]).find(x=>x.id===e.projectId);
                  return (
                    <div key={e.id} className="px-4 py-3 flex items-start gap-3">
                      <div className="w-8 h-8 rounded-xl bg-red-50 flex items-center justify-center text-red-600 text-[10px] font-bold flex-shrink-0 mt-0.5">
                        {a?.name.split(" ").map((n:string)=>n[0]).join("").slice(0,2)??"-"}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="text-[12px] font-medium">{e.description}</div>
                        <div className="text-[10px] text-gray-400 mt-0.5">{e.date} · {a?.name}{p?` · ${p.name}`:""}{e.receiptNote?` · ${e.receiptNote}`:""}</div>
                      </div>
                      <div className="flex items-center gap-2 flex-shrink-0">
                        <span className="text-[13px] font-bold text-red-600">−{e.amount.toLocaleString()}</span>
                        {canEdit&&<button onClick={()=>{if(window.confirm("Ҳазф?"))delExpense(e.id);}} className="text-gray-300 hover:text-red-400">🗑</button>}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* ADVANCES */}
        {tab==="advances"&&(
          <div className="bg-white border border-gray-100 rounded-2xl overflow-hidden">
            <div className="px-4 py-3 border-b border-gray-100 flex justify-between">
              <span className="text-[12px] font-semibold">{advances.length} аванс</span>
              <span className="text-[12px] font-bold text-blue-600">+{fmtM(totalAdv)}</span>
            </div>
            <div className="divide-y divide-gray-50">
              {advances.length===0&&<div className="text-center py-10 text-gray-400 text-[12px]">Авансҳо нест</div>}
              {advances.map(a=>{
                const agent=(agents as any[]).find(e=>e.id===a.agentId);
                return (
                  <div key={a.id} className="px-4 py-3 flex items-center gap-3">
                    <div className="w-8 h-8 rounded-xl bg-blue-50 flex items-center justify-center text-blue-600 text-[10px] font-bold flex-shrink-0">
                      {agent?.name.split(" ").map((n:string)=>n[0]).join("").slice(0,2)??"-"}
                    </div>
                    <div className="flex-1">
                      <div className="text-[12px] font-medium">{agent?.name??"-"}</div>
                      <div className="text-[10px] text-gray-400">{a.date} · Додаст: {a.givenBy}{a.note?` · ${a.note}`:""}</div>
                    </div>
                    <span className="text-[13px] font-bold text-blue-600">+{a.amount.toLocaleString()}</span>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {showExp&&<AddExpenseModal agents={agents} projects={(projects as any[]).filter(p=>p.status==="active")} currentUser={currentUser} onClose={()=>setShowExp(false)} onAdd={addExpense}/>}
      {showAdv&&canEdit&&<AddAdvanceModal agents={agents} currentUser={currentUser} onClose={()=>setShowAdv(false)} onAdd={addAdvance}/>}
    </div>
  );
}

function AddExpenseModal({agents,projects,currentUser,onClose,onAdd}:any) {
  const [form,setForm] = useState({agentId:currentUser?.id??"",description:"",amount:"",projectId:"",date:today(),receiptNote:""});
  const [err,setErr]   = useState("");
  const inp = "w-full px-3 py-2.5 border border-gray-100 rounded-xl text-[13px]";
  const save = () => {
    if (!form.agentId||!form.description||!form.amount) { setErr("Ҳамаи майдонҳоро пур кунед"); return; }
    onAdd({ agentId:form.agentId, description:form.description, amount:+form.amount, projectId:form.projectId?+form.projectId:undefined, date:form.date, category:"materials", receiptNote:form.receiptNote, createdBy:currentUser?.name??"" });
    onClose();
  };
  return (
    <div className="fixed inset-0 bg-black/50 z-50 flex items-end sm:items-center justify-center">
      <div className="bg-white w-full sm:max-w-sm rounded-t-2xl sm:rounded-2xl shadow-xl overflow-y-auto" style={{maxHeight:"90vh"}}>
        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100 sticky top-0 bg-white">
          <span className="text-[15px] font-semibold">+ Харҷи нав</span>
          <button onClick={onClose} className="text-gray-400 text-xl">✕</button>
        </div>
        <div className="p-5 space-y-3">
          {err&&<div className="bg-red-50 border border-red-200 rounded-xl px-3 py-2 text-[12px] text-red-700">{err}</div>}
          <div><label className="text-[11px] text-gray-400 block mb-1">Снабженец*</label>
            <select className={inp} value={form.agentId} onChange={e=>setForm(f=>({...f,agentId:e.target.value}))}>
              <option value="">— интихоб кунед —</option>
              {agents.map((a:any)=><option key={a.id} value={a.id}>{a.name}</option>)}
            </select></div>
          <div><label className="text-[11px] text-gray-400 block mb-1">Чӣ харидем*</label>
            <input className={inp} value={form.description} onChange={e=>setForm(f=>({...f,description:e.target.value}))} placeholder="Арматура Ø16 — 2т"/></div>
          <div><label className="text-[11px] text-gray-400 block mb-1">Маблағ (TJS)*</label>
            <input type="number" inputMode="numeric" className={inp} value={form.amount} onChange={e=>setForm(f=>({...f,amount:e.target.value}))} placeholder="0"/></div>
          <div><label className="text-[11px] text-gray-400 block mb-1">Объект</label>
            <select className={inp} value={form.projectId} onChange={e=>setForm(f=>({...f,projectId:e.target.value}))}>
              <option value="">— умумӣ —</option>
              {projects.map((p:any)=><option key={p.id} value={String(p.id)}>{p.icon} {p.name}</option>)}
            </select></div>
          <div><label className="text-[11px] text-gray-400 block mb-1">Сана</label>
            <input type="date" className={inp} value={form.date} onChange={e=>setForm(f=>({...f,date:e.target.value}))}/></div>
          <div><label className="text-[11px] text-gray-400 block mb-1">Рақами чек (ихтиёрӣ)</label>
            <input className={inp} value={form.receiptNote} onChange={e=>setForm(f=>({...f,receiptNote:e.target.value}))} placeholder="Чек №..."/></div>
        </div>
        <div className="px-5 pb-8 flex gap-2">
          <button onClick={onClose} className="flex-1 py-3 border border-gray-200 rounded-xl text-[13px]">Бекор</button>
          <button onClick={save} className="flex-1 py-3 bg-[#1a1a1a] text-white rounded-xl text-[13px] font-semibold">Сабт кардан</button>
        </div>
      </div>
    </div>
  );
}

function AddAdvanceModal({agents,currentUser,onClose,onAdd}:any) {
  const [form,setForm] = useState({agentId:"",amount:"",date:today(),note:""});
  const inp = "w-full px-3 py-2.5 border border-gray-100 rounded-xl text-[13px]";
  return (
    <div className="fixed inset-0 bg-black/50 z-50 flex items-end sm:items-center justify-center">
      <div className="bg-white w-full sm:max-w-sm rounded-t-2xl sm:rounded-2xl shadow-xl p-5">
        <div className="flex items-center justify-between mb-4">
          <span className="text-[15px] font-semibold">💵 Аванс додан</span>
          <button onClick={onClose} className="text-gray-400 text-xl">✕</button>
        </div>
        <div className="space-y-3">
          <div><label className="text-[11px] text-gray-400 block mb-1">Снабженец*</label>
            <select className={inp} value={form.agentId} onChange={e=>setForm(f=>({...f,agentId:e.target.value}))}>
              <option value="">— интихоб кунед —</option>
              {agents.map((a:any)=><option key={a.id} value={a.id}>{a.name}</option>)}
            </select></div>
          <div><label className="text-[11px] text-gray-400 block mb-1">Маблағ (TJS)*</label>
            <input type="number" inputMode="numeric" className={inp} value={form.amount} onChange={e=>setForm(f=>({...f,amount:e.target.value}))} placeholder="10000"/></div>
          <div><label className="text-[11px] text-gray-400 block mb-1">Сана</label>
            <input type="date" className={inp} value={form.date} onChange={e=>setForm(f=>({...f,date:e.target.value}))}/></div>
          <div><label className="text-[11px] text-gray-400 block mb-1">Эзоҳ</label>
            <input className={inp} value={form.note} onChange={e=>setForm(f=>({...f,note:e.target.value}))} placeholder="Март 2026..."/></div>
        </div>
        <div className="flex gap-2 mt-4">
          <button onClick={onClose} className="flex-1 py-3 border border-gray-200 rounded-xl text-[13px]">Бекор</button>
          <button onClick={()=>{if(!form.agentId||!form.amount)return;onAdd({agentId:form.agentId,amount:+form.amount,date:form.date,note:form.note,givenBy:currentUser?.name??""});onClose();}} className="flex-1 py-3 bg-blue-600 text-white rounded-xl text-[13px] font-semibold">Додан</button>
        </div>
      </div>
    </div>
  );
}
