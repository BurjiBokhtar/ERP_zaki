"use client";
import { useEffect, useState, useRef } from "react";
import { useRouter } from "next/navigation";
import NavbarDark from "@/components/layout/NavbarDark";
import { useStore } from "@/lib/store";
import { useAuthStore } from "@/lib/authStore";
import { aptTotalPrice } from "@/lib/utils";
import { Chart, registerables } from "chart.js";
import "../omor.css";

const fmtM = (n: number) => { if(n>=1e6) return (n/1e6).toFixed(2)+" М TJS"; if(n>=1000) return (n/1000).toFixed(1)+" К TJS"; return n.toLocaleString("ru")+" TJS"; };
const fmt  = (n: number) => n.toLocaleString("ru") + " TJS";

export default function OmorNewPage() {
  const router = useRouter();
  const { projects, getApts, payments, financeTx, batches, stock, tasks, logs } = useStore();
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

  const activeProjects = mounted ? projects.filter(p => !p.status || p.status === "active") : [];
  const allApts        = activeProjects.flatMap(p => getApts(p.id));
  const soldApts       = allApts.filter(a => a.status === "sold");
  const resApts        = allApts.filter(a => a.status === "res");
  const freeApts       = allApts.filter(a => a.status === "free");

  const salesIncome    = soldApts.reduce((s,a)=>s+(payments[a.id]??[]).reduce((x,p)=>x+p.sumTJS,0),0);
  const salesDebt      = soldApts.reduce((s,a)=>{ const t=aptTotalPrice(a.area,a.pricePerSqm); const p=(payments[a.id]??[]).reduce((x,py)=>x+py.sumTJS,0); return s+Math.max(0,t-p); },0);
  const salesPotential = freeApts.reduce((s,a)=>s+aptTotalPrice(a.area,a.pricePerSqm),0);

  const totalIncome  = financeTx.filter(t=>t.type==="income").reduce((a,t)=>a+t.amountTJS,0);
  const totalExpense = financeTx.filter(t=>t.type==="expense").reduce((a,t)=>a+t.amountTJS,0);
  const totalM3      = batches.reduce((a,b)=>a+b.volumeM3,0);
  const shippedM3    = batches.filter(b=>b.status==="shipped").reduce((a,b)=>a+b.volumeM3,0);
  const lowStock     = stock.filter(s=>s.currentQty<s.minQty*0.5).length;
  const urgentTasks  = tasks.filter(t=>t.status!=="done"&&(t.priority==="urgent"||new Date(t.dueDate)<new Date())).length;

  const getMonthlyData = () => {
    const months = [];
    for (let i=5; i>=0; i--) {
      const d = new Date(); d.setMonth(d.getMonth()-i);
      const key = d.toISOString().slice(0,7);
      const label = d.toLocaleDateString("ru",{month:"short"});
      const income = financeTx.filter(t=>t.type==="income"&&(t.date?.startsWith(key)||false)).reduce((a,t)=>a+t.amountTJS,0);
      months.push({ label, income });
    }
    return months;
  };

  const CAT_COLORS: Record<string,string> = { sales:"#25C26E",production:"#f59e0b",materials:"#3b82f6",salaries:"#8b5cf6",transport:"#f97316",admin:"#94a3b8",other:"#d1d5db" };
  const CAT_LABELS: Record<string,string> = { sales:"Фурӯш",production:"Истеҳсолот",materials:"Ашёи хом",salaries:"Маош",transport:"Нақлиёт",admin:"Идора",other:"Дигар" };

  useEffect(() => {
    if (!mounted) return;
    const monthly = getMonthlyData();

    if (salesChartRef.current) {
      salesChartInst.current?.destroy();
      salesChartInst.current = new Chart(salesChartRef.current, {
        type: "bar",
        data: { labels: monthly.map(m=>m.label), datasets: [{ label:"Даромад", data:monthly.map(m=>m.income), backgroundColor:"rgba(37,194,110,.8)", borderRadius:6, borderSkipped:false }] },
        options: { responsive:true, maintainAspectRatio:false,
          plugins:{ legend:{display:false}, tooltip:{callbacks:{label:ctx=>" "+fmtM(ctx.raw as number)}} },
          scales:{ y:{ticks:{callback:v=>fmtM(+v),font:{size:10}},grid:{color:"rgba(0,0,0,.04)"}}, x:{ticks:{font:{size:11}},grid:{display:false}} }
        }
      });
    }

    if (statusChartRef.current) {
      statusChartInst.current?.destroy();
      statusChartInst.current = new Chart(statusChartRef.current, {
        type: "doughnut",
        data: { labels:["Фурӯхта","Брон","Холӣ"], datasets:[{ data:[soldApts.length,resApts.length,freeApts.length], backgroundColor:["#ef4444","#f59e0b","#25C26E"], borderWidth:3, borderColor:"#fff", hoverOffset:8 }] },
        options: { responsive:true, maintainAspectRatio:false, cutout:"62%",
          plugins:{ legend:{position:"bottom",labels:{font:{size:11},padding:12,usePointStyle:true}},
            tooltip:{callbacks:{label:ctx=>` ${ctx.label}: ${ctx.raw} хона (${allApts.length?Math.round(+ctx.raw/allApts.length*100):0}%)`}}
          }
        }
      });
    }

    const byCat = Object.entries(
      financeTx.filter(t=>t.type==="expense").reduce((acc,t)=>{ acc[t.category]=(acc[t.category]||0)+t.amountTJS; return acc; },{} as Record<string,number>)
    ).sort((a,b)=>(b[1] as number)-(a[1] as number)).slice(0,5);
    if (finChartRef.current && byCat.length) {
      finChartInst.current?.destroy();
      finChartInst.current = new Chart(finChartRef.current, {
        type:"bar",
        data:{ labels:byCat.map(([k])=>CAT_LABELS[k]??k), datasets:[{ label:"Харҷ", data:byCat.map(([,v])=>v), backgroundColor:byCat.map(([k])=>CAT_COLORS[k]??"#ccc"), borderRadius:4, borderSkipped:false }] },
        options:{ indexAxis:"y", responsive:true, maintainAspectRatio:false,
          plugins:{legend:{display:false},tooltip:{callbacks:{label:ctx=>" "+fmtM(ctx.raw as number)}}},
          scales:{ x:{ticks:{callback:v=>fmtM(+v),font:{size:10}},grid:{color:"rgba(0,0,0,.04)"}}, y:{ticks:{font:{size:11}},grid:{display:false}} }
        }
      });
    }

    const last8 = [...batches].reverse().slice(0,8);
    if (prodChartRef.current && last8.length) {
      prodChartInst.current?.destroy();
      prodChartInst.current = new Chart(prodChartRef.current, {
        type:"line",
        data:{ labels:last8.map(b=>b.batchNumber?.slice(-6)||b.date), datasets:[{
          label:"Ҳаҷм м³", data:last8.map(b=>b.volumeM3),
          borderColor:"#f59e0b", backgroundColor:"rgba(245,158,11,.08)", fill:true, tension:0.4,
          pointRadius:5, pointHoverRadius:8,
          pointBackgroundColor:last8.map(b=>b.status==="shipped"?"#25C26E":b.status==="done"?"#f59e0b":"#94a3b8"),
          pointBorderColor:"#fff", pointBorderWidth:2
        }]},
        options:{ responsive:true, maintainAspectRatio:false,
          plugins:{legend:{display:false},tooltip:{callbacks:{
            label:ctx=>`${ctx.raw} м³`,
            afterLabel:ctx=>{ const b=last8[ctx.dataIndex]; return `${b.destination||""} · ${b.status==="shipped"?"✓":b.status==="done"?"Тайёр":"Дар иҷро"}`; }
          }}},
          scales:{ y:{ticks:{callback:v=>v+"м³",font:{size:10}},grid:{color:"rgba(0,0,0,.04)"}}, x:{ticks:{font:{size:10}},grid:{display:false}} }
        }
      });
    }

    return () => { salesChartInst.current?.destroy(); statusChartInst.current?.destroy(); finChartInst.current?.destroy(); prodChartInst.current?.destroy(); };
  }, [mounted, financeTx.length, batches.length, allApts.length]);

  if (!mounted) return null;
  if (!isLoggedIn || !currentUser) return null;

  if (!hasAccess("crm","view")) return (
    <div className="min-h-screen flex flex-col items-center justify-center gap-4" style={{ background:"#0f172a" }}>
      <div className="w-14 h-14 rounded-2xl flex items-center justify-center text-2xl" style={{ background:"rgba(255,255,255,.05)" }}>🔒</div>
      <div className="text-[16px] font-semibold text-white">Дастрасӣ маҳдуд</div>
      <div className="text-[13px] text-center max-w-xs" style={{ color:"rgba(255,255,255,.4)" }}>Барои дидани Омор администратор бояд ба шумо иҷозат диҳад.</div>
    </div>
  );

  const modules = [
    {key:"crm",      icon:"🏢", name:"Фурӯши хонаҳо", color:"#eff6ff", stats:[`${soldApts.length} фурӯхта`,`${resApts.length} брон`,`${freeApts.length} холӣ`],            href:"/crm"},
    {key:"production",icon:"🏭",name:"Истеҳсолот",     color:"#fff7ed", stats:[`${totalM3.toLocaleString()} м³`,`${batches.length} дархост`,""],                             href:"/production"},
    {key:"warehouse", icon:"📦",name:"Анбор",           color:"#fefce8", stats:[`${stock.length} позиция`,lowStock>0?`⚠️ ${lowStock} кам`:"Меъёр",""],                       href:"/warehouse"},
    {key:"finance",   icon:"💰",name:"Молия",           color:"#fdf4ff", stats:[fmtM(totalIncome),"-"+fmtM(totalExpense),fmtM(totalIncome-totalExpense)],                    href:"/finance"},
    {key:"tasks",     icon:"✅",name:"Вазифаҳо",        color:"#f0f9ff", stats:[`${tasks.length} умумӣ`,urgentTasks>0?`⚠️ ${urgentTasks} таъхир`:"Ҳама хуб",""],            href:"/tasks"},
    {key:"sms",       icon:"📱",name:"SMS",             color:"#f0fdf4", stats:["Огоҳиҳо","payom.tj",""],                                                                     href:"/sms"},
  ].filter(m => hasAccess(m.key as any));

  const alerts = [
    ...stock.filter(s=>s.currentQty<s.minQty*0.3).map(s=>({icon:"🔴",text:`${s.name} — ${s.currentQty} ${s.unit} (ниёз ${s.minQty})`,c:"#fef2f2",tc:"#dc2626"})),
    ...tasks.filter(t=>t.status!=="done"&&new Date(t.dueDate)<new Date()).slice(0,2).map(t=>({icon:"🟡",text:`Таъхир: ${t.title}`,c:"#fefce8",tc:"#ca8a04"})),
    ...(salesDebt>0?[{icon:"💰",text:`Қисмпардохти мизоҷон: ${fmtM(salesDebt)}`,c:"#fef2f2",tc:"#dc2626"}]:[]),
    ...(batches.filter(b=>b.status==="done").length>0?[{icon:"🟢",text:`${batches.filter(b=>b.status==="done").length} дархост тайёр`,c:"#f0fdf4",tc:"#16a34a"}]:[]),
  ].slice(0,4);

  return (
    <div className="omor-root">
      {/* Фоновые орбы */}
      <div style={{ position:"fixed",inset:0,pointerEvents:"none",overflow:"hidden",zIndex:0 }}>
        <div className="omor-orb omor-orb-1" />
        <div className="omor-orb omor-orb-2" />
      </div>

      <NavbarDark />

      <div style={{ position:"relative", zIndex:1, maxWidth:1152, margin:"0 auto", padding:"24px 16px" }}>

        {/* ── ПРИВЕТСТВИЕ ── */}
        <div className="omor-fade" style={{ display:"flex", alignItems:"flex-start", justifyContent:"space-between", marginBottom:32, gap:16, flexWrap:"wrap" }}>
          <div>
            <div className="omor-pill" style={{ marginBottom:12 }}>
              <span style={{ width:6,height:6,borderRadius:"50%",background:"#25C26E",animation:"pulse 2s infinite",display:"inline-block" }}/>
              ҶДММ «Бурҷи Бохтар»
            </div>
            <h1 style={{ fontSize:"clamp(22px,3vw,30px)", fontWeight:900, color:"#0f172a", lineHeight:1.2, margin:0 }}>
              Хуш омадед, {currentUser?.name?.split(" ")[0]}!
            </h1>
            <p style={{ fontSize:13, color:"#64748b", marginTop:4 }}>
              {new Date().toLocaleDateString("ru",{weekday:"long",day:"numeric",month:"long",year:"numeric"})}
            </p>
          </div>
          <div style={{ display:"flex", gap:12 }}>
            {[{l:"Лоиҳаҳо",v:activeProjects.length,c:"#25C26E"},{l:"Хонаҳо",v:allApts.length,c:"#3b82f6"}].map(k=>(
              <div key={k.l} className="omor-card" style={{ padding:"12px 20px", textAlign:"center" }}>
                <div style={{ fontSize:10, color:"#94a3b8", textTransform:"uppercase", letterSpacing:1, marginBottom:4 }}>{k.l}</div>
                <div style={{ fontSize:26, fontWeight:900, color:k.c }}>{k.v}</div>
              </div>
            ))}
          </div>
        </div>

        {/* ── ФУРӮШИ ХОНАҲО ── */}
        <div className="omor-fade-1" style={{ marginBottom:24 }}>
          <div style={{ display:"flex", alignItems:"center", gap:12, marginBottom:16 }}>
            <span className="omor-pill">🏢 Фурӯши хонаҳо</span>
            <div style={{ flex:1, height:1, background:"#e2e8f0" }}/>
            <button onClick={()=>router.push("/crm")} style={{ fontSize:11, color:"#25C26E", fontWeight:600, background:"none", border:"none", cursor:"pointer" }}>Кушодан →</button>
          </div>

          {/* KPI */}
          <div style={{ display:"grid", gridTemplateColumns:"repeat(3,1fr)", gap:12, marginBottom:16 }}>
            {[
              {lbl:"Пардохта шуд", val:fmt(salesIncome),    c:"#22c55e"},
              {lbl:"Қисмпардохт",  val:fmt(salesDebt),      c:"#ef4444"},
              {lbl:"Потенсиал",    val:fmt(salesPotential), c:"#3b82f6"},
            ].map(k=>(
              <div key={k.lbl} className="omor-stat" style={{"--omor-c":k.c} as any}>
                <div style={{ fontSize:11, color:"#94a3b8", marginBottom:4 }}>{k.lbl}</div>
                <div style={{ fontSize:15, fontWeight:700, color:k.c }}>{k.val}</div>
              </div>
            ))}
          </div>

          {/* Charts row */}
          <div style={{ display:"grid", gridTemplateColumns:"2fr 3fr", gap:16 }}>
            <div className="omor-card" style={{ padding:16 }}>
              <div style={{ fontSize:10, fontWeight:700, color:"#94a3b8", textTransform:"uppercase", letterSpacing:2, marginBottom:12 }}>Ҳолати хонаҳо</div>
              <div style={{ height:180 }}><canvas ref={statusChartRef}/></div>
            </div>
            <div className="omor-card" style={{ padding:16 }}>
              <div style={{ fontSize:10, fontWeight:700, color:"#94a3b8", textTransform:"uppercase", letterSpacing:2, marginBottom:12 }}>Даромади 6 моҳ</div>
              <div style={{ height:180 }}><canvas ref={salesChartRef}/></div>
            </div>
          </div>

          {/* Project progress */}
          {activeProjects.length > 0 && (
            <div style={{ display:"grid", gridTemplateColumns:`repeat(${Math.min(activeProjects.length,5)},1fr)`, gap:12, marginTop:16 }}>
              {activeProjects.slice(0,5).map(p=>{
                const pa=getApts(p.id);
                const s=pa.filter(a=>a.status==="sold").length;
                const pct=pa.length>0?Math.round(s/pa.length*100):0;
                const paid=pa.filter(a=>a.status==="sold").reduce((sum,a)=>sum+(payments[a.id]??[]).reduce((x,py)=>x+py.sumTJS,0),0);
                return (
                  <div key={p.id} className="omor-card" style={{ padding:"10px 12px", cursor:"pointer" }} onClick={()=>router.push("/crm")}>
                    <div style={{ display:"flex", alignItems:"center", gap:6, marginBottom:8 }}>
                      <span style={{ fontSize:14 }}>{p.icon}</span>
                      <span style={{ fontSize:10, fontWeight:600, color:"#334155", overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap" }}>{p.name}</span>
                    </div>
                    <div style={{ height:6, borderRadius:3, overflow:"hidden", background:"#e2e8f0", marginBottom:6 }}>
                      <div style={{ height:"100%", width:`${pct}%`, borderRadius:3, background:"#25C26E", transition:"width .4s" }}/>
                    </div>
                    <div style={{ display:"flex", justifyContent:"space-between", fontSize:9, color:"#94a3b8" }}>
                      <span>{s}/{pa.length}</span>
                      <span style={{ fontWeight:700, color:"#25C26E" }}>{pct}%</span>
                    </div>
                    <div style={{ fontSize:9, color:"#16a34a", marginTop:2, overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap" }}>{fmtM(paid)}</div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* ── ИСТЕҲСОЛОТ + МОЛИЯ ── */}
        <div className="omor-fade-2" style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:16, marginBottom:24 }}>
          <div className="omor-card" style={{ padding:20 }}>
            <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between", marginBottom:12 }}>
              <span className="omor-pill" style={{ background:"rgba(245,158,11,.1)", borderColor:"rgba(245,158,11,.25)", color:"#92400e" }}>🏭 Истеҳсолот</span>
              <button onClick={()=>router.push("/production")} style={{ fontSize:11, color:"#94a3b8", background:"none", border:"none", cursor:"pointer" }}>→</button>
            </div>
            <div style={{ display:"grid", gridTemplateColumns:"repeat(3,1fr)", gap:8, marginBottom:12 }}>
              {[{l:"Дархостҳо",v:batches.length+"",c:"#0f172a"},{l:"Истеҳсол",v:totalM3.toLocaleString()+" м³",c:"#d97706"},{l:"Фиристода",v:shippedM3.toLocaleString()+" м³",c:"#16a34a"}].map(k=>(
                <div key={k.l} style={{ background:"#f8fafc", borderRadius:10, padding:"8px 6px", textAlign:"center" }}>
                  <div style={{ fontSize:9, color:"#94a3b8", marginBottom:2 }}>{k.l}</div>
                  <div style={{ fontSize:12, fontWeight:700, color:k.c }}>{k.v}</div>
                </div>
              ))}
            </div>
            <div style={{ height:120 }}><canvas ref={prodChartRef}/></div>
          </div>

          <div className="omor-card" style={{ padding:20 }}>
            <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between", marginBottom:12 }}>
              <span className="omor-pill" style={{ background:"rgba(139,92,246,.1)", borderColor:"rgba(139,92,246,.25)", color:"#4c1d95" }}>💰 Молия</span>
              <button onClick={()=>router.push("/finance")} style={{ fontSize:11, color:"#94a3b8", background:"none", border:"none", cursor:"pointer" }}>→</button>
            </div>
            {hasAccess("finance","view") && (
              <div style={{ display:"grid", gridTemplateColumns:"repeat(3,1fr)", gap:8, marginBottom:12 }}>
                {[{l:"Даромад",v:fmtM(totalIncome),c:"#16a34a"},{l:"Харҷ",v:fmtM(totalExpense),c:"#ef4444"},{l:"Фоида",v:fmtM(totalIncome-totalExpense),c:(totalIncome-totalExpense)>=0?"#2563eb":"#ef4444"}].map(k=>(
                  <div key={k.l} style={{ background:"#f8fafc", borderRadius:10, padding:"8px 6px", textAlign:"center" }}>
                    <div style={{ fontSize:9, color:"#94a3b8", marginBottom:2 }}>{k.l}</div>
                    <div style={{ fontSize:12, fontWeight:700, color:k.c }}>{k.v}</div>
                  </div>
                ))}
              </div>
            )}
            <div style={{ height:120 }}><canvas ref={finChartRef}/></div>
          </div>
        </div>

        {/* ── МОДУЛҲО + ОГОҲИҲО ── */}
        <div className="omor-fade-3" style={{ display:"grid", gridTemplateColumns:"2fr 1fr", gap:16 }}>
          <div>
            <div className="omor-pill" style={{ marginBottom:12 }}>Ҳамаи модулҳо</div>
            <div style={{ display:"grid", gridTemplateColumns:"repeat(3,1fr)", gap:12 }}>
              {modules.map(m=>(
                <div key={m.key} className="omor-module" onClick={()=>router.push(m.href)}>
                  <div className="omor-module-icon" style={{ width:40,height:40,borderRadius:12,display:"flex",alignItems:"center",justifyContent:"center",fontSize:20,marginBottom:12,background:m.color }}>
                    {m.icon}
                  </div>
                  <div style={{ fontSize:12, fontWeight:700, color:"#0f172a", marginBottom:6 }}>{m.name}</div>
                  {m.stats.filter(Boolean).map((s,i)=>(
                    <div key={i} style={{ fontSize:10, color:"#94a3b8" }}>{s}</div>
                  ))}
                </div>
              ))}
            </div>
          </div>

          <div style={{ display:"flex", flexDirection:"column", gap:16 }}>
            {/* Alerts */}
            <div className="omor-card" style={{ padding:16 }}>
              <div className="omor-pill" style={{ marginBottom:12 }}>Огоҳиҳо</div>
              {alerts.length===0 ? (
                <div style={{ display:"flex", alignItems:"center", gap:6, fontSize:11, color:"#16a34a", background:"#f0fdf4", borderRadius:10, padding:"8px 12px" }}>
                  <span>✓</span> Ҳама хуб аст
                </div>
              ) : alerts.map((a,i)=>(
                <div key={i} style={{ display:"flex", alignItems:"flex-start", gap:6, padding:"7px 10px", borderRadius:10, fontSize:11, marginBottom:6, background:a.c, color:a.tc }}>
                  <span style={{ flexShrink:0 }}>{a.icon}</span>
                  <span style={{ lineHeight:1.4 }}>{a.text}</span>
                </div>
              ))}
            </div>

            {/* Log */}
            <div className="omor-card" style={{ padding:16, flex:1 }}>
              <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between", marginBottom:12 }}>
                <div className="omor-pill">Охирин амалиёт</div>
                <button onClick={()=>router.push("/log")} style={{ fontSize:10, color:"#94a3b8", background:"none", border:"none", cursor:"pointer" }}>Ҳама →</button>
              </div>
              {logs.length===0 ? (
                <div style={{ fontSize:11, color:"#94a3b8", textAlign:"center", padding:"12px 0" }}>Журнал холӣ</div>
              ) : logs.slice(0,5).map(l=>(
                <div key={l.id} style={{ display:"flex", gap:10, padding:"7px 0", borderBottom:"1px solid #f1f5f9" }}>
                  <div style={{ width:8,height:8,borderRadius:"50%",background:l.color,flexShrink:0,marginTop:4,outline:"2px solid #fff" }}/>
                  <div style={{ flex:1, minWidth:0 }}>
                    <div style={{ fontSize:10, fontWeight:600, color:"#334155", overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap" }}>{l.action}</div>
                    <div style={{ fontSize:9, color:"#94a3b8", overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap" }}>{l.detail}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

      </div>
    </div>
  );
}
