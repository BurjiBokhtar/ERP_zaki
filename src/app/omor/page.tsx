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

  /* ══════════════════════════════════════
     RENDER
  ══════════════════════════════════════ */
  return (
    <div className="omor-root">
      <div style={{ position: "fixed", inset: 0, pointerEvents: "none", overflow: "hidden", zIndex: 0 }}>
        <div className="omor-orb omor-orb-1" /><div className="omor-orb omor-orb-2" />
      </div>

      <NavbarDark />

      <div style={{ position: "relative", zIndex: 1, maxWidth: 1200, margin: "0 auto", padding: "0 20px 56px" }}>

        {/* ══ HERO ══════════════════════════════════ */}
        <div className="omor-hero omor-fade" style={{ marginBottom: 24 }}>

          {/* Live label row */}
          <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 22 }}>
            <span className="omor-live-dot" />
            <span style={{ fontSize: 10, color: "rgba(255,255,255,.36)", fontWeight: 700, textTransform: "uppercase", letterSpacing: 2 }}>
              ҶДММ «Бурҷи Бохтар» · Баланс дар вақти воқеӣ
            </span>
            <span style={{ marginLeft: "auto", fontSize: 10, color: "rgba(255,255,255,.25)" }}>
              {new Date().toLocaleDateString("ru", { weekday: "short", day: "numeric", month: "long", year: "numeric" })}
            </span>
          </div>

          {/* TJS ─── divider ─── USD */}
          <div
            className="omor-hero-grid"
            style={{ display: "grid", gridTemplateColumns: "1fr auto 1fr", gap: 32, alignItems: "center", marginBottom: 28 }}
          >
            {/* TJS */}
            <div>
              <div style={{ fontSize: 10, color: "rgba(255,255,255,.3)", fontWeight: 700, textTransform: "uppercase", letterSpacing: 2, marginBottom: 10 }}>
                Умумий баланс · TJS
              </div>
              <div style={{ display: "flex", alignItems: "baseline", gap: 10, flexWrap: "wrap" }}>
                <span style={{ fontSize: "clamp(28px,3.8vw,46px)", fontWeight: 900, letterSpacing: -1.5, lineHeight: 1, color: mBal >= 0 ? "#4ade80" : "#f87171" }}>
                  {mBal >= 0 ? "+" : "−"}{fmtN(Math.abs(mBal))}
                </span>
                <span style={{ fontSize: 15, fontWeight: 600, color: "rgba(255,255,255,.28)" }}>TJS</span>
              </div>
              <div style={{ display: "flex", gap: 24, marginTop: 14 }}>
                {[{ l: "Даромад", v: fmtM(mIncTJS), c: "#4ade80" }, { l: "Харҷ", v: fmtM(mExpTJS), c: "#f87171" }].map(k => (
                  <div key={k.l}>
                    <div style={{ fontSize: 9, color: "rgba(255,255,255,.26)", marginBottom: 3, textTransform: "uppercase", letterSpacing: 1 }}>{k.l}</div>
                    <div style={{ fontSize: 13, fontWeight: 700, color: k.c }}>{k.v}</div>
                  </div>
                ))}
              </div>
              {/* progress bar */}
              <div style={{ marginTop: 16 }}>
                <div style={{ height: 5, borderRadius: 3, background: "rgba(255,255,255,.1)", overflow: "hidden" }}>
                  <div style={{ height: "100%", width: `${mIncTJS > 0 ? Math.min(mExpTJS / mIncTJS * 100, 100) : 0}%`, background: "linear-gradient(90deg,#25C26E,#16a34a)", borderRadius: 3, transition: "width 1.3s cubic-bezier(.4,0,.2,1)" }} />
                </div>
                <div style={{ display: "flex", justifyContent: "space-between", marginTop: 5, fontSize: 9, color: "rgba(255,255,255,.22)" }}>
                  <span>↑ {fmtM(mIncTJS)}</span><span>↓ {fmtM(mExpTJS)}</span>
                </div>
              </div>
            </div>

            {/* Divider */}
            <div className="omor-hero-divider" style={{ width: 1, height: 110, background: "rgba(255,255,255,.08)" }} />

            {/* USD */}
            <div>
              <div style={{ fontSize: 10, color: "rgba(255,255,255,.3)", fontWeight: 700, textTransform: "uppercase", letterSpacing: 2, marginBottom: 10 }}>
                Умумий баланс · USD
              </div>
              <div style={{ display: "flex", alignItems: "baseline", gap: 10, flexWrap: "wrap" }}>
                <span style={{ fontSize: "clamp(28px,3.8vw,46px)", fontWeight: 900, letterSpacing: -1.5, lineHeight: 1, color: uBalUSD >= 0 ? "#93c5fd" : "#f87171" }}>
                  {uBalUSD >= 0 ? "+$" : "−$"}{fmtN(Math.abs(uBalUSD))}
                </span>
                <span style={{ fontSize: 15, fontWeight: 600, color: "rgba(255,255,255,.28)" }}>USD</span>
              </div>
              <div style={{ display: "flex", gap: 24, marginTop: 14 }}>
                {[{ l: "Даромад", v: fmtU(uIncUSD), c: "#93c5fd" }, { l: "Харҷ", v: fmtU(uExpUSD), c: "#f87171" }].map(k => (
                  <div key={k.l}>
                    <div style={{ fontSize: 9, color: "rgba(255,255,255,.26)", marginBottom: 3, textTransform: "uppercase", letterSpacing: 1 }}>{k.l}</div>
                    <div style={{ fontSize: 13, fontWeight: 700, color: k.c }}>{k.v}</div>
                  </div>
                ))}
              </div>
              <div style={{ marginTop: 16, display: "inline-flex", alignItems: "center", gap: 8, background: "rgba(96,165,250,.12)", border: "1px solid rgba(96,165,250,.2)", borderRadius: 20, padding: "6px 14px" }}>
                <span style={{ fontSize: 10, color: "rgba(255,255,255,.35)" }}>Курс:</span>
                <span style={{ fontSize: 12, fontWeight: 800, color: "#93c5fd" }}>1 USD = {rate.toFixed(2)} TJS</span>
              </div>
            </div>
          </div>

          {/* Bottom mini-stats strip */}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(5,1fr)", paddingTop: 20, borderTop: "1px solid rgba(255,255,255,.07)" }}>
            {[
              { l: "Лоиҳаҳо",       v: active.length,      u: "",      c: "#a78bfa" },
              { l: "Фурӯхта",       v: sold.length,        u: "хона",  c: "#4ade80" },
              { l: "Брон",          v: res.length,          u: "хона",  c: "#fbbf24" },
              { l: "Истеҳсол",      v: totalM3.toFixed(0),  u: "м³",    c: "#fb923c" },
              { l: "Таъхир",        v: urgTasks,             u: "",      c: urgTasks > 0 ? "#f87171" : "#4ade80" },
            ].map((k, i) => (
              <div key={k.l} style={{ textAlign: "center", padding: "0 8px", borderLeft: i > 0 ? "1px solid rgba(255,255,255,.07)" : "none" }}>
                <div style={{ fontSize: 9, color: "rgba(255,255,255,.26)", marginBottom: 7, textTransform: "uppercase", letterSpacing: 1 }}>{k.l}</div>
                <div style={{ fontSize: 20, fontWeight: 900, color: k.c, letterSpacing: -0.5 }}>
                  {k.v} <span style={{ fontSize: 9, opacity: .5, fontWeight: 600 }}>{k.u}</span>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* ══ S1: ФУРӮШИ ХОНАҲО ════════════════════ */}
        <section className="omor-section omor-fade-1" style={{ marginBottom: 20 }}>
          <SH icon="🏢" label="Фурӯши хонаҳо" color="#25C26E" href="/crm" onNav={nav} />

          {/* Mineaction-style gradient stat cards */}
          <div className="omor-4col" style={{ ...g4, marginBottom: 20 }}>
            {[
              {icon:"💵",label:"Пардохта · TJS",val:fmtM(salesPaidTJS),sub:`${sold.length} хона фурӯхта`,bg:"linear-gradient(135deg,#dcfce7,#bbf7d0)",ic:"rgba(22,163,74,.15)",c:"#15803d"},
              {icon:"💲",label:"Пардохта · USD",val:fmtU(salesPaidUSD),sub:`≈ ${fmtM(salesPaidUSD*rate)}`,bg:"linear-gradient(135deg,#dbeafe,#bfdbfe)",ic:"rgba(37,99,235,.15)",c:"#1d4ed8"},
              {icon:"⚠️",label:"Қисмпардохт",  val:fmtM(salesDebt),   sub:"Умумий қарздорӣ",             bg:"linear-gradient(135deg,#fee2e2,#fecaca)",ic:"rgba(220,38,38,.15)", c:"#dc2626"},
              {icon:"🏗",label:"Потенсиал",    val:fmtM(potential),   sub:`${free.length} хонаи холӣ`,  bg:"linear-gradient(135deg,#ede9fe,#ddd6fe)",ic:"rgba(109,40,217,.15)",c:"#7c3aed"},
            ].map((k,i)=>(
              <div key={k.label} className="omor-stat-card omor-fade" style={{background:k.bg,animationDelay:`${i*.07}s`}}>
                <div className="omor-stat-icon" style={{background:k.ic}}>{k.icon}</div>
                <div style={{fontSize:10,color:k.c,fontWeight:600,marginBottom:6,opacity:.7}}>{k.label}</div>
                <div style={{fontSize:16,fontWeight:900,color:k.c,letterSpacing:-.5,lineHeight:1.1}}>{k.val}</div>
                <div style={{fontSize:9,color:k.c,opacity:.65,marginTop:5}}>{k.sub}</div>
              </div>
            ))}
          </div>

          {/* Charts */}
          <div style={{ ...g2, marginBottom: 16 }}>
            <div className="omor-chart-card">
              <div className="omor-chart-title">Ҳолати хонаҳо</div>
              <div style={{ height: 210 }}><canvas ref={refStatus} /></div>
            </div>
            <div className="omor-chart-card">
              <div className="omor-chart-title">Пардохти моҳона · TJS</div>
              <div style={{ height: 210 }}><canvas ref={refSales6} /></div>
            </div>
          </div>

          {/* Project progress */}
          {active.length > 0 && (
            <div style={{ display: "grid", gridTemplateColumns: `repeat(${Math.min(active.length, 4)}, 1fr)`, gap: 12 }}>
              {active.slice(0, 4).map(p => {
                const pa   = getApts(p.id);
                const s    = pa.filter(a => a.status === "sold").length;
                const pct  = pa.length > 0 ? Math.round(s / pa.length * 100) : 0;
                const paid = pa.reduce((sum, a) => sum + (payments[a.id] ?? []).reduce((x, py) => x + py.sumTJS, 0), 0);
                const paidU= pa.reduce((sum, a) => sum + (payments[a.id] ?? []).filter(py => py.currency === "USD").reduce((x, py) => x + py.sumOrig, 0), 0);
                return (
                  <div key={p.id} className="omor-project-card" onClick={() => nav("/crm")}>
                    <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 10 }}>
                      <span style={{ fontSize: 18 }}>{p.icon}</span>
                      <span style={{ fontSize: 11, fontWeight: 700, color: "#334155", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{p.name}</span>
                    </div>
                    <div className="omor-progress-wrap"><div className="omor-progress-bar" style={{ width: `${pct}%` }} /></div>
                    <div style={{ display: "flex", justifyContent: "space-between", fontSize: 10, color: "#94a3b8", marginTop: 6 }}>
                      <span>{s}/{pa.length} хона</span>
                      <span style={{ fontWeight: 800, color: "#25C26E" }}>{pct}%</span>
                    </div>
                    <div style={{ display: "flex", gap: 8, marginTop: 4, flexWrap: "wrap" }}>
                      <span style={{ fontSize: 9, color: "#16a34a", fontWeight: 700 }}>{fmtM(paid)}</span>
                      {paidU > 0 && <span style={{ fontSize: 9, color: "#2563eb", fontWeight: 700 }}>{fmtU(paidU)}</span>}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* ══ S2: МОЛИЯ ════════════════════════════ */}
        {hasAccess("finance", "view") && (
          <section className="omor-section omor-fade-2" style={{ marginBottom: 20 }}>
            <SH icon="💰" label="Молия · Даромад ва Харҷ" color="#8b5cf6" href="/finance" onNav={nav} />

            {/* TJS block | USD block */}
            <div style={{ ...g2, marginBottom: 18 }}>

              {/* TJS */}
              <div className="omor-cur-block" style={{ "--cb": "rgba(37,194,110,.06)", "--cbr": "rgba(37,194,110,.2)" } as React.CSSProperties}>
                <div className="omor-cur-header">
                  <div className="omor-cur-badge" style={{ background: "#25C26E", color: "#fff" }}>TJS</div>
                  <span style={{ fontSize: 12, fontWeight: 700, color: "#334155" }}>Транзаксияҳои сомонӣ</span>
                </div>
                <div style={{ ...g3, marginBottom: 14 }}>
                  {[{ l: "Даромад", v: fmtM(tIncTJS), c: "#16a34a" }, { l: "Харҷ", v: fmtM(tExpTJS), c: "#dc2626" }, { l: "Фоида", v: fmtM(tBalTJS), c: tBalTJS >= 0 ? "#2563eb" : "#dc2626" }].map(k => (
                    <div key={k.l} style={tile(k.c)}>
                      <div style={sub}>{k.l}</div>
                      <div style={{ fontSize: 13, fontWeight: 800, color: k.c }}>{k.v}</div>
                    </div>
                  ))}
                </div>
                <div className="omor-chart-title" style={{ marginBottom: 10 }}>Даромад vs Харҷ · 6 моҳ</div>
                <div style={{ height: 170 }}><canvas ref={refMonTJS} /></div>
              </div>

              {/* USD */}
              <div className="omor-cur-block" style={{ "--cb": "rgba(59,130,246,.06)", "--cbr": "rgba(59,130,246,.2)" } as React.CSSProperties}>
                <div className="omor-cur-header">
                  <div className="omor-cur-badge" style={{ background: "#3b82f6", color: "#fff" }}>USD</div>
                  <span style={{ fontSize: 12, fontWeight: 700, color: "#334155" }}>Транзаксияҳои доллар</span>
                </div>
                <div style={{ ...g3, marginBottom: 14 }}>
                  {[{ l: "Даромад", v: fmtU(uIncUSD), c: "#16a34a" }, { l: "Харҷ", v: fmtU(uExpUSD), c: "#dc2626" }, { l: "Фоида", v: fmtU(uBalUSD), c: uBalUSD >= 0 ? "#2563eb" : "#dc2626" }].map(k => (
                    <div key={k.l} style={tile(k.c)}>
                      <div style={sub}>{k.l}</div>
                      <div style={{ fontSize: 13, fontWeight: 800, color: k.c }}>{k.v}</div>
                    </div>
                  ))}
                </div>
                <div className="omor-chart-title" style={{ marginBottom: 10 }}>Даромад vs Харҷ · 6 моҳ · USD</div>
                <div style={{ height: 170 }}><canvas ref={refMonUSD} /></div>
              </div>
            </div>

            {/* Expense category donut */}
            <div className="omor-chart-card">
              <div className="omor-chart-title">Харҷ аз рӯи категория · TJS</div>
              <div style={{ height: 210 }}><canvas ref={refCat} /></div>
            </div>
          </section>
        )}

        {/* ══ S3: ИСТЕҲСОЛОТ + АНБОР ═══════════════ */}
        <section className="omor-section omor-fade-3" style={{ marginBottom: 20 }}>
          <div className="omor-prod-col" style={{ display: "grid", gridTemplateColumns: "3fr 2fr", gap: 24 }}>

            {/* Production */}
            <div>
              <SH icon="🏭" label="Истеҳсолот" color="#f59e0b" href="/production" onNav={nav} />
              <div style={{ ...g3, marginBottom: 14 }}>
                {[
                  { l: "Дархостҳо",  v: batches.length + "",                    c: "#0f172a" },
                  { l: "Истеҳсол",   v: totalM3.toLocaleString("ru") + " м³",   c: "#d97706" },
                  { l: "Фиристода",  v: shippedM3.toLocaleString("ru") + " м³", c: "#16a34a" },
                ].map(k => (
                  <div key={k.l} className="omor-mini-stat">
                    <div style={sub}>{k.l}</div>
                    <div style={{ fontSize: 14, fontWeight: 700, color: k.c }}>{k.v}</div>
                  </div>
                ))}
              </div>
              <div className="omor-chart-card">
                <div className="omor-chart-title">Охирин дархостҳо · м³</div>
                <div style={{ height: 190 }}><canvas ref={refProd} /></div>
              </div>
            </div>

            {/* Warehouse */}
            <div>
              <SH icon="📦" label="Анбор" color="#06b6d4" href="/warehouse" btnLabel="Анбор →" onNav={nav} />
              <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                {[
                  { l: "Умумии позиция", v: stock.length, icon: "📦", c: "#0891b2" },
                  { l: "Захираи кам",    v: lowStock,      icon: "⚠️",  c: lowStock > 0 ? "#dc2626" : "#16a34a" },
                  { l: "Вазифаи таъхир",v: urgTasks,       icon: "🔔",  c: urgTasks > 0 ? "#dc2626" : "#16a34a" },
                ].map(k => (
                  <div key={k.l} className="omor-info-row">
                    <span style={{ fontSize: 20 }}>{k.icon}</span>
                    <div>
                      <div style={sub}>{k.l}</div>
                      <div style={{ fontSize: 17, fontWeight: 800, color: k.c }}>{k.v}</div>
                    </div>
                  </div>
                ))}
                {critStock.slice(0, 3).map(s => (
                  <div key={s.id} style={{ background: "#fef2f2", border: "1px solid #fecaca", borderRadius: 10, padding: "8px 12px", fontSize: 10, color: "#dc2626" }}>
                    ⚠️ {s.name} — {s.currentQty} {s.unit}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* ══ S4: ВАЗИФАҲО + ОГОҲИҲО + ЖУРНАЛ ════ */}
        <section className="omor-section omor-fade-4" style={{ marginBottom: 20 }}>
          <div className="omor-3col" style={g3}>

            {/* Alerts */}
            <div>
              <div style={{ fontSize: 10, fontWeight: 700, color: "#94a3b8", textTransform: "uppercase", letterSpacing: 2, marginBottom: 14 }}>🔔 Огоҳиҳо</div>
              {alerts.length === 0
                ? <div style={{ background: "#f0fdf4", border: "1px solid #bbf7d0", borderRadius: 12, padding: "12px 14px", fontSize: 11, color: "#16a34a" }}>✓ Ҳама хуб аст</div>
                : alerts.map((a, i) => (
                  <div key={i} style={{ background: a.bg, borderRadius: 10, padding: "9px 12px", fontSize: 11, color: a.tc, display: "flex", gap: 8, marginBottom: 8, lineHeight: 1.4 }}>
                    <span style={{ flexShrink: 0 }}>{a.icon}</span><span>{a.text}</span>
                  </div>
                ))}
            </div>

            {/* Tasks */}
            <div>
              <div style={{ fontSize: 10, fontWeight: 700, color: "#94a3b8", textTransform: "uppercase", letterSpacing: 2, marginBottom: 14 }}>✅ Вазифаҳо</div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginBottom: 14 }}>
                {[
                  { l: "Умумӣ",  v: tasks.length,                                      c: "#3b82f6" },
                  { l: "Таъхир", v: urgTasks,                                            c: "#ef4444" },
                  { l: "Иҷро",   v: tasks.filter(t => t.status === "in_progress").length, c: "#f59e0b" },
                  { l: "Тамом",  v: tasks.filter(t => t.status === "done").length,        c: "#22c55e" },
                ].map(k => (
                  <div key={k.l} style={{ background: "#f8fafc", border: "1px solid rgba(0,0,0,.06)", borderRadius: 12, padding: "10px 8px", textAlign: "center" }}>
                    <div style={sub}>{k.l}</div>
                    <div style={{ fontSize: 18, fontWeight: 800, color: k.c }}>{k.v}</div>
                  </div>
                ))}
              </div>
              <button
                onClick={() => nav("/tasks")}
                style={{ width: "100%", padding: 9, borderRadius: 12, background: "#f0f9ff", border: "1px solid #bfdbfe", color: "#2563eb", fontSize: 11, fontWeight: 700, cursor: "pointer" }}
                onMouseOver={e => (e.currentTarget.style.background = "#dbeafe")}
                onMouseOut={e  => (e.currentTarget.style.background = "#f0f9ff")}
              >Ҳамаи вазифаҳо →</button>
            </div>

            {/* Log */}
            <div>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 14 }}>
                <div style={{ fontSize: 10, fontWeight: 700, color: "#94a3b8", textTransform: "uppercase", letterSpacing: 2 }}>📋 Охирин амал</div>
                <button onClick={() => nav("/log")} style={{ fontSize: 10, color: "#94a3b8", background: "none", border: "none", cursor: "pointer" }}>Ҳама →</button>
              </div>
              {logs.length === 0
                ? <div style={{ fontSize: 11, color: "#94a3b8", textAlign: "center", padding: "16px 0" }}>Журнал холӣ</div>
                : logs.slice(0, 7).map(l => (
                  <div key={l.id} style={{ display: "flex", gap: 10, padding: "7px 0", borderBottom: "1px solid #f1f5f9" }}>
                    <div style={{ width: 7, height: 7, borderRadius: "50%", background: l.color, flexShrink: 0, marginTop: 4 }} />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: 10, fontWeight: 600, color: "#334155", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{l.action}</div>
                      <div style={{ fontSize: 9, color: "#94a3b8", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{l.detail}</div>
                    </div>
                  </div>
                ))}
            </div>
          </div>
        </section>

        {/* ══ S5: ВСЕ МОДУЛИ ═══════════════════════ */}
        <section className="omor-section omor-fade-5">
          <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 18 }}>
            <span className="omor-pill">🗂 Ҳамаи модулҳо</span>
            <div className="omor-sec-hdr-line" />
          </div>
          <div className="omor-6col" style={{ display: "grid", gridTemplateColumns: "repeat(6,1fr)", gap: 12 }}>
            {modules.map(m => (
              <div key={m.key} className="omor-module" onClick={() => nav(m.href)}>
                <div className="omor-module-icon" style={{ width: 44, height: 44, borderRadius: 14, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 22, margin: "0 auto 10px", background: m.color }}>
                  {m.icon}
                </div>
                <div style={{ fontSize: 11, fontWeight: 700, color: "#0f172a", textAlign: "center" }}>{m.name}</div>
              </div>
            ))}
          </div>
        </section>

      </div>
    </div>
  );
}
