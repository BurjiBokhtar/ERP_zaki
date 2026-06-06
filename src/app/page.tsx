"use client";
import { useEffect, useState, useRef, useCallback, useMemo } from "react";
import { useRouter } from "next/navigation";
import Navbar from "@/components/layout/Navbar";
import { useStore } from "@/lib/store";
import { useLangStore } from "@/lib/langStore";
import { t as tr } from "@/lib/i18n";
import { useAuthStore } from "@/lib/authStore";
import { aptTotalPrice } from "@/lib/utils";
import { Chart, registerables } from "chart.js";

/* ─── Formatters ─────────────────────────── */
const fmtM   = (n: number) => { const a=Math.abs(n),s=n<0?"−":""; if(a>=1e6)return s+(a/1e6).toFixed(2)+" М TJS"; if(a>=1e3)return s+(a/1e3).toFixed(1)+" К TJS"; return s+a.toLocaleString("ru")+" TJS"; };
const fmtU   = (n: number) => { const a=Math.abs(n),s=n<0?"−$":"$"; if(a>=1e6)return s+(a/1e6).toFixed(2)+"М"; if(a>=1e3)return s+(a/1e3).toFixed(1)+"К"; return s+Math.round(a).toLocaleString("ru"); };
const fmtN   = (n: number) => Math.round(n).toLocaleString("ru");
// Magnitude without currency label — shown when currency is displayed as a group header
const fmtVal = (n: number) => { const a=Math.abs(n),s=n<0?"−":""; if(a>=1e6)return s+(a/1e6).toFixed(2)+" М"; if(a>=1e3)return s+(a/1e3).toFixed(1)+" К"; return s+Math.round(a).toLocaleString("ru"); };

/* ─── Animated counter hook ─────────────── */
function useCountUp(target: number, duration = 1100, active = true) {
  const [val, setVal] = useState(0);
  useEffect(() => {
    if (!active) return; // stay at 0 until triggered
    if (target === 0) { setVal(0); return; }
    let start: number | null = null;
    const abs = Math.abs(target);
    const step = (ts: number) => {
      if (!start) start = ts;
      const p = Math.min((ts - start) / duration, 1);
      const eased = 1 - Math.pow(1 - p, 3);
      setVal(Math.round(eased * abs) * Math.sign(target));
      if (p < 1) requestAnimationFrame(step);
      else setVal(target);
    };
    requestAnimationFrame(step);
  }, [target, active]);
  return val;
}

/* ─── Animated number component ─────────── */
function AnimNum({ n, fmt = fmtM, delay = 0 }: { n: number; fmt?: (n: number) => string; delay?: number }) {
  const [active, setActive] = useState(false);
  useEffect(() => { const t = setTimeout(() => setActive(true), delay * 1000); return () => clearTimeout(t); }, [delay]);
  const v = useCountUp(n, 1100, active);
  return <span style={{ display:"inline-block", opacity:active?1:0, transition:"opacity .2s", animation:active?`mn-fade .5s ease both`:"none" }}>{fmt(v)}</span>;
}

/* ─── PDF export ─────────────────────────── */
function exportPDFReport(title: string, rows: string[][], headers: string[]) {
  const w = window.open("", "_blank")!;
  const now = new Date().toLocaleString("ru");
  w.document.write(`<!DOCTYPE html><html><head><meta charset="UTF-8">
    <style>
      body{font-family:Arial,sans-serif;padding:24px;color:#1a1a1a}
      h2{font-size:18px;margin-bottom:4px}
      .meta{font-size:11px;color:#888;margin-bottom:16px}
      table{width:100%;border-collapse:collapse;font-size:12px}
      th{background:#0f172a;color:#fff;padding:8px 10px;text-align:left;font-size:11px}
      td{padding:7px 10px;border-bottom:1px solid #e2e8f0}
      tr:nth-child(even)td{background:#f8fafc}
      @media print{button{display:none}}
    </style></head><body>
    <h2>${title}</h2>
    <div class="meta">Экспорт: ${now} · ҶДММ «Бурҷи Бохтар»</div>
    <button onclick="window.print()" style="padding:6px 16px;background:#0f172a;color:#fff;border:none;border-radius:8px;cursor:pointer;margin-bottom:12px;font-size:12px">🖨 Чоп кардан</button>
    <table><thead><tr>${headers.map(h => `<th>${h}</th>`).join("")}</tr></thead>
    <tbody>${rows.map(r => `<tr>${r.map(c => `<td>${c}</td>`).join("")}</tr>`).join("")}</tbody></table>
    </body></html>`);
  w.document.close();
}

/* ─── XLSX export (simple CSV) ──────────── */
function exportXLSXReport(title: string, rows: string[][], headers: string[]) {
  const BOM = "﻿";
  const csv = BOM + [headers, ...rows].map(r => r.map(c => `"${String(c).replace(/"/g, '""')}"`).join(",")).join("\n");
  const a = document.createElement("a");
  a.href = "data:text/csv;charset=utf-8," + encodeURIComponent(csv);
  a.download = `${title}_${new Date().toISOString().slice(0,10)}.csv`;
  a.click();
}

/* ─── Export buttons component ──────────── */
function ExportRow({ getRows }: { getRows: () => { title: string; rows: string[][]; headers: string[] } }) {
  return (
    <div style={{ display: "flex", gap: 6, marginLeft: "auto" }}>
      <button onClick={() => { const d = getRows(); exportPDFReport(d.title, d.rows, d.headers); }}
        style={{ display:"flex",alignItems:"center",gap:4,padding:"5px 11px",borderRadius:8,background:"#fef2f2",border:"1px solid #fecaca",color:"#dc2626",fontSize:10,fontWeight:700,cursor:"pointer",transition:"all .15s" }}
        onMouseOver={e=>(e.currentTarget.style.background="#fee2e2")} onMouseOut={e=>(e.currentTarget.style.background="#fef2f2")}>
        🖨 PDF
      </button>
      <button onClick={() => { const d = getRows(); exportXLSXReport(d.title, d.rows, d.headers); }}
        style={{ display:"flex",alignItems:"center",gap:4,padding:"5px 11px",borderRadius:8,background:"#f0fdf4",border:"1px solid #bbf7d0",color:"#16a34a",fontSize:10,fontWeight:700,cursor:"pointer",transition:"all .15s" }}
        onMouseOver={e=>(e.currentTarget.style.background="#dcfce7")} onMouseOut={e=>(e.currentTarget.style.background="#f0fdf4")}>
        📊 XLSX
      </button>
    </div>
  );
}

/* ─── Animated action button ─────────────── */
function ActionBtn({ icon, label, color, bg, onClick, pulse = false }: {
  icon: string; label: string; color: string; bg: string; onClick: () => void; pulse?: boolean;
}) {
  const [pressed, setPressed] = useState(false);
  return (
    <button
      onClick={() => { setPressed(true); setTimeout(() => setPressed(false), 300); onClick(); }}
      style={{
        display: "flex", alignItems: "center", gap: 10, padding: "14px 20px",
        background: bg, border: "none", borderRadius: 18, cursor: "pointer",
        fontFamily: "inherit", transition: "transform .18s, box-shadow .18s",
        boxShadow: `0 6px 24px ${color}40`,
        transform: pressed ? "scale(.95)" : "scale(1)",
        animation: pulse ? "btn-pulse 2.5s ease-in-out infinite" : "none",
        position: "relative", overflow: "hidden",
      }}
      onMouseOver={e => { e.currentTarget.style.transform = "translateY(-3px) scale(1.02)"; e.currentTarget.style.boxShadow = `0 10px 32px ${color}55`; }}
      onMouseOut={e => { e.currentTarget.style.transform = pressed ? "scale(.95)" : ""; e.currentTarget.style.boxShadow = `0 6px 24px ${color}40`; }}
    >
      {/* shimmer sweep */}
      <div style={{ position:"absolute",inset:0,background:"linear-gradient(105deg,transparent 40%,rgba(255,255,255,.25) 50%,transparent 60%)", backgroundSize:"200% 100%", animation:"btn-shimmer 2.2s ease-in-out infinite", pointerEvents:"none" }}/>
      <div style={{ width:44,height:44,borderRadius:14,background:"rgba(255,255,255,.22)",display:"flex",alignItems:"center",justifyContent:"center",fontSize:22,flexShrink:0,position:"relative",zIndex:1 }}>
        {icon}
      </div>
      <div style={{ textAlign:"left", position:"relative", zIndex:1 }}>
        <div style={{ fontSize:10,color:"rgba(255,255,255,.65)",fontWeight:600,textTransform:"uppercase",letterSpacing:1,marginBottom:2 }}>{label.split(" ")[0]}</div>
        <div style={{ fontSize:15,fontWeight:800,color:"#fff",lineHeight:1.1 }}>{label.split(" ").slice(1).join(" ")}</div>
      </div>
    </button>
  );
}

/* ─── Chart helpers ─────────────────────── */
const CT = {
  tooltip: { backgroundColor:"rgba(15,23,42,.92)",titleColor:"#fff",bodyColor:"rgba(255,255,255,.7)",borderColor:"rgba(255,255,255,.08)",borderWidth:1,padding:10,cornerRadius:8 },
  ticks: { color:"#94a3b8",font:{family:"Inter, sans-serif",size:10} },
  grid: { color:"rgba(0,0,0,.045)" },
  anim: { duration:900,easing:"easeInOutQuart" as const },
};
const makeGrad = (canvas: HTMLCanvasElement, r: number, g: number, b: number, a0=0.4, a1=0.02) => {
  const ctx = canvas.getContext("2d")!;
  const gr = ctx.createLinearGradient(0,0,0,320);
  gr.addColorStop(0,`rgba(${r},${g},${b},${a0})`);
  gr.addColorStop(1,`rgba(${r},${g},${b},${a1})`);
  return gr;
};

/* ─── LiveTile — animated stat tile at file level (no hooks in map) ── */
function LiveTile({ label, value, color, delay = 0, fmt = fmtM }:
  { label: string; value: number; color: string; delay?: number; fmt?: (n:number)=>string }) {
  const [on, setOn] = useState(false);
  useEffect(() => { const t = setTimeout(() => setOn(true), delay * 1000 + 150); return () => clearTimeout(t); }, [delay]);
  const cv = useCountUp(value, 800, on);
  return (
    <div style={{ background:"#fff", borderRadius:10, padding:"10px 8px", textAlign:"center", border:"1px solid rgba(0,0,0,.06)", transition:"transform .2s" }}
      onMouseOver={e=>(e.currentTarget.style.transform="scale(1.04)")}
      onMouseOut={e=>(e.currentTarget.style.transform="")}>
      <div style={{ fontSize:9, color:"#94a3b8", marginBottom:4, fontWeight:700, textTransform:"uppercase", letterSpacing:1 }}>{label}</div>
      <div style={{ fontSize:13, fontWeight:800, color }}>{fmt(cv)}</div>
    </div>
  );
}

/* ─── LiveBigNum — big animated number tile ── */
function LiveBigNum({ label, value, color, icon, delay = 0, unit="" }:
  { label: string; value: number; color: string; icon: string; delay?: number; unit?: string }) {
  const [on, setOn] = useState(false);
  useEffect(() => { const t = setTimeout(() => setOn(true), delay * 1000 + 100); return () => clearTimeout(t); }, [delay]);
  const cv = useCountUp(value, 700, on);
  return (
    <div style={{ background:"#f8fafc", borderRadius:12, padding:"14px 10px", textAlign:"center", border:"1px solid #e2e8f0", transition:"all .2s" }}
      onMouseOver={e=>{e.currentTarget.style.background="#fff";e.currentTarget.style.boxShadow="0 4px 12px rgba(0,0,0,.07)";}}
      onMouseOut={e=>{e.currentTarget.style.background="#f8fafc";e.currentTarget.style.boxShadow="";}}>
      <div style={{ fontSize:9, color:"#94a3b8", marginBottom:4, fontWeight:600, textTransform:"uppercase", letterSpacing:1 }}>{label}</div>
      <div style={{ fontSize:18, fontWeight:800, color }}>{fmtN(cv)}{unit}</div>
    </div>
  );
}

/* ─── LiveCounter — small task counter tile ── */
function LiveCounter({ label, value, color, delay = 0 }:
  { label: string; value: number; color: string; delay?: number }) {
  const [on, setOn] = useState(false);
  useEffect(() => { const t = setTimeout(() => setOn(true), delay * 1000 + 100); return () => clearTimeout(t); }, [delay]);
  const cv = useCountUp(value, 600, on);
  return (
    <div style={{ background:"#f8fafc", borderRadius:12, padding:"12px 8px", textAlign:"center", border:"1px solid #e2e8f0", transition:"transform .18s" }}
      onMouseOver={e=>(e.currentTarget.style.transform="scale(1.05)")}
      onMouseOut={e=>(e.currentTarget.style.transform="")}>
      <div style={{ fontSize:9, color:"#94a3b8", marginBottom:3, fontWeight:600, textTransform:"uppercase", letterSpacing:1 }}>{label}</div>
      <div style={{ fontSize:24, fontWeight:900, color }}>{cv}</div>
    </div>
  );
}

/* ─── WarehouseRow ── */
function WarehouseRow({ label, value, icon, color, delay=0 }:
  { label:string; value:number; icon:string; color:string; delay?:number }) {
  const [on, setOn] = useState(false);
  useEffect(() => { const t = setTimeout(() => setOn(true), delay*1000+100); return () => clearTimeout(t); }, [delay]);
  const cv = useCountUp(value, 600, on);
  return (
    <div style={{display:"flex",alignItems:"center",gap:12,background:"#f8fafc",borderRadius:12,padding:"12px 14px",border:"1px solid #e2e8f0",transition:"all .2s"}}
      onMouseOver={e=>{e.currentTarget.style.background="#fff";e.currentTarget.style.boxShadow="0 4px 12px rgba(0,0,0,.06)";}}
      onMouseOut={e=>{e.currentTarget.style.background="#f8fafc";e.currentTarget.style.boxShadow="";}}>
      <span style={{fontSize:22}}>{icon}</span>
      <div>
        <div style={{fontSize:9,color:"#94a3b8",fontWeight:600,textTransform:"uppercase",letterSpacing:1,marginBottom:2}}>{label}</div>
        <div style={{fontSize:18,fontWeight:800,color}}>{cv}</div>
      </div>
    </div>
  );
}

/* ═══════════════════════════════════════════
   PAGE
═══════════════════════════════════════════ */
export default function OmorPage() {
  const router = useRouter();
  const nav = useCallback((h: string) => router.push(h), [router]);

  const { projects, getApts, payments, financeTx, batches, stock, tasks, logs, usdRate } = useStore();
  const { currentUser, hasAccess, isLoggedIn } = useAuthStore();
  const { lang } = useLangStore();
  const T = (k: string) => tr(k, lang);
  const [mounted, setMounted] = useState(false);

  /* chart refs */
  const refStatus  = useRef<HTMLCanvasElement>(null);
  const refSales6  = useRef<HTMLCanvasElement>(null);
  const refMonTJS  = useRef<HTMLCanvasElement>(null);
  const refCat     = useRef<HTMLCanvasElement>(null);
  const refProd    = useRef<HTMLCanvasElement>(null);

  const instStatus  = useRef<Chart|null>(null);
  const instSales6  = useRef<Chart|null>(null);
  const instMonTJS  = useRef<Chart|null>(null);
  const instCat     = useRef<Chart|null>(null);
  const instProd    = useRef<Chart|null>(null);

  useEffect(() => {
    Chart.register(...registerables);
    useAuthStore.persist.rehydrate();
    useStore.persist.rehydrate();
    setMounted(true);
  }, []);

  /* ── Data (memoized) ──────────────────── */
  const rate = usdRate || 10.92;

  const { active, allApts, sold, res, free } = useMemo(() => {
    if (!mounted) return { active:[], allApts:[], sold:[], res:[], free:[] };
    const active = projects.filter(p => !p.status || p.status === "active");
    const allApts = active.flatMap(p => getApts(p.id));
    return {
      active,
      allApts,
      sold: allApts.filter(a => a.status === "sold"),
      res:  allApts.filter(a => a.status === "res"),
      free: allApts.filter(a => a.status === "free"),
    };
  }, [mounted, projects, payments]);

  const allPay = useMemo(() => Object.values(payments).flat() as any[], [payments]);

  const { salesIncomeUSD, salesIncomeAll, salesDebt, salesPotential } = useMemo(() => ({
    salesIncomeUSD:  allPay.filter((p:any) => p.currency === "USD").reduce((a:number,p:any) => a+p.sumOrig, 0),
    salesIncomeAll:  allPay.reduce((a:number,p:any) => a+p.sumTJS, 0),
    salesDebt:       sold.reduce((s,a) => { const t=aptTotalPrice(a.area,a.pricePerSqm); const p=(payments[a.id]??[]).reduce((x:number,py:any)=>x+py.sumTJS,0); return s+Math.max(0,t-p); }, 0),
    salesPotential:  free.reduce((s,a) => s+aptTotalPrice(a.area,a.pricePerSqm), 0),
  }), [allPay, sold, free, payments]);

  const { totalIncome, totalExpense, totalBal, incUSD, expUSD } = useMemo(() => {
    const totalIncome  = financeTx.filter(t=>t.type==="income") .reduce((a,t)=>a+t.amountTJS, 0);
    const totalExpense = financeTx.filter(t=>t.type==="expense").reduce((a,t)=>a+t.amountTJS, 0);
    return {
      totalIncome, totalExpense,
      totalBal: totalIncome - totalExpense,
      incUSD: financeTx.filter(t=>t.type==="income"  && t.currency==="USD").reduce((a,t)=>a+t.amount, 0),
      expUSD: financeTx.filter(t=>t.type==="expense" && t.currency==="USD").reduce((a,t)=>a+t.amount, 0),
    };
  }, [financeTx]);

  const { totalM3, shippedM3, lowStock, critStock, urgTasks } = useMemo(() => ({
    totalM3:   batches.reduce((a,b)=>a+b.volumeM3, 0),
    shippedM3: batches.filter(b=>b.status==="shipped").reduce((a,b)=>a+b.volumeM3, 0),
    lowStock:  stock.filter((s:any)=>s.currentQty<s.minQty*0.5).length,
    critStock: stock.filter((s:any)=>s.currentQty<s.minQty*0.3),
    urgTasks:  tasks.filter((t:any)=>t.status!=="done"&&(t.priority==="urgent"||new Date(t.dueDate)<new Date())).length,
  }), [batches, stock, tasks]);

  /* Monthly data */
  const months6 = useMemo(() => Array.from({length:6},(_,i)=>{
    const d=new Date(); d.setMonth(d.getMonth()-(5-i));
    const key=d.toISOString().slice(0,7);
    const label=d.toLocaleDateString("ru",{month:"short"});
    const inc=financeTx.filter(t=>t.type==="income"  && t.date?.startsWith(key)).reduce((a,t)=>a+t.amountTJS,0);
    const exp=financeTx.filter(t=>t.type==="expense" && t.date?.startsWith(key)).reduce((a,t)=>a+t.amountTJS,0);
    const sales=allPay.filter((p:any)=>p.date?.startsWith(key)).reduce((a:number,p:any)=>a+p.sumTJS,0);
    return {label,inc,exp,sales};
  }), [financeTx, allPay]);

  const CAT_C:Record<string,string> = {sales:"#22c55e",production:"#f59e0b",materials:"#3b82f6",salaries:"#8b5cf6",transport:"#f97316",admin:"#94a3b8",other:"#d1d5db",purchase:"#06b6d4"};
  const CAT_L:Record<string,string> = {sales:"Фурӯш",production:"Истеҳсолот",materials:"Ашёи хом",salaries:"Маош",transport:"Нақлиёт",admin:"Идора",other:"Дигар",purchase:"Харид"};

  /* ── Charts ────────────────────────── */
  useEffect(() => {
    if (!mounted) return;

    if (refStatus.current) {
      instStatus.current?.destroy();
      instStatus.current = new Chart(refStatus.current, {
        type:"doughnut",
        data:{labels:["Фурӯхта","Брон","Холӣ"],datasets:[{data:[sold.length,res.length,free.length],backgroundColor:["#ef4444","#f59e0b","#22c55e"],borderWidth:3,borderColor:"#fff",hoverOffset:12,borderRadius:4}]},
        options:{responsive:true,maintainAspectRatio:false,cutout:"66%",animation:{...CT.anim,animateRotate:true},
          plugins:{legend:{position:"bottom",labels:{font:{family:"Inter",size:11},padding:12,usePointStyle:true,pointStyleWidth:8}},
            tooltip:{...CT.tooltip,callbacks:{label:ctx=>` ${ctx.label}: ${ctx.raw} хона (${allApts.length?Math.round(+ctx.raw/allApts.length*100):0}%)`}}}}
      });
    }

    if (refSales6.current) {
      instSales6.current?.destroy();
      const gI=makeGrad(refSales6.current,34,197,94,0.9,0.5);
      instSales6.current = new Chart(refSales6.current, {
        type:"bar",
        data:{labels:months6.map(m=>m.label),datasets:[{label:"Пардохт TJS",data:months6.map(m=>m.sales),backgroundColor:gI,borderRadius:8,borderSkipped:false}]},
        options:{responsive:true,maintainAspectRatio:false,animation:CT.anim,
          plugins:{legend:{display:false},tooltip:{...CT.tooltip,callbacks:{label:ctx=>` ${fmtM(ctx.raw as number)}`}}},
          scales:{y:{ticks:{...CT.ticks,callback:v=>fmtM(+v)},grid:CT.grid,border:{display:false}},x:{ticks:CT.ticks,grid:{display:false},border:{display:false}}}}
      });
    }

    if (refMonTJS.current) {
      instMonTJS.current?.destroy();
      const gI=makeGrad(refMonTJS.current,34,197,94);
      const gE=makeGrad(refMonTJS.current,239,68,68);
      instMonTJS.current = new Chart(refMonTJS.current, {
        type:"line",
        data:{labels:months6.map(m=>m.label),datasets:[
          {label:"Даромад",data:months6.map(m=>m.inc),borderColor:"#22c55e",backgroundColor:gI,fill:true,tension:0.45,borderWidth:2.5,pointRadius:4,pointHoverRadius:7,pointBackgroundColor:"#fff",pointBorderColor:"#22c55e",pointBorderWidth:2.5},
          {label:"Харҷ",   data:months6.map(m=>m.exp),borderColor:"#ef4444",backgroundColor:gE,fill:true,tension:0.45,borderWidth:2.5,pointRadius:4,pointHoverRadius:7,pointBackgroundColor:"#fff",pointBorderColor:"#ef4444",pointBorderWidth:2.5},
        ]},
        options:{responsive:true,maintainAspectRatio:false,animation:CT.anim,interaction:{mode:"index",intersect:false},
          plugins:{legend:{position:"top",labels:{font:{family:"Inter",size:11},boxWidth:9,padding:10,usePointStyle:true}},
            tooltip:{...CT.tooltip,callbacks:{label:ctx=>` ${ctx.dataset.label}: ${fmtM(ctx.raw as number)}`}}},
          scales:{y:{ticks:{...CT.ticks,callback:v=>fmtM(+v)},grid:CT.grid,border:{display:false}},x:{ticks:CT.ticks,grid:{display:false},border:{display:false}}}}
      });
    }

    const byCat=Object.entries(financeTx.filter(t=>t.type==="expense").reduce((acc,t)=>{acc[t.category]=(acc[t.category]||0)+t.amountTJS;return acc;},{} as Record<string,number>)).sort((a,b)=>b[1]-a[1]).slice(0,5);
    if (refCat.current && byCat.length) {
      instCat.current?.destroy();
      instCat.current = new Chart(refCat.current, {
        type:"doughnut",
        data:{labels:byCat.map(([k])=>CAT_L[k]??k),datasets:[{data:byCat.map(([,v])=>v),backgroundColor:byCat.map(([k])=>CAT_C[k]??"#ccc"),borderWidth:3,borderColor:"#fff",hoverOffset:10,borderRadius:4}]},
        options:{responsive:true,maintainAspectRatio:false,cutout:"62%",animation:{...CT.anim,animateRotate:true},
          plugins:{legend:{position:"right",labels:{font:{family:"Inter",size:10},boxWidth:9,padding:8,usePointStyle:true}},
            tooltip:{...CT.tooltip,callbacks:{label:ctx=>` ${ctx.label}: ${fmtM(ctx.raw as number)}`}}}}
      });
    }

    const last8=[...batches].reverse().slice(0,8);
    if (refProd.current && last8.length) {
      instProd.current?.destroy();
      const gP=makeGrad(refProd.current,245,158,11);
      instProd.current = new Chart(refProd.current, {
        type:"line",
        data:{labels:last8.map(b=>b.batchNumber?.slice(-6)||b.date),datasets:[{
          label:"Ҳаҷм м³",data:last8.map(b=>b.volumeM3),borderColor:"#f59e0b",backgroundColor:gP,fill:true,tension:0.45,borderWidth:2.5,
          pointRadius:5,pointHoverRadius:8,pointBackgroundColor:last8.map(b=>b.status==="shipped"?"#22c55e":b.status==="done"?"#f59e0b":"#94a3b8"),pointBorderColor:"#fff",pointBorderWidth:2.5,
        }]},
        options:{responsive:true,maintainAspectRatio:false,animation:CT.anim,
          plugins:{legend:{display:false},tooltip:{...CT.tooltip,callbacks:{label:ctx=>` ${ctx.raw} м³`,afterLabel:ctx=>{const b=last8[ctx.dataIndex];return `${b.destination||""} · ${b.status==="shipped"?"✓ Фиристода":b.status==="done"?"Тайёр":"Дар иҷро"}`;}}}},
          scales:{y:{ticks:{...CT.ticks,callback:v=>v+" м³"},grid:CT.grid,border:{display:false}},x:{ticks:CT.ticks,grid:{display:false},border:{display:false}}}}
      });
    }

    return () => { instStatus.current?.destroy(); instSales6.current?.destroy(); instMonTJS.current?.destroy(); instCat.current?.destroy(); instProd.current?.destroy(); };
  }, [mounted, financeTx.length, batches.length, allApts.length, allPay.length]);

  /* ── Guards ─────────────────────────── */
  if (!mounted) return null;
  if (!isLoggedIn || !currentUser) return null;
  if (!hasAccess("crm","view")) return (
    <div style={{minHeight:"100vh",display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center",background:"#0f172a",gap:14}}>
      <div style={{fontSize:40}}>🔒</div>
      <div style={{color:"#fff",fontWeight:700}}>Дастрасӣ маҳдуд</div>
    </div>
  );

  const modules = [
    {key:"crm",       icon:"🏢",name:"Фурӯши хонаҳо",color:"#eff6ff",href:"/crm"},
    {key:"production",icon:"🏭",name:"Истеҳсолот",    color:"#fff7ed",href:"/production"},
    {key:"warehouse", icon:"📦",name:"Анбор",          color:"#fefce8",href:"/warehouse"},
    {key:"finance",   icon:"💰",name:"Молия",          color:"#fdf4ff",href:"/finance"},
    {key:"tasks",     icon:"✅",name:"Вазифаҳо",       color:"#f0f9ff",href:"/tasks"},
    {key:"sms",       icon:"📱",name:"SMS",            color:"#f0fdf4",href:"/sms"},
  ].filter(m => hasAccess(m.key as any));

  const alerts = [
    ...critStock.map((s:any)=>({icon:"🔴",text:`${s.name}: ${s.currentQty} ${s.unit}`,bg:"#fef2f2",tc:"#dc2626"})),
    ...tasks.filter((t:any)=>t.status!=="done"&&new Date(t.dueDate)<new Date()).slice(0,2).map((t:any)=>({icon:"🟡",text:`Таъхир: ${t.title}`,bg:"#fefce8",tc:"#ca8a04"})),
    ...(salesDebt>0?[{icon:"💰",text:`Қисмпардохт: ${fmtM(salesDebt)}`,bg:"#fef2f2",tc:"#dc2626"}]:[]),
    ...(batches.filter(b=>b.status==="done").length>0?[{icon:"🟢",text:`${batches.filter(b=>b.status==="done").length} дархост тайёр`,bg:"#f0fdf4",tc:"#16a34a"}]:[]),
  ].slice(0,5);

  /* ── Section title helper ── */
  const ST = ({color,icon,label,href,btn="Кушодан →",extra}:{color:string;icon:string;label:string;href:string;btn?:string;extra?:React.ReactNode}) => (
    <div style={{display:"flex",alignItems:"center",gap:12,marginBottom:20}}>
      <div style={{width:4,height:28,borderRadius:3,background:color,flexShrink:0}}/>
      <span style={{fontSize:15,fontWeight:800,color:"#0f172a",flex:1}}>{icon} {label}</span>
      {extra}
      <button onClick={()=>nav(href)}
        style={{fontSize:11,color:color,fontWeight:700,background:"none",border:`1px solid ${color}35`,borderRadius:20,padding:"5px 14px",cursor:"pointer",transition:"all .15s",whiteSpace:"nowrap",flexShrink:0}}
        onMouseOver={e=>(e.currentTarget.style.background=color+"15")} onMouseOut={e=>(e.currentTarget.style.background="none")}>{btn}</button>
    </div>
  );

  /* ── Styled section card ── */
  const SC = ({children,delay=0,style={}}:{children:React.ReactNode;delay?:number;style?:React.CSSProperties}) => (
    <div style={{background:"#fff",borderRadius:22,padding:"26px 28px",marginBottom:20,border:"1px solid #e2e8f0",
      boxShadow:"0 1px 8px rgba(0,0,0,.04)",animation:`mn-fade .5s ease ${delay}s both`,...style}}>
      {children}
    </div>
  );

  /* ── Big stat card ── */
  const BS = ({value,label,sub,color,icon,pct,delay=0,animate=true}:{value:number;label:string;sub?:string;color:string;icon:string;pct?:number;delay?:number;animate?:boolean}) => {
    const [on,setOn]=useState(false);
    useEffect(()=>{const t=setTimeout(()=>setOn(true),delay*1000+100);return()=>clearTimeout(t);},[]);
    const cv=useCountUp(value,900,on);
    const cv2=useCountUp(pct??0,700,on);
    return(
      <div style={{background:"#fff",borderRadius:18,padding:"20px 18px",border:"1px solid #e2e8f0",position:"relative",overflow:"hidden",
        boxShadow:"0 2px 12px rgba(0,0,0,.05)",animation:`mn-fade .5s ease ${delay}s both`,transition:"transform .2s,box-shadow .2s"}}
        onMouseOver={e=>{e.currentTarget.style.transform="translateY(-2px)";e.currentTarget.style.boxShadow="0 8px 24px rgba(0,0,0,.09)";}}
        onMouseOut={e=>{e.currentTarget.style.transform="";e.currentTarget.style.boxShadow="0 2px 12px rgba(0,0,0,.05)";}}>
        <div style={{position:"absolute",top:0,left:0,right:0,height:3,background:color}}/>
        <div style={{position:"absolute",top:12,right:14,fontSize:26,opacity:.12}}>{icon}</div>
        <div style={{fontSize:10,color:"#94a3b8",fontWeight:700,textTransform:"uppercase",letterSpacing:2,marginBottom:8}}>{label}</div>
        <div style={{fontSize:28,fontWeight:900,color:"#0f172a",letterSpacing:-1.5,lineHeight:1,marginBottom:4}}>
          {animate?fmtN(Math.abs(cv))+(Math.abs(value)>=1e6?" М":""):fmtM(value)}
        </div>
        {sub&&<div style={{fontSize:11,color:color,fontWeight:600,marginTop:2}}>{sub}</div>}
        {pct!==undefined&&(
          <div style={{marginTop:10}}>
            <div style={{height:4,borderRadius:2,background:"#f1f5f9",overflow:"hidden"}}>
              <div style={{height:"100%",width:`${cv2}%`,background:color,borderRadius:2,transition:"width .6s ease"}}/>
            </div>
            <div style={{fontSize:9,color:"#94a3b8",marginTop:3,textAlign:"right"}}>{cv2}%</div>
          </div>
        )}
      </div>
    );
  };

  /* ══ RENDER ══ */
  const G = "#22c55e";
  const D = "#1a1a1a";
  const hasSalesUSD = salesIncomeUSD > 0;
  const hasFinUSD   = incUSD > 0 || expUSD > 0;

  /* Daily quotes — rotates every day */
  const QUOTES: Record<typeof lang, string[]> = {
    tj: [
      "Дониш — нури дил аст, ҷаҳолат — торикӣ.",
      "Кор накарда — нон нахӯр, дарё набурда — об нанӯш.",
      "Замин бе борон зиндагӣ намекунад, инсон бе дӯст.",
      "Ҳар рӯз ниёгонам гуфтаанд: имрӯзро беҳ аз дирӯз кун.",
      "Давлати беилм бемаъно, илми беамал безабон аст.",
      "Мардум монанди дарёанд — ҳар яке роҳи худро дорад.",
      "Иқбол ба касе меояд, ки аз кор наметарсад.",
      "Хушбахтӣ дар дили ором ва кори шоиста аст.",
      "Дӯсти рӯзи сахтӣ — дӯсти ҳақиқӣ аст.",
      "Баробарии ҳалол — офтоби ҳар хона.",
      "Бузургтарин сармоя — вақт аст, онро беҳуда нагузарон.",
      "Ҳар нон бо дасти худат даст нарасад, аз дасти дигарон нагир.",
      "Ватан бузургтарин ганҷ аст.",
      "Сухани нек — дарёи нур аст.",
    ],
    ru: [
      "Знание — свет, невежество — тьма.",
      "Не поработаешь — не поешь.",
      "Земля без дождя не живёт, человек без друга.",
      "Каждый день делай лучше, чем вчера.",
      "Счастье — в спокойном сердце и честном труде.",
      "Время — самый ценный ресурс, не трать его зря.",
      "Настоящий друг познаётся в трудный час.",
      "Равный честный труд — солнце каждого дома.",
      "Родина — самое большое богатство.",
      "Доброе слово — река света.",
      "Удача приходит к тем, кто не боится работать.",
      "Богатство без знаний бессмысленно.",
      "Люди как реки — у каждого свой путь.",
    ],
    en: [
      "Knowledge is light, ignorance is darkness.",
      "No work, no bread.",
      "Earth cannot live without rain, nor man without friends.",
      "Make each day better than yesterday.",
      "Happiness is a calm heart and honest work.",
      "Time is the most valuable resource — don't waste it.",
      "A true friend is known in difficult times.",
      "The greatest treasure is your homeland.",
      "A kind word is a river of light.",
      "Fortune favors those who are not afraid to work.",
      "Wealth without knowledge is meaningless.",
    ],
  };
  const dayIdx = Math.floor(Date.now() / 86400000) % QUOTES[lang].length;
  const dailyQuote = QUOTES[lang][dayIdx];

  return (
    <div style={{background:"#f7f7f5",minHeight:"100vh"}}>
      <Navbar/>
      <style>{`
        /* Noto Sans supports all Tajik Cyrillic characters */
        @import url('https://fonts.googleapis.com/css2?family=Noto+Sans:wght@400;500;600;700;800;900&display=swap');
        @keyframes hero-shift{0%,100%{background-position:0% 60%}50%{background-position:100% 40%}}
        @keyframes orb-f{0%,100%{transform:translate(0,0) scale(1);opacity:.18}40%{transform:translate(30px,-25px) scale(1.1);opacity:.28}70%{transform:translate(-18px,20px) scale(.93);opacity:.14}}
        @keyframes orb2-f{0%,100%{transform:translate(0,0)}50%{transform:translate(-30px,18px)}}
        @keyframes hero-shimmer{0%{background-position:200% 0}100%{background-position:-200% 0}}
        @keyframes hero-pulse{0%,100%{box-shadow:0 0 0 0 rgba(255,255,255,.35)}70%{box-shadow:0 0 0 12px rgba(255,255,255,0)}}
        @keyframes mo-up{from{opacity:0;transform:translateY(24px)}to{opacity:1;transform:translateY(0)}}
        @keyframes bar-in{from{width:0}to{width:var(--w,0%)}}
        @keyframes mn-fade{from{opacity:0;transform:translateY(7px)}to{opacity:1;transform:translateY(0)}}
        .mo-page{font-family:'Noto Sans','Inter',system-ui,sans-serif}
        .mo-page .mo-h{font-family:'Noto Sans',system-ui,sans-serif;font-weight:800}
        .mo-sec{padding:56px 0;border-bottom:1px solid #e8e8e5}
        .mo-sec:last-child{border-bottom:none}
        .mo-w{max-width:1140px;margin:0 auto;padding:0 24px}
        .mo-tag{font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:3px;color:${G};display:flex;align-items:center;gap:8px;margin-bottom:12px;font-family:'Noto Sans',sans-serif}
        .mo-tag::before{content:"";width:22px;height:2.5px;background:${G};border-radius:2px;display:block}
        .mo-h{font-size:clamp(22px,2.8vw,34px);font-weight:800;color:${D};letter-spacing:-.3px;line-height:1.2;margin-bottom:6px}
        .mo-sub{font-size:13px;color:#64748b;margin-bottom:32px}
        .mo-stats{display:grid;margin-bottom:36px}
        .mo-stat{padding:22px 18px;border-right:1px solid #e8e8e5;background:#fff;text-align:center}
        .mo-stat:last-child{border-right:none}
        .mo-slbl{font-size:9px;color:#94a3b8;font-weight:700;text-transform:uppercase;letter-spacing:2px;margin-bottom:8px}
        .mo-sval{font-size:clamp(16px,1.9vw,24px);font-weight:800;color:${D};letter-spacing:-.5px;line-height:1.15;margin-bottom:4px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
        .mo-ssub{font-size:10px;color:#64748b;text-align:center}
        .mo-green{color:${G}!important}
        .mo-red{color:#dc2626!important}
        .mo-chart{background:#fff;border:1px solid #e8e8e5;border-radius:14px;padding:20px 22px;box-shadow:0 1px 5px rgba(0,0,0,.04)}
        .mo-clbl{font-size:9px;font-weight:700;text-transform:uppercase;letter-spacing:2.5px;color:#94a3b8;margin-bottom:12px}
        .mo-prog{display:flex;align-items:center;gap:12px;padding:9px 0;border-bottom:1px solid #f4f4f2}
        .mo-prog:last-child{border-bottom:none}
        .mo-pbar{flex:1;height:5px;background:#f0f0ee;border-radius:3px;overflow:hidden}
        .mo-pfill{height:100%;background:${D};border-radius:3px}
        .mo-2{display:grid;grid-template-columns:1fr 1fr;gap:20px}
        .mo-3{display:grid;grid-template-columns:repeat(3,1fr);gap:16px}
        .mo-4{display:grid;grid-template-columns:repeat(4,1fr);gap:16px}
        .mo-card{background:#fff;border:1px solid #e8e8e5;border-radius:14px;padding:18px;box-shadow:0 1px 5px rgba(0,0,0,.04);transition:box-shadow .2s}
        .mo-card:hover{box-shadow:0 6px 18px rgba(0,0,0,.07)}
        .mo-mods{display:grid;grid-template-columns:repeat(6,1fr);gap:12px}
        .mo-mod{background:#fff;border:1px solid #e8e8e5;border-radius:14px;padding:18px 10px;text-align:center;cursor:pointer;transition:all .2s}
        .mo-mod:hover{border-color:${G};box-shadow:0 6px 18px rgba(34,197,94,.1);transform:translateY(-3px)}
        .usd-b{display:inline-flex;align-items:center;background:#eff6ff;border:1px solid #bfdbfe;color:#1d4ed8;font-size:9px;font-weight:700;padding:2px 7px;border-radius:20px;margin-left:6px}
        @media(max-width:900px){.mo-2,.mo-3,.mo-4{grid-template-columns:1fr 1fr}.mo-mods{grid-template-columns:repeat(3,1fr)}.mo-stats{grid-template-columns:repeat(2,1fr)!important}}
        @media(max-width:600px){.mo-2,.mo-3,.mo-4{grid-template-columns:1fr}.mo-mods{grid-template-columns:repeat(2,1fr)}.mo-stats{grid-template-columns:1fr 1fr!important}.mo-sec{padding:36px 0}.mo-h{font-size:clamp(18px,5vw,28px)!important}.mo-sval{font-size:clamp(14px,4vw,22px)!important}}
      `}</style>

      <div className="mo-page">

        {/* ══ HERO — bright green like "Мол нав" button ══ */}
        <div style={{
          background:"linear-gradient(135deg,#052e16 0%,#064e3b 35%,#065f46 60%,#047857 80%,#052e16 100%)",
          backgroundSize:"300% 300%",
          animation:"hero-shift 12s ease infinite",
          position:"relative",overflow:"hidden",padding:"52px 0 44px",
          boxShadow:"0 4px 32px rgba(5,46,22,.5)",
        }}>
          {/* shimmer sweep */}
          <div style={{position:"absolute",inset:0,background:"linear-gradient(105deg,transparent 30%,rgba(255,255,255,.18) 50%,transparent 70%)",backgroundSize:"200% 100%",animation:"hero-shimmer 3s ease-in-out infinite",pointerEvents:"none"}}/>
          {/* orbs */}
          <div style={{position:"absolute",top:-60,right:-40,width:320,height:320,borderRadius:"50%",background:"radial-gradient(circle,rgba(255,255,255,.22) 0%,transparent 65%)",animation:"orb-f 10s ease-in-out infinite",pointerEvents:"none"}}/>
          <div style={{position:"absolute",bottom:-80,left:-20,width:260,height:260,borderRadius:"50%",background:"radial-gradient(circle,rgba(255,255,255,.14) 0%,transparent 65%)",animation:"orb2-f 13s ease-in-out infinite",pointerEvents:"none"}}/>

          <div className="mo-w" style={{position:"relative",zIndex:1,textAlign:"center",display:"flex",flexDirection:"column",alignItems:"center"}}>
            {/* Daily quote */}
            <div style={{marginBottom:18,maxWidth:560,margin:"0 auto 18px",textAlign:"center",width:"100%"}}>
              <div style={{display:"flex",alignItems:"center",justifyContent:"center",gap:8,marginBottom:8}}>
                <div style={{width:7,height:7,borderRadius:"50%",background:"#fff",animation:"hero-pulse 2s infinite",boxShadow:"0 0 12px rgba(255,255,255,.8)"}}/>
                <span style={{fontSize:9,color:"rgba(255,255,255,.45)",fontWeight:700,textTransform:"uppercase",letterSpacing:3}}>
                  {lang==="en"?"Quote of the day":lang==="ru"?"Цитата дня":"Ҳикмати рӯз"}
                </span>
              </div>
              <div style={{fontSize:"clamp(13px,1.6vw,16px)",color:"rgba(255,255,255,.82)",fontStyle:"italic",lineHeight:1.6,padding:"0 16px"}}>
                «{dailyQuote}»
              </div>
            </div>
            <div style={{fontSize:"clamp(36px,5.5vw,62px)",fontWeight:900,color:"#fff",letterSpacing:-2,lineHeight:1,marginBottom:6,textShadow:"0 2px 20px rgba(0,0,0,.15)"}}>
              {fmtM(totalBal)}
            </div>
            {hasFinUSD&&<div style={{fontSize:18,fontWeight:700,color:"rgba(255,255,255,.75)",marginBottom:10,letterSpacing:-.5}}>≈ {fmtU(incUSD-expUSD)} USD</div>}
            <div style={{fontSize:13,color:"rgba(255,255,255,.7)",marginBottom:30}}>
              {T("hero_balance")} · {new Date().toLocaleDateString(lang==="en"?"en-US":lang==="ru"?"ru-RU":"tg-TJ",{day:"numeric",month:"long",year:"numeric"})}
            </div>
            <div style={{display:"inline-grid",gridTemplateColumns:"repeat(4,1fr)",border:"1px solid rgba(255,255,255,.3)",borderRadius:14,overflow:"hidden",background:"rgba(0,0,0,.1)",backdropFilter:"blur(8px)"}}>
              {[
                {k:"hero_sales",   v:fmtM(salesIncomeAll)},
                {k:"hero_sold",    v:sold.length+(lang==="en"?" apts":lang==="ru"?" кв.":" хона")},
                {k:"hero_projects",v:active.length+(lang==="en"?" proj":lang==="ru"?" пр.":" лоиҳа")},
                {k:"hero_rate",    v:rate.toFixed(2)+" TJS"},
              ].map((k,i)=>(
                <div key={k.k} style={{padding:"14px 20px",borderLeft:i>0?"1px solid rgba(255,255,255,.15)":"none",textAlign:"center"}}>
                  <div style={{fontSize:9,color:"rgba(255,255,255,.6)",fontWeight:700,textTransform:"uppercase",letterSpacing:1.5,marginBottom:6}}>{T(k.k)}</div>
                  <div style={{fontSize:15,fontWeight:700,color:"#fff"}}>{k.v}</div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* ══ Фурӯши хонаҳо ══ */}
        <div className="mo-sec">
          <div className="mo-w">
            <div className="mo-tag">{T("sec_sales")}</div>
            <div className="mo-h">{T("title_sales")}</div>
            <div className="mo-sub">{T("sub_sales")}</div>
            {/* Stats strip — grouped by currency */}
            <div style={{border:"1px solid #e8e8e5",borderRadius:14,overflow:"hidden",boxShadow:"0 1px 5px rgba(0,0,0,.04)",marginBottom:36}}>
              {/* TJS currency header */}
              <div style={{background:"#f8fafc",borderBottom:"1px solid #e8e8e5",padding:"5px 18px",display:"flex",alignItems:"center",gap:8}}>
                <span style={{width:7,height:7,borderRadius:"50%",background:"#16a34a",flexShrink:0,display:"inline-block"}}/>
                <span style={{fontSize:9,fontWeight:700,color:"#64748b",letterSpacing:"2px",textTransform:"uppercase"}}>TJS — Сомонӣ</span>
              </div>
              {/* 6 cells: 3 financial + 3 status — all use .mo-stat for white background */}
              <div style={{display:"grid",gridTemplateColumns:"repeat(6,1fr)"}}>
                {([
                  {k:"paid_tjs",  v:salesIncomeAll, g:true,        r:false,       delay:0.35},
                  {k:"partial",   v:salesDebt,      g:false,       r:salesDebt>0, delay:0.45},
                  {k:"potential", v:salesPotential, g:false,       r:false,       delay:0.55},
                ] as any[]).map((k:any)=>(
                  <div key={k.k} className="mo-stat">
                    <div className="mo-slbl">{T(k.k).replace(/ [·•] ?TJS$/i,"").trim()}</div>
                    <div className={`mo-sval ${k.g?"mo-green":k.r?"mo-red":""}`}>
                      <AnimNum n={k.v} fmt={fmtVal} delay={k.delay}/>
                    </div>
                  </div>
                ))}
                {([
                  {label:T("sold_label"), v:sold.length, c:"#dc2626", delay:0.35},
                  {label:T("res_label"),  v:res.length,  c:"#d97706", delay:0.47},
                  {label:T("free_label"), v:free.length, c:"#22c55e", delay:0.59},
                ] as any[]).map((k:any)=>(
                  <div key={k.label} className="mo-stat">
                    <div className="mo-slbl">{k.label}</div>
                    <div style={{fontSize:"clamp(22px,2.5vw,34px)",fontWeight:900,color:k.c,letterSpacing:-.8,lineHeight:1,margin:"4px 0"}}>
                      <AnimNum n={k.v} fmt={fmtN} delay={k.delay}/>
                    </div>
                    <div style={{fontSize:10,color:k.c,opacity:.55,marginTop:2}}>{lang==="en"?"apts":lang==="ru"?"кв.":"хона"}</div>
                  </div>
                ))}
              </div>
              {/* USD group — only when USD payments exist */}
              {hasSalesUSD&&(
                <>
                  <div style={{background:"#eff6ff",borderTop:"1px solid #dbeafe",padding:"5px 18px",display:"flex",alignItems:"center",gap:8}}>
                    <span style={{width:7,height:7,borderRadius:"50%",background:"#3b82f6",flexShrink:0,display:"inline-block"}}/>
                    <span style={{fontSize:9,fontWeight:700,color:"#1d4ed8",letterSpacing:"2px",textTransform:"uppercase"}}>USD — Доллар</span>
                  </div>
                  <div style={{display:"grid",gridTemplateColumns:"repeat(3,1fr)",background:"#f8fcff"}}>
                    <div className="mo-stat" style={{background:"#f8fcff"}}>
                      <div className="mo-slbl" style={{color:"#3b82f6"}}>{lang==="en"?"Paid":lang==="ru"?"Оплачено":"Пардохта"}</div>
                      <div className="mo-sval" style={{color:"#2563eb"}}>
                        <AnimNum n={salesIncomeUSD} fmt={fmtVal} delay={0.5}/>
                      </div>
                    </div>
                  </div>
                </>
              )}
            </div>
            <div className="mo-2" style={{marginBottom:32}}>
              <div className="mo-chart"><div className="mo-clbl">{T("ch_apt_status")}</div><div style={{height:220}}><canvas ref={refStatus}/></div></div>
              <div className="mo-chart"><div className="mo-clbl">{T("ch_monthly_pay")}</div><div style={{height:220}}><canvas ref={refSales6}/></div></div>
            </div>
            <div className="mo-chart">
              <div className="mo-clbl">{T("ch_proj_prog")}</div>
              {active.slice(0,5).map(p=>{
                const pa=getApts(p.id),s=pa.filter(a=>a.status==="sold").length;
                const pct=pa.length>0?Math.round(s/pa.length*100):0;
                const paid=pa.reduce((sum,a)=>sum+(payments[a.id]??[]).reduce((x:number,py:any)=>x+py.sumTJS,0),0);
                const paidU=pa.reduce((sum,a)=>sum+(payments[a.id]??[]).filter((py:any)=>py.currency==="USD").reduce((x:number,py:any)=>x+py.sumOrig,0),0);
                return(
                  <div key={p.id} className="mo-prog" onClick={()=>nav("/crm")} style={{cursor:"pointer"}}>
                    <span style={{fontSize:16}}>{p.icon}</span>
                    <span style={{fontSize:12,fontWeight:600,color:D,width:130,flexShrink:0,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{p.name}</span>
                    <div className="mo-pbar"><div className="mo-pfill" style={{width:`${pct}%`}}/></div>
                    <span style={{fontSize:11,fontWeight:700,color:D,minWidth:32,textAlign:"right"}}>{pct}%</span>
                    <span style={{fontSize:10,color:G,fontWeight:700,minWidth:90,textAlign:"right"}}>{fmtM(paid)}</span>
                    {paidU>0&&<span className="usd-b">{fmtU(paidU)}</span>}
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* ══ Молия ══ */}
        {hasAccess("finance","view")&&(
          <div className="mo-sec" style={{background:"#fff"}}>
            <div className="mo-w">
              <div className="mo-tag">{T("sec_finance")}</div>
              <div className="mo-h">{T("title_finance")}</div>
              <div className="mo-sub">{T("sub_finance")}</div>
              <div className="mo-3" style={{marginBottom:hasFinUSD?20:36}}>
                {([
                  {k:"income_tjs",  v:totalIncome,  g:true,  r:false,  delay:0},
                  {k:"expense_tjs", v:totalExpense, g:false, r:false,  delay:0.1},
                  {k:"profit_tjs",  v:totalBal,     g:totalBal>=0, r:totalBal<0, delay:0.2},
                ] as any[]).map((k:any)=>(
                  <div key={k.k} style={{background:"#f7f7f5",borderRadius:14,padding:"20px 22px",border:"1px solid #e8e8e5"}}>
                    <div className="mo-slbl">{T(k.k)}</div>
                    <div className={`mo-sval ${k.g?"mo-green":k.r?"mo-red":""}`}>
                      <AnimNum n={k.v} fmt={fmtM} delay={k.delay}/>
                    </div>
                  </div>
                ))}
              </div>
              {hasFinUSD&&(
                <div className="mo-3" style={{marginBottom:36}}>
                  {([
                    {k:"income_usd",  v:incUSD,         g:true,  r:false,             delay:0},
                    {k:"expense_usd", v:expUSD,         g:false, r:false,             delay:0.1},
                    {k:"profit_usd",  v:incUSD-expUSD,  g:(incUSD-expUSD)>=0, r:(incUSD-expUSD)<0, delay:0.2},
                  ] as any[]).map((k:any)=>(
                    <div key={k.k} style={{background:"#eff6ff",borderRadius:14,padding:"20px 22px",border:"1px solid #bfdbfe"}}>
                      <div className="mo-slbl" style={{color:"#1d4ed8"}}>{T(k.k)}</div>
                      <div className="mo-sval" style={{color:k.r?"#dc2626":"#1d4ed8"}}>
                        <AnimNum n={k.v} fmt={fmtU} delay={k.delay}/>
                      </div>
                    </div>
                  ))}
                </div>
              )}
              <div className="mo-chart"><div className="mo-clbl">{T("ch_income_exp")}</div><div style={{height:260}}><canvas ref={refMonTJS}/></div></div>
            </div>
          </div>
        )}

        {/* ══ Истеҳсолот ══ */}
        <div className="mo-sec">
          <div className="mo-w">
            <div className="mo-tag">{T("sec_prod")}</div>
            <div className="mo-h">{T("title_prod")}</div>
            <div className="mo-sub">{T("sub_prod")}</div>
            <div className="mo-stats" style={{gridTemplateColumns:"repeat(3,1fr)",border:"1px solid #e8e8e5",borderRadius:14,overflow:"hidden",boxShadow:"0 1px 5px rgba(0,0,0,.04)"}}>
              {([
                {k:"orders",   v:batches.length, fmt:fmtN, g:false, delay:0},
                {k:"produced", v:totalM3,        fmt:fmtN, g:false, delay:0.1, suf:" м³"},
                {k:"shipped",  v:shippedM3,      fmt:fmtN, g:true,  delay:0.2, suf:" м³"},
              ] as any[]).map((k:any)=>(
                <div key={k.k} className="mo-stat">
                  <div className="mo-slbl">{T(k.k)}</div>
                  <div className={`mo-sval ${k.g?"mo-green":""}`}>
                    <AnimNum n={k.v} fmt={(n:number)=>fmtN(n)+(k.suf||"")} delay={k.delay}/>
                  </div>
                </div>
              ))}
            </div>
            <div className="mo-chart"><div className="mo-clbl">{T("ch_last_orders")}</div><div style={{height:240}}><canvas ref={refProd}/></div></div>
          </div>
        </div>

        {/* ══ Анбор ══ */}
        <div className="mo-sec" style={{background:"#fff"}}>
          <div className="mo-w">
            <div className="mo-tag">{T("sec_anbor")}</div>
            <div className="mo-h">{T("title_anbor")}</div>
            <div className="mo-sub">{T("sub_anbor")}</div>
            <div className="mo-stats" style={{gridTemplateColumns:"repeat(3,1fr)",border:"1px solid #e8e8e5",borderRadius:14,overflow:"hidden",boxShadow:"0 1px 5px rgba(0,0,0,.04)",marginBottom:28}}>
              {([
                {k:"positions", v:stock.length,              r:false, delay:0},
                {k:"low_stock", v:lowStock,                  r:lowStock>0, delay:0.1},
                {k:"critical",  v:(critStock as any[]).length, r:(critStock as any[]).length>0, delay:0.2},
              ] as any[]).map((k:any)=>(
                <div key={k.k} className="mo-stat">
                  <div className="mo-slbl">{T(k.k)}</div>
                  <div className={`mo-sval ${k.r?"mo-red":""}`}>
                    <AnimNum n={k.v} fmt={fmtN} delay={k.delay}/>
                  </div>
                </div>
              ))}
            </div>
            {(critStock as any[]).length>0&&(
              <div className="mo-chart">
                <div className="mo-clbl">{T("ch_critical")}</div>
                {(critStock as any[]).slice(0,6).map((s:any)=>(
                  <div key={s.id} className="mo-prog">
                    <span style={{fontSize:12,fontWeight:600,color:D,flex:1}}>{s.name}</span>
                    <span style={{fontSize:11,color:"#dc2626",fontWeight:700}}>{s.currentQty} {s.unit}</span>
                    <span style={{fontSize:10,color:"#94a3b8",marginLeft:8}}>min: {s.minQty}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* ══ Вазифаҳо ══ */}
        <div className="mo-sec">
          <div className="mo-w">
            <div className="mo-tag">{T("sec_tasks")}</div>
            <div className="mo-h">{T("title_tasks")}</div>
            <div className="mo-sub">{T("sub_tasks")}</div>
            <div className="mo-stats" style={{gridTemplateColumns:"repeat(4,1fr)",border:"1px solid #e8e8e5",borderRadius:14,overflow:"hidden",boxShadow:"0 1px 5px rgba(0,0,0,.04)",marginBottom:28}}>
              {([
                {k:"tasks_total",    v:tasks.length,                                          g:false, r:false,        delay:0},
                {k:"tasks_overdue",  v:urgTasks,                                              g:false, r:urgTasks>0,   delay:0.08},
                {k:"tasks_progress", v:tasks.filter((t:any)=>t.status==="in_progress").length,g:false, r:false,        delay:0.16},
                {k:"tasks_done",     v:tasks.filter((t:any)=>t.status==="done").length,       g:true,  r:false,        delay:0.24},
              ] as any[]).map((k:any)=>(
                <div key={k.k} className="mo-stat">
                  <div className="mo-slbl">{T(k.k)}</div>
                  <div className={`mo-sval ${k.g?"mo-green":k.r?"mo-red":""}`}>
                    <AnimNum n={k.v} fmt={fmtN} delay={k.delay}/>
                  </div>
                </div>
              ))}
            </div>
            <button onClick={()=>nav("/tasks")} style={{padding:"11px 28px",borderRadius:12,background:D,color:"#fff",border:"none",fontSize:13,fontWeight:700,cursor:"pointer",transition:"background .15s",fontFamily:"inherit"}}
              onMouseOver={e=>(e.currentTarget.style.background="#333")} onMouseOut={e=>(e.currentTarget.style.background=D)}>
              {T("all_tasks")} →
            </button>
          </div>
        </div>

        {/* ══ Огоҳиҳо + Журнал ══ */}
        <div className="mo-sec" style={{background:"#fff"}}>
          <div className="mo-w">
            <div className="mo-tag">{T("sec_alerts")}</div>
            <div className="mo-h">{T("title_alerts")}</div>
            <div className="mo-sub">{T("sub_alerts")}</div>
            <div className="mo-2">
              <div className="mo-chart">
                <div className="mo-clbl">{T("ch_alerts")}</div>
                {alerts.length===0
                  ?<div style={{color:G,fontSize:13,padding:"8px 0"}}>✓ {T("ch_all_ok")}</div>
                  :alerts.map((a,i)=>(
                    <div key={i} style={{background:a.bg,borderRadius:9,padding:"9px 12px",fontSize:12,color:a.tc,display:"flex",gap:8,marginBottom:8,lineHeight:1.4}}>
                      <span>{a.icon}</span><span>{a.text}</span>
                    </div>
                  ))}
              </div>
              <div className="mo-chart">
                <div style={{display:"flex",justifyContent:"space-between",marginBottom:12}}>
                  <div className="mo-clbl" style={{margin:0}}>{T("ch_log")}</div>
                  <button onClick={()=>nav("/log")} style={{fontSize:10,color:"#94a3b8",background:"none",border:"none",cursor:"pointer"}}>{T("log_all")}</button>
                </div>
                {(logs as any[]).slice(0,6).map((l:any)=>(
                  <div key={l.id} className="mo-prog">
                    <div style={{width:7,height:7,borderRadius:"50%",background:l.color,flexShrink:0}}/>
                    <div style={{flex:1,minWidth:0}}>
                      <div style={{fontSize:11,fontWeight:600,color:D,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{l.action}</div>
                      <div style={{fontSize:10,color:"#94a3b8"}}>{l.detail}</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* ══ Модулҳо ══ */}
        <div className="mo-sec">
          <div className="mo-w">
            <div className="mo-tag">{T("sec_modules")}</div>
            <div className="mo-h">{T("title_modules")}</div>
            <div className="mo-sub">{T("sub_modules")}</div>
            <div className="mo-mods">
              {modules.map(m=>(
                <div key={m.key} className="mo-mod" onClick={()=>nav(m.href)}>
                  <div style={{fontSize:28,marginBottom:10}}>{m.icon}</div>
                  <div style={{fontSize:11,fontWeight:700,color:D}}>{m.name}</div>
                </div>
              ))}
            </div>
          </div>
        </div>

      </div>
    </div>
  );
}
