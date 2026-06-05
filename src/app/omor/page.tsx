"use client";
import { useEffect, useState, useRef, useCallback } from "react";
import { useRouter } from "next/navigation";
import NavbarDark from "@/components/layout/NavbarDark";
import { useStore } from "@/lib/store";
import { useAuthStore } from "@/lib/authStore";
import { aptTotalPrice } from "@/lib/utils";
import { Chart, registerables } from "chart.js";
import "../omor.css";

/* ─── Formatters ──────────────────────────── */
const fmtM = (n: number) => {
  const a = Math.abs(n), s = n < 0 ? "−" : "";
  if (a >= 1e6) return s + (a / 1e6).toFixed(2) + " М TJS";
  if (a >= 1e3) return s + (a / 1e3).toFixed(1) + " К TJS";
  return s + a.toLocaleString("ru") + " TJS";
};
const fmtU = (n: number) => {
  const a = Math.abs(n), s = n < 0 ? "−$" : "$";
  if (a >= 1e6) return s + (a / 1e6).toFixed(2) + " М";
  if (a >= 1e3) return s + (a / 1e3).toFixed(1) + " К";
  return s + a.toLocaleString("ru");
};
const fmtN = (n: number) => Math.round(n).toLocaleString("ru");

/* ─── Chart theme ─────────────────────────── */
const CT = {
  tooltip: {
    backgroundColor: "rgba(15,23,42,.92)", titleColor: "#fff",
    bodyColor: "rgba(255,255,255,.7)", borderColor: "rgba(255,255,255,.08)",
    borderWidth: 1, padding: 12, cornerRadius: 10,
  },
  ticks: { color: "#94a3b8", font: { family: "Inter, sans-serif", size: 10 } },
  grid:  { color: "rgba(0,0,0,.045)" },
  anim:  { duration: 900, easing: "easeInOutQuart" as const },
};
const makeGrad = (
  canvas: HTMLCanvasElement, r: number, g: number, b: number, a0 = 0.4, a1 = 0.02,
) => {
  const ctx = canvas.getContext("2d")!;
  const gr  = ctx.createLinearGradient(0, 0, 0, 320);
  gr.addColorStop(0, `rgba(${r},${g},${b},${a0})`);
  gr.addColorStop(1, `rgba(${r},${g},${b},${a1})`);
  return gr;
};

/* ─── Section header ──────────────────────── */
function SH({ icon, label, color, href, btnLabel = "Кушодан →", onNav }: {
  icon: string; label: string; color: string;
  href: string; btnLabel?: string; onNav: (h: string) => void;
}) {
  return (
    <div className="omor-sec-hdr">
      <span className="omor-pill" style={{ background: `${color}1a`, borderColor: `${color}35`, color }}>
        {icon} {label}
      </span>
      <div className="omor-sec-hdr-line" />
      <button
        onClick={() => onNav(href)}
        style={{ fontSize: 11, color, fontWeight: 700, background: "none", border: "none", cursor: "pointer", whiteSpace: "nowrap", opacity: .8 }}
        onMouseOver={e => (e.currentTarget.style.opacity = "1")}
        onMouseOut={e  => (e.currentTarget.style.opacity = ".8")}
      >{btnLabel}</button>
    </div>
  );
}

/* ─── KPI card ────────────────────────────── */
function KPI({ label, value, sub, color, delay = 0 }: {
  label: string; value: string; sub?: string; color: string; delay?: number;
}) {
  return (
    <div className="omor-kpi" style={{ "--kc": color, animationDelay: `${delay}s` } as React.CSSProperties}>
      <div style={{ fontSize: 10, color: "#94a3b8", marginBottom: 5 }}>{label}</div>
      <div className="omor-kpi-val" style={{ fontSize: 15, fontWeight: 800, color, lineHeight: 1.2 }}>{value}</div>
      {sub && <div style={{ fontSize: 9, color: "#cbd5e1", marginTop: 5 }}>{sub}</div>}
    </div>
  );
}

/* ═══════════════════════════════════════════
   PAGE
═══════════════════════════════════════════ */
export default function OmorPage() {
  const router = useRouter();
  const nav    = useCallback((h: string) => router.push(h), [router]);

  const { projects, getApts, payments, financeTx, batches, stock, tasks, logs, usdRate } = useStore();
  const { currentUser, hasAccess, isLoggedIn } = useAuthStore();
  const [mounted, setMounted] = useState(false);

  /* chart canvas refs */
  const refStatus  = useRef<HTMLCanvasElement>(null);
  const refSales6  = useRef<HTMLCanvasElement>(null);
  const refMonTJS  = useRef<HTMLCanvasElement>(null);
  const refMonUSD  = useRef<HTMLCanvasElement>(null);
  const refCat     = useRef<HTMLCanvasElement>(null);
  const refProd    = useRef<HTMLCanvasElement>(null);

  /* chart instance refs */
  const instStatus = useRef<Chart | null>(null);
  const instSales6 = useRef<Chart | null>(null);
  const instMonTJS = useRef<Chart | null>(null);
  const instMonUSD = useRef<Chart | null>(null);
  const instCat    = useRef<Chart | null>(null);
  const instProd   = useRef<Chart | null>(null);

  useEffect(() => {
    Chart.register(...registerables);
    useAuthStore.persist.rehydrate();
    useStore.persist.rehydrate();
    setMounted(true);
  }, []);

  /* ── CRM ─────────────────────────────── */
  const active  = mounted ? projects.filter(p => !p.status || p.status === "active") : [];
  const allApts = active.flatMap(p => getApts(p.id));
  const sold    = allApts.filter(a => a.status === "sold");
  const res     = allApts.filter(a => a.status === "res");
  const free    = allApts.filter(a => a.status === "free");

  const allPay      = Object.values(payments).flat();
  const salesPaidTJS = allPay.filter(p => p.currency === "TJS").reduce((a, p) => a + p.sumTJS,  0);
  const salesPaidUSD = allPay.filter(p => p.currency === "USD").reduce((a, p) => a + p.sumOrig, 0);
  const salesDebt    = sold.reduce((s, a) => {
    const t = aptTotalPrice(a.area, a.pricePerSqm);
    const p = (payments[a.id] ?? []).reduce((x, py) => x + py.sumTJS, 0);
    return s + Math.max(0, t - p);
  }, 0);
  const potential = free.reduce((s, a) => s + aptTotalPrice(a.area, a.pricePerSqm), 0);

  /* ── Finance per currency ────────────── */
  const rate = usdRate || 10.92;

  /* Master balance (all currencies → TJS) */
  const mIncTJS = financeTx.filter(t => t.type === "income") .reduce((a, t) => a + t.amountTJS, 0);
  const mExpTJS = financeTx.filter(t => t.type === "expense").reduce((a, t) => a + t.amountTJS, 0);
  const mBal    = mIncTJS - mExpTJS;

  /* TJS-only */
  const tIncTJS = financeTx.filter(t => t.type === "income"  && t.currency === "TJS").reduce((a, t) => a + t.amount, 0);
  const tExpTJS = financeTx.filter(t => t.type === "expense" && t.currency === "TJS").reduce((a, t) => a + t.amount, 0);
  const tBalTJS = tIncTJS - tExpTJS;

  /* USD-only */
  const uIncUSD = financeTx.filter(t => t.type === "income"  && t.currency === "USD").reduce((a, t) => a + t.amount, 0);
  const uExpUSD = financeTx.filter(t => t.type === "expense" && t.currency === "USD").reduce((a, t) => a + t.amount, 0);
  const uBalUSD = uIncUSD - uExpUSD;

  /* ── Production ──────────────────────── */
  const totalM3   = batches.reduce((a, b) => a + b.volumeM3, 0);
  const shippedM3 = batches.filter(b => b.status === "shipped").reduce((a, b) => a + b.volumeM3, 0);
  const lowStock  = stock.filter(s => s.currentQty < s.minQty * 0.5).length;
  const critStock = stock.filter(s => s.currentQty < s.minQty * 0.3);
  const urgTasks  = tasks.filter(t => t.status !== "done" && (t.priority === "urgent" || new Date(t.dueDate) < new Date())).length;

  /* ── Monthly (6 months) ──────────────── */
  const months6 = Array.from({ length: 6 }, (_, i) => {
    const d = new Date(); d.setMonth(d.getMonth() - (5 - i));
    const key   = d.toISOString().slice(0, 7);
    const label = d.toLocaleDateString("ru", { month: "short" });
    const inc    = financeTx.filter(t => t.type === "income"  && t.date?.startsWith(key)).reduce((a, t) => a + t.amountTJS, 0);
    const exp    = financeTx.filter(t => t.type === "expense" && t.date?.startsWith(key)).reduce((a, t) => a + t.amountTJS, 0);
    const incU   = financeTx.filter(t => t.type === "income"  && t.currency === "USD" && t.date?.startsWith(key)).reduce((a, t) => a + t.amount, 0);
    const expU   = financeTx.filter(t => t.type === "expense" && t.currency === "USD" && t.date?.startsWith(key)).reduce((a, t) => a + t.amount, 0);
    const sales  = allPay.filter(p => p.date?.startsWith(key)).reduce((a, p) => a + p.sumTJS, 0);
    return { label, inc, exp, incU, expU, sales };
  });

  const CAT_C: Record<string, string> = {
    sales:"#25C26E", production:"#f59e0b", materials:"#3b82f6",
    salaries:"#8b5cf6", transport:"#f97316", admin:"#94a3b8",
    other:"#d1d5db", purchase:"#06b6d4",
  };
  const CAT_L: Record<string, string> = {
    sales:"Фурӯш", production:"Истеҳсолот", materials:"Ашёи хом",
    salaries:"Маош", transport:"Нақлиёт", admin:"Идора", other:"Дигар", purchase:"Харид",
  };

  /* ── Charts ──────────────────────────── */
  useEffect(() => {
    if (!mounted) return;

    /* Apartment status — donut */
    if (refStatus.current) {
      instStatus.current?.destroy();
      instStatus.current = new Chart(refStatus.current, {
        type: "doughnut",
        data: {
          labels: ["Фурӯхта", "Брон", "Холӣ"],
          datasets: [{ data: [sold.length, res.length, free.length], backgroundColor: ["#ef4444","#f59e0b","#25C26E"], borderWidth: 3, borderColor: "#fff", hoverOffset: 14, borderRadius: 5 }],
        },
        options: {
          responsive: true, maintainAspectRatio: false, cutout: "65%", animation: { ...CT.anim, animateRotate: true },
          plugins: {
            legend: { position: "bottom", labels: { font: { family: "Inter", size: 11 }, padding: 14, usePointStyle: true, pointStyleWidth: 9 } },
            tooltip: { ...CT.tooltip, callbacks: { label: ctx => ` ${ctx.label}: ${ctx.raw} хона (${allApts.length ? Math.round(+ctx.raw / allApts.length * 100) : 0}%)` } },
          },
        },
      });
    }

    /* Sales 6-month — bar */
    if (refSales6.current) {
      instSales6.current?.destroy();
      const g = makeGrad(refSales6.current, 37, 194, 110, 0.9, 0.55);
      instSales6.current = new Chart(refSales6.current, {
        type: "bar",
        data: { labels: months6.map(m => m.label), datasets: [{ label: "Пардохт TJS", data: months6.map(m => m.sales), backgroundColor: g, borderRadius: 8, borderSkipped: false }] },
        options: {
          responsive: true, maintainAspectRatio: false, animation: CT.anim,
          plugins: { legend: { display: false }, tooltip: { ...CT.tooltip, callbacks: { label: ctx => ` ${fmtM(ctx.raw as number)}` } } },
          scales: { y: { ticks: { ...CT.ticks, callback: v => fmtM(+v) }, grid: CT.grid, border: { display: false } }, x: { ticks: CT.ticks, grid: { display: false }, border: { display: false } } },
        },
      });
    }

    /* Finance TJS monthly — line */
    if (refMonTJS.current) {
      instMonTJS.current?.destroy();
      const gI = makeGrad(refMonTJS.current, 37, 194, 110);
      const gE = makeGrad(refMonTJS.current, 239, 68, 68);
      instMonTJS.current = new Chart(refMonTJS.current, {
        type: "line",
        data: {
          labels: months6.map(m => m.label),
          datasets: [
            { label: "Даромад", data: months6.map(m => m.inc), borderColor: "#25C26E", backgroundColor: gI, fill: true, tension: 0.45, borderWidth: 2.5, pointRadius: 5, pointHoverRadius: 8, pointBackgroundColor: "#fff", pointBorderColor: "#25C26E", pointBorderWidth: 2.5 },
            { label: "Харҷ",    data: months6.map(m => m.exp), borderColor: "#ef4444", backgroundColor: gE, fill: true, tension: 0.45, borderWidth: 2.5, pointRadius: 5, pointHoverRadius: 8, pointBackgroundColor: "#fff", pointBorderColor: "#ef4444", pointBorderWidth: 2.5 },
          ],
        },
        options: {
          responsive: true, maintainAspectRatio: false, animation: CT.anim, interaction: { mode: "index", intersect: false },
          plugins: {
            legend: { position: "top", labels: { font: { family: "Inter", size: 11 }, boxWidth: 10, padding: 12, usePointStyle: true, pointStyleWidth: 9 } },
            tooltip: { ...CT.tooltip, callbacks: { label: ctx => ` ${ctx.dataset.label}: ${fmtM(ctx.raw as number)}` } },
          },
          scales: { y: { ticks: { ...CT.ticks, callback: v => fmtM(+v) }, grid: CT.grid, border: { display: false } }, x: { ticks: CT.ticks, grid: { display: false }, border: { display: false } } },
        },
      });
    }

    /* Finance USD monthly — grouped bar */
    if (refMonUSD.current) {
      instMonUSD.current?.destroy();
      instMonUSD.current = new Chart(refMonUSD.current, {
        type: "bar",
        data: {
          labels: months6.map(m => m.label),
          datasets: [
            { label: "Даромад $", data: months6.map(m => m.incU), backgroundColor: "rgba(59,130,246,.8)", borderRadius: 6, borderSkipped: false },
            { label: "Харҷ $",    data: months6.map(m => m.expU), backgroundColor: "rgba(239,68,68,.75)",  borderRadius: 6, borderSkipped: false },
          ],
        },
        options: {
          responsive: true, maintainAspectRatio: false, animation: CT.anim, interaction: { mode: "index", intersect: false },
          plugins: {
            legend: { position: "top", labels: { font: { family: "Inter", size: 11 }, boxWidth: 10, padding: 10, usePointStyle: true } },
            tooltip: { ...CT.tooltip, callbacks: { label: ctx => ` ${ctx.dataset.label}: ${fmtU(ctx.raw as number)}` } },
          },
          scales: { y: { ticks: { ...CT.ticks, callback: v => fmtU(+v) }, grid: CT.grid, border: { display: false } }, x: { ticks: CT.ticks, grid: { display: false }, border: { display: false } } },
        },
      });
    }

    /* Expense categories — donut */
    const byCat = Object.entries(
      financeTx.filter(t => t.type === "expense").reduce((acc, t) => { acc[t.category] = (acc[t.category] || 0) + t.amountTJS; return acc; }, {} as Record<string, number>)
    ).sort((a, b) => b[1] - a[1]).slice(0, 6);
    if (refCat.current && byCat.length) {
      instCat.current?.destroy();
      instCat.current = new Chart(refCat.current, {
        type: "doughnut",
        data: { labels: byCat.map(([k]) => CAT_L[k] ?? k), datasets: [{ data: byCat.map(([, v]) => v), backgroundColor: byCat.map(([k]) => CAT_C[k] ?? "#ccc"), borderWidth: 3, borderColor: "#fff", hoverOffset: 12, borderRadius: 4 }] },
        options: {
          responsive: true, maintainAspectRatio: false, cutout: "62%", animation: { ...CT.anim, animateRotate: true },
          plugins: {
            legend: { position: "right", labels: { font: { family: "Inter", size: 10 }, boxWidth: 10, padding: 9, usePointStyle: true } },
            tooltip: { ...CT.tooltip, callbacks: { label: ctx => ` ${ctx.label}: ${fmtM(ctx.raw as number)}` } },
          },
        },
      });
    }

    /* Production — line */
    const last10 = [...batches].reverse().slice(0, 10);
    if (refProd.current && last10.length) {
      instProd.current?.destroy();
      const gP = makeGrad(refProd.current, 245, 158, 11);
      instProd.current = new Chart(refProd.current, {
        type: "line",
        data: {
          labels: last10.map(b => b.batchNumber?.slice(-6) || b.date),
          datasets: [{
            label: "Ҳаҷм м³", data: last10.map(b => b.volumeM3),
            borderColor: "#f59e0b", backgroundColor: gP, fill: true, tension: 0.45, borderWidth: 2.5,
            pointRadius: 5, pointHoverRadius: 9,
            pointBackgroundColor: last10.map(b => b.status === "shipped" ? "#25C26E" : b.status === "done" ? "#f59e0b" : "#94a3b8"),
            pointBorderColor: "#fff", pointBorderWidth: 2.5,
          }],
        },
        options: {
          responsive: true, maintainAspectRatio: false, animation: CT.anim,
          plugins: {
            legend: { display: false },
            tooltip: {
              ...CT.tooltip, callbacks: {
                label: ctx => ` ${ctx.raw} м³`,
                afterLabel: ctx => { const b = last10[ctx.dataIndex]; return `${b.destination || ""} · ${b.status === "shipped" ? "✓ Фиристода" : b.status === "done" ? "Тайёр" : "Дар иҷро"}`; },
              },
            },
          },
          scales: { y: { ticks: { ...CT.ticks, callback: v => v + " м³" }, grid: CT.grid, border: { display: false } }, x: { ticks: CT.ticks, grid: { display: false }, border: { display: false } } },
        },
      });
    }

    return () => {
      instStatus.current?.destroy(); instSales6.current?.destroy();
      instMonTJS.current?.destroy(); instMonUSD.current?.destroy();
      instCat.current?.destroy();    instProd.current?.destroy();
    };
  }, [mounted, financeTx.length, batches.length, allApts.length, allPay.length]);

  /* ── Guards ───────────────────────────── */
  if (!mounted) return null;
  if (!isLoggedIn || !currentUser) return null;
  if (!hasAccess("crm", "view")) return (
    <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", background: "#0f172a", gap: 14 }}>
      <div style={{ fontSize: 40 }}>🔒</div>
      <div style={{ color: "#fff", fontWeight: 700 }}>Дастрасӣ маҳдуд</div>
    </div>
  );

  const modules = [
    { key: "crm",        icon: "🏢", name: "Фурӯши хонаҳо", color: "#eff6ff", href: "/crm" },
    { key: "production", icon: "🏭", name: "Истеҳсолот",     color: "#fff7ed", href: "/production" },
    { key: "warehouse",  icon: "📦", name: "Анбор",           color: "#fefce8", href: "/warehouse" },
    { key: "finance",    icon: "💰", name: "Молия",           color: "#fdf4ff", href: "/finance" },
    { key: "tasks",      icon: "✅", name: "Вазифаҳо",        color: "#f0f9ff", href: "/tasks" },
    { key: "sms",        icon: "📱", name: "SMS",             color: "#f0fdf4", href: "/sms" },
  ].filter(m => hasAccess(m.key as Parameters<typeof hasAccess>[0]));

  const alerts = [
    ...critStock.map(s => ({ icon: "🔴", text: `${s.name}: ${s.currentQty} ${s.unit} (мин ${s.minQty})`, bg: "#fef2f2", tc: "#dc2626" })),
    ...tasks.filter(t => t.status !== "done" && new Date(t.dueDate) < new Date()).slice(0, 2).map(t => ({ icon: "🟡", text: `Таъхир: ${t.title}`, bg: "#fefce8", tc: "#ca8a04" })),
    ...(salesDebt > 0 ? [{ icon: "💰", text: `Қисмпардохт: ${fmtM(salesDebt)}`, bg: "#fef2f2", tc: "#dc2626" }] : []),
    ...(batches.filter(b => b.status === "done").length > 0 ? [{ icon: "🟢", text: `${batches.filter(b => b.status === "done").length} дархост тайёр`, bg: "#f0fdf4", tc: "#16a34a" }] : []),
  ].slice(0, 5);

  /* ── inline style presets ─────────────── */
  const g2  = { display: "grid", gridTemplateColumns: "1fr 1fr",         gap: 16 } as React.CSSProperties;
  const g3  = { display: "grid", gridTemplateColumns: "repeat(3,1fr)",   gap: 12 } as React.CSSProperties;
  const g4  = { display: "grid", gridTemplateColumns: "repeat(4,1fr)",   gap: 12 } as React.CSSProperties;
  const sub = { fontSize: 9, color: "#94a3b8", marginBottom: 3, fontWeight: 600 };
  const tile = (c: string) => ({ background: "rgba(255,255,255,.7)", borderRadius: 12, padding: "10px 8px", textAlign: "center" as const, border: "1px solid rgba(0,0,0,.06)" });

  /* ── section header helper ── */
  const SecTitle = ({color,icon,label,href,btn="Кушодан →"}:{color:string;icon:string;label:string;href:string;btn?:string}) => (
    <div style={{display:"flex",alignItems:"center",gap:0,marginBottom:22}}>
      <div style={{width:4,height:32,borderRadius:4,background:color,marginRight:12,flexShrink:0}}/>
      <span style={{fontSize:15,fontWeight:800,color:"#0f172a",flex:1}}>{icon} {label}</span>
      <button onClick={()=>nav(href)} style={{fontSize:11,color:color,fontWeight:700,background:"none",border:`1px solid ${color}30`,borderRadius:20,padding:"4px 14px",cursor:"pointer",transition:"all .15s",whiteSpace:"nowrap"}}
        onMouseOver={e=>{e.currentTarget.style.background=color+"15"}}
        onMouseOut={e=>{e.currentTarget.style.background="none"}}>{btn}</button>
    </div>
  );

  /* ── big stat card ── */
  const BigStat = ({value,label,sub,color,icon,pct,delay=0}:{value:string;label:string;sub?:string;color:string;icon:string;pct?:number;delay?:number}) => (
    <div style={{background:"#fff",borderRadius:20,padding:"22px 20px",border:"1px solid rgba(0,0,0,.06)",boxShadow:"0 2px 12px rgba(0,0,0,.05)",position:"relative",overflow:"hidden",animation:`mn-fade .5s ease ${delay}s both`}}>
      <div style={{position:"absolute",top:0,left:0,right:0,height:3,background:color,borderRadius:"20px 20px 0 0"}}/>
      <div style={{position:"absolute",top:14,right:16,fontSize:24,opacity:.15}}>{icon}</div>
      <div style={{fontSize:10,color:"#94a3b8",fontWeight:700,textTransform:"uppercase",letterSpacing:"2px",marginBottom:10}}>{label}</div>
      <div style={{fontSize:32,fontWeight:900,color:"#0f172a",letterSpacing:-1.5,lineHeight:1,marginBottom:6}}>{value}</div>
      {sub&&<div style={{fontSize:11,color:color,fontWeight:600}}>{sub}</div>}
      {pct!==undefined&&(
        <div style={{marginTop:12}}>
          <div style={{height:4,borderRadius:2,background:"#f1f5f9",overflow:"hidden"}}>
            <div style={{height:"100%",width:`${pct}%`,background:color,borderRadius:2,transition:"width 1s ease"}}/>
          </div>
          <div style={{fontSize:9,color:"#94a3b8",marginTop:4,textAlign:"right"}}>{pct}%</div>
        </div>
      )}
    </div>
  );

  /* ── currency row card ── */
  const CurRow = ({label,tjs,usd,color}:{label:string;tjs:string;usd:string;color:string}) => (
    <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",padding:"12px 16px",borderRadius:14,background:"#f8fafc",border:"1px solid #e2e8f0",gap:12}}>
      <div style={{display:"flex",alignItems:"center",gap:10}}>
        <div style={{width:8,height:8,borderRadius:"50%",background:color,flexShrink:0}}/>
        <span style={{fontSize:11,color:"#64748b",fontWeight:500}}>{label}</span>
      </div>
      <div style={{display:"flex",gap:12}}>
        <span style={{fontSize:12,fontWeight:800,color:"#0f172a"}}>{tjs}</span>
        <span style={{fontSize:11,fontWeight:700,color:"#2563eb",opacity:.8}}>{usd}</span>
      </div>
    </div>
  );

  /* ══════════════════════════════════════
     RENDER
  ══════════════════════════════════════ */
  return (
    <div style={{background:"#f8fafc",minHeight:"100vh"}}>
      <NavbarDark />

      {/* ── keyframes injected inline ── */}
      <style>{`@keyframes mn-fade{from{opacity:0;transform:translateY(18px)}to{opacity:1;transform:translateY(0)}}`}</style>

      <div style={{ maxWidth: 1240, margin: "0 auto", padding: "24px 20px 56px" }}>

        {/* ══ PAGE HEADER ══ */}
        <div style={{background:"linear-gradient(135deg,#0f172a 0%,#1e293b 50%,#0f2410 100%)",borderRadius:24,padding:"32px 36px",marginBottom:24,position:"relative",overflow:"hidden",boxShadow:"0 20px 60px rgba(0,0,0,.18)",animation:"mn-fade .5s ease both"}}>
          {/* glow orbs */}
          <div style={{position:"absolute",top:-80,right:-60,width:280,height:280,borderRadius:"50%",background:"radial-gradient(circle,rgba(37,194,110,.2) 0%,transparent 70%)",pointerEvents:"none"}}/>
          <div style={{position:"absolute",bottom:-70,left:-40,width:220,height:220,borderRadius:"50%",background:"radial-gradient(circle,rgba(59,130,246,.15) 0%,transparent 70%)",pointerEvents:"none"}}/>

          {/* top row */}
          <div style={{display:"flex",alignItems:"center",gap:10,marginBottom:28,position:"relative",zIndex:1}}>
            <div style={{width:8,height:8,borderRadius:"50%",background:"#25C26E",animation:"mn-pulse 2s infinite",flexShrink:0}}/>
            <span style={{fontSize:10,color:"rgba(255,255,255,.4)",fontWeight:700,textTransform:"uppercase",letterSpacing:2}}>Омор · ҶДММ «Бурҷи Бохтар»</span>
            <span style={{marginLeft:"auto",fontSize:10,color:"rgba(255,255,255,.3)"}}>
              {new Date().toLocaleDateString("ru",{weekday:"long",day:"numeric",month:"long",year:"numeric"})}
            </span>
          </div>

          {/* 4 hero stats */}
          <div style={{display:"grid",gridTemplateColumns:"repeat(4,1fr)",gap:1,position:"relative",zIndex:1}} className="mn-hero-grid">
            {[
              {l:"Умумий баланс",v:fmtN(Math.abs(mBal)),u:"TJS",color:mBal>=0?"#4ade80":"#f87171",sign:mBal>=0?"+":"−"},
              {l:"Баланс USD",   v:fmtN(Math.abs(uBalUSD)),u:"USD",color:uBalUSD>=0?"#93c5fd":"#f87171",sign:uBalUSD>=0?"+$":"−$"},
              {l:"Даромад умумӣ",v:fmtM(mIncTJS),u:"",color:"#4ade80",sign:""},
              {l:"Харҷ умумӣ",   v:fmtM(mExpTJS),u:"",color:"#fca5a5",sign:""},
            ].map((k,i)=>(
              <div key={k.l} style={{padding:"0 24px",borderLeft:i>0?"1px solid rgba(255,255,255,.07)":"none",textAlign:"center"}}>
                <div style={{fontSize:9,color:"rgba(255,255,255,.3)",fontWeight:700,textTransform:"uppercase",letterSpacing:1.5,marginBottom:8}}>{k.l}</div>
                <div style={{fontSize:"clamp(18px,2.2vw,28px)",fontWeight:900,color:k.color,letterSpacing:-1,lineHeight:1}}>
                  {k.sign}{k.v}{k.u&&<span style={{fontSize:"40%",fontWeight:600,color:"rgba(255,255,255,.3)",marginLeft:4}}>{k.u}</span>}
                </div>
              </div>
            ))}
          </div>

          {/* income progress bar */}
          <div style={{marginTop:24,position:"relative",zIndex:1}}>
            <div style={{display:"flex",justifyContent:"space-between",marginBottom:6,fontSize:9,color:"rgba(255,255,255,.25)"}}>
              <span>↑ Даромад: {fmtM(mIncTJS)}</span>
              <span>↓ Харҷ: {fmtM(mExpTJS)}</span>
            </div>
            <div style={{height:5,borderRadius:3,background:"rgba(255,255,255,.1)",overflow:"hidden"}}>
              <div style={{height:"100%",width:`${mIncTJS>0?Math.min(mExpTJS/mIncTJS*100,100):0}%`,background:"linear-gradient(90deg,#25C26E,#16a34a)",borderRadius:3,transition:"width 1.2s cubic-bezier(.4,0,.2,1)"}}/>
            </div>
          </div>

          {/* bottom strip */}
          <div style={{display:"grid",gridTemplateColumns:"repeat(5,1fr)",marginTop:22,paddingTop:18,borderTop:"1px solid rgba(255,255,255,.07)",position:"relative",zIndex:1}}>
            {[
              {l:"Лоиҳаҳо",v:active.length,u:"",c:"#a78bfa"},
              {l:"Фурӯхта",v:sold.length,u:"хона",c:"#4ade80"},
              {l:"Брон",   v:res.length,  u:"хона",c:"#fbbf24"},
              {l:"Истеҳсол",v:totalM3.toFixed(0),u:"м³",c:"#fb923c"},
              {l:"Курс",  v:rate.toFixed(2),u:"TJS/$",c:"#93c5fd"},
            ].map((k,i)=>(
              <div key={k.l} style={{textAlign:"center",padding:"0 8px",borderLeft:i>0?"1px solid rgba(255,255,255,.07)":"none"}}>
                <div style={{fontSize:9,color:"rgba(255,255,255,.28)",marginBottom:5,textTransform:"uppercase",letterSpacing:1}}>{k.l}</div>
                <div style={{fontSize:18,fontWeight:900,color:k.c}}>{k.v} <span style={{fontSize:9,opacity:.5}}>{k.u}</span></div>
              </div>
            ))}
          </div>
        </div>

        {/* ══ S1: ФУРӮШИ ХОНАҲО ══ */}
        <div style={{background:"#fff",borderRadius:20,padding:"28px 28px 24px",marginBottom:20,border:"1px solid #e2e8f0",boxShadow:"0 1px 8px rgba(0,0,0,.04)",animation:"mn-fade .5s ease .08s both"}}>
          <SecTitle color="#22c55e" icon="🏢" label="Фурӯши хонаҳо" href="/crm"/>

          {/* 4 big stats */}
          <div style={{display:"grid",gridTemplateColumns:"repeat(4,1fr)",gap:14,marginBottom:20}}>
            <BigStat value={salesPaidTJS>=1e6?(salesPaidTJS/1e6).toFixed(2)+"М":Math.round(salesPaidTJS).toLocaleString("ru")} label="Пардохта TJS" sub={`${sold.length} хона фурӯхта`} color="#22c55e" icon="💵" delay={.04}/>
            <BigStat value={"$"+fmtN(Math.round(salesPaidUSD))} label="Пардохта USD" sub={`≈ ${fmtM(salesPaidUSD*rate)}`} color="#2563eb" icon="💲" delay={.08}/>
            <BigStat value={salesDebt>=1e6?(salesDebt/1e6).toFixed(2)+"М":Math.round(salesDebt).toLocaleString("ru")} label="Қисмпардохт" sub="Умумий қарздорӣ" color="#ef4444" icon="⚠️" pct={sold.length>0?Math.round(100-salesDebt/(sold.length*500000||1)*10):0} delay={.12}/>
            <BigStat value={potential>=1e6?(potential/1e6).toFixed(2)+"М":Math.round(potential).toLocaleString("ru")} label="Потенсиал TJS" sub={`${free.length} хонаи холӣ`} color="#8b5cf6" icon="🏗" delay={.16}/>
          </div>

          {/* charts row */}
          <div style={{display:"grid",gridTemplateColumns:"5fr 7fr",gap:16,marginBottom:16}}>
            <div style={{background:"#f8fafc",borderRadius:16,padding:18,border:"1px solid #e2e8f0"}}>
              <div style={{fontSize:10,fontWeight:800,color:"#94a3b8",textTransform:"uppercase",letterSpacing:2,marginBottom:14}}>Ҳолати хонаҳо</div>
              <div style={{height:200}}><canvas ref={refStatus}/></div>
            </div>
            <div style={{background:"#f8fafc",borderRadius:16,padding:18,border:"1px solid #e2e8f0"}}>
              <div style={{fontSize:10,fontWeight:800,color:"#94a3b8",textTransform:"uppercase",letterSpacing:2,marginBottom:14}}>Пардохти моҳона · TJS</div>
              <div style={{height:200}}><canvas ref={refSales6}/></div>
            </div>
          </div>

          {/* project progress */}
          {active.length>0&&(
            <div style={{display:"grid",gridTemplateColumns:`repeat(${Math.min(active.length,4)},1fr)`,gap:12}}>
              {active.slice(0,4).map(p=>{
                const pa=getApts(p.id),s=pa.filter(a=>a.status==="sold").length;
                const pct=pa.length>0?Math.round(s/pa.length*100):0;
                const paid=pa.reduce((sum,a)=>sum+(payments[a.id]??[]).reduce((x,py)=>x+py.sumTJS,0),0);
                const paidU=pa.reduce((sum,a)=>sum+(payments[a.id]??[]).filter((py:any)=>py.currency==="USD").reduce((x:number,py:any)=>x+py.sumOrig,0),0);
                return(
                  <div key={p.id} onClick={()=>nav("/crm")} style={{background:"#f8fafc",borderRadius:14,padding:"14px 16px",cursor:"pointer",border:"1px solid #e2e8f0",transition:"all .2s"}}
                    onMouseOver={e=>{e.currentTarget.style.borderColor="#22c55e30";e.currentTarget.style.boxShadow="0 4px 14px rgba(34,197,94,.1)";}}
                    onMouseOut={e=>{e.currentTarget.style.borderColor="#e2e8f0";e.currentTarget.style.boxShadow="none";}}>
                    <div style={{display:"flex",alignItems:"center",gap:8,marginBottom:10}}>
                      <span style={{fontSize:18}}>{p.icon}</span>
                      <span style={{fontSize:11,fontWeight:700,color:"#1e293b",overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{p.name}</span>
                    </div>
                    <div style={{height:6,borderRadius:3,background:"#e2e8f0",overflow:"hidden",marginBottom:6}}>
                      <div style={{height:"100%",width:`${pct}%`,background:"linear-gradient(90deg,#22c55e,#16a34a)",borderRadius:3,transition:"width .8s ease"}}/>
                    </div>
                    <div style={{display:"flex",justifyContent:"space-between",fontSize:10}}>
                      <span style={{color:"#94a3b8"}}>{s}/{pa.length}</span>
                      <span style={{fontWeight:800,color:"#16a34a"}}>{pct}%</span>
                    </div>
                    <div style={{display:"flex",gap:8,marginTop:4}}>
                      <span style={{fontSize:9,color:"#16a34a",fontWeight:700}}>{fmtM(paid)}</span>
                      {paidU>0&&<span style={{fontSize:9,color:"#2563eb",fontWeight:700}}>${fmtN(Math.round(paidU))}</span>}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* ══ S2: МОЛИЯ ══ */}
        {hasAccess("finance","view")&&(
          <div style={{background:"#fff",borderRadius:20,padding:"28px 28px 24px",marginBottom:20,border:"1px solid #e2e8f0",boxShadow:"0 1px 8px rgba(0,0,0,.04)",animation:"mn-fade .5s ease .16s both"}}>
            <SecTitle color="#8b5cf6" icon="💰" label="Молия · Даромад ва Харҷ" href="/finance"/>

            {/* TJS | USD */}
            <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:16,marginBottom:18}}>
              {/* TJS block */}
              <div style={{background:"linear-gradient(135deg,rgba(34,197,94,.05),rgba(34,197,94,.02))",borderRadius:16,padding:18,border:"1px solid rgba(34,197,94,.15)"}}>
                <div style={{display:"flex",alignItems:"center",gap:8,marginBottom:14}}>
                  <span style={{background:"#22c55e",color:"#fff",fontSize:10,fontWeight:900,padding:"3px 10px",borderRadius:6,letterSpacing:.5}}>TJS</span>
                  <span style={{fontSize:12,fontWeight:700,color:"#334155"}}>Транзаксияҳои сомонӣ</span>
                </div>
                <div style={{display:"grid",gridTemplateColumns:"repeat(3,1fr)",gap:8,marginBottom:14}}>
                  {[{l:"Даромад",v:fmtM(tIncTJS),c:"#16a34a"},{l:"Харҷ",v:fmtM(tExpTJS),c:"#dc2626"},{l:"Фоида",v:fmtM(tBalTJS),c:tBalTJS>=0?"#2563eb":"#dc2626"}].map(k=>(
                    <div key={k.l} style={{background:"#fff",borderRadius:10,padding:"10px 8px",textAlign:"center",border:"1px solid rgba(0,0,0,.06)"}}>
                      <div style={{fontSize:9,color:"#94a3b8",marginBottom:4,fontWeight:700,textTransform:"uppercase",letterSpacing:1}}>{k.l}</div>
                      <div style={{fontSize:13,fontWeight:800,color:k.c}}>{k.v}</div>
                    </div>
                  ))}
                </div>
                <div style={{height:160}}><canvas ref={refMonTJS}/></div>
              </div>

              {/* USD block */}
              <div style={{background:"linear-gradient(135deg,rgba(59,130,246,.05),rgba(59,130,246,.02))",borderRadius:16,padding:18,border:"1px solid rgba(59,130,246,.15)"}}>
                <div style={{display:"flex",alignItems:"center",gap:8,marginBottom:14}}>
                  <span style={{background:"#3b82f6",color:"#fff",fontSize:10,fontWeight:900,padding:"3px 10px",borderRadius:6,letterSpacing:.5}}>USD</span>
                  <span style={{fontSize:12,fontWeight:700,color:"#334155"}}>Транзаксияҳои доллар</span>
                </div>
                <div style={{display:"grid",gridTemplateColumns:"repeat(3,1fr)",gap:8,marginBottom:14}}>
                  {[{l:"Даромад",v:fmtU(uIncUSD),c:"#16a34a"},{l:"Харҷ",v:fmtU(uExpUSD),c:"#dc2626"},{l:"Фоида",v:fmtU(uBalUSD),c:uBalUSD>=0?"#2563eb":"#dc2626"}].map(k=>(
                    <div key={k.l} style={{background:"#fff",borderRadius:10,padding:"10px 8px",textAlign:"center",border:"1px solid rgba(0,0,0,.06)"}}>
                      <div style={{fontSize:9,color:"#94a3b8",marginBottom:4,fontWeight:700,textTransform:"uppercase",letterSpacing:1}}>{k.l}</div>
                      <div style={{fontSize:13,fontWeight:800,color:k.c}}>{k.v}</div>
                    </div>
                  ))}
                </div>
                <div style={{height:160}}><canvas ref={refMonUSD}/></div>
              </div>
            </div>

            {/* Expense categories */}
            <div style={{background:"#f8fafc",borderRadius:16,padding:18,border:"1px solid #e2e8f0"}}>
              <div style={{fontSize:10,fontWeight:800,color:"#94a3b8",textTransform:"uppercase",letterSpacing:2,marginBottom:14}}>Харҷ аз рӯи категория · TJS</div>
              <div style={{height:200}}><canvas ref={refCat}/></div>
            </div>
          </div>
        )}

        {/* ══ S3: ИСТЕҲСОЛОТ + АНБОР ══ */}
        <div style={{background:"#fff",borderRadius:20,padding:"28px 28px 24px",marginBottom:20,border:"1px solid #e2e8f0",boxShadow:"0 1px 8px rgba(0,0,0,.04)",animation:"mn-fade .5s ease .24s both"}}>
          <div style={{display:"grid",gridTemplateColumns:"3fr 2fr",gap:24}}>
            {/* Production */}
            <div>
              <SecTitle color="#f59e0b" icon="🏭" label="Истеҳсолот" href="/production"/>
              <div style={{display:"grid",gridTemplateColumns:"repeat(3,1fr)",gap:10,marginBottom:16}}>
                {[
                  {l:"Дархостҳо",v:batches.length+"",     c:"#0f172a"},
                  {l:"Истеҳсол", v:totalM3.toLocaleString("ru")+" м³",c:"#d97706"},
                  {l:"Фиристода",v:shippedM3.toLocaleString("ru")+" м³",c:"#16a34a"},
                ].map(k=>(
                  <div key={k.l} style={{background:"#f8fafc",borderRadius:12,padding:"12px 10px",textAlign:"center",border:"1px solid #e2e8f0"}}>
                    <div style={{fontSize:9,color:"#94a3b8",marginBottom:4,fontWeight:600,textTransform:"uppercase",letterSpacing:1}}>{k.l}</div>
                    <div style={{fontSize:16,fontWeight:800,color:k.c}}>{k.v}</div>
                  </div>
                ))}
              </div>
              <div style={{background:"#f8fafc",borderRadius:16,padding:16,border:"1px solid #e2e8f0"}}>
                <div style={{fontSize:10,fontWeight:800,color:"#94a3b8",textTransform:"uppercase",letterSpacing:2,marginBottom:12}}>Охирин дархостҳо · м³</div>
                <div style={{height:180}}><canvas ref={refProd}/></div>
              </div>
            </div>

            {/* Warehouse */}
            <div>
              <SecTitle color="#06b6d4" icon="📦" label="Анбор" href="/warehouse" btn="Анбор →"/>
              <div style={{display:"flex",flexDirection:"column",gap:10}}>
                {[
                  {l:"Умумии позиция",v:stock.length,       icon:"📦",c:"#0891b2"},
                  {l:"Захираи кам",   v:lowStock,             icon:"⚠️",c:lowStock>0?"#dc2626":"#16a34a"},
                  {l:"Вазифаи таъхир",v:urgTasks,            icon:"🔔",c:urgTasks>0?"#dc2626":"#16a34a"},
                ].map(k=>(
                  <div key={k.l} style={{display:"flex",alignItems:"center",gap:12,background:"#f8fafc",borderRadius:12,padding:"12px 14px",border:"1px solid #e2e8f0"}}>
                    <span style={{fontSize:20}}>{k.icon}</span>
                    <div>
                      <div style={{fontSize:9,color:"#94a3b8",fontWeight:600,textTransform:"uppercase",letterSpacing:1,marginBottom:2}}>{k.l}</div>
                      <div style={{fontSize:18,fontWeight:800,color:k.c}}>{k.v}</div>
                    </div>
                  </div>
                ))}
                {critStock.slice(0,3).map((s:any)=>(
                  <div key={s.id} style={{background:"#fef2f2",borderRadius:10,padding:"8px 12px",fontSize:10,color:"#dc2626",border:"1px solid #fecaca"}}>
                    ⚠️ {s.name} — {s.currentQty} {s.unit}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* ══ S4: ВАЗИФАҲО + ОГОҲИҲО + ЖУРНАЛ ══ */}
        <div style={{background:"#fff",borderRadius:20,padding:"28px 28px 24px",marginBottom:20,border:"1px solid #e2e8f0",boxShadow:"0 1px 8px rgba(0,0,0,.04)",animation:"mn-fade .5s ease .32s both"}}>
          <div style={{display:"grid",gridTemplateColumns:"1fr 1fr 1fr",gap:16}}>

            {/* Alerts */}
            <div>
              <div style={{fontSize:12,fontWeight:800,color:"#0f172a",marginBottom:14,display:"flex",alignItems:"center",gap:8}}>
                <div style={{width:3,height:18,borderRadius:2,background:"#ef4444"}}/>🔔 Огоҳиҳо
              </div>
              {alerts.length===0?(
                <div style={{background:"#f0fdf4",border:"1px solid #bbf7d0",borderRadius:12,padding:"12px 14px",fontSize:11,color:"#16a34a",display:"flex",alignItems:"center",gap:8}}>✓ Ҳама хуб аст</div>
              ):alerts.map((a,i)=>(
                <div key={i} style={{background:a.bg,borderRadius:10,padding:"9px 12px",fontSize:11,color:a.tc,display:"flex",gap:8,marginBottom:7,lineHeight:1.4}}>
                  <span style={{flexShrink:0}}>{a.icon}</span><span>{a.text}</span>
                </div>
              ))}
            </div>

            {/* Tasks */}
            <div>
              <div style={{fontSize:12,fontWeight:800,color:"#0f172a",marginBottom:14,display:"flex",alignItems:"center",gap:8}}>
                <div style={{width:3,height:18,borderRadius:2,background:"#3b82f6"}}/>✅ Вазифаҳо
              </div>
              <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:8,marginBottom:12}}>
                {[
                  {l:"Умумӣ",  v:tasks.length,                                          c:"#2563eb"},
                  {l:"Таъхир", v:urgTasks,                                                c:"#dc2626"},
                  {l:"Иҷро",   v:tasks.filter((t:any)=>t.status==="in_progress").length,  c:"#d97706"},
                  {l:"Тамом",  v:tasks.filter((t:any)=>t.status==="done").length,          c:"#16a34a"},
                ].map(k=>(
                  <div key={k.l} style={{background:"#f8fafc",borderRadius:12,padding:"12px 8px",textAlign:"center",border:"1px solid #e2e8f0"}}>
                    <div style={{fontSize:9,color:"#94a3b8",marginBottom:3,fontWeight:600,textTransform:"uppercase",letterSpacing:1}}>{k.l}</div>
                    <div style={{fontSize:22,fontWeight:900,color:k.c}}>{k.v}</div>
                  </div>
                ))}
              </div>
              <button onClick={()=>nav("/tasks")} style={{width:"100%",padding:9,borderRadius:12,background:"#eff6ff",border:"1px solid #bfdbfe",color:"#2563eb",fontSize:11,fontWeight:700,cursor:"pointer",transition:"background .15s"}}
                onMouseOver={e=>(e.currentTarget.style.background="#dbeafe")}
                onMouseOut={e=>(e.currentTarget.style.background="#eff6ff")}>Ҳамаи вазифаҳо →</button>
            </div>

            {/* Log */}
            <div>
              <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",marginBottom:14}}>
                <div style={{fontSize:12,fontWeight:800,color:"#0f172a",display:"flex",alignItems:"center",gap:8}}>
                  <div style={{width:3,height:18,borderRadius:2,background:"#a78bfa"}}/>📋 Охирин амал
                </div>
                <button onClick={()=>nav("/log")} style={{fontSize:10,color:"#94a3b8",background:"none",border:"none",cursor:"pointer"}}>Ҳама →</button>
              </div>
              {logs.length===0
                ?<div style={{fontSize:11,color:"#94a3b8",textAlign:"center",padding:"20px 0"}}>Журнал холӣ</div>
                :logs.slice(0,7).map((l:any)=>(
                  <div key={l.id} style={{display:"flex",gap:10,padding:"7px 0",borderBottom:"1px solid #f1f5f9"}}>
                    <div style={{width:7,height:7,borderRadius:"50%",background:l.color,flexShrink:0,marginTop:4}}/>
                    <div style={{flex:1,minWidth:0}}>
                      <div style={{fontSize:10,fontWeight:600,color:"#334155",overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{l.action}</div>
                      <div style={{fontSize:9,color:"#94a3b8",overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{l.detail}</div>
                    </div>
                  </div>
                ))}
            </div>
          </div>
        </div>

        {/* ══ S5: ҲАМАИ МОДУЛҲО ══ */}
        <div style={{background:"#fff",borderRadius:20,padding:"28px 28px 24px",border:"1px solid #e2e8f0",boxShadow:"0 1px 8px rgba(0,0,0,.04)",animation:"mn-fade .5s ease .4s both"}}>
          <div style={{fontSize:15,fontWeight:800,color:"#0f172a",marginBottom:18,display:"flex",alignItems:"center",gap:10}}>
            <div style={{width:3,height:22,borderRadius:2,background:"#25C26E"}}/>🗂 Ҳамаи модулҳо
          </div>
          <div style={{display:"grid",gridTemplateColumns:"repeat(6,1fr)",gap:12}}>
            {modules.map(m=>(
              <div key={m.key} onClick={()=>nav(m.href)}
                style={{background:m.color,borderRadius:18,padding:"18px 12px",cursor:"pointer",textAlign:"center",border:`1px solid rgba(0,0,0,.06)`,transition:"all .22s",boxShadow:"0 1px 4px rgba(0,0,0,.04)"}}
                onMouseOver={e=>{e.currentTarget.style.transform="translateY(-4px)";e.currentTarget.style.boxShadow="0 10px 28px rgba(0,0,0,.1)";}}
                onMouseOut={e=>{e.currentTarget.style.transform="";e.currentTarget.style.boxShadow="0 1px 4px rgba(0,0,0,.04)";}}>
                <div style={{fontSize:28,marginBottom:10,transition:"transform .22s",display:"block"}}>{m.icon}</div>
                <div style={{fontSize:11,fontWeight:700,color:"#0f172a"}}>{m.name}</div>
              </div>
            ))}
          </div>
        </div>

      </div>
    </div>
  );
}