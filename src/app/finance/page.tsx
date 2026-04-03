"use client";
import React, { useState, useEffect, useRef } from "react";
import Navbar from "@/components/layout/Navbar";
import { useStore } from "@/lib/store";
import { useAuthStore } from "@/lib/authStore";
import { exportToExcel } from "@/lib/exportExcel";
import { today } from "@/lib/utils";
import type { TxCategory, Currency } from "@/types";

const fmtM = (n:number) => { if(n>=1e6)return(n/1e6).toFixed(2)+" М TJS";if(n>=1000)return(n/1000).toFixed(1)+" К TJS";return n.toLocaleString("ru")+" TJS"; };
const fmt  = (n:number) => n.toLocaleString("ru")+" TJS";

const CAT_LABELS:Record<string,string> = {sales:"Фурӯш",production:"Истеҳсолот",materials:"Ашёи хом",salaries:"Маош",transport:"Нақлиёт",utilities:"Коммуналӣ",admin:"Идора",other:"Дигар"};
const CAT_COLORS:Record<string,string> = {sales:"#22c55e",production:"#f59e0b",materials:"#3b82f6",salaries:"#8b5cf6",transport:"#f97316",utilities:"#06b6d4",admin:"#94a3b8",other:"#e2e8f0"};
const DEPT_LABELS:Record<string,string> = {office:"Офис",production:"Завод",construction:"Сохтмон",management:"Роҳбарият",security:"Муҳофизат"};
const TAX_LABELS:Record<string,string>  = {income_tax:"Андози даромад",vat:"ААИ (НДС)",salary_tax:"Андози маош",property_tax:"Андози амвол",other:"Дигар"};

const TABS = [
  ["overview","📊 Умумӣ"],["pl","📈 P&L"],["cashflow","💸 Cash Flow"],
  ["salary","👥 Маош"],["invoices","🧾 Счётҳо"],["budget","🎯 Буҷет"],
  ["taxes","🏛 Андозҳо"],["txlist","📋 Амалиётҳо"],["agents","🚚 Таъминотчиён"],
];

/* ── Agent types ── */
interface AgentExpense { id:string;agentId:string;date:string;description:string;amount:number;projectId?:number;receiptNote?:string;createdBy:string; }
interface AgentAdvance  { id:string;agentId:string;date:string;amount:number;note?:string;givenBy:string; }
const AGENT_KEY = "burji-agents-v1";
const loadAgents = () => { try{ return JSON.parse(localStorage.getItem(AGENT_KEY)||'{"e":[],"a":[]}'); }catch{ return {e:[],a:[]}; } };
const saveAgents = (d:any) => { try{ localStorage.setItem(AGENT_KEY,JSON.stringify(d)); }catch{} };

export default function FinancePage() {
  const [tab,      setTab]      = useState("overview");
  const [mounted,  setMounted]  = useState(false);
  const [showAdd,  setShowAdd]  = useState(false);
  const [showBal,  setShowBal]  = useState(false);
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo,   setDateTo]   = useState("");
  const [fCat,     setFCat]     = useState("all");
  const [fType,    setFType]    = useState("all");
  const [agentExp, setAgentExp] = useState<AgentExpense[]>([]);
  const [agentAdv, setAgentAdv] = useState<AgentAdvance[]>([]);

  useEffect(()=>{
    // Rehydrate both stores before rendering
    useAuthStore.persist.rehydrate();
    useStore.persist.rehydrate();
    const d = loadAgents();
    setAgentExp(d.e||[]);
    setAgentAdv(d.a||[]);
    setMounted(true);
  },[]);

  const {
    _dbLoaded,_loading,
    financeTx,addTx,deleteTx,
    employees,salaryPayments,addEmployee,updateEmployee,deleteEmployee,
    generateMonthlySalaries,paySalary,updateSalaryPayment,
    invoices,addInvoice,updateInvoice,payInvoice,deleteInvoice,
    budgetItems,setBudgetItem,
    taxRecords,addTaxRecord,payTax,
    initialBalance,setInitialBalance,
    projects,suppliers,
  } = useStore();
  const { currentUser, hasAccess, isLoggedIn } = useAuthStore();

  if (!mounted) return null;
  if (!isLoggedIn) return null;
  if (_loading) return (
    <div className="min-h-screen bg-[#f7f7f5] flex items-center justify-center">
      <div className="text-center">
        <div className="w-12 h-12 border-4 border-[#1a1a1a] border-t-transparent rounded-full animate-spin mx-auto mb-3"/>
        <div className="text-[13px] text-gray-500">Молия бор мешавад...</div>
      </div>
    </div>
  );

  const canEdit = hasAccess("finance","edit");
  const isAdmin = hasAccess("finance","admin") || currentUser?.role==="admin";

  // ── Finance stats ──
  const allIncome  = financeTx.filter(t=>t.type==="income").reduce((a,t)=>a+t.amountTJS,0);
  const allExpense = financeTx.filter(t=>t.type==="expense").reduce((a,t)=>a+t.amountTJS,0);
  const totalBalance = (initialBalance?.cash??0)+(initialBalance?.card??0)+allIncome-allExpense;

  const byCat = Object.entries(
    financeTx.filter(t=>t.type==="expense")
      .reduce((acc:any,t)=>{ acc[t.category]=(acc[t.category]||0)+t.amountTJS; return acc; },{})
  ).sort((a:any,b:any)=>(b[1] as number)-(a[1] as number)) as [string,number][];

  const filtered = financeTx.filter(t=>{
    if (fType!=="all"&&t.type!==fType) return false;
    if (fCat!=="all"&&t.category!==fCat) return false;
    if (dateFrom&&t.date<dateFrom) return false;
    if (dateTo&&t.date>dateTo) return false;
    return true;
  });

  const thisMonth = new Date().toISOString().slice(0,7);
  const pendingTotal = salaryPayments.filter(p=>!p.isPaid).reduce((a,p)=>a+p.netAmount,0);
  const invoiceDebt  = invoices.filter(i=>i.type==="incoming"&&i.status!=="paid").reduce((a,i)=>a+(i.totalAmount-i.paidAmount),0);
  const taxDebt      = taxRecords.filter(t=>!t.isPaid).reduce((a,t)=>a+t.amount,0);
  const overdueInv   = invoices.filter(i=>new Date(i.dueDate)<new Date()&&i.status!=="paid").length;
  const dueTaxes     = taxRecords.filter(t=>!t.isPaid&&new Date(t.dueDate)<=new Date(Date.now()+7*86400000)).length;

  // ── Agent helpers ──
  const addAgentExp = (e:Omit<AgentExpense,"id">) => {
    const n={...e,id:"exp"+Date.now()};
    const u=[n,...agentExp]; setAgentExp(u); saveAgents({e:u,a:agentAdv});
    // Auto-sync to finance
    addTx({
      date:e.date, type:"expense", category:"materials",
      amount:e.amount, currency:"TJS", amountTJS:e.amount,
      description:`Таъминотчӣ: ${e.description}`,
      projectId:e.projectId, createdBy:e.createdBy,
    });
  };
  const addAgentAdv = (a:Omit<AgentAdvance,"id">) => {
    const n={...a,id:"adv"+Date.now()};
    const u=[n,...agentAdv]; setAgentAdv(u); saveAgents({e:agentExp,a:u});
  };
  const delAgentExp = (id:string) => {
    if (!isAdmin) return;
    const u=agentExp.filter(e=>e.id!==id); setAgentExp(u); saveAgents({e:u,a:agentAdv});
  };

  return (
    <div className="min-h-screen bg-[#f7f7f5]">
      <Navbar/>
      <div className="max-w-7xl mx-auto px-3 sm:px-6 py-4">

        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <h1 className="text-[18px] font-semibold">Молия</h1>
            <p className="text-[11px] text-gray-400 mt-0.5">{financeTx.length} амалиёт · {employees.length} корманд</p>
          </div>
          <div className="flex gap-2 flex-wrap">
            {isAdmin&&<button onClick={()=>setShowBal(true)} className="px-3 py-2 border border-gray-200 rounded-xl text-[11px] hover:bg-gray-50 bg-white">💼 Баланс</button>}
            <button onClick={()=>exportToExcel({sheetName:"Молия",headers:["Сана","Намуд","Категория","Маблағ (TJS)","Тавсиф","Кӣ"],rows:financeTx.map(t=>[t.date,t.type==="income"?"Даромад":"Харҷ",CAT_LABELS[t.category]??t.category,t.amountTJS,t.description,t.createdBy])},"moliya.xlsx")} className="px-3 py-2 border border-gray-200 rounded-xl text-[11px] hover:bg-gray-50 bg-white">📊 Excel</button>
            {canEdit&&<button onClick={()=>setShowAdd(true)} className="px-3 py-2 bg-[#1a1a1a] text-white rounded-xl text-[11px] font-medium">+ Амалиёт</button>}
          </div>
        </div>

        {/* Balance strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 sm:gap-3 mb-4">
          {[
            {l:"Умумии баланс", v:fmtM(Math.round(totalBalance)), c:totalBalance>=0?"text-green-600":"text-red-600", i:"💰"},
            {l:"Дебиторка",     v:fmtM(invoiceDebt),              c:invoiceDebt>0?"text-amber-600":"text-green-600", i:"📋"},
            {l:"Маоши боқӣ",   v:fmtM(pendingTotal),             c:pendingTotal>0?"text-purple-600":"text-green-600", i:"👥"},
            {l:"Андозҳои боқӣ",v:fmtM(taxDebt),                  c:taxDebt>0?"text-red-600":"text-green-600", i:"🏛"},
          ].map(k=>(
            <div key={k.l} className="bg-white border border-gray-100 rounded-2xl p-3 flex items-center gap-2">
              <span className="text-lg">{k.i}</span>
              <div className="min-w-0">
                <div className="text-[10px] text-gray-400">{k.l}</div>
                <div className={`text-[13px] sm:text-[14px] font-semibold ${k.c} truncate`}>{k.v}</div>
              </div>
            </div>
          ))}
        </div>

        {/* Alerts */}
        {(overdueInv>0||dueTaxes>0||pendingTotal>0)&&(
          <div className="flex flex-wrap gap-2 mb-4">
            {overdueInv>0&&<div className="bg-red-50 border border-red-200 rounded-xl px-3 py-2 text-[11px] text-red-700">🔴 {overdueInv} счёт просрочен</div>}
            {dueTaxes>0&&<div className="bg-amber-50 border border-amber-200 rounded-xl px-3 py-2 text-[11px] text-amber-700">⚠️ {dueTaxes} андоз дар 7 рӯз</div>}
            {pendingTotal>0&&<div className="bg-purple-50 border border-purple-200 rounded-xl px-3 py-2 text-[11px] text-purple-700">👥 Маоши боқӣ: {fmtM(pendingTotal)}</div>}
          </div>
        )}

        {/* Tabs */}
        <div className="flex gap-1 mb-4 overflow-x-auto pb-1">
          {TABS.map(([k,l])=>(
            <button key={k} onClick={()=>setTab(k)}
              className={`px-3 py-2 rounded-lg text-[11px] whitespace-nowrap flex-shrink-0 transition-all ${tab===k?"bg-[#1a1a1a] text-white":"bg-white border border-gray-200 text-gray-600 hover:border-gray-300"}`}>{l}</button>
          ))}
        </div>

        {/* ── OVERVIEW ── */}
        {tab==="overview"&&(
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="bg-white border border-gray-100 rounded-2xl p-5">
              <div className="text-[13px] font-semibold mb-3">Статистика</div>
              {[
                {l:"Умумии даромад", v:fmt(allIncome),          c:"text-green-600"},
                {l:"Умумии харҷ",   v:fmt(allExpense),         c:"text-red-600"},
                {l:"Фоида (нетто)", v:fmt(allIncome-allExpense),c:(allIncome-allExpense)>=0?"text-blue-600":"text-red-600"},
                {l:"Кормандон",     v:employees.length+" нафар", c:""},
                {l:"Маоши боқӣ",   v:fmt(pendingTotal),        c:pendingTotal>0?"text-amber-600":"text-green-600"},
                {l:"Қарзи счётҳо", v:fmt(invoiceDebt),         c:invoiceDebt>0?"text-red-600":"text-green-600"},
                {l:"Андозҳои боқӣ",v:fmt(taxDebt),             c:taxDebt>0?"text-red-600":"text-green-600"},
              ].map(r=>(
                <div key={r.l} className="flex justify-between py-1.5 border-b border-gray-50 last:border-0 text-[12px]">
                  <span className="text-gray-500">{r.l}</span>
                  <span className={`font-semibold ${r.c}`}>{r.v}</span>
                </div>
              ))}
            </div>
            <div className="bg-white border border-gray-100 rounded-2xl p-5">
              <div className="text-[13px] font-semibold mb-3">Харҷ аз рӯи категория</div>
              {byCat.length===0&&<div className="text-[12px] text-gray-400 text-center py-8">Маълумот нест</div>}
              {byCat.map(([cat,val])=>{
                const pct=allExpense>0?Math.round(val/allExpense*100):0;
                return (
                  <div key={cat} className="flex items-center gap-2 mb-2">
                    <div className="w-2.5 h-2.5 rounded-sm flex-shrink-0" style={{background:CAT_COLORS[cat]??"#ccc"}}/>
                    <span className="text-[11px] w-24 flex-shrink-0">{CAT_LABELS[cat]??cat}</span>
                    <div className="flex-1 h-1.5 bg-gray-100 rounded-full overflow-hidden">
                      <div className="h-full rounded-full" style={{width:`${pct}%`,background:CAT_COLORS[cat]??"#ccc"}}/>
                    </div>
                    <span className="text-[10px] text-gray-400 w-7">{pct}%</span>
                    <span className="text-[11px] font-medium w-20 text-right">{fmtM(val)}</span>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* ── P&L ── */}
        {tab==="pl"&&<PLPanel financeTx={financeTx} projects={projects}/>}

        {/* ── CASH FLOW ── */}
        {tab==="cashflow"&&<CashFlowPanel financeTx={financeTx} initialBalance={initialBalance}/>}

        {/* ── SALARY ── */}
        {tab==="salary"&&(
          <SalaryPanel employees={employees} salaryPayments={salaryPayments} canEdit={canEdit} isAdmin={isAdmin}
            addEmployee={addEmployee} updateEmployee={updateEmployee} deleteEmployee={deleteEmployee}
            generateMonthlySalaries={generateMonthlySalaries} paySalary={paySalary} updateSalaryPayment={updateSalaryPayment}
            currentUser={currentUser}/>
        )}

        {/* ── INVOICES ── */}
        {tab==="invoices"&&(
          <InvoicesPanel invoices={invoices} suppliers={suppliers} projects={projects} canEdit={canEdit}
            addInvoice={addInvoice} updateInvoice={updateInvoice} payInvoice={payInvoice} deleteInvoice={deleteInvoice} currentUser={currentUser}/>
        )}

        {/* ── BUDGET ── */}
        {tab==="budget"&&<BudgetPanel budgetItems={budgetItems} financeTx={financeTx} setBudgetItem={setBudgetItem} canEdit={isAdmin}/>}

        {/* ── TAXES ── */}
        {tab==="taxes"&&<TaxesPanel taxRecords={taxRecords} canEdit={canEdit} addTaxRecord={addTaxRecord} payTax={payTax}/>}

        {/* ── TX LIST ── */}
        {tab==="txlist"&&(
          <div className="bg-white border border-gray-100 rounded-2xl overflow-hidden">
            <div className="px-4 py-3 border-b border-gray-100 flex flex-wrap gap-2 items-center">
              <span className="text-[13px] font-semibold">Ҳамаи амалиётҳо</span>
              <div className="flex flex-wrap gap-2 ml-auto">
                <input type="date" className="px-2 py-1.5 border border-gray-200 rounded-lg text-[11px]" value={dateFrom} onChange={e=>setDateFrom(e.target.value)}/>
                <input type="date" className="px-2 py-1.5 border border-gray-200 rounded-lg text-[11px]" value={dateTo}   onChange={e=>setDateTo(e.target.value)}/>
                <select className="px-2 py-1.5 border border-gray-200 rounded-lg text-[11px]" value={fType} onChange={e=>setFType(e.target.value)}>
                  <option value="all">Ҳама</option><option value="income">Даромад</option><option value="expense">Харҷ</option>
                </select>
                <select className="px-2 py-1.5 border border-gray-200 rounded-lg text-[11px]" value={fCat} onChange={e=>setFCat(e.target.value)}>
                  <option value="all">Ҳама</option>
                  {Object.entries(CAT_LABELS).map(([k,l])=><option key={k} value={k}>{l}</option>)}
                </select>
                {(dateFrom||dateTo||fType!=="all"||fCat!=="all")&&<button onClick={()=>{setDateFrom("");setDateTo("");setFCat("all");setFType("all");}} className="px-2 py-1.5 border border-red-200 text-red-500 rounded-lg text-[11px]">✕</button>}
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-[12px]">
                <thead><tr className="border-b border-gray-100">{["Сана","Намуд","Категория","Маблағ","Тавсиф","Кӣ",""].map(h=><th key={h} className="text-left py-2.5 px-3 text-gray-400 font-medium whitespace-nowrap">{h}</th>)}</tr></thead>
                <tbody>
                  {filtered.length===0&&<tr><td colSpan={7} className="text-center py-8 text-gray-400">Амалиётҳо нест</td></tr>}
                  {filtered.slice(0,100).map(t=>(
                    <tr key={t.id} className="border-b border-gray-50 hover:bg-gray-50">
                      <td className="py-2 px-3 text-gray-500 whitespace-nowrap">{t.date}</td>
                      <td className="py-2 px-3"><span className={`text-[10px] px-2 py-0.5 rounded-full font-medium ${t.type==="income"?"bg-green-50 text-green-700":"bg-red-50 text-red-600"}`}>{t.type==="income"?"Даромад":"Харҷ"}</span></td>
                      <td className="py-2 px-3"><span className="text-[10px] px-2 py-0.5 rounded-full" style={{background:(CAT_COLORS[t.category]??"#ccc")+"22",color:CAT_COLORS[t.category]??"#555"}}>{CAT_LABELS[t.category]??t.category}</span></td>
                      <td className={`py-2 px-3 font-semibold whitespace-nowrap ${t.type==="income"?"text-green-600":"text-red-600"}`}>{t.type==="income"?"+":"-"}{t.amountTJS.toLocaleString()}</td>
                      <td className="py-2 px-3 max-w-[180px] truncate">{t.description}</td>
                      <td className="py-2 px-3 text-gray-400">{t.createdBy}</td>
                      <td className="py-2 px-3">{isAdmin&&<button onClick={()=>deleteTx(t.id)} className="text-[10px] text-red-400 hover:text-red-600">🗑</button>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* ── AGENTS (Таъминотчиён) ── */}
        {tab==="agents"&&(
          <AgentsPanel
            agentExp={agentExp} agentAdv={agentAdv}
            employees={employees} projects={projects}
            isAdmin={isAdmin} canEdit={canEdit}
            currentUser={currentUser}
            onAddExp={addAgentExp} onAddAdv={addAgentAdv} onDelExp={delAgentExp}
            addEmployee={addEmployee}
          />
        )}

        {/* ── CATEGORIES (Категорияҳо) ── */}
        {tab==="categories"&&(
          <CategoryPanel
            financeTx={financeTx}
            CAT_LABELS={CAT_LABELS}
            CAT_COLORS={CAT_COLORS}
            isAdmin={isAdmin}
          />
        )}
      </div>

      {showAdd&&<AddTxModal projects={projects} onClose={()=>setShowAdd(false)} onAdd={(tx:any)=>{addTx(tx);setShowAdd(false);}} userName={currentUser?.name??""}/>}
      {showBal&&<BalanceModal current={initialBalance??{cash:0,card:0}} onClose={()=>setShowBal(false)} onSave={(c:number,k:number)=>{setInitialBalance(c,k);setShowBal(false);}}/>}
    </div>
  );
}

// ── PLPanel ─────────────────────────────────────────────────
function PLPanel({financeTx,projects}:any) {
  const plRef  = useRef<HTMLCanvasElement>(null);
  const catRef = useRef<HTMLCanvasElement>(null);
  const plInst  = useRef<any>(null);
  const catInst = useRef<any>(null);

  const months = Array.from({length:6},(_,i)=>{
    const d=new Date(); d.setMonth(d.getMonth()-(5-i));
    const key=d.toISOString().slice(0,7);
    const label=d.toLocaleDateString("ru",{month:"short",year:"2-digit"});
    const income =(financeTx as any[]).filter((t:any)=>t.type==="income"  &&t.date?.startsWith(key)).reduce((a:number,t:any)=>a+t.amountTJS,0);
    const expense=(financeTx as any[]).filter((t:any)=>t.type==="expense" &&t.date?.startsWith(key)).reduce((a:number,t:any)=>a+t.amountTJS,0);
    return {label,income,expense,profit:income-expense};
  });

  const byCat = Object.entries(
    (financeTx as any[]).filter((t:any)=>t.type==="expense")
      .reduce((a:any,t:any)=>({...a,[t.category]:(a[t.category]||0)+t.amountTJS}),{})
  ).sort((a:any,b:any)=>(b[1] as number)-(a[1] as number)).slice(0,6) as [string,number][];

  const last = months[months.length-1];
  const fmt2 = (n:number) => n.toLocaleString("ru")+" TJS";
  const fmtAxis = (v:any) => v>=1e6?(v/1e6).toFixed(1)+"М":v>=1000?(v/1000).toFixed(0)+"К":String(v);

  useEffect(()=>{
    let Chart: any;
    let mounted = true;
    import("chart.js").then(({Chart:C,registerables})=>{
      if (!mounted) return;
      C.register(...registerables);
      Chart = C;
      plInst.current?.destroy();
      catInst.current?.destroy();
      if (plRef.current) {
        plInst.current = new C(plRef.current,{
          type:"bar",
          data:{labels:months.map(m=>m.label),datasets:[
            {label:"Даромад",data:months.map(m=>m.income),backgroundColor:"#22c55e",borderRadius:4,order:2},
            {label:"Харҷ",   data:months.map(m=>m.expense),backgroundColor:"#ef4444",borderRadius:4,order:2},
            {label:"Фоида",  data:months.map(m=>m.profit),type:"line" as any,borderColor:"#3b82f6",backgroundColor:"#3b82f615",fill:true,tension:0.4,pointRadius:4,order:1,yAxisID:"y1"},
          ]},
          options:{responsive:true,maintainAspectRatio:false,
            plugins:{legend:{position:"top"},tooltip:{callbacks:{label:(ctx:any)=>" "+fmt2(ctx.raw)}}},
            scales:{y:{ticks:{callback:fmtAxis,font:{size:10}},grid:{color:"#f0f0ee"}},y1:{position:"right",ticks:{callback:fmtAxis,font:{size:10}},grid:{display:false}},x:{grid:{display:false}}}
          }
        });
      }
      if (catRef.current&&byCat.length) {
        catInst.current = new C(catRef.current,{
          type:"doughnut",
          data:{labels:byCat.map(([k])=>CAT_LABELS[k]??k),datasets:[{data:byCat.map(([,v])=>v),backgroundColor:byCat.map(([k])=>CAT_COLORS[k]??"#ccc"),borderWidth:3,borderColor:"#fff",hoverOffset:8}]},
          options:{responsive:true,maintainAspectRatio:false,cutout:"60%",plugins:{legend:{position:"right",labels:{font:{size:10},padding:8,usePointStyle:true}}}}
        });
      }
    });
    return ()=>{ mounted=false; plInst.current?.destroy(); catInst.current?.destroy(); };
  },[]);// eslint-disable-line

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-3 gap-3">
        {[{l:"Даромади моҳ",v:fmt2(last.income),c:"text-green-600"},{l:"Харҷи моҳ",v:fmt2(last.expense),c:"text-red-600"},{l:"Фоидаи моҳ",v:fmt2(last.profit),c:last.profit>=0?"text-blue-600":"text-red-600"}].map(k=>(
          <div key={k.l} className="bg-white border border-gray-100 rounded-2xl p-4">
            <div className="text-[11px] text-gray-400 mb-1">{k.l}</div>
            <div className={`text-[16px] font-semibold ${k.c}`}>{k.v}</div>
          </div>
        ))}
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 bg-white border border-gray-100 rounded-2xl p-5">
          <div className="text-[13px] font-semibold mb-3">P&L — 6 моҳи охир</div>
          <div style={{height:260}}><canvas ref={plRef}/></div>
        </div>
        <div className="bg-white border border-gray-100 rounded-2xl p-5">
          <div className="text-[13px] font-semibold mb-3">Харҷ аз рӯи навъ</div>
          {byCat.length>0?<div style={{height:260}}><canvas ref={catRef}/></div>:<div className="flex items-center justify-center h-48 text-gray-400 text-[12px]">Харҷ нест</div>}
        </div>
      </div>
      <div className="bg-white border border-gray-100 rounded-2xl overflow-hidden">
        <div className="px-5 py-3 border-b border-gray-100 text-[13px] font-semibold">P&L аз рӯи лоиҳа</div>
        <table className="w-full text-[12px]">
          <thead><tr className="border-b border-gray-100">{["Лоиҳа","Даромад","Харҷ","Фоида","Маржа"].map(h=><th key={h} className="text-left py-2.5 px-4 text-gray-400 font-medium">{h}</th>)}</tr></thead>
          <tbody>
            {(projects as any[]).filter((p:any)=>p.status==="active").map((p:any)=>{
              const inc=(financeTx as any[]).filter((t:any)=>t.type==="income" &&t.projectId===p.id).reduce((a:number,t:any)=>a+t.amountTJS,0);
              const exp=(financeTx as any[]).filter((t:any)=>t.type==="expense"&&t.projectId===p.id).reduce((a:number,t:any)=>a+t.amountTJS,0);
              const pr=inc-exp; const m=inc>0?Math.round(pr/inc*100):0;
              return (<tr key={p.id} className="border-b border-gray-50 hover:bg-gray-50">
                <td className="py-2.5 px-4 font-medium">{p.icon} {p.name}</td>
                <td className="py-2.5 px-4 text-green-600 font-semibold">{fmt2(inc)}</td>
                <td className="py-2.5 px-4 text-red-500">{fmt2(exp)}</td>
                <td className={`py-2.5 px-4 font-semibold ${pr>=0?"text-blue-600":"text-red-600"}`}>{fmt2(pr)}</td>
                <td className="py-2.5 px-4"><span className={`text-[10px] px-2 py-0.5 rounded-full font-medium ${m>=20?"bg-green-50 text-green-700":m>=0?"bg-amber-50 text-amber-700":"bg-red-50 text-red-600"}`}>{m}%</span></td>
              </tr>);
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ── CashFlowPanel ───────────────────────────────────────────
function CashFlowPanel({financeTx,initialBalance}:any) {
  const months=Array.from({length:6},(_,i)=>{
    const d=new Date(); d.setMonth(d.getMonth()-(5-i));
    const key=d.toISOString().slice(0,7);
    const label=d.toLocaleDateString("ru",{month:"long",year:"numeric"});
    const income =(financeTx as any[]).filter((t:any)=>t.type==="income" &&t.date?.startsWith(key)).reduce((a:number,t:any)=>a+t.amountTJS,0);
    const expense=(financeTx as any[]).filter((t:any)=>t.type==="expense"&&t.date?.startsWith(key)).reduce((a:number,t:any)=>a+t.amountTJS,0);
    return {label,income,expense,net:income-expense};
  });
  let running=(initialBalance?.cash??0)+(initialBalance?.card??0);
  return (
    <div className="bg-white border border-gray-100 rounded-2xl overflow-hidden">
      <div className="px-5 py-3 border-b border-gray-100 text-[13px] font-semibold">Ҷараёни пул (Cash Flow)</div>
      <div className="overflow-x-auto">
        <table className="w-full text-[12px]">
          <thead><tr className="border-b border-gray-100">{["Давра","Воридот","Хуруҷ","Соф","Баланс"].map(h=><th key={h} className="text-left py-3 px-4 text-gray-400 font-medium whitespace-nowrap">{h}</th>)}</tr></thead>
          <tbody>
            {months.map(m=>{
              running+=m.net;
              return (<tr key={m.label} className="border-b border-gray-50 hover:bg-gray-50">
                <td className="py-3 px-4 font-medium">{m.label}</td>
                <td className="py-3 px-4 text-green-600 font-semibold">+{m.income.toLocaleString()}</td>
                <td className="py-3 px-4 text-red-500">-{m.expense.toLocaleString()}</td>
                <td className={`py-3 px-4 font-bold ${m.net>=0?"text-blue-600":"text-red-600"}`}>{m.net>=0?"+":""}{m.net.toLocaleString()}</td>
                <td className={`py-3 px-4 font-semibold ${running>=0?"text-green-600":"text-red-600"}`}>{running.toLocaleString()} TJS</td>
              </tr>);
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ── SalaryPanel ─────────────────────────────────────────────
function SalaryPanel({employees,salaryPayments,canEdit,isAdmin,addEmployee,updateEmployee,deleteEmployee,generateMonthlySalaries,paySalary,updateSalaryPayment,currentUser}:any) {
  const [view,setView]=useState<"list"|"pays"|"add">("list");
  const [month,setMonth]=useState(new Date().toISOString().slice(0,7));
  const [editEmp,setEditEmp]=useState<any>(null);
  const [form,setForm]=useState<any>({name:"",position:"",department:"office",salaryType:"fixed",salaryAmount:0,phone:"",hireDate:today(),isActive:true});
  const inp="w-full px-3 py-2 border border-gray-100 rounded-xl text-[12px]";
  const ff=(k:string)=>(v:any)=>setForm((p:any)=>({...p,[k]:v}));
  const DEPT={"office":"Офис","production":"Завод","construction":"Сохтмон","management":"Роҳбарият","security":"Муҳофизат"};
  const monthPays=salaryPayments.filter((p:any)=>p.month===month);
  const paidTotal=monthPays.filter((p:any)=>p.isPaid).reduce((a:number,p:any)=>a+p.netAmount,0);
  const unpaidTotal=monthPays.filter((p:any)=>!p.isPaid).reduce((a:number,p:any)=>a+p.netAmount,0);
  const save=()=>{if(!form.name)return;if(editEmp)updateEmployee(editEmp.id,form);else addEmployee(form);setEditEmp(null);setView("list");setForm({name:"",position:"",department:"office",salaryType:"fixed",salaryAmount:0,phone:"",hireDate:today(),isActive:true});};
  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div className="flex gap-2 flex-wrap">
          {[["list","Кормандон"],["pays","Маош"],["add","+ Корманди нав"]].map(([k,l])=>(
            <button key={k} onClick={()=>{setView(k as any);if(k!=="add")setEditEmp(null);}} className={`px-4 py-2 rounded-xl text-[12px] transition-all ${view===k?"bg-[#1a1a1a] text-white":"border border-gray-200 text-gray-600"}`}>{l}</button>
          ))}
        </div>
        {view==="pays"&&<div className="flex gap-2"><input type="month" className="px-3 py-2 border border-gray-200 rounded-xl text-[12px]" value={month} onChange={e=>setMonth(e.target.value)}/>{canEdit&&<button onClick={()=>generateMonthlySalaries(month)} className="px-4 py-2 bg-purple-600 text-white rounded-xl text-[12px] font-medium">⚡ Автоматӣ</button>}</div>}
      </div>
      {view==="list"&&(
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {employees.length===0&&<div className="col-span-3 text-center py-12 text-gray-400 text-[12px]">Кормандон нест</div>}
          {employees.map((e:any)=>(
            <div key={e.id} className={`bg-white border border-gray-100 rounded-2xl p-4 ${!e.isActive?"opacity-60":""}`}>
              <div className="flex items-start justify-between mb-2">
                <div>
                  <div className="text-[13px] font-semibold">{e.name}</div>
                  <div className="text-[11px] text-gray-400">{e.position}</div>
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-purple-50 text-purple-700">{(DEPT as any)[e.department]??e.department}</span>
                </div>
                {isAdmin&&<div className="flex gap-1"><button onClick={()=>{setEditEmp(e);setForm({...e});setView("add");}} className="w-7 h-7 border border-gray-200 rounded-lg flex items-center justify-center text-[10px]">✏️</button><button onClick={()=>{if(window.confirm(`«${e.name}» ҳазф?`))deleteEmployee(e.id);}} className="w-7 h-7 border border-red-100 rounded-lg flex items-center justify-center text-[10px] hover:bg-red-50">🗑</button></div>}
              </div>
              <div className="text-[14px] font-bold mt-2">{e.salaryAmount.toLocaleString()} TJS</div>
              {e.phone&&<div className="text-[11px] text-gray-400 mt-1">📞 {e.phone}</div>}
            </div>
          ))}
        </div>
      )}
      {view==="pays"&&(
        <div>
          <div className="grid grid-cols-3 gap-3 mb-4">
            {[{l:"Ҳамагӣ",v:(paidTotal+unpaidTotal).toLocaleString()+" TJS"},{l:"Пардохт",v:paidTotal.toLocaleString()+" TJS",c:"text-green-600"},{l:"Боқӣ",v:unpaidTotal.toLocaleString()+" TJS",c:unpaidTotal>0?"text-red-600":"text-green-600"}].map(k=>(
              <div key={k.l} className="bg-white border border-gray-100 rounded-xl p-3 text-center">
                <div className="text-[11px] text-gray-400">{k.l}</div>
                <div className={`text-[14px] font-semibold ${(k as any).c??""}`}>{k.v}</div>
              </div>
            ))}
          </div>
          <div className="bg-white border border-gray-100 rounded-2xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-[12px]">
                <thead><tr className="border-b border-gray-100">{["Корманд","Асос","Бонус","Ҷарима","Соф","Ҳолат","Амал"].map(h=><th key={h} className="text-left py-2.5 px-3 text-gray-400 font-medium whitespace-nowrap">{h}</th>)}</tr></thead>
                <tbody>
                  {monthPays.length===0&&<tr><td colSpan={7} className="text-center py-8 text-gray-400">Маоши ин моҳ нест. «Автоматӣ» клик кунед.</td></tr>}
                  {monthPays.map((p:any)=>{
                    const emp=employees.find((e:any)=>e.id===p.employeeId);
                    return (<tr key={p.id} className="border-b border-gray-50">
                      <td className="py-2.5 px-3 font-medium">{emp?.name??"-"}</td>
                      <td className="py-2.5 px-3">{p.baseAmount.toLocaleString()}</td>
                      <td className="py-2.5 px-3 text-green-600">{p.bonus>0?"+"+p.bonus:"-"}</td>
                      <td className="py-2.5 px-3 text-red-500">{p.deductions>0?"-"+p.deductions:"-"}</td>
                      <td className="py-2.5 px-3 font-bold">{p.netAmount.toLocaleString()} TJS</td>
                      <td className="py-2.5 px-3"><span className={`text-[10px] px-2 py-0.5 rounded-full font-medium ${p.isPaid?"bg-green-50 text-green-700":"bg-amber-50 text-amber-700"}`}>{p.isPaid?"✓ Пардохт":"Кутиш"}</span></td>
                      <td className="py-2.5 px-3">{!p.isPaid&&canEdit&&<button onClick={()=>paySalary(p.id)} className="text-[11px] px-3 py-1 bg-green-50 text-green-700 border border-green-200 rounded-lg">Пардохт</button>}</td>
                    </tr>);
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
      {(view==="add")&&(
        <div className="bg-white border border-gray-100 rounded-2xl p-5 max-w-lg">
          <div className="text-[14px] font-semibold mb-4">{editEmp?"Таҳрир":"Корманди нав"}</div>
          <div className="space-y-3">
            <div><label className="text-[11px] text-gray-400 block mb-1">Ном*</label><input className={inp} value={form.name} onChange={e=>ff("name")(e.target.value)}/></div>
            <div className="grid grid-cols-2 gap-2">
              <div><label className="text-[11px] text-gray-400 block mb-1">Мансаб</label><input className={inp} value={form.position||""} onChange={e=>ff("position")(e.target.value)} placeholder="Ронанда"/></div>
              <div><label className="text-[11px] text-gray-400 block mb-1">Бахш</label>
                <select className={inp} value={form.department} onChange={e=>ff("department")(e.target.value)}>
                  {Object.entries(DEPT).map(([k,l])=><option key={k} value={k}>{l}</option>)}
                </select></div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div><label className="text-[11px] text-gray-400 block mb-1">Намуди маош</label>
                <select className={inp} value={form.salaryType} onChange={e=>ff("salaryType")(e.target.value)}>
                  <option value="fixed">Собит</option><option value="hourly">Соатӣ</option><option value="piecework">Кордастӣ</option>
                </select></div>
              <div><label className="text-[11px] text-gray-400 block mb-1">Маблағ (TJS)</label><input type="number" className={inp} value={form.salaryAmount||""} onChange={e=>ff("salaryAmount")(+e.target.value)} placeholder="0"/></div>
            </div>
            <div><label className="text-[11px] text-gray-400 block mb-1">Телефон</label><input className={inp} value={form.phone||""} onChange={e=>ff("phone")(e.target.value)}/></div>
            <label className="flex items-center gap-2 text-[12px] cursor-pointer"><input type="checkbox" checked={form.isActive} onChange={e=>ff("isActive")(e.target.checked)}/>Фаъол аст</label>
            <div className="flex gap-2">
              <button onClick={()=>setView("list")} className="flex-1 py-2 border border-gray-200 rounded-xl text-[12px]">Бекор</button>
              <button onClick={save} className="flex-1 py-2 bg-[#1a1a1a] text-white rounded-xl text-[12px] font-semibold">{editEmp?"Сабт":"Илова"}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ── InvoicesPanel ───────────────────────────────────────────
function InvoicesPanel({invoices,suppliers,projects,canEdit,addInvoice,updateInvoice,payInvoice,deleteInvoice,currentUser}:any) {
  const [filter,setFilter]=useState("all");
  const [showAdd,setShowAdd]=useState(false);
  const [payId,setPayId]=useState<string|null>(null);
  const [payAmt,setPayAmt]=useState("");
  const STATUS_CLS:Record<string,string>={draft:"bg-gray-100 text-gray-600",sent:"bg-blue-50 text-blue-700",partial:"bg-amber-50 text-amber-700",paid:"bg-green-50 text-green-700",overdue:"bg-red-50 text-red-700"};
  const STATUS_LBL:Record<string,string>={draft:"Черновик",sent:"Фиристода",partial:"Қисман",paid:"Пардохт",overdue:"Таъхир"};
  const list=(invoices as any[]).filter((i:any)=>filter==="all"||i.status===filter||i.type===filter);
  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div className="flex gap-1 flex-wrap">
          {[["all","Ҳама"],["incoming","Воридӣ"],["outgoing","Хуруҷӣ"],["overdue","Таъхир"],["paid","Пардохт"]].map(([k,l])=>(
            <button key={k} onClick={()=>setFilter(k)} className={`px-3 py-1.5 rounded-lg text-[11px] border ${filter===k?"bg-[#1a1a1a] text-white border-transparent":"border-gray-200 text-gray-600"}`}>{l}</button>
          ))}
        </div>
        {canEdit&&<button onClick={()=>setShowAdd(true)} className="px-4 py-2 bg-[#1a1a1a] text-white rounded-xl text-[12px] font-medium">+ Счёт-фактура</button>}
      </div>
      <div className="bg-white border border-gray-100 rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-[12px]">
            <thead><tr className="border-b border-gray-100">{["№","Намуд","Таъминкор","Сана","Мӯҳлат","Ҷамъ","Пардохт","Ҳолат",""].map(h=><th key={h} className="text-left py-2.5 px-3 text-gray-400 font-medium whitespace-nowrap">{h}</th>)}</tr></thead>
            <tbody>
              {list.length===0&&<tr><td colSpan={9} className="text-center py-8 text-gray-400">Счётҳо нест</td></tr>}
              {list.map((inv:any)=>{
                const isOverdue=new Date(inv.dueDate)<new Date()&&inv.status!=="paid";
                const sk=isOverdue?"overdue":inv.status;
                return (<tr key={inv.id} className="border-b border-gray-50 hover:bg-gray-50">
                  <td className="py-2.5 px-3 font-mono">{inv.number}</td>
                  <td className="py-2.5 px-3"><span className={`text-[10px] px-2 py-0.5 rounded-full ${inv.type==="incoming"?"bg-red-50 text-red-700":"bg-green-50 text-green-700"}`}>{inv.type==="incoming"?"Воридӣ":"Хуруҷӣ"}</span></td>
                  <td className="py-2.5 px-3 font-medium">{inv.supplierName}</td>
                  <td className="py-2.5 px-3 text-gray-500">{inv.date}</td>
                  <td className={`py-2.5 px-3 ${isOverdue?"text-red-600 font-medium":""}`}>{inv.dueDate}</td>
                  <td className="py-2.5 px-3 font-semibold">{inv.totalAmount.toLocaleString()}</td>
                  <td className="py-2.5 px-3 text-green-600">{inv.paidAmount.toLocaleString()}</td>
                  <td className="py-2.5 px-3"><span className={`text-[10px] px-2 py-0.5 rounded-full font-medium ${STATUS_CLS[sk]}`}>{STATUS_LBL[sk]??sk}</span></td>
                  <td className="py-2.5 px-3">
                    <div className="flex gap-1">
                      {inv.status!=="paid"&&canEdit&&<button onClick={()=>{setPayId(inv.id);setPayAmt(String(inv.totalAmount-inv.paidAmount));}} className="text-[10px] px-2 py-0.5 bg-green-50 text-green-700 border border-green-200 rounded">Пардохт</button>}
                      <button onClick={()=>{if(window.confirm("Ҳазф?"))deleteInvoice(inv.id);}} className="text-[10px] text-red-400">🗑</button>
                    </div>
                  </td>
                </tr>);
              })}
            </tbody>
          </table>
        </div>
      </div>
      {payId&&(
        <div className="fixed inset-0 bg-black/30 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-sm p-5 shadow-xl">
            <div className="text-[14px] font-semibold mb-4">Пардохти счёт</div>
            <input type="number" className="w-full px-3 py-2 border border-gray-100 rounded-xl text-[12px] mb-4" value={payAmt} onChange={e=>setPayAmt(e.target.value)}/>
            <div className="flex gap-2">
              <button onClick={()=>setPayId(null)} className="flex-1 py-2 border border-gray-200 rounded-xl text-[12px]">Бекор</button>
              <button onClick={()=>{payInvoice(payId,+payAmt);setPayId(null);}} className="flex-1 py-2 bg-green-600 text-white rounded-xl text-[12px] font-semibold">✓ Пардохт</button>
            </div>
          </div>
        </div>
      )}
      {showAdd&&<AddInvoiceModal onClose={()=>setShowAdd(false)} onAdd={(inv:any)=>{addInvoice({...inv,paidAmount:0,status:"sent",createdBy:currentUser?.name??""});setShowAdd(false);}} suppliers={suppliers} projects={projects}/>}
    </div>
  );
}

// ── BudgetPanel ─────────────────────────────────────────────
function BudgetPanel({budgetItems,financeTx,setBudgetItem,canEdit}:any) {
  const y=new Date().getFullYear(), m0=new Date().getMonth()+1;
  const [y2,setY2]=useState(y),[m2,setM2]=useState(m0);
  const [editCat,setEditCat]=useState<string|null>(null),[editVal,setEditVal]=useState("");
  const rows=Object.entries(CAT_LABELS).map(([cat,label])=>{
    const b=(budgetItems as any[]).find((x:any)=>x.year===y2&&x.month===m2&&x.category===cat);
    const key=`${y2}-${String(m2).padStart(2,"0")}`;
    const actual=(financeTx as any[]).filter((t:any)=>t.type==="expense"&&t.category===cat&&t.date?.startsWith(key)).reduce((a:number,t:any)=>a+t.amountTJS,0);
    const planned=b?.planned??0;
    const pct=planned>0?Math.round(actual/planned*100):0;
    return {cat,label,planned,actual,diff:planned>0?actual-planned:0,pct};
  }).filter(r=>r.planned>0||r.actual>0);
  const tp=rows.reduce((a,r)=>a+r.planned,0),ta=rows.reduce((a,r)=>a+r.actual,0);
  return (
    <div>
      <div className="flex items-center gap-3 mb-4">
        <select className="px-3 py-2 border border-gray-200 rounded-xl text-[12px]" value={y2} onChange={e=>setY2(+e.target.value)}>{[2025,2026,2027].map(y=><option key={y} value={y}>{y}</option>)}</select>
        <select className="px-3 py-2 border border-gray-200 rounded-xl text-[12px]" value={m2} onChange={e=>setM2(+e.target.value)}>{Array.from({length:12},(_,i)=>i+1).map(m=><option key={m} value={m}>{new Date(2026,m-1).toLocaleDateString("ru",{month:"long"})}</option>)}</select>
      </div>
      <div className="bg-white border border-gray-100 rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-[12px]">
            <thead><tr className="border-b border-gray-100">{["Категория","Буҷет","Факт","Фарқ","Иҷро %",""].map(h=><th key={h} className="text-left py-3 px-4 text-gray-400 font-medium whitespace-nowrap">{h}</th>)}</tr></thead>
            <tbody>
              {rows.map(r=>(
                <tr key={r.cat} className="border-b border-gray-50 hover:bg-gray-50">
                  <td className="py-3 px-4 font-medium">{r.label}</td>
                  <td className="py-3 px-4">{editCat===r.cat?<div className="flex gap-1"><input type="number" className="w-24 px-2 py-1 border border-blue-200 rounded-lg text-[11px]" value={editVal} onChange={e=>setEditVal(e.target.value)}/><button onClick={()=>{setBudgetItem({year:y2,month:m2,category:r.cat as any,planned:+editVal});setEditCat(null);}} className="px-2 py-1 bg-blue-600 text-white rounded-lg text-[10px]">✓</button></div>:<span className={r.planned>0?"font-semibold":"text-gray-300"}>{r.planned>0?r.planned.toLocaleString():"—"}</span>}</td>
                  <td className="py-3 px-4">{r.actual>0?r.actual.toLocaleString():"—"}</td>
                  <td className={`py-3 px-4 font-semibold ${r.diff>0?"text-red-600":r.diff<0?"text-green-600":"text-gray-400"}`}>{r.planned>0?(r.diff>0?"+":"")+r.diff.toLocaleString():"—"}</td>
                  <td className="py-3 px-4">{r.planned>0&&<div className="flex items-center gap-2"><div className="w-16 h-1.5 bg-gray-100 rounded-full overflow-hidden"><div className={`h-full rounded-full ${r.pct>110?"bg-red-500":r.pct>80?"bg-amber-400":"bg-green-500"}`} style={{width:`${Math.min(100,r.pct)}%`}}/></div><span className={`text-[10px] font-medium ${r.pct>110?"text-red-600":r.pct>80?"text-amber-600":"text-green-600"}`}>{r.pct}%</span></div>}</td>
                  <td className="py-3 px-4">{canEdit&&<button onClick={()=>{setEditCat(r.cat);setEditVal(String(r.planned));}} className="text-[10px] text-blue-500 hover:underline">✏️</button>}</td>
                </tr>
              ))}
              {rows.length>0&&<tr className="border-t-2 border-gray-200 bg-gray-50 font-semibold">
                <td className="py-3 px-4">ҶАМЪ</td><td className="py-3 px-4">{tp.toLocaleString()}</td><td className="py-3 px-4">{ta.toLocaleString()}</td>
                <td className={`py-3 px-4 ${ta-tp>0?"text-red-600":"text-green-600"}`}>{(ta-tp).toLocaleString()}</td>
                <td className="py-3 px-4">{tp>0?Math.round(ta/tp*100)+"%":"—"}</td><td/>
              </tr>}
              {rows.length===0&&<tr><td colSpan={6} className="text-center py-8 text-gray-400 text-[12px]">Буҷет ворид нашудааст. Тугмаи ✏️ клик кунед.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

// ── TaxesPanel ──────────────────────────────────────────────
function TaxesPanel({taxRecords,canEdit,addTaxRecord,payTax}:any) {
  const [showAdd,setShowAdd]=useState(false);
  const [form,setForm]=useState<any>({type:"income_tax",name:"",period:"",amount:0,dueDate:""});
  const inp="w-full px-3 py-2 border border-gray-100 rounded-xl text-[12px]";
  const pending=(taxRecords as any[]).filter((t:any)=>!t.isPaid);
  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <div className="flex gap-3">
          {[{l:"Ҳамагӣ",v:taxRecords.length},{l:"Кутиш",v:pending.length,c:"text-amber-600"},{l:"Қарз",v:pending.reduce((a:number,t:any)=>a+t.amount,0).toLocaleString()+" TJS",c:"text-red-600"}].map(k=>(
            <div key={k.l} className="bg-white border border-gray-100 rounded-xl p-3 text-center min-w-[80px]">
              <div className="text-[10px] text-gray-400">{k.l}</div>
              <div className={`text-[14px] font-semibold ${(k as any).c??""}`}>{k.v}</div>
            </div>
          ))}
        </div>
        {canEdit&&<button onClick={()=>setShowAdd(true)} className="px-4 py-2 bg-[#1a1a1a] text-white rounded-xl text-[12px] font-medium">+ Андоз</button>}
      </div>
      <div className="bg-white border border-gray-100 rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-[12px]">
            <thead><tr className="border-b border-gray-100">{["Намуд","Давра","Маблағ","Мӯҳлат","Ҳолат","Амал"].map(h=><th key={h} className="text-left py-2.5 px-4 text-gray-400 font-medium whitespace-nowrap">{h}</th>)}</tr></thead>
            <tbody>
              {taxRecords.length===0&&<tr><td colSpan={6} className="text-center py-8 text-gray-400">Андозҳо нест</td></tr>}
              {(taxRecords as any[]).map((t:any)=>{
                const isOv=!t.isPaid&&new Date(t.dueDate)<new Date();
                return (<tr key={t.id} className="border-b border-gray-50 hover:bg-gray-50">
                  <td className="py-2.5 px-4 font-medium">{t.name||TAX_LABELS[t.type]||t.type}</td>
                  <td className="py-2.5 px-4 text-gray-500">{t.period}</td>
                  <td className="py-2.5 px-4 font-semibold">{t.amount.toLocaleString()} TJS</td>
                  <td className={`py-2.5 px-4 ${isOv?"text-red-600 font-medium":""}`}>{t.dueDate}</td>
                  <td className="py-2.5 px-4"><span className={`text-[10px] px-2 py-0.5 rounded-full font-medium ${t.isPaid?"bg-green-50 text-green-700":isOv?"bg-red-50 text-red-700":"bg-amber-50 text-amber-700"}`}>{t.isPaid?"✓ Пардохт":isOv?"Таъхир":"Кутиш"}</span></td>
                  <td className="py-2.5 px-4">{!t.isPaid&&canEdit&&<button onClick={()=>payTax(t.id)} className="text-[11px] px-3 py-1 bg-green-50 text-green-700 border border-green-200 rounded-lg">Пардохт</button>}</td>
                </tr>);
              })}
            </tbody>
          </table>
        </div>
      </div>
      {showAdd&&(
        <div className="fixed inset-0 bg-black/30 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-sm shadow-xl p-5">
            <div className="flex items-center justify-between mb-4"><span className="text-[14px] font-semibold">Андози нав</span><button onClick={()=>setShowAdd(false)}>✕</button></div>
            <div className="space-y-3">
              <div><label className="text-[11px] text-gray-400 block mb-1">Намуди андоз</label>
                <select className={inp} value={form.type} onChange={e=>setForm((f:any)=>({...f,type:e.target.value}))}>
                  {Object.entries(TAX_LABELS).map(([k,l])=><option key={k} value={k}>{l}</option>)}
                </select></div>
              <div><label className="text-[11px] text-gray-400 block mb-1">Ном</label><input className={inp} value={form.name} onChange={e=>setForm((f:any)=>({...f,name:e.target.value}))}/></div>
              <div className="grid grid-cols-2 gap-2">
                <div><label className="text-[11px] text-gray-400 block mb-1">Давра</label><input className={inp} value={form.period} onChange={e=>setForm((f:any)=>({...f,period:e.target.value}))} placeholder="Q1 2026"/></div>
                <div><label className="text-[11px] text-gray-400 block mb-1">Маблағ</label><input type="number" className={inp} value={form.amount||""} onChange={e=>setForm((f:any)=>({...f,amount:+e.target.value}))}/></div>
              </div>
              <div><label className="text-[11px] text-gray-400 block mb-1">Мӯҳлат</label><input type="date" className={inp} value={form.dueDate} onChange={e=>setForm((f:any)=>({...f,dueDate:e.target.value}))}/></div>
            </div>
            <div className="flex gap-2 mt-4">
              <button onClick={()=>setShowAdd(false)} className="flex-1 py-2 border border-gray-200 rounded-xl text-[12px]">Бекор</button>
              <button onClick={()=>{if(!form.amount||!form.dueDate)return;addTaxRecord(form);setShowAdd(false);setForm({type:"income_tax",name:"",period:"",amount:0,dueDate:""}); }} className="flex-1 py-2 bg-[#1a1a1a] text-white rounded-xl text-[12px] font-semibold">Илова</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ── AgentsPanel (Таъминотчиён) ───────────────────────────────
function AgentsPanel({agentExp,agentAdv,employees,projects,isAdmin,canEdit,currentUser,onAddExp,onAddAdv,onDelExp,addEmployee}:any) {
  const [view,setView]=useState("overview");
  const [showAddExp,setShowAddExp]=useState(false);
  const [showAddAdv,setShowAddAdv]=useState(false);
  const [showAddAgent,setShowAddAgent]=useState(false);
  const [fAgent,setFAgent]=useState("all");
  const [fProj,setFProj]=useState("all");
  const [df,setDf]=useState(""),[dt,setDt]=useState("");

  // Agents are employees marked as agents
  const agents=(employees as any[]).filter((e:any)=>e.isActive!==false);

  const myId=currentUser?.id;
  const isAgent=!isAdmin&&!canEdit; // pure agent: can only add/view own expenses

  // Determine which expenses current user can see
  const visibleExp = isAgent
    ? (agentExp as AgentExpense[]).filter(e=>e.agentId===myId && new Date(e.date)>=new Date(Date.now()-10*86400000))
    : (agentExp as AgentExpense[]);

  const filtered=(visibleExp as AgentExpense[]).filter(e=>{
    if(fAgent!=="all"&&e.agentId!==fAgent)return false;
    if(fProj!=="all"&&String(e.projectId)!==fProj)return false;
    if(df&&e.date<df)return false;
    if(dt&&e.date>dt)return false;
    return true;
  });

  const totalAdv=(agentAdv as AgentAdvance[]).reduce((s,a)=>s+a.amount,0);
  const totalExp=(agentExp as AgentExpense[]).reduce((s,e)=>s+e.amount,0);

  const agentStats=agents.map((a:any)=>{
    const adv=(agentAdv as AgentAdvance[]).filter(x=>x.agentId===a.id).reduce((s,x)=>s+x.amount,0);
    const exp=(agentExp as AgentExpense[]).filter(x=>x.agentId===a.id).reduce((s,x)=>s+x.amount,0);
    return {agent:a,adv,exp,balance:adv-exp};
  });

  const printReport=()=>{
    const iframe=document.createElement("iframe");
    iframe.style.cssText="position:fixed;top:-9999px;left:-9999px;width:0;height:0;border:0;";
    document.body.appendChild(iframe);
    const doc=iframe.contentWindow?.document; if(!doc)return;
    doc.open();
    doc.write(`<!DOCTYPE html><html><head><meta charset="utf-8"><style>@page{size:A4;margin:12mm}body{font-family:Arial,sans-serif;font-size:10pt}table{width:100%;border-collapse:collapse}th{background:#f5f5f5;padding:5px 8px;border:1px solid #ccc;text-align:left;font-size:9pt}td{padding:5px 8px;border:1px solid #ddd;font-size:9pt}.tot{font-weight:700}</style></head><body>
<h2 style="margin:0 0 4px">ҶДММ «БУРҶИ БОХТАР» — Харҷи таъминотчиён</h2>
<table><tr><th>Сана</th><th>Таъминотчӣ</th><th>Тавсиф</th><th>Объект</th><th>Маблағ</th></tr>
${filtered.map(e=>{const a=agents.find((x:any)=>x.id===e.agentId);const p=(projects as any[]).find(x=>x.id===e.projectId);return`<tr><td>${e.date}</td><td>${a?.name??"-"}</td><td>${e.description}</td><td>${p?.name??"-"}</td><td class="tot">${e.amount.toLocaleString()} TJS</td></tr>`;}).join("")}
<tr><td colspan="4" class="tot" style="text-align:right">ҶАМЪ:</td><td class="tot">${filtered.reduce((s,e)=>s+e.amount,0).toLocaleString()} TJS</td></tr>
</table></body></html>`);
    doc.close();
    setTimeout(()=>{iframe.contentWindow?.print();setTimeout(()=>document.body.removeChild(iframe),2000);},400);
  };

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
        <div className="text-[14px] font-semibold">🚚 Таъминотчиён</div>
        <div className="flex gap-2 flex-wrap">
          <button onClick={printReport} className="px-3 py-2 border border-gray-200 rounded-xl text-[11px] bg-white hover:bg-gray-50">🖨 Чоп</button>
          {isAdmin&&<button onClick={()=>setShowAddAgent(true)} className="px-3 py-2 border border-blue-200 text-blue-700 rounded-xl text-[11px] bg-blue-50 hover:bg-blue-100">+ Таъминотчӣ</button>}
          {isAdmin&&<button onClick={()=>setShowAddAdv(true)} className="px-3 py-2 bg-blue-600 text-white rounded-xl text-[11px] font-medium">💵 Аванс</button>}
          <button onClick={()=>setShowAddExp(true)} className="px-3 py-2 bg-[#1a1a1a] text-white rounded-xl text-[11px] font-medium">+ Харҷ</button>
        </div>
      </div>

      {!isAgent&&(
        <div className="grid grid-cols-3 gap-2 mb-4">
          {[{l:"Умумии аванс",v:totalAdv,c:"text-blue-600"},{l:"Умумии харҷ",v:totalExp,c:"text-red-600"},{l:"Боқимонда",v:totalAdv-totalExp,c:(totalAdv-totalExp)>=0?"text-green-600":"text-red-600"}].map(k=>(
            <div key={k.l} className="bg-white border border-gray-100 rounded-xl p-3 text-center">
              <div className="text-[10px] text-gray-400">{k.l}</div>
              <div className={`text-[13px] font-bold ${k.c}`}>{k.v.toLocaleString()} TJS</div>
            </div>
          ))}
        </div>
      )}

      {/* Tabs */}
      {!isAgent&&(
        <div className="flex gap-1 mb-4">
          {[["overview","Баланс"],["expenses","Харҷҳо"],["advances","Авансҳо"]].map(([k,l])=>(
            <button key={k} onClick={()=>setView(k)} className={`px-3 py-2 rounded-lg text-[11px] transition-all ${view===k?"bg-[#1a1a1a] text-white":"bg-white border border-gray-200 text-gray-600"}`}>{l}</button>
          ))}
        </div>
      )}

      {/* Balance per agent */}
      {(!isAgent&&view==="overview")&&(
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {agents.length===0&&<div className="col-span-3 text-center py-12 text-gray-400 text-[12px]">Таъминотчиён нест. «+ Таъминотчӣ» клик кунед.</div>}
          {agentStats.map(({agent,adv,exp,balance}:any)=>(
            <div key={agent.id} className={`bg-white border rounded-2xl p-4 ${balance<adv*0.2&&adv>0?"border-amber-200":"border-gray-100"}`}>
              <div className="flex items-center gap-3 mb-3">
                <div className="w-10 h-10 rounded-xl bg-[#1a1a1a] flex items-center justify-center text-white text-[12px] font-bold flex-shrink-0">
                  {agent.name.split(" ").map((n:string)=>n[0]).join("").slice(0,2)}
                </div>
                <div><div className="text-[13px] font-semibold">{agent.name}</div><div className="text-[11px] text-gray-400">{agent.position||agent.department}</div></div>
              </div>
              <div className="space-y-1.5 text-[12px] mb-3">
                <div className="flex justify-between"><span className="text-gray-400">Аванс:</span><span className="font-medium text-blue-600">{adv.toLocaleString()} TJS</span></div>
                <div className="flex justify-between"><span className="text-gray-400">Харҷ:</span><span className="font-medium text-red-600">−{exp.toLocaleString()} TJS</span></div>
                <div className="flex justify-between pt-1.5 border-t border-gray-50"><span className="font-medium">Боқимонда:</span><span className={`font-bold text-[13px] ${balance>=0?"text-green-600":"text-red-600"}`}>{balance.toLocaleString()} TJS</span></div>
              </div>
              {adv>0&&<div className="w-full h-1.5 bg-gray-100 rounded-full overflow-hidden"><div className={`h-full rounded-full ${Math.round(exp/adv*100)>90?"bg-red-500":Math.round(exp/adv*100)>70?"bg-amber-400":"bg-green-500"}`} style={{width:`${Math.min(100,Math.round(exp/adv*100))}%`}}/></div>}
            </div>
          ))}
        </div>
      )}

      {/* Expenses list */}
      {(isAgent||view==="expenses")&&(
        <div>
          {!isAgent&&(
            <div className="flex flex-wrap gap-2 mb-3">
              <select className="px-3 py-2 border border-gray-200 rounded-xl text-[11px] bg-white" value={fAgent} onChange={e=>setFAgent(e.target.value)}>
                <option value="all">Ҳама таъминотчиён</option>
                {agents.map((a:any)=><option key={a.id} value={a.id}>{a.name}</option>)}
              </select>
              <select className="px-3 py-2 border border-gray-200 rounded-xl text-[11px] bg-white" value={fProj} onChange={e=>setFProj(e.target.value)}>
                <option value="all">Ҳама объектҳо</option>
                {(projects as any[]).filter((p:any)=>p.status==="active").map((p:any)=><option key={p.id} value={String(p.id)}>{p.name}</option>)}
              </select>
              <input type="date" className="px-3 py-2 border border-gray-200 rounded-xl text-[11px] bg-white" value={df} onChange={e=>setDf(e.target.value)}/>
              <input type="date" className="px-3 py-2 border border-gray-200 rounded-xl text-[11px] bg-white" value={dt} onChange={e=>setDt(e.target.value)}/>
            </div>
          )}
          {isAgent&&<div className="bg-blue-50 border border-blue-200 rounded-xl px-3 py-2 mb-3 text-[11px] text-blue-700">Шумо танҳо харҷҳои 10 рӯзи охири худро мебинед</div>}
          <div className="bg-white border border-gray-100 rounded-2xl overflow-hidden">
            <div className="px-4 py-3 border-b border-gray-100 flex justify-between">
              <span className="text-[12px] font-semibold">{filtered.length} харҷ</span>
              <span className="text-[12px] font-bold text-red-600">−{filtered.reduce((s,e)=>s+e.amount,0).toLocaleString()} TJS</span>
            </div>
            <div className="divide-y divide-gray-50">
              {filtered.length===0&&<div className="text-center py-10 text-gray-400 text-[12px]">Харҷҳо нест</div>}
              {filtered.map(e=>{
                const a=agents.find((x:any)=>x.id===e.agentId);
                const p=(projects as any[]).find((x:any)=>x.id===e.projectId);
                return (
                  <div key={e.id} className="px-4 py-3 flex items-start gap-3">
                    <div className="w-8 h-8 rounded-xl bg-red-50 flex items-center justify-center text-red-600 text-[10px] font-bold flex-shrink-0 mt-0.5">
                      {a?.name.split(" ").map((n:string)=>n[0]).join("").slice(0,2)??"-"}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="text-[12px] font-medium">{e.description}</div>
                      <div className="text-[10px] text-gray-400 mt-0.5">{e.date}{!isAgent?` · ${a?.name}`:""}{p?` · ${p.name}`:""}{e.receiptNote?` · ${e.receiptNote}`:""}</div>
                    </div>
                    <div className="flex items-center gap-2 flex-shrink-0">
                      <span className="text-[13px] font-bold text-red-600">−{e.amount.toLocaleString()}</span>
                      {isAdmin&&<button onClick={()=>{if(window.confirm("Ҳазф?"))onDelExp(e.id);}} className="text-gray-300 hover:text-red-400 text-[11px]">🗑</button>}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Advances */}
      {(!isAgent&&view==="advances")&&(
        <div className="bg-white border border-gray-100 rounded-2xl overflow-hidden">
          <div className="px-4 py-3 border-b border-gray-100 flex justify-between">
            <span className="text-[12px] font-semibold">{agentAdv.length} аванс</span>
            <span className="text-[12px] font-bold text-blue-600">+{totalAdv.toLocaleString()} TJS</span>
          </div>
          <div className="divide-y divide-gray-50">
            {agentAdv.length===0&&<div className="text-center py-10 text-gray-400 text-[12px]">Авансҳо нест</div>}
            {(agentAdv as AgentAdvance[]).map(a=>{
              const agent=agents.find((e:any)=>e.id===a.agentId);
              return (<div key={a.id} className="px-4 py-3 flex items-center gap-3">
                <div className="w-8 h-8 rounded-xl bg-blue-50 flex items-center justify-center text-blue-600 text-[10px] font-bold flex-shrink-0">{agent?.name.split(" ").map((n:string)=>n[0]).join("").slice(0,2)??"-"}</div>
                <div className="flex-1"><div className="text-[12px] font-medium">{agent?.name??"-"}</div><div className="text-[10px] text-gray-400">{a.date} · {a.givenBy}{a.note?` · ${a.note}`:""}</div></div>
                <span className="text-[13px] font-bold text-blue-600">+{a.amount.toLocaleString()}</span>
              </div>);
            })}
          </div>
        </div>
      )}

      {/* Modals */}
      {showAddExp&&(
        <div className="fixed inset-0 bg-black/50 z-50 flex items-end sm:items-center justify-center">
          <AddAgentExpModal agents={agents} projects={(projects as any[]).filter((p:any)=>p.status==="active")} currentUser={currentUser} isAgent={isAgent} onClose={()=>setShowAddExp(false)} onAdd={onAddExp}/>
        </div>
      )}
      {showAddAdv&&isAdmin&&(
        <div className="fixed inset-0 bg-black/50 z-50 flex items-end sm:items-center justify-center">
          <AddAgentAdvModal agents={agents} currentUser={currentUser} onClose={()=>setShowAddAdv(false)} onAdd={onAddAdv}/>
        </div>
      )}
      {showAddAgent&&isAdmin&&(
        <div className="fixed inset-0 bg-black/50 z-50 flex items-end sm:items-center justify-center">
          <AddAgentProfileModal onClose={()=>setShowAddAgent(false)} addEmployee={addEmployee}/>
        </div>
      )}
    </div>
  );
}

function AddAgentExpModal({agents,projects,currentUser,isAgent,onClose,onAdd}:any) {
  const defaultAgent = isAgent ? currentUser?.id??"" : "";
  const [form,setForm]=useState({agentId:defaultAgent,description:"",amount:"",projectId:"",date:today(),receiptNote:""});
  const [err,setErr]=useState("");
  const inp="w-full px-3 py-2.5 border border-gray-100 rounded-xl text-[13px]";
  const save=()=>{
    if(!form.agentId||!form.description||!form.amount){setErr("Ҳамаи майдонҳоро пур кунед");return;}
    onAdd({agentId:form.agentId,description:form.description,amount:+form.amount,projectId:form.projectId?+form.projectId:undefined,date:form.date,category:"materials",receiptNote:form.receiptNote,createdBy:currentUser?.name??""});
    onClose();
  };
  return (
    <div className="bg-white w-full sm:max-w-sm rounded-t-2xl sm:rounded-2xl shadow-xl overflow-y-auto" style={{maxHeight:"90vh"}}>
      <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100 sticky top-0 bg-white">
        <span className="text-[15px] font-semibold">+ Харҷи нав</span>
        <button onClick={onClose} className="text-gray-400 text-xl w-8 h-8 flex items-center justify-center">✕</button>
      </div>
      <div className="p-5 space-y-3">
        {err&&<div className="bg-red-50 border border-red-200 rounded-xl px-3 py-2 text-[12px] text-red-700">{err}</div>}
        {!isAgent&&<div><label className="text-[11px] text-gray-400 block mb-1">Таъминотчӣ*</label>
          <select className={inp} value={form.agentId} onChange={e=>setForm(f=>({...f,agentId:e.target.value}))}>
            <option value="">— интихоб кунед —</option>
            {agents.map((a:any)=><option key={a.id} value={a.id}>{a.name}</option>)}
          </select></div>}
        <div><label className="text-[11px] text-gray-400 block mb-1">Чӣ харидем*</label><input className={inp} value={form.description} onChange={e=>setForm(f=>({...f,description:e.target.value}))} placeholder="Арматура Ø16 — 2т"/></div>
        <div><label className="text-[11px] text-gray-400 block mb-1">Маблағ (TJS)*</label><input type="number" inputMode="numeric" className={inp} value={form.amount} onChange={e=>setForm(f=>({...f,amount:e.target.value}))} placeholder="0"/></div>
        <div><label className="text-[11px] text-gray-400 block mb-1">Объект</label>
          <select className={inp} value={form.projectId} onChange={e=>setForm(f=>({...f,projectId:e.target.value}))}>
            <option value="">— умумӣ —</option>
            {projects.map((p:any)=><option key={p.id} value={String(p.id)}>{p.icon} {p.name}</option>)}
          </select></div>
        <div><label className="text-[11px] text-gray-400 block mb-1">Сана</label><input type="date" className={inp} value={form.date} onChange={e=>setForm(f=>({...f,date:e.target.value}))}/></div>
        <div><label className="text-[11px] text-gray-400 block mb-1">Рақами чек (ихтиёрӣ)</label><input className={inp} value={form.receiptNote} onChange={e=>setForm(f=>({...f,receiptNote:e.target.value}))} placeholder="Чек №..."/></div>
      </div>
      <div className="px-5 pb-8 flex gap-2">
        <button onClick={onClose} className="flex-1 py-3 border border-gray-200 rounded-xl text-[13px]">Бекор</button>
        <button onClick={save} className="flex-1 py-3 bg-[#1a1a1a] text-white rounded-xl text-[13px] font-semibold">Сабт кардан</button>
      </div>
    </div>
  );
}

function AddAgentAdvModal({agents,currentUser,onClose,onAdd}:any) {
  const [form,setForm]=useState({agentId:"",amount:"",date:today(),note:""});
  const inp="w-full px-3 py-2.5 border border-gray-100 rounded-xl text-[13px]";
  return (
    <div className="bg-white w-full sm:max-w-sm rounded-t-2xl sm:rounded-2xl shadow-xl p-5">
      <div className="flex items-center justify-between mb-4"><span className="text-[15px] font-semibold">💵 Аванс додан</span><button onClick={onClose} className="text-gray-400 text-xl">✕</button></div>
      <div className="space-y-3">
        <div><label className="text-[11px] text-gray-400 block mb-1">Таъминотчӣ*</label>
          <select className={inp} value={form.agentId} onChange={e=>setForm(f=>({...f,agentId:e.target.value}))}>
            <option value="">— интихоб кунед —</option>
            {agents.map((a:any)=><option key={a.id} value={a.id}>{a.name}</option>)}
          </select></div>
        <div><label className="text-[11px] text-gray-400 block mb-1">Маблағ (TJS)*</label><input type="number" inputMode="numeric" className={inp} value={form.amount} onChange={e=>setForm(f=>({...f,amount:e.target.value}))} placeholder="10000"/></div>
        <div><label className="text-[11px] text-gray-400 block mb-1">Сана</label><input type="date" className={inp} value={form.date} onChange={e=>setForm(f=>({...f,date:e.target.value}))}/></div>
        <div><label className="text-[11px] text-gray-400 block mb-1">Эзоҳ</label><input className={inp} value={form.note} onChange={e=>setForm(f=>({...f,note:e.target.value}))}/></div>
      </div>
      <div className="flex gap-2 mt-4">
        <button onClick={onClose} className="flex-1 py-3 border border-gray-200 rounded-xl text-[13px]">Бекор</button>
        <button onClick={()=>{if(!form.agentId||!form.amount)return;onAdd({agentId:form.agentId,amount:+form.amount,date:form.date,note:form.note,givenBy:currentUser?.name??""});onClose();}} className="flex-1 py-3 bg-blue-600 text-white rounded-xl text-[13px] font-semibold">Додан</button>
      </div>
    </div>
  );
}

function AddAgentProfileModal({onClose,addEmployee}:any) {
  const [form,setForm]=useState({name:"",position:"Таъминотчӣ",department:"production",salaryType:"fixed",salaryAmount:0,phone:"",hireDate:today(),isActive:true});
  const inp="w-full px-3 py-2 border border-gray-100 rounded-xl text-[12px]";
  const save=()=>{if(!form.name)return;addEmployee(form);onClose();};
  return (
    <div className="bg-white w-full sm:max-w-sm rounded-t-2xl sm:rounded-2xl shadow-xl p-5">
      <div className="flex items-center justify-between mb-4"><span className="text-[15px] font-semibold">+ Таъминотчии нав</span><button onClick={onClose} className="text-gray-400 text-xl">✕</button></div>
      <div className="space-y-3">
        <div><label className="text-[11px] text-gray-400 block mb-1">Ном*</label><input className={inp} value={form.name} onChange={e=>setForm(f=>({...f,name:e.target.value}))} placeholder="Расулов Баходур"/></div>
        <div><label className="text-[11px] text-gray-400 block mb-1">Телефон</label><input className={inp} value={form.phone} onChange={e=>setForm(f=>({...f,phone:e.target.value}))} placeholder="+992 9XX XXX-XX-XX"/></div>
        <div className="bg-blue-50 rounded-xl px-3 py-2 text-[11px] text-blue-700">
          Баъди сохтан дар «Корбарон» ба ӯ account эҷод кунед (нақш: Завод ё Офис)
        </div>
      </div>
      <div className="flex gap-2 mt-4">
        <button onClick={onClose} className="flex-1 py-2.5 border border-gray-200 rounded-xl text-[12px]">Бекор</button>
        <button onClick={save} className="flex-1 py-2.5 bg-[#1a1a1a] text-white rounded-xl text-[12px] font-semibold">Сохтан</button>
      </div>
    </div>
  );
}

// ── AddInvoiceModal ──────────────────────────────────────────
function AddInvoiceModal({onClose,onAdd,suppliers,projects}:any) {
  const counter=Math.floor(Math.random()*900)+100;
  const [form,setForm]=useState<any>({number:`СФ-2026-${counter}`,type:"incoming",supplierName:"",supplierId:"",date:today(),dueDate:"",projectId:"",notes:"",items:[{id:"1",name:"",unit:"дона",qty:1,price:0,total:0}]});
  const inp="w-full px-3 py-2 border border-gray-100 rounded-xl text-[12px]";
  const ff=(k:string)=>(v:any)=>setForm((p:any)=>({...p,[k]:v}));
  const updateItem=(idx:number,k:string,v:any)=>{
    const items=[...form.items]; items[idx]={...items[idx],[k]:v};
    if(k==="qty"||k==="price")items[idx].total=items[idx].qty*items[idx].price;
    setForm((p:any)=>({...p,items}));
  };
  const total=form.items.reduce((a:number,i:any)=>a+i.total,0);
  return (
    <div className="fixed inset-0 bg-black/30 z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl w-full max-w-lg shadow-xl overflow-y-auto" style={{maxHeight:"90vh"}}>
        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100 sticky top-0 bg-white">
          <span className="text-[14px] font-semibold">Счёт-фактура</span><button onClick={onClose} className="text-gray-400 text-xl">✕</button>
        </div>
        <div className="p-5 space-y-3">
          <div className="flex gap-2">
            {(["incoming","outgoing"] as const).map(t=>(
              <button key={t} onClick={()=>ff("type")(t)} className={`flex-1 py-2 rounded-xl text-[12px] font-medium border ${form.type===t?"bg-[#1a1a1a] text-white border-transparent":"border-gray-200 text-gray-600"}`}>{t==="incoming"?"📥 Воридӣ":"📤 Хуруҷӣ"}</button>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div><label className="text-[11px] text-gray-400 block mb-1">Рақами счёт</label><input className={inp} value={form.number} onChange={e=>ff("number")(e.target.value)}/></div>
            <div><label className="text-[11px] text-gray-400 block mb-1">Сана</label><input type="date" className={inp} value={form.date} onChange={e=>ff("date")(e.target.value)}/></div>
          </div>
          <div><label className="text-[11px] text-gray-400 block mb-1">{form.type==="incoming"?"Таъминкор":"Харидор"}*</label>
            {form.type==="incoming"?(
              <select className={inp} value={form.supplierId} onChange={e=>{const s=(suppliers as any[]).find((x:any)=>x.id===e.target.value);ff("supplierId")(e.target.value);if(s)ff("supplierName")(s.name);}}>
                <option value="">— интихоб кунед —</option>
                {(suppliers as any[]).map((s:any)=><option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            ):(
              <input className={inp} value={form.supplierName} onChange={e=>ff("supplierName")(e.target.value)} placeholder="Номи харидор"/>
            )}</div>
          <div className="grid grid-cols-2 gap-2">
            <div><label className="text-[11px] text-gray-400 block mb-1">Мӯҳлати пардохт</label><input type="date" className={inp} value={form.dueDate} onChange={e=>ff("dueDate")(e.target.value)}/></div>
            <div><label className="text-[11px] text-gray-400 block mb-1">Лоиҳа</label>
              <select className={inp} value={form.projectId} onChange={e=>ff("projectId")(+e.target.value||undefined)}>
                <option value="">—</option>{(projects as any[]).filter((p:any)=>p.status==="active").map((p:any)=><option key={p.id} value={p.id}>{p.name}</option>)}
              </select></div>
          </div>
          <div>
            <label className="text-[11px] text-gray-400 block mb-1">Молҳо</label>
            <div className="space-y-1.5">
              {form.items.map((item:any,idx:number)=>(
                <div key={idx} className="grid grid-cols-12 gap-1 items-center">
                  <input className="col-span-4 px-2 py-1.5 border border-gray-100 rounded-lg text-[11px]" value={item.name} onChange={e=>updateItem(idx,"name",e.target.value)} placeholder="Ном..."/>
                  <input className="col-span-2 px-2 py-1.5 border border-gray-100 rounded-lg text-[11px]" value={item.unit} onChange={e=>updateItem(idx,"unit",e.target.value)}/>
                  <input type="number" className="col-span-2 px-2 py-1.5 border border-gray-100 rounded-lg text-[11px]" value={item.qty} onChange={e=>updateItem(idx,"qty",+e.target.value)}/>
                  <input type="number" className="col-span-2 px-2 py-1.5 border border-gray-100 rounded-lg text-[11px]" value={item.price} onChange={e=>updateItem(idx,"price",+e.target.value)}/>
                  <div className="col-span-1 text-[11px] text-center">{item.total>0?item.total.toLocaleString():""}</div>
                  <button onClick={()=>setForm((p:any)=>({...p,items:p.items.filter((_:any,i:number)=>i!==idx)}))} className="col-span-1 text-red-400 text-[11px]">✕</button>
                </div>
              ))}
              <button onClick={()=>setForm((p:any)=>({...p,items:[...p.items,{id:Date.now()+"",name:"",unit:"дона",qty:1,price:0,total:0}]}))} className="text-[11px] text-blue-600 hover:underline">+ Хат</button>
            </div>
          </div>
          <div className="bg-gray-50 rounded-xl px-4 py-2 flex justify-between text-[12px]">
            <span className="text-gray-500">Ҷамъ:</span><span className="font-bold text-[14px]">{total.toLocaleString()} TJS</span>
          </div>
        </div>
        <div className="px-5 pb-5 flex gap-2">
          <button onClick={onClose} className="flex-1 py-2 border border-gray-200 rounded-xl text-[12px]">Бекор</button>
          <button onClick={()=>{if((!form.supplierName&&!form.supplierId)||!form.dueDate)return;onAdd({...form,totalAmount:total,items:form.items.filter((i:any)=>i.name)});}} className="flex-1 py-2 bg-[#1a1a1a] text-white rounded-xl text-[12px] font-semibold">Сохтан</button>
        </div>
      </div>
    </div>
  );
}

// ── AddTxModal ───────────────────────────────────────────────
function AddTxModal({projects,onClose,onAdd,userName}:any) {
  const [form,setForm]=useState({type:"income" as "income"|"expense",category:"sales" as TxCategory,amount:"",description:"",date:today(),projectId:"",method:"Ғайринақдӣ"});
  const inp="w-full px-3 py-2 border border-gray-100 rounded-xl text-[12px]";
  const ff=(k:string)=>(v:any)=>setForm(p=>({...p,[k]:v}));
  return (
    <div className="fixed inset-0 bg-black/30 z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl w-full max-w-sm shadow-xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100"><span className="text-[14px] font-semibold">Амалиёти нав</span><button onClick={onClose} className="text-gray-400 text-xl">✕</button></div>
        <div className="p-5 space-y-3">
          <div className="flex gap-2">
            {(["income","expense"] as const).map(t=>(
              <button key={t} onClick={()=>ff("type")(t)} className={`flex-1 py-2 rounded-xl text-[12px] font-medium border ${form.type===t?t==="income"?"bg-green-50 text-green-700 border-green-200":"bg-red-50 text-red-700 border-red-200":"border-gray-100 text-gray-500"}`}>{t==="income"?"+ Даромад":"− Харҷ"}</button>
            ))}
          </div>
          <div><label className="text-[11px] text-gray-400 block mb-1">Категория</label>
            <select className={inp} value={form.category} onChange={e=>ff("category")(e.target.value as TxCategory)}>
              {Object.entries(CAT_LABELS).map(([k,l])=><option key={k} value={k}>{l}</option>)}
            </select></div>
          <div><label className="text-[11px] text-gray-400 block mb-1">Маблағ (TJS)</label><input type="number" inputMode="numeric" className={inp} value={form.amount} onChange={e=>ff("amount")(e.target.value)} placeholder="0"/></div>
          <div><label className="text-[11px] text-gray-400 block mb-1">Усул</label>
            <select className={inp} value={form.method} onChange={e=>ff("method")(e.target.value)}><option>Ғайринақдӣ</option><option>Нақдӣ</option></select></div>
          <div><label className="text-[11px] text-gray-400 block mb-1">Тавсиф</label><input className={inp} value={form.description} onChange={e=>ff("description")(e.target.value)}/></div>
          <div><label className="text-[11px] text-gray-400 block mb-1">Сана</label><input type="date" className={inp} value={form.date} onChange={e=>ff("date")(e.target.value)}/></div>
          <div><label className="text-[11px] text-gray-400 block mb-1">Лоиҳа</label>
            <select className={inp} value={form.projectId} onChange={e=>ff("projectId")(e.target.value)}>
              <option value="">—</option>
              {(projects as any[]).map((p:any)=><option key={p.id} value={p.id}>{p.name}</option>)}
            </select></div>
        </div>
        <div className="px-5 pb-5 flex gap-2">
          <button onClick={onClose} className="flex-1 py-2 border border-gray-200 rounded-xl text-[12px]">Бекор</button>
          <button onClick={()=>{if(!form.amount||!form.description)return;const amt=+form.amount;onAdd({...form,amount:amt,amountTJS:amt,currency:"TJS" as Currency,projectId:form.projectId?+form.projectId:undefined,createdBy:userName});}} className="flex-1 py-2 bg-[#1a1a1a] text-white rounded-xl text-[12px] font-medium">Сабт</button>
        </div>
      </div>
    </div>
  );
}

// ── BalanceModal ─────────────────────────────────────────────
function BalanceModal({current,onClose,onSave}:any) {
  const [cash,setCash]=useState(String(current.cash||0));
  const [card,setCard]=useState(String(current.card||0));
  const inp="w-full px-3 py-2.5 border border-gray-100 rounded-xl text-[13px] font-medium";
  return (
    <div className="fixed inset-0 bg-black/30 z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl w-full max-w-sm shadow-xl p-5">
        <div className="flex items-center justify-between mb-4"><span className="text-[14px] font-semibold">Балансаи ибтидоӣ</span><button onClick={onClose} className="text-gray-400 text-xl">✕</button></div>
        <div className="space-y-3 mb-4">
          <div><label className="text-[11px] text-gray-400 block mb-1">💵 Касса (нақд)</label><input type="number" className={inp} value={cash} onChange={e=>setCash(e.target.value)} placeholder="0"/></div>
          <div><label className="text-[11px] text-gray-400 block mb-1">🏦 Банк / карта</label><input type="number" className={inp} value={card} onChange={e=>setCard(e.target.value)} placeholder="0"/></div>
          <div className="bg-gray-50 rounded-xl px-4 py-3 flex justify-between">
            <span className="text-[12px] text-gray-500">Умумӣ:</span>
            <span className="text-[14px] font-bold text-green-600">{((+cash||0)+(+card||0)).toLocaleString()} TJS</span>
          </div>
        </div>
        <div className="flex gap-2">
          <button onClick={onClose} className="flex-1 py-2.5 border border-gray-200 rounded-xl text-[12px]">Бекор</button>
          <button onClick={()=>onSave(+cash||0,+card||0)} className="flex-1 py-2.5 bg-[#1a1a1a] text-white rounded-xl text-[12px] font-semibold">Сабт</button>
        </div>
      </div>
    </div>
  );
}

// ── CategoryPanel ─────────────────────────────────────────────
function CategoryPanel({financeTx,CAT_LABELS,CAT_COLORS,isAdmin}:any) {
  const CUSTOM_KEY = "burji-custom-categories-v1";
  const loadCustom = () => { try { return JSON.parse(localStorage.getItem(CUSTOM_KEY)||'{}'); } catch { return {}; }};
  const [custom, setCustom] = React.useState<Record<string,any>>({});
  const [newKey, setNewKey]   = React.useState("");
  const [newLabel, setNewLabel] = React.useState("");
  const [newType, setNewType]   = React.useState<"income"|"expense"|"both">("expense");
  const [newColor, setNewColor] = React.useState("#6366f1");
  const [err, setErr] = React.useState("");

  React.useEffect(()=>{ setCustom(loadCustom()); },[]);

  const save = () => {
    if (!newLabel.trim()) { setErr("Номи категорияро ворид кунед"); return; }
    const key = newKey.trim() || "cat_" + Date.now();
    if (CAT_LABELS[key]) { setErr("Ин ном аллакай мавҷуд аст"); return; }
    const updated = { ...custom, [key]: { label:newLabel.trim(), type:newType, color:newColor } };
    setCustom(updated);
    localStorage.setItem(CUSTOM_KEY, JSON.stringify(updated));
    setNewKey(""); setNewLabel(""); setErr("");
  };

  const remove = (key:string) => {
    const updated = { ...custom };
    delete updated[key];
    setCustom(updated);
    localStorage.setItem(CUSTOM_KEY, JSON.stringify(updated));
  };

  const inp = "w-full px-3 py-2 border border-gray-100 rounded-xl text-[12px]";

  return (
    <div className="flex flex-col gap-4">
      {/* Stats per category */}
      <div className="bg-white border border-gray-100 rounded-2xl overflow-hidden">
        <div className="px-5 py-3 border-b border-gray-100 text-[13px] font-semibold">📊 Омор аз рӯи категория</div>
        <table className="w-full text-[12px]">
          <thead><tr className="border-b border-gray-100">
            {["Категория","Даромад","Харҷ","Соф"].map(h=><th key={h} className="text-left py-2.5 px-4 text-gray-400 font-medium">{h}</th>)}
          </tr></thead>
          <tbody>
            {Object.entries(CAT_LABELS).map(([key,label]:any)=>{
              const inc = financeTx.filter((t:any)=>t.type==="income"&&t.category===key).reduce((s:number,t:any)=>s+t.amountTJS,0);
              const exp = financeTx.filter((t:any)=>t.type==="expense"&&t.category===key).reduce((s:number,t:any)=>s+t.amountTJS,0);
              if (inc===0&&exp===0) return null;
              return (
                <tr key={key} className="border-b border-gray-50 hover:bg-gray-50">
                  <td className="py-2.5 px-4">
                    <div className="flex items-center gap-2">
                      <div className="w-2.5 h-2.5 rounded-sm" style={{background:CAT_COLORS[key]??"#ccc"}}/>
                      <span className="font-medium">{label}</span>
                    </div>
                  </td>
                  <td className="py-2.5 px-4 text-green-600">{inc>0?inc.toLocaleString()+" TJS":"—"}</td>
                  <td className="py-2.5 px-4 text-red-600">{exp>0?exp.toLocaleString()+" TJS":"—"}</td>
                  <td className={`py-2.5 px-4 font-semibold ${(inc-exp)>=0?"text-blue-600":"text-red-600"}`}>{(inc-exp).toLocaleString()} TJS</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Add custom category */}
      {isAdmin&&(
        <div className="bg-white border border-gray-100 rounded-2xl p-5">
          <div className="text-[13px] font-semibold mb-4">➕ Категорияи нав</div>
          {err&&<div className="bg-red-50 border border-red-200 rounded-xl px-3 py-2 text-[11px] text-red-700 mb-3">{err}</div>}
          <div className="grid grid-cols-2 gap-3 mb-3">
            <div><label className="text-[11px] text-gray-400 block mb-1">Ном*</label>
              <input className={inp} value={newLabel} onChange={e=>setNewLabel(e.target.value)} placeholder="Масалан: Таъмири офис"/></div>
            <div><label className="text-[11px] text-gray-400 block mb-1">Намуд</label>
              <select className={inp} value={newType} onChange={e=>setNewType(e.target.value as any)}>
                <option value="expense">Харҷ</option>
                <option value="income">Даромад</option>
                <option value="both">Ҳар ду</option>
              </select></div>
            <div><label className="text-[11px] text-gray-400 block mb-1">Рамзи калид (ихтиёрӣ)</label>
              <input className={inp} value={newKey} onChange={e=>setNewKey(e.target.value.toLowerCase().replace(/\s/g,"_"))} placeholder="office_repair"/></div>
            <div><label className="text-[11px] text-gray-400 block mb-1">Ранг</label>
              <input type="color" className="w-full h-10 border border-gray-100 rounded-xl cursor-pointer" value={newColor} onChange={e=>setNewColor(e.target.value)}/></div>
          </div>
          <button onClick={save} className="px-5 py-2 bg-[#1a1a1a] text-white rounded-xl text-[12px] font-medium">Илова кардан</button>
        </div>
      )}

      {/* Custom categories list */}
      {Object.keys(custom).length>0&&(
        <div className="bg-white border border-gray-100 rounded-2xl p-5">
          <div className="text-[13px] font-semibold mb-3">✏️ Категорияҳои шахсӣ</div>
          <div className="flex flex-col gap-2">
            {Object.entries(custom).map(([key,cat]:any)=>(
              <div key={key} className="flex items-center justify-between px-3 py-2.5 rounded-xl" style={{background:cat.color+"18"}}>
                <div className="flex items-center gap-3">
                  <div className="w-3 h-3 rounded-sm" style={{background:cat.color}}/>
                  <span className="text-[12px] font-medium">{cat.label}</span>
                  <span className="text-[10px] text-gray-400">{key}</span>
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-white text-gray-500">{cat.type==="income"?"Даромад":cat.type==="expense"?"Харҷ":"Ҳар ду"}</span>
                </div>
                {isAdmin&&<button onClick={()=>remove(key)} className="text-gray-300 hover:text-red-400 text-[11px]">🗑</button>}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Base categories */}
      <div className="bg-white border border-gray-100 rounded-2xl p-5">
        <div className="text-[13px] font-semibold mb-3">📋 Категорияҳои асосӣ</div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {Object.entries(CAT_LABELS).map(([key,label]:any)=>(
            <div key={key} className="flex items-center gap-2 px-3 py-2 rounded-xl bg-gray-50">
              <div className="w-2.5 h-2.5 rounded-sm flex-shrink-0" style={{background:CAT_COLORS[key]??"#ccc"}}/>
              <span className="text-[12px]">{label}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
