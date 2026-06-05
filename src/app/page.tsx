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

  /* ══ RENDER — Mineaction full-section scroll layout ══ */
  return (
    <div style={{background:"#f7f7f5",minHeight:"100vh"}}>
      <Navbar/>
      <style>{`
        @keyframes hero-gradient{0%{background-position:0% 50%}50%{background-position:100% 50%}100%{background-position:0% 50%}}
        @keyframes hero-orb{0%,100%{transform:translate(0,0) scale(1);opacity:.18}40%{transform:translate(40px,-30px) scale(1.15);opacity:.28}70%{transform:translate(-20px,25px) scale(.9);opacity:.14}}
        @keyframes hero-orb2{0%,100%{transform:translate(0,0) scale(1)}50%{transform:translate(-35px,20px) scale(1.1)}}
        @keyframes mo-reveal{from{opacity:0;transform:translateY(32px)}to{opacity:1;transform:translateY(0)}}
        @keyframes mo-bar{from{width:0}to{width:var(--w,0%)}}
        @keyframes mo-count{from{opacity:0;transform:scale(.8)}to{opacity:1;transform:scale(1)}}
        .mo-section{padding:60px 0;border-bottom:1px solid #e8e8e6}
        .mo-section:last-child{border-bottom:none}
        .mo-inner{max-width:1140px;margin:0 auto;padding:0 24px}
        .mo-sec-tag{display:inline-flex;align-items:center;gap:8px;font-size:10px;font-weight:800;text-transform:uppercase;letter-spacing:3px;color:#22c55e;margin-bottom:14px}
        .mo-sec-tag::before{content:"";display:block;width:20px;height:2px;background:#22c55e;border-radius:2px}
        .mo-title{font-size:clamp(24px,3vw,36px);font-weight:900;color:#1a1a1a;letter-spacing:-.5px;line-height:1.15;margin-bottom:8px}
        .mo-sub{font-size:14px;color:#64748b;margin-bottom:36px}
        .mo-stats{display:grid;gap:0;margin-bottom:44px}
        .mo-stat{padding:24px 28px;border-right:1px solid #e8e8e6;position:relative}
        .mo-stat:last-child{border-right:none}
        .mo-stat-lbl{font-size:10px;color:#94a3b8;font-weight:700;text-transform:uppercase;letter-spacing:2px;margin-bottom:10px}
        .mo-stat-val{font-size:clamp(26px,3vw,40px);font-weight:900;color:#1a1a1a;letter-spacing:-1.5px;line-height:1;margin-bottom:6px}
        .mo-stat-sub{font-size:11px;color:#64748b;font-weight:500}
        .mo-stat-accent{color:#22c55e}
        .mo-stat-warn{color:#dc2626}
        .mo-chart-wrap{background:#fff;border:1px solid #e8e8e6;border-radius:16px;padding:20px 24px;box-shadow:0 1px 6px rgba(0,0,0,.04)}
        .mo-chart-lbl{font-size:9px;font-weight:800;text-transform:uppercase;letter-spacing:2.5px;color:#94a3b8;margin-bottom:14px}
        .mo-prog-row{display:flex;align-items:center;gap:12px;padding:9px 0;border-bottom:1px solid #f5f5f3}
        .mo-prog-row:last-child{border-bottom:none}
        .mo-prog-bar-wrap{flex:1;height:5px;background:#f0f0ee;border-radius:3px;overflow:hidden}
        .mo-prog-bar{height:100%;background:#1a1a1a;border-radius:3px;transition:width 1s cubic-bezier(.4,0,.2,1)}
        .mo-two{display:grid;grid-template-columns:1fr 1fr;gap:20px}
        .mo-three{display:grid;grid-template-columns:repeat(3,1fr);gap:20px}
        .mo-row-item{padding:18px 20px;background:#fff;border:1px solid #e8e8e6;border-radius:14px;transition:box-shadow .2s}
        .mo-row-item:hover{box-shadow:0 6px 20px rgba(0,0,0,.07)}
        .mo-modules{display:grid;grid-template-columns:repeat(6,1fr);gap:12px}
        .mo-mod{background:#fff;border:1px solid #e8e8e6;border-radius:14px;padding:20px 12px;text-align:center;cursor:pointer;transition:all .2s}
        .mo-mod:hover{border-color:#22c55e;box-shadow:0 6px 20px rgba(34,197,94,.1);transform:translateY(-3px)}
        @media(max-width:900px){.mo-two,.mo-three{grid-template-columns:1fr}.mo-modules{grid-template-columns:repeat(3,1fr)}.mo-stats{grid-template-columns:1fr 1fr}}
        @media(max-width:600px){.mo-stats{grid-template-columns:1fr}.mo-modules{grid-template-columns:repeat(2,1fr)}}
      `}</style>

      {/* ══ HERO ══ */}
      <div style={{
        background:"#1a1a1a",
        backgroundImage:"linear-gradient(135deg,#1a1a1a 0%,#0f2410 40%,#1a1a1a 70%,#0a1a0e 100%)",
        backgroundSize:"300% 300%",
        animation:"hero-gradient 12s ease infinite",
        position:"relative",overflow:"hidden",padding:"56px 0 48px",
      }}>
        {/* animated orbs */}
        <div style={{position:"absolute",top:-80,right:-60,width:400,height:400,borderRadius:"50%",
          background:"radial-gradient(circle,rgba(34,197,94,.22) 0%,transparent 65%)",
          animation:"hero-orb 10s ease-in-out infinite",pointerEvents:"none"}}/>
        <div style={{position:"absolute",bottom:-100,left:-40,width:320,height:320,borderRadius:"50%",
          background:"radial-gradient(circle,rgba(34,197,94,.12) 0%,transparent 65%)",
          animation:"hero-orb2 14s ease-in-out infinite",pointerEvents:"none"}}/>
        {/* sweep shimmer */}
        <div style={{position:"absolute",inset:0,background:"linear-gradient(105deg,transparent 35%,rgba(34,197,94,.04) 50%,transparent 65%)",
          backgroundSize:"200% 100%",animation:"hero-gradient 6s linear infinite",pointerEvents:"none"}}/>

        <div className="mo-inner" style={{position:"relative",zIndex:1,textAlign:"center"}}>
          <div style={{display:"flex",alignItems:"center",justifyContent:"center",gap:8,marginBottom:20}}>
            <div style={{width:8,height:8,borderRadius:"50%",background:"#22c55e",boxShadow:"0 0 12px rgba(34,197,94,.6)"}}/>
            <span style={{fontSize:11,color:"rgba(255,255,255,.4)",fontWeight:700,textTransform:"uppercase",letterSpacing:3}}>
              ҶДММ «Бурҷи Бохтар» · Омор · Дар вақти воқеӣ
            </span>
          </div>
          <div style={{fontSize:"clamp(36px,5vw,60px)",fontWeight:900,color:"#fff",letterSpacing:-2,lineHeight:1,marginBottom:8}}>
            {fmtM(totalBal)}
          </div>
          <div style={{fontSize:14,color:"rgba(255,255,255,.4)",marginBottom:36}}>Умумий баланс · {new Date().toLocaleDateString("ru",{day:"numeric",month:"long",year:"numeric"})}</div>

          {/* 4 hero mini-stats */}
          <div style={{display:"inline-grid",gridTemplateColumns:"repeat(4,1fr)",gap:0,border:"1px solid rgba(255,255,255,.1)",borderRadius:16,overflow:"hidden",background:"rgba(255,255,255,.04)"}}>
            {[
              {l:"Фурӯши хонаҳо",v:fmtM(salesIncomeAll)},
              {l:"Хонаҳо фурӯхта",v:sold.length+" хона"},
              {l:"Лоиҳаҳо",v:active.length+" лоиҳа"},
              {l:"Курс USD",v:rate.toFixed(2)+" TJS"},
            ].map((k,i)=>(
              <div key={k.l} style={{padding:"16px 28px",borderLeft:i>0?"1px solid rgba(255,255,255,.08)":"none",textAlign:"center"}}>
                <div style={{fontSize:9,color:"rgba(255,255,255,.3)",fontWeight:700,textTransform:"uppercase",letterSpacing:1.5,marginBottom:8}}>{k.l}</div>
                <div style={{fontSize:16,fontWeight:800,color:"#22c55e"}}>{k.v}</div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* ══ S1: ФУРӮШИ ХОНАҲО ══ */}
      <div className="mo-section">
        <div className="mo-inner">
          <div className="mo-sec-tag">01 · Фурӯши хонаҳо</div>
          <div style={{display:"flex",alignItems:"flex-end",justifyContent:"space-between",flexWrap:"wrap",gap:12,marginBottom:8}}>
            <div className="mo-title">Фурӯш ва пардохтҳо</div>
            <ExportRow getRows={()=>({title:"Фурӯши хонаҳо",headers:["Лоиҳа","Фурӯхта","Брон","Холӣ","Пардохта TJS"],rows:active.map(p=>{const pa=getApts(p.id);const s=pa.filter(a=>a.status==="sold").length;const r=pa.filter(a=>a.status==="res").length;const f=pa.filter(a=>a.status==="free").length;const paid=pa.reduce((sum,a)=>sum+(payments[a.id]??[]).reduce((x:number,py:any)=>x+py.sumTJS,0),0);return[p.name,String(s),String(r),String(f),fmtM(paid)];})})}/></div>
          <div className="mo-sub">Статистикаи хонаҳо, пардохт ва лоиҳаҳо</div>

          {/* 4 big stats */}
          <div className="mo-stats" style={{gridTemplateColumns:"repeat(4,1fr)",border:"1px solid #e8e8e6",borderRadius:16,overflow:"hidden",background:"#fff",boxShadow:"0 1px 6px rgba(0,0,0,.04)",marginBottom:40}}>
            {[
              {l:"Пардохта TJS",  v:fmtM(salesIncomeAll), s:`${sold.length} хона фурӯхта`, a:true},
              {l:"Қисмпардохт",   v:fmtM(salesDebt),      s:"Пардохт нашудааст",          w:salesDebt>0},
              {l:"Потенсиал",     v:fmtM(salesPotential), s:`${free.length} хонаи холӣ`,  a:false},
              {l:"Ҳолати брон",   v:res.length+" хона",   s:`${res.length} мизоҷ`,        a:false},
            ].map(k=>(
              <div key={k.l} className="mo-stat">
                <div className="mo-stat-lbl">{k.l}</div>
                <div className={`mo-stat-val ${(k as any).a?"mo-stat-accent":(k as any).w?"mo-stat-warn":""}`}>{k.v}</div>
                <div className="mo-stat-sub">{k.s}</div>
              </div>
            ))}
          </div>

          {/* Charts row */}
          <div className="mo-two" style={{marginBottom:36}}>
            <div className="mo-chart-wrap">
              <div className="mo-chart-lbl">Ҳолати хонаҳо</div>
              <div style={{height:220}}><canvas ref={refStatus}/></div>
            </div>
            <div className="mo-chart-wrap">
              <div className="mo-chart-lbl">Пардохти моҳона · TJS</div>
              <div style={{height:220}}><canvas ref={refSales6}/></div>
            </div>
          </div>

          {/* Project progress */}
          <div className="mo-chart-wrap">
            <div className="mo-chart-lbl">Прогресси лоиҳаҳо</div>
            {active.slice(0,5).map(p=>{
              const pa=getApts(p.id),s=pa.filter(a=>a.status==="sold").length;
              const pct=pa.length>0?Math.round(s/pa.length*100):0;
              const paid=pa.reduce((sum,a)=>sum+(payments[a.id]??[]).reduce((x:number,py:any)=>x+py.sumTJS,0),0);
              return(
                <div key={p.id} className="mo-prog-row" onClick={()=>nav("/crm")} style={{cursor:"pointer"}}>
                  <span style={{fontSize:16,flexShrink:0}}>{p.icon}</span>
                  <span style={{fontSize:12,fontWeight:600,color:"#1a1a1a",width:120,flexShrink:0,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{p.name}</span>
                  <div className="mo-prog-bar-wrap"><div className="mo-prog-bar" style={{width:`${pct}%`}}/></div>
                  <span style={{fontSize:11,fontWeight:700,color:"#1a1a1a",minWidth:36,textAlign:"right"}}>{pct}%</span>
                  <span style={{fontSize:10,color:"#22c55e",fontWeight:700,minWidth:90,textAlign:"right",flexShrink:0}}>{fmtM(paid)}</span>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* ══ S2: МОЛИЯ ══ */}
      {hasAccess("finance","view")&&(
        <div className="mo-section" style={{background:"#fff"}}>
          <div className="mo-inner">
            <div className="mo-sec-tag">02 · Молия</div>
            <div style={{display:"flex",alignItems:"flex-end",justifyContent:"space-between",flexWrap:"wrap",gap:12,marginBottom:8}}>
              <div className="mo-title">Даромад ва харҷи молия</div>
              <ExportRow getRows={()=>({title:"Молия",headers:["Сана","Намуд","Категория","TJS"],rows:financeTx.slice(0,200).map(t=>[t.date||"",t.type==="income"?"Даромад":"Харҷ",CAT_L[t.category]||t.category,fmtM(t.amountTJS)])})}/></div>
            <div className="mo-sub">Умумии молиявии 6 моҳи охир</div>

            <div className="mo-stats" style={{gridTemplateColumns:"repeat(3,1fr)",border:"1px solid #e8e8e6",borderRadius:16,overflow:"hidden",boxShadow:"0 1px 6px rgba(0,0,0,.04)",marginBottom:40}}>
              {[
                {l:"Умумий даромад TJS",v:fmtM(totalIncome),  a:true},
                {l:"Умумий харҷ TJS",  v:fmtM(totalExpense), w:false},
                {l:"Фоида TJS",        v:fmtM(totalBal),      a:totalBal>=0, w:totalBal<0},
              ].map(k=>(
                <div key={k.l} className="mo-stat">
                  <div className="mo-stat-lbl">{k.l}</div>
                  <div className={`mo-stat-val ${k.a?"mo-stat-accent":k.w?"mo-stat-warn":""}`}>{k.v}</div>
                </div>
              ))}
            </div>

            <div className="mo-chart-wrap">
              <div className="mo-chart-lbl">Даромад vs Харҷ · 6 моҳ · TJS</div>
              <div style={{height:260}}><canvas ref={refMonTJS}/></div>
            </div>
          </div>
        </div>
      )}

      {/* ══ S3: ИСТЕҲСОЛОТ + АНБОР ══ */}
      <div className="mo-section">
        <div className="mo-inner">
          <div className="mo-sec-tag">03 · Истеҳсолот ва Анбор</div>
          <div style={{display:"flex",alignItems:"flex-end",justifyContent:"space-between",flexWrap:"wrap",gap:12,marginBottom:8}}>
            <div className="mo-title">Истеҳсолот ва захираи мол</div>
            <ExportRow getRows={()=>({title:"Истеҳсолот",headers:["Рақам","Сана","м³","Вазъ"],rows:batches.slice(0,100).map(b=>[b.batchNumber||"",b.date||"",String(b.volumeM3),b.status])})}/></div>
          <div className="mo-sub">Дархостҳои истеҳсолот ва вазъи анбор</div>

          <div className="mo-two" style={{marginBottom:40}}>
            {/* Production */}
            <div>
              <div className="mo-stats" style={{gridTemplateColumns:"repeat(3,1fr)",border:"1px solid #e8e8e6",borderRadius:16,overflow:"hidden",background:"#fff",boxShadow:"0 1px 6px rgba(0,0,0,.04)",marginBottom:20}}>
                {[{l:"Дархостҳо",v:batches.length+""},{l:"Истеҳсол",v:totalM3.toLocaleString("ru")+" м³"},{l:"Фиристода",v:shippedM3.toLocaleString("ru")+" м³"}].map(k=>(
                  <div key={k.l} className="mo-stat">
                    <div className="mo-stat-lbl">{k.l}</div>
                    <div className="mo-stat-val" style={{fontSize:24}}>{k.v}</div>
                  </div>
                ))}
              </div>
              <div className="mo-chart-wrap">
                <div className="mo-chart-lbl">Охирин дархостҳо · м³</div>
                <div style={{height:200}}><canvas ref={refProd}/></div>
              </div>
            </div>

            {/* Warehouse */}
            <div>
              <div className="mo-stats" style={{gridTemplateColumns:"repeat(3,1fr)",border:"1px solid #e8e8e6",borderRadius:16,overflow:"hidden",background:"#fff",boxShadow:"0 1px 6px rgba(0,0,0,.04)",marginBottom:20}}>
                {[{l:"Позицияҳо",v:stock.length,w:false},{l:"Захираи кам",v:lowStock,w:lowStock>0},{l:"Критикӣ",v:(critStock as any[]).length,w:(critStock as any[]).length>0}].map(k=>(
                  <div key={k.l} className="mo-stat">
                    <div className="mo-stat-lbl">{k.l}</div>
                    <div className={`mo-stat-val ${k.w?"mo-stat-warn":""}`} style={{fontSize:28}}>{k.v}</div>
                  </div>
                ))}
              </div>
              {/* Critical stock list */}
              <div className="mo-chart-wrap">
                <div className="mo-chart-lbl">Захираи критикӣ</div>
                {(critStock as any[]).length===0
                  ?<div style={{fontSize:12,color:"#22c55e",padding:"12px 0"}}>✓ Ҳамаи захираҳо меъёр</div>
                  :(critStock as any[]).slice(0,5).map((s:any)=>(
                    <div key={s.id} className="mo-prog-row">
                      <span style={{fontSize:12,color:"#1a1a1a",flex:1}}>{s.name}</span>
                      <span style={{fontSize:11,color:"#dc2626",fontWeight:700}}>{s.currentQty} {s.unit}</span>
                    </div>
                  ))}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* ══ S4: ВАЗИФАҲО + ОГОҲИҲО ══ */}
      <div className="mo-section" style={{background:"#fff"}}>
        <div className="mo-inner">
          <div className="mo-sec-tag">04 · Вазифаҳо ва Огоҳиҳо</div>
          <div className="mo-title" style={{marginBottom:8}}>Вазифаҳо ва хабарҳо</div>
          <div className="mo-sub">Вазъи иҷрои вазифаҳо ва огоҳиҳои муҳим</div>

          <div className="mo-two">
            {/* Tasks */}
            <div>
              <div className="mo-stats" style={{gridTemplateColumns:"repeat(4,1fr)",border:"1px solid #e8e8e6",borderRadius:16,overflow:"hidden",background:"#f7f7f5",boxShadow:"0 1px 6px rgba(0,0,0,.04)",marginBottom:20}}>
                {[
                  {l:"Умумӣ",  v:tasks.length,                                             w:false},
                  {l:"Таъхир", v:urgTasks,                                                  w:urgTasks>0},
                  {l:"Иҷро",   v:tasks.filter((t:any)=>t.status==="in_progress").length,   w:false},
                  {l:"Тамом",  v:tasks.filter((t:any)=>t.status==="done").length,           w:false},
                ].map(k=>(
                  <div key={k.l} className="mo-stat">
                    <div className="mo-stat-lbl">{k.l}</div>
                    <div className={`mo-stat-val ${k.w?"mo-stat-warn":""}`} style={{fontSize:32}}>{k.v}</div>
                  </div>
                ))}
              </div>
              <button onClick={()=>nav("/tasks")} style={{padding:"10px 24px",borderRadius:12,background:"#1a1a1a",color:"#fff",border:"none",fontSize:12,fontWeight:700,cursor:"pointer",transition:"background .15s"}}
                onMouseOver={e=>(e.currentTarget.style.background="#333")} onMouseOut={e=>(e.currentTarget.style.background="#1a1a1a")}>
                Ҳамаи вазифаҳо →
              </button>
            </div>

            {/* Alerts + Log */}
            <div style={{display:"flex",flexDirection:"column",gap:16}}>
              <div className="mo-chart-wrap">
                <div className="mo-chart-lbl">Огоҳиҳо</div>
                {alerts.length===0
                  ?<div style={{fontSize:12,color:"#22c55e",padding:"8px 0"}}>✓ Ҳама хуб аст</div>
                  :alerts.map((a,i)=>(
                    <div key={i} style={{background:a.bg,borderRadius:9,padding:"9px 12px",fontSize:11,color:a.tc,display:"flex",gap:8,marginBottom:7,lineHeight:1.4}}>
                      <span>{a.icon}</span><span>{a.text}</span>
                    </div>
                  ))}
              </div>
              <div className="mo-chart-wrap" style={{flex:1}}>
                <div style={{display:"flex",justifyContent:"space-between",marginBottom:12}}>
                  <div className="mo-chart-lbl" style={{margin:0}}>Охирин амалиётҳо</div>
                  <button onClick={()=>nav("/log")} style={{fontSize:10,color:"#94a3b8",background:"none",border:"none",cursor:"pointer"}}>Ҳама →</button>
                </div>
                {(logs as any[]).slice(0,5).map((l:any)=>(
                  <div key={l.id} className="mo-prog-row">
                    <div style={{width:6,height:6,borderRadius:"50%",background:l.color,flexShrink:0}}/>
                    <div style={{flex:1,minWidth:0}}>
                      <div style={{fontSize:11,fontWeight:600,color:"#1a1a1a",overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{l.action}</div>
                      <div style={{fontSize:9,color:"#94a3b8"}}>{l.detail}</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* ══ S5: МОДУЛҲО ══ */}
      <div className="mo-section">
        <div className="mo-inner">
          <div className="mo-sec-tag">05 · Системаи ERP</div>
          <div className="mo-title" style={{marginBottom:8}}>Ҳамаи модулҳо</div>
          <div className="mo-sub">Ба ҳар модул клик кунед</div>
          <div className="mo-modules">
            {modules.map(m=>(
              <div key={m.key} className="mo-mod" onClick={()=>nav(m.href)}>
                <div style={{fontSize:28,marginBottom:10}}>{m.icon}</div>
                <div style={{fontSize:11,fontWeight:700,color:"#1a1a1a"}}>{m.name}</div>
              </div>
            ))}
          </div>
        </div>
      </div>

    </div>
  );
}
