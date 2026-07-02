"use client";
import React from "react";
import { createPortal } from "react-dom";
import { useState, useEffect, useRef } from "react";
import Navbar from "@/components/layout/Navbar";
import { useStore } from "@/lib/store";
import { useSearchParams } from "next/navigation";
import type { Apartment, Currency, Project } from "@/types";
import { aptTotalPrice, numToWords, today } from "@/lib/utils";
import { exportToExcel } from "@/lib/exportExcel";
import { useAuthStore } from "@/lib/authStore";
import { useLangStore } from "@/lib/langStore";
import { t as tr } from "@/lib/i18n";
import { COMPANY } from "@/lib/company";
import { generateContractHTML } from "@/lib/contractTemplate";

const fmt    = (n: number) => n.toLocaleString("ru") + " TJS";
const fmtShort = (n: number) => { const a=Math.abs(n),s=n<0?"−":""; return s+Math.round(a).toLocaleString("ru"); };

/* ── Animated counter ── */
function useCntUp(target: number, duration = 1100, active = true) {
  const [val, setVal] = useState(0);
  useEffect(() => {
    if (!active) return;
    if (target === 0) { setVal(0); return; }
    let start: number | null = null;
    const abs = Math.abs(target);
    const step = (ts: number) => {
      if (!start) start = ts;
      const p = Math.min((ts - start) / duration, 1);
      const e = 1 - Math.pow(1 - p, 3);
      setVal(Math.round(e * abs) * Math.sign(target));
      if (p < 1) requestAnimationFrame(step); else setVal(target);
    };
    requestAnimationFrame(step);
  }, [target, active]);
  return val;
}
function CrmAnimNum({ n, fmt: f = fmtShort, delay = 0 }: { n: number; fmt?: (n: number) => string; delay?: number }) {
  const [active, setActive] = useState(false);
  useEffect(() => { const t = setTimeout(() => setActive(true), delay * 1000); return () => clearTimeout(t); }, [delay]);
  const v = useCntUp(n, 1100, active);
  return <span style={{ display:"inline-block", opacity:active?1:0, transition:"opacity .2s", animation:active?"crm-num-in .5s ease both":"none" }}>{f(v)}</span>;
}

// Format phone to +992 XX XXX-XXXX
const formatPhone = (raw?: string): string => {
  if (!raw) return "";
  let p = raw.replace(/\D/g, ""); // digits only
  if (p.startsWith("00")) p = p.slice(2);
  if (p.startsWith("0"))  p = "992" + p.slice(1);
  if (p.length === 9)     p = "992" + p;
  if (p.length === 12 && p.startsWith("992")) {
    // +992 XX XXX-XXXX
    return `+992 ${p.slice(3,5)} ${p.slice(5,8)}-${p.slice(8,12)}`;
  }
  if (p.length === 11 && p.startsWith("7")) {
    return `+7 (${p.slice(1,4)}) ${p.slice(4,7)}-${p.slice(7,9)}-${p.slice(9,11)}`;
  }
  // fallback: return original with + if starts with country code
  return raw.startsWith("+") ? raw : `+${p}`;
};
// Use inline styles - NOT className strings - so Tailwind purge cannot remove them
const APT_STYLE: Record<string, React.CSSProperties> = {
  free: {
    background: "linear-gradient(145deg,rgba(220,252,231,.96) 0%,rgba(187,247,208,.88) 100%)",
    color: "#15803d",
    border: "1px solid rgba(134,239,172,.55)",
    backdropFilter: "blur(10px)",
    WebkitBackdropFilter: "blur(10px)",
    boxShadow: "0 2px 10px rgba(21,128,61,.12),inset 0 1px 0 rgba(255,255,255,.7)",
  },
  res: {
    background: "linear-gradient(145deg,rgba(254,249,195,.96) 0%,rgba(253,230,138,.88) 100%)",
    color: "#a16207",
    border: "1px solid rgba(253,211,77,.55)",
    backdropFilter: "blur(10px)",
    WebkitBackdropFilter: "blur(10px)",
    boxShadow: "0 2px 10px rgba(161,98,7,.1),inset 0 1px 0 rgba(255,255,255,.7)",
  },
  sold: {
    background: "linear-gradient(145deg,rgba(254,226,226,.96) 0%,rgba(252,165,165,.85) 100%)",
    color: "#dc2626",
    border: "1px solid rgba(252,165,165,.55)",
    backdropFilter: "blur(10px)",
    WebkitBackdropFilter: "blur(10px)",
    boxShadow: "0 2px 10px rgba(220,38,38,.1),inset 0 1px 0 rgba(255,255,255,.6)",
  },
};
const STATUS_CLS: Record<string, string> = { free:"", res:"", sold:"" };
const STATUS_TJ:  Record<string, string> = { free: "Холӣ", res: "Брон", sold: "Фурӯхта" };

function printReceiptDual(apt:any, pay:any, store:any, single=false) {
  const {payments, projects} = store;
  const proj = projects.find((p:any)=>p.id===apt.projectId);
  const total = apt.area * apt.pricePerSqm;
  const allPays = payments[apt.id]??[];
  const paid = allPays.reduce((s:number,p:any)=>s+p.sumTJS,0);
  const balance = total - paid;
  const dateStr = new Date().toLocaleDateString("ru",{day:"numeric",month:"long",year:"numeric"});

  function numW(n:number):string {
    n=Math.round(n);
    const ones=["","як","ду","се","чор","панҷ","шаш","ҳафт","ҳашт","нӯҳ","даҳ","ёздаҳ","дувоздаҳ","сездаҳ","чордаҳ","понздаҳ","шонздаҳ","ҳабдаҳ","ҳаждаҳ","нӯздаҳ"];
    const tens=["","","бист","си","чил","панҷоҳ","шаст","ҳафтод","ҳаштод","навад"];
    const huns=["","сад","дусад","сесад","чорсад","панҷсад","шашсад","ҳафтсад","ҳаштсад","нӯҳсад"];
    function b(x:number):string{let r="";const h=Math.floor(x/100),rem=x%100;if(h)r+=huns[h]+" ";if(rem<20)r+=ones[rem];else{r+=tens[Math.floor(rem/10)];if(rem%10)r+=" у "+ones[rem%10];}return r.trim();}
    let res="";const M=Math.floor(n/1e6),K=Math.floor((n%1e6)/1000),R=n%1000;
    if(M)res+=b(M)+" миллион ";if(K)res+=b(K)+" ҳазор ";if(R)res+=b(R);
    return res.trim()+" сомонӣ";
  }

  const logoSrc = "/logo.png";

  const receiptHTML = (copy:string) => `
    <div style="width:100%;font-family:'Times New Roman',serif;font-size:10pt;color:#000;padding:8mm 10mm;box-sizing:border-box;">
      <div style="display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:6px;padding-bottom:6px;border-bottom:2px solid #000;">
        <div style="display:flex;align-items:center;gap:8px;">
          <img src="${logoSrc}" style="width:40px;height:40px;object-fit:contain;" onerror="this.style.display='none'"/>
          <div>
            <div style="font-size:12pt;font-weight:700;">ҶДММ «БУРҶИ БОХТАР»</div>
            <div style="font-size:8pt;color:#555;">ЖК «${proj?.name??''}» · ИНН 280018205</div>
          </div>
        </div>
        <div style="text-align:right;">
          <div style="font-size:11pt;font-weight:700;">КВИТАНСИЯ</div>
          <div style="font-size:9pt;">№ ${pay.receiptNumber??pay.id}</div>
          <div style="font-size:8pt;color:#555;">${dateStr}</div>
          <div style="font-size:8pt;color:#888;border:1px solid #ccc;border-radius:4px;padding:1px 5px;margin-top:2px;">${copy}</div>
        </div>
      </div>
      <div style="background:#f8f8f8;border-radius:4px;padding:5px 8px;margin-bottom:6px;">
        <div style="font-size:9pt;color:#666;">Пардозанда</div>
        <div style="font-size:11pt;font-weight:700;">${apt.client??'—'}</div>
        <div style="font-size:9pt;color:#555;">Кв. №${apt.number} · ${apt.area} м² · ${apt.floor}-ошёна</div>
      </div>
      <table style="width:100%;border-collapse:collapse;font-size:9pt;margin-bottom:6px;">
        <tr><td style="padding:2px 0;color:#666;width:45%;">Нархи умумӣ</td><td style="text-align:right;font-weight:600;">${total.toLocaleString('ru')} TJS</td></tr>
        <tr><td style="padding:2px 0;color:#666;">Мақсади пардохт</td><td style="text-align:right;">${pay.label}</td></tr>
        <tr><td style="padding:2px 0;color:#666;">Санаи пардохт</td><td style="text-align:right;">${pay.date}</td></tr>
        <tr><td style="padding:2px 0;color:#666;">Усули пардохт</td><td style="text-align:right;">${pay.method}${pay.label&&pay.label.includes("(")?pay.label.substring(pay.label.indexOf("(")):"" }</td></tr>
        ${pay.currency!=="TJS"?`<tr><td style="padding:2px 0;color:#666;">Асъор</td><td style="text-align:right;">${pay.sumOrig?.toLocaleString('ru')} ${pay.currency} × ${pay.rate}</td></tr>`:""}
      </table>
      <div style="border-top:1px solid #000;padding-top:4px;margin-bottom:4px;display:flex;justify-content:space-between;align-items:baseline;">
        <span style="font-size:10pt;font-weight:700;">Маблағи пардохт</span>
        <span style="font-size:14pt;font-weight:700;">${pay.sumTJS.toLocaleString('ru')} TJS</span>
      </div>
      <div style="font-style:italic;font-size:8.5pt;color:#555;margin-bottom:5px;">${numW(pay.sumTJS)}</div>
      ${balance>0
        ?`<div style="background:#fff0f0;border-radius:4px;padding:3px 8px;font-size:9pt;display:flex;justify-content:space-between;margin-bottom:5px;"><span style="color:#c00;">Боқимонда қисмпардохт</span><span style="font-weight:700;color:#c00;">${balance.toLocaleString('ru')} TJS</span></div>`
        :`<div style="background:#f0fff0;border-radius:4px;padding:3px 8px;font-size:9pt;text-align:center;margin-bottom:5px;color:#060;font-weight:600;">✓ Пурра пардохт шуд</div>`
      }
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:16px;margin-top:6px;">
        <div><div style="font-size:8pt;color:#666;margin-bottom:10px;">Намояндаи Фурӯшанда</div>
          <div style="border-bottom:1px solid #000;margin-bottom:2px;"></div>
          <div style="font-size:7.5pt;color:#888;">имзо / М.П.</div></div>
        <div><div style="font-size:8pt;color:#666;margin-bottom:10px;">Харидор</div>
          <div style="border-bottom:1px solid #000;margin-bottom:2px;"></div>
          <div style="font-size:7.5pt;color:#888;">имзо</div></div>
      </div>
    </div>`;

  const w = window.open("", "_blank", "width=800,height=600");
  if(!w){ alert("Браузер popup-ро блок кард. Иҷозат диҳед."); return; }
  const doc = w.document;
  const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><style>
    @page{size:A4;margin:8mm}
    body{margin:0;padding:0;background:#fff;}
    .copy{width:100%;min-height:128mm;border-bottom:1px dashed #aaa;}
    .copy:last-child{border-bottom:none;}
    @media print{body{-webkit-print-color-adjust:exact;print-color-adjust:exact;}}
  </style></head><body>
    <div class="copy">${receiptHTML("Нусхаи ширкат")}</div>
    ${!single?`<div class="copy">${receiptHTML("Нусхаи харидор")}</div>`:""}
  </body></html>`;
  doc.open(); doc.write(html); doc.close();
  // Wait for logo to load
  setTimeout(()=>{
    w.print();
  },300);
}

function printElement(id: string) {
  const el = document.getElementById(id);
  if (!el) return;
  const w = window.open("", "_blank", "width=900,height=700");
  if (!w) { alert("Браузер popup-ро блок кард. Иҷозат диҳед."); return; }
  const doc = w.document;
  doc.open();
  doc.write(`<!DOCTYPE html><html><head><meta charset="utf-8"><style>
    @page{size:A4;margin:12mm}
    body{font-family:'Arial',sans-serif;font-size:11px;color:#000;background:#fff;}
    *{box-sizing:border-box;}
    table{width:100%;border-collapse:collapse;}
    th,td{border:1px solid #aaa;padding:4px 6px;}
    th{background:#f0f0f0;}
    img{max-width:100%;}
    .no-print{display:none!important;}
  </style></head><body>${el.outerHTML}</body></html>`);
  doc.close();
  setTimeout(() => { w.print(); }, 300);
}

export default function CrmPage() {
  const sp = useSearchParams();
  const [tab, setTab]         = useState(sp.get("tab") ?? "chess");
  const [selProj, setSelProj] = useState(1);
  const [selApt, setSelApt]   = useState<Apartment | null>(null);
  const [mounted, setMounted] = useState(false);
  useEffect(() => { useStore.persist.rehydrate();
    setMounted(true); useAuthStore.persist.rehydrate(); }, []);

  const store = useStore();
  const { projects, getApts, payments } = store;
  const { currentUser: authUser, hasAccess , isLoggedIn } = useAuthStore();
  const { lang } = useLangStore();
  const canEdit = hasAccess("crm", "edit");

  // Show only allowed projects
  const allowedPids = authUser?.allowedProjects;
  const visibleProjects = projects.filter((p:any) =>
    !allowedPids || allowedPids.length === 0 || allowedPids.includes(p.id)
  );

  const proj = projects.find(p => p.id === selProj);
  const apts = getApts(selProj);
  if (!mounted) return null;
  if (!isLoggedIn) { return null; }

  const sold  = apts.filter(a => a.status === "sold").length;
  const res   = apts.filter(a => a.status === "res").length;
  const free  = apts.filter(a => a.status === "free").length;
  const totalRevenue = apts.filter(a => a.status === "sold")
    .reduce((s, a) => s + (payments[a.id] ?? []).reduce((x, p) => x + p.sumTJS, 0), 0);
  const totalDebt = apts.filter(a => a.status === "sold")
    .reduce((s, a) => {
      const t = aptTotalPrice(a.area, a.pricePerSqm);
      const p = (payments[a.id] ?? []).reduce((x, py) => x + py.sumTJS, 0);
      return s + Math.max(0, t - p);
    }, 0);

  const activeProjects = visibleProjects.filter((p:any) => (!p.status || p.status === "active"));
  const totalApts = activeProjects.reduce((a:number, p:any) => a + getApts(p.id).length, 0);
  const resVal  = apts.filter(a=>a.status==="res").reduce((s,a)=>s+aptTotalPrice(a.area,a.pricePerSqm),0);
  const freeVal = apts.filter(a=>a.status==="free").reduce((s,a)=>s+aptTotalPrice(a.area,a.pricePerSqm),0);

  return (
    <div className="min-h-screen bg-[#f7f7f5]">
      <Navbar />
      <style>{`
        @keyframes crm-fade-up{from{opacity:0;transform:translateY(18px)}to{opacity:1;transform:translateY(0)}}
        @keyframes hero-pan{0%{background-position:0% 50%}50%{background-position:100% 50%}100%{background-position:0% 50%}}
        @keyframes crm-num-in{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:translateY(0)}}
        @keyframes chess-cell-in{from{opacity:0;transform:scale(.84) translateY(4px)}to{opacity:1;transform:scale(1) translateY(0)}}
        @keyframes chess-pulse{0%,100%{box-shadow:0 0 0 0 rgba(22,163,74,.45)}70%{box-shadow:0 0 0 8px rgba(22,163,74,0)}}
        @keyframes chess-shimmer{0%{background-position:200% center}100%{background-position:-200% center}}
        .crm-stat-card{background:#fff;border:1px solid #e8e8e5;border-radius:16px;padding:18px 20px;box-shadow:0 1px 5px rgba(0,0,0,.04);transition:box-shadow .2s,transform .2s}
        .crm-stat-card:hover{box-shadow:0 6px 18px rgba(0,0,0,.08);transform:translateY(-2px)}
        .crm-proj-btn{display:flex;align-items:center;gap:8px;padding:8px 14px;border-radius:14px;font-size:12px;cursor:pointer;font-family:inherit;transition:all .2s;border:1px solid #e5e7eb;background:#fff;color:#374151;box-shadow:0 1px 4px rgba(0,0,0,.06)}
        .crm-proj-btn.active{background:linear-gradient(135deg,#064e3b,#16a34a);color:#fff;border:none;box-shadow:0 4px 16px rgba(22,163,74,.3)}
        .crm-tab-pill{font-size:11px;padding:6px 16px;border-radius:10px;border:none;cursor:pointer;font-family:inherit;transition:all .15s;background:transparent;color:#6b7280;font-weight:400}
        .crm-tab-pill.active{background:linear-gradient(135deg,#065f46,#16a34a);color:#fff;font-weight:600;box-shadow:0 2px 8px rgba(22,163,74,.25)}
        .chess-kpi-card{border-radius:14px;padding:12px 14px;cursor:pointer;font-family:inherit;text-align:left;transition:all .22s cubic-bezier(.2,.8,.3,1);border:1.5px solid transparent;position:relative;overflow:hidden;}
        .chess-kpi-card::after{content:"";position:absolute;inset:0;opacity:0;transition:opacity .22s;background:radial-gradient(circle at 60% 30%,rgba(255,255,255,.55),transparent 65%)}
        .chess-kpi-card:hover::after,.chess-kpi-card.kpi-focused::after{opacity:1}
        .chess-cell{transition:transform .14s cubic-bezier(.2,.8,.25,1),box-shadow .14s,opacity .2s;position:relative;flex-shrink:0;cursor:pointer;overflow:hidden;animation:chess-cell-in .28s ease both;}
        .chess-cell:hover{transform:scale(1.07)!important;z-index:20;}
        .chess-cell.selected{animation:chess-pulse 2s infinite!important;z-index:25;}
        .chess-floor-lbl{font-size:10px;color:#94a3b8;font-weight:600;text-align:right;flex-shrink:0;padding-right:4px;letter-spacing:.3px;user-select:none;}
        .chess-sec-lbl{font-size:9px;color:#94a3b8;font-weight:700;text-align:center;flex-shrink:0;text-transform:uppercase;letter-spacing:.8px;}
        .chess-sec-sep{width:1px;background:linear-gradient(to bottom,transparent,#e2e8f0 30%,#e2e8f0 70%,transparent);flex-shrink:0;align-self:stretch;}
        @media(max-width:640px){.crm-sum-grid{grid-template-columns:repeat(2,1fr)!important}}
      `}</style>
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-5">

        {/* ── Mini hero ── */}
        <div style={{background:"linear-gradient(115deg,#15803d,#16a34a,#22c55e,#15803d)",backgroundSize:"300% 300%",borderRadius:20,padding:"28px 28px 22px",marginBottom:20,position:"relative",overflow:"hidden",boxShadow:"0 4px 28px rgba(21,128,61,.32)",animation:"crm-fade-up .5s ease both, hero-pan 14s ease infinite"}}>
          <div style={{position:"absolute",inset:0,background:"linear-gradient(105deg,transparent 40%,rgba(255,255,255,.07) 55%,transparent 70%)",pointerEvents:"none"}}/>
          <div style={{position:"absolute",top:-50,right:-40,width:220,height:220,borderRadius:"50%",background:"radial-gradient(circle,rgba(255,255,255,.1) 0%,transparent 65%)",pointerEvents:"none"}}/>
          <div style={{position:"relative",zIndex:1,display:"flex",alignItems:"center",justifyContent:"space-between",flexWrap:"wrap",gap:16}}>
            <div>
              <div style={{fontSize:9,color:"rgba(255,255,255,.5)",fontWeight:700,letterSpacing:3,textTransform:"uppercase",marginBottom:8}}>Модули фурӯш</div>
              <h1 style={{fontSize:"clamp(20px,3vw,30px)",fontWeight:900,color:"#fff",letterSpacing:-.5,lineHeight:1.1,margin:0}}>{tr("page_title_crm",lang)}</h1>
              <p style={{fontSize:12,color:"rgba(255,255,255,.6)",margin:"6px 0 0"}}>{activeProjects.length} лоиҳа · {totalApts} хона</p>
            </div>
            <div style={{display:"flex",gap:20,flexWrap:"wrap"}}>
              {[{v:totalRevenue,lbl:"Пардохта",c:"#86efac"},{v:totalDebt,lbl:"Қарздорӣ",c:"#fca5a5"}].map(k=>(
                <div key={k.lbl} style={{textAlign:"right"}}>
                  <div style={{fontSize:9,color:"rgba(255,255,255,.5)",fontWeight:700,letterSpacing:2,marginBottom:4}}>{k.lbl}</div>
                  <div style={{fontSize:17,fontWeight:700,color:k.c,letterSpacing:-.3}}>{fmtShort(k.v)}</div>
                  <div style={{fontSize:9,color:"rgba(255,255,255,.35)"}}>TJS</div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* ── Summary strip ── */}
        <div className="crm-sum-grid" style={{display:"grid",gridTemplateColumns:"repeat(4,1fr)",gap:12,marginBottom:20}}>
          {([
            {lbl:"Умумии пардохта",  n:totalRevenue, sub:`${sold} хона фурӯхта`,   col:"#16a34a", ic:"💰", delay:0.1},
            {lbl:"Қисмпардохт",      n:totalDebt,    sub:"пардохт нашудааст",       col:"#dc2626", ic:"⚠️", delay:0.18},
            {lbl:"Дар брон",         n:resVal,        sub:`${res} хона брон`,         col:"#d97706", ic:"🔒", delay:0.26},
            {lbl:"Потенсиал",        n:freeVal,       sub:`${free} хона мавҷуд`,     col:"#2563eb", ic:"🏗", delay:0.34},
          ] as any[]).map((k:any,i:number)=>(
            <div key={k.lbl} className="crm-stat-card" style={{animation:`crm-fade-up .45s ease ${k.delay}s both`}}>
              <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",marginBottom:10}}>
                <div style={{fontSize:9,color:"#94a3b8",fontWeight:700,textTransform:"uppercase",letterSpacing:1.5}}>{k.lbl}</div>
                <span style={{fontSize:14,opacity:.7}}>{k.ic}</span>
              </div>
              <div style={{fontSize:"clamp(14px,1.6vw,19px)",fontWeight:700,color:k.col,letterSpacing:-.2,lineHeight:1.1,marginBottom:6}}>
                <CrmAnimNum n={k.n} fmt={fmtShort} delay={k.delay+0.1}/>
                <span style={{fontSize:10,fontWeight:500,color:"#94a3b8",marginLeft:4}}>TJS</span>
              </div>
              <div style={{fontSize:11,color:"#94a3b8"}}>{k.sub}</div>
            </div>
          ))}
        </div>

        {/* ── Project tabs ── */}
        <div style={{display:"flex",justifyContent:"center",marginBottom:16,flexWrap:"wrap",gap:8,animation:"crm-fade-up .5s ease .2s both"}}>
          {activeProjects.map((p:any) => {
            const pa = getApts(p.id);
            const ps = pa.filter((a:any)=>a.status==="sold").length;
            const pct = pa.length > 0 ? Math.round(ps / pa.length * 100) : 0;
            const isActive = selProj===p.id;
            return (
              <button key={p.id} onClick={() => { setSelProj(p.id); setSelApt(null); setTab("chess"); }}
                className={`crm-proj-btn${isActive?" active":""}`}>
                <span style={{fontSize:16}}>{p.icon}</span>
                <span style={{fontWeight:isActive?700:500}}>{p.name}</span>
                <span style={{fontSize:9,padding:"2px 8px",borderRadius:20,fontWeight:700,
                  background:isActive?"rgba(255,255,255,.2)":pct>=70?"#dcfce7":pct>=40?"#fef9c3":"#f3f4f6",
                  color:isActive?"#fff":pct>=70?"#16a34a":pct>=40?"#a16207":"#6b7280"}}>{pct}%</span>
              </button>
            );
          })}
        </div>

        {/* ── Inner tabs ── */}
        <div style={{display:"flex",justifyContent:"center",marginBottom:20}}>
          <div style={{display:"flex",gap:2,background:"#f0fdf4",border:"1px solid #bbf7d0",borderRadius:14,padding:3}}>
            {[["chess","🏠","crm_tab_chess"],["clients","👥","crm_tab_clients"],["setup","⚙️","crm_tab_setup"]].map(([k,icon,key]) => (
              <button key={k} onClick={() => setTab(k)} className={`crm-tab-pill${tab===k?" active":""}`}>{icon} {tr(key,lang)}</button>
            ))}
          </div>
        </div>

        {tab==="chess"   && proj && <ChessPanel proj={proj} apts={apts} selApt={selApt} onSelect={(a: any)=>{setSelApt(a);setTimeout(()=>document.getElementById("apt-panel")?.scrollIntoView({behavior:"smooth",block:"nearest"}),100);}} store={store} canEdit={canEdit} userName={authUser?.name??""} />}
        {tab==="clients" && <ClientsPanel apts={apts} payments={payments} store={store} contracts={store.contracts} proj={proj} />}
        {tab==="setup"   && <SetupPanel store={store} />}
      </div>
    </div>
  );
}

/* ══════════════════════════════════════════
   CHESS PANEL
══════════════════════════════════════════ */
const CHESS_STATUS = {
  free: {
    bg:"linear-gradient(145deg,#f0fdf4,#dcfce7)",   // soft — KPI / legend
    cell:"#3fb87f",                                 // flat — grid cells
    border:"rgba(134,239,172,.7)", cellBorder:"rgba(4,120,87,.3)",
    text:"#15803d", cellText:"#ffffff", glow:"rgba(16,185,129,.25)",
    icon:"🟢", label:"Холӣ",
  },
  res:  {
    bg:"linear-gradient(145deg,#fffbeb,#fef3c7)",
    cell:"#f0a93a",
    border:"rgba(252,176,69,.7)", cellBorder:"rgba(146,64,14,.3)",
    text:"#b45309", cellText:"#ffffff", glow:"rgba(245,158,11,.25)",
    icon:"🟡", label:"Брон",
  },
  sold: {
    bg:"linear-gradient(145deg,#fff1f2,#fecdd3)",
    cell:"#e8563f",
    border:"rgba(251,113,133,.7)", cellBorder:"rgba(159,18,57,.3)",
    text:"#dc2626", cellText:"#ffffff", glow:"rgba(244,63,94,.25)",
    icon:"🔴", label:"Фурӯхта",
  },
};
const CELL_SIZES = {
  sm: { w:66, h:54, gap:3, numFs:12, subFs:8, floorW:22 },
  md: { w:82, h:66, gap:4, numFs:14, subFs:9, floorW:28 },
  lg: { w:98, h:80, gap:5, numFs:15, subFs:9.5, floorW:32 },
};

function ChessPanel({ proj, apts, selApt, onSelect, store, canEdit, userName }: any) {
  const [statusFocus, setStatusFocus] = useState<"free"|"res"|"sold"|null>(null);
  const [tooltip, setTooltip] = useState<{apt:Apartment;x:number;y:number}|null>(null);
  const [cellSize, setCellSize] = useState<"sm"|"md"|"lg">("md");
  const [floorFilter, setFloorFilter] = useState<number|"all">("all");
  const [sectionFilter, setSectionFilter] = useState<number|"all">("all");
  const [roomsFilter, setRoomsFilter] = useState<number|"all">("all");
  const [areaFilter, setAreaFilter] = useState<number|"all">("all");
  const [ppsFilter, setPpsFilter] = useState<number|"all">("all");
  const { payments } = store;

  const sortNum=(a:number,b:number)=>a-b;
  const floorOptions   = Array.from(new Set(apts.map((a:any)=>a.floor))).sort(sortNum).reverse() as number[];
  const sectionOptions = Array.from(new Set(apts.map((a:any)=>a.section))).sort(sortNum) as number[];
  const roomsOptions   = Array.from(new Set(apts.map((a:any)=>a.rooms))).sort(sortNum) as number[];
  const areaOptions    = Array.from(new Set(apts.map((a:any)=>a.area))).sort(sortNum) as number[];
  const ppsOptions     = Array.from(new Set(apts.map((a:any)=>a.pricePerSqm))).sort(sortNum) as number[];
  const entranceLabel  = proj.blocks>1 ? "Подъезд" : "Бахш";

  const filtersActive = floorFilter!=="all"||sectionFilter!=="all"||roomsFilter!=="all"||areaFilter!=="all"||ppsFilter!=="all"||statusFocus!==null;
  const resetFilters = () => { setStatusFocus(null); setFloorFilter("all"); setSectionFilter("all"); setRoomsFilter("all"); setAreaFilter("all"); setPpsFilter("all"); };

  // Filter: combine status focus + dropdown filters
  const aptVisible = (apt: any) => {
    if (statusFocus !== null && apt.status !== statusFocus) return false;
    if (floorFilter !== "all" && apt.floor !== floorFilter) return false;
    if (sectionFilter !== "all" && apt.section !== sectionFilter) return false;
    if (roomsFilter !== "all" && apt.rooms !== roomsFilter) return false;
    if (areaFilter !== "all" && apt.area !== areaFilter) return false;
    if (ppsFilter !== "all" && apt.pricePerSqm !== ppsFilter) return false;
    return true;
  };

  const soldApts = apts.filter((a:any)=>a.status==="sold");
  const resApts  = apts.filter((a:any)=>a.status==="res");
  const freeApts = apts.filter((a:any)=>a.status==="free");
  const sold=soldApts.length, res=resApts.length, free=freeApts.length;
  const totalArea = apts.reduce((s:number,a:any)=>s+a.area,0);
  const soldArea  = soldApts.reduce((s:number,a:any)=>s+a.area,0);
  const totalRevenue = soldApts.reduce((s:number,a:any)=>s+(payments[a.id]??[]).reduce((x:number,p:any)=>x+p.sumTJS,0),0);
  const potentialRevenue = apts.reduce((s:number,a:any)=>s+aptTotalPrice(a.area,a.pricePerSqm),0);
  const occupancyPct = apts.length>0 ? Math.round(sold/apts.length*100) : 0;
  const revenuePct   = potentialRevenue>0 ? Math.round(totalRevenue/potentialRevenue*100) : 0;

  const C = CELL_SIZES[cellSize];
  const maxSections = proj.aptLayout
    ? Math.max(...proj.aptLayout.map((a:any)=>a.section||1))
    : proj.sections;

  // Section-level stats for footer
  const secStats = Array.from({length:maxSections},(_,si)=>{
    const s=si+1;
    const secApts=apts.filter((a:any)=>a.section===s);
    return { sold:secApts.filter((a:any)=>a.status==="sold").length, total:secApts.length };
  });

  const exportChessPDF = () => {
    const rows = apts.map((a:any)=>{
      const pays=(payments[a.id]??[]);
      const paid=pays.reduce((x:number,p:any)=>x+p.sumTJS,0);
      const total=aptTotalPrice(a.area,a.pricePerSqm);
      return [a.number, a.floor, a.section, `${a.rooms}-хона`, `${a.area}м²`,
        CHESS_STATUS[a.status as keyof typeof CHESS_STATUS]?.label??a.status,
        a.client||"—", total.toLocaleString("ru"), paid.toLocaleString("ru")];
    });
    const iframe=document.createElement("iframe");
    iframe.style.cssText="position:fixed;top:-9999px;left:-9999px;width:0;height:0;border:0;";
    document.body.appendChild(iframe);
    const doc=iframe.contentWindow?.document;if(!doc)return;
    doc.write(`<!DOCTYPE html><html><head><meta charset="utf-8"><style>
      @page{size:A4 landscape;margin:10mm}body{font-family:Arial,sans-serif;font-size:10px}
      h2{margin:0 0 4px;font-size:16px}p{margin:0 0 10px;color:#666;font-size:11px}
      table{width:100%;border-collapse:collapse}th,td{border:1px solid #ddd;padding:4px 6px}
      th{background:#f1f5f9;font-size:9px;text-transform:uppercase;letter-spacing:.5px;color:#64748b}
      .free{color:#16a34a}.res{color:#ca8a04}.sold{color:#dc2626}
    </style></head><body>
      <h2>🏠 Шахматкаи квартираҳо — ${proj.name}</h2>
      <p>Санаи чоп: ${new Date().toLocaleDateString("ru")} · Фурӯхта: ${sold}/${apts.length} · Даромад: ${totalRevenue.toLocaleString("ru")} TJS</p>
      <table><thead><tr><th>№</th><th>Ошёна</th><th>Бахш</th><th>Ҳуҷраҳо</th><th>Масоҳат</th><th>Статус</th><th>Харидор</th><th>Нарх</th><th>Пардохта</th></tr></thead>
      <tbody>${rows.map((r:any[])=>`<tr class="${r[5]==="Холӣ"?"free":r[5]==="Брон"?"res":"sold"}">${r.map((c:any)=>`<td>${c}</td>`).join("")}</tr>`).join("")}</tbody></table>
    </body></html>`);
    doc.close();
    setTimeout(()=>{iframe.contentWindow?.print();setTimeout(()=>document.body.removeChild(iframe),2000);},400);
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[1fr_300px] gap-4 items-start" style={{animation:"crm-fade-up .4s ease both"}}>
    <div>
      {/* Project gallery + info */}
      <ProjectBanner proj={proj} sold={sold} res={res} free={free} apts={apts} totalArea={totalArea} soldArea={soldArea} usdRate={store.usdRate||10.92} payments={store.payments}/>

      {/* Bulk price tool */}
      {canEdit && <BulkPricePanel apts={apts} proj={proj} store={store}/>}

      {/* ── Filter bar ── */}
      <div style={{display:"flex",flexWrap:"wrap",gap:8,marginBottom:12,alignItems:"center",background:"#fff",border:"1px solid #e8e8e5",borderRadius:14,padding:"10px 12px"}}>
        {[
          {label:entranceLabel, value:sectionFilter, set:setSectionFilter, opts:sectionOptions, fmt:(v:number)=>`${entranceLabel} ${v}`},
          {label:"Этаж", value:floorFilter, set:setFloorFilter, opts:floorOptions, fmt:(v:number)=>`${v}-ошёна`},
          {label:"Комнаты", value:roomsFilter, set:setRoomsFilter, opts:roomsOptions, fmt:(v:number)=>`${v}-хона`},
          {label:"Площадь, м²", value:areaFilter, set:setAreaFilter, opts:areaOptions, fmt:(v:number)=>`${v} м²`},
          {label:"Цена м², руб.", value:ppsFilter, set:setPpsFilter, opts:ppsOptions, fmt:(v:number)=>v.toLocaleString("ru")},
        ].map((f,i)=>(
          <select key={i} value={f.value as any} onChange={e=>(f.set as any)(e.target.value==="all"?"all":+e.target.value)}
            style={{fontSize:11,fontWeight:600,color:f.value==="all"?"#6b7280":"#1a1a1a",background:f.value==="all"?"#f8fafc":"#eef2ff",
              border:`1px solid ${f.value==="all"?"#e2e8f0":"#c7d2fe"}`,borderRadius:9,padding:"6px 10px",cursor:"pointer",outline:"none"}}>
            <option value="all">{f.label}</option>
            {f.opts.map((v:number)=>(<option key={v} value={v}>{f.fmt(v)}</option>))}
          </select>
        ))}
        {filtersActive&&(
          <button onClick={resetFilters}
            style={{marginLeft:"auto",padding:"6px 12px",borderRadius:9,border:"1px solid #fca5a5",background:"#fff1f2",fontSize:11,fontWeight:600,color:"#dc2626",cursor:"pointer",whiteSpace:"nowrap"}}>
            ✕ Сбросить фильтры
          </button>
        )}
      </div>

      {/* ── Status filter cards ── */}
      <div style={{display:"grid",gridTemplateColumns:"repeat(3,1fr)",gap:10,marginBottom:14}}>
        {(["free","res","sold"] as const).map(s=>{
          const cs=CHESS_STATUS[s];
          const count=s==="free"?free:s==="res"?res:sold;
          const pct=apts.length>0?Math.round(count/apts.length*100):0;
          const focused=statusFocus===s;
          const dimmed=statusFocus!==null&&!focused;
          return (
            <button key={s}
              onClick={()=>setStatusFocus(f=>f===s?null:s)}
              className={`chess-kpi-card${focused?" kpi-focused":""}`}
              style={{
                background:dimmed?"#f8fafc":cs.bg,
                borderColor:dimmed?"#e5e7eb":cs.border,
                boxShadow:focused?`0 6px 22px ${cs.glow}`:(dimmed?"none":`0 2px 8px ${cs.glow}`),
                opacity:dimmed?.4:1,
                transform:focused?"translateY(-3px)":"translateY(0)",
              }}>
              <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",marginBottom:5}}>
                <span style={{fontSize:9,fontWeight:700,textTransform:"uppercase",letterSpacing:.8,color:dimmed?"#94a3b8":cs.text}}>{cs.label}</span>
                <span style={{fontSize:10,background:dimmed?"#f1f5f9":cs.text+"1e",color:dimmed?"#9ca3af":cs.text,borderRadius:20,padding:"1px 8px",fontWeight:700}}>{pct}%</span>
              </div>
              <div style={{fontSize:26,fontWeight:700,color:dimmed?"#9ca3af":cs.text,lineHeight:1,letterSpacing:-.5,marginBottom:3}}>{count}</div>
              <div style={{fontSize:9,color:dimmed?"#cbd5e1":cs.text+"99",display:"flex",alignItems:"center",gap:4}}>
                <span>{cs.icon}</span>
                <span>{focused?"▶ Филтр фаъол":"хона · клик → филтр"}</span>
              </div>
            </button>
          );
        })}
      </div>

      {/* ── Progress bars ── */}
      <div style={{background:"#fff",border:"1px solid #e8e8e5",borderRadius:16,padding:"12px 16px",marginBottom:10,display:"flex",flexWrap:"wrap",gap:12,alignItems:"center"}}>
        <div style={{flex:"1 1 160px"}}>
          <div style={{display:"flex",justifyContent:"space-between",marginBottom:4}}>
            <span style={{fontSize:9,fontWeight:700,color:"#94a3b8",textTransform:"uppercase",letterSpacing:.8}}>Фурӯши умумӣ</span>
            <span style={{fontSize:10,fontWeight:800,color:"#16a34a"}}>{occupancyPct}%</span>
          </div>
          <div style={{height:7,background:"#f1f5f9",borderRadius:4,overflow:"hidden"}}>
            <div style={{height:"100%",width:`${occupancyPct}%`,background:"linear-gradient(90deg,#22c55e,#16a34a)",borderRadius:4,transition:"width .6s ease"}}/>
          </div>
        </div>
        <div style={{flex:"1 1 160px"}}>
          <div style={{display:"flex",justifyContent:"space-between",marginBottom:4}}>
            <span style={{fontSize:9,fontWeight:700,color:"#94a3b8",textTransform:"uppercase",letterSpacing:.8}}>Пардохта</span>
            <span style={{fontSize:10,fontWeight:600,color:"#2563eb"}}>{fmtShort(totalRevenue)} TJS</span>
          </div>
          <div style={{height:7,background:"#f1f5f9",borderRadius:4,overflow:"hidden"}}>
            <div style={{height:"100%",width:`${revenuePct}%`,background:"linear-gradient(90deg,#60a5fa,#2563eb)",borderRadius:4,transition:"width .6s ease"}}/>
          </div>
        </div>
        <div style={{display:"flex",alignItems:"center",gap:6,marginLeft:"auto"}}>
          {statusFocus&&(
            <button onClick={()=>setStatusFocus(null)}
              style={{padding:"5px 10px",borderRadius:9,border:"1px solid #fca5a5",background:"#fff1f2",fontSize:10,fontWeight:600,color:"#dc2626",cursor:"pointer",whiteSpace:"nowrap"}}>
              ✕ Ҳама
            </button>
          )}
          <div style={{display:"flex",gap:2,background:"#f1f5f9",borderRadius:10,padding:3}}>
            {(["sm","md","lg"] as const).map(v=>(
              <button key={v} onClick={()=>setCellSize(v)}
                style={{width:26,height:22,borderRadius:7,border:"none",cursor:"pointer",fontFamily:"inherit",fontSize:9,fontWeight:700,transition:"all .15s",
                  background:cellSize===v?"#1a1a1a":"transparent",color:cellSize===v?"#fff":"#6b7280"}}>
                {v==="sm"?"S":v==="md"?"M":"L"}
              </button>
            ))}
          </div>
          <button onClick={exportChessPDF}
            style={{padding:"5px 10px",borderRadius:9,border:"1px solid #e2e8f0",background:"#fff",fontSize:10,fontWeight:600,cursor:"pointer",color:"#374151",display:"flex",alignItems:"center",gap:4}}>
            📄 PDF
          </button>
        </div>
      </div>

      {/* ── Chess grid ── */}
      <div style={{background:"linear-gradient(160deg,#fafbff 0%,#ffffff 50%,#f8fff9 100%)",border:"1px solid #e8e8e5",borderRadius:20,padding:"14px 10px 10px",overflowX:"auto",boxShadow:"0 4px 24px rgba(0,0,0,.05),inset 0 1px 0 rgba(255,255,255,.9)"}}>
        {/* Section headers */}
        <div style={{display:"flex",gap:C.gap,marginLeft:C.floorW+8,marginBottom:6,paddingLeft:2}}>
          {Array.from({length:maxSections},(_,i)=>(
            <React.Fragment key={i}>
              {i>0&&<div className="chess-sec-sep" style={{height:16,alignSelf:"center"}}/>}
              <div className="chess-sec-lbl" style={{width:C.w,flexShrink:0}}>
                {proj.blocks>1?(proj.blockNames?.[i]||`Подъезд ${i+1}`):`Бахш ${i+1}`}
              </div>
            </React.Fragment>
          ))}
        </div>

        {/* Unit-type sub-labels per column */}
        <div style={{display:"flex",gap:C.gap,marginLeft:C.floorW+8,marginBottom:8,paddingLeft:2}}>
          {Array.from({length:maxSections},(_,i)=>{
            const secApts=apts.filter((a:any)=>a.section===i+1);
            let unitLabel="—";
            if(secApts.length>0){
              const counts:Record<number,number>={};
              secApts.forEach((a:any)=>{counts[a.rooms]=(counts[a.rooms]||0)+1;});
              const domRooms=Object.keys(counts).map(Number).sort((a,b)=>counts[b]-counts[a])[0];
              unitLabel=domRooms===0?"Студия":`${domRooms}-хона`;
            }
            return (
              <React.Fragment key={i}>
                {i>0&&<div style={{width:1,flexShrink:0}}/>}
                <div style={{width:C.w,flexShrink:0,textAlign:"center",fontSize:9,color:"#b0b8c4",fontWeight:600}}>{unitLabel}</div>
              </React.Fragment>
            );
          })}
        </div>

        {/* Floor rows — top floor first */}
        <div style={{display:"flex",flexDirection:"column",gap:C.gap}}>
          {Array.from({length:proj.floors},(_,fi)=>{
            const f=proj.floors-fi;
            const isGround=f===1;
            return (
              <div key={f} style={{display:"flex",gap:C.gap,alignItems:"center"}}>
                {/* Floor label */}
                <div className="chess-floor-lbl" style={{width:C.floorW,fontSize:C.subFs+.5,
                  color:isGround?"#f59e0b":"#94a3b8",fontWeight:isGround?800:600}}>
                  {isGround?"1Ш":f}
                </div>
                {/* Cells */}
                {Array.from({length:maxSections},(_,si)=>{
                  const apt=apts.find((a:any)=>a.floor===f&&a.section===si+1);
                  const sep=si>0;
                  const emptyCell=(
                    <div key={`e${si}`} style={{width:C.w,height:C.h,flexShrink:0,
                      background:"#fafafa",border:"1px dashed #e8edf2",borderRadius:12,display:"flex",alignItems:"center",justifyContent:"center"}}>
                      <span style={{fontSize:8,color:"#e2e8f0"}}>—</span>
                    </div>
                  );
                  if(!apt) return (
                    <React.Fragment key={si}>
                      {sep&&<div className="chess-sec-sep"/>}
                      {emptyCell}
                    </React.Fragment>
                  );
                  const cs=CHESS_STATUS[apt.status as keyof typeof CHESS_STATUS]||CHESS_STATUS.free;
                  const dim=!aptVisible(apt);
                  const isSel=selApt?.id===apt.id;
                  const pays=(payments[apt.id]??[]);
                  const paid=pays.reduce((s:number,p:any)=>s+p.sumTJS,0);
                  const total=aptTotalPrice(apt.area,apt.pricePerSqm);
                  const paidPct=total>0?Math.round(paid/total*100):0;
                  const hasDebt=apt.status==="sold"&&paid<total;
                  const paidFull=apt.status==="sold"&&paid>=total;

                  return (
                    <React.Fragment key={si}>
                      {sep&&<div className="chess-sec-sep"/>}
                      <div
                        className={`chess-cell${isSel?" selected":""}`}
                        style={{
                          width:C.w, height:C.h, borderRadius:6,
                          background:cs.cell,
                          border:isSel?`2px solid #1a1a1a`:`1px solid ${cs.cellBorder}`,
                          boxShadow:isSel?`0 0 0 2px rgba(26,26,26,.25),0 3px 8px ${cs.glow}`:"none",
                          opacity:dim?.18:1,
                          filter:dim?"saturate(.4)":"none",
                          pointerEvents:dim?"none":"auto",
                          display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center",gap:1,
                          animationDelay:`${(fi*maxSections+si)*0.01}s`,
                        }}
                        onClick={()=>!dim&&onSelect(apt)}
                        onContextMenu={e=>{
                          e.preventDefault();
                          if(!canEdit||!store?.updateApt)return;
                          if(apt.status==="free") store.updateApt(apt.id,{status:"res"});
                          else if(apt.status==="res") store.updateApt(apt.id,{status:"free"});
                          else if(apt.status==="sold"){
                            if(window.confirm(`Кв.${apt.number}: фурӯшро бекор кунам?`))
                              store.updateApt(apt.id,{status:"free",client:undefined,clientPhone:undefined,contractId:undefined,contractDate:undefined});
                          }
                        }}
                        onMouseEnter={e=>setTooltip({apt,x:e.clientX,y:e.clientY})}
                        onMouseMove={e=>setTooltip(t=>t?{...t,x:e.clientX,y:e.clientY}:null)}
                        onMouseLeave={()=>setTooltip(null)}>

                        {/* Apt number */}
                        <span style={{fontSize:C.numFs,fontWeight:800,color:cs.cellText,lineHeight:1,letterSpacing:-.2}}>{apt.number}</span>
                        {/* Area + rooms */}
                        <span style={{fontSize:C.subFs,color:cs.cellText,opacity:.8,lineHeight:1,fontWeight:600}}>{apt.area}м²</span>
                        {cellSize!=="sm"&&<span style={{fontSize:C.subFs-.5,color:cs.cellText,opacity:.65,lineHeight:1,fontWeight:500}}>{apt.rooms||"?"}-хона</span>}

                        {/* Floor plan icon */}
                        {(apt as any).floorPlan&&(
                          <div style={{position:"absolute",top:3,left:4,fontSize:7,opacity:.6}}>📐</div>
                        )}
                        {/* Full paid checkmark */}
                        {paidFull&&(
                          <div style={{position:"absolute",top:3,right:3,width:13,height:13,borderRadius:"50%",background:"rgba(255,255,255,.92)",display:"flex",alignItems:"center",justifyContent:"center",fontSize:8,fontWeight:900,color:"#15803d",boxShadow:"0 1px 3px rgba(0,0,0,.2)"}}>✓</div>
                        )}
                        {/* Debt dot */}
                        {hasDebt&&(
                          <div style={{position:"absolute",top:4,right:4,width:7,height:7,borderRadius:"50%",background:"#fff",boxShadow:"0 0 0 2px #ef4444,0 1px 3px rgba(0,0,0,.25)"}}/>
                        )}
                        {/* Payment progress bar at bottom */}
                        {apt.status==="sold"&&(
                          <div style={{position:"absolute",bottom:0,left:0,right:0,height:4,background:"rgba(0,0,0,.18)",borderRadius:"0 0 11px 11px",overflow:"hidden"}}>
                            <div style={{height:"100%",width:`${paidPct}%`,background:paidFull?"#065f46":"rgba(255,255,255,.85)",transition:"width .4s ease"}}/>
                          </div>
                        )}
                      </div>
                    </React.Fragment>
                  );
                })}
              </div>
            );
          })}
        </div>

        {/* Section footer — sold count per section */}
        <div style={{display:"flex",gap:C.gap,marginLeft:C.floorW+8,marginTop:8,paddingLeft:2}}>
          {secStats.map((s,i)=>(
            <React.Fragment key={i}>
              {i>0&&<div style={{width:1,flexShrink:0}}/>}
              <div style={{width:C.w,flexShrink:0,textAlign:"center"}}>
                <div style={{fontSize:8,color:s.sold===s.total?"#dc2626":s.sold>0?"#d97706":"#16a34a",fontWeight:700}}>
                  {s.sold}/{s.total}
                </div>
                <div style={{height:3,background:"#f1f5f9",borderRadius:2,marginTop:2,overflow:"hidden"}}>
                  <div style={{height:"100%",width:s.total>0?`${Math.round(s.sold/s.total*100)}%`:"0%",
                    background:s.sold===s.total?"#dc2626":s.sold>0?"#f59e0b":"#22c55e",borderRadius:2}}/>
                </div>
              </div>
            </React.Fragment>
          ))}
        </div>

        {/* Legend */}
        <div style={{display:"flex",alignItems:"center",justifyContent:"center",gap:16,marginTop:12,paddingTop:10,borderTop:"1px solid #f1f5f9",flexWrap:"wrap"}}>
          {(["free","res","sold"] as const).map(s=>{
            const cs=CHESS_STATUS[s];
            return(
              <div key={s} style={{display:"flex",alignItems:"center",gap:5}}>
                <div style={{width:13,height:13,borderRadius:4,background:cs.cell,border:`1px solid ${cs.cellBorder}`,boxShadow:`inset 0 1px 0 rgba(255,255,255,.5)`}}/>
                <span style={{fontSize:10,color:"#64748b",fontWeight:500}}>{cs.label}</span>
              </div>
            );
          })}
          <div style={{display:"flex",alignItems:"center",gap:5}}>
            <div style={{width:6,height:6,borderRadius:"50%",background:"#ef4444",boxShadow:"0 0 4px rgba(239,68,68,.6)"}}/>
            <span style={{fontSize:10,color:"#64748b",fontWeight:500}}>Қарздорӣ</span>
          </div>
          <div style={{display:"flex",alignItems:"center",gap:5}}>
            <span style={{fontSize:10,fontWeight:900,color:"#16a34a"}}>✓</span>
            <span style={{fontSize:10,color:"#64748b",fontWeight:500}}>Пурра пардохт</span>
          </div>
        </div>
      </div>

      {/* Tooltip */}
      {tooltip&&<AptTooltip apt={tooltip.apt} x={tooltip.x} y={tooltip.y} payments={payments} usdRate={store.usdRate||10.92}/>}
      {canEdit&&(
        <div style={{textAlign:"center",marginTop:6,fontSize:10,color:"#94a3b8"}}>
          💡 Рост-клик → Холӣ ↔ Брон · Клик → Детальнӣ
        </div>
      )}
    </div>

    {/* RIGHT SIDE PANEL */}
    <div id="apt-panel" style={{background:"#fff",border:"1px solid #e8e8e5",borderRadius:20,overflow:"hidden",position:"sticky",top:80,alignSelf:"start",boxShadow:"0 2px 16px rgba(0,0,0,.05)"}}>
      {!selApt ? (
        <div style={{display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center",height:280,gap:12,padding:24}}>
          <div style={{width:56,height:56,borderRadius:16,background:"linear-gradient(145deg,#f0fdf4,#dcfce7)",display:"flex",alignItems:"center",justifyContent:"center",fontSize:24}}>🏠</div>
          <div style={{textAlign:"center"}}>
            <div style={{fontSize:14,fontWeight:700,color:"#374151",marginBottom:4}}>Хонаро интихоб кунед</div>
            <div style={{fontSize:11,color:"#94a3b8",lineHeight:1.5}}>Шахматка рӯи квартира клик кунед — маълумот ва таърих дар инҷо нишон дода мешавад</div>
          </div>
          <div style={{display:"grid",gridTemplateColumns:"repeat(3,1fr)",gap:8,width:"100%",marginTop:4}}>
            {(["free","res","sold"] as const).map(s=>{
              const count=s==="free"?free:s==="res"?res:sold;
              const cs=CHESS_STATUS[s];
              return(
                <div key={s} style={{textAlign:"center",background:cs.bg,border:`1px solid ${cs.border}`,borderRadius:10,padding:"8px 6px"}}>
                  <div style={{fontSize:18,fontWeight:900,color:cs.text}}>{count}</div>
                  <div style={{fontSize:8,color:cs.text,opacity:.7,fontWeight:600,textTransform:"uppercase"}}>{cs.label}</div>
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        <AptSidePanel
          apt={apts.find((a:any)=>a.id===selApt.id)||selApt}
          store={store} canEdit={canEdit} userName={userName}
          onClose={()=>onSelect(null)}
        />
      )}
    </div>
    </div>
  );
}

/* ── Bulk Price Panel ────────────────────────────────────── */
function BulkPricePanel({apts,proj,store}:any){
  const [open,setOpen]=React.useState(false);
  const [pps,setPps]=React.useState(proj.pricePerSqm||0);
  const [applyTo,setApplyTo]=React.useState<"free"|"free_res">("free");
  const unsoldFree=apts.filter((a:any)=>a.status==="free").length;
  const unsoldAll=apts.filter((a:any)=>a.status!=="sold").length;
  const count=applyTo==="free"?unsoldFree:unsoldAll;
  const oldPps=proj.pricePerSqm||0;
  const diff=pps-oldPps;
  const diffPct=oldPps>0?Math.round(diff/oldPps*100):0;

  const apply=()=>{
    const targets=apts.filter((a:any)=>applyTo==="free"?a.status==="free":a.status!=="sold");
    targets.forEach((a:any)=>store.updateApt(a.id,{pricePerSqm:pps}));
    setOpen(false);
    const msg=`✓ ${targets.length} хонаи нарх иваз шуд: ${pps.toLocaleString()} TJS/м²`;
    alert(msg);
  };

  if(!open) return(
    <div style={{display:"flex",alignItems:"center",gap:10,padding:"10px 14px",background:"linear-gradient(135deg,rgba(245,158,11,.08),rgba(245,158,11,.04))",border:"1px solid rgba(245,158,11,.25)",borderRadius:14,marginBottom:12}}>
      <span style={{fontSize:14}}>🏗</span>
      <div style={{flex:1}}>
        <div style={{fontSize:11,fontWeight:700,color:"#92400e"}}>Нархи объект тағйир кунед</div>
        <div style={{fontSize:10,color:"#b45309"}}>Ҳоло: {oldPps.toLocaleString()} TJS/м² · {unsoldFree} хонаи холӣ</div>
      </div>
      <button onClick={()=>{setPps(oldPps);setOpen(true);}}
        style={{padding:"6px 14px",borderRadius:10,background:"#f59e0b",color:"#fff",border:"none",fontSize:11,fontWeight:700,cursor:"pointer",boxShadow:"0 2px 8px rgba(245,158,11,.3)"}}>
        Тағйир додан
      </button>
    </div>
  );

  return(
    <div style={{background:"#fffbeb",border:"1px solid #fde68a",borderRadius:16,padding:"16px 18px",marginBottom:12}}>
      <div style={{display:"flex",alignItems:"center",gap:10,marginBottom:14}}>
        <span style={{fontSize:16}}>🏗</span>
        <div style={{flex:1}}>
          <div style={{fontSize:13,fontWeight:800,color:"#92400e"}}>Нархи объект (дастаи)</div>
          <div style={{fontSize:10,color:"#b45309"}}>Барои ҳамаи хонаҳои интихобшуда тағйир мешавад</div>
        </div>
        <button onClick={()=>setOpen(false)} style={{background:"none",border:"none",cursor:"pointer",fontSize:16,color:"#9ca3af"}}>✕</button>
      </div>

      {/* Apply to selector */}
      <div style={{display:"flex",gap:8,marginBottom:12}}>
        {[{v:"free",l:`Танҳо холӣ (${unsoldFree} хона)`},{v:"free_res",l:`Холӣ + Брон (${unsoldAll} хона)`}].map(o=>(
          <button key={o.v} onClick={()=>setApplyTo(o.v as any)}
            style={{flex:1,padding:"7px 10px",borderRadius:10,border:"none",cursor:"pointer",fontSize:11,fontWeight:applyTo===o.v?700:400,
              background:applyTo===o.v?"#f59e0b":"rgba(245,158,11,.15)",color:applyTo===o.v?"#fff":"#92400e",transition:"all .15s"}}>
            {o.l}
          </button>
        ))}
      </div>

      {/* Price input */}
      <div style={{display:"flex",gap:8,alignItems:"center",marginBottom:12}}>
        <input type="number" value={pps||""} onChange={e=>setPps(+e.target.value)}
          style={{flex:1,padding:"9px 12px",borderRadius:10,border:"1.5px solid #fcd34d",background:"#fff",fontSize:14,fontWeight:700,outline:"none"}}
          placeholder={String(oldPps)} min="1"/>
        <span style={{fontSize:12,color:"#92400e",fontWeight:600,whiteSpace:"nowrap"}}>TJS/м²</span>
      </div>

      {/* Preview */}
      {pps>0&&(
        <div style={{fontSize:10,color:"#92400e",marginBottom:12,padding:"8px 10px",background:"rgba(245,158,11,.1)",borderRadius:8}}>
          Ҳоло: {oldPps.toLocaleString()} → Нав: {pps.toLocaleString()} TJS/м²
          {diff!==0&&<span style={{marginLeft:8,fontWeight:700,color:diff>0?"#dc2626":"#16a34a"}}>({diff>0?"+":""}{diffPct}%)</span>}
          {" · "}{count} хона ·{" "}
          Масалан 60м²: <strong>{(60*pps).toLocaleString()} TJS</strong>
          {(store.usdRate||10.92)>0&&<span style={{marginLeft:6,color:"#2563eb"}}>≈ ${Math.round(60*pps/(store.usdRate||10.92)).toLocaleString()}</span>}
        </div>
      )}

      <div style={{display:"flex",gap:8}}>
        <button onClick={apply} disabled={!pps||pps<=0}
          style={{flex:1,padding:"9px",borderRadius:10,background:pps>0?"#f59e0b":"#e5e7eb",color:pps>0?"#fff":"#9ca3af",border:"none",fontSize:12,fontWeight:700,cursor:pps>0?"pointer":"not-allowed",boxShadow:pps>0?"0 3px 10px rgba(245,158,11,.35)":"none"}}>
          ✓ Татбиқ ба {count} хона
        </button>
        <button onClick={()=>setOpen(false)} style={{padding:"9px 16px",borderRadius:10,background:"rgba(245,158,11,.15)",border:"none",color:"#92400e",fontSize:11,fontWeight:600,cursor:"pointer"}}>
          Бекор
        </button>
      </div>
    </div>
  );
}

/* ── Project Banner with Gallery ─────────────────────────── */
function ProjectBanner({proj,sold,res,free,apts,totalArea,soldArea,usdRate,payments}:any){
  const [slide,setSlide]=React.useState(0);
  const [planOpen,setPlanOpen]=React.useState(false);
  const photos=[proj.photoFacade,proj.photoFloorPlan].filter(Boolean) as string[];
  const soldIncome=apts.filter((a:any)=>a.status==="sold")
    .reduce((s:number,a:any)=>s+(payments[a.id]??[]).reduce((x:number,p:any)=>x+p.sumTJS,0),0);
  const soldIncomeUSD=Math.round(soldIncome/(usdRate||10.92));
  const pct=apts.length>0?Math.round(sold/apts.length*100):0;
  return(
    <div className="bg-white border border-gray-100 rounded-2xl overflow-hidden mb-4">
      {/* Gallery */}
      {photos.length>0&&(
        <div className="relative overflow-hidden" style={{height:photos.length>1?200:160}}>
          {/* Slides */}
          {photos.map((src,i)=>(
            <div key={i} style={{
              position:"absolute",inset:0,
              transition:"opacity .45s cubic-bezier(.4,0,.2,1)",
              opacity:slide===i?1:0,pointerEvents:slide===i?"auto":"none",
            }}>
              <img src={src} className="w-full h-full object-cover" alt=""
                style={{filter:"brightness(.97) saturate(1.08)"}}/>
              {/* Glass overlay for text readability */}
              <div style={{position:"absolute",inset:0,background:"linear-gradient(to top,rgba(0,0,0,.65) 0%,rgba(0,0,0,.1) 50%,transparent 100%)"}}/>
            </div>
          ))}
          {/* Project name overlay */}
          <div className="absolute bottom-0 left-0 px-4 pb-3 z-10">
            <div style={{fontSize:17,fontWeight:800,color:"#fff",textShadow:"0 1px 4px rgba(0,0,0,.5)",letterSpacing:-.3}}>{proj.name}</div>
            <div style={{fontSize:11,color:"rgba(255,255,255,.7)"}}>{proj.location}</div>
          </div>
          {/* Floor plan badge */}
          {proj.photoFloorPlan&&slide===0&&(
            <button onClick={()=>setPlanOpen(true)}
              className="absolute top-2 right-2 z-10"
              style={{background:"rgba(255,255,255,.15)",backdropFilter:"blur(12px)",WebkitBackdropFilter:"blur(12px)",border:"1px solid rgba(255,255,255,.3)",borderRadius:12,padding:"3px 8px",cursor:"pointer",display:"flex",alignItems:"center",gap:6}}>
              <img src={proj.photoFloorPlan} style={{width:36,height:36,objectFit:"cover",borderRadius:8,border:"1px solid rgba(255,255,255,.4)"}} alt=""/>
              <span style={{fontSize:9,color:"#fff",fontWeight:700,textTransform:"uppercase",letterSpacing:1}}>Нақша</span>
            </button>
          )}
          {/* Dots navigation */}
          {photos.length>1&&(
            <div className="absolute bottom-3 right-4 z-10 flex gap-1.5">
              {photos.map((_,i)=>(
                <button key={i} onClick={()=>setSlide(i)}
                  style={{width:slide===i?20:6,height:6,borderRadius:3,background:slide===i?"#fff":"rgba(255,255,255,.45)",transition:"all .3s",border:"none",cursor:"pointer",padding:0}}/>
              ))}
            </div>
          )}
          {/* Slide arrows */}
          {photos.length>1&&(
            <>
              <button onClick={()=>setSlide(s=>(s-1+photos.length)%photos.length)}
                className="absolute left-2 top-1/2 -translate-y-1/2 z-10"
                style={{width:28,height:28,borderRadius:"50%",background:"rgba(0,0,0,.3)",backdropFilter:"blur(8px)",border:"1px solid rgba(255,255,255,.2)",color:"#fff",fontSize:14,cursor:"pointer",display:"flex",alignItems:"center",justifyContent:"center"}}>‹</button>
              <button onClick={()=>setSlide(s=>(s+1)%photos.length)}
                className="absolute right-2 top-1/2 -translate-y-1/2 z-10"
                style={{width:28,height:28,borderRadius:"50%",background:"rgba(0,0,0,.3)",backdropFilter:"blur(8px)",border:"1px solid rgba(255,255,255,.2)",color:"#fff",fontSize:14,cursor:"pointer",display:"flex",alignItems:"center",justifyContent:"center"}}>›</button>
            </>
          )}
        </div>
      )}

      {/* Stats row */}
      <div className="p-4">
        <div className="flex flex-wrap items-center gap-4">
          {!proj.photoFacade&&<div className="text-3xl">{proj.icon}</div>}
          <div className="flex-1 min-w-0">
            {!proj.photoFacade&&<div className="text-[15px] font-semibold">{proj.name}</div>}
            <div className="text-[12px] text-gray-400 mt-0.5">{proj.location} · {proj.floors} ошёна · {proj.sections} бахш{proj.completionDate?` · таҳвил: ${proj.completionDate}`:""}</div>
            {proj.description&&<div className="text-[11px] text-gray-400 mt-0.5 line-clamp-1">{proj.description}</div>}
            {/* Income dual currency */}
            <div style={{display:"flex",gap:10,marginTop:8,flexWrap:"wrap"}}>
              <span style={{fontSize:11,fontWeight:700,color:"#16a34a",background:"rgba(22,163,74,.08)",border:"1px solid rgba(22,163,74,.2)",borderRadius:20,padding:"2px 10px"}}>
                {Math.round(soldIncome).toLocaleString("ru")+" TJS"}
              </span>
              <span style={{fontSize:11,fontWeight:700,color:"#2563eb",background:"rgba(37,99,235,.08)",border:"1px solid rgba(37,99,235,.2)",borderRadius:20,padding:"2px 10px"}}>
                ≈ ${soldIncomeUSD.toLocaleString("ru")}
              </span>
            </div>
            <div className="flex items-center gap-2 mt-2">
              <div style={{flex:1,height:6,background:"#f3f4f6",borderRadius:3,overflow:"hidden",maxWidth:200}}>
                <div style={{width:`${pct}%`,height:"100%",background:"linear-gradient(90deg,#22c55e,#16a34a)",borderRadius:3,transition:"width .4s"}}/>
              </div>
              <span className="text-[11px] text-gray-500 font-semibold">{pct}%</span>
            </div>
          </div>
          {/* Status counters */}
          <div className="flex gap-3 sm:gap-5 text-center">
            {[{v:sold,l:"Фурӯхта",c:"#dc2626"},{v:res,l:"Брон",c:"#d97706"},{v:free,l:"Холӣ",c:"#16a34a"}].map(k=>(
              <div key={k.l} style={{background:`${k.c}0d`,border:`1px solid ${k.c}25`,borderRadius:12,padding:"8px 14px"}}>
                <div style={{fontSize:20,fontWeight:900,color:k.c,letterSpacing:-.5}}>{k.v}</div>
                <div style={{fontSize:9,color:"#94a3b8",fontWeight:600,textTransform:"uppercase",letterSpacing:.5}}>{k.l}</div>
              </div>
            ))}
          </div>
          <div className="text-right text-[11px] text-gray-500 hidden sm:block">
            <div>Умумӣ: <b>{totalArea.toLocaleString()} м²</b></div>
            <div className="mt-1">Фурӯхта: <b style={{color:"#dc2626"}}>{soldArea.toLocaleString()} м²</b></div>
            <div className="mt-1">Мавҷуд: <b style={{color:"#16a34a"}}>{(totalArea-soldArea).toLocaleString()} м²</b></div>
          </div>
        </div>
      </div>

      {/* Floor plan lightbox */}
      {planOpen&&proj.photoFloorPlan&&(
        <div onClick={()=>setPlanOpen(false)} style={{position:"fixed",inset:0,zIndex:1000,background:"rgba(0,0,0,.75)",backdropFilter:"blur(8px)",display:"flex",alignItems:"center",justifyContent:"center",padding:20}}>
          <div onClick={e=>e.stopPropagation()} style={{background:"#fff",borderRadius:20,overflow:"hidden",maxWidth:700,width:"100%",boxShadow:"0 24px 80px rgba(0,0,0,.35)"}}>
            <div style={{padding:"14px 18px",borderBottom:"1px solid #f1f5f9",display:"flex",alignItems:"center",justifyContent:"space-between"}}>
              <span style={{fontSize:14,fontWeight:700}}>Нақшаи корпус · {proj.name}</span>
              <button onClick={()=>setPlanOpen(false)} style={{width:28,height:28,borderRadius:8,background:"#f8fafc",border:"1px solid #e2e8f0",cursor:"pointer",fontSize:16,display:"flex",alignItems:"center",justifyContent:"center"}}>✕</button>
            </div>
            <img src={proj.photoFloorPlan} style={{width:"100%",display:"block",maxHeight:"70vh",objectFit:"contain"}} alt="Нақша"/>
          </div>
        </div>
      )}
    </div>
  );
}

/* ── Tooltip ── */
function AptTooltip({apt,x,y,payments,usdRate=10.92}:{apt:Apartment;x:number;y:number;payments:any;usdRate?:number}) {
  const total=aptTotalPrice(apt.area,apt.pricePerSqm);
  const paid=(payments[apt.id]??[]).reduce((s:number,p:any)=>s+p.sumTJS,0);
  const debt=Math.max(0,total-paid);
  const paidPct=total>0?Math.round(paid/total*100):0;
  const stColor={free:"#16a34a",res:"#ca8a04",sold:"#dc2626"}[apt.status]??"#666";
  const stBg  ={free:"rgba(22,163,74,.12)",res:"rgba(202,138,4,.12)",sold:"rgba(220,38,38,.12)"}[apt.status]??"#f5f5f3";
  const totalUSD=Math.round(total/usdRate);
  const paidUSDtjs=(payments[apt.id]??[]).filter((p:any)=>p.currency==="USD").reduce((s:number,p:any)=>s+p.sumOrig,0);
  const rooms=apt.rooms||"?";
  const [host,setHost]=useState<HTMLElement|null>(null);
  useEffect(()=>{ setHost(document.body); },[]);
  // Smart positioning: flip left if near right edge, flip up if near bottom
  const TW=260, TH=apt.status==="free"?150:220;
  const vw=typeof window!=="undefined"?window.innerWidth:1200;
  const vh=typeof window!=="undefined"?window.innerHeight:800;
  const goLeft=x+TW+20>vw;
  const goUp=y+TH+20>vh;
  const left=goLeft?Math.max(8,x-TW-14):x+16;
  const top=goUp?Math.max(8,y-TH+10):Math.max(8,y+16);
  const style:React.CSSProperties={
    position:"fixed",zIndex:9999,left,top,
    background:"rgba(255,255,255,.97)",border:"1px solid rgba(0,0,0,.07)",borderRadius:18,
    boxShadow:"0 12px 40px rgba(0,0,0,.14),0 2px 8px rgba(0,0,0,.06)",
    width:TW,pointerEvents:"none",overflow:"hidden",
    backdropFilter:"blur(12px)",WebkitBackdropFilter:"blur(12px)",
  };
  if(!host) return null;
  return createPortal(
    <div style={style}>
      {/* Header */}
      <div style={{padding:"12px 16px 10px",background:`linear-gradient(135deg,${stBg},transparent)`,borderBottom:"1px solid rgba(0,0,0,.05)"}}>
        <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",marginBottom:4}}>
          <span style={{fontSize:16,fontWeight:800,letterSpacing:-.3}}>Кв. {apt.number}</span>
          <span style={{fontSize:10,padding:"3px 10px",borderRadius:20,fontWeight:700,background:stColor+"1a",color:stColor,border:`1px solid ${stColor}30`}}>{STATUS_TJ[apt.status]}</span>
        </div>
        <div style={{fontSize:10,color:"#94a3b8"}}>{apt.floor}-ошёна · бахш {apt.section} · {rooms}-хона · {apt.area} м²</div>
      </div>
      {/* Price dual-currency */}
      <div style={{padding:"10px 16px 8px",borderBottom:"1px solid rgba(0,0,0,.05)",display:"flex",gap:12}}>
        <div style={{flex:1}}>
          <div style={{fontSize:9,color:"#94a3b8",marginBottom:2,textTransform:"uppercase",letterSpacing:1}}>Нарх TJS</div>
          <div style={{fontSize:14,fontWeight:800,color:"#1a1a1a"}}>{total.toLocaleString("ru")}</div>
        </div>
        <div style={{width:1,background:"rgba(0,0,0,.06)"}}/>
        <div style={{flex:1}}>
          <div style={{fontSize:9,color:"#94a3b8",marginBottom:2,textTransform:"uppercase",letterSpacing:1}}>Нарх USD</div>
          <div style={{fontSize:14,fontWeight:800,color:"#2563eb"}}>${totalUSD.toLocaleString("ru")}</div>
        </div>
      </div>
      {/* Details */}
      <div style={{padding:"8px 16px",display:"flex",flexDirection:"column",gap:5}}>
        {apt.status!=="free"&&(
          <>
            <div style={{display:"flex",justifyContent:"space-between"}}>
              <span style={{fontSize:11,color:"#888"}}>Пардохта</span>
              <div style={{textAlign:"right"}}>
                <span style={{fontSize:11,fontWeight:700,color:"#16a34a"}}>{paid.toLocaleString("ru")} TJS</span>
                {paidUSDtjs>0&&<span style={{fontSize:9,color:"#3b82f6",marginLeft:6}}>${paidUSDtjs.toLocaleString("ru")}</span>}
              </div>
            </div>
            {/* Payment progress */}
            <div style={{height:4,borderRadius:2,background:"rgba(0,0,0,.08)",overflow:"hidden",marginBottom:2}}>
              <div style={{height:"100%",width:`${paidPct}%`,background:"#22c55e",borderRadius:2,transition:"width .4s"}}/>
            </div>
            <div style={{display:"flex",justifyContent:"space-between"}}>
              <span style={{fontSize:9,color:"#94a3b8"}}>{paidPct}% пардохт</span>
              {debt>0&&<span style={{fontSize:9,fontWeight:700,color:"#dc2626"}}>−{debt.toLocaleString("ru")} TJS</span>}
            </div>
          </>
        )}
        {apt.client&&<div style={{display:"flex",justifyContent:"space-between"}}><span style={{fontSize:11,color:"#888"}}>Мизоҷ</span><span style={{fontSize:11,fontWeight:600,color:"#1a1a1a",maxWidth:130,textAlign:"right",whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"}}>{apt.client}</span></div>}
        {apt.client&&apt.clientPhone&&<div style={{display:"flex",justifyContent:"space-between"}}><span style={{fontSize:11,color:"#888"}}>Тел</span><span style={{fontSize:11,fontWeight:600,color:"#1a1a1a"}}>{apt.clientPhone}</span></div>}
      </div>
      <div style={{padding:"6px 16px 10px",fontSize:10,color:"#bbb",textAlign:"center"}}>
        {apt.status==="free"?"↑ Клик → шартнома / брон":"↑ Клик → пардохт / маълумот"}
      </div>
    </div>,
    host
  );
}

/* ── Apt Side Panel ── */
function AptSidePanel({apt,store,canEdit,userName,onClose}:{apt:Apartment;store:any;canEdit:boolean;userName:string;onClose:()=>void}) {
  const { currentUser } = useAuthStore();
  const isAdmin = currentUser?.role === "admin" || currentUser?.access?.users === "admin";
  // Dynamic tab - if contract exists already, show payment tab
  const hasContract = !!store.contracts?.[apt.id];
  const initTab = (apt.status==="free"&&!hasContract)?"contract":"payment";
  const [tab,setTab]=useState(initTab);
  const [showReceipt,setShowReceipt]=useState<number|null>(null);
  const {payments,contracts,addPayment,editPayment,deletePayment,saveContract,usdRate,updateApt,reassignOwner}=store;
  const pays=payments[apt.id]??[];
  // Allow custom price override (discount/surcharge)
  const [customPricePerSqm,setCustomPricePerSqm]=useState(apt.pricePerSqm);
  const [showPriceEdit,setShowPriceEdit]=useState(false);
  const effectivePps = customPricePerSqm||apt.pricePerSqm;
  const total=apt.area*effectivePps;
  const paid=pays.reduce((s:number,p:any)=>s+p.sumTJS,0);
  const pct=Math.min(100,Math.round(paid/total*100));
  const contract=contracts[apt.id];

  const aptContract = store.contracts?.[apt.id];
  const tabs = (apt.status==="free"&&!aptContract)
    ? [["contract","Шартнома"],["plan","Нақша"]]
    : [["payment","Пардохтҳо"],["info","Маълумот"],["plan","Нақша"],["history","Таърих"],["contract","Шартнома"]];

  if(showReceipt!==null){
    const pay=pays.find((p:any)=>p.id===showReceipt);
    if(pay) return <div className="p-5"><ReceiptView apt={apt} pay={pay} store={store} onBack={()=>setShowReceipt(null)}/></div>;
  }

  return (
    <div>
      {/* Status action buttons */}
      {canEdit&&apt.status==="free"&&(
        <div className="flex gap-2 px-4 pt-3 pb-2">
          <button onClick={()=>updateApt(apt.id,{status:"res"})}
            className="flex-1 py-2 bg-amber-50 border border-amber-200 text-amber-700 rounded-xl text-[12px] font-medium hover:bg-amber-100">
            🔒 Брон кардан
          </button>
          <button onClick={()=>setTab("contract")}
            style={{flex:1,padding:"8px 0",background:"linear-gradient(135deg,#065f46,#16a34a)",color:"#fff",borderRadius:12,fontSize:12,fontWeight:600,border:"none",cursor:"pointer"}}>
            📄 Шартнома
          </button>
        </div>
      )}
      {canEdit&&apt.status==="res"&&(
        <div className="flex gap-2 px-4 pt-3 pb-2">
          <button onClick={()=>{if(window.confirm("Брон бекор?"))updateApt(apt.id,{status:"free"});}}
            className="flex-1 py-2 bg-gray-50 border border-gray-200 text-gray-600 rounded-xl text-[12px] font-medium hover:bg-gray-100">
            ✕ Брон бекор
          </button>
          <button onClick={()=>setTab("contract")}
            style={{flex:1,padding:"8px 0",background:"linear-gradient(135deg,#065f46,#16a34a)",color:"#fff",borderRadius:12,fontSize:12,fontWeight:600,border:"none",cursor:"pointer"}}>
            📄 Шартнома
          </button>
        </div>
      )}
      {isAdmin&&apt.status==="sold"&&(
        <div className="px-4 pt-3 pb-2">
          <button onClick={()=>{if(window.confirm("Фурӯшро бекор кунам?"))updateApt(apt.id,{status:"free",client:undefined,clientPhone:undefined,contractId:undefined,contractDate:undefined});}}
            className="w-full py-2 bg-red-50 border border-red-200 text-red-600 rounded-xl text-[12px] font-medium hover:bg-red-100">
            ⚠️ Фурӯшро бекор кунед (админ)
          </button>
        </div>
      )}
      {isAdmin&&apt.status!=="sold"&&apt.client&&(
        <div className="px-4 pt-3 pb-2">
          <div className="bg-amber-50 border border-amber-200 rounded-xl p-3">
            <div className="text-[11px] text-amber-700 font-semibold mb-1">⚠️ Маълумоти мизоҷ боқӣ мондааст</div>
            <div className="text-[10px] text-amber-600 mb-2">{apt.client} · {formatPhone(apt.clientPhone)||"—"}</div>
            <div className="flex gap-2">
              <button onClick={()=>{
                if(window.confirm(`Ҳамаи маълумоти «${apt.client}» ва пардохтҳои ӯро ҳазф кунам?

Ин амалро бекор кардан мумкин нест!`)){
                  // Delete all payments for this apt
                  const aptPays = pays ?? [];
                  aptPays.forEach((p:any) => deletePayment(apt.id, p.id));
                  // Clear client data and reset status
                  updateApt(apt.id,{
                    status:"free",
                    client:undefined,
                    clientPhone:undefined,
                    clientPassport:undefined,
                    clientAddress:undefined,
                    contractId:undefined,
                    contractDate:undefined,
                  });
                }
              }} className="flex-1 py-1.5 bg-red-500 text-white rounded-lg text-[11px] font-semibold hover:bg-red-600">
                🗑 Ҳамаро ҳазф кунед
              </button>
              <button onClick={()=>updateApt(apt.id,{status:"free",client:undefined,clientPhone:undefined,clientPassport:undefined,clientAddress:undefined,contractId:undefined,contractDate:undefined})}
                className="flex-1 py-1.5 bg-amber-100 text-amber-800 rounded-lg text-[11px] font-medium hover:bg-amber-200">
                Танҳо маълумот (пардохт нигоҳ дор)
              </button>
            </div>
          </div>
        </div>
      )}
      <div className="flex items-center justify-between px-5 py-3 border-b border-gray-50">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-[15px] font-bold">Кв. {apt.number}</span>
          <span className="text-[12px] text-gray-400">{apt.area}м² · {apt.rooms||"?"}-хона · {apt.floor}-ошёна</span>
          <span className={`text-[10px] px-2 py-0.5 rounded-full font-semibold ${apt.status==="free"?"bg-green-50 text-green-700":apt.status==="res"?"bg-amber-50 text-amber-700":"bg-red-50 text-red-600"}`}>{STATUS_TJ[apt.status]}</span>
        </div>
        <div className="flex items-center gap-1.5">
          {(apt as any).floorPlan&&(
            <button onClick={()=>setTab("plan")} title="Нақшаи ошёна"
              style={{width:32,height:32,borderRadius:8,overflow:"hidden",border:"1px solid #e2e8f0",padding:0,cursor:"pointer",flexShrink:0}}>
              <img src={(apt as any).floorPlan} style={{width:"100%",height:"100%",objectFit:"cover",display:"block"}} alt=""/>
            </button>
          )}
          <button onClick={onClose} className="text-gray-300 hover:text-gray-500 w-7 h-7 flex items-center justify-center rounded-lg hover:bg-gray-50 text-lg">✕</button>
        </div>
      </div>
      {apt.status==="sold"&&(
        <div className="px-5 py-2 border-b border-gray-50 flex items-center gap-3">
          <div className="prog-track flex-1 h-1.5"><div className="prog-fill" style={{width:`${pct}%`,height:"100%"}}/></div>
          <span className="text-[11px] text-gray-500 whitespace-nowrap">{fmt(paid)} / {fmt(total)} · {pct}%</span>
        </div>
      )}
      {canEdit&&(
        <div className="px-5 py-2 border-b border-gray-50">
          {showPriceEdit?(
            <div className="flex items-center gap-2">
              <span className="text-[11px] text-gray-400">Нарх/м²:</span>
              <input type="number" className="w-28 px-2 py-1 border border-blue-200 rounded-lg text-[12px]"
                value={customPricePerSqm} onChange={e=>setCustomPricePerSqm(+e.target.value)}/>
              <button onClick={()=>{updateApt(apt.id,{pricePerSqm:customPricePerSqm});setShowPriceEdit(false);}}
                className="px-3 py-1 bg-blue-600 text-white rounded-lg text-[11px] font-medium">✓ Сабт</button>
              <button onClick={()=>{setCustomPricePerSqm(apt.pricePerSqm);setShowPriceEdit(false);}}
                className="px-2 py-1 border border-gray-200 rounded-lg text-[11px]">Бекор</button>
            </div>
          ):(
            <div className="flex items-center gap-2">
              <span className="text-[11px] text-gray-400">Нарх: {effectivePps.toLocaleString()} TJS/м² · Ҷамъ:</span>
              <span className="text-[11px] font-semibold">{fmt(total)}</span>
              <button onClick={()=>setShowPriceEdit(true)}
                className="ml-auto text-[10px] px-2 py-0.5 border border-gray-200 rounded-lg text-gray-500 hover:border-amber-300 hover:text-amber-600">
                ✏️ Тағйири нарх
              </button>
            </div>
          )}
        </div>
      )}
      {/* Centered tabs */}
      <div style={{display:"flex",justifyContent:"center",padding:"8px 12px",borderBottom:"1px solid #f8fafc"}}>
        <div style={{display:"flex",gap:2,background:"#f8fafc",borderRadius:12,padding:3}}>
          {tabs.map(([k,l]:any)=>(
            <button key={k} onClick={()=>setTab(k)}
              style={{fontSize:11,padding:"5px 10px",borderRadius:9,border:"none",cursor:"pointer",fontFamily:"inherit",transition:"all .15s",
                background:tab===k?"#1a1a1a":"transparent",color:tab===k?"#fff":"#6b7280",fontWeight:tab===k?600:400,whiteSpace:"nowrap"}}>
              {l}
            </button>
          ))}
        </div>
      </div>
      <div className="p-5">
        {tab==="payment"&&<PaymentTab apt={apt} pays={pays} total={total} paid={paid} canEdit={canEdit} usdRate={usdRate} addPayment={addPayment} userName={userName} onShowReceipt={setShowReceipt} onReceiptReady={setShowReceipt} editPayment={editPayment} deletePayment={deletePayment}/>}
        {tab==="info"&&<ClientInfoTab apt={apt} contract={contract} updateApt={updateApt} canEdit={canEdit} reassignOwner={reassignOwner}/>}
        {tab==="plan"&&<AptPlanTab apt={apt} updateApt={updateApt} canEdit={canEdit}/>}
        {tab==="history"&&<HistoryTab apt={apt}/>}
        {tab==="contract"&&<ContractTab apt={apt} contract={contract} store={store} canEdit={canEdit} onSaved={()=>setTab("payment")}/>}
      </div>
    </div>
  );
}

/* ── Apt Plan Tab ── */
function AptPlanTab({apt,updateApt,canEdit}:{apt:any;updateApt:any;canEdit:boolean}){
  const [planOpen,setPlanOpen]=React.useState(false);

  function handleFile(e:React.ChangeEvent<HTMLInputElement>,field:"floorPlan"|"aptPhoto"){
    const file=e.target.files?.[0];if(!file)return;
    if(file.size>15*1024*1024){alert("Файл аз 15МБ зиёд аст");return;}
    const img=new Image();
    const url=URL.createObjectURL(file);
    img.onload=()=>{
      const MAX=1400;
      const canvas=document.createElement("canvas");
      const r=Math.min(MAX/img.width,MAX/img.height,1);
      canvas.width=Math.round(img.width*r);
      canvas.height=Math.round(img.height*r);
      canvas.getContext("2d")!.drawImage(img,0,0,canvas.width,canvas.height);
      updateApt(apt.id,{[field]:canvas.toDataURL("image/jpeg",0.82)});
      URL.revokeObjectURL(url);
    };
    img.src=url;
    e.target.value="";
  }

  const S={
    uploadBox:{border:"2px dashed #e2e8f0",borderRadius:16,overflow:"hidden",cursor:"pointer",transition:"border-color .2s",background:"#fafafa"},
    uploadInner:{display:"flex",flexDirection:"column" as const,alignItems:"center",justifyContent:"center",gap:6,height:120,padding:12},
  };

  return(
    <div style={{display:"flex",flexDirection:"column",gap:14}}>
      {/* Floor plan */}
      <div>
        <div style={{fontSize:11,fontWeight:700,color:"#334155",marginBottom:8,display:"flex",alignItems:"center",gap:6}}>
          📐 Нақшаи квартира
          {apt.floorPlan&&<button onClick={()=>updateApt(apt.id,{floorPlan:null})}
            style={{fontSize:9,color:"#dc2626",background:"none",border:"none",cursor:"pointer",marginLeft:"auto"}}>🗑 Ҳазф</button>}
        </div>
        {apt.floorPlan?(
          <div style={{position:"relative",borderRadius:14,overflow:"hidden",border:"1px solid #e2e8f0",cursor:"pointer"}}
            onClick={()=>setPlanOpen(true)}>
            <img src={apt.floorPlan} style={{width:"100%",maxHeight:220,objectFit:"contain",display:"block",background:"#f8fafc"}}/>
            <div style={{position:"absolute",inset:0,background:"rgba(0,0,0,0)",transition:"background .2s",display:"flex",alignItems:"center",justifyContent:"center"}}
              onMouseOver={e=>(e.currentTarget.style.background="rgba(0,0,0,.35)")}
              onMouseOut={e=>(e.currentTarget.style.background="rgba(0,0,0,0)")}>
              <span style={{fontSize:10,color:"#fff",fontWeight:700,opacity:0,transition:"opacity .2s"}}
                onMouseOver={e=>(e.currentTarget.style.opacity="1")}
                onMouseOut={e=>(e.currentTarget.style.opacity="0")}>🔍 Калон кунед</span>
            </div>
            {canEdit&&(
              <label style={{position:"absolute",bottom:6,right:6,background:"rgba(255,255,255,.9)",backdropFilter:"blur(6px)",border:"1px solid #e2e8f0",borderRadius:8,padding:"3px 9px",fontSize:9,fontWeight:700,color:"#334155",cursor:"pointer"}}>
                ✏️ Иваз
                <input type="file" accept="image/*" style={{display:"none"}} onChange={e=>handleFile(e,"floorPlan")}/>
              </label>
            )}
          </div>
        ):canEdit?(
          <label style={S.uploadBox}>
            <div style={S.uploadInner}>
              <span style={{fontSize:28}}>📐</span>
              <span style={{fontSize:12,fontWeight:700,color:"#334155"}}>Нақша бор кунед</span>
              <span style={{fontSize:10,color:"#94a3b8",textAlign:"center"}}>Нақшаи квартираро аз телефон ё компютер интихоб кунед</span>
              <span style={{fontSize:9,color:"#cbd5e1"}}>JPG, PNG, PDF — то 15 МБ</span>
            </div>
            <input type="file" accept="image/*" style={{display:"none"}} onChange={e=>handleFile(e,"floorPlan")}/>
          </label>
        ):(
          <div style={{textAlign:"center",padding:"32px 0",color:"#94a3b8",fontSize:12}}>Нақша вуҷуд надорад</div>
        )}
      </div>

      {/* Apt photo */}
      <div>
        <div style={{fontSize:11,fontWeight:700,color:"#334155",marginBottom:8,display:"flex",alignItems:"center",gap:6}}>
          🏠 Аксҳои квартира
          {apt.aptPhoto&&<button onClick={()=>updateApt(apt.id,{aptPhoto:null})}
            style={{fontSize:9,color:"#dc2626",background:"none",border:"none",cursor:"pointer",marginLeft:"auto"}}>🗑 Ҳазф</button>}
        </div>
        {apt.aptPhoto?(
          <div style={{borderRadius:14,overflow:"hidden",border:"1px solid #e2e8f0",position:"relative"}}>
            <img src={apt.aptPhoto} style={{width:"100%",maxHeight:180,objectFit:"cover",display:"block"}}/>
            {canEdit&&(
              <label style={{position:"absolute",bottom:6,right:6,background:"rgba(255,255,255,.9)",backdropFilter:"blur(6px)",border:"1px solid #e2e8f0",borderRadius:8,padding:"3px 9px",fontSize:9,fontWeight:700,color:"#334155",cursor:"pointer"}}>
                ✏️ Иваз
                <input type="file" accept="image/*" style={{display:"none"}} onChange={e=>handleFile(e,"aptPhoto")}/>
              </label>
            )}
          </div>
        ):canEdit?(
          <label style={S.uploadBox}>
            <div style={{...S.uploadInner,height:100}}>
              <span style={{fontSize:24}}>🏠</span>
              <span style={{fontSize:11,fontWeight:700,color:"#334155"}}>Аксро бор кунед</span>
              <span style={{fontSize:9,color:"#94a3b8"}}>Акс аз дохили ё берун квартира</span>
            </div>
            <input type="file" accept="image/*" style={{display:"none"}} onChange={e=>handleFile(e,"aptPhoto")}/>
          </label>
        ):(
          <div style={{textAlign:"center",padding:"20px 0",color:"#94a3b8",fontSize:12}}>Акс вуҷуд надорад</div>
        )}
      </div>

      {/* Floor plan lightbox */}
      {planOpen&&apt.floorPlan&&(
        <div onClick={()=>setPlanOpen(false)} style={{position:"fixed",inset:0,zIndex:1000,background:"rgba(0,0,0,.8)",backdropFilter:"blur(8px)",display:"flex",alignItems:"center",justifyContent:"center",padding:16}}>
          <div onClick={e=>e.stopPropagation()} style={{background:"#fff",borderRadius:20,overflow:"hidden",maxWidth:800,width:"100%",boxShadow:"0 24px 80px rgba(0,0,0,.4)"}}>
            <div style={{padding:"14px 18px",borderBottom:"1px solid #f1f5f9",display:"flex",alignItems:"center",justifyContent:"space-between"}}>
              <span style={{fontSize:14,fontWeight:700}}>📐 Нақшаи кв. {apt.number} · {apt.area}м² · {apt.rooms||"?"}-хона</span>
              <button onClick={()=>setPlanOpen(false)} style={{width:28,height:28,borderRadius:8,background:"#f8fafc",border:"1px solid #e2e8f0",cursor:"pointer",fontSize:16,display:"flex",alignItems:"center",justifyContent:"center"}}>✕</button>
            </div>
            <img src={apt.floorPlan} style={{width:"100%",display:"block",maxHeight:"75vh",objectFit:"contain",background:"#f8fafc"}}/>
          </div>
        </div>
      )}
    </div>
  );
}

/* ── Payment Tab ── */
function PaymentTab({apt,pays,total,paid,canEdit,usdRate,addPayment,editPayment,deletePayment,userName,onShowReceipt}:any) {
  const [editPay,setEditPay]=useState<any>(null);
  const [editForm,setEditForm]=useState<any>(null);

  const startEdit=(p:any)=>{ setEditPay(p); setEditForm({label:p.label,date:p.date,sumTJS:p.sumTJS,method:p.method}); };
  const saveEdit=()=>{
    if(editPay&&editForm&&editPayment){ editPayment(apt.id,editPay.id,editForm); setEditPay(null); setEditForm(null); }
  };
  return (
    <div>
      {pays.length===0&&<div className="text-[12px] text-gray-400 mb-4">Пардоштҳо вуҷуд надоранд</div>}
      <div className="flex flex-col gap-2 mb-4">
        {pays.map((p:any)=>(
          <div key={p.id} className={`rounded-xl border transition-colors ${editPay?.id===p.id?"border-blue-200 bg-blue-50":"border-transparent bg-gray-50"}`}>
            {editPay?.id===p.id&&editForm?(
              <div className="p-3">
                <div className="text-[11px] font-medium text-blue-700 mb-2">Таҳрири пардохт #{p.id}</div>
                <div className="grid grid-cols-2 gap-2 mb-2">
                  <div><label className="text-[10px] text-gray-400 block mb-0.5">Сарлавҳа</label>
                    <input className="w-full px-2 py-1 border border-blue-200 rounded-lg text-[11px] bg-white" value={editForm.label} onChange={e=>setEditForm((f:any)=>({...f,label:e.target.value}))}/></div>
                  <div><label className="text-[10px] text-gray-400 block mb-0.5">Сана</label>
                    <input type="date" className="w-full px-2 py-1 border border-blue-200 rounded-lg text-[11px] bg-white" value={editForm.date} onChange={e=>setEditForm((f:any)=>({...f,date:e.target.value}))}/></div>
                </div>
                <div className="grid grid-cols-2 gap-2 mb-2">
                  <div><label className="text-[10px] text-gray-400 block mb-0.5">Маблағ (TJS)</label>
                    <input type="number" className="w-full px-2 py-1 border border-blue-200 rounded-lg text-[11px] bg-white" value={editForm.sumTJS} onChange={e=>setEditForm((f:any)=>({...f,sumTJS:+e.target.value}))}/></div>
                  <div><label className="text-[10px] text-gray-400 block mb-0.5">Усул</label>
                    <select className="w-full px-2 py-1 border border-blue-200 rounded-lg text-[11px] bg-white" value={editForm.method} onChange={e=>setEditForm((f:any)=>({...f,method:e.target.value}))}>
                      <option>Ғайринақдӣ</option><option>Нақдӣ</option>
                    </select></div>
                </div>
                <div className="flex gap-2">
                  <button onClick={saveEdit} className="flex-1 py-1.5 bg-blue-600 text-white rounded-lg text-[11px] font-medium">✓ Сабт</button>
                  <button onClick={()=>{setEditPay(null);setEditForm(null);}} className="px-3 py-1.5 border border-blue-200 text-blue-600 rounded-lg text-[11px]">Бекор</button>
                </div>
              </div>
            ):(
              <div className="flex items-center gap-2 px-3 py-2.5">
                <div className="w-6 h-6 rounded-full bg-green-100 text-green-700 flex items-center justify-center text-[10px] font-bold flex-shrink-0">{p.id}</div>
                <div className="flex-1 min-w-0">
                  <div className="text-[12px] font-medium">{p.label}</div>
                  <div className="text-[11px] text-gray-400 truncate">{p.date} · {p.method}{p.currency!=="TJS"?` · ${p.currency} ${p.sumOrig?.toLocaleString()}`:""}</div>
                </div>
                <div className="text-[13px] font-semibold whitespace-nowrap">{p.sumTJS.toLocaleString()} TJS</div>
                <button onClick={()=>onShowReceipt(p.id)} className="w-7 h-7 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center text-[11px] hover:bg-blue-100 flex-shrink-0" title="Квитансия">▤</button>
            {canEdit&&<EditPaymentInline pay={p} apt={apt} editPayment={editPayment}/>}
            {canEdit&&deletePayment&&<button onClick={()=>{if(window.confirm("Ин пардохт ҳазф карда мешавад?"))deletePayment(apt.id,p.id);}} className="w-7 h-7 rounded-lg bg-red-50 text-red-400 flex items-center justify-center text-[10px] hover:bg-red-100 flex-shrink-0" title="Ҳазф">✕</button>}
              </div>
            )}
          </div>
        ))}
      </div>
      {canEdit&&<NewPaymentForm apt={apt} pays={pays} total={total} usdRate={usdRate} addPayment={addPayment} userName={userName} onReceiptReady={onShowReceipt}/>}
      {total-paid>0?(
        <div className="flex justify-between text-[12px] mt-3 bg-red-50 rounded-xl px-4 py-2.5">
          <span className="text-red-600">Боқимонда қисмпардохт</span>
          <span className="font-semibold text-red-700">{fmt(total-paid)}</span>
        </div>
      ):pays.length>0?(
        <div className="text-center text-[12px] text-green-700 font-semibold bg-green-50 rounded-xl px-4 py-2.5 mt-3">✓ Пурра пардохт шуд</div>
      ):null}
    </div>
  );
}

/* ── Contract Tab ── */
function ContractTab({apt,contract,store,canEdit,onSaved}:any) {
  if(contract) return <ContractView contract={contract} apt={apt} store={store}/>;
  if(!canEdit) return <div className="text-[12px] text-gray-400 py-6 text-center">Шартнома вуҷуд надорад</div>;
  return <ContractForm apt={apt} store={store} onSaved={onSaved}/>;
}

/* ── Contract Form ── */
function ContractForm({apt,store,onSaved}:any) {
  const {saveContract,usdRate,rubRate,updateApt}=store;
  const {projects}=useStore();
  const proj=projects.find((p:any)=>p.id===apt.projectId);
  const [customPps,setCustomPps]=useState(apt.pricePerSqm);
  const [showPriceEdit,setShowPriceEdit]=useState(false);
  const effectivePps=(customPps>0?customPps:null)||apt.pricePerSqm||0;
  const total=apt.area*(effectivePps||0);
  const [form,setForm]=useState({
    name:"",dob:"",pass:"",passOrg:"",passDate:"",phone:"",addr:"",
    currency:"TJS" as Currency,payType:"install" as any,
    down:30,downSum:0,downMode:"pct" as "pct"|"sum",
    months:24,contractDate:today(),delivery:"2027-12-31",
    usd:usdRate,rub:rubRate,
  });
  const [done,setDone]=useState(false);
  const ff=(k:string)=>(v:any)=>setForm(p=>({...p,[k]:v}));
  const totalDisp=isNaN(total)||total<=0?0:form.currency==="TJS"?total:form.currency==="USD"?Math.round(total/(form.usd||1)):Math.round(total/(form.rub||1));
  const downSum=totalDisp>0?Math.round(totalDisp*(form.down||0)/100):0;
  const monthly=totalDisp>0&&form.months>0?Math.round((totalDisp-downSum)/form.months):0;
  const cnum=`ШХФМ-${form.contractDate.replace(/-/g,"").slice(2)}-${apt.number}`;

  const generate=()=>{
    if(!form.name.trim()){alert("Номи харидорро ворид кунед");return;}
    if(!effectivePps||effectivePps<=0){alert("Нархи квартираро дуруст ворид кунед");return;}
    if(!totalDisp||totalDisp<=0){alert("Маблағи умумӣ нодуруст аст. Нархро тафтиш кунед.");return;}
    // All other fields optional - don't block contract creation
    // Save custom price if changed
    if(customPps!==apt.pricePerSqm) updateApt(apt.id,{pricePerSqm:customPps});
    const contractData = {
      id:cnum,aptId:apt.id,projectId:apt.projectId,
      clientName:form.name,clientDob:form.dob,clientPassport:form.pass,
      clientPassportOrg:form.passOrg,clientPassportDate:form.passDate,
      clientPhone:form.phone,clientAddress:form.addr,
      currency:form.currency,usdRate:form.usd,rubRate:form.rub,
      paymentType:form.payType,downPaymentPct:form.down,installmentMonths:form.months,
      contractDate:form.contractDate,deliveryDate:form.delivery,
      totalTJS:total,totalDisplay:totalDisp,
      currencyLabel:form.currency==="TJS"?"сомонӣ":form.currency==="USD"?"доллар":"рубл",
      currencyCode:form.currency,status:"active",
    };
    saveContract(contractData);
    // saveContract already calls updateApt(status:sold) synchronously
    setDone(true);
  };

  if(done) return (
    <div className="text-center py-6">
      <div className="text-[40px] mb-3">✅</div>
      <div className="text-[15px] font-semibold mb-1">Шартнома тайёр!</div>
      <div className="text-[12px] text-gray-400 mb-4">№ {cnum} · {form.name}</div>
      <div className="flex gap-2 justify-center">
        <button onClick={()=>{
          const c={id:cnum,aptId:apt.id,projectId:apt.projectId,clientName:form.name,clientDob:form.dob,clientPassport:form.pass,clientPassportOrg:form.passOrg,clientPassportDate:form.passDate,clientPhone:form.phone,clientAddress:form.addr,currency:form.currency,usdRate:form.usd,rubRate:form.rub,paymentType:form.payType,downPaymentPct:form.down,installmentMonths:form.months,contractDate:form.contractDate,deliveryDate:form.delivery,totalTJS:total,totalDisplay:totalDisp,currencyCode:form.currency};
          renderAndPrintContract(c,apt,proj);
        }} className="px-4 py-2 border border-gray-200 rounded-xl text-[12px] hover:bg-gray-50">Чоп кардан</button>
        <button onClick={onSaved} className="px-4 py-2 bg-[#1a1a1a] text-white rounded-xl text-[12px]">Ба пардохт →</button>
      </div>
    </div>
  );

  const inp="w-full px-2.5 py-2 border border-gray-100 rounded-xl text-[12px]";
  const lbl="text-[11px] text-gray-400 block mb-1";
  return (
    <div>
      <div style={{background:"linear-gradient(135deg,#f8fafc,#f1f5f9)",borderRadius:14,padding:"12px 14px",marginBottom:14,border:"1px solid #e2e8f0"}}>
        <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",flexWrap:"wrap",gap:8}}>
          <div>
            <div style={{fontSize:14,fontWeight:800}}>Кв. {apt.number}</div>
            <div style={{fontSize:11,color:"#94a3b8"}}>{apt.area}м² · {apt.floor}-ошёна · {apt.rooms||"?"}-хона</div>
          </div>
          <div style={{textAlign:"right"}}>
            <div style={{fontSize:14,fontWeight:800,color:"#0f172a"}}>{total.toLocaleString("ru")} TJS</div>
            <div style={{fontSize:11,color:"#3b82f6",fontWeight:700}}>≈ ${Math.round(total/form.usd).toLocaleString("ru")} USD</div>
            <button onClick={()=>setShowPriceEdit(p=>!p)} style={{fontSize:10,color:"#d97706",background:"none",border:"none",cursor:"pointer",padding:0,marginTop:2}}>💰 Нарх тағйир додан</button>
          </div>
        </div>
      </div>
      {showPriceEdit&&(
        <div className="bg-amber-50 border border-amber-200 rounded-xl px-3 py-2.5 mb-3">
          <div className="text-[11px] text-amber-800 font-semibold mb-1.5">Нархи м² тағйир кунед (скидка ё зам)</div>
          <div className="flex items-center gap-2">
            <input type="number" className="flex-1 px-2.5 py-1.5 border border-amber-200 rounded-lg text-[12px] bg-white"
              value={customPps||""} 
              onChange={e=>{
                const v=+e.target.value;
                setCustomPps(v); // allow 0 while typing, effectivePps guards against it
              }}
              onBlur={e=>{
                // On blur: reset to original if empty/invalid
                if(!+e.target.value||+e.target.value<=0) setCustomPps(apt.pricePerSqm);
              }}
              min="1" placeholder={String(apt.pricePerSqm)}/>
            <span className="text-[11px] text-gray-500">TJS/м²</span>
            <button onClick={()=>setShowPriceEdit(false)} className="px-3 py-1.5 bg-amber-600 text-white rounded-lg text-[11px]">✓</button>
          </div>
          <div className="text-[10px] text-amber-700 mt-1">
            Стандарт: {apt.pricePerSqm.toLocaleString()} · Нав: {customPps.toLocaleString()} · Ҷамъ: <strong>{(apt.area*customPps).toLocaleString()} TJS</strong>
            {customPps<apt.pricePerSqm&&<span className="text-green-700 ml-1">(скидка {Math.round((1-customPps/apt.pricePerSqm)*100)}%)</span>}
          </div>
        </div>
      )}
      <div className="space-y-2.5">
        <div className="text-[11px] font-semibold text-gray-500 border-b border-gray-100 pb-1.5 flex items-center justify-between">
          <span>1. Маълумоти харидор</span>
          <PassportScanner onParsed={(d:any)=>setForm(p=>({...p,...d}))}/>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <div><label className={lbl}>Насаб ва ном*</label><input className={inp} value={form.name} onChange={e=>ff("name")(e.target.value)} placeholder="Исмоилов Баҳодур"/></div>
          <div><label className={lbl}>Телефон</label><input className={inp} value={form.phone} onChange={e=>ff("phone")(e.target.value)} placeholder="+992 900 00-00-00"/></div>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <div><label className={lbl}>Шиноснома</label><input className={inp} value={form.pass} onChange={e=>ff("pass")(e.target.value)} placeholder="A 1234567"/></div>
          <div><label className={lbl}>Санаи таваллуд</label><input type="date" className={inp} value={form.dob} onChange={e=>ff("dob")(e.target.value)}/></div>
        </div>
        <div><label className={lbl}>Суроға</label><input className={inp} value={form.addr} onChange={e=>ff("addr")(e.target.value)} placeholder="Душанбе, кӯч. Рӯдакӣ, 33"/></div>
        <div className="text-[11px] font-semibold text-gray-500 border-b border-gray-100 pb-1.5">2. Шартҳои пардохт</div>
        <div className="grid grid-cols-2 gap-2">
          <div><label className={lbl}>Асъор</label>
            <select className={inp} value={form.currency} onChange={e=>ff("currency")(e.target.value as Currency)}>
              <option value="TJS">TJS (сомонӣ)</option><option value="USD">USD (доллар)</option><option value="RUB">RUB (рубл)</option>
            </select></div>
          <div><label className={lbl}>Намуди пардохт</label>
            <select className={inp} value={form.payType} onChange={e=>ff("payType")(e.target.value)}>
              <option value="full">Пурра</option><option value="install">Қисм-қисм</option><option value="mortgage">Ипотека</option>
            </select></div>
        </div>
        {form.payType!=="full"&&(
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className={lbl}>Пешпардохт</label>
              <div className="flex gap-1">
                <input type="number" className={inp+" flex-1"} 
                  value={form.downMode==="sum" ? form.downSum : form.down}
                  onChange={e=>{
                    if(form.downMode==="sum"){
                      const s=+e.target.value;
                      ff("downSum")(s);
                      ff("down")(totalDisp>0?Math.round(s/totalDisp*100):30);
                    } else {
                      ff("down")(+e.target.value);
                      ff("downSum")(Math.round(totalDisp*(+e.target.value)/100));
                    }
                  }}/>
                <button type="button" onClick={()=>ff("downMode")(form.downMode==="sum"?"pct":"sum")}
                  className="px-2 py-1 bg-gray-100 rounded-lg text-[10px] font-medium whitespace-nowrap hover:bg-gray-200">
                  {form.downMode==="sum"?`${form.currency} →%`:`% →${form.currency}`}
                </button>
              </div>
              <div className="text-[10px] text-gray-400 mt-0.5">
                {form.downMode==="sum"
                  ? `${form.downSum>0?form.down:0}% · боқӣ: ${(totalDisp-form.downSum).toLocaleString()} ${form.currency}`
                  : `${downSum.toLocaleString()} ${form.currency} · боқӣ: ${(totalDisp-downSum).toLocaleString()} ${form.currency}`
                }
              </div>
            </div>
            <div>
              <label className={lbl}>Мӯҳлат (моҳ)</label>
              <input type="number" className={inp} min="1" max="360"
                value={form.months}
                onChange={e=>{
                  const m=Math.max(1,+e.target.value||1);
                  ff("months")(m);
                  // Auto-calculate deadline: contractDate + m months
                  if(form.contractDate){
                    const d=new Date(form.contractDate);
                    d.setMonth(d.getMonth()+m);
                    ff("delivery")(d.toISOString().slice(0,10));
                  }
                }}/>
              {monthly>0&&form.months>0&&(
                <div className="text-[10px] text-blue-600 mt-1 font-medium">
                  📅 {monthly.toLocaleString()} {form.currency}/моҳ × {form.months} моҳ
                </div>
              )}
            </div>
          </div>
        )}
        <div className="grid grid-cols-2 gap-2">
          <div>
              <label className={lbl}>Санаи шартнома</label>
              <input type="date" className={inp} value={form.contractDate}
                onChange={e=>{
                  ff("contractDate")(e.target.value);
                  // Re-calculate deadline when contract date changes
                  if(e.target.value&&form.months>0){
                    const d=new Date(e.target.value);
                    d.setMonth(d.getMonth()+form.months);
                    ff("delivery")(d.toISOString().slice(0,10));
                  }
                }}/>
            </div>
          <div>
              <label className={lbl}>Санаи таҳвил</label>
              <input type="date" className={inp} value={form.delivery}
                onChange={e=>ff("delivery")(e.target.value)}
                title="Автоматӣ ҳисоб мешавад, дастӣ ҳам тағйир додан мумкин"/>
              <div className="text-[10px] text-gray-400 mt-0.5">⚡ автоматӣ аз мӯҳлат</div>
            </div>
        </div>
        {form.currency!=="TJS"&&(
          <div className="bg-blue-50 rounded-xl px-3 py-2.5 text-[11px] text-blue-700">
            {total.toLocaleString()} TJS = <strong>{totalDisp.toLocaleString()} {form.currency}</strong>
            {form.payType!=="full"&&` · аввал ${downSum.toLocaleString()} + ${monthly.toLocaleString()} ${form.currency}/моҳ`}
          </div>
        )}
        <button onClick={generate} className="w-full py-2.5 bg-[#1a1a1a] text-white rounded-xl text-[13px] font-semibold hover:bg-gray-800">
          Тартиб додани шартнома →
        </button>
      </div>
    </div>
  );
}

/* ── Contract View (beautiful print) ── */
function ContractView({contract,apt,store}:any) {
  const totalDisp = contract.totalDisplay ?? contract.totalTJS ?? 0;
  const downSum   = Math.round(totalDisp * (contract.downPaymentPct||0) / 100);
  const monthly   = contract.installmentMonths > 0
    ? Math.round((totalDisp - downSum) / contract.installmentMonths) : 0;
  const {projects}=useStore();
  const proj=projects.find((p:any)=>p.id===apt.projectId);
  const payTypeLabel:Record<string,string>={full:"Пурра",install:"Қисм-қисм",mortgage:"Ипотека"};
  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <div className="text-[13px] font-semibold">Шартнома № {contract.id}</div>
        <button onClick={()=>renderAndPrintContract(contract,apt,proj)}
          className="px-3 py-1.5 bg-[#1a1a1a] text-white rounded-lg text-[11px] font-medium hover:bg-gray-800">
          🖨 Чоп кардан
        </button>
      </div>
      <div className="flex flex-col gap-2">
        {[
          ["Харидор",     contract.clientName],
          ["Телефон",     formatPhone(contract.clientPhone)||"—"],
          ["Шиноснома",   contract.clientPassport||"—"],
          ["Санаи шарт.", contract.contractDate],
          ["Санаи таҳвил",contract.deliveryDate],
          ["Асъор",       contract.currencyCode],
          ["Нарх умумӣ",  `${contract.totalDisplay.toLocaleString()} ${contract.currencyCode}`],
          ["Пардохт",     payTypeLabel[contract.paymentType]??contract.paymentType],
          contract.paymentType==="install"&&["Пешпардохт",`${downSum.toLocaleString()} ${contract.currencyCode||"TJS"} (${contract.downPaymentPct}%)`],
          contract.paymentType==="install"&&["Мӯҳлат",`${contract.installmentMonths} моҳ · ${monthly.toLocaleString()} ${contract.currencyCode||"TJS"}/моҳ`],
        ].filter(Boolean).map(([k,v]:any)=>(
          <div key={k} className="flex justify-between gap-4 py-1.5 border-b border-gray-50 last:border-0">
            <span className="text-[12px] text-gray-400">{k}</span>
            <span className="text-[12px] font-medium">{v}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ── Print contract as beautiful A4 page ── */
function renderAndPrintContract(contract:any, apt:any, proj:any) {
  const rooms = apt.rooms || "?";
  const totalDisp = contract.totalDisplay ?? aptTotalPrice(apt.area, apt.pricePerSqm);
  const downSum = Math.round(totalDisp * (contract.downPaymentPct||30) / 100);
  const monthly = contract.installmentMonths > 0 ? Math.round((totalDisp - downSum) / contract.installmentMonths) : 0;

  const html = generateContractHTML({
    clientName:         contract.clientName,
    clientPassport:     contract.clientPassport,
    clientPassportOrg:  contract.clientPassportOrg,
    clientPassportDate: contract.clientPassportDate,
    clientDob:          contract.clientDob,
    clientAddress:      contract.clientAddress,
    clientPhone:        contract.clientPhone,
    aptNumber:          apt.number,
    floor:              apt.floor,
    section:            apt.section,
    area:               apt.area,
    rooms,
    totalPrice:         totalDisp,
    currency:           contract.currencyCode ?? "TJS",
    pricePerSqm:        Math.round(totalDisp / apt.area),
    paymentType:        contract.paymentType,
    downPct:            contract.downPaymentPct,
    months:             contract.installmentMonths,
    downSum,
    monthly,
    contractDate:       contract.contractDate,
    deliveryDate:       contract.deliveryDate,
    contractId:         contract.id,
    projectName:        proj?.name ?? "ЖК «Бурҷи Бохтар»",
    projectLocation:    proj?.location ?? COMPANY.city,
    penaltyRate:        proj?.penaltyRate,
    repName:            proj?.repName,
    contractNotes:      proj?.contractNotes,
  });

  // Use window.open for reliable printing
  const w = window.open("", "_blank", "width=900,height=700");
  if (!w) { alert("Браузер popup-ро блок кард. Лутфан иҷозат диҳед."); return; }
  const doc = w.document;
  doc.open(); doc.write(html); doc.close();
  setTimeout(() => { w.print(); }, 300);
}

/* ── Client Info Tab ── */
function ClientInfoTab({apt,contract,updateApt,canEdit,reassignOwner}:any) {
  const [editing,setEditing]=useState(false);
  const [form,setForm]=useState({
    client:apt.client??"",clientPhone:apt.clientPhone??"",clientAddress:apt.clientAddress??"",clientPassport:apt.clientPassport??"",
    livingArea:apt.livingArea?.toString()??"", kitchenArea:apt.kitchenArea?.toString()??"",
    balconyArea:apt.balconyArea?.toString()??"", loggiaArea:apt.loggiaArea?.toString()??"",
  });
  const [showResale,setShowResale]=useState(false);
  const inp="w-full px-3 py-2 border border-gray-100 rounded-xl text-[12px]";

  const save=()=>{
    updateApt(apt.id,{
      client:form.client, clientPhone:form.clientPhone, clientAddress:form.clientAddress, clientPassport:form.clientPassport,
      livingArea:form.livingArea?+form.livingArea:undefined,
      kitchenArea:form.kitchenArea?+form.kitchenArea:undefined,
      balconyArea:form.balconyArea?+form.balconyArea:undefined,
      loggiaArea:form.loggiaArea?+form.loggiaArea:undefined,
    });
    setEditing(false);
  };

  if(showResale) return(
    <div>
      <button onClick={()=>setShowResale(false)} className="flex items-center gap-1.5 text-[12px] text-gray-400 mb-4 hover:text-gray-600">← Ба қафо</button>
      <ResaleForm apt={apt} reassignOwner={reassignOwner} onDone={()=>setShowResale(false)}/>
    </div>
  );

  return(
    <div>
      <div className="flex items-center justify-between mb-4">
        <div className="text-[13px] font-semibold">Маълумоти мизоҷ</div>
        {canEdit&&(
          <div className="flex gap-2">
            {apt.status==="sold"&&(
              <button onClick={()=>setShowResale(true)} className="text-[11px] px-3 py-1.5 border border-amber-200 text-amber-700 rounded-lg hover:bg-amber-50">Иваз соҳиб</button>
            )}
            <button onClick={()=>editing?save():setEditing(true)}
              className={`text-[11px] px-3 py-1.5 rounded-lg border transition-colors ${editing?"bg-[#1a1a1a] text-white border-transparent":"border-gray-200 text-gray-600 hover:bg-gray-50"}`}>
              {editing?"Сабт ✓":"Таҳрир"}
            </button>
          </div>
        )}
      </div>
      {editing?(
        <div className="flex flex-col gap-2.5">
          {[["Насаб ва ном","client"],["Телефон","clientPhone"],["Суроға","clientAddress"],["Шиноснома","clientPassport"]].map(([l,k])=>(
            <div key={k}><label className="text-[11px] text-gray-400 block mb-1">{l}</label>
              <input className={inp} value={(form as any)[k]} onChange={e=>setForm(f=>({...f,[k]:e.target.value}))}/></div>
          ))}
          <div className="text-[11px] font-semibold text-gray-400 mt-1">Параметрҳои хона</div>
          <div className="grid grid-cols-2 gap-2.5">
            {[["Зист м²","livingArea"],["Ошхона м²","kitchenArea"],["Балкон м²","balconyArea"],["Лоҷия м²","loggiaArea"]].map(([l,k])=>(
              <div key={k}><label className="text-[11px] text-gray-400 block mb-1">{l}</label>
                <input type="number" className={inp} value={(form as any)[k]} onChange={e=>setForm(f=>({...f,[k]:e.target.value}))}/></div>
            ))}
          </div>
        </div>
      ):(
        <div className="flex flex-col gap-1">
          {[
            ["Ном",apt.client??"—"],["Телефон",formatPhone(apt.clientPhone)??"—"],
            ["Суроға",apt.clientAddress??"—"],["Шиноснома",apt.clientPassport??"—"],
            ["Шартнома №",contract?.id??"—"],["Санаи шарт.",contract?.contractDate??"—"],
            ["Умумӣ",`${apt.area} м²`],["Зист",apt.livingArea?`${apt.livingArea} м²`:"—"],
            ["Ошхона",apt.kitchenArea?`${apt.kitchenArea} м²`:"—"],["Балкон",apt.balconyArea?`${apt.balconyArea} м²`:"—"],
            ["Лоҷия",apt.loggiaArea?`${apt.loggiaArea} м²`:"—"],
          ].map(([k,v])=>(
            <div key={k} className="flex justify-between gap-4 py-1.5 border-b border-gray-50 last:border-0">
              <span className="text-[12px] text-gray-400">{k}</span>
              <span className="text-[12px] font-medium">{v}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/* ── Resale Form ── */
function ResaleForm({apt,reassignOwner,onDone}:any) {
  const [form,setForm]=useState({newName:"",newPhone:"",reason:"Фурӯши дубора",salePrice:"",currency:"TJS" as Currency});
  const inp="w-full px-3 py-2 border border-gray-100 rounded-xl text-[12px]";
  const submit=()=>{
    if(!form.newName.trim())return;
    reassignOwner(apt.id,form.newName,form.newPhone,form.reason,+form.salePrice||0,form.currency);
    onDone();
  };
  return(
    <div>
      <div className="text-[13px] font-semibold mb-4">Иваз кардани соҳиб</div>
      <div className="bg-amber-50 rounded-xl px-4 py-3 mb-4 text-[12px] text-amber-700">
        Соҳиби кунунӣ: <strong>{apt.client}</strong> ба таърих сабт мешавад
      </div>
      <div className="space-y-2.5">
        <div><label className="text-[11px] text-gray-400 block mb-1">Соҳиби нав — Ном*</label><input className={inp} value={form.newName} onChange={e=>setForm(f=>({...f,newName:e.target.value}))} placeholder="Раҳимов Далер"/></div>
        <div><label className="text-[11px] text-gray-400 block mb-1">Телефон</label><input className={inp} value={form.newPhone} onChange={e=>setForm(f=>({...f,newPhone:e.target.value}))}/></div>
        <div className="grid grid-cols-2 gap-2">
          <div><label className="text-[11px] text-gray-400 block mb-1">Нархи фурӯш</label><input type="number" className={inp} value={form.salePrice} onChange={e=>setForm(f=>({...f,salePrice:e.target.value}))}/></div>
          <div><label className="text-[11px] text-gray-400 block mb-1">Асъор</label>
            <select className={inp} value={form.currency} onChange={e=>setForm(f=>({...f,currency:e.target.value as Currency}))}>
              <option value="TJS">TJS</option><option value="USD">USD</option>
            </select></div>
        </div>
        <div><label className="text-[11px] text-gray-400 block mb-1">Сабаб</label>
          <select className={inp} value={form.reason} onChange={e=>setForm(f=>({...f,reason:e.target.value}))}>
            <option>Фурӯши дубора</option><option>Мерос</option><option>Ҳадя</option><option>Ҳалли суд</option>
          </select></div>
        <button onClick={submit} className="w-full py-2.5 bg-amber-500 text-white rounded-xl text-[13px] font-semibold hover:bg-amber-600">Тасдиқ кардан</button>
      </div>
    </div>
  );
}

/* ── History Tab ── */
function HistoryTab({apt}:{apt:Apartment}) {
  return(
    <div>
      <div className="text-[13px] font-semibold mb-3">Таърихи соҳибон</div>
      {(!apt.previousOwners||apt.previousOwners.length===0)&&(
        <div className="text-[12px] text-gray-400">Иваз кардани соҳиб набудааст</div>
      )}
      {(apt.previousOwners??[]).map((o:any,i:number)=>(
        <div key={i} className="bg-gray-50 rounded-xl p-3 mb-2">
          <div className="flex justify-between text-[12px]">
            <span className="font-medium">{o.name}</span>
            <span className="text-gray-400">{o.fromDate} → {o.toDate}</span>
          </div>
          <div className="text-[11px] text-gray-500 mt-1">{o.reason} · {o.salePrice.toLocaleString()} {o.currency}</div>
        </div>
      ))}
      {apt.client&&(
        <div className="bg-blue-50 rounded-xl p-3 mt-2">
          <div className="text-[12px] font-semibold text-blue-800">Соҳиби кунунӣ</div>
          <div className="text-[12px] mt-1">{apt.client}</div>
          <div className="text-[11px] text-gray-500">{formatPhone(apt.clientPhone)??""}</div>
        </div>
      )}
    </div>
  );
}

/* ── New Payment Form ── */
function NewPaymentForm({apt,pays,total,usdRate,addPayment,userName,onReceiptReady}:any) {
  const [form,setForm]=useState({label:`Пардохти ${pays.length+1}`,date:today(),sum:String(Math.floor(total*.1)),currency:"TJS" as Currency,method:"Ғайринақдӣ" as any,rate:String(usdRate),barterDesc:""});
  const sumOrig=parseFloat(form.sum)||0;
  const rate=parseFloat(form.rate)||1;
  const sumTJS=form.currency==="TJS"?sumOrig:Math.round(sumOrig*rate);
  const submit=()=>{
    if(!sumOrig)return;
    const ds=new Date(form.date).toLocaleDateString("ru",{day:"numeric",month:"short",year:"numeric"});
    const barterNote = form.method==="Бартер"&&(form as any).barterDesc ? ` (${(form as any).barterDesc})` : "";
    const pay=addPayment({aptId:apt.id,label:form.label+barterNote,date:ds,sumTJS,sumOrig,currency:form.currency,rate:form.currency==="TJS"?1:rate,method:form.method,createdBy:userName});
    onReceiptReady(pay.id);
  };
  const inp="flex-1 px-2.5 py-2 border border-gray-100 rounded-xl text-[12px] bg-white";
  return(
    <div className="bg-gray-50 rounded-xl p-3 mt-3">
      <div className="text-[12px] font-semibold mb-2.5">Пардохти нав</div>
      <div className="flex gap-2 mb-2">
        <input className={inp} value={form.label} onChange={e=>setForm(f=>({...f,label:e.target.value}))}/>
        <input type="date" className={inp} value={form.date} onChange={e=>setForm(f=>({...f,date:e.target.value}))}/>
      </div>
      <div className="flex gap-2 mb-2">
        <input type="number" className={inp} placeholder="Маблағ" value={form.sum} onChange={e=>setForm(f=>({...f,sum:e.target.value}))}/>
        <select className={inp} value={form.currency} onChange={e=>setForm(f=>({...f,currency:e.target.value as Currency}))}>
          <option value="TJS">TJS</option><option value="USD">USD</option><option value="RUB">RUB</option>
        </select>
      </div>
      <div className="flex gap-2 mb-2">
        <select className={inp} value={form.method} onChange={e=>setForm(f=>({...f,method:e.target.value}))}>
          <option value="Ғайринақдӣ">🏦 Ғайринақдӣ</option>
          <option value="Нақдӣ">💵 Нақдӣ</option>
          <option value="Бартер">🔄 Бартер</option>
          <option value="Ипотека">🏛 Ипотека</option>
        </select>
        {form.currency!=="TJS"&&<input type="number" step="0.01" className={inp} placeholder="Курс" value={form.rate} onChange={e=>setForm(f=>({...f,rate:e.target.value}))}/>}
      </div>
      {form.method==="Бартер"&&(
        <div className="flex gap-2 mb-2">
          <input className={inp+" flex-1"} value={form.barterDesc||""} 
            onChange={e=>setForm((f:any)=>({...f,barterDesc:e.target.value}))}
            placeholder="Тавсифи бартер (Мошин, Замин, Молу мулк...)"/>
        </div>
      )}
      {form.currency!=="TJS"&&sumOrig>0&&(
        <div className="bg-blue-50 text-blue-700 text-[11px] rounded-lg px-3 py-2 mb-2">
          {sumOrig.toLocaleString()} {form.currency} × {rate} = {sumTJS.toLocaleString()} TJS
        </div>
      )}
      <button onClick={submit} className="w-full py-2.5 bg-[#1a1a1a] text-white rounded-xl text-[12px] font-semibold hover:bg-gray-800">
        Гузаронидан → квитансия
      </button>
    </div>
  );
}

/* ── Receipt ── */
function ReceiptView({apt,pay,store,onBack}:any) {
  const {payments,projects}=store;
  const proj=projects.find((p:any)=>p.id===apt.projectId);
  const total=aptTotalPrice(apt.area,apt.pricePerSqm);
  const allPays=payments[apt.id]??[];
  const paidBefore=allPays.slice(0,pay.id-1).reduce((s:number,p:any)=>s+p.sumTJS,0);
  const balance=total-allPays.slice(0,pay.id).reduce((s:number,p:any)=>s+p.sumTJS,0);
  return(
    <div>
      <button onClick={onBack} className="flex items-center gap-1.5 text-[12px] text-gray-400 mb-4 hover:text-gray-600">← Пардохт</button>
      <div id="receipt-print-area" className="max-w-[500px] bg-white border border-gray-200 rounded-2xl p-6">
        <div className="flex justify-between items-start mb-4">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <img src="/logo.png" className="w-12 h-12 object-contain rounded-lg flex-shrink-0" alt="Бурҷи Бохтар"/>
              <div>
                <div className="text-[13px] font-semibold">{COMPANY.name}</div>
                <div className="text-[10px] text-gray-400">ЖК «{proj?.name}» · {COMPANY.city}</div>
                <div className="text-[10px] text-gray-400">ИНН {COMPANY.inn}</div>
              </div>
            </div>
          </div>
          <div className="text-right">
            <div className="text-[12px] font-medium">№ {pay.receiptNumber}</div>
            <div className="text-[11px] text-gray-400">{new Date().toLocaleDateString("ru",{day:"numeric",month:"long",year:"numeric"})}</div>
          </div>
        </div>
        <div className="text-center text-[14px] font-bold tracking-wide mb-4">КВИТАНСИЯ</div>
        <div className="bg-gray-50 rounded-xl p-3 mb-4">
          <div className="text-[10px] text-gray-400 uppercase tracking-wider mb-1">Пардозанда</div>
          <div className="text-[14px] font-semibold">{apt.client??"—"}</div>
          <div className="text-[11px] text-gray-400 mt-0.5">Кв. №{apt.number} · {apt.area} м² · {apt.floor}-ошёна</div>
        </div>
        <table className="w-full text-[12px] mb-2">
          <tbody>
            {[
              ["Нархи умумӣ",`${total.toLocaleString()} TJS`],
              ["Пардохта пеш",`${paidBefore.toLocaleString()} TJS`],
              ["Мақсад",pay.label],["Сана",pay.date],["Усул",pay.method],
              pay.currency!=="TJS"&&[`Асъор (${pay.currency})`,`${pay.sumOrig.toLocaleString()} × ${pay.rate}`],
            ].filter(Boolean).map(([k,v]:any)=>(
              <tr key={k}><td className="text-gray-400 py-1 w-[55%]">{k}</td><td className="font-medium text-right py-1">{v}</td></tr>
            ))}
          </tbody>
        </table>
        <div className="h-px bg-gray-200 my-2"/>
        <div className="flex justify-between items-baseline mb-1">
          <span className="text-[13px] font-bold">Маблағи пардохт</span>
          <span className="text-[18px] font-bold">{pay.sumTJS.toLocaleString()} TJS</span>
        </div>
        <div className="text-[11px] text-gray-400 italic mb-3">{numToWords(pay.sumTJS)}</div>
        {balance>0?(
          <div className="flex justify-between text-[12px] bg-red-50 rounded-xl px-3 py-2 mb-4">
            <span className="text-red-600">Боқимонда</span>
            <span className="font-semibold text-red-700">{balance.toLocaleString()} TJS</span>
          </div>
        ):(
          <div className="text-center text-[12px] text-green-700 bg-green-50 rounded-xl px-3 py-2 mb-4 font-semibold">✓ Пурра пардохт шуд</div>
        )}
        <div className="grid grid-cols-2 gap-4 mt-4">
          {[["Намояндаи Фурӯшанда"],["Харидор"]].map(([l])=>(
            <div key={l}>
              <div className="text-[10px] text-gray-400 mb-4">{l}</div>
              <div className="border-b border-gray-300"/><div className="text-[9px] text-gray-300 mt-1">имзо</div>
              <div className="w-24 border-b border-gray-300 mt-3"/><div className="text-[9px] text-gray-300 mt-1">сана</div>
            </div>
          ))}
        </div>
        <div className="border border-dashed border-gray-200 rounded-lg h-12 flex items-center justify-center mt-4">
          <span className="text-[10px] text-gray-300">М.П.</span>
        </div>
      </div>
      <div className="flex gap-2 max-w-[500px] mt-3">
        <button onClick={()=>printReceiptDual(apt,pay,store)} style={{flex:1,padding:"8px 0",background:"linear-gradient(135deg,#065f46,#16a34a)",color:"#fff",borderRadius:12,fontSize:12,fontWeight:600,border:"none",cursor:"pointer"}}>🖨 Чоп — 2 нусха (А4)</button>
        <button onClick={()=>printReceiptDual(apt,pay,store,true)} className="flex-1 py-2 border border-gray-200 rounded-xl text-[12px] hover:bg-gray-50">Танҳо 1 нусха</button>
      </div>
    </div>
  );
}

/* ══════════════════════════════════════════
   CLIENTS PANEL
══════════════════════════════════════════ */
function ClientsPanel({apts,payments,store,contracts,proj}:any) {
  const [search,setSearch]=useState("");
  const clients=apts.filter((a:any)=>a.client&&a.client.toLowerCase().includes(search.toLowerCase()));

  // ── Full sales report ──────────────────────────────────────
  const exportSalesReport=()=>{
    const rows: (string|number)[][] = [];
    clients.forEach((a:any)=>{
      const contract = contracts?.[a.id];
      const pays = payments[a.id]??[];
      const totalContract = contract?.totalTJS ?? aptTotalPrice(a.area,a.pricePerSqm);
      const totalPaid = pays.reduce((s:number,p:any)=>s+p.sumTJS,0);
      const debt = Math.max(0, totalContract-totalPaid);
      const pct = totalContract>0?Math.round(totalPaid/totalContract*100):0;
      const contractDate = contract?.contractDate??a.contractDate??"";
      const payType = contract?.paymentType==="install"?"Қисм-қисм":
                      contract?.paymentType==="full"?"Пурра":
                      contract?.paymentType==="mortgage"?"Ипотека":"—";
      const downPct = contract?.downPaymentPct??"";
      const months  = contract?.installmentMonths??"";

      // One row per client with all payments listed
      const paysList = pays.map((p:any,i:number)=>
        `${i+1}. ${p.date} — ${p.sumTJS.toLocaleString("ru")} TJS (${p.method})`
      ).join(" | ");

      rows.push([
        a.client??"-",
        formatPhone(a.clientPhone),
        a.clientPassport??"",
        a.number,
        `${a.area}м²`,
        a.floor,
        proj?.name??"-",
        contractDate,
        payType,
        downPct?`${downPct}%`:"",
        months?`${months} моҳ`:"",
        totalContract,
        totalPaid,
        debt,
        `${pct}%`,
        paysList||"—",
        STATUS_TJ[a.status]??"",
      ]);
    });

    exportToExcel({
      sheetName:"Ҳисоботи фурӯш",
      headers:[
        "Мизоҷ","Телефон","Паспорт",
        "Кв №","Майдон","Ошёна","Объект",
        "Санаи шартнома","Намуди пардохт","Пешпардохт","Мӯҳлат",
        "Нарх TJS","Пардохта TJS","Қарз TJS","%-пардохт",
        "Пардохтҳо","Ҳолат"
      ],
      colWidths:[25,15,14,7,8,7,18,14,14,10,10,16,16,16,10,50,10],
      rows,
    }, `hisob-furush-${today()}.xlsx`);
  };

  // ── Simple client list export (existing) ──────────────────
  const exportCSV=()=>{
    const rows: (string|number)[][] = clients.map((a:any)=>{
      const t=aptTotalPrice(a.area,a.pricePerSqm);
      const p=(payments[a.id]??[]).reduce((s:number,py:any)=>s+py.sumTJS,0);
      return [
        a.client??"-", formatPhone(a.clientPhone), a.number,
        a.area, a.floor, STATUS_TJ[a.status],
        t, p, Math.max(0,t-p)
      ];
    });
    exportToExcel({
      sheetName:"Мизоҷон",
      headers:["Ном","Телефон","Кв №","Майдон м²","Ошёна","Ҳолат","Нарх умумӣ TJS","Пардохта TJS","Қисмпардохт TJS"],
      rows,
      colWidths:[25,15,8,10,8,12,18,18,18]
    }, "mijozbon.xlsx");
  };

  const totalPaid=clients.filter((a:any)=>a.status==="sold").reduce((s:number,a:any)=>s+(payments[a.id]??[]).reduce((x:number,p:any)=>x+p.sumTJS,0),0);
  const totalDebt=clients.filter((a:any)=>a.status==="sold").reduce((s:number,a:any)=>{
    const t=aptTotalPrice(a.area,a.pricePerSqm);
    const p=(payments[a.id]??[]).reduce((x:number,py:any)=>x+py.sumTJS,0);
    return s+Math.max(0,t-p);
  },0);

  return(
    <div style={{animation:"crm-fade-up .4s ease both"}}>
      <div className="flex gap-3 mb-4">
        <input className="flex-1 px-4 py-2.5 border border-gray-200 rounded-xl text-[12px] bg-white"
          placeholder="Ҷустуҷӯи мизоҷ..." value={search} onChange={e=>setSearch(e.target.value)}/>
        <div className="flex gap-2">
          <button onClick={exportCSV}
            className="px-4 py-2.5 border border-gray-200 rounded-xl text-[12px] hover:bg-gray-50 flex items-center gap-2"
            title="Рӯйхати мизоҷон (оддӣ)">
            📋 Рӯйхат
          </button>
          <button onClick={exportSalesReport}
            style={{padding:"10px 16px",background:"linear-gradient(135deg,#065f46,#16a34a)",color:"#fff",borderRadius:12,fontSize:12,fontWeight:600,border:"none",cursor:"pointer",display:"flex",alignItems:"center",gap:6}}
            title="Ҳисоботи пурра: шартнома, пардохтҳо, қарз">
            📊 Ҳисоботи фурӯш
          </button>
        </div>
      </div>
      <div className="grid grid-cols-3 gap-3 mb-4">
        {[
          {lbl:"Ҳамаи мизоҷон", val:`${clients.length}`, suf:" нафар",    col:"#0f172a"},
          {lbl:"Пардохта",       val:fmtShort(totalPaid), suf:" TJS",       col:"#16a34a"},
          {lbl:"Қисмпардохт",   val:fmtShort(totalDebt), suf:" TJS",       col:"#dc2626"},
        ].map((k,i)=>(
          <div key={k.lbl} className="crm-stat-card" style={{animation:`crm-fade-up .4s ease ${i*0.08}s both`}}>
            <div style={{fontSize:10,color:"#94a3b8",fontWeight:700,textTransform:"uppercase",letterSpacing:1.5,marginBottom:8}}>{k.lbl}</div>
            <div style={{fontSize:18,fontWeight:800,color:k.col,letterSpacing:-.3}}>{k.val}<span style={{fontSize:11,fontWeight:600,color:"#94a3b8",marginLeft:3}}>{k.suf}</span></div>
          </div>
        ))}
      </div>
      <div className="flex flex-col gap-2">
        {clients.map((a:any,i:number)=>{
          const t=aptTotalPrice(a.area,a.pricePerSqm);
          const p=(payments[a.id]??[]).reduce((s:number,py:any)=>s+py.sumTJS,0);
          const debt=Math.max(0,t-p);
          const pct=t>0?Math.round(p/t*100):0;
          const ini=a.client!.split(" ").map((w:string)=>w[0]??"").join("").slice(0,2);
          return(
            <div key={a.id} className="bg-white border border-gray-100 rounded-2xl px-4 py-3" style={{animation:`crm-fade-up .35s ease both`,animationDelay:`${Math.min(i*0.05,0.4)}s`}}>
              <div className="flex items-center gap-3 flex-wrap">
                <div style={{width:36,height:36,borderRadius:"50%",background:"linear-gradient(135deg,#064e3b,#16a34a)",color:"#fff",display:"flex",alignItems:"center",justifyContent:"center",fontSize:11,fontWeight:700,flexShrink:0}}>{ini}</div>
                <div className="flex-1 min-w-0">
                  <div className="text-[13px] font-semibold">{a.client}</div>
                  <div className="text-[11px] text-gray-400">{formatPhone(a.clientPhone)??"—"} · кв.{a.number} · {a.area}м²</div>
                </div>
                <div className="text-right">
                  <div className="text-[12px] font-semibold">{p.toLocaleString()} TJS</div>
                  {debt>0&&<div className="text-[10px] text-red-500">бадеҳ: {debt.toLocaleString()} TJS</div>}
                </div>
                <span className={`text-[10px] px-2 py-0.5 rounded-full font-medium badge-${a.status}`}>{STATUS_TJ[a.status]}</span>
              </div>
              {a.status==="sold"&&(
                <div className="mt-2 flex items-center gap-2">
                  <div className="prog-track flex-1 h-1"><div className="prog-fill" style={{width:`${pct}%`,height:"100%"}}/></div>
                  <span className="text-[10px] text-gray-400">{pct}%</span>
                </div>
              )}
            </div>
          );
        })}
        {clients.length===0&&<div className="text-center text-gray-400 text-[13px] py-12">Мизоҷ ёфт нашуд</div>}
      </div>
    </div>
  );
}

/* ══════════════════════════════════════════
   SETUP PANEL — Advanced visual constructor
══════════════════════════════════════════ */

// Convert image file to compressed base64
async function fileToBase64(file: File, maxW=800, maxH=600, quality=0.7): Promise<string> {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement("canvas");
        const ratio = Math.min(maxW/img.width, maxH/img.height, 1);
        canvas.width  = img.width  * ratio;
        canvas.height = img.height * ratio;
        const ctx = canvas.getContext("2d")!;
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL("image/jpeg", quality));
      };
      img.src = e.target?.result as string;
    };
    reader.readAsDataURL(file);
  });
}

function SetupPanel({store}:any) {
  const {projects,addProject,archiveProject,restoreProject,getApts,updateProject,saveAptLayout,deleteProject,removeApt,addApt}=store;
  const { currentUser: setupUser } = useAuthStore();
  const isAdmin = setupUser?.role === "admin";
  const [step, setStep] = useState<"form"|"grid">("form");
  const [form,setForm]=useState<any>({
    name:"",location:"Душанбе",floors:9,sections:4,blocks:1,entrances:1,
    blockNames:["Блок А"],icon:"🏢",pricePerSqm:110000,
    description:"",completionDate:"",photoFacade:null,photoFloorPlan:null,
    useFloorGroups:false,
    floorGroups:[{fromFloor:1,toFloor:9,sections:4}],
  });
  const [layout,setLayout]=useState<any[]>([]);
  const [selCells,setSelCells]=useState<Set<string>>(new Set());
  const [bulkForm,setBulkForm]=useState({rooms:2,area:60,pricePerSqm:0});
  const [editProject,setEditProject]=useState<any>(null);
  const [manageProject,setManageProject]=useState<any>(null);
  const [newProjectId,setNewProjectId]=useState<number|null>(null);
  const icons=["🏢","🏗","🏠","🏙","🌆","🏛","🏬","🏨","🏰","🌇","🏯","🗼"];
  const ff=(k:string)=>(v:any)=>setForm((p:any)=>({...p,[k]:v}));

  // Build empty layout grid from form
  const buildEmptyLayout = (f:any) => {
    const cells: any[] = [];
    const totalEntrances = (f.entrances||1) * (f.blocks||1);
    
    if (f.useFloorGroups && f.floorGroups?.length > 0) {
      // Build with floor groups (different sections per floor range)
      for (let b=1; b<=totalEntrances; b++) {
        for (let fl=1; fl<=f.floors; fl++) {
          // Find which group this floor belongs to
          const group = f.floorGroups.find((g:any) => fl >= g.fromFloor && fl <= g.toFloor);
          const sects = group ? group.sections : f.sections;
          for (let s=1; s<=sects; s++) {
            cells.push({floor:fl,section:s,block:b,rooms:2,area:60,pricePerSqm:0,_key:`${b}-${fl}-${s}`});
          }
        }
      }
    } else {
      // Standard: same sections on every floor
      for (let b=1; b<=totalEntrances; b++)
        for (let fl=1; fl<=f.floors; fl++)
          for (let s=1; s<=f.sections; s++)
            cells.push({floor:fl,section:s,block:b,rooms:2,area:60,pricePerSqm:0,_key:`${b}-${fl}-${s}`});
    }
    return cells;
  };

  const getCell = (b:number,fl:number,s:number) =>
    layout.find(c=>c.block===b&&c.floor===fl&&c.section===s);

  const updateCell = (b:number,fl:number,s:number,fields:any) =>
    setLayout(l=>l.map(c=>c.block===b&&c.floor===fl&&c.section===s?{...c,...fields}:c));

  const toggleSel = (key:string) => {
    setSelCells(s=>{ const n=new Set(s); n.has(key)?n.delete(key):n.add(key); return n; });
  };

  const applyBulk = () => {
    setLayout(l=>l.map(c=>selCells.has(c._key)?{...c,...bulkForm}:c));
    setSelCells(new Set());
  };

  const selectAll = (b:number) => {
    const keys = layout.filter(c=>c.block===b).map(c=>c._key);
    setSelCells(new Set(keys));
  };

  const copyFloor = (fromFloor:number, toFloor:number, b:number) => {
    const src = layout.filter(c=>c.block===b&&c.floor===fromFloor);
    setLayout(l=>l.map(c=>{
      if(c.block!==b||c.floor!==toFloor) return c;
      const match=src.find(s=>s.section===c.section);
      return match?{...c,rooms:match.rooms,area:match.area,pricePerSqm:match.pricePerSqm}:c;
    }));
  };

  const handleCreate = () => {
    if(!form.name.trim()){alert("Номи лоиҳаро ворид кунед");return;}
    const newLayout = buildEmptyLayout(form);
    setLayout(newLayout);
    setStep("grid");
  };

  const handleSave = () => {
    const id = newProjectId ?? (Math.max(0,...projects.map((p:any)=>p.id))+1);
    if(!newProjectId) {
      addProject({...form, aptLayout:layout});
      // Get the new project id
      setTimeout(()=>{
        const np=projects[projects.length-1]; // last added
        if(np) setNewProjectId(np.id);
      },100);
    } else {
      saveAptLayout(newProjectId, layout);
    }
    setStep("form");
    setForm({name:"",location:"Душанбе",floors:9,sections:4,blocks:1,blockNames:["Блок А"],icon:"🏢",pricePerSqm:110000,description:"",completionDate:"",photoFacade:null,photoFloorPlan:null});
    setLayout([]);
    setNewProjectId(null);
  };

  const ROOMS_COLORS: Record<number,string> = {1:"#bfdbfe",2:"#bbf7d0",3:"#fde68a",4:"#fca5a5",5:"#e9d5ff"};
  const ROOMS_TEXT:   Record<number,string> = {1:"#1d4ed8",2:"#15803d",3:"#92400e",4:"#991b1b",5:"#6b21a8"};

  if (step==="grid") return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <div>
          <h2 className="text-[16px] font-semibold">{form.name} — танзими шахматка</h2>
          <p className="text-[12px] text-gray-400">{form.floors} ошёна · {form.blocks} блок · {form.entrances||1} подъезд · {form.sections} хона/ошёна</p>
        </div>
        <div className="flex gap-2">
          <button onClick={()=>setStep("form")} className="px-4 py-2 border border-gray-200 rounded-xl text-[12px]">← Ба қафо</button>
          <button onClick={handleSave} className="px-4 py-2 bg-[#1a1a1a] text-white rounded-xl text-[12px] font-medium">✓ Сабт ва сохтан</button>
        </div>
      </div>

      {/* Bulk edit toolbar */}
      {selCells.size>0&&(
        <div className="bg-blue-50 border border-blue-200 rounded-2xl px-4 py-3 mb-4 flex flex-wrap items-center gap-3">
          <span className="text-[12px] text-blue-700 font-medium">{selCells.size} хона интихоб</span>
          <div className="flex items-center gap-2">
            <span className="text-[11px] text-blue-600">Хонаҳо:</span>
            <select className="px-2 py-1 border border-blue-200 rounded-lg text-[11px] bg-white"
              value={bulkForm.rooms} onChange={e=>setBulkForm(f=>({...f,rooms:+e.target.value}))}>
              {[1,2,3,4,5].map(r=><option key={r} value={r}>{r}-хона</option>)}
            </select>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-[11px] text-blue-600">Майдон м²:</span>
            <input type="number" className="w-16 px-2 py-1 border border-blue-200 rounded-lg text-[11px]"
              value={bulkForm.area} onChange={e=>setBulkForm(f=>({...f,area:+e.target.value}))}/>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-[11px] text-blue-600">Нарх/м² (0=стандарт):</span>
            <input type="number" className="w-20 px-2 py-1 border border-blue-200 rounded-lg text-[11px]"
              value={bulkForm.pricePerSqm} onChange={e=>setBulkForm(f=>({...f,pricePerSqm:+e.target.value}))}/>
          </div>
          <button onClick={applyBulk} className="px-3 py-1.5 bg-blue-600 text-white rounded-lg text-[11px] font-medium">Татбиқ кардан</button>
          <button onClick={()=>setSelCells(new Set())} className="text-[11px] text-blue-500 hover:underline">Бекор</button>
        </div>
      )}

      {/* Legend */}
      <div className="flex flex-wrap gap-3 mb-4 text-[11px]">
        {[1,2,3,4,5].map(r=>(
          <span key={r} className="flex items-center gap-1.5">
            <span className="w-4 h-4 rounded inline-block" style={{background:ROOMS_COLORS[r]}}/>
            {r}-хона
          </span>
        ))}
        <span className="text-gray-400 ml-2">Клик = интихоб · Shift+клик = диапазон</span>
      </div>

      {/* Grid per block */}
      {Array.from({length:form.blocks},(_,bi)=>bi+1).map(b=>(
        <div key={b} className="bg-white border border-gray-100 rounded-2xl p-4 mb-4">
          <div className="flex items-center justify-between mb-3">
            <div className="text-[13px] font-semibold">
              {form.blocks>1 ? (form.blockNames?.[b-1]||`Подъезд ${b}`) : "Шахматка"}
            </div>
            <div className="flex gap-2">
              <button onClick={()=>selectAll(b)} className="text-[11px] px-3 py-1 border border-gray-200 rounded-lg hover:bg-gray-50">Ҳамаро интихоб</button>
              <select className="text-[11px] px-2 py-1 border border-gray-200 rounded-lg bg-white"
                defaultValue=""
                onChange={e=>{
                  if(!e.target.value)return;
                  const [from,to]=e.target.value.split("-").map(Number);
                  copyFloor(from,to,b);
                  e.target.value="";
                }}>
                <option value="">Нусхаи ошёна...</option>
                {Array.from({length:form.floors},(_,i)=>form.floors-i).map(fl=>(
                  Array.from({length:form.floors},(_,i)=>form.floors-i)
                    .filter(to=>to!==fl)
                    .map(to=>(
                      <option key={`${fl}-${to}`} value={`${fl}-${to}`}>{fl}-ошёна → {to}-ошёна</option>
                    ))
                )).flat().slice(0,20)}
              </select>
            </div>
          </div>

          {/* Column headers */}
          <div className="flex gap-1 ml-7 mb-1">
            {Array.from({length:form.sections},(_,si)=>(
              <div key={si} className="flex-1 text-[9px] text-gray-400 text-center min-w-0">Кв{si+1}</div>
            ))}
          </div>

          {/* Rows */}
          {Array.from({length:form.floors},(_,fi)=>{
            const fl=form.floors-fi;
            return (
              <div key={fl} className="flex gap-1 items-stretch mb-1">
                <div className="w-6 text-[10px] text-gray-400 flex items-center justify-end flex-shrink-0">{fl}о</div>
                {Array.from({length:form.sections},(_,si)=>{
                  const cell=getCell(b,fl,si+1);
                  if(!cell) return null;
                  const isSel=selCells.has(cell._key);
                  const pps=cell.pricePerSqm||form.pricePerSqm;
                  const totalM=Math.round(cell.area*pps).toLocaleString("ru");
                  return (
                    <div key={si}
                      className={`flex-1 min-w-0 rounded cursor-pointer transition-all select-none border-2 ${isSel?"border-blue-500 shadow-sm":"border-transparent"}`}
                      style={{background:ROOMS_COLORS[cell.rooms]||"#f0f0f0",minHeight:58,minWidth:72}}
                      onClick={()=>toggleSel(cell._key)}>
                      <div className="flex flex-col h-full p-0.5">
                        <div className="text-center" style={{fontSize:9,fontWeight:700,color:ROOMS_TEXT[cell.rooms]}}>
                          {cell.rooms}х
                        </div>
                        <div className="text-center" style={{fontSize:8,color:ROOMS_TEXT[cell.rooms],opacity:0.8}}>
                          {cell.area}м²
                        </div>
                        <div className="text-center" style={{fontSize:7,color:ROOMS_TEXT[cell.rooms],opacity:0.6}}>
                          {totalM}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            );
          })}

          {/* Floor total */}
          <div className="mt-2 pt-2 border-t border-gray-100 text-[11px] text-gray-500">
            Умумӣ: {layout.filter(c=>c.block===b).length} хона ·{" "}
            {layout.filter(c=>c.block===b).reduce((s,c)=>s+c.area,0).toLocaleString()} м² ·{" "}
            {Math.round(layout.filter(c=>c.block===b).reduce((s,c)=>s+c.area*(c.pricePerSqm||form.pricePerSqm),0)).toLocaleString("ru")} TJS
          </div>
        </div>
      ))}

      {/* Single cell edit panel */}
      {selCells.size===1&&(()=>{
        const key=[...selCells][0];
        const cell=layout.find(c=>c._key===key);
        if(!cell) return null;
        return (
          <div className="bg-white border border-gray-100 rounded-2xl p-4 mb-4">
            <div className="text-[13px] font-semibold mb-3">Ошёна {cell.floor} · Кв {cell.section}{form.blocks>1?` · Подъезд ${cell.block}`:""}</div>
            <div className="grid grid-cols-4 gap-2">
              <div><label className="text-[11px] text-gray-400 block mb-1">Хонаҳо</label>
                <select className="w-full px-2 py-2 border border-gray-100 rounded-xl text-[12px]"
                  value={cell.rooms} onChange={e=>updateCell(cell.block,cell.floor,cell.section,{rooms:+e.target.value})}>
                  {[1,2,3,4,5].map(r=><option key={r} value={r}>{r}-хона</option>)}
                </select></div>
              <div><label className="text-[11px] text-gray-400 block mb-1">Майдон м²</label>
                <input type="number" className="w-full px-2 py-2 border border-gray-100 rounded-xl text-[12px]"
                  value={cell.area} onChange={e=>updateCell(cell.block,cell.floor,cell.section,{area:+e.target.value})}/></div>
              <div><label className="text-[11px] text-gray-400 block mb-1">Нарх/м² (0=стандарт)</label>
                <input type="number" className="w-full px-2 py-2 border border-gray-100 rounded-xl text-[12px]"
                  value={cell.pricePerSqm} onChange={e=>updateCell(cell.block,cell.floor,cell.section,{pricePerSqm:+e.target.value})}/></div>
              <div><label className="text-[11px] text-gray-400 block mb-1">Умумӣ</label>
                <div className="px-2 py-2 bg-gray-50 rounded-xl text-[12px] font-medium">
                  {(cell.area*(cell.pricePerSqm||form.pricePerSqm)).toLocaleString()} TJS
                </div></div>
            </div>
          </div>
        );
      })()}
    </div>
  );

  // step === "form"
  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
      <div className="flex flex-col gap-4">
        <div className="bg-white border border-gray-100 rounded-2xl p-5">
          <div className="text-[14px] font-semibold mb-4">Лоиҳаи нав</div>
          <div className="space-y-3">
            {[{l:"Номи лоиҳа*",k:"name",ph:"МК «Ориёно 3»"},{l:"Ҷойгиршавӣ",k:"location",ph:"Душанбе, Сино"}].map(({l,k,ph})=>(
              <div key={k}><label className="text-[11px] text-gray-400 block mb-1">{l}</label>
                <input className="w-full px-3 py-2 border border-gray-100 rounded-xl text-[12px]" placeholder={ph} value={form[k]||""} onChange={e=>ff(k)(e.target.value)}/></div>
            ))}
            <div className="grid grid-cols-4 gap-2">
              <div><label className="text-[11px] text-gray-400 block mb-1">Ошёна</label>
                <input type="number" min="1" max="30" className="w-full px-3 py-2 border border-gray-100 rounded-xl text-[12px]" value={form.floors} onChange={e=>ff("floors")(+e.target.value)}/></div>
              <div><label className="text-[11px] text-gray-400 block mb-1">Блок</label>
                <input type="number" min="1" max="10" className="w-full px-3 py-2 border border-gray-100 rounded-xl text-[12px]" value={form.blocks} onChange={e=>{const n=+e.target.value;ff("blocks")(n);ff("blockNames")(Array.from({length:n},(_,i)=>form.blockNames?.[i]||`Блок ${String.fromCharCode(65+i)}`));}}/></div>
              <div><label className="text-[11px] text-gray-400 block mb-1">Подъезд</label>
                <input type="number" min="1" max="10" className="w-full px-3 py-2 border border-gray-100 rounded-xl text-[12px]" value={form.entrances||1} onChange={e=>ff("entrances")(+e.target.value)}/></div>
              <div><label className="text-[11px] text-gray-400 block mb-1">Хона/ошёна</label>
                <input type="number" min="1" max="20" className="w-full px-3 py-2 border border-gray-100 rounded-xl text-[12px]" value={form.sections} onChange={e=>ff("sections")(+e.target.value)}/></div>
            </div>

            {/* Floor groups toggle */}
            <div className="flex items-center gap-2 mt-1">
              <button type="button"
                onClick={()=>{
                  const next=!form.useFloorGroups;
                  ff("useFloorGroups")(next);
                  if(next && (!form.floorGroups||form.floorGroups.length===0)){
                    ff("floorGroups")([{fromFloor:1,toFloor:Math.ceil(form.floors/2),sections:form.sections},{fromFloor:Math.ceil(form.floors/2)+1,toFloor:form.floors,sections:form.sections}]);
                  }
                }}
                className={`relative w-8 h-4.5 rounded-full transition-colors flex-shrink-0 ${form.useFloorGroups?"bg-[#1a1a1a]":"bg-gray-200"}`}
                style={{width:32,height:18}}>
                <span className={`absolute top-0.5 w-3.5 h-3.5 bg-white rounded-full transition-transform ${form.useFloorGroups?"translate-x-4":"translate-x-0.5"}`} style={{width:14,height:14,top:2,left:form.useFloorGroups?16:2,position:"absolute",borderRadius:"50%",background:"white"}}/>
              </button>
              <span className="text-[12px] text-gray-600">Гурӯҳи ошёнаҳо (ҳар ошёна миқдори хонаи гуногун)</span>
            </div>

            {/* Floor groups editor */}
            {form.useFloorGroups&&(
              <div className="bg-blue-50 border border-blue-100 rounded-xl p-3 space-y-2">
                <div className="text-[11px] font-semibold text-blue-800 mb-1">Гурӯҳи ошёнаҳо</div>
                {(form.floorGroups||[]).map((g:any,i:number)=>(
                  <div key={i} className="flex items-center gap-2 bg-white rounded-lg px-3 py-2">
                    <span className="text-[11px] text-gray-500 w-16">Гурӯҳ {i+1}</span>
                    <span className="text-[10px] text-gray-400">аз</span>
                    <input type="number" min="1" max={form.floors}
                      className="w-14 px-2 py-1 border border-gray-200 rounded-lg text-[11px] text-center"
                      value={g.fromFloor}
                      onChange={e=>{
                        const gs=[...(form.floorGroups||[])];
                        gs[i]={...gs[i],fromFloor:+e.target.value};
                        ff("floorGroups")(gs);
                      }}/>
                    <span className="text-[10px] text-gray-400">то</span>
                    <input type="number" min="1" max={form.floors}
                      className="w-14 px-2 py-1 border border-gray-200 rounded-lg text-[11px] text-center"
                      value={g.toFloor}
                      onChange={e=>{
                        const gs=[...(form.floorGroups||[])];
                        gs[i]={...gs[i],toFloor:+e.target.value};
                        ff("floorGroups")(gs);
                      }}/>
                    <span className="text-[10px] text-gray-400">хона</span>
                    <input type="number" min="1" max="20"
                      className="w-14 px-2 py-1 border border-gray-200 rounded-lg text-[11px] text-center"
                      value={g.sections}
                      onChange={e=>{
                        const gs=[...(form.floorGroups||[])];
                        gs[i]={...gs[i],sections:+e.target.value};
                        ff("floorGroups")(gs);
                      }}/>
                    <span className="text-[10px] text-gray-400">хона/ошёна</span>
                    {(form.floorGroups||[]).length>1&&(
                      <button onClick={()=>{const gs=(form.floorGroups||[]).filter((_:any,j:number)=>j!==i);ff("floorGroups")(gs);}}
                        className="text-red-400 hover:text-red-600 text-[14px] ml-auto">×</button>
                    )}
                  </div>
                ))}
                <button onClick={()=>{
                  const gs=[...(form.floorGroups||[])];
                  const last=gs[gs.length-1];
                  gs.push({fromFloor:last.toFloor+1,toFloor:form.floors,sections:last.sections});
                  ff("floorGroups")(gs);
                }} className="text-[11px] text-blue-700 hover:underline">+ Гурӯҳи нав илова кунед</button>

                {/* Preview count */}
                <div className="text-[10px] text-blue-600 bg-blue-100 rounded-lg px-2 py-1">
                  Ҷамъи хонаҳо: {(form.floorGroups||[]).reduce((sum:number,g:any)=>
                    sum+(Math.max(0,g.toFloor-g.fromFloor+1)*g.sections),0
                  )} хона
                </div>
              </div>
            )}
            {(form.blocks>1||form.entrances>1)&&(
              <div className="bg-blue-50 rounded-xl px-3 py-2 text-[11px] text-blue-700">
                💡 Умумии хонаҳо: {form.floors} × {form.blocks} блок × {form.entrances||1} подъезд × {form.sections} хона = <strong>{form.floors*(form.entrances||1)*form.sections*form.blocks} хона</strong>
              </div>
            )}
            {form.blocks>1&&(
              <div>
                <label className="text-[11px] text-gray-400 block mb-1">Номи подъездҳо (ихтиёрӣ)</label>
                <div className="flex gap-2 flex-wrap">
                  {Array.from({length:form.blocks},(_,i)=>(
                    <input key={i} className="w-24 px-2 py-1.5 border border-gray-100 rounded-lg text-[11px]"
                      value={form.blockNames?.[i]||""} placeholder={`Блок ${String.fromCharCode(65+i)}`}
                      onChange={e=>{const n=[...(form.blockNames||[])];n[i]=e.target.value;ff("blockNames")(n);}}/>
                  ))}
                </div>
              </div>
            )}
            <div><label className="text-[11px] text-gray-400 block mb-1">Нарх/м² (TJS) — стандарт</label>
              <input type="number" className="w-full px-3 py-2 border border-gray-100 rounded-xl text-[12px]" value={form.pricePerSqm} onChange={e=>ff("pricePerSqm")(+e.target.value)}/></div>
            <div><label className="text-[11px] text-gray-400 block mb-1">Тавсиф</label>
              <input className="w-full px-3 py-2 border border-gray-100 rounded-xl text-[12px]" placeholder="Бинои нав..." value={form.description||""} onChange={e=>ff("description")(e.target.value)}/></div>
            <div className="grid grid-cols-2 gap-2">
              <div><label className="text-[11px] text-gray-400 block mb-1">Санаи таҳвил</label>
                <input type="date" className="w-full px-3 py-2 border border-gray-100 rounded-xl text-[12px]" value={form.completionDate||""} onChange={e=>ff("completionDate")(e.target.value)}/></div>
            </div>
            <div><label className="text-[11px] text-gray-400 block mb-2">Нишона</label>
              <div className="grid grid-cols-6 gap-1.5">{icons.map(ic=><button key={ic} onClick={()=>ff("icon")(ic)} className={`w-9 h-9 rounded-lg border text-xl flex items-center justify-center ${form.icon===ic?"border-[#1a1a1a] bg-gray-100":"border-gray-100 hover:border-gray-200"}`}>{ic}</button>)}</div>
            </div>
            <div><label className="text-[11px] text-gray-400 block mb-2">Акс ва нақша</label>
              <div className="grid grid-cols-2 gap-2">
                <PhotoUploadBox label="Акси фасад" value={form.photoFacade||null} onChange={v=>ff("photoFacade")(v)}/>
                <PhotoUploadBox label="Нақшаи ошёна" value={form.photoFloorPlan||null} onChange={v=>ff("photoFloorPlan")(v)}/>
              </div>
            </div>
          </div>
          <div className="bg-blue-50 rounded-xl px-4 py-3 mt-4 text-[11px] text-blue-700">
            📋 Баъди клик ба «Идома» шумо шахматкаро дастӣ танзим мекунед — ҳар хона алоҳида: хонаҳо + майдон + нарх
          </div>
          <button onClick={handleCreate} style={{width:"100%",marginTop:16,padding:"12px 0",background:"linear-gradient(135deg,#065f46,#16a34a)",color:"#fff",borderRadius:16,fontSize:13,fontWeight:700,border:"none",cursor:"pointer",boxShadow:"0 4px 12px rgba(22,163,74,.3)"}}>
            Идома → Танзими шахматка
          </button>
        </div>

        {/* Existing projects */}
        <div className="bg-white border border-gray-100 rounded-2xl p-5">
          <div className="text-[13px] font-semibold mb-3">Лоиҳаҳои мавҷуда</div>
          {projects.map((p:any)=>{
            const pa=getApts(p.id);
            const s=pa.filter((a:any)=>a.status==="sold").length;
            const ta=pa.reduce((sum:number,a:any)=>sum+a.area,0);
            const sa=pa.filter((a:any)=>a.status==="sold").reduce((sum:number,a:any)=>sum+a.area,0);
            const hasCustom=p.aptLayout&&p.aptLayout.length>0;
            return(
              <div key={p.id} className="flex items-center gap-3 py-2.5 border-b border-gray-50 last:border-0">
                <span className="text-xl">{p.icon}</span>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <div className="text-[12px] font-semibold truncate">{p.name}</div>
                    {hasCustom&&<span className="text-[9px] px-1.5 py-0.5 rounded bg-blue-50 text-blue-700 flex-shrink-0">Дастӣ</span>}
                  </div>
                  <div className="text-[10px] text-gray-400">{pa.length} хона · {s} фурӯхта · {ta.toLocaleString()}м²</div>
                </div>
                <div className="flex gap-1 flex-shrink-0 flex-wrap">
                  <button onClick={()=>setEditProject(p)} className="text-[10px] px-2.5 py-1 rounded-lg border border-gray-200 text-gray-500 hover:border-gray-300">✏️</button>
                  <button onClick={()=>setManageProject(p)} className="text-[10px] px-2.5 py-1 rounded-lg border border-blue-200 text-blue-600 hover:bg-blue-50">🏢 Хонаҳо</button>
                  {isAdmin&&(
                    <button onClick={()=>{
                      const newName = window.prompt(`Номи лоиҳаи нав (нусха аз «${p.name}»):`, `${p.name} — нусха`);
                      if(!newName?.trim()) return;
                      addProject({
                        name: newName.trim(),
                        location: p.location,
                        floors: p.floors,
                        sections: p.sections,
                        blocks: p.blocks??1,
                        blockNames: p.blockNames,
                        icon: p.icon,
                        pricePerSqm: p.pricePerSqm,
                        description: p.description??'',
                        completionDate: p.completionDate??'',
                        aptLayout: p.aptLayout,
                        status: 'active',
                        photoFacade: null,
                        photoFloorPlan: null,
                      });
                    }} className="text-[10px] px-2.5 py-1 rounded-lg border border-purple-200 text-purple-600 hover:bg-purple-50" title="Нусхабардорӣ (танҳо сохтор, бидуни мизоҷон)">
                      📋 Нусха
                    </button>
                  )}
                  <button onClick={()=>(!p.status||p.status==="active")?archiveProject(p.id):restoreProject(p.id)}
                    className={`text-[10px] px-2.5 py-1 rounded-lg border ${(!p.status||p.status==="active")?"border-gray-200 text-gray-500 hover:border-amber-200 hover:text-amber-600":"border-green-200 text-green-700"}`}>
                    {(!p.status||p.status==="active")?"📦 Бойгонӣ":"✅ Барқарор"}
                  </button>
                  <button onClick={()=>{if(window.confirm(`«${p.name}» ва ҳамаи хонаҳои он ҳазф карда мешаванд. Давом медиҳем?`))deleteProject(p.id);}}
                    className="text-[10px] px-2.5 py-1 rounded-lg border border-red-200 text-red-500 hover:bg-red-50">🗑</button>
                </div>
              </div>
            );
          })}
        </div>
        {editProject&&<EditProjectModal project={editProject} store={store} onClose={()=>setEditProject(null)}/>}
        {manageProject&&<ManageApartmentsModal project={manageProject} store={store} onClose={()=>setManageProject(null)}/>}
      </div>

      {/* Preview */}
      <div className="bg-white border border-gray-100 rounded-2xl p-5 lg:sticky lg:top-20 self-start">
        <div className="text-[14px] font-semibold mb-1">Пешнамои шахматка</div>
        <div className="text-[11px] text-gray-400 mb-3">
          {form.name||"Лоиҳаи нав"} · {form.floors}о · {form.blocks} подъезд · {form.sections} хона/ошёна
        </div>
        <div className="bg-gray-50 rounded-xl p-3 overflow-x-auto">
          {Array.from({length:form.blocks},(_,bi)=>bi+1).map(b=>(
            <div key={b} className="mb-3">
              {form.blocks>1&&<div className="text-[10px] text-gray-400 font-medium mb-1">{form.blockNames?.[b-1]||`Блок ${b}`}</div>}
              {Array.from({length:Math.min(form.floors,8)},(_,fi)=>{
                const fl=Math.min(form.floors,8)-fi;
                return(
                  <div key={fl} className="flex gap-1 items-center mb-1">
                    <div className="text-[9px] text-gray-400 w-5 text-right">{fl}</div>
                    {Array.from({length:Math.min(form.sections,10)},(_,si)=>(
                      <div key={si} className="flex-1 h-6 rounded text-center flex items-center justify-center" style={{background:"#dcfce7",fontSize:8,color:"#15803d",fontWeight:600}}>
                        2х
                      </div>
                    ))}
                  </div>
                );
              })}
            </div>
          ))}
        </div>
        <div className="bg-gray-50 rounded-xl p-3 text-[12px] mt-3">
          <div className="font-semibold mb-2">Ҳисобкунии тахминӣ</div>
          {[
            ["Умумии хонаҳо", `${form.floors*form.sections*form.blocks} адад`],
            ["Нархи тахминӣ", `${Math.round(form.floors*form.sections*form.blocks*60*form.pricePerSqm).toLocaleString("ru")} TJS`],
          ].map(([k,v])=>(
            <div key={k} className="flex justify-between text-gray-600 mb-1">
              <span className="text-gray-400">{k}</span><span className="font-medium">{v}</span>
            </div>
          ))}
        </div>
        <div className="mt-4 text-[11px] text-gray-400 bg-blue-50 rounded-xl px-3 py-2">
          💡 Баъди клик «Идома» шумо ҳар хонаро дастӣ танзим мекунед
        </div>
      </div>
    </div>
  );
}

/* ── Passport Scanner ── */
function PassportScanner({onParsed}:{onParsed:(d:any)=>void}){
  const [open,setOpen]=React.useState(false);
  const [img,setImg]=React.useState<string|null>(null);
  const [busy,setBusy]=React.useState(false);
  const [msg,setMsg]=React.useState("");
  const fileRef=React.useRef<HTMLInputElement>(null);

  // Heuristic parser — tries to extract Tajik / Russian passport fields from raw text lines
  function parsePassportText(lines:string[]){
    const joined=lines.join(" ").toUpperCase();
    const result:any={};
    // Series + number: A 1234567 or A1234567 or АА 1234567
    const snm=joined.match(/\b([A-ZА-Я]{1,2})\s*(\d{7})\b/);
    if(snm) result.pass=snm[1]+" "+snm[2];
    // DOB: DD.MM.YYYY or DD/MM/YYYY
    const dob=joined.match(/\b(\d{2})[./](\d{2})[./](\d{4})\b/);
    if(dob) result.dob=`${dob[3]}-${dob[2]}-${dob[1]}`;
    // Name — look for surname + name line (all caps 2-3 words) — rough heuristic
    const nameLine=lines.find(l=>/^[А-ЯЁЪ\s-]{8,40}$/.test(l.trim())&&l.trim().split(/\s+/).length>=2);
    if(nameLine){
      const parts=nameLine.trim().split(/\s+/);
      result.name=parts.map((w:string)=>w.charAt(0)+w.slice(1).toLowerCase()).join(" ");
    }
    return result;
  }

  async function processImage(dataUrl:string){
    setBusy(true);setMsg("Паспорт хонда мешавад...");
    try{
      // We use browser-only canvas to enhance contrast, then call Tesseract if available
      // Fallback: show image + manual confirm
      const {data:{text}}=await (window as any).Tesseract.recognize(dataUrl,"rus+tgk",{logger:()=>{}});
      const lines=text.split("\n").map((l:string)=>l.trim()).filter(Boolean);
      const parsed=parsePassportText(lines);
      if(Object.keys(parsed).length){
        setMsg(`✓ Ёфт: ${Object.keys(parsed).join(", ")}`);
        onParsed(parsed);
        setTimeout(()=>{setOpen(false);setImg(null);setMsg("");},1200);
      } else {
        setMsg("Маълумот ёфт нашуд — дастӣ пур кунед");
      }
    } catch {
      // Tesseract not loaded or error — just show image for manual entry
      setMsg("Акс гирифта шуд — майдонҳоро дастӣ пур кунед");
    }
    setBusy(false);
  }

  function handleFile(e:React.ChangeEvent<HTMLInputElement>){
    const file=e.target.files?.[0];if(!file)return;
    const reader=new FileReader();
    reader.onload=ev=>{
      const dataUrl=ev.target?.result as string;
      setImg(dataUrl);
      processImage(dataUrl);
    };
    reader.readAsDataURL(file);
    e.target.value="";
  }

  if(!open) return(
    <button type="button" onClick={()=>setOpen(true)}
      style={{display:"inline-flex",alignItems:"center",gap:5,padding:"4px 10px",borderRadius:20,background:"linear-gradient(135deg,#2563eb,#1d4ed8)",color:"#fff",border:"none",fontSize:10,fontWeight:700,cursor:"pointer",boxShadow:"0 2px 8px rgba(37,99,235,.35)",letterSpacing:.3}}>
      📷 Скан паспорт
    </button>
  );

  return(
    <div style={{position:"fixed",inset:0,zIndex:1000,background:"rgba(0,0,0,.6)",backdropFilter:"blur(6px)",display:"flex",alignItems:"center",justifyContent:"center",padding:16}}>
      <div style={{background:"#fff",borderRadius:20,width:"100%",maxWidth:420,overflow:"hidden",boxShadow:"0 24px 80px rgba(0,0,0,.3)"}}>
        {/* Header */}
        <div style={{padding:"16px 20px 14px",borderBottom:"1px solid #f1f5f9",display:"flex",alignItems:"center",justifyContent:"space-between"}}>
          <div>
            <div style={{fontSize:14,fontWeight:800,color:"#0f172a"}}>📷 Скани паспорт</div>
            <div style={{fontSize:11,color:"#94a3b8",marginTop:2}}>Акс гиред ё файл бор кунед — майдонҳо худкор пур мешаванд</div>
          </div>
          <button onClick={()=>{setOpen(false);setImg(null);setMsg("");}} style={{width:28,height:28,borderRadius:8,background:"#f8fafc",border:"1px solid #e2e8f0",cursor:"pointer",fontSize:16,display:"flex",alignItems:"center",justifyContent:"center"}}>✕</button>
        </div>
        <div style={{padding:20}}>
          {/* Camera / Gallery buttons */}
          <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:10,marginBottom:14}}>
            <label style={{display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center",gap:6,padding:"16px 8px",background:"linear-gradient(135deg,rgba(37,99,235,.06),rgba(37,99,235,.1))",border:"1.5px dashed rgba(37,99,235,.35)",borderRadius:14,cursor:"pointer",transition:"all .2s"}}>
              <span style={{fontSize:24}}>📷</span>
              <span style={{fontSize:11,fontWeight:700,color:"#2563eb"}}>Камера</span>
              <span style={{fontSize:9,color:"#94a3b8",textAlign:"center"}}>Паспортро акс гиред</span>
              <input type="file" accept="image/*" capture="environment" className="hidden" onChange={handleFile}/>
            </label>
            <label style={{display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center",gap:6,padding:"16px 8px",background:"linear-gradient(135deg,rgba(139,92,246,.06),rgba(139,92,246,.1))",border:"1.5px dashed rgba(139,92,246,.35)",borderRadius:14,cursor:"pointer",transition:"all .2s"}}>
              <span style={{fontSize:24}}>🖼️</span>
              <span style={{fontSize:11,fontWeight:700,color:"#7c3aed"}}>Галерея</span>
              <span style={{fontSize:9,color:"#94a3b8",textAlign:"center"}}>Аз телефон интихоб кунед</span>
              <input type="file" accept="image/*" className="hidden" onChange={handleFile}/>
            </label>
          </div>
          {/* Preview */}
          {img&&(
            <div style={{borderRadius:12,overflow:"hidden",marginBottom:12,border:"1px solid #e2e8f0",position:"relative"}}>
              <img src={img} style={{width:"100%",maxHeight:220,objectFit:"contain",background:"#f8fafc",display:"block"}}/>
              {busy&&(
                <div style={{position:"absolute",inset:0,background:"rgba(255,255,255,.85)",display:"flex",alignItems:"center",justifyContent:"center",flexDirection:"column",gap:8}}>
                  <div style={{width:28,height:28,border:"3px solid rgba(37,99,235,.2)",borderTopColor:"#2563eb",borderRadius:"50%",animation:"spin .7s linear infinite"}}/>
                  <span style={{fontSize:11,color:"#2563eb",fontWeight:600}}>Хонда мешавад...</span>
                </div>
              )}
            </div>
          )}
          {/* Status message */}
          {msg&&(
            <div style={{padding:"8px 12px",borderRadius:10,background:msg.startsWith("✓")?"#f0fdf4":"#eff6ff",border:`1px solid ${msg.startsWith("✓")?"#bbf7d0":"#bfdbfe"}`,fontSize:11,color:msg.startsWith("✓")?"#16a34a":"#1d4ed8",marginBottom:12}}>
              {msg}
            </div>
          )}
          {/* Manual entry hint */}
          <div style={{fontSize:10,color:"#94a3b8",textAlign:"center",lineHeight:1.5}}>
            💡 Барои беҳтар кор кардан: паспортро дар рӯшноии хуб акс гиред.<br/>
            Агар автоматӣ пур нашуд — майдонҳоро дастӣ пур кунед.
          </div>
        </div>
      </div>
    </div>
  );
}

/* ── Photo Upload Box ── */
function PhotoUploadBox({label,value,onChange}:{label:string;value:string|null;onChange:(v:string|null)=>void}) {
  const handleFile=(e:React.ChangeEvent<HTMLInputElement>)=>{
    const file=e.target.files?.[0];
    if(!file)return;
    if(file.size>15*1024*1024){alert("Файл аз 15MB зиёд аст");return;}
    const img=new Image();
    const url=URL.createObjectURL(file);
    img.onload=()=>{
      const MAX=1024;
      const canvas=document.createElement("canvas");
      const ratio=Math.min(MAX/img.width,MAX/img.height,1);
      canvas.width=Math.round(img.width*ratio);
      canvas.height=Math.round(img.height*ratio);
      const ctx=canvas.getContext("2d")!;
      ctx.drawImage(img,0,0,canvas.width,canvas.height);
      const compressed=canvas.toDataURL("image/jpeg",0.75);
      onChange(compressed);
      URL.revokeObjectURL(url);
    };
    img.onerror=()=>{ alert("Акс боркунӣ хато дод"); URL.revokeObjectURL(url); };
    img.src=url;
  };
  return(
    <label className="cursor-pointer block">
      <div className={`border-2 border-dashed rounded-xl overflow-hidden transition-colors ${value?"border-gray-200":"border-gray-200 hover:border-gray-300"}`} style={{height:90}}>
        {value?(
          <div className="relative w-full h-full">
            <img src={value} className="w-full h-full object-cover"/>
            <button onClick={e=>{e.preventDefault();onChange(null);}}
              className="absolute top-1 right-1 w-5 h-5 bg-red-500 text-white rounded-full text-[10px] flex items-center justify-center hover:bg-red-600">✕</button>
          </div>
        ):(
          <div className="flex flex-col items-center justify-center h-full gap-1">
            <div className="text-lg">📷</div>
            <div className="text-[10px] text-gray-400 text-center px-2">{label}</div>
          </div>
        )}
      </div>
      <input type="file" accept="image/*" className="hidden" onChange={handleFile}/>
    </label>
  );
}

/* ── Edit Project Modal ── */
function EditProjectModal({project,store,onClose}:{project:any;store:any;onClose:()=>void}) {
  const {updateProject}=store;
  const [form,setForm]=useState<any>({...project});
  const ff=(k:string)=>(v:any)=>setForm((p:any)=>({...p,[k]:v}));
  const save=()=>{
    if(!form.name.trim())return;
    updateProject(project.id,form);
    onClose();
  };
  const inp="w-full px-3 py-2 border border-gray-100 rounded-xl text-[12px]";
  const icons=["🏢","🏗","🏠","🏙","🌆","🏛","🏬","🏨","🏰","🌇","🏯","🗼"];
  return(
    <div className="fixed inset-0 bg-black/30 z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl w-full max-w-md overflow-hidden" style={{maxHeight:"90vh",overflowY:"auto"}}>
        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100 sticky top-0 bg-white">
          <span className="text-[14px] font-semibold">Таҳрири лоиҳа — {project.name}</span>
          <button onClick={onClose} className="text-gray-400 w-7 h-7 flex items-center justify-center rounded-lg hover:bg-gray-100">✕</button>
        </div>
        <div className="p-5 space-y-3">
          <div><label className="text-[11px] text-gray-400 block mb-1">Номи лоиҳа</label><input className={inp} value={form.name} onChange={e=>ff("name")(e.target.value)}/></div>
          <div><label className="text-[11px] text-gray-400 block mb-1">Ҷойгиршавӣ</label><input className={inp} value={form.location||""} onChange={e=>ff("location")(e.target.value)}/></div>
          <div><label className="text-[11px] text-gray-400 block mb-1">Тавсиф</label><textarea className={`${inp} resize-none h-16`} value={form.description||""} onChange={e=>ff("description")(e.target.value)}/></div>
          <div className="grid grid-cols-2 gap-2">
            <div><label className="text-[11px] text-gray-400 block mb-1">Нарх/м² (TJS)</label><input type="number" className={inp} value={form.pricePerSqm} onChange={e=>ff("pricePerSqm")(+e.target.value)}/></div>
            <div><label className="text-[11px] text-gray-400 block mb-1">Санаи таҳвил</label><input type="date" className={inp} value={form.completionDate||""} onChange={e=>ff("completionDate")(e.target.value)}/></div>
          </div>
          <div><label className="text-[11px] text-gray-400 block mb-2">Нишона</label>
            <div className="grid grid-cols-6 gap-1.5">{icons.map(ic=><button key={ic} onClick={()=>ff("icon")(ic)} className={`w-9 h-9 rounded-lg border text-xl flex items-center justify-center ${form.icon===ic?"border-[#1a1a1a] bg-gray-100":"border-gray-100"}`}>{ic}</button>)}</div>
          </div>
          <div>
            <label className="text-[11px] text-gray-400 block mb-2">Акс ва нақша</label>
            <div className="grid grid-cols-2 gap-2">
              <PhotoUploadBox label="Акси фасад" value={form.photoFacade||null} onChange={v=>ff("photoFacade")(v)}/>
              <PhotoUploadBox label="Нақшаи ошёна" value={form.photoFloorPlan||null} onChange={v=>ff("photoFloorPlan")(v)}/>
            </div>
          </div>
          {/* ── Contract settings ── */}
          <div style={{borderTop:"1px solid #f1f5f9",paddingTop:14,marginTop:4}}>
            <div style={{fontSize:11,fontWeight:700,color:"#374151",marginBottom:10}}>📋 Танзими шартнома</div>
            <div className="space-y-3">
              <div><label className="text-[11px] text-gray-400 block mb-1">Намояндаи ширкат (имзогузор)</label>
                <input className={inp} value={form.repName||""} onChange={e=>ff("repName")(e.target.value)} placeholder={`${project.repName||"Директор"}`}/>
              </div>
              <div><label className="text-[11px] text-gray-400 block mb-1">Ҷарима барои таъхир (% дар як рӯз)</label>
                <div style={{display:"flex",alignItems:"center",gap:8}}>
                  <input type="number" step="0.01" min="0" max="5" className={inp} style={{maxWidth:120}}
                    value={form.penaltyRate??0.1} onChange={e=>ff("penaltyRate")(+e.target.value)}/>
                  <span style={{fontSize:11,color:"#94a3b8"}}>% (ба ҷои стандарт 0.1%)</span>
                </div>
              </div>
              <div><label className="text-[11px] text-gray-400 block mb-1">Иловагии шартнома (банд, шарт)</label>
                <textarea className={`${inp} resize-none`} rows={3}
                  value={form.contractNotes||""} onChange={e=>ff("contractNotes")(e.target.value)}
                  placeholder="Масалан: Ҳар гуна тағйирот ба таркиб ё нақша бояд бо тарафайн тасдиқ шавад..."/>
                <div style={{fontSize:9,color:"#94a3b8",marginTop:2}}>Ин матн ба шартнома пеш аз имзо илова мешавад</div>
              </div>
            </div>
          </div>
        </div>
        <div className="px-5 pb-5 flex gap-2">
          <button onClick={onClose} className="flex-1 py-2 border border-gray-200 rounded-xl text-[12px]">Бекор</button>
          <button onClick={save} className="flex-1 py-2 bg-[#1a1a1a] text-white rounded-xl text-[12px] font-medium hover:bg-gray-800">Сабт кардан</button>
        </div>
      </div>
    </div>
  );
}

/* ══ Manage Apartments Modal ══ */
function ManageApartmentsModal({project,store,onClose}:{project:any;store:any;onClose:()=>void}) {
  const {getApts,updateApt,removeApt,addApt}=store;
  const [tab,setTab]=useState<"list"|"add">("list");
  const [editId,setEditId]=useState<string|null>(null);
  const [search,setSearch]=useState("");
  const [filterFloor,setFilterFloor]=useState(0);
  const [filterBlock,setFilterBlock]=useState(0);
  const [editForm,setEditForm]=useState<any>(null);
  const [addForm,setAddForm]=useState({floor:1,block:1,section:1,rooms:2,area:60,pricePerSqm:project.pricePerSqm,status:"free"});

  const apts = getApts(project.id);
  const filtered = apts.filter((a:any)=>{
    if(search && !String(a.number).includes(search) && !a.client?.toLowerCase().includes(search.toLowerCase())) return false;
    if(filterFloor && a.floor!==filterFloor) return false;
    if(filterBlock && a.block!==filterBlock) return false;
    return true;
  });
  const blocks = [...new Set(apts.map((a:any)=>a.block))].sort();
  const floors = [...new Set(apts.map((a:any)=>a.floor))].sort((a:any,b:any)=>b-a);
  const inp="w-full px-3 py-2 border border-gray-100 rounded-xl text-[12px]";
  const ROOMS_COLORS:Record<number,string>={1:"#bfdbfe",2:"#bbf7d0",3:"#fde68a",4:"#fca5a5",5:"#e9d5ff"};

  const startEdit=(a:any)=>{setEditId(a.id);setEditForm({rooms:a.rooms||2,area:a.area,pricePerSqm:a.pricePerSqm,floor:a.floor,block:a.block||1,section:a.section,status:a.status});};
  const saveEdit=()=>{if(editId&&editForm){updateApt(editId,editForm);setEditId(null);}};

  return (
    <div className="fixed inset-0 bg-black/30 z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl w-full max-w-4xl overflow-hidden flex flex-col" style={{maxHeight:"90vh"}}>
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100 flex-shrink-0">
          <div>
            <span className="text-[15px] font-semibold">{project.icon} {project.name}</span>
            <span className="text-[12px] text-gray-400 ml-2">{apts.length} хона · {project.floors} ошёна</span>
          </div>
          <button onClick={onClose} className="text-gray-400 w-7 h-7 flex items-center justify-center rounded-lg hover:bg-gray-100">✕</button>
        </div>

        {/* Tabs */}
        <div className="flex gap-1 px-5 py-2 border-b border-gray-50 flex-shrink-0">
          {[["list","Рӯйхати хонаҳо"],["add","+ Хонаи нав"]].map(([k,l])=>(
            <button key={k} onClick={()=>setTab(k as any)}
              className={`text-[12px] px-4 py-1.5 rounded-lg transition-all ${tab===k?"bg-[#1a1a1a] text-white":"text-gray-500 hover:bg-gray-50"}`}>{l}</button>
          ))}
        </div>

        {/* LIST */}
        {tab==="list"&&(
          <div className="flex flex-col flex-1 overflow-hidden">
            {/* Filters */}
            <div className="flex gap-2 px-5 py-3 border-b border-gray-50 flex-shrink-0 flex-wrap">
              <input placeholder="Рақам ё ном..." className="px-3 py-1.5 border border-gray-100 rounded-xl text-[12px] w-36"
                value={search} onChange={e=>setSearch(e.target.value)}/>
              {blocks.length>1&&<select className="px-3 py-1.5 border border-gray-100 rounded-xl text-[12px]" value={filterBlock} onChange={e=>setFilterBlock(+e.target.value)}>
                <option value={0}>Ҳамаи блокҳо</option>
                {blocks.map((b:any)=><option key={b} value={b}>Блок {project.blockNames?.[b-1]||b}</option>)}
              </select>}
              <select className="px-3 py-1.5 border border-gray-100 rounded-xl text-[12px]" value={filterFloor} onChange={e=>setFilterFloor(+e.target.value)}>
                <option value={0}>Ҳамаи ошёнаҳо</option>
                {floors.map((f:any)=><option key={f} value={f}>{f}-ошёна</option>)}
              </select>
              <span className="text-[11px] text-gray-400 self-center">{filtered.length} натиҷа</span>
            </div>
            {/* Table */}
            <div className="overflow-y-auto flex-1">
              <table className="w-full text-[12px]">
                <thead className="sticky top-0 bg-white">
                  <tr className="border-b border-gray-100">
                    {["Рақам","Ошёна","Блок","Хонаҳо","Майдон","Нарх/м²","Ҳолат","Мизоҷ","Амал"].map(h=>(
                      <th key={h} className="text-left py-2.5 px-3 text-gray-400 font-medium whitespace-nowrap text-[11px]">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((a:any)=>(
                    <tr key={a.id} className="border-b border-gray-50 hover:bg-gray-50">
                      {editId===a.id?(
                        <td colSpan={9} className="py-2 px-3">
                          <div className="flex gap-2 items-center flex-wrap bg-blue-50 rounded-xl px-3 py-2">
                            <span className="text-[11px] font-medium text-blue-700">Кв.{a.number} таҳрир:</span>
                            <select className="px-2 py-1 border border-blue-200 rounded-lg text-[11px] bg-white" value={editForm.rooms} onChange={e=>setEditForm((f:any)=>({...f,rooms:+e.target.value}))}>
                              {[1,2,3,4,5].map(r=><option key={r} value={r}>{r}х</option>)}
                            </select>
                            <div className="flex items-center gap-1"><span className="text-[11px] text-blue-600">м²:</span>
                              <input type="number" className="w-16 px-2 py-1 border border-blue-200 rounded-lg text-[11px] bg-white" value={editForm.area} onChange={e=>setEditForm((f:any)=>({...f,area:+e.target.value}))}/></div>
                            <div className="flex items-center gap-1"><span className="text-[11px] text-blue-600">Нарх/м²:</span>
                              <input type="number" className="w-24 px-2 py-1 border border-blue-200 rounded-lg text-[11px] bg-white" value={editForm.pricePerSqm} onChange={e=>setEditForm((f:any)=>({...f,pricePerSqm:+e.target.value}))}/></div>
                            <select className="px-2 py-1 border border-blue-200 rounded-lg text-[11px] bg-white" value={editForm.status} onChange={e=>setEditForm((f:any)=>({...f,status:e.target.value}))}>
                              {["free","res","sold"].map(s=><option key={s} value={s}>{s==="free"?"Холӣ":s==="res"?"Брон":"Фурӯхта"}</option>)}
                            </select>
                            <button onClick={saveEdit} className="px-3 py-1 bg-blue-600 text-white rounded-lg text-[11px] font-medium">Сабт</button>
                            <button onClick={()=>setEditId(null)} className="px-2 py-1 border border-blue-200 text-blue-600 rounded-lg text-[11px]">✕</button>
                          </div>
                        </td>
                      ):(
                        <>
                          <td className="py-2 px-3 font-semibold">{a.number}</td>
                          <td className="py-2 px-3 text-gray-500">{a.floor}</td>
                          <td className="py-2 px-3 text-gray-500">{project.blocks>1?(project.blockNames?.[a.block-1]||a.block):"—"}</td>
                          <td className="py-2 px-3">
                            <span className="px-2 py-0.5 rounded text-[10px] font-bold" style={{background:ROOMS_COLORS[a.rooms||2]||"#f0f0f0"}}>
                              {a.rooms||2}х
                            </span>
                          </td>
                          <td className="py-2 px-3">{a.area} м²</td>
                          <td className="py-2 px-3">{a.pricePerSqm.toLocaleString()}</td>
                          <td className="py-2 px-3">
                            <span className={`text-[10px] px-2 py-0.5 rounded-full font-medium badge-${a.status}`}>
                              {a.status==="free"?"Холӣ":a.status==="res"?"Брон":"Фурӯхта"}
                            </span>
                          </td>
                          <td className="py-2 px-3 text-gray-500 max-w-[100px] truncate">{a.client||"—"}</td>
                          <td className="py-2 px-3">
                            <div className="flex gap-1">
                              {a.status==="free"&&<button onClick={()=>startEdit(a)} className="w-6 h-6 rounded border border-gray-200 flex items-center justify-center text-[10px] hover:border-gray-300">✏️</button>}
                              {a.status==="free"&&<button onClick={()=>{if(window.confirm(`Кв.${a.number} ҳазф карда мешавад?`))removeApt(a.id,project.id);}} className="w-6 h-6 rounded border border-red-100 flex items-center justify-center text-[10px] hover:bg-red-50">🗑</button>}
                              {a.status!=="free"&&<span className="text-[10px] text-gray-300">—</span>}
                            </div>
                          </td>
                        </>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="px-5 py-2 border-t border-gray-50 text-[10px] text-gray-400 flex-shrink-0">
              ⚠️ Танҳо хонаҳои «Холӣ» -ро таҳрир/ҳазф кардан мумкин аст. Хонаҳои фурӯхташуда маҳфуз аст.
            </div>
          </div>
        )}

        {/* ADD */}
        {tab==="add"&&(
          <div className="p-5 overflow-y-auto flex-1">
            <div className="max-w-sm">
              <div className="text-[13px] font-semibold mb-4">Хонаи нав илова кардан</div>
              <div className="space-y-2.5">
                <div className="grid grid-cols-3 gap-2">
                  <div><label className="text-[11px] text-gray-400 block mb-1">Ошёна</label>
                    <input type="number" min="1" max={project.floors} className={inp} value={addForm.floor} onChange={e=>setAddForm(f=>({...f,floor:+e.target.value}))}/></div>
                  {project.blocks>1&&<div><label className="text-[11px] text-gray-400 block mb-1">Блок</label>
                    <select className={inp} value={addForm.block} onChange={e=>setAddForm(f=>({...f,block:+e.target.value}))}>
                      {Array.from({length:project.blocks},(_,i)=>i+1).map(b=><option key={b} value={b}>{project.blockNames?.[b-1]||`Блок ${b}`}</option>)}
                    </select></div>}
                  <div><label className="text-[11px] text-gray-400 block mb-1">Бахш №</label>
                    <input type="number" min="1" className={inp} value={addForm.section} onChange={e=>setAddForm(f=>({...f,section:+e.target.value}))}/></div>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div><label className="text-[11px] text-gray-400 block mb-1">Хонаҳо</label>
                    <select className={inp} value={addForm.rooms} onChange={e=>setAddForm(f=>({...f,rooms:+e.target.value}))}>
                      {[1,2,3,4,5].map(r=><option key={r} value={r}>{r}-хона</option>)}
                    </select></div>
                  <div><label className="text-[11px] text-gray-400 block mb-1">Майдон м²</label>
                    <input type="number" className={inp} value={addForm.area} onChange={e=>setAddForm(f=>({...f,area:+e.target.value}))}/></div>
                </div>
                <div><label className="text-[11px] text-gray-400 block mb-1">Нарх/м² (TJS)</label>
                  <input type="number" className={inp} value={addForm.pricePerSqm} onChange={e=>setAddForm(f=>({...f,pricePerSqm:+e.target.value}))}/></div>
                <div className="bg-gray-50 rounded-xl px-3 py-2 text-[12px]">
                  <span className="text-gray-500">Умумии нарх: </span>
                  <span className="font-semibold">{(addForm.area*addForm.pricePerSqm).toLocaleString()} TJS</span>
                </div>
                <button onClick={()=>{
                  addApt({projectId:project.id,number:Math.max(0,...apts.map((a:any)=>a.number))+1,...addForm,contractCurrency:"TJS",previousOwners:[]});
                  setAddForm({floor:1,block:1,section:1,rooms:2,area:60,pricePerSqm:project.pricePerSqm,status:"free"});
                  setTab("list");
                }} style={{width:"100%",padding:"10px 0",background:"linear-gradient(135deg,#065f46,#16a34a)",color:"#fff",borderRadius:12,fontSize:12,fontWeight:700,border:"none",cursor:"pointer",boxShadow:"0 3px 10px rgba(22,163,74,.25)"}}>
                  + Илова кардан
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

/* ── Payment List with edit ── */
function PaymentList({pays,canEdit,isAdmin,onShowReceipt,editPayment,deletePayment,aptId}:any) {
  const [editId,setEditId] = useState<number|null>(null);
  const [editForm,setEditForm] = useState<any>(null);

  const startEdit = (p:any) => {
    setEditId(p.id);
    setEditForm({label:p.label,date:p.date,sumTJS:p.sumTJS,method:p.method});
  };
  const saveEdit = () => {
    if (editPayment) editPayment(aptId, editId, editForm);
    setEditId(null);
  };

  return (
    <div className="flex flex-col gap-2 mb-4">
      {pays.map((p:any)=>(
        <div key={p.id} className={`rounded-xl border transition-colors ${editId===p.id?"border-blue-200 bg-blue-50":"border-transparent bg-gray-50"}`}>
          {editId===p.id&&editForm?(
            <div className="p-3">
              <div className="text-[11px] font-medium text-blue-700 mb-2">Таҳрири пардохт #{p.id}</div>
              <div className="grid grid-cols-2 gap-2 mb-2">
                <div><label className="text-[10px] text-gray-400 block mb-0.5">Сарлавҳа</label>
                  <input className="w-full px-2 py-1 border border-blue-200 rounded-lg text-[11px] bg-white" value={editForm.label} onChange={e=>setEditForm((f:any)=>({...f,label:e.target.value}))}/></div>
                <div><label className="text-[10px] text-gray-400 block mb-0.5">Сана</label>
                  <input type="date" className="w-full px-2 py-1 border border-blue-200 rounded-lg text-[11px] bg-white" value={editForm.date} onChange={e=>setEditForm((f:any)=>({...f,date:e.target.value}))}/></div>
              </div>
              <div className="grid grid-cols-2 gap-2 mb-2">
                <div><label className="text-[10px] text-gray-400 block mb-0.5">Маблағ (TJS)</label>
                  <input type="number" className="w-full px-2 py-1 border border-blue-200 rounded-lg text-[11px] bg-white" value={editForm.sumTJS} onChange={e=>setEditForm((f:any)=>({...f,sumTJS:+e.target.value}))}/></div>
                <div><label className="text-[10px] text-gray-400 block mb-0.5">Усул</label>
                  <select className="w-full px-2 py-1 border border-blue-200 rounded-lg text-[11px] bg-white" value={editForm.method} onChange={e=>setEditForm((f:any)=>({...f,method:e.target.value}))}>
                    <option>Ғайринақдӣ</option><option>Нақдӣ</option>
                  </select></div>
              </div>
              <div className="flex gap-2">
                <button onClick={saveEdit} className="flex-1 py-1.5 bg-blue-600 text-white rounded-lg text-[11px] font-medium">✓ Сабт</button>
                <button onClick={()=>setEditId(null)} className="px-3 py-1.5 border border-blue-200 text-blue-600 rounded-lg text-[11px]">Бекор</button>
              </div>
            </div>
          ):(
            <div className="flex items-center gap-3 px-3 py-2.5">
              <div className="w-6 h-6 rounded-full bg-green-100 text-green-700 flex items-center justify-center text-[10px] font-bold flex-shrink-0">{p.id}</div>
              <div className="flex-1 min-w-0">
                <div className="text-[12px] font-medium">{p.label}</div>
                <div className="text-[11px] text-gray-400 truncate">{p.date} · {p.method}</div>
              </div>
              <div className="text-[13px] font-semibold whitespace-nowrap">{p.sumTJS.toLocaleString()} TJS</div>
              <div className="flex gap-1 flex-shrink-0">
                <button onClick={()=>onShowReceipt(p.id)} className="w-7 h-7 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center text-[10px] hover:bg-blue-100">▤</button>
                {isAdmin&&(
                  <>
                    <button onClick={()=>startEdit(p)} className="w-7 h-7 rounded-lg bg-gray-100 text-gray-600 flex items-center justify-center text-[10px] hover:bg-gray-200">✏️</button>
                    <button onClick={()=>{ if(window.confirm("Пардохти №"+p.id+" ҳазф карда мешавад?")) deletePayment&&deletePayment(aptId,p.id); }}
                      className="w-7 h-7 rounded-lg bg-red-50 text-red-500 flex items-center justify-center text-[10px] hover:bg-red-100">🗑</button>
                  </>
                )}
              </div>
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

/* ── Inline Payment Editor ── */
function EditPaymentInline({pay,apt,editPayment}:any) {
  const [open,setOpen]=useState(false);
  // Normalize date to YYYY-MM-DD for input
  const normalizeDate=(d:string)=>{
    if(!d) return new Date().toISOString().slice(0,10);
    if(/^\d{4}-\d{2}-\d{2}$/.test(d)) return d;
    // Try locale format "9 апр. 2026" or "09.04.2026"
    const parsed = new Date(d);
    if(!isNaN(parsed.getTime())) return parsed.toISOString().slice(0,10);
    return new Date().toISOString().slice(0,10);
  };
  const [form,setForm]=useState({label:pay.label,date:normalizeDate(pay.date),sumTJS:pay.sumTJS,method:pay.method||"Ғайринақдӣ"});
  const save=()=>{ if(editPayment)editPayment(apt.id,pay.id,form); setOpen(false); };
  if(!open) return (
    <button onClick={()=>setOpen(true)} className="w-7 h-7 rounded-lg bg-gray-100 text-gray-500 flex items-center justify-center text-[11px] hover:bg-gray-200" title="Таҳрир">✏️</button>
  );
  return (
    <div className="fixed inset-0 bg-black/30 z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl w-full max-w-xs shadow-xl p-5">
        <div className="flex items-center justify-between mb-4">
          <span className="text-[14px] font-semibold">Таҳрири пардохт #{pay.id}</span>
          <button onClick={()=>setOpen(false)} className="text-gray-400">✕</button>
        </div>
        <div className="space-y-3">
          <div><label className="text-[11px] text-gray-400 block mb-1">Сарлавҳа</label>
            <input className="w-full px-3 py-2 border border-gray-100 rounded-xl text-[12px]"
              value={form.label} onChange={e=>setForm(f=>({...f,label:e.target.value}))}/></div>
          <div><label className="text-[11px] text-gray-400 block mb-1">Сана</label>
            <input type="date" className="w-full px-3 py-2 border border-gray-100 rounded-xl text-[12px]"
              value={form.date}
              onChange={e=>setForm(f=>({...f,date:e.target.value}))}/></div>
          <div><label className="text-[11px] text-gray-400 block mb-1">Маблағ (TJS)</label>
            <input type="number" className="w-full px-3 py-2 border border-gray-100 rounded-xl text-[12px]"
              value={form.sumTJS} onChange={e=>setForm(f=>({...f,sumTJS:+e.target.value}))}/></div>
          <div><label className="text-[11px] text-gray-400 block mb-1">Усули пардохт</label>
            <select className="w-full px-3 py-2 border border-gray-100 rounded-xl text-[12px]"
              value={form.method} onChange={e=>setForm(f=>({...f,method:e.target.value}))}>
              <option>Ғайринақдӣ</option><option>Нақдӣ</option>
            </select></div>
        </div>
        <div className="flex gap-2 mt-4">
          <button onClick={()=>setOpen(false)} className="flex-1 py-2 border border-gray-200 rounded-xl text-[12px]">Бекор</button>
          <button onClick={save} className="flex-1 py-2 bg-[#1a1a1a] text-white rounded-xl text-[12px] font-semibold">✓ Сабт</button>
        </div>
      </div>
    </div>
  );
}
