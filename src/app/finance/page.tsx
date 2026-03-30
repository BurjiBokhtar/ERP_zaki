"use client";
import { useState, useEffect, useRef, useCallback } from "react";
import Navbar from "@/components/layout/Navbar";
import { useStore } from "@/lib/store";
import { useAuthStore } from "@/lib/authStore";
import { exportToExcel } from "@/lib/exportExcel";
import { today } from "@/lib/utils";
import type { TxCategory, Currency } from "@/types";
import { Chart, registerables } from "chart.js";
if (typeof window !== "undefined") Chart.register(...registerables);

const fmtM = (n:number) => { if(n>=1e6)return(n/1e6).toFixed(2)+" М TJS";if(n>=1000)return(n/1000).toFixed(1)+" К TJS";return n.toLocaleString("ru")+" TJS"; };
const fmt  = (n:number) => n.toLocaleString("ru")+" TJS";
const BASE_CAT_LABELS:Record<string,string> = {sales:"Фурӯш",production:"Истеҳсолот",materials:"Ашёи хом",salaries:"Маош",transport:"Нақлиёт",utilities:"Коммуналӣ",admin:"Идора",other:"Дигар"};

// Load custom categories from localStorage
function loadCustomCats(): Record<string,string> {
  if (typeof window === "undefined") return {};
  try { return JSON.parse(localStorage.getItem("burji-custom-cats") || "{}"); } catch { return {}; }
}
function saveCustomCats(cats: Record<string,string>) {
  if (typeof window === "undefined") return;
  localStorage.setItem("burji-custom-cats", JSON.stringify(cats));
}

const CAT_COLORS:Record<string,string> = {sales:"#22c55e",production:"#f59e0b",materials:"#3b82f6",salaries:"#8b5cf6",transport:"#f97316",utilities:"#06b6d4",admin:"#94a3b8",other:"#e2e8f0"};
const DEPT_LABELS:Record<string,string> = {office:"Офис",production:"Завод",construction:"Сохтмон",management:"Роҳбарият",security:"Муҳофизат"};
const TAX_LABELS:Record<string,string> = {income_tax:"Андози даромад",vat:"ААИ (НДС)",salary_tax:"Андози маош",property_tax:"Андози амвол",other:"Дигар"};
const TABS = [
  ["overview","📊 Умумӣ"],["pl","📈 P&L"],["cashflow","💸 Cash Flow"],
  ["salary","👥 Маош"],["invoices","🧾 Счётҳо"],["budget","🎯 Буҷет"],
  ["taxes","🏛 Андозҳо"],["txlist","📋 Амалиётҳо"],["other","🏗 Дигар харҷ"],
  ["categories","🏷 Категорияҳо"],
];

export default function FinancePage() {
  // ── ALL HOOKS FIRST — before any conditional returns ──
  const [tab,setTab]           = useState("overview");
  const [mounted,setMounted]   = useState(false);
  const [showAdd,setShowAdd]   = useState(false);
  const [showBal,setShowBal]   = useState(false);
  const [dateFrom,setDateFrom] = useState("");
  const [dateTo,setDateTo]     = useState("");
  const [filterCat,setFCat]    = useState("all");
  const [filterType,setFType]  = useState("all");

  // refs — must be before any return
  const plChartRef   = useRef<HTMLCanvasElement>(null);
  const catChartRef  = useRef<HTMLCanvasElement>(null);
  const plChartInst  = useRef<Chart|null>(null);
  const catChartInst = useRef<Chart|null>(null);

  // store — must be before any return
  const {
    financeTx,addTx,deleteTx,
    employees,salaryPayments,addEmployee,updateEmployee,deleteEmployee,
    generateMonthlySalaries,paySalary,updateSalaryPayment,
    invoices,addInvoice,updateInvoice,payInvoice,deleteInvoice,
    budgetItems,setBudgetItem,
    taxRecords,addTaxRecord,payTax,
    initialBalance,setInitialBalance,
    projects,suppliers,
  } = useStore();
  const { currentUser, hasAccess } = useAuthStore();

  useEffect(()=>{ setMounted(true); useAuthStore.persist.rehydrate(); setCustomCats(loadCustomCats()); },[]);

  // ── Calculations (safe even before mount) ──
  const allIncome  = financeTx.filter(t=>t.type==="income").reduce((a,t)=>a+t.amountTJS,0);
  const allExpense = financeTx.filter(t=>t.type==="expense").reduce((a,t)=>a+t.amountTJS,0);
  const totalBalance = (initialBalance?.cash??0)+(initialBalance?.card??0)+allIncome-allExpense;
  const cashBalance  = (initialBalance?.cash??0) + allIncome*0.3 - allExpense*0.3;
  const cardBalance  = (initialBalance?.card??0) + allIncome*0.7 - allExpense*0.7;
  const thisMonth    = new Date().toISOString().slice(0,7);

  const getPLData = useCallback(()=>{
    const months=[];
    for(let i=5;i>=0;i--){
      const d=new Date(); d.setMonth(d.getMonth()-i);
      const key=d.toISOString().slice(0,7);
      const label=d.toLocaleDateString("ru",{month:"short",year:"2-digit"});
      const inc=financeTx.filter(t=>t.type==="income"&&t.date?.startsWith(key)).reduce((a,t)=>a+t.amountTJS,0);
      const exp=financeTx.filter(t=>t.type==="expense"&&t.date?.startsWith(key)).reduce((a,t)=>a+t.amountTJS,0);
      months.push({key,label,income:inc,expense:exp,profit:inc-exp});
    }
    return months;
  },[financeTx]);

  const byCat = Object.entries(
    financeTx.filter(t=>t.type==="expense")
      .reduce((acc,t)=>{ acc[t.category]=(acc[t.category]||0)+t.amountTJS; return acc;},{} as Record<string,number>)
  ).sort((a:any,b:any)=>b[1]-a[1]);

  const filtered = financeTx.filter(t=>{
    if(filterType!=="all"&&t.type!==filterType)return false;
    if(filterCat!=="all"&&t.category!==filterCat)return false;
    if(dateFrom&&t.date<dateFrom)return false;
    if(dateTo&&t.date>dateTo)return false;
    return true;
  });
  const income  = filtered.filter(t=>t.type==="income").reduce((a,t)=>a+t.amountTJS,0);
  const expense = filtered.filter(t=>t.type==="expense").reduce((a,t)=>a+t.amountTJS,0);

  const pendingTotal    = salaryPayments.filter(p=>!p.isPaid).reduce((a,p)=>a+p.netAmount,0);
  const overdueInvoices = invoices.filter(i=>new Date(i.dueDate)<new Date()&&i.status!=="paid");
  const invoiceDebt     = invoices.filter(i=>i.type==="incoming"&&i.status!=="paid").reduce((a,i)=>a+(i.totalAmount-i.paidAmount),0);
  const dueTaxes        = taxRecords.filter(t=>!t.isPaid&&new Date(t.dueDate)<=new Date(Date.now()+7*86400000));
  const taxDebt         = taxRecords.filter(t=>!t.isPaid).reduce((a,t)=>a+t.amount,0);

  const currentYear     = new Date().getFullYear();
  const currentMonthNum = new Date().getMonth()+1;

  // ── Chart effect — after all hooks ──
  useEffect(()=>{
    if(!mounted||tab!=="pl") return;
    const plData = getPLData();

    let plChart: Chart|null=null, catChart: Chart|null=null;

    if(plChartRef.current){
      plChartInst.current?.destroy();
      plChart = new Chart(plChartRef.current,{
        type:"bar",
        data:{
          labels:plData.map(d=>d.label),
          datasets:[
            {label:"Даромад",data:plData.map(d=>d.income),backgroundColor:"#22c55e",borderRadius:4,borderSkipped:false as const},
            {label:"Харҷ",   data:plData.map(d=>d.expense),backgroundColor:"#ef4444",borderRadius:4,borderSkipped:false as const},
            {label:"Фоида",  data:plData.map(d=>d.profit),type:"line" as const,borderColor:"#3b82f6",backgroundColor:"#3b82f620",fill:true,tension:0.4,pointRadius:5,pointBorderColor:"#fff",pointBorderWidth:2,yAxisID:"y1"},
          ]
        },
        options:{
          responsive:true,maintainAspectRatio:false,
          plugins:{legend:{position:"top"},tooltip:{callbacks:{label:ctx=>" "+fmtM(ctx.raw as number)}}},
          scales:{
            y:{ticks:{callback:(v)=>fmtM(+v),font:{size:10}},grid:{color:"#f0f0ee"}},
            y1:{position:"right",ticks:{callback:(v)=>fmtM(+v),font:{size:10}},grid:{display:false}},
            x:{grid:{display:false}},
          }
        }
      });
      plChartInst.current=plChart;
    }

    if(catChartRef.current&&byCat.length){
      catChartInst.current?.destroy();
      catChart = new Chart(catChartRef.current,{
        type:"doughnut",
        data:{
          labels:byCat.map(([k])=>CAT_LABELS[k]??k),
          datasets:[{data:byCat.map(([,v])=>v as number),backgroundColor:byCat.map(([k])=>CAT_COLORS[k]??"#ccc"),borderWidth:3,borderColor:"#fff",hoverOffset:8}]
        },
        options:{
          responsive:true,maintainAspectRatio:false,cutout:"60%",
          plugins:{
            legend:{position:"right",labels:{font:{size:10},padding:8,usePointStyle:true}},
            tooltip:{callbacks:{label:ctx=>` ${ctx.label}: ${fmtM(ctx.raw as number)}`}}
          }
        }
      });
      catChartInst.current=catChart;
    }
    return()=>{
      plChart?.destroy();
      catChart?.destroy();
      plChartInst.current=null;
      catChartInst.current=null;
    };
  },[mounted,tab,getPLData,byCat.length]);

  // ── NOW safe to return early ──
  if(!mounted) return null;

  const canEdit = hasAccess("finance","edit");
  const isAdmin = hasAccess("finance","admin");

  return (
    <div className="min-h-screen bg-[#f7f7f5]">
      <Navbar/>
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-5">

        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
          <div>
            <h1 className="text-[18px] font-semibold">Молия — Управленческий учёт</h1>
            <p className="text-[12px] text-gray-400 mt-0.5">{financeTx.length} амалиёт · {employees.length} корманд · {invoices.length} счёт</p>
          </div>
          <div className="flex gap-2 flex-wrap">
            {canEdit&&<button onClick={()=>setShowBal(true)} className="px-4 py-2 border border-gray-200 rounded-xl text-[12px] hover:bg-gray-50 bg-white">💼 Баланс</button>}
            <button onClick={()=>exportToExcel({sheetName:"Молия",headers:["Сана","Намуд","Категория","Маблағ (TJS)","Тавсиф","Кӣ"],rows:financeTx.map(t=>[t.date,t.type==="income"?"Даромад":"Харҷ",CAT_LABELS[t.category]??t.category,t.amountTJS,t.description,t.createdBy])},"moliya.xlsx")}
              className="px-4 py-2 border border-gray-200 rounded-xl text-[12px] hover:bg-gray-50 bg-white">📊 Excel</button>
            {canEdit&&<button onClick={()=>setShowAdd(true)} className="px-4 py-2 bg-[#1a1a1a] text-white rounded-xl text-[12px] font-medium hover:bg-gray-800">+ Амалиёт</button>}
          </div>
        </div>

        {/* Balance cards */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-5">
          {[
            {lbl:"Умумии баланс",val:fmt(Math.round(totalBalance)),c:totalBalance>=0?"text-green-600":"text-red-600",icon:"💰"},
            {lbl:"Касса (нақд)", val:fmt(Math.round(cashBalance)), c:"text-green-600",icon:"💵"},
            {lbl:"Банк / Карта", val:fmt(Math.round(cardBalance)), c:"text-blue-600", icon:"🏦"},
            {lbl:"Дебиторка",    val:fmt(invoiceDebt),             c:invoiceDebt>0?"text-amber-600":"text-green-600",icon:"📋"},
          ].map(k=>(
            <div key={k.lbl} className="bg-white border border-gray-100 rounded-2xl p-4 flex items-center gap-3">
              <span className="text-xl">{k.icon}</span>
              <div>
                <div className="text-[11px] text-gray-400">{k.lbl}</div>
                <div className={`text-[15px] font-semibold ${k.c}`}>{k.val}</div>
              </div>
            </div>
          ))}
        </div>

        {/* Alerts */}
        {(overdueInvoices.length>0||dueTaxes.length>0||pendingTotal>0)&&(
          <div className="flex flex-wrap gap-2 mb-4">
            {overdueInvoices.length>0&&<div className="bg-red-50 border border-red-200 rounded-xl px-3 py-2 text-[11px] text-red-700">🔴 {overdueInvoices.length} счёт мӯҳлат гузашт · {fmt(overdueInvoices.reduce((a,i)=>a+(i.totalAmount-i.paidAmount),0))}</div>}
            {dueTaxes.length>0&&<div className="bg-amber-50 border border-amber-200 rounded-xl px-3 py-2 text-[11px] text-amber-700">⚠️ {dueTaxes.length} андоз дар 7 рӯз</div>}
            {pendingTotal>0&&<div className="bg-purple-50 border border-purple-200 rounded-xl px-3 py-2 text-[11px] text-purple-700">👥 Маоши нопардохт: {fmt(pendingTotal)}</div>}
          </div>
        )}

        {/* Tabs */}
        <div className="flex gap-1 mb-5 overflow-x-auto pb-1">
          {TABS.map(([k,l])=>(
            <button key={k} onClick={()=>setTab(k)}
              className={`px-3 py-2 rounded-lg text-[12px] whitespace-nowrap flex-shrink-0 transition-all ${tab===k?"bg-[#1a1a1a] text-white font-medium":"bg-white border border-gray-200 text-gray-600 hover:border-gray-300"}`}>{l}</button>
          ))}
        </div>

        {/* ── OVERVIEW ── */}
        {tab==="overview"&&(
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="bg-white border border-gray-100 rounded-2xl p-5">
              <div className="text-[13px] font-semibold mb-3">Статистика</div>
              <div className="space-y-2">
                {[
                  {l:"Умумии даромад",   v:fmt(allIncome),             c:"text-green-600"},
                  {l:"Умумии харҷ",      v:fmt(allExpense),            c:"text-red-600"},
                  {l:"Фоида (нетто)",    v:fmt(allIncome-allExpense),  c:(allIncome-allExpense)>=0?"text-blue-600":"text-red-600"},
                  {l:"Кормандон",        v:employees.length+" нафар",  c:""},
                  {l:"Маоши нопардохт",  v:fmt(pendingTotal),          c:pendingTotal>0?"text-amber-600":"text-green-600"},
                  {l:"Қарзи счётҳо",     v:fmt(invoiceDebt),           c:invoiceDebt>0?"text-red-600":"text-green-600"},
                  {l:"Андозҳои боқӣ",    v:fmt(taxDebt),               c:taxDebt>0?"text-red-600":"text-green-600"},
                ].map(r=>(
                  <div key={r.l} className="flex justify-between py-1.5 border-b border-gray-50 last:border-0 text-[12px]">
                    <span className="text-gray-500">{r.l}</span>
                    <span className={`font-semibold ${r.c}`}>{r.v}</span>
                  </div>
                ))}
              </div>
            </div>
            <div className="bg-white border border-gray-100 rounded-2xl p-5">
              <div className="text-[13px] font-semibold mb-3">Харҷ аз рӯи категория</div>
              <div className="space-y-2">
                {byCat.map(([cat,val])=>{
                  const pct=allExpense>0?Math.round((val as number)/allExpense*100):0;
                  return (
                    <div key={cat} className="flex items-center gap-3">
                      <div className="w-2.5 h-2.5 rounded-sm flex-shrink-0" style={{background:CAT_COLORS[cat]??"#ccc"}}/>
                      <span className="text-[12px] w-28 flex-shrink-0">{CAT_LABELS[cat]??cat}</span>
                      <div className="flex-1 h-1.5 bg-gray-100 rounded-full overflow-hidden">
                        <div className="h-full rounded-full" style={{width:`${pct}%`,background:CAT_COLORS[cat]??"#ccc"}}/>
                      </div>
                      <span className="text-[11px] text-gray-400 w-8">{pct}%</span>
                      <span className="text-[11px] font-medium w-24 text-right">{fmtM(val as number)}</span>
                    </div>
                  );
                })}
                {byCat.length===0&&<div className="text-[12px] text-gray-400 text-center py-4">Харҷҳо нест</div>}
              </div>
            </div>
          </div>
        )}

        {/* ── P&L ── */}
        {tab==="pl"&&(
          <div className="flex flex-col gap-4">
            <div className="grid grid-cols-3 gap-3">
              {(()=>{const m=getPLData().at(-1)!;return[
                {l:"Даромади моҳ",v:fmt(m.income), c:"text-green-600"},
                {l:"Харҷи моҳ",  v:fmt(m.expense),c:"text-red-600"},
                {l:"Фоидаи моҳ", v:fmt(m.profit), c:m.profit>=0?"text-blue-600":"text-red-600"},
              ]})().map(k=>(
                <div key={k.l} className="bg-white border border-gray-100 rounded-2xl p-4">
                  <div className="text-[11px] text-gray-400 mb-1">{k.l}</div>
                  <div className={`text-[18px] font-semibold ${k.c}`}>{k.v}</div>
                </div>
              ))}
            </div>
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              <div className="lg:col-span-2 bg-white border border-gray-100 rounded-2xl p-5">
                <div className="text-[13px] font-semibold mb-3">P&L — 6 моҳи охир</div>
                <div style={{height:260}}><canvas ref={plChartRef}/></div>
              </div>
              <div className="bg-white border border-gray-100 rounded-2xl p-5">
                <div className="text-[13px] font-semibold mb-3">Харҷ аз рӯи навъ</div>
                <div style={{height:260}}><canvas ref={catChartRef}/></div>
              </div>
            </div>
            <div className="bg-white border border-gray-100 rounded-2xl overflow-hidden">
              <div className="px-5 py-3 border-b border-gray-100 text-[13px] font-semibold">P&L аз рӯи лоиҳа</div>
              <table className="w-full text-[12px]">
                <thead><tr className="border-b border-gray-100">{["Лоиҳа","Даромад","Харҷ","Фоида","Маржа %"].map(h=><th key={h} className="text-left py-2.5 px-4 text-gray-400 font-medium">{h}</th>)}</tr></thead>
                <tbody>
                  {projects.filter((p:any)=>p.status==="active").map((p:any)=>{
                    const pIn=financeTx.filter(t=>t.type==="income"&&t.projectId===p.id).reduce((a,t)=>a+t.amountTJS,0);
                    const pEx=financeTx.filter(t=>t.type==="expense"&&t.projectId===p.id).reduce((a,t)=>a+t.amountTJS,0);
                    const pr=pIn-pEx; const mg=pIn>0?Math.round(pr/pIn*100):0;
                    return (<tr key={p.id} className="border-b border-gray-50 hover:bg-gray-50">
                      <td className="py-2.5 px-4 font-medium">{p.icon} {p.name}</td>
                      <td className="py-2.5 px-4 text-green-600 font-semibold">{fmtM(pIn)}</td>
                      <td className="py-2.5 px-4 text-red-500">{fmtM(pEx)}</td>
                      <td className={`py-2.5 px-4 font-semibold ${pr>=0?"text-blue-600":"text-red-600"}`}>{fmtM(pr)}</td>
                      <td className="py-2.5 px-4"><span className={`text-[10px] px-2 py-0.5 rounded-full font-medium ${mg>=20?"bg-green-50 text-green-700":mg>=0?"bg-amber-50 text-amber-700":"bg-red-50 text-red-600"}`}>{mg}%</span></td>
                    </tr>);
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* ── CASH FLOW ── */}
        {tab==="cashflow"&&<CashFlowPanel financeTx={financeTx} initialBalance={initialBalance}/>}

        {/* ── SALARY ── */}
        {tab==="salary"&&(
          <SalaryPanel employees={employees} salaryPayments={salaryPayments} canEdit={canEdit} isAdmin={isAdmin}
            addEmployee={addEmployee} updateEmployee={updateEmployee} deleteEmployee={deleteEmployee}
            generateMonthlySalaries={generateMonthlySalaries} paySalary={paySalary}
            updateSalaryPayment={updateSalaryPayment} currentUser={currentUser}/>
        )}

        {/* ── INVOICES ── */}
        {tab==="invoices"&&(
          <InvoicesPanel invoices={invoices} suppliers={suppliers} projects={projects} canEdit={canEdit}
            addInvoice={addInvoice} updateInvoice={updateInvoice} payInvoice={payInvoice}
            deleteInvoice={deleteInvoice} currentUser={currentUser}/>
        )}

        {/* ── BUDGET ── */}
        {tab==="budget"&&(
          <BudgetPanel budgetItems={budgetItems} financeTx={financeTx}
            setBudgetItem={setBudgetItem} canEdit={canEdit}/>
        )}

        {/* ── TAXES ── */}
        {tab==="taxes"&&(
          <TaxesPanel taxRecords={taxRecords} canEdit={canEdit}
            addTaxRecord={addTaxRecord} payTax={payTax}/>
        )}

        {/* ── TX LIST ── */}
        {tab==="txlist"&&(
          <div className="bg-white border border-gray-100 rounded-2xl overflow-hidden">
            <div className="px-5 py-3 border-b border-gray-100 flex flex-wrap gap-2 items-center">
              <div className="text-[13px] font-semibold">Ҳамаи амалиётҳо</div>
              <div className="flex flex-wrap gap-2 ml-auto">
                <input type="date" className="px-3 py-1.5 border border-gray-200 rounded-lg text-[11px]" value={dateFrom} onChange={e=>setDateFrom(e.target.value)}/>
                <input type="date" className="px-3 py-1.5 border border-gray-200 rounded-lg text-[11px]" value={dateTo} onChange={e=>setDateTo(e.target.value)}/>
                <select className="px-3 py-1.5 border border-gray-200 rounded-lg text-[11px]" value={filterType} onChange={e=>setFType(e.target.value)}>
                  <option value="all">Ҳама</option><option value="income">Даромад</option><option value="expense">Харҷ</option>
                </select>
                <select className="px-3 py-1.5 border border-gray-200 rounded-lg text-[11px]" value={filterCat} onChange={e=>setFCat(e.target.value)}>
                  <option value="all">Ҳама</option>
                  {Object.entries(CAT_LABELS).map(([k,l])=><option key={k} value={k}>{l}</option>)}
                </select>
                {(dateFrom||dateTo||filterType!=="all"||filterCat!=="all")&&
                  <button onClick={()=>{setDateFrom("");setDateTo("");setFCat("all");setFType("all");}} className="px-3 py-1.5 border border-red-200 text-red-600 rounded-lg text-[11px]">Тоза ✕</button>}
              </div>
            </div>
            <table className="w-full text-[12px]">
              <thead><tr className="border-b border-gray-100">
                {["Сана","Намуд","Категория","Маблағ","Тавсиф","Усул","Кӣ",""].map(h=>(
                  <th key={h} className="text-left py-2.5 px-3 text-gray-400 font-medium">{h}</th>
                ))}
              </tr></thead>
              <tbody>
                {filtered.slice(0,100).map(t=>(
                  <tr key={t.id} className="border-b border-gray-50 hover:bg-gray-50">
                    <td className="py-2 px-3 text-gray-500 whitespace-nowrap">{t.date}</td>
                    <td className="py-2 px-3"><span className={`text-[10px] px-2 py-0.5 rounded-full font-medium ${t.type==="income"?"bg-green-50 text-green-700":"bg-red-50 text-red-600"}`}>{t.type==="income"?"Даромад":"Харҷ"}</span></td>
                    <td className="py-2 px-3"><span className="text-[10px] px-2 py-0.5 rounded-full" style={{background:(CAT_COLORS[t.category]??"#ccc")+"22",color:CAT_COLORS[t.category]??"#555"}}>{CAT_LABELS[t.category]??t.category}</span></td>
                    <td className={`py-2 px-3 font-semibold whitespace-nowrap ${t.type==="income"?"text-green-600":"text-red-600"}`}>{t.type==="income"?"+":"-"}{t.amountTJS.toLocaleString()}</td>
                    <td className="py-2 px-3 max-w-[200px] truncate">{t.description}</td>
                    <td className="py-2 px-3 text-gray-400">{t.method??"-"}</td>
                    <td className="py-2 px-3 text-gray-400">{t.createdBy}</td>
                    <td className="py-2 px-3">{isAdmin&&<button onClick={()=>deleteTx(t.id)} className="text-[10px] text-red-400 hover:text-red-600">🗑</button>}</td>
                  </tr>
                ))}
                {filtered.length===0&&<tr><td colSpan={8} className="text-center py-8 text-gray-400">Амалиётҳо нест</td></tr>}
              </tbody>
            </table>
          </div>
        )}

        {/* ── OTHER ── */}
        {tab==="other"&&<OtherExpensesPanel financeTx={financeTx} addTx={addTx} canEdit={canEdit} currentUser={currentUser}/>}

      </div>

      {showAdd&&<AddTxModal projects={projects} onClose={()=>setShowAdd(false)} onAdd={(tx:any)=>{addTx(tx);setShowAdd(false);}} userName={currentUser?.name??""}/>}
      {showBal&&<InitialBalanceModal current={initialBalance??{cash:0,card:0}} onClose={()=>setShowBal(false)} onSave={(c:number,k:number)=>{setInitialBalance(c,k);setShowBal(false);}}/>}
    </div>
  );
}

/* ─────────────────────────────────────────────────────────── */

// ── P&L PANEL ────────────────────────────────────────────────
function PLPanel({ financeTx, projects }: any) {
  const plRef   = useRef<HTMLCanvasElement>(null);
  const catRef  = useRef<HTMLCanvasElement>(null);
  const plInst  = useRef<any>(null);
  const catInst = useRef<any>(null);

  const CAT_L: Record<string,string> = { sales:"Фурӯш",production:"Истеҳсолот",materials:"Ашёи хом",salaries:"Маош",transport:"Нақлиёт",utilities:"Коммуналӣ",admin:"Идора",other:"Дигар" };
  const CAT_C: Record<string,string> = { sales:"#22c55e",production:"#f59e0b",materials:"#3b82f6",salaries:"#8b5cf6",transport:"#f97316",utilities:"#06b6d4",admin:"#94a3b8",other:"#e2e8f0" };

  const months = Array.from({length:6},(_,i)=>{
    const d=new Date(); d.setMonth(d.getMonth()-(5-i));
    const key=d.toISOString().slice(0,7);
    const label=d.toLocaleDateString("ru",{month:"short",year:"2-digit"});
    const income=financeTx.filter((t:any)=>t.type==="income"&&t.date?.startsWith(key)).reduce((a:number,t:any)=>a+t.amountTJS,0);
    const expense=financeTx.filter((t:any)=>t.type==="expense"&&t.date?.startsWith(key)).reduce((a:number,t:any)=>a+t.amountTJS,0);
    return {label,income,expense,profit:income-expense};
  });

  const byCat = Object.entries(
    financeTx.filter((t:any)=>t.type==="expense")
      .reduce((a:any,t:any)=>({...a,[t.category]:(a[t.category]||0)+t.amountTJS}),{})
  ).sort((a:any,b:any)=>b[1]-a[1]).slice(0,6) as [string,number][];

  const last = months[months.length-1];
  const fmt2 = (n:number) => n.toLocaleString("ru")+" TJS";

  useEffect(()=>{
    plInst.current?.destroy();
    catInst.current?.destroy();
    if (plRef.current) {
      plInst.current = new Chart(plRef.current,{
        type:"bar",
        data:{
          labels:months.map(m=>m.label),
          datasets:[
            {label:"Даромад",data:months.map(m=>m.income),backgroundColor:"#22c55e",borderRadius:4,order:2},
            {label:"Харҷ",data:months.map(m=>m.expense),backgroundColor:"#ef4444",borderRadius:4,order:2},
            {label:"Фоида",data:months.map(m=>m.profit),type:"line" as any,borderColor:"#3b82f6",backgroundColor:"#3b82f615",fill:true,tension:0.4,pointRadius:4,order:1,yAxisID:"y1"},
          ]
        },
        options:{
          responsive:true,maintainAspectRatio:false,
          plugins:{legend:{position:"top"},tooltip:{callbacks:{label:(ctx:any)=>" "+fmt2(ctx.raw as number)}}},
          scales:{
            y:{ticks:{callback:(v:any)=>v>=1e6?(v/1e6).toFixed(1)+"М":v>=1000?(v/1000).toFixed(0)+"К":v,font:{size:10}},grid:{color:"#f0f0ee"}},
            y1:{position:"right",ticks:{callback:(v:any)=>v>=1e6?(v/1e6).toFixed(1)+"М":v,font:{size:10}},grid:{display:false}},
            x:{grid:{display:false}},
          }
        }
      });
    }
    if (catRef.current && byCat.length) {
      catInst.current = new Chart(catRef.current,{
        type:"doughnut",
        data:{
          labels:byCat.map(([k])=>CAT_L[k]??k),
          datasets:[{data:byCat.map(([,v])=>v),backgroundColor:byCat.map(([k])=>CAT_C[k]??"#ccc"),borderWidth:3,borderColor:"#fff",hoverOffset:8}]
        },
        options:{responsive:true,maintainAspectRatio:false,cutout:"60%",plugins:{legend:{position:"right",labels:{font:{size:10},padding:8,usePointStyle:true}}}}
      });
    }
    return ()=>{ plInst.current?.destroy(); catInst.current?.destroy(); };
  },[]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-3 gap-3">
        {[{l:"Даромади моҳ",v:fmt2(last.income),c:"text-green-600"},{l:"Харҷи моҳ",v:fmt2(last.expense),c:"text-red-600"},{l:"Фоидаи моҳ",v:fmt2(last.profit),c:last.profit>=0?"text-blue-600":"text-red-600"}].map(k=>(
          <div key={k.l} className="bg-white border border-gray-100 rounded-2xl p-4">
            <div className="text-[11px] text-gray-400 mb-1">{k.l}</div>
            <div className={`text-[17px] font-semibold ${k.c}`}>{k.v}</div>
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
            {projects.filter((p:any)=>p.status==="active").map((p:any)=>{
              const inc=financeTx.filter((t:any)=>t.type==="income"&&t.projectId===p.id).reduce((a:number,t:any)=>a+t.amountTJS,0);
              const exp=financeTx.filter((t:any)=>t.type==="expense"&&t.projectId===p.id).reduce((a:number,t:any)=>a+t.amountTJS,0);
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

function CashFlowPanel({financeTx,initialBalance}:any) {
  const months=[];
  for(let i=5;i>=0;i--){
    const d=new Date(); d.setMonth(d.getMonth()-i);
    const key=d.toISOString().slice(0,7);
    const label=d.toLocaleDateString("ru",{month:"long",year:"numeric"});
    const inc=financeTx.filter((t:any)=>t.type==="income"&&t.date?.startsWith(key)).reduce((a:number,t:any)=>a+t.amountTJS,0);
    const exp=financeTx.filter((t:any)=>t.type==="expense"&&t.date?.startsWith(key)).reduce((a:number,t:any)=>a+t.amountTJS,0);
    months.push({key,label,inc,exp,net:inc-exp});
  }
  let running=(initialBalance?.cash??0)+(initialBalance?.card??0);
  return (
    <div className="bg-white border border-gray-100 rounded-2xl overflow-hidden">
      <div className="px-5 py-3 border-b border-gray-100 text-[13px] font-semibold">💸 Ҷараёни пул (Cash Flow)</div>
      <table className="w-full text-[12px]">
        <thead><tr className="border-b border-gray-100">{["Давра","Воридот","Хуруҷ","Соф","Баланс"].map(h=><th key={h} className="text-left py-3 px-4 text-gray-400 font-medium">{h}</th>)}</tr></thead>
        <tbody>
          {months.map(m=>{
            running+=m.net;
            return (<tr key={m.key} className="border-b border-gray-50 hover:bg-gray-50">
              <td className="py-3 px-4 font-medium">{m.label}</td>
              <td className="py-3 px-4 text-green-600 font-semibold">+{m.inc.toLocaleString()}</td>
              <td className="py-3 px-4 text-red-500">-{m.exp.toLocaleString()}</td>
              <td className={`py-3 px-4 font-bold ${m.net>=0?"text-blue-600":"text-red-600"}`}>{m.net>=0?"+":""}{m.net.toLocaleString()}</td>
              <td className={`py-3 px-4 font-semibold ${running>=0?"text-green-600":"text-red-600"}`}>{running.toLocaleString()} TJS</td>
            </tr>);
          })}
        </tbody>
      </table>
    </div>
  );
}

function SalaryPanel({employees,salaryPayments,canEdit,isAdmin,addEmployee,updateEmployee,deleteEmployee,generateMonthlySalaries,paySalary,updateSalaryPayment,currentUser}:any) {
  const [view,setView]=useState<"list"|"payments"|"add">("list");
  const [selMonth,setSelMonth]=useState(new Date().toISOString().slice(0,7));
  const [editEmp,setEditEmp]=useState<any>(null);
  const [form,setForm]=useState<any>({name:"",position:"",department:"office",salaryType:"fixed",salaryAmount:0,phone:"",hireDate:today(),isActive:true});
  const inp="w-full px-3 py-2 border border-gray-100 rounded-xl text-[12px]";
  const ff=(k:string)=>(v:any)=>setForm((p:any)=>({...p,[k]:v}));
  const thisMonthPays=salaryPayments.filter((p:any)=>p.month===selMonth);
  const paidTotal=thisMonthPays.filter((p:any)=>p.isPaid).reduce((a:number,p:any)=>a+p.netAmount,0);
  const unpaidTotal=thisMonthPays.filter((p:any)=>!p.isPaid).reduce((a:number,p:any)=>a+p.netAmount,0);
  const save=()=>{
    if(!form.name)return;
    editEmp?updateEmployee(editEmp.id,form):addEmployee(form);
    setEditEmp(null);setView("list");
    setForm({name:"",position:"",department:"office",salaryType:"fixed",salaryAmount:0,phone:"",hireDate:today(),isActive:true});
  };
  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div className="flex gap-2">
          {[["list","Кормандон"],["payments","Маош"],["add","+ Корманди нав"]].map(([k,l])=>(
            <button key={k} onClick={()=>{setView(k as any);if(k!=="add")setEditEmp(null);}}
              className={`px-4 py-2 rounded-xl text-[12px] transition-all ${view===k?"bg-[#1a1a1a] text-white":"border border-gray-200 text-gray-600 hover:bg-gray-50"}`}>{l}</button>
          ))}
        </div>
        {view==="payments"&&(
          <div className="flex items-center gap-2">
            <input type="month" className="px-3 py-2 border border-gray-200 rounded-xl text-[12px]" value={selMonth} onChange={e=>setSelMonth(e.target.value)}/>
            {canEdit&&<button onClick={()=>generateMonthlySalaries(selMonth)} className="px-4 py-2 bg-purple-600 text-white rounded-xl text-[12px] font-medium">⚡ Автоматӣ</button>}
          </div>
        )}
      </div>
      {view==="list"&&(
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {employees.map((e:any)=>(
            <div key={e.id} className={`bg-white border border-gray-100 rounded-2xl p-4 ${!e.isActive?"opacity-60":""}`}>
              <div className="flex items-start justify-between mb-2">
                <div>
                  <div className="text-[13px] font-semibold">{e.name}</div>
                  <div className="text-[11px] text-gray-400">{e.position}</div>
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-purple-50 text-purple-700">{DEPT_LABELS[e.department]??e.department}</span>
                </div>
                {isAdmin&&<div className="flex gap-1">
                  <button onClick={()=>{setEditEmp(e);setForm({...e});setView("add");}} className="w-7 h-7 border border-gray-200 rounded-lg flex items-center justify-center text-[10px]">✏️</button>
                  <button onClick={()=>{if(window.confirm(`«${e.name}» ҳазф?`))deleteEmployee(e.id);}} className="w-7 h-7 border border-red-100 rounded-lg flex items-center justify-center text-[10px] hover:bg-red-50">🗑</button>
                </div>}
              </div>
              <div className="text-[14px] font-bold mt-2">{e.salaryAmount.toLocaleString()} TJS<span className="text-[11px] text-gray-400 font-normal">/{e.salaryType==="fixed"?"ой":"соат"}</span></div>
              {e.phone&&<div className="text-[11px] text-gray-400 mt-1">📞 {e.phone}</div>}
            </div>
          ))}
          {employees.length===0&&<div className="col-span-3 text-center py-12 text-gray-400 text-[12px]">Кормандон нест</div>}
        </div>
      )}
      {view==="payments"&&(
        <div>
          <div className="grid grid-cols-3 gap-3 mb-4">
            {[{l:"Ҳамагӣ",v:(paidTotal+unpaidTotal).toLocaleString()+" TJS"},{l:"Пардохт",v:paidTotal.toLocaleString()+" TJS",c:"text-green-600"},{l:"Боқӣ",v:unpaidTotal.toLocaleString()+" TJS",c:unpaidTotal>0?"text-red-600":"text-green-600"}].map(k=>(
              <div key={k.l} className="bg-white border border-gray-100 rounded-xl p-3 text-center">
                <div className="text-[11px] text-gray-400">{k.l}</div>
                <div className={`text-[15px] font-semibold ${(k as any).c??""}`}>{k.v}</div>
              </div>
            ))}
          </div>
          <div className="bg-white border border-gray-100 rounded-2xl overflow-hidden">
            <table className="w-full text-[12px]">
              <thead><tr className="border-b border-gray-100">{["Корманд","Мавқе","Асос","Бонус","Ҷарима","Соф","Ҳолат","Амал"].map(h=><th key={h} className="text-left py-2.5 px-3 text-gray-400 font-medium">{h}</th>)}</tr></thead>
              <tbody>
                {thisMonthPays.length===0&&<tr><td colSpan={8} className="text-center py-8 text-gray-400">Кликаи «Автоматӣ» барои насб кардани маоши ин моҳ</td></tr>}
                {thisMonthPays.map((p:any)=>{
                  const emp=employees.find((e:any)=>e.id===p.employeeId);
                  return (<tr key={p.id} className="border-b border-gray-50">
                    <td className="py-2.5 px-3 font-medium">{emp?.name??"-"}</td>
                    <td className="py-2.5 px-3 text-gray-400">{emp?.position??"-"}</td>
                    <td className="py-2.5 px-3">{p.baseAmount.toLocaleString()}</td>
                    <td className="py-2.5 px-3 text-green-600">{p.bonus>0?"+"+p.bonus.toLocaleString():"-"}</td>
                    <td className="py-2.5 px-3 text-red-500">{p.deductions>0?"-"+p.deductions.toLocaleString():"-"}</td>
                    <td className="py-2.5 px-3 font-bold">{p.netAmount.toLocaleString()} TJS</td>
                    <td className="py-2.5 px-3"><span className={`text-[10px] px-2 py-0.5 rounded-full font-medium ${p.isPaid?"bg-green-50 text-green-700":"bg-amber-50 text-amber-700"}`}>{p.isPaid?"✓ Пардохт":"Кутиш"}</span></td>
                    <td className="py-2.5 px-3">{!p.isPaid&&canEdit&&<button onClick={()=>paySalary(p.id)} className="text-[11px] px-3 py-1 bg-green-50 text-green-700 border border-green-200 rounded-lg">Пардохт</button>}</td>
                  </tr>);
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
      {(view==="add"||editEmp)&&(
        <div className="bg-white border border-gray-100 rounded-2xl p-5 max-w-lg">
          <div className="text-[14px] font-semibold mb-4">{editEmp?"Таҳрири корманд":"Корманди нав"}</div>
          <div className="space-y-3">
            <div><label className="text-[11px] text-gray-400 block mb-1">Насаб ва ном*</label><input className={inp} value={form.name} onChange={e=>ff("name")(e.target.value)}/></div>
            <div className="grid grid-cols-2 gap-2">
              <div><label className="text-[11px] text-gray-400 block mb-1">Мансаб</label><input className={inp} value={form.position||""} onChange={e=>ff("position")(e.target.value)} placeholder="Ронанда"/></div>
              <div><label className="text-[11px] text-gray-400 block mb-1">Бахш</label>
                <select className={inp} value={form.department} onChange={e=>ff("department")(e.target.value)}>
                  {Object.entries(DEPT_LABELS).map(([k,l])=><option key={k} value={k}>{l}</option>)}
                </select></div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div><label className="text-[11px] text-gray-400 block mb-1">Намуди маош</label>
                <select className={inp} value={form.salaryType} onChange={e=>ff("salaryType")(e.target.value)}>
                  <option value="fixed">Собит (ойона)</option><option value="hourly">Соатӣ</option><option value="piecework">Кордастӣ</option>
                </select></div>
              <div><label className="text-[11px] text-gray-400 block mb-1">Маблағ (TJS)</label><input type="number" className={inp} value={form.salaryAmount} onChange={e=>ff("salaryAmount")(+e.target.value)}/></div>
            </div>
            <div><label className="text-[11px] text-gray-400 block mb-1">Телефон</label><input className={inp} value={form.phone||""} onChange={e=>ff("phone")(e.target.value)}/></div>
            <label className="flex items-center gap-2 text-[12px] cursor-pointer"><input type="checkbox" checked={form.isActive} onChange={e=>ff("isActive")(e.target.checked)}/>Фаъол аст</label>
            <div className="flex gap-2">
              <button onClick={()=>{setView("list");setEditEmp(null);}} className="flex-1 py-2 border border-gray-200 rounded-xl text-[12px]">Бекор</button>
              <button onClick={save} className="flex-1 py-2 bg-[#1a1a1a] text-white rounded-xl text-[12px] font-semibold">{editEmp?"Сабт":"Илова"}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function InvoicesPanel({invoices,suppliers,projects,canEdit,addInvoice,updateInvoice,payInvoice,deleteInvoice,currentUser}:any) {
  const [filter,setFilter]=useState("all");
  const [showAdd,setShowAdd]=useState(false);
  const [payId,setPayId]=useState<string|null>(null);
  const [payAmt,setPayAmt]=useState("");
  const list=invoices.filter((i:any)=>filter==="all"||i.status===filter||i.type===filter);
  const SC:Record<string,string>={draft:"bg-gray-100 text-gray-600",sent:"bg-blue-50 text-blue-700",partial:"bg-amber-50 text-amber-700",paid:"bg-green-50 text-green-700",overdue:"bg-red-50 text-red-700"};
  const SL:Record<string,string>={draft:"Черновик",sent:"Фиристода",partial:"Қисман",paid:"Пардохт",overdue:"Таъхир"};
  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div className="flex gap-1 flex-wrap">
          {[["all","Ҳамаро"],["incoming","Воридӣ"],["outgoing","Хуруҷӣ"],["overdue","Таъхир"],["paid","Пардохт"]].map(([k,l])=>(
            <button key={k} onClick={()=>setFilter(k)} className={`px-3 py-1.5 rounded-lg text-[12px] border ${filter===k?"bg-[#1a1a1a] text-white border-transparent":"border-gray-200 text-gray-600 hover:bg-gray-50"}`}>{l}</button>
          ))}
        </div>
        {canEdit&&<button onClick={()=>setShowAdd(true)} className="px-4 py-2 bg-[#1a1a1a] text-white rounded-xl text-[12px] font-medium">+ Счёт-фактура</button>}
      </div>
      <div className="bg-white border border-gray-100 rounded-2xl overflow-hidden">
        <table className="w-full text-[12px]">
          <thead><tr className="border-b border-gray-100">{["№","Намуд","Контрагент","Сана","Мӯҳлат","Ҷамъ","Пардохт","Ҳолат","Амал"].map(h=><th key={h} className="text-left py-2.5 px-3 text-gray-400 font-medium">{h}</th>)}</tr></thead>
          <tbody>
            {list.length===0&&<tr><td colSpan={9} className="text-center py-8 text-gray-400">Счётҳо нест</td></tr>}
            {list.map((inv:any)=>{
              const isOv=new Date(inv.dueDate)<new Date()&&inv.status!=="paid";
              const sk=isOv?"overdue":inv.status;
              return (<tr key={inv.id} className="border-b border-gray-50 hover:bg-gray-50">
                <td className="py-2.5 px-3 font-mono font-medium">{inv.number}</td>
                <td className="py-2.5 px-3"><span className={`text-[10px] px-2 py-0.5 rounded-full ${inv.type==="incoming"?"bg-red-50 text-red-700":"bg-green-50 text-green-700"}`}>{inv.type==="incoming"?"Воридӣ":"Хуруҷӣ"}</span></td>
                <td className="py-2.5 px-3 font-medium">{inv.supplierName}</td>
                <td className="py-2.5 px-3 text-gray-500">{inv.date}</td>
                <td className={`py-2.5 px-3 ${isOv?"text-red-600 font-medium":""}`}>{inv.dueDate}</td>
                <td className="py-2.5 px-3 font-semibold">{inv.totalAmount.toLocaleString()}</td>
                <td className="py-2.5 px-3 text-green-600">{inv.paidAmount.toLocaleString()}</td>
                <td className="py-2.5 px-3"><span className={`text-[10px] px-2 py-0.5 rounded-full font-medium ${SC[sk]}`}>{SL[sk]}</span></td>
                <td className="py-2.5 px-3">
                  <div className="flex gap-1">
                    {inv.status!=="paid"&&canEdit&&<button onClick={()=>{setPayId(inv.id);setPayAmt(String(inv.totalAmount-inv.paidAmount));}} className="text-[10px] px-2 py-0.5 bg-green-50 text-green-700 border border-green-200 rounded">Пардохт</button>}
                    <button onClick={()=>{if(window.confirm("Ҳазф?"))deleteInvoice(inv.id);}} className="text-[10px] text-red-400 hover:text-red-600">🗑</button>
                  </div>
                </td>
              </tr>);
            })}
          </tbody>
        </table>
      </div>
      {payId&&(
        <div className="fixed inset-0 bg-black/30 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-sm p-5 shadow-xl">
            <div className="text-[14px] font-semibold mb-4">Пардохти счёт</div>
            <div><label className="text-[11px] text-gray-400 block mb-1">Маблағ (TJS)</label>
              <input type="number" className="w-full px-3 py-2 border border-gray-100 rounded-xl text-[12px]" value={payAmt} onChange={e=>setPayAmt(e.target.value)}/></div>
            <div className="flex gap-2 mt-4">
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

function BudgetPanel({budgetItems,financeTx,setBudgetItem,canEdit}:any) {
  const year=new Date().getFullYear(); const month=new Date().getMonth()+1;
  const [selYear,setSelYear]=useState(year);
  const [selMonth,setSelMonth]=useState(month);
  const [editCat,setEditCat]=useState<string|null>(null);
  const [editVal,setEditVal]=useState("");
  const rows=Object.entries(CAT_LABELS).map(([cat,label])=>{
    const bi=budgetItems.find((b:any)=>b.year===selYear&&b.month===selMonth&&b.category===cat);
    const key=`${selYear}-${String(selMonth).padStart(2,"0")}`;
    const actual=financeTx.filter((t:any)=>t.type==="expense"&&t.category===cat&&t.date?.startsWith(key)).reduce((a:number,t:any)=>a+t.amountTJS,0);
    const planned=bi?.planned??0;
    const diff=planned>0?actual-planned:0;
    const pct=planned>0?Math.round(actual/planned*100):0;
    return{cat,label,planned,actual,diff,pct};
  });
  const tp=rows.reduce((a,r)=>a+r.planned,0), ta=rows.reduce((a,r)=>a+r.actual,0);
  return (
    <div>
      <div className="flex items-center gap-3 mb-4">
        <select className="px-3 py-2 border border-gray-200 rounded-xl text-[12px]" value={selYear} onChange={e=>setSelYear(+e.target.value)}>
          {[2025,2026,2027].map(y=><option key={y} value={y}>{y}</option>)}
        </select>
        <select className="px-3 py-2 border border-gray-200 rounded-xl text-[12px]" value={selMonth} onChange={e=>setSelMonth(+e.target.value)}>
          {Array.from({length:12},(_,i)=>i+1).map(m=><option key={m} value={m}>{new Date(2026,m-1).toLocaleDateString("ru",{month:"long"})}</option>)}
        </select>
      </div>
      <div className="bg-white border border-gray-100 rounded-2xl overflow-hidden">
        <table className="w-full text-[12px]">
          <thead><tr className="border-b border-gray-100">{["Категория","Буҷет (TJS)","Факт (TJS)","Фарқ","Иҷро %","Амал"].map(h=><th key={h} className="text-left py-3 px-4 text-gray-400 font-medium">{h}</th>)}</tr></thead>
          <tbody>
            {rows.map(r=>(
              <tr key={r.cat} className="border-b border-gray-50 hover:bg-gray-50">
                <td className="py-3 px-4 font-medium">{r.label}</td>
                <td className="py-3 px-4">
                  {editCat===r.cat?(
                    <div className="flex gap-1">
                      <input type="number" className="w-24 px-2 py-1 border border-blue-200 rounded-lg text-[11px]" value={editVal} onChange={e=>setEditVal(e.target.value)}/>
                      <button onClick={()=>{setBudgetItem({year:selYear,month:selMonth,category:r.cat as any,planned:+editVal});setEditCat(null);}} className="px-2 py-1 bg-blue-600 text-white rounded-lg text-[10px]">✓</button>
                    </div>
                  ):(
                    <span className={r.planned>0?"font-semibold":"text-gray-300"}>{r.planned>0?r.planned.toLocaleString():"—"}</span>
                  )}
                </td>
                <td className="py-3 px-4">{r.actual>0?r.actual.toLocaleString():"—"}</td>
                <td className={`py-3 px-4 font-semibold ${r.diff>0?"text-red-600":r.diff<0?"text-green-600":"text-gray-400"}`}>{r.planned>0?(r.diff>0?"+":"")+r.diff.toLocaleString():"—"}</td>
                <td className="py-3 px-4">
                  {r.planned>0&&(
                    <div className="flex items-center gap-2">
                      <div className="w-16 h-1.5 bg-gray-100 rounded-full overflow-hidden">
                        <div className={`h-full rounded-full ${r.pct>110?"bg-red-500":r.pct>80?"bg-amber-400":"bg-green-500"}`} style={{width:`${Math.min(100,r.pct)}%`}}/>
                      </div>
                      <span className={`text-[10px] font-medium ${r.pct>110?"text-red-600":r.pct>80?"text-amber-600":"text-green-600"}`}>{r.pct}%</span>
                    </div>
                  )}
                </td>
                <td className="py-3 px-4">{canEdit&&<button onClick={()=>{setEditCat(r.cat);setEditVal(String(r.planned));}} className="text-[10px] text-blue-500 hover:underline">✏️ Ворид</button>}</td>
              </tr>
            ))}
            <tr className="border-t-2 border-gray-200 bg-gray-50 font-semibold">
              <td className="py-3 px-4">ҶАМЪ</td>
              <td className="py-3 px-4">{tp.toLocaleString()}</td>
              <td className="py-3 px-4">{ta.toLocaleString()}</td>
              <td className={`py-3 px-4 ${ta-tp>0?"text-red-600":"text-green-600"}`}>{(ta-tp).toLocaleString()}</td>
              <td className="py-3 px-4">{tp>0?Math.round(ta/tp*100)+"%":"—"}</td>
              <td/>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  );
}

function TaxesPanel({taxRecords,canEdit,addTaxRecord,payTax}:any) {
  const [showAdd,setShowAdd]=useState(false);
  const [form,setForm]=useState<any>({type:"income_tax",name:"",period:"",amount:0,dueDate:"",notes:""});
  const inp="w-full px-3 py-2 border border-gray-100 rounded-xl text-[12px]";
  const ff=(k:string)=>(v:any)=>setForm((p:any)=>({...p,[k]:v}));
  const pending=taxRecords.filter((t:any)=>!t.isPaid);
  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <div className="grid grid-cols-3 gap-3 flex-1 mr-4">
          {[{l:"Ҳамагӣ",v:taxRecords.length},{l:"Дар кутиш",v:pending.length,c:"text-amber-600"},{l:"Умумии қарз",v:pending.reduce((a:number,t:any)=>a+t.amount,0).toLocaleString()+" TJS",c:"text-red-600"}].map(k=>(
            <div key={k.l} className="bg-white border border-gray-100 rounded-xl p-3 text-center">
              <div className="text-[11px] text-gray-400">{k.l}</div>
              <div className={`text-[15px] font-semibold ${(k as any).c??""}`}>{k.v}</div>
            </div>
          ))}
        </div>
        {canEdit&&<button onClick={()=>setShowAdd(true)} className="px-4 py-2 bg-[#1a1a1a] text-white rounded-xl text-[12px] font-medium whitespace-nowrap">+ Андоз</button>}
      </div>
      <div className="bg-white border border-gray-100 rounded-2xl overflow-hidden">
        <table className="w-full text-[12px]">
          <thead><tr className="border-b border-gray-100">{["Номи андоз","Давра","Маблағ","Мӯҳлат","Ҳолат","Амал"].map(h=><th key={h} className="text-left py-2.5 px-4 text-gray-400 font-medium">{h}</th>)}</tr></thead>
          <tbody>
            {taxRecords.length===0&&<tr><td colSpan={6} className="text-center py-8 text-gray-400">Андозҳо нест</td></tr>}
            {taxRecords.map((t:any)=>{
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
      {showAdd&&(
        <div className="fixed inset-0 bg-black/30 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-sm p-5 shadow-xl">
            <div className="flex items-center justify-between mb-4"><span className="text-[14px] font-semibold">Андози нав</span><button onClick={()=>setShowAdd(false)} className="text-gray-400">✕</button></div>
            <div className="space-y-3">
              <div><label className="text-[11px] text-gray-400 block mb-1">Намуди андоз</label>
                <select className={inp} value={form.type} onChange={e=>ff("type")(e.target.value)}>
                  {Object.entries(TAX_LABELS).map(([k,l])=><option key={k} value={k}>{l}</option>)}
                </select></div>
              <div><label className="text-[11px] text-gray-400 block mb-1">Ном (ихтиёрӣ)</label><input className={inp} value={form.name} onChange={e=>ff("name")(e.target.value)} placeholder="ААИ барои Q1 2026"/></div>
              <div className="grid grid-cols-2 gap-2">
                <div><label className="text-[11px] text-gray-400 block mb-1">Давра</label><input className={inp} value={form.period} onChange={e=>ff("period")(e.target.value)} placeholder="Q1 2026"/></div>
                <div><label className="text-[11px] text-gray-400 block mb-1">Маблағ (TJS)</label><input type="number" className={inp} value={form.amount} onChange={e=>ff("amount")(+e.target.value)}/></div>
              </div>
              <div><label className="text-[11px] text-gray-400 block mb-1">Мӯҳлати пардохт</label><input type="date" className={inp} value={form.dueDate} onChange={e=>ff("dueDate")(e.target.value)}/></div>
            </div>
            <div className="flex gap-2 mt-4">
              <button onClick={()=>setShowAdd(false)} className="flex-1 py-2 border border-gray-200 rounded-xl text-[12px]">Бекор</button>
              <button onClick={()=>{if(!form.amount||!form.dueDate)return;addTaxRecord(form);setShowAdd(false);setForm({type:"income_tax",name:"",period:"",amount:0,dueDate:"",notes:""}); }} className="flex-1 py-2 bg-[#1a1a1a] text-white rounded-xl text-[12px] font-semibold">Илова</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

const OTHER_OBJECTS=["Офис (иҷора, канцелярия)","Техника (таъмир, сӯзишворӣ)","Харҷи намояндагӣ","Комиссияи бонкӣ","Андозҳо ва пардохтҳо","Харҷҳои дигар"];
function OtherExpensesPanel({financeTx,addTx,canEdit,currentUser}:any) {
  const [showAdd,setShowAdd]=useState(false);
  const [form,setForm]=useState({object:OTHER_OBJECTS[0],amount:"",date:today(),description:"",type:"expense" as "income"|"expense"});
  const inp="w-full px-3 py-2 border border-gray-100 rounded-xl text-[12px]";
  const otherTx=financeTx.filter((t:any)=>!t.projectId&&t.category==="other");
  const totalExp=otherTx.filter((t:any)=>t.type==="expense").reduce((s:number,t:any)=>s+t.amountTJS,0);
  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <div><div className="text-[14px] font-semibold">Дигар харҷҳо</div><div className="text-[11px] text-gray-400">Офис, техника, банк...</div></div>
        {canEdit&&<button onClick={()=>setShowAdd(true)} className="px-4 py-2 bg-[#1a1a1a] text-white rounded-xl text-[12px] font-medium">+ Харҷ</button>}
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 mb-4">
        {OTHER_OBJECTS.map(obj=>{
          const total=otherTx.filter((t:any)=>t.description?.includes(obj)&&t.type==="expense").reduce((s:number,t:any)=>s+t.amountTJS,0);
          return (<div key={obj} className="bg-white border border-gray-100 rounded-xl p-3"><div className="text-[11px] text-gray-400 truncate mb-1">{obj}</div><div className="text-[14px] font-semibold">{total.toLocaleString()} TJS</div></div>);
        })}
      </div>
      <div className="bg-white border border-gray-100 rounded-2xl overflow-hidden">
        <div className="flex justify-between px-5 py-3 border-b border-gray-100">
          <span className="text-[13px] font-semibold">Амалиётҳо ({otherTx.length})</span>
          <span className="text-[12px] text-red-600 font-medium">-{totalExp.toLocaleString()} TJS</span>
        </div>
        <table className="w-full text-[12px]">
          <thead><tr className="border-b border-gray-100">{["Сана","Тавсиф","Намуд","Маблағ"].map(h=><th key={h} className="text-left py-2.5 px-4 text-gray-400 font-medium">{h}</th>)}</tr></thead>
          <tbody>
            {otherTx.length===0&&<tr><td colSpan={4} className="text-center py-8 text-gray-400">Амалиётҳо нест</td></tr>}
            {otherTx.map((t:any)=>(
              <tr key={t.id} className="border-b border-gray-50 hover:bg-gray-50">
                <td className="py-2.5 px-4 text-gray-500">{t.date}</td>
                <td className="py-2.5 px-4">{t.description}</td>
                <td className="py-2.5 px-4"><span className={`text-[10px] px-2 py-0.5 rounded-full ${t.type==="income"?"bg-green-50 text-green-700":"bg-red-50 text-red-600"}`}>{t.type==="income"?"Даромад":"Харҷ"}</span></td>
                <td className={`py-2.5 px-4 font-semibold ${t.type==="income"?"text-green-600":"text-red-600"}`}>{t.type==="income"?"+":"-"}{t.amountTJS.toLocaleString()}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {showAdd&&(
        <div className="fixed inset-0 bg-black/30 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-sm p-5 shadow-xl">
            <div className="flex justify-between mb-4"><span className="text-[14px] font-semibold">Харҷи нав</span><button onClick={()=>setShowAdd(false)} className="text-gray-400">✕</button></div>
            <div className="space-y-3">
              <div className="flex gap-2">
                {(["expense","income"] as const).map(t=>(
                  <button key={t} onClick={()=>setForm(f=>({...f,type:t}))} className={`flex-1 py-2 rounded-xl text-[12px] font-medium border ${form.type===t?t==="expense"?"bg-red-50 text-red-700 border-red-200":"bg-green-50 text-green-700 border-green-200":"border-gray-100 text-gray-500"}`}>{t==="expense"?"Харҷ":"Даромад"}</button>
                ))}
              </div>
              <div><label className="text-[11px] text-gray-400 block mb-1">Объект</label><select className={inp} value={form.object} onChange={e=>setForm(f=>({...f,object:e.target.value}))}>{OTHER_OBJECTS.map(o=><option key={o}>{o}</option>)}</select></div>
              <div><label className="text-[11px] text-gray-400 block mb-1">Маблағ</label><input type="number" className={inp} value={form.amount} onChange={e=>setForm(f=>({...f,amount:e.target.value}))}/></div>
              <div><label className="text-[11px] text-gray-400 block mb-1">Тавсиф</label><input className={inp} value={form.description} onChange={e=>setForm(f=>({...f,description:e.target.value}))}/></div>
              <div><label className="text-[11px] text-gray-400 block mb-1">Сана</label><input type="date" className={inp} value={form.date} onChange={e=>setForm(f=>({...f,date:e.target.value}))}/></div>
            </div>
            <div className="flex gap-2 mt-4">
              <button onClick={()=>setShowAdd(false)} className="flex-1 py-2 border border-gray-200 rounded-xl text-[12px]">Бекор</button>
              <button onClick={()=>{if(!form.amount)return;addTx({type:form.type,category:"other" as TxCategory,amount:+form.amount,amountTJS:+form.amount,currency:"TJS" as Currency,description:`${form.object}${form.description?` · ${form.description}`:""}`,date:form.date,createdBy:currentUser?.name??""});setShowAdd(false);setForm(f=>({...f,amount:"",description:""}));}} className="flex-1 py-2 bg-[#1a1a1a] text-white rounded-xl text-[12px] font-medium">Сабт</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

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
          <span className="text-[14px] font-semibold">Счёт-фактура</span>
          <button onClick={onClose} className="text-gray-400 text-lg">✕</button>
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
              <select className={inp} value={form.supplierId} onChange={e=>{const s=suppliers.find((x:any)=>x.id===e.target.value);ff("supplierId")(e.target.value);if(s)ff("supplierName")(s.name);}}>
                <option value="">— интихоб кунед —</option>
                {suppliers.map((s:any)=><option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            ):(
              <input className={inp} value={form.supplierName} onChange={e=>ff("supplierName")(e.target.value)} placeholder="Номи харидор"/>
            )}
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div><label className="text-[11px] text-gray-400 block mb-1">Мӯҳлат</label><input type="date" className={inp} value={form.dueDate} onChange={e=>ff("dueDate")(e.target.value)}/></div>
            <div><label className="text-[11px] text-gray-400 block mb-1">Лоиҳа</label>
              <select className={inp} value={form.projectId} onChange={e=>ff("projectId")(+e.target.value||undefined)}>
                <option value="">—</option>{projects.filter((p:any)=>p.status==="active").map((p:any)=><option key={p.id} value={p.id}>{p.name}</option>)}
              </select></div>
          </div>
          <div>
            <label className="text-[11px] text-gray-400 block mb-1">Молҳо / Хизматҳо</label>
            <div className="grid grid-cols-12 gap-1 mb-1 text-[10px] text-gray-400 px-1">
              <div className="col-span-4">Ном</div><div className="col-span-2">Воҳид</div><div className="col-span-2">Миқ.</div><div className="col-span-2">Нарх</div><div className="col-span-2">Ҷамъ</div>
            </div>
            {form.items.map((item:any,idx:number)=>(
              <div key={idx} className="grid grid-cols-12 gap-1 mb-1 items-center">
                <input className="col-span-4 px-2 py-1.5 border border-gray-100 rounded-lg text-[11px]" value={item.name} onChange={e=>updateItem(idx,"name",e.target.value)} placeholder="Ном..."/>
                <input className="col-span-2 px-2 py-1.5 border border-gray-100 rounded-lg text-[11px]" value={item.unit} onChange={e=>updateItem(idx,"unit",e.target.value)}/>
                <input type="number" className="col-span-2 px-2 py-1.5 border border-gray-100 rounded-lg text-[11px]" value={item.qty} onChange={e=>updateItem(idx,"qty",+e.target.value)}/>
                <input type="number" className="col-span-2 px-2 py-1.5 border border-gray-100 rounded-lg text-[11px]" value={item.price} onChange={e=>updateItem(idx,"price",+e.target.value)}/>
                <div className="col-span-1 text-[10px] font-semibold text-center">{item.total>0?(item.total/1000).toFixed(0)+"к":""}</div>
                <button onClick={()=>setForm((p:any)=>({...p,items:p.items.filter((_:any,i:number)=>i!==idx)}))} className="col-span-1 text-red-400 text-[11px] text-center">✕</button>
              </div>
            ))}
            <button onClick={()=>setForm((p:any)=>({...p,items:[...p.items,{id:Date.now()+"",name:"",unit:"дона",qty:1,price:0,total:0}]}))} className="text-[11px] text-blue-600 hover:underline">+ Хат илова</button>
          </div>
          <div className="bg-gray-50 rounded-xl px-4 py-2 flex justify-between text-[12px]">
            <span className="text-gray-500">Ҷамъи счёт:</span>
            <span className="font-bold text-[14px]">{total.toLocaleString()} TJS</span>
          </div>
        </div>
        <div className="px-5 pb-5 flex gap-2">
          <button onClick={onClose} className="flex-1 py-2 border border-gray-200 rounded-xl text-[12px]">Бекор</button>
          <button onClick={()=>{if(!form.dueDate)return;onAdd({...form,totalAmount:total,items:form.items.filter((i:any)=>i.name)});}} className="flex-1 py-2 bg-[#1a1a1a] text-white rounded-xl text-[12px] font-semibold">Сохтан</button>
        </div>
      </div>
    </div>
  );
}

function AddTxModal({projects,onClose,onAdd,userName}:any) {
  const [form,setForm]=useState({type:"income" as "income"|"expense",category:"sales" as TxCategory,amount:"",description:"",date:today(),projectId:"",method:"Ғайринақдӣ"});
  const inp="w-full px-3 py-2 border border-gray-100 rounded-xl text-[12px]";
  const ff=(k:string)=>(v:any)=>setForm(p=>({...p,[k]:v}));
  return (
    <div className="fixed inset-0 bg-black/30 z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl w-full max-w-sm shadow-xl">
        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100"><span className="text-[14px] font-semibold">Амалиёти нав</span><button onClick={onClose} className="text-gray-400 text-lg">✕</button></div>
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
          <div><label className="text-[11px] text-gray-400 block mb-1">Маблағ (TJS)</label><input type="number" className={inp} value={form.amount} onChange={e=>ff("amount")(e.target.value)}/></div>
          <div><label className="text-[11px] text-gray-400 block mb-1">Усул</label>
            <select className={inp} value={form.method} onChange={e=>ff("method")(e.target.value)}><option>Ғайринақдӣ</option><option>Нақдӣ</option></select></div>
          <div><label className="text-[11px] text-gray-400 block mb-1">Тавсиф</label><input className={inp} value={form.description} onChange={e=>ff("description")(e.target.value)}/></div>
          <div><label className="text-[11px] text-gray-400 block mb-1">Сана</label><input type="date" className={inp} value={form.date} onChange={e=>ff("date")(e.target.value)}/></div>
          <div><label className="text-[11px] text-gray-400 block mb-1">Лоиҳа</label>
            <select className={inp} value={form.projectId} onChange={e=>ff("projectId")(e.target.value)}>
              <option value="">—</option>{projects.map((p:any)=><option key={p.id} value={p.id}>{p.name}</option>)}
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

function InitialBalanceModal({current,onClose,onSave}:any) {
  const [cash,setCash]=useState(String(current.cash||0));
  const [card,setCard]=useState(String(current.card||0));
  const inp="w-full px-3 py-2.5 border border-gray-100 rounded-xl text-[13px] font-medium";
  return (
    <div className="fixed inset-0 bg-black/30 z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl w-full max-w-sm shadow-xl">
        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100"><span className="text-[14px] font-semibold">💼 Балансаи ибтидоӣ</span><button onClick={onClose} className="text-gray-400 text-lg">✕</button></div>
        <div className="p-5">
          <p className="text-[12px] text-gray-500 mb-4 bg-blue-50 rounded-xl px-3 py-2.5">Маблағе ки <strong>пеш аз оғози системаи мазкур</strong> дар ихтиёри ширкат буд.</p>
          <div className="space-y-3">
            <div><label className="text-[11px] text-gray-400 block mb-1">💵 Касса (нақд)</label><input type="number" className={inp} value={cash} onChange={e=>setCash(e.target.value)} placeholder="0"/></div>
            <div><label className="text-[11px] text-gray-400 block mb-1">🏦 Банк / карта</label><input type="number" className={inp} value={card} onChange={e=>setCard(e.target.value)} placeholder="0"/></div>
            <div className="bg-gray-50 rounded-xl px-4 py-3 flex justify-between">
              <span className="text-[12px] text-gray-500">Умумӣ:</span>
              <span className="text-[14px] font-bold text-green-600">{((+cash||0)+(+card||0)).toLocaleString()} TJS</span>
            </div>
          </div>
        </div>
        <div className="px-5 pb-5 flex gap-2">
          <button onClick={onClose} className="flex-1 py-2.5 border border-gray-200 rounded-xl text-[12px]">Бекор</button>
          <button onClick={()=>onSave(+cash||0,+card||0)} className="flex-1 py-2.5 bg-[#1a1a1a] text-white rounded-xl text-[12px] font-semibold">Сабт</button>
        </div>
      </div>
    </div>
  );
}

// ── CATEGORY MANAGER ─────────────────────────────────────────
function CategoryManager({baseCats,customCats,catColors,onAdd,onRemove}:any) {
  const [newKey,setNewKey]   = useState("");
  const [newLabel,setNewLabel] = useState("");
  const [error,setError]     = useState("");
  const inp = "px-3 py-2 border border-gray-100 rounded-xl text-[12px]";

  const add = () => {
    if (!newLabel.trim()) { setError("Номи категорияро ворид кунед"); return; }
    // Generate key from label (transliterate basic)
    const key = newKey.trim() || "cat_" + Date.now();
    if (baseCats[key]) { setError("Ин калид аллакай мавҷуд аст"); return; }
    onAdd(key, newLabel.trim());
    setNewKey(""); setNewLabel(""); setError("");
  };

  return (
    <div className="flex flex-col gap-4">
      {/* Add new */}
      <div className="bg-white border border-gray-100 rounded-2xl p-5">
        <div className="text-[13px] font-semibold mb-4">➕ Категорияи нав</div>
        {error && <div className="bg-red-50 border border-red-200 rounded-xl px-3 py-2 text-[11px] text-red-700 mb-3">{error}</div>}
        <div className="flex gap-2 mb-2">
          <div className="flex-1">
            <label className="text-[11px] text-gray-400 block mb-1">Номи категория*</label>
            <input className={`w-full ${inp}`} value={newLabel} onChange={e=>setNewLabel(e.target.value)}
              placeholder="Масалан: Таъмир офис, Харидорӣ..."/>
          </div>
          <div className="w-40">
            <label className="text-[11px] text-gray-400 block mb-1">Калид (ихтиёрӣ)</label>
            <input className={`w-full ${inp}`} value={newKey} onChange={e=>setNewKey(e.target.value.toLowerCase().replace(/\s/g,"_"))}
              placeholder="office_repair"/>
          </div>
        </div>
        <button onClick={add} className="px-4 py-2 bg-[#1a1a1a] text-white rounded-xl text-[12px] font-medium hover:bg-gray-800">
          Илова кардан
        </button>
      </div>

      {/* Custom categories */}
      {Object.keys(customCats).length > 0 && (
        <div className="bg-white border border-gray-100 rounded-2xl p-5">
          <div className="text-[13px] font-semibold mb-4">✏️ Категорияҳои шахсии шумо</div>
          <div className="flex flex-col gap-2">
            {Object.entries(customCats).map(([key, label]:any) => (
              <div key={key} className="flex items-center justify-between px-3 py-2.5 bg-purple-50 rounded-xl">
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-mono text-purple-400">{key}</span>
                  <span className="text-[13px] font-medium">{label}</span>
                </div>
                <button onClick={()=>onRemove(key)}
                  className="w-7 h-7 rounded-lg bg-red-50 text-red-400 flex items-center justify-center text-[11px] hover:bg-red-100">🗑</button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Base categories (read only) */}
      <div className="bg-white border border-gray-100 rounded-2xl p-5">
        <div className="text-[13px] font-semibold mb-4">📋 Категорияҳои асосӣ (тағйир намедиҳанд)</div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {Object.entries(baseCats).map(([key,label]:any) => (
            <div key={key} className="flex items-center gap-2 px-3 py-2 rounded-xl bg-gray-50">
              <div className="w-2.5 h-2.5 rounded-sm flex-shrink-0"
                style={{background:catColors[key]??"#ccc"}}/>
              <span className="text-[12px]">{label}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
