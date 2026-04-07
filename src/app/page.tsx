"use client";
import { useEffect, useState, useRef } from "react";
import { useRouter } from "next/navigation";
import Navbar from "@/components/layout/Navbar";
import { useStore } from "@/lib/store";
import { useAuthStore } from "@/lib/authStore";
import { aptTotalPrice } from "@/lib/utils";
import { Chart, registerables } from "chart.js";


const fmtM = (n: number) => { if(n>=1e6) return (n/1e6).toFixed(2)+" М TJS"; if(n>=1000) return (n/1000).toFixed(1)+" К TJS"; return n.toLocaleString("ru")+" TJS"; };
const fmt  = (n: number) => n.toLocaleString("ru") + " TJS";

export default function OmorPage() {
  const router = useRouter();
  const { projects, getApts, payments, contracts, financeTx, batches, stock, tasks, logs, _dbLoaded, _loading } = useStore();
  const { currentUser, hasAccess, isLoggedIn } = useAuthStore();
  const [mounted, setMounted] = useState(false);

  const salesChartRef  = useRef<HTMLCanvasElement>(null);
  const statusChartRef = useRef<HTMLCanvasElement>(null);
  const finChartRef    = useRef<HTMLCanvasElement>(null);
  const prodChartRef   = useRef<HTMLCanvasElement>(null);

  const salesChartInst  = useRef<Chart|null>(null);
  const statusChartInst = useRef<Chart|null>(null);
  const finChartInst    = useRef<Chart|null>(null);
  const prodChartInst   = useRef<Chart|null>(null);

  useEffect(() => { Chart.register(...registerables); useAuthStore.persist.rehydrate(); useStore.persist.rehydrate(); setMounted(true); }, []);

  const activeProjects = mounted ? projects.filter(p => p.status === "active") : [];
  const allApts        = activeProjects.flatMap(p => getApts(p.id));
  const soldApts       = allApts.filter(a => a.status === "sold");
  const resApts        = allApts.filter(a => a.status === "res");
  const freeApts       = allApts.filter(a => a.status === "free");

  const salesIncome   = soldApts.reduce((s,a)=>s+(payments[a.id]??[]).reduce((x,p)=>x+p.sumTJS,0),0);
  const salesDebt     = soldApts.reduce((s,a)=>{
    const t=aptTotalPrice(a.area,a.pricePerSqm);
    const p=(payments[a.id]??[]).reduce((x,py)=>x+py.sumTJS,0);
    return s+Math.max(0,t-p);
  },0);
  const salesPotential = freeApts.reduce((s,a)=>s+aptTotalPrice(a.area,a.pricePerSqm),0);

  const totalIncome  = financeTx.filter(t=>t.type==="income").reduce((a,t)=>a+t.amountTJS,0);
  const totalExpense = financeTx.filter(t=>t.type==="expense").reduce((a,t)=>a+t.amountTJS,0);
  const totalM3      = batches.reduce((a,b)=>a+b.volumeM3,0);
  const shippedM3    = batches.filter(b=>b.status==="shipped").reduce((a,b)=>a+b.volumeM3,0);
  const lowStock     = stock.filter(s=>s.currentQty<s.minQty*0.5).length;
  const urgentTasks  = tasks.filter(t=>t.status!=="done"&&(t.priority==="urgent"||new Date(t.dueDate)<new Date())).length;

  // Monthly income data (last 6 months)
  const getMonthlyData = () => {
    const months = [];
    for (let i=5; i>=0; i--) {
      const d = new Date(); d.setMonth(d.getMonth()-i);
      const key = d.toISOString().slice(0,7);
      const label = d.toLocaleDateString("ru",{month:"short"});
      const income = financeTx
        .filter(t=>t.type==="income"&&(t.date?.startsWith(key)||false))
        .reduce((a,t)=>a+t.amountTJS,0);
      const expense = financeTx
        .filter(t=>t.type==="expense"&&(t.date?.startsWith(key)||false))
        .reduce((a,t)=>a+t.amountTJS,0);
      months.push({label, income, expense});
    }
    return months;
  };

  const CAT_COLORS: Record<string,string> = {
    sales:"#22c55e",production:"#f59e0b",materials:"#3b82f6",
    salaries:"#8b5cf6",transport:"#f97316",admin:"#94a3b8",other:"#d1d5db"
  };
  const CAT_LABELS: Record<string,string> = {
    sales:"Фурӯш",production:"Истеҳсолот",materials:"Ашёи хом",
    salaries:"Маош",transport:"Нақлиёт",admin:"Идора",other:"Дигар"
  };

  useEffect(() => {
    if (!mounted) return;

    const monthly = getMonthlyData();

    // 1. Sales bar chart
    if (salesChartRef.current) {
      salesChartInst.current?.destroy();
      salesChartInst.current = new Chart(salesChartRef.current, {
        type: "bar",
        data: {
          labels: monthly.map(m=>m.label),
          datasets: [{
            label: "Даромад",
            data: monthly.map(m=>m.income),
            backgroundColor: "#1a1a1a",
            borderRadius: 6,
            borderSkipped: false,
          }]
        },
        options: {
          responsive: true, maintainAspectRatio: false,
          plugins: {
            legend: { display: false },
            tooltip: {
              callbacks: {
                label: ctx => " " + fmtM(ctx.raw as number)
              }
            }
          },
          scales: {
            y: { ticks: { callback: v => fmtM(+v), font:{size:10} }, grid:{color:"#f0f0ee"} },
            x: { ticks: { font:{size:11} }, grid:{display:false} }
          }
        }
      });
    }

    // 2. Status donut
    if (statusChartRef.current) {
      statusChartInst.current?.destroy();
      statusChartInst.current = new Chart(statusChartRef.current, {
        type: "doughnut",
        data: {
          labels: ["Фурӯхта","Брон","Холӣ"],
          datasets: [{
            data: [soldApts.length, resApts.length, freeApts.length],
            backgroundColor: ["#ef4444","#f59e0b","#22c55e"],
            borderWidth: 3,
            borderColor: "#fff",
            hoverOffset: 8,
          }]
        },
        options: {
          responsive:true, maintainAspectRatio:false,
          cutout: "62%",
          plugins: {
            legend: {
              position: "bottom",
              labels: { font:{size:11}, padding:12, usePointStyle:true }
            },
            tooltip: {
              callbacks: {
                label: ctx => ` ${ctx.label}: ${ctx.raw} хона (${Math.round(+ctx.raw/allApts.length*100)}%)`
              }
            }
          }
        }
      });
    }

    // 3. Finance breakdown doughnut
    const byCat = Object.entries(
      financeTx.filter(t=>t.type==="expense")
        .reduce((acc,t)=>{ acc[t.category]=(acc[t.category]||0)+t.amountTJS; return acc; },{} as Record<string,number>)
    ).sort((a,b)=>(b[1] as number)-(a[1] as number)).slice(0,5);

    if (finChartRef.current && byCat.length) {
      finChartInst.current?.destroy();
      finChartInst.current = new Chart(finChartRef.current, {
        type: "bar",
        data: {
          labels: byCat.map(([k])=>CAT_LABELS[k]??k),
          datasets: [{
            label:"Харҷ",
            data: byCat.map(([,v])=>v),
            backgroundColor: byCat.map(([k])=>CAT_COLORS[k]??"#ccc"),
            borderRadius: 4,
            borderSkipped: false,
          }]
        },
        options: {
          indexAxis: "y",
          responsive:true, maintainAspectRatio:false,
          plugins: {
            legend:{display:false},
            tooltip:{ callbacks:{ label: ctx=>" "+fmtM(ctx.raw as number) } }
          },
          scales: {
            x:{ ticks:{callback:v=>fmtM(+v),font:{size:10}}, grid:{color:"#f0f0ee"} },
            y:{ ticks:{font:{size:11}}, grid:{display:false} }
          }
        }
      });
    }

    // 4. Production line
    const last8 = [...batches].reverse().slice(0,8);
    if (prodChartRef.current && last8.length) {
      prodChartInst.current?.destroy();
      prodChartInst.current = new Chart(prodChartRef.current, {
        type: "line",
        data: {
          labels: last8.map(b=>b.batchNumber?.slice(-6)||b.date),
          datasets: [{
            label: "Ҳаҷм м³",
            data: last8.map(b=>b.volumeM3),
            borderColor: "#f59e0b",
            backgroundColor: "#fef3c720",
            fill: true,
            tension: 0.4,
            pointRadius: 5,
            pointHoverRadius: 8,
            pointBackgroundColor: last8.map(b=>b.status==="shipped"?"#22c55e":b.status==="done"?"#f59e0b":"#94a3b8"),
            pointBorderColor: "#fff",
            pointBorderWidth: 2,
          }]
        },
        options: {
          responsive:true, maintainAspectRatio:false,
          plugins: {
            legend:{display:false},
            tooltip:{
              callbacks:{
                label: ctx=>`${ctx.raw} м³`,
                afterLabel: ctx => {
                  const b=last8[ctx.dataIndex];
                  return `${b.destination||""} · ${b.status==="shipped"?"✓":b.status==="done"?"Тайёр":"Дар иҷро"}`;
                }
              }
            }
          },
          scales:{
            y:{ticks:{callback:v=>v+"м³",font:{size:10}},grid:{color:"#f0f0ee"}},
            x:{ticks:{font:{size:10}},grid:{display:false}}
          }
        }
      });
    }

    return () => {
      salesChartInst.current?.destroy();
      statusChartInst.current?.destroy();
      finChartInst.current?.destroy();
      prodChartInst.current?.destroy();
    };
  }, [mounted, financeTx.length, batches.length, allApts.length]);

  if (!mounted) return null;
  if (!isLoggedIn || !currentUser) return null;

  // Omor requires explicit access - admin must grant "crm" view or higher
  // Admin always has access; others need at least "view" on crm module
  if (!hasAccess("crm","view")) return (
    <div className="min-h-screen bg-[#f7f7f5] flex flex-col items-center justify-center gap-4">
      <div className="text-4xl">🔒</div>
      <div className="text-[16px] font-semibold">Дастрасӣ маҳдуд</div>
      <div className="text-[13px] text-gray-500 text-center max-w-xs">
        Барои дидани Омор администратор бояд ба шумо иҷозат диҳад.
      </div>
    </div>
  );

  // Show loading while DB loads
  if (_loading) return (
    <div className="min-h-screen bg-[#f7f7f5] flex items-center justify-center">
      <div className="text-center">
        <div className="w-12 h-12 border-4 border-[#1a1a1a] border-t-transparent rounded-full animate-spin mx-auto mb-3"/>
        <div className="text-[13px] text-gray-500">Маълумот бор мешавад...</div>
      </div>
    </div>
  );

  const modules = [
    {key:"crm",icon:"🏢",name:"Фурӯши хонаҳо",color:"#eff6ff",stats:[`${soldApts.length} фурӯхта`,`${resApts.length} брон`,`${freeApts.length} холӣ`],href:"/crm"},
    {key:"production",icon:"🏭",name:"Истеҳсолот",color:"#fff7ed",stats:[`${totalM3.toLocaleString()} м³`,`${batches.length} дархост`,""],href:"/production"},
    {key:"warehouse",icon:"📦",name:"Анбор",color:"#fefce8",stats:[`${stock.length} позиция`,lowStock>0?`⚠️ ${lowStock} кам`:"Меъёр",""],href:"/warehouse"},
    {key:"finance",icon:"💰",name:"Молия",color:"#fdf4ff",stats:[fmtM(totalIncome),"-"+fmtM(totalExpense),fmtM(totalIncome-totalExpense)],href:"/finance"},
    {key:"tasks",icon:"✅",name:"Вазифаҳо",color:"#f0f9ff",stats:[`${tasks.length} умумӣ`,urgentTasks>0?`⚠️ ${urgentTasks} таъхир`:"Ҳама хуб",""],href:"/tasks"},
    {key:"sms",icon:"📱",name:"SMS",color:"#f0fdf4",stats:["Огоҳиҳо","payom.tj",""],href:"/sms"},
  ].filter(m => hasAccess(m.key as any));

  const alerts = [
    ...stock.filter(s=>s.currentQty<s.minQty*0.3).map(s=>({icon:"🔴",text:`${s.name} — ${s.currentQty} ${s.unit} (ниёз ${s.minQty})`,c:"#fef2f2",tc:"#dc2626"})),
    ...tasks.filter(t=>t.status!=="done"&&new Date(t.dueDate)<new Date()).slice(0,2).map(t=>({icon:"🟡",text:`Таъхир: ${t.title}`,c:"#fefce8",tc:"#ca8a04"})),
    ...(salesDebt>0?[{icon:"💰",text:`Қисмпардохти мизоҷон: ${fmtM(salesDebt)}`,c:"#fef2f2",tc:"#dc2626"}]:[]),
    ...(batches.filter(b=>b.status==="done").length>0?[{icon:"🟢",text:`${batches.filter(b=>b.status==="done").length} дархост тайёр`,c:"#f0fdf4",tc:"#16a34a"}]:[]),
  ].slice(0,4);

  return (
    <div className="min-h-screen bg-[#f7f7f5] pb-16 sm:pb-0">
      <Navbar/>
      <div className="max-w-5xl mx-auto px-4 py-5">

        {/* Greeting */}
        <div className="flex items-center justify-between mb-5">
          <div>
            <h1 className="text-[20px] font-semibold">Хуш омадед, {currentUser?.name?.split(" ")[0] ?? ""}!</h1>
            <p className="text-[12px] text-gray-400 mt-0.5">
              {new Date().toLocaleDateString("ru",{weekday:"long",day:"numeric",month:"long"})} · ҶДММ «Бурҷи Бохтар»
            </p>
          </div>
          <div className="flex gap-2">
            <div className="bg-white border border-gray-100 rounded-xl px-4 py-2 text-center">
              <div className="text-[10px] text-gray-400">Лоиҳаҳо</div>
              <div className="text-[18px] font-bold">{activeProjects.length}</div>
            </div>
            <div className="bg-white border border-gray-100 rounded-xl px-4 py-2 text-center">
              <div className="text-[10px] text-gray-400">Хонаҳо</div>
              <div className="text-[18px] font-bold">{allApts.length}</div>
            </div>
          </div>
        </div>

        {/* ── SALES ── */}
        <div className="mb-5">
          <div className="flex items-center gap-2 mb-3">
            <span className="text-[13px] font-semibold">🏢 Фурӯши хонаҳо</span>
            <div className="flex-1 h-px bg-gray-200"/>
            <button onClick={()=>router.push("/crm")} className="text-[11px] text-blue-600 hover:underline">Кушодан →</button>
          </div>
          <div className="grid grid-cols-3 gap-3 mb-3">
            {[
              {lbl:"Пардохта шуд",     val:fmt(salesIncome),    c:"text-green-600", border:"#22c55e"},
              {lbl:"Қисмпардохт",      val:fmt(salesDebt),      c:"text-red-600",   border:"#ef4444"},
              {lbl:"Потенсиал",         val:fmt(salesPotential), c:"text-blue-600",  border:"#3b82f6"},
            ].map(k=>(
              <div key={k.lbl} className="bg-white border border-gray-100 rounded-xl px-4 py-3" style={{borderLeft:`3px solid ${k.border}`}}>
                <div className="text-[11px] text-gray-400 mb-0.5">{k.lbl}</div>
                <div className={`text-[14px] font-semibold ${k.c}`}>{k.val}</div>
              </div>
            ))}
          </div>
          <div className="grid grid-cols-5 gap-3">
            {/* Status donut */}
            <div className="col-span-2 bg-white border border-gray-100 rounded-xl p-3">
              <div className="text-[11px] font-medium text-gray-500 mb-2">Ҳолати хонаҳо</div>
              <div style={{height:180}}>
                <canvas ref={statusChartRef}/>
              </div>
            </div>
            {/* Monthly bar */}
            <div className="col-span-3 bg-white border border-gray-100 rounded-xl p-3">
              <div className="text-[11px] font-medium text-gray-500 mb-2">Даромади 6 моҳ</div>
              <div style={{height:180}}>
                <canvas ref={salesChartRef}/>
              </div>
            </div>
          </div>
          {/* Project progress */}
          <div className="grid grid-cols-5 gap-2 mt-3">
            {activeProjects.slice(0,5).map(p=>{
              const pa=getApts(p.id);
              const s=pa.filter(a=>a.status==="sold").length;
              const pct=pa.length>0?Math.round(s/pa.length*100):0;
              const paid=pa.filter(a=>a.status==="sold").reduce((sum,a)=>{
                return sum+(payments[a.id]??[]).reduce((x,py)=>x+py.sumTJS,0);
              },0);
              return (
                <div key={p.id} className="bg-white border border-gray-100 rounded-xl px-3 py-2 cursor-pointer hover:border-gray-200" onClick={()=>router.push("/crm")}>
                  <div className="flex items-center gap-1 mb-1.5">
                    <span className="text-sm">{p.icon}</span>
                    <span className="text-[10px] font-medium truncate">{p.name}</span>
                  </div>
                  <div className="w-full h-1.5 bg-gray-100 rounded-full overflow-hidden mb-1">
                    <div className="h-full bg-[#1a1a1a] rounded-full" style={{width:`${pct}%`}}/>
                  </div>
                  <div className="flex justify-between text-[9px] text-gray-400">
                    <span>{s}/{pa.length}</span>
                    <span className="font-medium text-[#1a1a1a]">{pct}%</span>
                  </div>
                  <div className="text-[9px] text-green-600 mt-0.5 truncate">{fmtM(paid)}</div>
                </div>
              );
            })}
          </div>
        </div>

        {/* ── PRODUCTION + FINANCE ── */}
        <div className="grid grid-cols-2 gap-4 mb-5">
          <div className="bg-white border border-gray-100 rounded-xl p-4">
            <div className="flex items-center justify-between mb-2">
              <span className="text-[13px] font-semibold">🏭 Истеҳсолот</span>
              <button onClick={()=>router.push("/production")} className="text-[11px] text-blue-600 hover:underline">→</button>
            </div>
            <div className="grid grid-cols-3 gap-2 mb-3">
              {[
                {l:"Дархостҳо", v:batches.length+"", c:""},
                {l:"Истеҳсол",  v:totalM3.toLocaleString()+" м³", c:"text-amber-600"},
                {l:"Фиристода", v:shippedM3.toLocaleString()+" м³", c:"text-green-600"},
              ].map(k=>(
                <div key={k.l} className="bg-gray-50 rounded-lg px-2 py-1.5 text-center">
                  <div className="text-[9px] text-gray-400">{k.l}</div>
                  <div className={`text-[12px] font-semibold mt-0.5 ${k.c}`}>{k.v}</div>
                </div>
              ))}
            </div>
            <div style={{height:120}}>
              <canvas ref={prodChartRef}/>
            </div>
          </div>

          <div className="bg-white border border-gray-100 rounded-xl p-4">
            <div className="flex items-center justify-between mb-2">
              <span className="text-[13px] font-semibold">💰 Молия</span>
              <button onClick={()=>router.push("/finance")} className="text-[11px] text-blue-600 hover:underline">→</button>
            </div>
            <div className="grid grid-cols-3 gap-2 mb-3">
              {[
                ...(hasAccess("finance","view")?[
                {l:"Даромад", v:fmtM(totalIncome),             c:"text-green-600"},
                {l:"Харҷ",   v:fmtM(totalExpense),            c:"text-red-500"},
                {l:"Фоида",  v:fmtM(totalIncome-totalExpense), c:(totalIncome-totalExpense)>=0?"text-blue-600":"text-red-600"},
                ]:[]),
              ].map(k=>(
                <div key={k.l} className="bg-gray-50 rounded-lg px-2 py-1.5 text-center">
                  <div className="text-[9px] text-gray-400">{k.l}</div>
                  <div className={`text-[12px] font-semibold mt-0.5 ${k.c}`}>{k.v}</div>
                </div>
              ))}
            </div>
            <div style={{height:120}}>
              <canvas ref={finChartRef}/>
            </div>
          </div>
        </div>

        {/* ── MODULES + ALERTS + LOG ── */}
        <div className="grid grid-cols-3 gap-4">
          <div className="col-span-2">
            <div className="text-[12px] font-semibold text-gray-500 mb-2">Ҳамаи модулҳо</div>
            <div className="grid grid-cols-3 gap-2">
              {modules.map(m=>(
                <div key={m.key} onClick={()=>router.push(m.href)}
                  className="bg-white border border-gray-100 rounded-xl p-3 cursor-pointer hover:border-gray-200 hover:shadow-sm transition-all">
                  <div className="w-8 h-8 rounded-lg flex items-center justify-center text-base mb-2" style={{background:m.color}}>{m.icon}</div>
                  <div className="text-[12px] font-semibold mb-1">{m.name}</div>
                  {m.stats.filter(Boolean).map((s,i)=>(
                    <div key={i} className="text-[10px] text-gray-500">{s}</div>
                  ))}
                </div>
              ))}
            </div>
          </div>

          <div className="flex flex-col gap-3">
            <div className="bg-white border border-gray-100 rounded-xl p-3">
              <div className="text-[12px] font-semibold mb-2">Огоҳиҳо</div>
              {alerts.length===0&&<div className="text-[11px] text-gray-400 py-1">Огоҳиҳо нест ✓</div>}
              {alerts.map((a,i)=>(
                <div key={i} className="flex items-start gap-1.5 px-2 py-1.5 rounded-lg text-[11px] mb-1 last:mb-0" style={{background:a.c,color:a.tc}}>
                  <span className="flex-shrink-0">{a.icon}</span>
                  <span className="leading-snug">{a.text}</span>
                </div>
              ))}
            </div>

            <div className="bg-white border border-gray-100 rounded-xl p-3 flex-1">
              <div className="flex items-center justify-between mb-2">
                <div className="text-[12px] font-semibold">Охирин амалиётҳо</div>
                <button onClick={()=>router.push("/log")} className="text-[10px] text-gray-400 hover:text-gray-600">Ҳамаро</button>
              </div>
              {logs.slice(0,5).map(l=>(
                <div key={l.id} className="flex gap-2 py-1.5 border-b border-gray-50 last:border-0">
                  <div className="w-1.5 h-1.5 rounded-full mt-1.5 flex-shrink-0" style={{background:l.color}}/>
                  <div className="flex-1 min-w-0">
                    <div className="text-[10px] font-medium truncate">{l.action}</div>
                    <div className="text-[9px] text-gray-400 truncate">{l.detail}</div>
                  </div>
                </div>
              ))}
              {logs.length===0&&<div className="text-[11px] text-gray-400 py-2 text-center">Журнал холӣ</div>}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
