"use client";
import { useEffect, useState, useRef, useCallback } from "react";
import { useRouter } from "next/navigation";
import Navbar from "@/components/layout/Navbar";
import { useStore } from "@/lib/store";
import { useAuthStore } from "@/lib/authStore";
import { aptTotalPrice } from "@/lib/utils";
import { Chart, registerables } from "chart.js";

/* ─── Formatters ─────────────────────────── */
const fmtM  = (n: number) => { const a=Math.abs(n),s=n<0?"−":""; if(a>=1e6)return s+(a/1e6).toFixed(2)+" М TJS"; if(a>=1e3)return s+(a/1e3).toFixed(1)+" К TJS"; return s+a.toLocaleString("ru")+" TJS"; };
const fmtU  = (n: number) => { const a=Math.abs(n),s=n<0?"−$":"$"; if(a>=1e6)return s+(a/1e6).toFixed(2)+"М"; if(a>=1e3)return s+(a/1e3).toFixed(1)+"К"; return s+Math.round(a).toLocaleString("ru"); };
const fmtN  = (n: number) => Math.round(n).toLocaleString("ru");

/* ─── Animated counter hook ─────────────── */
function useCountUp(target: number, duration = 900, active = true) {
  const [val, setVal] = useState(0);
  useEffect(() => {
    if (!active || target === 0) { setVal(target); return; }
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
  const v = useCountUp(n, 900, active);
  return <span style={{ display: "inline", animation: active ? `mn-fade .4s ease ${delay}s both` : "none" }}>{fmt(v)}</span>;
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

  /* ── Data ───────────────────────────── */
  const rate   = usdRate || 10.92;
  const active = mounted ? projects.filter(p => !p.status || p.status === "active") : [];
  const allApts= active.flatMap(p => getApts(p.id));
  const sold   = allApts.filter(a => a.status === "sold");
  const res    = allApts.filter(a => a.status === "res");
  const free   = allApts.filter(a => a.status === "free");

  const allPay = Object.values(payments).flat() as any[];
  const salesIncomeTJS  = allPay.filter((p:any) => p.currency === "TJS").reduce((a:number,p:any) => a+p.sumTJS, 0);
  const salesIncomeUSD  = allPay.filter((p:any) => p.currency === "USD").reduce((a:number,p:any) => a+p.sumOrig, 0);
  const salesIncomeAll  = allPay.reduce((a:number,p:any) => a+p.sumTJS, 0);
  const salesDebt       = sold.reduce((s,a) => { const t=aptTotalPrice(a.area,a.pricePerSqm); const p=(payments[a.id]??[]).reduce((x:number,py:any)=>x+py.sumTJS,0); return s+Math.max(0,t-p); }, 0);
  const salesPotential  = free.reduce((s,a) => s+aptTotalPrice(a.area,a.pricePerSqm), 0);

  const totalIncome  = financeTx.filter(t=>t.type==="income") .reduce((a,t)=>a+t.amountTJS, 0);
  const totalExpense = financeTx.filter(t=>t.type==="expense").reduce((a,t)=>a+t.amountTJS, 0);
  const totalBal     = totalIncome - totalExpense;
  const incUSD       = financeTx.filter(t=>t.type==="income"  && t.currency==="USD").reduce((a,t)=>a+t.amount, 0);
  const expUSD       = financeTx.filter(t=>t.type==="expense" && t.currency==="USD").reduce((a,t)=>a+t.amount, 0);

  const totalM3   = batches.reduce((a,b)=>a+b.volumeM3, 0);
  const shippedM3 = batches.filter(b=>b.status==="shipped").reduce((a,b)=>a+b.volumeM3, 0);
  const lowStock  = stock.filter((s:any)=>s.currentQty<s.minQty*0.5).length;
  const critStock = stock.filter((s:any)=>s.currentQty<s.minQty*0.3);
  const urgTasks  = tasks.filter((t:any)=>t.status!=="done"&&(t.priority==="urgent"||new Date(t.dueDate)<new Date())).length;

  /* Monthly data */
  const months6 = Array.from({length:6},(_,i)=>{
    const d=new Date(); d.setMonth(d.getMonth()-(5-i));
    const key=d.toISOString().slice(0,7);
    const label=d.toLocaleDateString("ru",{month:"short"});
    const inc=financeTx.filter(t=>t.type==="income"  && t.date?.startsWith(key)).reduce((a,t)=>a+t.amountTJS,0);
    const exp=financeTx.filter(t=>t.type==="expense" && t.date?.startsWith(key)).reduce((a,t)=>a+t.amountTJS,0);
    const sales=allPay.filter((p:any)=>p.date?.startsWith(key)).reduce((a:number,p:any)=>a+p.sumTJS,0);
    return {label,inc,exp,sales};
  });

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
  return (
    <div style={{background:"#f5f7fa",minHeight:"100vh"}}>
      <Navbar/>
      <style>{`
        @keyframes mn-fade{from{opacity:0;transform:translateY(14px)}to{opacity:1;transform:translateY(0)}}
        @keyframes btn-pulse{0%,100%{opacity:1}50%{opacity:.6}}
        .mn-card{background:#fff;border-radius:18px;border:1px solid #e2e8f0;box-shadow:0 1px 6px rgba(0,0,0,.04);padding:20px;transition:box-shadow .2s}
        .mn-card:hover{box-shadow:0 6px 20px rgba(0,0,0,.08)}
        .mn-lbl{font-size:9px;color:#94a3b8;font-weight:700;text-transform:uppercase;letter-spacing:2px;margin-bottom:6px}
        .mn-val{font-size:22px;font-weight:900;color:#0f172a;letter-spacing:-1px;line-height:1}
        .mn-sec{font-size:13px;font-weight:800;color:#0f172a;display:flex;align-items:center;gap:8px;margin-bottom:14px}
        .mn-sec-bar{width:3px;height:18px;border-radius:2px;background:#22c55e;flex-shrink:0}
      `}</style>

      <div style={{maxWidth:1200,margin:"0 auto",padding:"20px 20px 48px"}}>

        {/* ══ HEADER ══ */}
        <div style={{background:"linear-gradient(135deg,#0f172a 0%,#1e293b 55%,#0f2410 100%)",borderRadius:22,padding:"28px 32px",marginBottom:20,
          position:"relative",overflow:"hidden",boxShadow:"0 16px 48px rgba(0,0,0,.16)",animation:"mn-fade .5s ease both"}}>
          <div style={{position:"absolute",top:-60,right:-40,width:220,height:220,borderRadius:"50%",
            background:"radial-gradient(circle,rgba(34,197,94,.18) 0%,transparent 70%)",pointerEvents:"none"}}/>
          <div style={{display:"flex",alignItems:"center",gap:8,marginBottom:22}}>
            <div style={{width:7,height:7,borderRadius:"50%",background:"#22c55e",animation:"btn-pulse 2s infinite"}}/>
            <span style={{fontSize:10,color:"rgba(255,255,255,.38)",fontWeight:700,textTransform:"uppercase",letterSpacing:2}}>
              ҶДММ «Бурҷи Бохтар» · Омор
            </span>
            <span style={{marginLeft:"auto",fontSize:10,color:"rgba(255,255,255,.25)"}}>
              {new Date().toLocaleDateString("ru",{weekday:"short",day:"numeric",month:"long"})}
            </span>
          </div>
          <div style={{display:"grid",gridTemplateColumns:"repeat(4,1fr)",gap:0,marginBottom:20}}>
            {[
              {l:"Умумий баланс",v:fmtM(totalBal),   c:totalBal>=0?"#4ade80":"#f87171"},
              {l:"Фурӯши хонаҳо",v:fmtM(salesIncomeAll),c:"#4ade80"},
              {l:"Хонаҳо фурӯхта",v:sold.length+" хона",c:"#fff"},
              {l:"Курс USD",      v:rate.toFixed(2)+" TJS",c:"rgba(255,255,255,.55)"},
            ].map((k,i)=>(
              <div key={k.l} style={{textAlign:"center",padding:"0 16px",borderLeft:i>0?"1px solid rgba(255,255,255,.07)":"none"}}>
                <div style={{fontSize:9,color:"rgba(255,255,255,.3)",fontWeight:700,textTransform:"uppercase",letterSpacing:1.5,marginBottom:8}}>{k.l}</div>
                <div style={{fontSize:"clamp(14px,2vw,22px)",fontWeight:900,color:k.c,letterSpacing:-0.8,lineHeight:1}}>{k.v}</div>
              </div>
            ))}
          </div>
          <div>
            <div style={{height:4,borderRadius:2,background:"rgba(255,255,255,.1)",overflow:"hidden"}}>
              <div style={{height:"100%",width:`${totalIncome>0?Math.min(totalExpense/totalIncome*100,100):0}%`,
                background:"#22c55e",borderRadius:2,transition:"width 1.2s ease"}}/>
            </div>
            <div style={{display:"flex",justifyContent:"space-between",marginTop:5,fontSize:9,color:"rgba(255,255,255,.22)"}}>
              <span>↑ {fmtM(totalIncome)}</span><span>↓ {fmtM(totalExpense)}</span>
            </div>
          </div>
        </div>

        {/* ══ ROW 1: CRM ══ */}
        <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:16,marginBottom:16,animation:"mn-fade .5s ease .08s both"}}>
          <div className="mn-card">
            <div className="mn-sec"><div className="mn-sec-bar"/>🏢 Фурӯши хонаҳо
              <ExportRow getRows={()=>({title:"Фурӯши хонаҳо",headers:["Лоиҳа","Фурӯхта","Брон","Холӣ","Пардохта TJS"],rows:active.map(p=>{const pa=getApts(p.id);const s=pa.filter(a=>a.status==="sold").length;const r=pa.filter(a=>a.status==="res").length;const f=pa.filter(a=>a.status==="free").length;const paid=pa.reduce((sum,a)=>sum+(payments[a.id]??[]).reduce((x:number,py:any)=>x+py.sumTJS,0),0);return[p.name,String(s),String(r),String(f),fmtM(paid)];})})}/></div>
            <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:10,marginBottom:14}}>
              {[
                {l:"Пардохта TJS",v:fmtM(salesIncomeAll)},
                {l:"Қисмпардохт",  v:fmtM(salesDebt),   warn:salesDebt>0},
                {l:"Потенсиал",    v:fmtM(salesPotential)},
                {l:"Холӣ",         v:free.length+" хона"},
              ].map(k=>(
                <div key={k.l} style={{background:"#f8fafc",borderRadius:12,padding:"12px 10px",border:"1px solid #e2e8f0"}}>
                  <div className="mn-lbl">{k.l}</div>
                  <div style={{fontSize:15,fontWeight:800,color:(k as any).warn?"#dc2626":"#0f172a"}}>{k.v}</div>
                </div>
              ))}
            </div>
            {active.slice(0,4).map(p=>{
              const pa=getApts(p.id),s=pa.filter(a=>a.status==="sold").length;
              const pct=pa.length>0?Math.round(s/pa.length*100):0;
              return(
                <div key={p.id} onClick={()=>nav("/crm")} style={{cursor:"pointer",display:"flex",alignItems:"center",gap:10,padding:"6px 0",borderBottom:"1px solid #f1f5f9"}}>
                  <span style={{fontSize:14,flexShrink:0}}>{p.icon}</span>
                  <span style={{fontSize:11,fontWeight:600,color:"#334155",flex:1,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{p.name}</span>
                  <div style={{width:80,height:5,borderRadius:3,background:"#e2e8f0",overflow:"hidden",flexShrink:0}}>
                    <div style={{height:"100%",width:`${pct}%`,background:"#22c55e",borderRadius:3,transition:"width .6s"}}/>
                  </div>
                  <span style={{fontSize:10,fontWeight:700,color:"#22c55e",minWidth:28,textAlign:"right"}}>{pct}%</span>
                </div>
              );
            })}
          </div>
          <div style={{display:"flex",flexDirection:"column",gap:12}}>
            <div className="mn-card">
              <div className="mn-lbl">Ҳолати хонаҳо</div>
              <div style={{height:160}}><canvas ref={refStatus}/></div>
            </div>
            <div className="mn-card">
              <div className="mn-lbl">Пардохти моҳона · TJS</div>
              <div style={{height:120}}><canvas ref={refSales6}/></div>
            </div>
          </div>
        </div>

        {/* ══ ROW 2: Finance | Production | Warehouse+Tasks ══ */}
        <div style={{display:"grid",gridTemplateColumns:"repeat(3,1fr)",gap:16,marginBottom:16,animation:"mn-fade .5s ease .16s both"}}>
          {hasAccess("finance","view")&&(
            <div className="mn-card">
              <div className="mn-sec"><div className="mn-sec-bar"/>💰 Молия
                <ExportRow getRows={()=>({title:"Молия",headers:["Сана","Намуд","Категория","TJS"],rows:financeTx.slice(0,100).map(t=>[t.date||"",t.type==="income"?"Даромад":"Харҷ",CAT_L[t.category]||t.category,fmtM(t.amountTJS)])})}/></div>
              {[{l:"Даромад TJS",v:totalIncome,g:true},{l:"Харҷ TJS",v:totalExpense,g:false},{l:"Фоида TJS",v:totalBal,g:totalBal>=0}].map(k=>(
                <div key={k.l} style={{display:"flex",justifyContent:"space-between",padding:"8px 0",borderBottom:"1px solid #f8fafc"}}>
                  <span style={{fontSize:11,color:"#64748b"}}>{k.l}</span>
                  <span style={{fontSize:13,fontWeight:800,color:k.l.includes("Харҷ")?"#334155":k.g?"#22c55e":"#dc2626"}}>{fmtM(k.v)}</span>
                </div>
              ))}
              <div style={{marginTop:12,height:120}}><canvas ref={refMonTJS}/></div>
            </div>
          )}
          <div className="mn-card">
            <div className="mn-sec"><div className="mn-sec-bar"/>🏭 Истеҳсолот
              <ExportRow getRows={()=>({title:"Истеҳсолот",headers:["Рақам","Сана","м³","Вазъ"],rows:batches.slice(0,50).map(b=>[b.batchNumber||"",b.date||"",String(b.volumeM3),b.status])})}/></div>
            {[{l:"Дархостҳо",v:batches.length+""},{l:"Истеҳсол",v:totalM3.toLocaleString("ru")+" м³"},{l:"Фиристода",v:shippedM3.toLocaleString("ru")+" м³"}].map(k=>(
              <div key={k.l} style={{display:"flex",justifyContent:"space-between",padding:"8px 0",borderBottom:"1px solid #f8fafc"}}>
                <span style={{fontSize:11,color:"#64748b"}}>{k.l}</span>
                <span style={{fontSize:13,fontWeight:800,color:"#0f172a"}}>{k.v}</span>
              </div>
            ))}
            <div style={{marginTop:12,height:120}}><canvas ref={refProd}/></div>
          </div>
          <div style={{display:"flex",flexDirection:"column",gap:12}}>
            <div className="mn-card">
              <div className="mn-sec" style={{marginBottom:10}}><div className="mn-sec-bar"/>📦 Анбор</div>
              {[{l:"Позицияҳо",v:stock.length,w:false},{l:"Захираи кам",v:lowStock,w:lowStock>0},{l:"Критикӣ",v:critStock.length,w:(critStock as any[]).length>0}].map(k=>(
                <div key={k.l} style={{display:"flex",justifyContent:"space-between",padding:"6px 0",borderBottom:"1px solid #f8fafc"}}>
                  <span style={{fontSize:11,color:"#64748b"}}>{k.l}</span>
                  <span style={{fontSize:12,fontWeight:700,color:k.w?"#dc2626":"#0f172a"}}>{k.v}</span>
                </div>
              ))}
            </div>
            <div className="mn-card" style={{flex:1}}>
              <div className="mn-sec" style={{marginBottom:10}}><div className="mn-sec-bar"/>✅ Вазифаҳо</div>
              <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:8}}>
                {[{l:"Умумӣ",v:tasks.length,w:false},{l:"Таъхир",v:urgTasks,w:urgTasks>0},
                  {l:"Иҷро",v:tasks.filter((t:any)=>t.status==="in_progress").length,w:false},
                  {l:"Тамом",v:tasks.filter((t:any)=>t.status==="done").length,w:false}].map(k=>(
                  <div key={k.l} style={{background:"#f8fafc",borderRadius:10,padding:"8px 6px",textAlign:"center",border:"1px solid #e2e8f0"}}>
                    <div className="mn-lbl">{k.l}</div>
                    <div style={{fontSize:20,fontWeight:900,color:k.w?"#dc2626":"#0f172a"}}>{k.v}</div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* ══ ROW 3: Alerts + Log + Modules ══ */}
        <div style={{display:"grid",gridTemplateColumns:"1fr 1fr 2fr",gap:16,animation:"mn-fade .5s ease .24s both"}}>
          <div className="mn-card">
            <div className="mn-sec" style={{marginBottom:10}}><div className="mn-sec-bar"/>🔔 Огоҳиҳо</div>
            {alerts.length===0
              ?<div style={{background:"#f0fdf4",border:"1px solid #bbf7d0",borderRadius:10,padding:"10px 12px",fontSize:11,color:"#16a34a"}}>✓ Ҳама хуб аст</div>
              :alerts.map((a,i)=>(
                <div key={i} style={{background:a.bg,borderRadius:9,padding:"8px 10px",fontSize:11,color:a.tc,display:"flex",gap:7,marginBottom:6,lineHeight:1.4}}>
                  <span style={{flexShrink:0}}>{a.icon}</span><span>{a.text}</span>
                </div>
              ))}
          </div>
          <div className="mn-card">
            <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",marginBottom:12}}>
              <div className="mn-sec" style={{margin:0}}><div className="mn-sec-bar"/>📋 Охирин амал</div>
              <button onClick={()=>nav("/log")} style={{fontSize:10,color:"#94a3b8",background:"none",border:"none",cursor:"pointer"}}>Ҳама →</button>
            </div>
            {(logs as any[]).length===0
              ?<div style={{fontSize:11,color:"#94a3b8",textAlign:"center",padding:"16px 0"}}>Журнал холӣ</div>
              :(logs as any[]).slice(0,6).map((l:any)=>(
                <div key={l.id} style={{display:"flex",gap:8,padding:"6px 0",borderBottom:"1px solid #f8fafc"}}>
                  <div style={{width:6,height:6,borderRadius:"50%",background:l.color,flexShrink:0,marginTop:4}}/>
                  <div style={{flex:1,minWidth:0}}>
                    <div style={{fontSize:10,fontWeight:600,color:"#334155",overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{l.action}</div>
                    <div style={{fontSize:9,color:"#94a3b8",overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{l.detail}</div>
                  </div>
                </div>
              ))}
          </div>
          <div className="mn-card">
            <div className="mn-sec" style={{marginBottom:12}}><div className="mn-sec-bar"/>🗂 Модулҳо</div>
            <div style={{display:"grid",gridTemplateColumns:"repeat(3,1fr)",gap:8}}>
              {modules.map(m=>(
                <div key={m.key} onClick={()=>nav(m.href)}
                  style={{background:"#f8fafc",borderRadius:12,padding:"14px 8px",textAlign:"center",cursor:"pointer",border:"1px solid #e2e8f0",transition:"all .18s"}}
                  onMouseOver={e=>{e.currentTarget.style.background="#fff";e.currentTarget.style.borderColor="rgba(34,197,94,.35)";e.currentTarget.style.boxShadow="0 4px 12px rgba(34,197,94,.1)";}}
                  onMouseOut={e=>{e.currentTarget.style.background="#f8fafc";e.currentTarget.style.borderColor="#e2e8f0";e.currentTarget.style.boxShadow="";}}>
                  <div style={{fontSize:22,marginBottom:6}}>{m.icon}</div>
                  <div style={{fontSize:10,fontWeight:700,color:"#334155"}}>{m.name}</div>
                </div>
              ))}
            </div>
          </div>
        </div>

      </div>
    </div>
  );
}
