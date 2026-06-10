"use client";
import { useState, useEffect, useRef } from "react";
import Navbar from "@/components/layout/Navbar";
import { useStore } from "@/lib/store";
import { useAuthStore } from "@/lib/authStore";
import { useLangStore } from "@/lib/langStore";
import { t as tr } from "@/lib/i18n";
import { exportToExcel } from "@/lib/exportExcel";
import { exportToPDF } from "@/lib/exportPdf";
import ExportButtons from "@/components/ExportButtons";
import { today } from "@/lib/utils";
import type { StockCategory } from "@/types";

const fmtM = (n:number) => { if(n>=1e6)return(n/1e6).toFixed(2)+" М TJS";if(n>=1000)return(n/1000).toFixed(1)+" К TJS";return n.toLocaleString("ru")+" TJS"; };

// ── Count-up animation helpers (mirrors CRM/Finance/Production) ──
function useWhCntUp(target:number, active:boolean, dur=900){
  const [v,setV]=useState(0);
  const raf=useRef<number>();
  useEffect(()=>{
    if(!active){ setV(0); return; }
    const start=performance.now();
    const tick=(now:number)=>{
      const p=Math.min((now-start)/dur,1);
      const eased=1-Math.pow(1-p,3);
      setV(target*eased);
      if(p<1) raf.current=requestAnimationFrame(tick);
    };
    raf.current=requestAnimationFrame(tick);
    return ()=>{ if(raf.current) cancelAnimationFrame(raf.current); };
  },[target,active,dur]);
  return v;
}
function WhAnimNum({value,active,fmt}:{value:number,active:boolean,fmt:(n:number)=>string}){
  const v=useWhCntUp(value,active);
  return <span style={{opacity:active?1:0,animation:active?"crm-num-in .5s ease both":"none",display:"inline-block"}}>{fmt(v)}</span>;
}

// ── CATEGORY CONFIG ──────────────────────────────────────────
const CATS: { key:StockCategory|"all"; tj:string; icon:string; color:string; bg:string }[] = [
  { key:"all",          tj:"Ҳамаи молҳо",           icon:"📦", color:"#64748b", bg:"#f1f5f9" },
  { key:"concrete_raw", tj:"Ашёи хоми бетон",        icon:"🏔", color:"#d97706", bg:"#fef3c7" },
  { key:"windows",      tj:"Тирезаҳои ПВХ",          icon:"🪟", color:"#2563eb", bg:"#dbeafe" },
  { key:"metal",        tj:"Металл ва арматура",      icon:"🔩", color:"#059669", bg:"#d1fae5" },
  { key:"wood",         tj:"Чӯб ва тахта",           icon:"🪵", color:"#92400e", bg:"#fef9c3" },
  { key:"construction", tj:"Маводи сохтмонӣ",         icon:"🧱", color:"#7c3aed", bg:"#ede9fe" },
  { key:"finish",       tj:"Маводи таъмирӣ",         icon:"🎨", color:"#0891b2", bg:"#cffafe" },
  { key:"electrical",   tj:"Барқ ва кабел",           icon:"⚡", color:"#d946ef", bg:"#fae8ff" },
  { key:"plumbing",     tj:"Лӯла ва сантехника",     icon:"🔧", color:"#0284c7", bg:"#e0f2fe" },
  { key:"equipment",    tj:"Таҷҳизот ва асбоб",      icon:"⚙️", color:"#475569", bg:"#f8fafc" },
  { key:"other",        tj:"Дигар молҳо",             icon:"📋", color:"#6b7280", bg:"#f9fafb" },
];
const CAT = Object.fromEntries(CATS.map(c=>([c.key,c])));

export default function WarehousePage() {
  const [activeCat, setActiveCat]   = useState<string>("all");
  const [catOpen, setCatOpen]       = useState(false);
  const catDropRef = useRef<HTMLDivElement>(null);
  useEffect(()=>{
    const onClick=(e:MouseEvent)=>{ if(catDropRef.current && !catDropRef.current.contains(e.target as Node)) setCatOpen(false); };
    document.addEventListener("mousedown",onClick);
    return ()=>document.removeEventListener("mousedown",onClick);
  },[]);
  const [tab, setTab]               = useState("stock");
  const [search, setSearch]         = useState("");
  const [showAdd, setShowAdd]       = useState(false);
  const [editItem, setEditItem]     = useState<any>(null);
  const [showIn, setShowIn]         = useState<string|null>(null);
  const [showOut, setShowOut]       = useState<string|null>(null);
  const [showReceipt, setShowReceipt] = useState<any>(null);
  const [kpiActive, setKpiActive]   = useState(false);
  useEffect(()=>{ const t=setTimeout(()=>setKpiActive(true),150); return ()=>clearTimeout(t); },[]);
  const [mounted, setMounted]       = useState(false);

  useEffect(()=>{ useStore.persist.rehydrate();
    setMounted(true); useAuthStore.persist.rehydrate(); },[]);

  const { stock, stockMovements, suppliers, projects,
          addStockIn, addStockOut, addStockItem, updateStockItem, deleteStockItem,
          addSupplier, updateSupplier, deleteSupplier } = useStore();
  const { currentUser, hasAccess , isLoggedIn } = useAuthStore();
  const { lang } = useLangStore();
  if (!mounted) return null;
  if (!isLoggedIn) { return null; }

  const canEdit = hasAccess("warehouse","edit");
  const isAdmin = hasAccess("warehouse","admin");

  const filtered = stock.filter(s => {
    if (activeCat!=="all" && s.category!==activeCat) return false;
    if (search && !s.name.toLowerCase().includes(search.toLowerCase())) return false;
    return true;
  });

  const totalValue    = stock.reduce((a,s)=>a+s.currentQty*s.pricePerUnit,0);
  const lowCount      = stock.filter(s=>s.currentQty<s.minQty).length;
  const criticalCount = stock.filter(s=>s.currentQty<s.minQty*0.3).length;

  // Group by category for "all" view
  const groupedByCat = CATS.slice(1).map(cat=>({
    ...cat,
    items: stock.filter(s=>s.category===cat.key),
  })).filter(g=>g.items.length>0);

  return (
    <div className="min-h-screen bg-[#f7f7f5] ">
      <Navbar/>
      <div className="max-w-6xl mx-auto px-4 py-5">

        {/* Hero header */}
        <div style={{borderRadius:20,padding:"20px 24px",marginBottom:16,position:"relative",overflow:"hidden",
          background:"linear-gradient(115deg,#15803d,#16a34a,#22c55e,#15803d)",backgroundSize:"300% 300%",animation:"wh-fade-up .5s ease both, hero-pan 14s ease infinite",boxShadow:"0 14px 36px rgba(21,128,61,.28)"}}>
          <div style={{position:"absolute",inset:0,overflow:"hidden",pointerEvents:"none"}}>
            <div style={{position:"absolute",top:"-40%",right:"-8%",width:260,height:260,borderRadius:"50%",background:"radial-gradient(circle,rgba(74,222,128,.25),transparent 70%)"}}/>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3" style={{position:"relative",zIndex:1}}>
            <div>
              <h1 style={{color:"#fff",fontSize:18,fontWeight:700,margin:0}}>📦 {tr("page_title_warehouse",lang)} — Захираи молҳо</h1>
              <p style={{color:"rgba(255,255,255,.7)",fontSize:12,marginTop:4}}>{stock.length} намуди мол · Умумии арзиш: <span style={{color:"#86efac",fontWeight:700}}>{fmtM(totalValue)}</span></p>
            </div>
          </div>
        </div>

        {/* Banner: redirect purchases to Молия */}
        <div className="mb-4 flex items-center gap-3 bg-blue-50 border border-blue-100 rounded-xl px-4 py-3">
          <span className="text-lg">💡</span>
          <div className="text-[12px] text-blue-700 flex-1">
            <strong>Воридоти нав</strong> — тавассути <strong>Молия → + Амалиёт → Харид (Анбор)</strong>.
            Ҳолати пардохт (қарз/аванс) ва расид чоп мешавад.
          </div>
        </div>

        <style>{`
          @keyframes wh-pulse{0%,100%{box-shadow:0 0 0 0 rgba(34,197,94,.5)}70%{box-shadow:0 0 0 10px rgba(34,197,94,0)}}
          @keyframes wh-shimmer{0%{background-position:200% 0}100%{background-position:-200% 0}}
          @keyframes wh-fade-up{from{opacity:0;transform:translateY(14px)}to{opacity:1;transform:translateY(0)}}
          @keyframes hero-pan{0%{background-position:0% 50%}50%{background-position:100% 50%}100%{background-position:0% 50%}}
          @keyframes crm-num-in{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:translateY(0)}}
          .wh-fade-up{animation:wh-fade-up .5s ease both}
          .wh-btn-grad{background:linear-gradient(135deg,#064e3b,#16a34a)!important;transition:transform .15s,box-shadow .15s}
          .wh-btn-grad:hover{transform:translateY(-1px);box-shadow:0 6px 16px rgba(22,163,74,.3)}
          .wh-btn-new{
            position:relative;overflow:hidden;
            display:inline-flex;align-items:center;gap:8px;
            padding:10px 22px;border-radius:14px;border:none;cursor:pointer;
            background:linear-gradient(135deg,#16a34a,#22c55e,#15803d);
            background-size:200% 100%;
            color:#fff;font-size:13px;font-weight:700;font-family:inherit;
            box-shadow:0 4px 18px rgba(34,197,94,.45);
            animation:wh-pulse 2.5s ease-in-out infinite;
            transition:transform .18s,box-shadow .18s;
          }
          .wh-btn-new::after{
            content:"";position:absolute;inset:0;
            background:linear-gradient(105deg,transparent 35%,rgba(255,255,255,.3) 50%,transparent 65%);
            background-size:200% 100%;
            animation:wh-shimmer 2s ease-in-out infinite;
          }
          .wh-btn-new:hover{transform:translateY(-2px);box-shadow:0 8px 28px rgba(34,197,94,.6)}
          .wh-btn-new:active{transform:scale(.96)}
          .wh-kpi{
            background:#fff;border-radius:18px;padding:18px 20px;
            border:1px solid #e8e8e5;box-shadow:0 1px 8px rgba(0,0,0,.05);
            display:flex;align-items:center;gap:14px;transition:transform .2s,box-shadow .2s;
          }
          .wh-kpi:hover{transform:translateY(-2px);box-shadow:0 8px 22px rgba(0,0,0,.09)}
          .wh-kpi-icon{width:42px;height:42px;border-radius:12px;display:flex;align-items:center;justify-content:center;font-size:20px;flex-shrink:0}

          /* ── Category dropdown ── */
          .wh-cat-dropdown{position:relative;flex-shrink:0}
          .wh-cat-trigger{
            display:flex;align-items:center;gap:8px;height:100%;
            padding:9px 12px;border-radius:14px;border:1.5px solid #e2e8f0;
            background:#fff;cursor:pointer;text-align:left;font-family:inherit;
            font-size:12px;font-weight:700;color:#1a1a1a;white-space:nowrap;
            transition:border-color .18s,box-shadow .18s;
          }
          .wh-cat-trigger:hover{border-color:#d1d5db}
          .wh-cat-trigger.open{border-color:#16a34a;box-shadow:0 0 0 3px rgba(22,163,74,.12)}
          .wh-cat-trigger-ic{font-size:17px;width:28px;height:28px;border-radius:9px;display:flex;align-items:center;justify-content:center;background:#f8fafc;flex-shrink:0}
          .wh-cat-trigger-arrow{font-size:9px;opacity:.45;transition:transform .2s;margin-left:2px}
          .wh-cat-trigger.open .wh-cat-trigger-arrow{transform:rotate(180deg)}
          .wh-cat-trigger-badge{font-size:10px;font-weight:800;min-width:20px;height:20px;border-radius:7px;display:flex;align-items:center;justify-content:center;background:#f1f5f9;color:#64748b;padding:0 5px}
          .wh-cat-panel{
            position:absolute;top:calc(100% + 6px);left:0;z-index:30;
            background:#fff;border:1px solid #e8e8e5;border-radius:16px;
            box-shadow:0 14px 36px rgba(0,0,0,.13);padding:6px;
            min-width:280px;max-height:380px;overflow-y:auto;
            display:flex;flex-direction:column;gap:2px;
            animation:wh-cat-pop .16s ease;
          }
          @keyframes wh-cat-pop{from{opacity:0;transform:translateY(-6px) scale(.98)}to{opacity:1;transform:translateY(0) scale(1)}}
          .wh-cat-row{
            display:flex;align-items:center;gap:10px;padding:8px 10px;
            border-radius:11px;border:none;background:transparent;cursor:pointer;
            text-align:left;font-family:inherit;width:100%;transition:background .15s;
          }
          .wh-cat-row:hover{background:#f8fafc}
          .wh-cat-row.active{box-shadow:inset 0 0 0 1.5px currentColor}
          .wh-cat-icon{font-size:18px;flex-shrink:0;width:32px;height:32px;border-radius:9px;display:flex;align-items:center;justify-content:center;background:#f8fafc}
          .wh-cat-info{flex:1;min-width:0}
          .wh-cat-name{font-size:12px;font-weight:700;color:#1a1a1a;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
          .wh-cat-meta{font-size:10px;color:#94a3b8;margin-top:1px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
          .wh-cat-badge{font-size:10px;font-weight:800;min-width:22px;height:22px;border-radius:8px;display:flex;align-items:center;justify-content:center;background:#f1f5f9;color:#64748b;flex-shrink:0;padding:0 5px;transition:background .18s,color .18s}

          /* ── Side nav (vertical tab rail) ── */
          .wh-side-nav{
            display:flex;flex-direction:column;gap:6px;
            background:#fff;border:1px solid #e8e8e5;border-radius:20px;
            padding:10px;box-shadow:0 1px 8px rgba(0,0,0,.05);
            position:sticky;top:84px;
          }
          .wh-side-tab{
            position:relative;display:flex;align-items:center;gap:12px;
            padding:12px 16px 12px 14px;border-radius:14px;border:none;cursor:pointer;
            background:transparent;color:#6b7280;font-family:inherit;font-size:13px;font-weight:600;
            text-align:left;width:200px;transition:background .2s,color .2s,transform .15s;
            overflow:hidden;
          }
          .wh-side-tab:hover{background:#f8fafc;color:#16a34a;transform:translateX(2px)}
          .wh-side-tab .wh-side-ic{
            width:38px;height:38px;border-radius:12px;display:flex;align-items:center;justify-content:center;
            font-size:18px;flex-shrink:0;background:#f1f5f9;transition:background .2s,transform .25s;
          }
          .wh-side-tab.active{
            background:linear-gradient(115deg,#15803d,#16a34a,#22c55e,#15803d);
            background-size:300% 300%;animation:hero-pan 14s ease infinite;
            color:#fff;box-shadow:0 8px 22px rgba(22,163,74,.35);
            transform:translateX(4px);
          }
          .wh-side-tab.active .wh-side-ic{background:rgba(255,255,255,.2);transform:scale(1.08) rotate(-6deg)}
          .wh-side-tab.active::before{
            content:"";position:absolute;left:0;top:10%;bottom:10%;width:4px;border-radius:4px;
            background:#fff;opacity:.85;
          }
          .wh-side-tab .wh-side-arrow{margin-left:auto;font-size:13px;opacity:0;transform:translateX(-4px);transition:opacity .2s,transform .2s}
          .wh-side-tab.active .wh-side-arrow{opacity:1;transform:translateX(0)}
          @media (max-width: 860px){
            .wh-side-nav{flex-direction:row;position:static;width:100%;overflow-x:auto;top:auto}
            .wh-side-tab{width:auto;white-space:nowrap}
          }
        `}</style>

        <div style={{display:"flex",gap:10,flexWrap:"wrap",alignItems:"center",marginBottom:20}}>
          <button className="wh-btn-new" onClick={()=>setShowAdd(true)}>
            <span style={{position:"relative",zIndex:1,fontSize:16}}>+</span>
            <span style={{position:"relative",zIndex:1}}>Моли нав</span>
          </button>
          <div style={{marginLeft:"auto"}}>
            <ExportButtons
              onPdf={()=>exportToPDF({
                title:"📦 Ҳисоботи анбор",
                subtitle:`Бо санаи чоп: ${today()} · Ҳамагӣ намудҳо: ${stock.length} · Арзиши умумӣ: ${fmtM(totalValue)}`,
                columns:[{label:"Ном"},{label:"Категория"},{label:"Воҳид"},{label:"Захира",align:"right"},{label:"Ниёзи мин",align:"right"},{label:"Нарх/воҳид",align:"right"},{label:"Арзиш TJS",align:"right"}],
                rows:stock.map(s=>[s.name,CAT[s.category]?.tj??s.category,s.unit,s.currentQty,s.minQty,s.pricePerUnit.toLocaleString("ru"),(s.currentQty*s.pricePerUnit).toLocaleString("ru")]),
                summary:[{label:"Арзиши умумӣ",value:`${totalValue.toLocaleString("ru")} TJS`,color:"#15803d"}],
              })}
              onExcel={()=>exportToExcel({sheetName:"Анбор",headers:["Ном","Категория","Воҳид","Захира","Ниёзи мин","Нарх/воҳид","Арзиш TJS","Санаи навсозӣ"],colWidths:[25,15,8,10,10,12,14,14],rows:stock.map(s=>[s.name,CAT[s.category]?.tj??s.category,s.unit,s.currentQty,s.minQty,s.pricePerUnit,s.currentQty*s.pricePerUnit,s.lastUpdated??"-"])},"anbor.xlsx")}
            />
          </div>
        </div>

        {/* KPI strip — beautiful cards */}
        <div className="grid grid-cols-4 gap-3 mb-5">
          {[
            {l:"Умумии арзиш", v:totalValue, fmt:(n:number)=>fmtM(n), icon:"💰", bg:"#f0fdf4", ic:"rgba(34,197,94,.15)", vc:"#16a34a"},
            {l:"Намудҳои мол", v:stock.length, fmt:(n:number)=>Math.round(n).toLocaleString("ru"), icon:"📦", bg:"#f8fafc", ic:"rgba(15,23,42,.08)",  vc:"#065f46"},
            {l:"Захираи кам",  v:lowCount, fmt:(n:number)=>Math.round(n).toLocaleString("ru"),  icon:"⚠️", bg:lowCount>0?"#fefce8":"#f0fdf4", ic:lowCount>0?"rgba(202,138,4,.15)":"rgba(34,197,94,.12)", vc:lowCount>0?"#a16207":"#16a34a"},
            {l:"Критикӣ",      v:criticalCount, fmt:(n:number)=>Math.round(n).toLocaleString("ru"), icon:"🔴", bg:criticalCount>0?"#fef2f2":"#f0fdf4", ic:criticalCount>0?"rgba(220,38,38,.15)":"rgba(34,197,94,.12)", vc:criticalCount>0?"#dc2626":"#16a34a"},
          ].map((k,i)=>(
            <div key={k.l} className="wh-kpi wh-fade-up" style={{background:k.bg,animationDelay:`${i*0.06}s`}}>
              <div className="wh-kpi-icon" style={{background:k.ic}}>{k.icon}</div>
              <div>
                <div style={{fontSize:10,color:"#94a3b8",fontWeight:600,textTransform:"uppercase",letterSpacing:1,marginBottom:4}}>{k.l}</div>
                <div style={{fontSize:20,fontWeight:800,color:k.vc,letterSpacing:-.5}}><WhAnimNum value={k.v} active={kpiActive} fmt={k.fmt}/></div>
              </div>
            </div>
          ))}
        </div>

        {/* Side-nav + content layout */}
        <div style={{display:"flex",gap:20,alignItems:"flex-start"}}>
          <aside className="wh-side-nav wh-fade-up">
            {[["stock","🏪","wh_tab_stock"],["history","📋","wh_tab_history"],["suppliers","🤝","wh_tab_suppliers"]].map(([k,icon,key])=>(
              <button key={k} onClick={()=>setTab(k)} className={`wh-side-tab${tab===k?" active":""}`}>
                <span className="wh-side-ic">{icon}</span>
                <span>{tr(key,lang)}</span>
                <span className="wh-side-arrow">→</span>
              </button>
            ))}
          </aside>

          <div style={{flex:1,minWidth:0}}>

        {/* ── STOCK TAB ── */}
        {tab==="stock"&&(
          <div>
            {/* ── Category dropdown + search toolbar ── */}
            <div style={{display:"flex",gap:10,alignItems:"center",marginBottom:16,flexWrap:"wrap"}}>
              <div className="wh-cat-dropdown" ref={catDropRef}>
                <button type="button" className={`wh-cat-trigger${catOpen?" open":""}`} onClick={()=>setCatOpen(o=>!o)}>
                  <span className="wh-cat-trigger-ic">{CAT[activeCat]?.icon}</span>
                  <span>{CAT[activeCat]?.tj}</span>
                  <span className="wh-cat-trigger-badge">{activeCat==="all"?stock.length:stock.filter(s=>s.category===activeCat).length}</span>
                  <span className="wh-cat-trigger-arrow">▾</span>
                </button>
                {catOpen&&(
                  <div className="wh-cat-panel">
                    {CATS.map(cat=>{
                      const cnt = cat.key==="all" ? stock.length : stock.filter(s=>s.category===cat.key).length;
                      if (cnt===0&&cat.key!=="all") return null;
                      const val = cat.key==="all"
                        ? totalValue
                        : stock.filter(s=>s.category===cat.key).reduce((a,s)=>a+s.currentQty*s.pricePerUnit,0);
                      const isActive = activeCat===cat.key;
                      return (
                        <button key={cat.key} onClick={()=>{setActiveCat(cat.key);setSearch("");setCatOpen(false);}}
                          className={`wh-cat-row${isActive?" active":""}`}
                          style={isActive?{color:cat.color,background:cat.bg}:{}}>
                          <span className="wh-cat-icon" style={isActive?{background:cat.color+"22"}:{}}>{cat.icon}</span>
                          <div className="wh-cat-info">
                            <div className="wh-cat-name" style={isActive?{color:cat.color}:{}}>{cat.tj}</div>
                            <div className="wh-cat-meta">{fmtM(val)}</div>
                          </div>
                          <span className="wh-cat-badge" style={isActive?{background:cat.color,color:"#fff"}:{}}>{cnt}</span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
              <div style={{position:"relative",flex:1,minWidth:180,maxWidth:340}}>
                <span style={{position:"absolute",left:12,top:"50%",transform:"translateY(-50%)",color:"#94a3b8",fontSize:14}}>🔍</span>
                <input
                  placeholder="Ҷустуҷӯи мол..."
                  style={{width:"100%",padding:"10px 14px 10px 36px",border:"1.5px solid #e2e8f0",borderRadius:14,fontSize:12,background:"#fff",outline:"none",fontFamily:"inherit",transition:"border-color .2s"}}
                  value={search}
                  onChange={e=>{setSearch(e.target.value);if(e.target.value)setActiveCat("all");}}
                  onFocus={e=>(e.target.style.borderColor="#16a34a")}
                  onBlur={e=>(e.target.style.borderColor="#e2e8f0")}
                />
              </div>
              {(search||activeCat!=="all")&&(
                <button onClick={()=>{setSearch("");setActiveCat("all");}}
                  style={{padding:"9px 14px",border:"1px solid #e2e8f0",borderRadius:12,background:"#fff",fontSize:11,color:"#94a3b8",cursor:"pointer",fontFamily:"inherit",whiteSpace:"nowrap"}}>
                  ✕ Тоза
                </button>
              )}
              <div style={{marginLeft:"auto",fontSize:11,color:"#94a3b8",whiteSpace:"nowrap"}}>
                {search||activeCat!=="all"?`${filtered.length} / ${stock.length}`:`${stock.length} мол`}
              </div>
            </div>

            {/* ALL view - grouped by category */}
            {activeCat==="all"&&!search&&(
              <div className="flex flex-col gap-5">
                {groupedByCat.map(group=>(
                  <div key={group.key}>
                    <div className="flex items-center gap-2 mb-3">
                      <div className="flex items-center gap-2 px-3 py-1.5 rounded-full text-[12px] font-semibold" style={{background:group.bg,color:group.color}}>
                        <span>{group.icon}</span><span>{group.tj}</span>
                      </div>
                      <div className="flex-1 h-px bg-gray-200"/>
                      <span className="text-[11px] text-gray-400">{group.items.length} мол · {fmtM(group.items.reduce((a,s)=>a+s.currentQty*s.pricePerUnit,0))}</span>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-2">
                      {group.items.map(item=><StockCard key={item.id} item={item} group={group} canEdit={canEdit} isAdmin={isAdmin} onIn={()=>setShowIn(item.id)} onOut={()=>setShowOut(item.id)} onEdit={()=>setEditItem(item)} onDelete={()=>{if(window.confirm(`«${item.name}» ҳазф?`))deleteStockItem(item.id);}}/>)}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Filtered/search view */}
            {(activeCat!=="all"||search)&&(
              <div>
                {activeCat!=="all"&&!search&&(
                  <div className="flex items-center gap-2 mb-3 px-3 py-2 rounded-xl text-[13px] font-semibold w-fit" style={{background:CAT[activeCat]?.bg,color:CAT[activeCat]?.color}}>
                    {CAT[activeCat]?.icon} {CAT[activeCat]?.tj}
                  </div>
                )}
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-2">
                  {filtered.map(item=>{
                    const group = CATS.find(c=>c.key===item.category)||CATS[0];
                    return <StockCard key={item.id} item={item} group={group} canEdit={canEdit} isAdmin={isAdmin} onIn={()=>setShowIn(item.id)} onOut={()=>setShowOut(item.id)} onEdit={()=>setEditItem(item)} onDelete={()=>{if(window.confirm(`«${item.name}» ҳазф?`))deleteStockItem(item.id);}}/>;
                  })}
                </div>
                {filtered.length===0&&(
                  <div className="text-center py-16 text-gray-400">
                    <div className="text-4xl mb-2">🔍</div>
                    <div className="text-[13px]">Мол ёфт нашуд</div>
                    {canEdit&&<button onClick={()=>setShowAdd(true)} className="mt-3 text-[12px] text-blue-600 hover:underline">+ Мол илова кардан</button>}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* ── HISTORY TAB ── */}
        {tab==="history"&&(
          <div className="bg-white border border-gray-100 rounded-2xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-3 border-b border-gray-100">
              <span className="text-[13px] font-semibold">Таърихи амалиётҳо ({stockMovements.length})</span>
              <ExportButtons
                onPdf={()=>exportToPDF({
                  title:"📋 Таърихи ҳаракати анбор",
                  subtitle:`Бо санаи чоп: ${today()} · Ҳамагӣ: ${stockMovements.length}`,
                  columns:[{label:"Сана"},{label:"Мол"},{label:"Намуд"},{label:"Миқдор",align:"right"},{label:"Расид №"},{label:"Сабаб"},{label:"Корманд"}],
                  rows:stockMovements.slice(0,500).map(m=>{const item=stock.find(s=>s.id===m.itemId);return[m.date,item?.name??"—",m.type==="in"?"Воридот":m.type==="out"?"Хуруҷ":m.type==="production"?"Истеҳсолот":m.type==="project_send"?"Ба объект":"Дигар",`${m.type==="in"?"+":"-"}${m.qty} ${item?.unit??""}`,m.receiptNumber??"—",m.reason,m.createdBy];}),
                })}
                onExcel={()=>exportToExcel({sheetName:"Таърихи ҳаракат",headers:["Сана","Мол","Намуд","Миқдор","Воҳид","Рақами расид","Сабаб","Корманд"],colWidths:[12,25,12,10,8,14,25,18],rows:stockMovements.slice(0,500).map(m=>{const item=stock.find(s=>s.id===m.itemId);return[m.date,item?.name??"—",m.type==="in"?"Воридот":m.type==="out"?"Хуруҷ":m.type==="production"?"Истеҳсолот":m.type==="project_send"?"Ба объект":"Дигар",m.qty,item?.unit??"—",m.receiptNumber??"—",m.reason,m.createdBy];})},"anbor-tarix.xlsx")}
              />
            </div>
            <table className="w-full text-[12px]">
              <thead><tr className="border-b border-gray-100">
                {["Сана","Мол","Намуд","Миқдор","Расид №","Сабаб"].map(h=>
                  <th key={h} className="text-left py-2.5 px-4 text-gray-400 font-medium">{h}</th>)}
              </tr></thead>
              <tbody>
                {stockMovements.length===0&&<tr><td colSpan={6} className="text-center py-10 text-gray-400">Таърих холӣ аст</td></tr>}
                {stockMovements.slice(0,100).map(m=>{
                  const item=stock.find(s=>s.id===m.itemId);
                  const TYPE:Record<string,{l:string;c:string}>={
                    in:{l:"Воридот",c:"bg-green-50 text-green-700"},
                    out:{l:"Хуруҷ",c:"bg-red-50 text-red-600"},
                    production:{l:"Истеҳсолот",c:"bg-amber-50 text-amber-700"},
                    project_send:{l:"Ба объект",c:"bg-blue-50 text-blue-700"},
                    adjust:{l:"Танзим",c:"bg-gray-100 text-gray-600"},
                  };
                  const t=TYPE[m.type]??{l:m.type,c:"bg-gray-100 text-gray-600"};
                  return (
                    <tr key={m.id} className="border-b border-gray-50 hover:bg-gray-50">
                      <td className="py-2.5 px-4 text-gray-500 whitespace-nowrap">{m.date}</td>
                      <td className="py-2.5 px-4 font-medium">{item?.name??"—"}</td>
                      <td className="py-2.5 px-4"><span className={`text-[10px] px-2 py-0.5 rounded-full font-medium ${t.c}`}>{t.l}</span></td>
                      <td className={`py-2.5 px-4 font-semibold ${m.type==="in"?"text-green-600":"text-red-600"}`}>{m.type==="in"?"+":"-"}{m.qty} {item?.unit}</td>
                      <td className="py-2.5 px-4">
                        {m.receiptNumber&&<button onClick={()=>setShowReceipt({movement:m,item})} className="text-[11px] text-blue-600 hover:underline font-mono">{m.receiptNumber}</button>}
                      </td>
                      <td className="py-2.5 px-4 text-gray-500 max-w-[180px] truncate">{m.reason}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* ── SUPPLIERS TAB ── */}
        {tab==="suppliers"&&(
          <SuppliersPanel suppliers={suppliers} canEdit={canEdit} isAdmin={isAdmin}
            addSupplier={addSupplier} updateSupplier={updateSupplier} deleteSupplier={deleteSupplier}/>
        )}

          </div>
        </div>

        {/* Modals */}
        {showIn&&<StockInModal itemId={showIn} stock={stock} suppliers={suppliers}
          onClose={()=>setShowIn(null)}
          onSubmit={(qty:number,price:number,suppId:string,note:string)=>{addStockIn(showIn,qty,price,suppId,note);setShowIn(null);}}/>}
        {showOut&&<StockOutModal itemId={showOut} stock={stock} projects={projects.filter((p:any)=>(!p.status||p.status==="active"))}
          onClose={()=>setShowOut(null)}
          onSubmit={(qty:number,projId:number|undefined,note:string)=>{addStockOut(showOut,qty,projId,note);setShowOut(null);}}/>}
        {showAdd&&<AddItemModal onClose={()=>setShowAdd(false)} suppliers={suppliers}
          onAdd={(item:any)=>{addStockItem(item);setShowAdd(false);}}/>}
        {editItem&&<EditItemModal item={editItem} suppliers={suppliers}
          onClose={()=>setEditItem(null)}
          onSave={(fields:any)=>{updateStockItem(editItem.id,fields);setEditItem(null);}}/>}
        {showReceipt&&<ReceiptModal data={showReceipt} onClose={()=>setShowReceipt(null)}/>}
      </div>
    </div>
  );
}

// ── STOCK CARD (compact, centered) ──────────────────────────
function StockCard({item,group,canEdit,isAdmin,onIn,onOut,onEdit,onDelete}:any) {
  const pct  = item.minQty>0 ? Math.min(100,item.currentQty/item.minQty*100) : 100;
  const low  = item.currentQty < item.minQty;
  const crit = item.currentQty < item.minQty*0.3;
  const barCls = crit?"bg-red-500":low?"bg-amber-400":"bg-green-500";
  const valCls = crit?"text-red-600":low?"text-amber-600":"text-[#1a1a1a]";

  return (
    <div className={`bg-white rounded-2xl p-3 text-center flex flex-col items-center border transition-all hover:shadow-sm ${crit?"border-red-200":low?"border-amber-200":"border-gray-100"}`}>
      {/* Icon + category dot */}
      <div className="relative mb-1.5">
        <div className="w-10 h-10 rounded-xl flex items-center justify-center text-xl mx-auto" style={{background:group.bg}}>
          {item.icon}
        </div>
        {(low||crit)&&<div className={`absolute -top-1 -right-1 w-3 h-3 rounded-full ${crit?"bg-red-500":"bg-amber-400"} border-2 border-white`}/>}
      </div>

      {/* Name */}
      <div className="text-[11px] font-semibold leading-snug mb-1 line-clamp-2 w-full px-1">{item.name}</div>

      {/* Qty */}
      <div className={`text-[18px] font-bold leading-none ${valCls}`}>{item.currentQty.toLocaleString()}</div>
      <div className="text-[10px] text-gray-400 mb-2">{item.unit}</div>

      {/* Progress bar */}
      <div className="w-full h-1 bg-gray-100 rounded-full overflow-hidden mb-1.5">
        <div className={`h-full rounded-full transition-all ${barCls}`} style={{width:`${pct}%`}}/>
      </div>
      <div className="text-[9px] text-gray-400 mb-2">ниёз: {item.minQty} {item.unit}</div>

      {/* Price */}
      <div className="text-[10px] text-gray-400 mb-2.5">{item.pricePerUnit.toLocaleString()} TJS/{item.unit}</div>

      {/* Actions */}
      {canEdit&&(
        <div className="flex gap-1 w-full">
          <button onClick={onIn} title="Коррексияи воридот" className="flex-1 py-1 rounded-lg text-[10px] font-semibold bg-green-50 text-green-700 hover:bg-green-100">⚙️</button>
          <button onClick={onOut} className="flex-1 py-1 rounded-lg text-[10px] font-semibold bg-red-50 text-red-600 hover:bg-red-100">−</button>
          <button onClick={onEdit} className="w-6 py-1 rounded-lg text-[10px] bg-gray-50 text-gray-500 hover:bg-gray-100">✏</button>
          {isAdmin&&<button onClick={onDelete} className="w-6 py-1 rounded-lg text-[10px] bg-gray-50 text-red-400 hover:bg-red-50">🗑</button>}
        </div>
      )}
    </div>
  );
}

// ── STOCK IN MODAL ───────────────────────────────────────────
function StockInModal({itemId,stock,suppliers,onClose,onSubmit}:any) {
  const item=stock.find((i:any)=>i.id===itemId);
  const [qty,setQty]=useState("");
  const [price,setPrice]=useState(String(item?.pricePerUnit??0));
  const [suppId,setSuppId]=useState(item?.supplierId??"");
  const [note,setNote]=useState("");
  const inp="w-full px-3 py-2 border border-gray-100 rounded-xl text-[12px]";
  return (
    <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl w-full max-w-sm shadow-xl">
        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100">
          <div>
            <div className="text-[14px] font-semibold">⚙️ Коррексияи захира</div>
            <div className="text-[11px] text-gray-400">{item?.icon} {item?.name}</div>
            <div className="text-[10px] text-blue-600 mt-0.5">Воридоти асосӣ — тавассути Молия → Харид</div>
          </div>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600 text-lg">✕</button>
        </div>
        <div className="p-5 space-y-3">
          <div className="bg-blue-50 rounded-xl px-3 py-2 text-[11px] text-blue-700">Дар захира: <strong>{item?.currentQty} {item?.unit}</strong></div>
          <div className="grid grid-cols-2 gap-2">
            <div><label className="text-[11px] text-gray-400 block mb-1">Миқдор ({item?.unit})*</label>
              <input type="number" className={inp} value={qty} onChange={e=>setQty(e.target.value)} autoFocus placeholder="0"/></div>
            <div><label className="text-[11px] text-gray-400 block mb-1">Нарх/{item?.unit} (TJS)</label>
              <input type="number" className={inp} value={price} onChange={e=>setPrice(e.target.value)}/></div>
          </div>
          <div><label className="text-[11px] text-gray-400 block mb-1">Таъминкор</label>
            <select className={inp} value={suppId} onChange={e=>setSuppId(e.target.value)}>
              <option value="">— интихоб кунед —</option>
              {suppliers.map((s:any)=><option key={s.id} value={s.id}>{s.name}</option>)}
            </select></div>
          <div><label className="text-[11px] text-gray-400 block mb-1">Эзоҳ</label>
            <input className={inp} value={note} onChange={e=>setNote(e.target.value)} placeholder="Рақами фармоиш..."/></div>
          {+qty>0&&+price>0&&<div className="bg-green-50 rounded-xl px-3 py-2 flex justify-between text-[12px]">
            <span className="text-gray-500">Умумии арзиш:</span>
            <span className="font-semibold text-green-700">{(+qty*+price).toLocaleString()} TJS</span>
          </div>}
        </div>
        <div className="px-5 pb-5 flex gap-2">
          <button onClick={onClose} className="flex-1 py-2 border border-gray-200 rounded-xl text-[12px]">Бекор</button>
          <button onClick={()=>{if(!qty)return;onSubmit(+qty,+price,suppId,note);}}
            className="flex-1 py-2 wh-btn-grad text-white rounded-xl text-[12px] font-semibold hover:bg-gray-800">✓ Коррексия сабт</button>
        </div>
      </div>
    </div>
  );
}

// ── STOCK OUT MODAL ──────────────────────────────────────────
function StockOutModal({itemId,stock,projects,onClose,onSubmit}:any) {
  const item=stock.find((i:any)=>i.id===itemId);
  const [qty,setQty]=useState("");
  const [projId,setProjId]=useState<number|undefined>();
  const [note,setNote]=useState("");
  const inp="w-full px-3 py-2 border border-gray-100 rounded-xl text-[12px]";
  const tooMuch=+qty>item?.currentQty;
  return (
    <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl w-full max-w-sm shadow-xl">
        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100">
          <div><div className="text-[14px] font-semibold">📤 Хуруҷ</div><div className="text-[11px] text-gray-400">{item?.icon} {item?.name}</div></div>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600 text-lg">✕</button>
        </div>
        <div className="p-5 space-y-3">
          <div className="bg-gray-50 rounded-xl px-3 py-2 flex justify-between text-[12px]">
            <span className="text-gray-500">Мавҷуди захира:</span>
            <span className="font-semibold">{item?.currentQty} {item?.unit}</span>
          </div>
          <div><label className="text-[11px] text-gray-400 block mb-1">Миқдор ({item?.unit})*</label>
            <input type="number" max={item?.currentQty} className={`${inp} ${tooMuch?"border-red-300":""}`} value={qty} onChange={e=>setQty(e.target.value)} autoFocus/>
            {tooMuch&&<div className="text-[10px] text-red-500 mt-0.5">Аз захира зиёд аст!</div>}
          </div>
          <div><label className="text-[11px] text-gray-400 block mb-1">Лоиҳа (ихтиёрӣ)</label>
            <select className={inp} value={projId??""} onChange={e=>setProjId(+e.target.value||undefined)}>
              <option value="">— умумӣ —</option>
              {projects.map((p:any)=><option key={p.id} value={p.id}>{p.icon} {p.name}</option>)}
            </select></div>
          <div><label className="text-[11px] text-gray-400 block mb-1">Сабаб</label>
            <input className={inp} value={note} onChange={e=>setNote(e.target.value)} placeholder="Ба кӣ / чаро..."/></div>
        </div>
        <div className="px-5 pb-5 flex gap-2">
          <button onClick={onClose} className="flex-1 py-2 border border-gray-200 rounded-xl text-[12px]">Бекор</button>
          <button onClick={()=>{if(!qty||tooMuch)return;onSubmit(+qty,projId,note);}}
            className="flex-1 py-2 bg-red-600 text-white rounded-xl text-[12px] font-semibold hover:bg-red-700 disabled:opacity-50" disabled={tooMuch}>− Хуруҷ + Расид</button>
        </div>
      </div>
    </div>
  );
}

// ── ADD / EDIT ITEM MODAL ────────────────────────────────────
function AddItemModal({onClose,onAdd,suppliers}:any) {
  const [form,setForm]=useState<any>({name:"",icon:"📦",category:"other" as StockCategory,unit:"дона",currentQty:0,minQty:0,pricePerUnit:0,supplierId:""});
  const inp="w-full px-3 py-2 border border-gray-100 rounded-xl text-[12px]";
  const ff=(k:string)=>(v:any)=>setForm((p:any)=>({...p,[k]:v}));
  return (
    <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl w-full max-w-sm shadow-xl overflow-y-auto" style={{maxHeight:"90vh"}}>
        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100 sticky top-0 bg-white">
          <span className="text-[14px] font-semibold">➕ Моли нав</span>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600 text-lg">✕</button>
        </div>
        <div className="p-5 space-y-3">
          <div><label className="text-[11px] text-gray-400 block mb-1">Номи мол*</label>
            <input className={inp} value={form.name} onChange={e=>ff("name")(e.target.value)} placeholder="Масалан: Арматура Ø14"/></div>
          <div className="grid grid-cols-2 gap-2">
            <div><label className="text-[11px] text-gray-400 block mb-1">Нишонаи emoji</label>
              <input className={inp} value={form.icon} onChange={e=>ff("icon")(e.target.value)}/></div>
            <div><label className="text-[11px] text-gray-400 block mb-1">Воҳиди андоза</label>
              <input className={inp} value={form.unit} onChange={e=>ff("unit")(e.target.value)} placeholder="т / м² / дона / м"/></div>
          </div>
          <div><label className="text-[11px] text-gray-400 block mb-1">Категория</label>
            <select className={inp} value={form.category} onChange={e=>ff("category")(e.target.value)}>
              {CATS.slice(1).map(c=><option key={c.key} value={c.key}>{c.icon} {c.tj}</option>)}
            </select></div>
          <div className="grid grid-cols-2 gap-2">
            <div><label className="text-[11px] text-gray-400 block mb-1">Захираи ҳозира</label>
              <input type="number" className={inp} value={form.currentQty} onChange={e=>ff("currentQty")(+e.target.value)}/></div>
            <div><label className="text-[11px] text-gray-400 block mb-1">Ниёзи ҳадди ақал</label>
              <input type="number" className={inp} value={form.minQty} onChange={e=>ff("minQty")(+e.target.value)}/></div>
          </div>
          <div><label className="text-[11px] text-gray-400 block mb-1">Нарх/воҳид (TJS)</label>
            <input type="number" className={inp} value={form.pricePerUnit} onChange={e=>ff("pricePerUnit")(+e.target.value)}/></div>
          <div><label className="text-[11px] text-gray-400 block mb-1">Таъминкор</label>
            <select className={inp} value={form.supplierId} onChange={e=>ff("supplierId")(e.target.value)}>
              <option value="">— интихоб кунед —</option>
              {suppliers.map((s:any)=><option key={s.id} value={s.id}>{s.name}</option>)}
            </select></div>
        </div>
        <div className="px-5 pb-5 flex gap-2">
          <button onClick={onClose} className="flex-1 py-2 border border-gray-200 rounded-xl text-[12px]">Бекор</button>
          <button onClick={()=>{if(!form.name)return;onAdd(form);}} className="flex-1 py-2 wh-btn-grad text-white rounded-xl text-[12px] font-medium">Илова кардан</button>
        </div>
      </div>
    </div>
  );
}

function EditItemModal({item,suppliers,onClose,onSave}:any) {
  const [form,setForm]=useState<any>({...item});
  const inp="w-full px-3 py-2 border border-gray-100 rounded-xl text-[12px]";
  const ff=(k:string)=>(v:any)=>setForm((p:any)=>({...p,[k]:v}));
  return (
    <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl w-full max-w-sm shadow-xl overflow-y-auto" style={{maxHeight:"90vh"}}>
        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100 sticky top-0 bg-white">
          <span className="text-[14px] font-semibold">✏️ Таҳрири мол</span>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600 text-lg">✕</button>
        </div>
        <div className="p-5 space-y-3">
          <div><label className="text-[11px] text-gray-400 block mb-1">Ном</label>
            <input className={inp} value={form.name} onChange={e=>ff("name")(e.target.value)}/></div>
          <div className="grid grid-cols-2 gap-2">
            <div><label className="text-[11px] text-gray-400 block mb-1">Нишона</label>
              <input className={inp} value={form.icon} onChange={e=>ff("icon")(e.target.value)}/></div>
            <div><label className="text-[11px] text-gray-400 block mb-1">Воҳид</label>
              <input className={inp} value={form.unit} onChange={e=>ff("unit")(e.target.value)}/></div>
          </div>
          <div><label className="text-[11px] text-gray-400 block mb-1">Категория</label>
            <select className={inp} value={form.category} onChange={e=>ff("category")(e.target.value)}>
              {CATS.slice(1).map(c=><option key={c.key} value={c.key}>{c.icon} {c.tj}</option>)}
            </select></div>
          <div className="grid grid-cols-2 gap-2">
            <div><label className="text-[11px] text-gray-400 block mb-1">Ниёзи мин</label>
              <input type="number" className={inp} value={form.minQty} onChange={e=>ff("minQty")(+e.target.value)}/></div>
            <div><label className="text-[11px] text-gray-400 block mb-1">Нарх/воҳид</label>
              <input type="number" className={inp} value={form.pricePerUnit} onChange={e=>ff("pricePerUnit")(+e.target.value)}/></div>
          </div>
          <div><label className="text-[11px] text-gray-400 block mb-1">Таъминкор</label>
            <select className={inp} value={form.supplierId||""} onChange={e=>ff("supplierId")(e.target.value)}>
              <option value="">—</option>
              {suppliers.map((s:any)=><option key={s.id} value={s.id}>{s.name}</option>)}
            </select></div>
        </div>
        <div className="px-5 pb-5 flex gap-2">
          <button onClick={onClose} className="flex-1 py-2 border border-gray-200 rounded-xl text-[12px]">Бекор</button>
          <button onClick={()=>onSave(form)} className="flex-1 py-2 wh-btn-grad text-white rounded-xl text-[12px] font-medium">Сабт</button>
        </div>
      </div>
    </div>
  );
}

// ── RECEIPT MODAL ────────────────────────────────────────────
function ReceiptModal({data,onClose}:{data:{movement:any;item:any};onClose:()=>void}) {
  const {movement:m,item}=data;
  const isIn=m.type==="in"||m.type==="project_send"?false:m.type==="in";
  const dateStr=new Date().toLocaleDateString("ru",{day:"numeric",month:"long",year:"numeric"});
  const print=()=>{
    const w=window.open("","_blank","width=400,height=600");
    if(!w){alert("Браузер popups-ро блок кард. Иҷозат диҳед.");return;}
    const doc=w.document;
    if(!doc)return;
    doc.open();
    doc.write(`<!DOCTYPE html><html><head><meta charset="utf-8"><style>
      @page{size:A5 landscape;margin:8mm}
      body{font-family:Arial,sans-serif;font-size:10pt;}
      .hdr{display:flex;justify-content:space-between;align-items:flex-start;border-bottom:2px solid #000;margin-bottom:10px;padding-bottom:8px;}
      table{width:100%;border-collapse:collapse;margin:10px 0;}
      td,th{padding:5px 8px;border:1px solid #aaa;}
      th{background:#f0f0f0;}
      .sign{display:grid;grid-template-columns:1fr 1fr;gap:30px;margin-top:20px;}
      .sl{border-bottom:1px solid #000;margin:14px 0 3px;}
      @media print{-webkit-print-color-adjust:exact;}
    </style></head><body>
      <div class="hdr">
        <div><b style="font-size:13pt;">ҶДММ «БУРҶИ БОХТАР»</b><br><small>ИНН 280018205 · Бохтар</small></div>
        <div style="text-align:right;"><b style="font-size:13pt;">РАСИД</b><br>${m.type==="in"?"ВОРИДОТ":m.type==="out"?"ХУРУҶ":"АМАЛИЁТ"}<br><b>№ ${m.receiptNumber??"-"}</b><br><small>${dateStr}</small></div>
      </div>
      <table><tr><th>Мол</th><th>Воҳид</th><th>Миқдор</th><th>Нарх/воҳид</th><th>Маблағ</th></tr>
        <tr><td>${item?.name??"-"}</td><td>${item?.unit??"-"}</td><td>${m.qty}</td>
          <td>${item?.pricePerUnit?.toLocaleString()??"-"} TJS</td>
          <td><b>${((m.qty||0)*(item?.pricePerUnit||0)).toLocaleString()} TJS</b></td></tr>
        <tr><td colspan="4" style="text-align:right;font-weight:700;">ҶАМЪ:</td>
          <td><b>${((m.qty||0)*(item?.pricePerUnit||0)).toLocaleString()} TJS</b></td></tr>
      </table>
      <div>Сабаб: ${m.reason}</div>
      <div class="sign">
        <div><small>${m.type==="in"?"Таъминкор / Фурӯшанда":"Гирандаи мол"}</small><div class="sl"></div><small>имзо / насаб</small></div>
        <div><small>${m.type==="in"?"Қабул кард":"Ба ихтиёр дод"} (Анбордор)</small><div class="sl"></div><small>имзо / насаб</small></div>
      </div>
    </body></html>`);
    doc.close();
    setTimeout(()=>{w.print();},300);
  };
  return (
    <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl w-full max-w-sm shadow-xl">
        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100">
          <div><span className="text-[14px] font-semibold">📋 Расид</span><span className="text-[12px] text-gray-400 ml-2 font-mono">№ {m.receiptNumber}</span></div>
          <div className="flex gap-2">
            <button onClick={print} className="px-3 py-1.5 wh-btn-grad text-white rounded-lg text-[12px] font-medium">🖨 Чоп</button>
            <button onClick={onClose} className="text-gray-400 hover:text-gray-600">✕</button>
          </div>
        </div>
        <div className="p-5">
          <div className={`rounded-xl p-4 mb-4 text-center ${m.type==="in"?"bg-green-50 border border-green-200":"bg-red-50 border border-red-200"}`}>
            <div className={`text-[12px] font-semibold ${m.type==="in"?"text-green-700":"text-red-700"}`}>{m.type==="in"?"✅ ВОРИДОТ":"📤 ХУРУҶ"}</div>
            <div className={`text-[24px] font-bold mt-1 ${m.type==="in"?"text-green-700":"text-red-700"}`}>{m.type==="in"?"+":"-"}{m.qty} {item?.unit}</div>
            <div className={`text-[12px] mt-0.5 ${m.type==="in"?"text-green-600":"text-red-500"}`}>{item?.name}</div>
          </div>
          {[["Расид №",m.receiptNumber??"-"],["Сана",m.date],["Сабаб",m.reason],["Гузаронд",m.createdBy],["Арзиш",`${((m.qty||0)*(item?.pricePerUnit||0)).toLocaleString()} TJS`]].map(([k,v])=>(
            <div key={k} className="flex justify-between py-1.5 border-b border-gray-50 last:border-0 text-[12px]">
              <span className="text-gray-400">{k}</span><span className="font-medium">{v}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

// ── SUPPLIERS PANEL ──────────────────────────────────────────
const CAT_OPTIONS=CATS.slice(1).map(c=>({v:c.key,l:`${c.icon} ${c.tj}`}));

function SuppliersPanel({suppliers,canEdit,isAdmin,addSupplier,updateSupplier,deleteSupplier}:any) {
  const [showAdd,setShowAdd]=useState(false);
  const [editId,setEditId]=useState<string|null>(null);
  const [form,setForm]=useState<any>({name:"",phone:"",email:"",address:"",categories:[],rating:4,notes:""});
  const inp="w-full px-3 py-2 border border-gray-100 rounded-xl text-[12px]";
  const startEdit=(s:any)=>{setEditId(s.id);setForm({...s});setShowAdd(true);};
  const reset=()=>{setShowAdd(false);setEditId(null);setForm({name:"",phone:"",email:"",address:"",categories:[],rating:4,notes:""});};
  const save=()=>{if(!form.name.trim())return;editId?updateSupplier(editId,form):addSupplier(form);reset();};
  const toggleCat=(v:string)=>setForm((f:any)=>({...f,categories:f.categories.includes(v)?f.categories.filter((x:string)=>x!==v):[...f.categories,v]}));
  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <div className="text-[14px] font-semibold">🤝 Таъминкорон ({suppliers.length})</div>
        {canEdit&&<button onClick={()=>setShowAdd(true)} className="px-4 py-2 wh-btn-grad text-white rounded-xl text-[12px] font-medium">+ Таъминкори нав</button>}
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {suppliers.map((s:any)=>(
          <div key={s.id} className="bg-white border border-gray-100 rounded-2xl p-4">
            <div className="flex items-start justify-between mb-2">
              <div className="text-[13px] font-semibold">{s.name}</div>
              {(canEdit||isAdmin)&&<div className="flex gap-1">
                <button onClick={()=>startEdit(s)} className="w-7 h-7 rounded-lg border border-gray-200 flex items-center justify-center text-[11px] hover:bg-gray-50">✏️</button>
                {isAdmin&&<button onClick={()=>{if(window.confirm(`«${s.name}» ҳазф?`))deleteSupplier(s.id);}} className="w-7 h-7 rounded-lg border border-red-100 flex items-center justify-center text-[11px] hover:bg-red-50">🗑</button>}
              </div>}
            </div>
            <div className="space-y-1 text-[11px] mb-2">
              {s.phone&&<div className="text-gray-500">📞 {s.phone}</div>}
              {s.email&&<div className="text-gray-500">✉️ {s.email}</div>}
              {s.address&&<div className="text-gray-500">📍 {s.address}</div>}
            </div>
            <div className="flex flex-wrap gap-1 mb-3">
              {(s.categories??[]).map((cat:string)=><span key={cat} className="text-[9px] px-2 py-0.5 rounded-full bg-gray-100 text-gray-600">{CAT_OPTIONS.find(c=>c.v===cat)?.l??cat}</span>)}
            </div>
            <div className="flex items-center justify-between text-[11px] text-gray-400 pt-2 border-t border-gray-50">
              <span>{s.totalOrders} фармоиш · {(s.totalSum/1e6).toFixed(1)}М TJS</span>
              <span>{"⭐".repeat(Math.min(5,s.rating??4))}</span>
            </div>
            {s.notes&&<div className="mt-2 text-[10px] text-gray-400 bg-gray-50 rounded-lg px-2 py-1">{s.notes}</div>}
          </div>
        ))}
      </div>
      {showAdd&&(
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-md shadow-xl overflow-y-auto" style={{maxHeight:"90vh"}}>
            <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100 sticky top-0 bg-white">
              <span className="text-[14px] font-semibold">{editId?"Таҳрири таъминкор":"Таъминкори нав"}</span>
              <button onClick={reset} className="text-gray-400 text-lg">✕</button>
            </div>
            <div className="p-5 space-y-3">
              <div><label className="text-[11px] text-gray-400 block mb-1">Ном*</label><input className={inp} value={form.name} onChange={e=>setForm((f:any)=>({...f,name:e.target.value}))}/></div>
              <div className="grid grid-cols-2 gap-2">
                <div><label className="text-[11px] text-gray-400 block mb-1">Телефон</label><input className={inp} value={form.phone||""} onChange={e=>setForm((f:any)=>({...f,phone:e.target.value}))}/></div>
                <div><label className="text-[11px] text-gray-400 block mb-1">Email</label><input className={inp} value={form.email||""} onChange={e=>setForm((f:any)=>({...f,email:e.target.value}))}/></div>
              </div>
              <div><label className="text-[11px] text-gray-400 block mb-1">Суроға</label><input className={inp} value={form.address||""} onChange={e=>setForm((f:any)=>({...f,address:e.target.value}))}/></div>
              <div><label className="text-[11px] text-gray-400 block mb-2">Намудҳои молҳо</label>
                <div className="flex flex-wrap gap-2">
                  {CAT_OPTIONS.map(c=>(
                    <label key={c.v} className="flex items-center gap-1 cursor-pointer text-[11px]">
                      <input type="checkbox" checked={(form.categories||[]).includes(c.v)} onChange={()=>toggleCat(c.v)}/>{c.l}
                    </label>
                  ))}
                </div>
              </div>
              <div><label className="text-[11px] text-gray-400 block mb-1">Рейтинг</label>
                <div className="flex gap-2">{[1,2,3,4,5].map(r=><button key={r} onClick={()=>setForm((f:any)=>({...f,rating:r}))} className={`w-8 h-8 rounded-lg border text-[14px] ${form.rating>=r?"bg-amber-50 border-amber-200":"border-gray-100"}`}>⭐</button>)}</div>
              </div>
              <div><label className="text-[11px] text-gray-400 block mb-1">Эзоҳ</label>
                <textarea className={`${inp} resize-none h-14`} value={form.notes||""} onChange={e=>setForm((f:any)=>({...f,notes:e.target.value}))}/></div>
            </div>
            <div className="px-5 pb-5 flex gap-2">
              <button onClick={reset} className="flex-1 py-2 border border-gray-200 rounded-xl text-[12px]">Бекор</button>
              <button onClick={save} className="flex-1 py-2 wh-btn-grad text-white rounded-xl text-[12px] font-medium">{editId?"Сабт":"Илова"}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
