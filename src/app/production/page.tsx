"use client";
import { useState, useEffect, useRef } from "react";
import Navbar from "@/components/layout/Navbar";
import { useStore } from "@/lib/store";
import { useAuthStore } from "@/lib/authStore";
import { useLangStore } from "@/lib/langStore";
import { t as tr } from "@/lib/i18n";
import { COMPANY } from "@/lib/company";
import { exportToExcel } from "@/lib/exportExcel";
import { today } from "@/lib/utils";

const fmtM = (n:number) => { if(n>=1e6)return(n/1e6).toFixed(2)+" М TJS";if(n>=1000)return(n/1000).toFixed(1)+" К TJS";return n.toLocaleString("ru")+" TJS"; };

// ── Count-up animation helpers (mirrors CRM/Finance pattern) ──
function usePrCntUp(target:number, active:boolean, dur=900){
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
function PrAnimNum({value,active,fmt}:{value:number,active:boolean,fmt:(n:number)=>string}){
  const v=usePrCntUp(value,active);
  return <span style={{opacity:active?1:0,animation:active?"crm-num-in .5s ease both":"none",display:"inline-block"}}>{fmt(v)}</span>;
}

export default function ProductionPage() {
  const [tab,setTab]                 = useState("orders");
  const [mounted,setMounted]         = useState(false);
  const [showRecipe,setShowRecipe]   = useState(false);
  const [borhatData,setBorhatData]   = useState<{batch:any;trip?:any}|null>(null);
  const [showAddTrip,setShowAddTrip] = useState<string|null>(null); // batchId
  const [showRawIn,  setShowRawIn]   = useState(false);
  const [kpiActive,  setKpiActive]   = useState(false);
  useEffect(()=>{ const t=setTimeout(()=>setKpiActive(true),150); return ()=>clearTimeout(t); },[]);
  useEffect(()=>{
    useAuthStore.persist.rehydrate();
    useStore.persist.rehydrate();
    setMounted(true);
    // Грузим данные из Supabase в фоне
    const st = useStore.getState();
    if (!st._dbLoaded && !st._loading) { st.loadFromDB(); }
  },[]);
  const { batches, materials, stock, addBatch, updateBatch, addShipment, projects, recipes, addRecipe, updateRecipe, addStockIn, suppliers } = useStore();
  const { currentUser, hasAccess , isLoggedIn } = useAuthStore();
  const { lang } = useLangStore();
  if(!mounted) return null;
  if (!isLoggedIn) { return null; }
  if (!hasAccess("production","view")) return (
    <div className="min-h-screen bg-[#f7f7f5] flex flex-col items-center justify-center gap-4">
      <div className="text-4xl">🔒</div>
      <div className="text-[15px] font-semibold">Дастрасӣ маҳдуд</div>
      <div className="text-[12px] text-gray-400">Истеҳсолот — дастрасӣ нест</div>
    </div>
  );

  const totalM3  = batches.reduce((a,b)=>a+b.volumeM3,0);
  const shipped  = batches.filter(b=>b.status==="shipped").reduce((a,b)=>a+b.volumeM3,0);
  const inStock  = totalM3 - shipped;
  const revenue  = batches.reduce((a,b)=>a+(b.trips??[]).reduce((s:number,t:any)=>s+t.vol*b.pricePerM3,0),0);

  // Export to Excel-like CSV
  const exportCSV = () => {
    const rows: (string|number)[][] = batches.map(b=>{
      const trips = b.trips??[];
      const amount = b.volumeM3 * b.pricePerM3;
      return [
        b.batchNumber, b.date, b.productType,
        b.volumeM3, b.pricePerM3, amount,
        b.destination??"—", b.driverName??"—",
        trips.length, b.status,
      ];
    });
    exportToExcel({
      sheetName:"Истеҳсолот",
      headers:["Дархост №","Сана","Навъ","Ҳаҷм м³","Нарх/м³","Маблағ TJS","Гиранда","Ронанда","Рейслар","Ҳолат"],
      rows,
      colWidths:[12,12,10,10,10,14,20,18,8,12]
    }, "istehsolot.xlsx");
  };

  const stLbl:Record<string,string>={planned:"Нақша",in_progress:"Дар иҷро",done:"Тайёр",shipped:"Фиристода шуд",partial:"Қисман фиристода"};
  const stCls:Record<string,string>={planned:"bg-blue-50 text-blue-700",in_progress:"bg-amber-50 text-amber-700",done:"bg-green-50 text-green-700",shipped:"bg-gray-100 text-gray-500",partial:"bg-orange-50 text-orange-700"};

  return (
    <div className="min-h-screen bg-[#f7f7f5] ">
      <style>{`
        @keyframes crm-fade-up { from{opacity:0;transform:translateY(14px)} to{opacity:1;transform:translateY(0)} }
        @keyframes crm-num-in { from{opacity:0;transform:translateY(6px)} to{opacity:1;transform:translateY(0)} }
        @keyframes hero-pan { 0%{background-position:0% 50%} 50%{background-position:100% 50%} 100%{background-position:0% 50%} }
        .pr-fade-up { animation: crm-fade-up .5s ease both; }
        .pr-stat-card { background:#fff; border:1px solid #f1f5f9; border-radius:18px; padding:18px 16px; position:relative; overflow:hidden; transition:transform .22s, box-shadow .22s, border-color .22s; display:flex; flex-direction:column; align-items:center; text-align:center; gap:8px; }
        .pr-stat-card:hover { transform:translateY(-4px) scale(1.015); box-shadow:0 14px 34px rgba(0,0,0,.09); border-color:#e0e0dd; }
        .pr-stat-icon { width:42px; height:42px; border-radius:13px; display:flex; align-items:center; justify-content:center; font-size:19px; flex-shrink:0; transition:transform .25s; }
        .pr-stat-card:hover .pr-stat-icon { transform:scale(1.12) rotate(-4deg); }
        .pr-tab-pill { padding:7px 16px; border-radius:10px; border:none; cursor:pointer; font-size:12px; font-family:inherit; transition:all .15s; background:transparent; color:#6b7280; font-weight:400; white-space:nowrap; }
        .pr-tab-pill.active { background:linear-gradient(135deg,#064e3b,#16a34a); color:#fff; font-weight:600; box-shadow:0 4px 14px rgba(22,163,74,.3); }
        .pr-cta-btn { background:linear-gradient(135deg,#064e3b,#16a34a); transition:transform .15s, box-shadow .15s; box-shadow:0 4px 14px rgba(22,163,74,.25); }
        .pr-cta-btn:hover { transform:translateY(-1px); box-shadow:0 6px 20px rgba(22,163,74,.35); }
      `}</style>
      <Navbar/>
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-5">
        {/* Hero header */}
        <div className="flex flex-wrap items-center justify-between gap-3 mb-5" style={{borderRadius:20,padding:"20px 24px",position:"relative",overflow:"hidden",
          background:"linear-gradient(115deg,#15803d,#16a34a,#22c55e,#15803d)",backgroundSize:"300% 300%",animation:"crm-fade-up .5s ease both, hero-pan 14s ease infinite",boxShadow:"0 14px 36px rgba(21,128,61,.28)"}}>
          <div style={{position:"absolute",inset:0,overflow:"hidden",pointerEvents:"none"}}>
            <div style={{position:"absolute",top:"-40%",right:"-8%",width:260,height:260,borderRadius:"50%",background:"radial-gradient(circle,rgba(74,222,128,.25),transparent 70%)"}}/>
          </div>
          <div style={{position:"relative",zIndex:1}}>
            <h1 style={{color:"#fff",fontSize:18,fontWeight:700,margin:0}}>🏭 {tr("page_title_production",lang)} — Заводи Бетон</h1>
            <p style={{color:"rgba(255,255,255,.7)",fontSize:12,marginTop:4}}>Дархости истеҳсолот · Рейсҳо · Борхат</p>
          </div>
          <div className="flex gap-2 flex-wrap" style={{position:"relative",zIndex:1}}>
            <button onClick={()=>setShowRecipe(true)} style={{padding:"9px 16px",borderRadius:12,fontSize:12,border:"1px solid rgba(255,255,255,.25)",background:"rgba(255,255,255,.08)",color:"#fff",cursor:"pointer"}}>🧪 Рецепти бетон</button>
            <button onClick={exportCSV} style={{padding:"9px 16px",borderRadius:12,fontSize:12,border:"1px solid rgba(255,255,255,.25)",background:"rgba(255,255,255,.08)",color:"#fff",cursor:"pointer"}}>📊 Excel</button>
            <button onClick={()=>setTab("new")} className="pr-cta-btn" style={{padding:"9px 18px",color:"#fff",borderRadius:12,fontSize:12,fontWeight:600,border:"none",cursor:"pointer"}}>+ Дархости нав</button>
          </div>
        </div>

        {/* KPI */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-5 justify-items-center">
          {[
            {lbl:"Умумии дархостҳо", val:batches.length,  fmt:(n:number)=>Math.round(n).toLocaleString("ru"), c:"#0f172a", bg:"rgba(15,23,42,.07)", icon:"📋"},
            {lbl:"Истеҳсол (м³)",    val:totalM3,          fmt:(n:number)=>Math.round(n).toLocaleString("ru")+" м³", c:"#d97706", bg:"rgba(217,119,6,.12)", icon:"🏗"},
            {lbl:"Фиристода (м³)",   val:shipped,          fmt:(n:number)=>Math.round(n).toLocaleString("ru")+" м³", c:"#16a34a", bg:"rgba(22,163,74,.12)", icon:"🚚"},
            {lbl:"Даромад",          val:revenue,          fmt:(n:number)=>fmtM(n), c:"#2563eb", bg:"rgba(37,99,235,.12)", icon:"💰"},
          ].map((k,i)=>(
            <div key={k.lbl} className="pr-stat-card pr-fade-up" style={{animationDelay:`${i*0.06}s`,width:"100%"}}>
              <div style={{position:"absolute",top:0,left:0,right:0,height:3,background:k.c,borderRadius:"18px 18px 0 0"}}/>
              <div className="pr-stat-icon" style={{background:k.bg}}>{k.icon}</div>
              <div className="text-[11px] text-gray-400" style={{fontWeight:500}}>{k.lbl}</div>
              <div className="text-[19px] font-extrabold" style={{color:k.c,letterSpacing:-.4}}><PrAnimNum value={k.val} active={kpiActive} fmt={k.fmt}/></div>
            </div>
          ))}
        </div>

        {/* Tabs — centered */}
        <div style={{display:"flex",justifyContent:"center",marginBottom:20}}>
          <div style={{display:"flex",gap:2,background:"#f1f5f9",borderRadius:14,padding:3,border:"1px solid #e2e8f0"}}>
            {[["orders","🏭",tr("prod_tab_orders",lang)],["materials","📦",tr("prod_tab_materials",lang)],["new","+",tr("prod_tab_new",lang)]].map(([k,icon,l])=>(
              <button key={k} onClick={()=>setTab(k)} className={`pr-tab-pill${tab===k?" active":""}`}>
                {icon} {l}
              </button>
            ))}
          </div>
        </div>

        {/* ORDERS LIST */}
        {tab==="orders"&&(
          <div className="flex flex-col gap-3">
            {batches.length===0&&(
              <div className="bg-white border border-gray-100 rounded-2xl p-12 text-center text-gray-400">
                <div className="text-3xl mb-2">🏭</div>
                <div className="text-[13px]">Дархостҳо нест — илова кунед</div>
              </div>
            )}
            {batches.map(b=>{
              const trips:any[] = b.trips??[];
              const shippedVol  = trips.reduce((s:number,t:any)=>s+t.vol,0);
              const remaining   = b.volumeM3 - shippedVol;
              const pct         = b.volumeM3>0?Math.round(shippedVol/b.volumeM3*100):0;
              const bStatus     = shippedVol>=b.volumeM3&&trips.length>0?"shipped":shippedVol>0?"partial":b.status;
              return (
                <div key={b.id} className="bg-white border border-gray-100 rounded-2xl overflow-hidden">
                  {/* Order header */}
                  <div className="flex items-center gap-3 px-5 py-3 border-b border-gray-50">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-[14px] font-bold">{b.batchNumber}</span>
                        <span className="text-[12px] text-gray-400">{b.productType} · {b.volumeM3} м³</span>
                        <span className={`text-[10px] px-2 py-0.5 rounded-full font-medium ${stCls[bStatus]??stCls[b.status]}`}>
                          {stLbl[bStatus]??stLbl[b.status]}
                        </span>
                        {trips.length>0&&<span className="text-[10px] text-gray-400">{trips.length} рейс</span>}
                      </div>
                      <div className="text-[11px] text-gray-400 mt-0.5">
                        {b.date} · {b.destination??"—"} · {b.pricePerM3.toLocaleString()} TJS/м³
                      </div>
                    </div>
                    <div className="text-right flex-shrink-0">
                      <div className="text-[13px] font-semibold">{(b.volumeM3*b.pricePerM3).toLocaleString()} TJS</div>
                      {shippedVol>0&&<div className="text-[11px] text-green-600">фиристода: {shippedVol}/{b.volumeM3} м³</div>}
                    </div>
                  </div>

                  {/* Progress bar if partial */}
                  {shippedVol>0&&shippedVol<b.volumeM3&&(
                    <div className="px-5 py-2 border-b border-gray-50">
                      <div className="flex items-center gap-2">
                        <div className="flex-1 h-2 bg-gray-100 rounded-full overflow-hidden">
                          <div className="h-full bg-amber-400 rounded-full" style={{width:`${pct}%`}}/>
                        </div>
                        <span className="text-[11px] text-amber-600 font-medium">{pct}% · боқимонда {remaining} м³</span>
                      </div>
                    </div>
                  )}

                  {/* Trips list */}
                  {trips.length>0&&(
                    <div className="px-5 py-2 border-b border-gray-50">
                      <div className="text-[11px] text-gray-400 font-medium mb-1.5">Рейслар:</div>
                      <div className="flex flex-wrap gap-2">
                        {trips.map((t:any,i:number)=>(
                          <div key={i} className="flex items-center gap-2 bg-gray-50 rounded-lg px-3 py-1.5 text-[11px]">
                            <span className="font-semibold text-gray-700">Рейс {i+1}</span>
                            <span className="text-gray-400">·</span>
                            <span>{t.vol} м³</span>
                            {t.plate&&<><span className="text-gray-400">·</span><span className="font-mono text-[10px]">{t.plate}</span></>}
                            {t.driver&&<><span className="text-gray-400">·</span><span>{t.driver}</span></>}
                            <button onClick={()=>setBorhatData({batch:b,trip:{...t,tripNum:i+1,totalTrips:trips.length}})}
                              className="ml-1 text-[10px] px-2 py-0.5 bg-amber-50 text-amber-700 border border-amber-200 rounded">
                              Борхат
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Actions */}
                  <div className="flex flex-wrap gap-2 px-5 py-2.5">
                    {b.status==="planned"&&(
                      <button onClick={()=>updateBatch(b.id,{status:"in_progress"})}
                        className="text-[11px] px-3 py-1.5 bg-blue-50 text-blue-700 border border-blue-200 rounded-lg hover:bg-blue-100">
                        ▶ Оғоз кардан
                      </button>
                    )}
                    {(b.status==="in_progress"||b.status==="done")&&remaining>0&&(
                      <button onClick={()=>setShowAddTrip(b.id)}
                        className="text-[11px] px-3 py-1.5 bg-green-50 text-green-700 border border-green-200 rounded-lg hover:bg-green-100">
                        🚚 Рейси нав ({remaining} м³ боқӣ)
                      </button>
                    )}
                    {b.status==="in_progress"&&(
                      <button onClick={()=>updateBatch(b.id,{status:"done"})}
                        className="text-[11px] px-3 py-1.5 bg-amber-50 text-amber-700 border border-amber-200 rounded-lg">
                        ✓ Тайёр
                      </button>
                    )}
                    <button onClick={()=>setBorhatData({batch:b})}
                      className="text-[11px] px-3 py-1.5 border border-gray-200 rounded-lg hover:bg-gray-50">
                      🖨 Борхат (умумӣ)
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* MATERIALS — live from unified warehouse */}
        {tab==="materials"&&(
          <div>
            <div className="bg-white border border-gray-100 rounded-2xl p-5 mb-4">
              <div className="flex items-center justify-between mb-4">
                <div className="text-[14px] font-semibold">Ашёи хоми бетон — аз Анбор</div>
                <div className="flex gap-2">
                  <button onClick={()=>setShowRawIn(true)} className="text-[11px] px-3 py-1.5 bg-green-50 text-green-700 border border-green-200 rounded-lg hover:bg-green-100">+ Воридот</button>
                  <button onClick={()=>window.location.href="/warehouse"} className="text-[11px] text-blue-600 hover:underline">Ба Анбор →</button>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {stock.filter((s:any)=>s.category==="concrete_raw").map((s:any)=>{
                  const pct=s.minQty>0?Math.min(100,s.currentQty/s.minQty*100):100;
                  const status=pct<30?"critical":pct<70?"warn":"ok";
                  return (
                    <div key={s.id} className={`flex items-center gap-4 rounded-xl p-3 ${status==="critical"?"bg-red-50 border border-red-200":status==="warn"?"bg-amber-50":"bg-gray-50"}`}>
                      <div className="text-2xl">{s.icon}</div>
                      <div className="flex-1 min-w-0">
                        <div className="text-[13px] font-semibold">{s.name}</div>
                        <div className={`text-[18px] font-bold ${status==="critical"?"text-red-600":status==="warn"?"text-amber-600":"text-green-700"}`}>
                          {s.currentQty.toLocaleString()} {s.unit}
                        </div>
                        <div className="text-[10px] text-gray-400">ниёз: {s.minQty} {s.unit} · {Math.round(pct)}%</div>
                        <div className="w-full h-1.5 bg-gray-200 rounded-full overflow-hidden mt-1">
                          <div className={`h-full rounded-full ${status==="critical"?"bg-red-500":status==="warn"?"bg-amber-400":"bg-green-500"}`} style={{width:`${pct}%`}}/>
                        </div>
                      </div>
                      <div className={`text-[11px] px-2 py-0.5 rounded-full font-medium flex-shrink-0 ${status==="critical"?"bg-red-50 text-red-700":status==="warn"?"bg-amber-50 text-amber-700":"bg-green-50 text-green-700"}`}>
                        {status==="critical"?"⚠️ Кам!":status==="warn"?"Эҳтиёт":"✓ Меъёр"}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
            <div className="bg-blue-50 border border-blue-200 rounded-2xl p-4 text-[12px] text-blue-700">
              💡 Ҳамаи маводҳо аз Анбори умумӣ гирифта мешаванд. Ҳангоми сохтани дархост, маводҳо аз анбор ба таври автоматӣ кам карда мешаванд.
              <br/>Барои воридот ба анбор: <a href="/warehouse" className="font-semibold underline">Анбор → Сырьё бетон → Воридот</a>
            </div>
          </div>
        )}

        {/* NEW ORDER */}
        {tab==="new"&&(
          <NewOrderForm materials={materials} projects={projects} addBatch={addBatch} recipes={recipes} onSaved={()=>setTab("orders")}/>
        )}
      </div>

      {/* Modals */}
      {showRecipe&&<ConcreteRecipeModal onClose={()=>setShowRecipe(false)} recipes={recipes} addRecipe={addRecipe} updateRecipe={updateRecipe}/>}
      {showRawIn&&<RawMaterialReceiptModal
        stock={stock.filter((s:any)=>s.category==="concrete_raw")}
        suppliers={suppliers}
        onClose={()=>setShowRawIn(false)}
        onSubmit={(itemId:string,qty:number,price:number,suppId:string,note:string)=>{addStockIn(itemId,qty,price,suppId,note);setShowRawIn(false);}}
      />}
      {borhatData&&<BorhatModal batch={borhatData.batch} trip={borhatData.trip} onClose={()=>setBorhatData(null)}/>}
      {showAddTrip&&<AddTripModal batchId={showAddTrip} batches={batches} updateBatch={updateBatch} onClose={()=>setShowAddTrip(null)}/>}
    </div>
  );
}

/* ── Add Trip Modal ── */
function AddTripModal({batchId,batches,updateBatch,onClose}:any) {
  const batch = batches.find((b:any)=>b.id===batchId);
  const trips:any[] = batch?.trips??[];
  const shippedVol = trips.reduce((s:number,t:any)=>s+t.vol,0);
  const remaining  = (batch?.volumeM3??0) - shippedVol;
  const [form,setForm]=useState({vol:remaining,driver:batch?.driverName??"",plate:"",date:today(),notes:""});
  const inp="w-full px-3 py-2 border border-gray-100 rounded-xl text-[12px]";
  const tripNum = trips.length+1;

  const save=()=>{
    if(!form.vol)return;
    const newTrips=[...trips,{...form,tripNum,id:`${batchId}-t${tripNum}`}];
    const newShipped=newTrips.reduce((s:number,t:any)=>s+t.vol,0);
    const newStatus=newShipped>=(batch?.volumeM3??0)?"shipped":"in_progress";
    updateBatch(batchId,{trips:newTrips,status:newStatus,driverName:form.driver});
    onClose();
  };

  return (
    <div className="fixed inset-0 bg-black/30 z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl w-full max-w-sm overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100">
          <div>
            <span className="text-[14px] font-semibold">Рейси {tripNum}</span>
            <span className="text-[12px] text-gray-400 ml-2">· {batch?.batchNumber}</span>
          </div>
          <button onClick={onClose} className="text-gray-400 w-7 h-7 flex items-center justify-center rounded-lg hover:bg-gray-100">✕</button>
        </div>
        <div className="p-5 space-y-3">
          <div className="bg-blue-50 rounded-xl px-3 py-2 text-[11px] text-blue-700">
            Боқимонда барои фиристодан: <strong>{remaining} м³</strong> аз {batch?.volumeM3} м³
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div><label className="text-[11px] text-gray-400 block mb-1">Ҳаҷми ин рейс (м³)*</label>
              <input type="number" max={remaining} className={inp} value={form.vol} onChange={e=>setForm(f=>({...f,vol:+e.target.value}))}/></div>
            <div><label className="text-[11px] text-gray-400 block mb-1">Сана</label>
              <input type="date" className={inp} value={form.date} onChange={e=>setForm(f=>({...f,date:e.target.value}))}/></div>
          </div>
          <div><label className="text-[11px] text-gray-400 block mb-1">Ронанда</label>
            <input className={inp} value={form.driver} onChange={e=>setForm(f=>({...f,driver:e.target.value}))} placeholder="Раҳимов Б."/></div>
          <div><label className="text-[11px] text-gray-400 block mb-1">Рақами мошин</label>
            <input className={inp} value={form.plate} onChange={e=>setForm(f=>({...f,plate:e.target.value}))} placeholder="0000 ТЖ 00"/></div>
          <div><label className="text-[11px] text-gray-400 block mb-1">Эзоҳ</label>
            <input className={inp} value={form.notes} onChange={e=>setForm(f=>({...f,notes:e.target.value}))}/></div>
          <div className="bg-gray-50 rounded-xl px-3 py-2 flex justify-between text-[12px]">
            <span className="text-gray-500">Маблағи ин рейс:</span>
            <span className="font-semibold">{(form.vol*(batch?.pricePerM3??0)).toLocaleString()} TJS</span>
          </div>
        </div>
        <div className="px-5 pb-5 flex gap-2">
          <button onClick={onClose} className="flex-1 py-2 border border-gray-200 rounded-xl text-[12px]">Бекор</button>
          <button onClick={save} className="flex-1 py-2 pr-cta-btn text-white rounded-xl text-[12px] font-semibold hover:bg-gray-800">
            ✓ Сабт + Борхат чоп кардан
          </button>
        </div>
      </div>
    </div>
  );
}

/* ── New Order Form ── */
// Density for unit conversion (kg → т for Қум and Шағал)
// These can be adjusted by weather/season
const DEFAULT_DENSITY: Record<string,{kgPerM3:number; storageUnit:"т"|"кг"|"м³"|"л"}> = {
  m1: { kgPerM3: 1000, storageUnit:"т" }, // Цемент: хранится в т, рецепт в кг/м³
  m2: { kgPerM3: 1600, storageUnit:"т" }, // Қум: хранится в т, рецепт в кг/м³
  m3: { kgPerM3: 1400, storageUnit:"т" }, // Шағал: хранится в т, рецепт в кг/м³
  m4: { kgPerM3:    1, storageUnit:"кг"}, // Пластификатор: кг
  m5: { kgPerM3:    1, storageUnit:"м³"}, // Об
};

// Default recipes (кг на 1 м³ бетона)
const RECIPE_KG: Record<string,Record<string,number>> = {
  "Бетон М200": { m1:280, m2:800,  m3:1050, m4:2.8, m5:0.19 },
  "Бетон М300": { m1:350, m2:700,  m3:1100, m4:3.5, m5:0.19 },
  "Бетон М400": { m1:420, m2:650,  m3:1150, m4:4.2, m5:0.18 },
  "Бетон М500": { m1:500, m2:600,  m3:1200, m4:5.0, m5:0.18 },
};

function NewOrderForm({materials,projects,addBatch,onSaved,recipes}:any) {
  const DENSITY_KEY = "burji-density-v1";
  const loadDensity = () => {
    try { return {...DEFAULT_DENSITY,...JSON.parse(localStorage.getItem(DENSITY_KEY)||"{}")}; }
    catch { return DEFAULT_DENSITY; }
  };

  const [form,setForm]=useState({
    batchNumber:"",date:today(),productType:"Бетон М300",
    volumeM3:20,destination:"",destinationType:"project" as const,
    pricePerM3:580,driverName:"",notes:"",
  });
  const [density,setDensity]=useState<Record<string,any>>(loadDensity);
  const [showDensity,setShowDensity]=useState(false);

  const ff=(k:string)=>(v:any)=>setForm(p=>({...p,[k]:v}));

  // Get recipe for selected grade - check store recipes first, then hardcoded
  const storeRecipe = (recipes||[]).find((r:any)=>{
    const g = r.grade?.startsWith("Бетон") ? r.grade : "Бетон "+(r.grade||"");
    return g === form.productType;
  });
  const recipe = RECIPE_KG[form.productType] ?? (storeRecipe ? {
    m1: storeRecipe.cement||0,
    m2: storeRecipe.sand||0,
    m3: storeRecipe.gravel||0,
    m4: storeRecipe.additive||0,
    m5: storeRecipe.water||0,
  } : RECIPE_KG["Бетон М300"]);

  // Calculate consumption per material using recipe + density conversion
  const calcConsumption = (matId:string) => {
    const kgPerM3 = recipe[matId] ?? 0;
    const totalKg  = kgPerM3 * form.volumeM3;
    const d = density[matId] ?? DEFAULT_DENSITY[matId];
    if (!d) return { qty: 0, unit: "кг", kg: totalKg };
    if (d.storageUnit === "т") return { qty: +(totalKg/1000).toFixed(3), unit:"т", kg: totalKg };
    if (d.storageUnit === "м³") return { qty: +(totalKg/d.kgPerM3).toFixed(3), unit:"м³", kg: totalKg };
    return { qty: totalKg, unit:"кг", kg: totalKg };
  };

  const saveDensity = (matId:string, val:number) => {
    const updated = {...density,[matId]:{...density[matId],kgPerM3:val}};
    setDensity(updated);
    localStorage.setItem(DENSITY_KEY, JSON.stringify(updated));
  };

  const totalCost = form.volumeM3 * form.pricePerM3;

  const submit=()=>{
    if(!form.batchNumber||!form.destination){alert("Рақам ва ҷойи фиристоданро ворид кунед");return;}
    // Build materials list with correct units
    const mats = materials
      .filter((m:any)=>recipe[m.id]!==undefined)
      .map((m:any)=>{
        const c = calcConsumption(m.id);
        return { materialId:m.id, qty:c.qty, unit:c.unit, kgTotal:c.kg };
      });
    addBatch({...form,status:"planned",materials:mats,trips:[]});
    onSaved();
  };
  const inp="w-full px-3 py-2 border border-gray-100 rounded-xl text-[12px]";
  const matList = materials.filter((m:any)=>m.category==="concrete_raw");

  return (
    <div className="bg-white border border-gray-100 rounded-2xl p-5 max-w-lg">
      <div className="text-[14px] font-semibold mb-4">Дархости истеҳсоли нав</div>
      <div className="space-y-3">
        <div className="grid grid-cols-2 gap-3">
          <div><label className="text-[11px] text-gray-400 block mb-1">Рақами дархост*</label>
            <input className={inp} value={form.batchNumber} onChange={e=>ff("batchNumber")(e.target.value)} placeholder="Д-2026-001"/></div>
          <div><label className="text-[11px] text-gray-400 block mb-1">Сана</label>
            <input type="date" className={inp} value={form.date} onChange={e=>ff("date")(e.target.value)}/></div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div><label className="text-[11px] text-gray-400 block mb-1">Навъи бетон</label>
            <select className={inp} value={form.productType} onChange={e=>ff("productType")(e.target.value)}>
              {[...Object.keys(RECIPE_KG), ...(recipes||[]).filter((r:any)=>r.grade&&!RECIPE_KG[r.grade]&&!RECIPE_KG["Бетон "+r.grade]).map((r:any)=>r.grade.startsWith("Бетон")?r.grade:"Бетон "+r.grade)].map(g=><option key={g}>{g}</option>)}
            </select></div>
          <div><label className="text-[11px] text-gray-400 block mb-1">Ҳаҷми умумӣ (м³)</label>
            <input type="number" min="1" className={inp} value={form.volumeM3} onChange={e=>ff("volumeM3")(+e.target.value)}/></div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div><label className="text-[11px] text-gray-400 block mb-1">Навъи гиранда</label>
            <select className={inp} value={form.destinationType} onChange={e=>ff("destinationType")(e.target.value)}>
              <option value="project">Объект</option>
              <option value="client">Клиент</option>
            </select></div>
          <div><label className="text-[11px] text-gray-400 block mb-1">{form.destinationType==="project"?"Объект*":"Клиент*"}</label>
            {form.destinationType==="project"?(
              <select className={inp} value={form.destination} onChange={e=>ff("destination")(e.target.value)}>
                <option value="">Интихоб кунед</option>
                {projects.filter((p:any)=>p.status==="active").map((p:any)=>(
                  <option key={p.id} value={p.name}>{p.icon} {p.name}</option>
                ))}
              </select>
            ):(
              <input className={inp} value={form.destination} onChange={e=>ff("destination")(e.target.value)} placeholder="Алиф Строй"/>
            )}
          </div>
        </div>
        <div><label className="text-[11px] text-gray-400 block mb-1">Нарх/м³ (TJS)</label>
          <input type="number" className={inp} value={form.pricePerM3} onChange={e=>ff("pricePerM3")(+e.target.value)}/></div>

        {/* Material consumption preview */}
        <div className="bg-amber-50 border border-amber-100 rounded-xl px-4 py-3 text-[12px]">
          <div className="flex items-center justify-between mb-2">
            <span className="font-semibold text-amber-800">Истеъмоли ашё — {form.volumeM3} м³ {form.productType}:</span>
            <button type="button" onClick={()=>setShowDensity(s=>!s)}
              className="text-[10px] px-2 py-1 bg-amber-200 text-amber-800 rounded-lg hover:bg-amber-300">
              ⚙️ Зичӣ
            </button>
          </div>
          <div className="space-y-1">
            {matList.map((m:any)=>{
              const cons = calcConsumption(m.id);
              const kgPerM3 = recipe[m.id] ?? 0;
              return (
                <div key={m.id} className="flex items-center justify-between">
                  <span className="text-amber-700">{m.icon} {m.name}</span>
                  <div className="text-right">
                    <span className="font-semibold text-amber-900">
                      {cons.qty.toLocaleString("ru")} {cons.unit}
                    </span>
                    <span className="text-amber-500 ml-1 text-[10px]">
                      ({kgPerM3} кг/м³)
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
          <div className="mt-2 pt-2 border-t border-amber-200 font-semibold text-amber-800">
            Умумии маблағ: {totalCost.toLocaleString()} TJS
          </div>
        </div>

        {/* Density settings panel */}
        {showDensity&&(
          <div className="bg-blue-50 border border-blue-100 rounded-xl px-4 py-3">
            <div className="text-[11px] font-semibold text-blue-800 mb-2">
              ⚙️ Зичии ашё (кг/м³) — танзим аз рӯи обу ҳаво
            </div>
            <div className="space-y-2">
              {[
                {id:"m2", name:"Қум",    min:1500, max:1800, def:1600},
                {id:"m3", name:"Шағал",  min:1300, max:1600, def:1400},
              ].map(mat=>(
                <div key={mat.id} className="flex items-center gap-2">
                  <span className="text-[11px] text-blue-700 w-16">{mat.name}</span>
                  <input type="range" min={mat.min} max={mat.max} step="10"
                    value={density[mat.id]?.kgPerM3 ?? mat.def}
                    onChange={e=>saveDensity(mat.id,+e.target.value)}
                    className="flex-1"/>
                  <span className="text-[11px] font-semibold text-blue-800 w-20 text-right">
                    {density[mat.id]?.kgPerM3 ?? mat.def} кг/м³
                  </span>
                </div>
              ))}
            </div>
            <div className="text-[10px] text-blue-500 mt-1">
              Қум хушк: ~1500 · Намнок: ~1700-1800 · Шағал хушк: ~1300 · Намнок: ~1500
            </div>
          </div>
        )}

        <div className="text-[11px] text-gray-400 bg-blue-50 rounded-xl px-3 py-2">
          💡 Баъди сохтан метавонед рейс ба рейс фиристоед. Ҳар рейс — алоҳида борхат.
        </div>
        <button onClick={submit} className="w-full py-2.5 pr-cta-btn text-white rounded-xl text-[13px] font-semibold hover:bg-gray-800">
          Дархост сохтан
        </button>
      </div>
    </div>
  );
}

/* ── Concrete Recipe Modal ── */
function ConcreteRecipeModal({onClose,recipes,addRecipe,updateRecipe}:any) {
  const DEFAULT=[
    {id:"r1",grade:"М200",cement:280,sand:800,gravel:1050,water:190,additive:2.8},
    {id:"r2",grade:"М300",cement:350,sand:700,gravel:1100,water:185,additive:3.5},
    {id:"r3",grade:"М400",cement:420,sand:650,gravel:1150,water:180,additive:4.2},
    {id:"r4",grade:"М500",cement:500,sand:600,gravel:1200,water:175,additive:5.0},
  ];
  const RECIPES=recipes&&recipes.length>0?recipes:DEFAULT;
  const [volume,setVolume]=useState(1);
  const [editId,setEditId]=useState<string|null>(null);
  const [editForm,setEditForm]=useState<any>(null);
  const [showNew,setShowNew]=useState(false);
  const [newForm,setNewForm]=useState({grade:"",cement:0,sand:0,gravel:0,water:0,additive:0});
  const COLORS:Record<number,string>={200:"#bfdbfe",300:"#bbf7d0",400:"#fde68a",500:"#fca5a5"};

  return (
    <div className="fixed inset-0 bg-black/30 z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl w-full max-w-2xl overflow-hidden" style={{maxHeight:"90vh",overflowY:"auto"}}>
        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100 sticky top-0 bg-white">
          <span className="text-[14px] font-semibold">🧪 Рецепти марки бетон</span>
          <div className="flex items-center gap-3">
            <label className="text-[12px] text-gray-500">Ҳаҷм (м³):</label>
            <input type="number" min="1" max="500" value={volume} onChange={e=>setVolume(+e.target.value||1)}
              className="w-20 px-2 py-1 border border-gray-200 rounded-lg text-[12px]"/>
            <button onClick={onClose} className="text-gray-400 w-7 h-7 flex items-center justify-center rounded-lg hover:bg-gray-100">✕</button>
          </div>
        </div>
        <div className="p-5">
          <div className="grid grid-cols-2 gap-3 mb-4">
            {RECIPES.map((r:any)=>{
              const grade=+r.grade.replace(/\D/g,"");
              return (
                <div key={r.id} className="rounded-2xl p-4 border border-gray-100" style={{background:COLORS[grade]??"#f5f5f5"}}>
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-[15px] font-bold">{r.grade}</span>
                    <div className="flex gap-1">
                      {updateRecipe&&<button onClick={()=>{setEditId(r.id);setEditForm({...r});}}
                        className="text-[10px] px-2 py-0.5 border border-gray-300 rounded-lg bg-white hover:bg-gray-50">Таҳрир</button>}
                    </div>
                  </div>
                  {editId===r.id&&editForm?(
                    <div className="space-y-1.5">
                      {[["grade","Навъ"],["cement","Цемент кг"],["sand","Қум кг"],["gravel","Шағал кг"],["water","Об л"],["additive","Пластификатор кг"]].map(([k,l])=>(
                        <div key={k} className="flex items-center gap-2">
                          <span className="text-[10px] text-gray-500 w-24">{l}</span>
                          <input type={k==="grade"?"text":"number"} className="flex-1 px-2 py-1 border border-gray-300 rounded-lg text-[11px] bg-white"
                            value={editForm[k]} onChange={e=>setEditForm((f:any)=>({...f,[k]:k==="grade"?e.target.value:+e.target.value}))}/>
                        </div>
                      ))}
                      <div className="flex gap-1.5 mt-1">
                        <button onClick={()=>{if(updateRecipe&&r.id)updateRecipe(r.id,editForm);setEditId(null);}} className="flex-1 py-1 pr-cta-btn text-white rounded-lg text-[11px]">Сабт</button>
                        <button onClick={()=>setEditId(null)} className="flex-1 py-1 border border-gray-300 rounded-lg text-[11px] bg-white">Бекор</button>
                      </div>
                    </div>
                  ):(
                    <div className="space-y-1.5">
                      {[["Цемент",r.cement,"кг"],["Қум",r.sand,"кг"],["Шағал",r.gravel,"кг"],["Об",r.water,"л"],["Пластификатор",r.additive,"кг"]].map(([l,q,u])=>(
                        <div key={l as string} className="flex justify-between text-[12px]">
                          <span className="text-gray-600">{l}</span>
                          <span className="font-semibold">{((q as number)*volume).toLocaleString("ru")} {u}</span>
                        </div>
                      ))}
                      <div className="text-[10px] text-gray-500 pt-1 border-t border-gray-300">
                        Ц:{r.cement}/Қ:{r.sand}/Ш:{r.gravel} · 1м³
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
          {showNew?(
            <div className="bg-white border border-gray-200 rounded-xl p-4 mb-3">
              <div className="text-[12px] font-semibold mb-2">Рецепти нав</div>
              <div className="grid grid-cols-2 gap-2">
                {[["grade","Навъ (масалан М600)"],["cement","Цемент кг/м³"],["sand","Қум кг/м³"],["gravel","Шағал кг/м³"],["water","Об л/м³"],["additive","Пластификатор кг/м³"]].map(([k,l])=>(
                  <div key={k}><label className="text-[10px] text-gray-400 block mb-0.5">{l}</label>
                    <input type={k==="grade"?"text":"number"} className="w-full px-2 py-1.5 border border-gray-100 rounded-lg text-[11px]"
                      value={(newForm as any)[k]} onChange={e=>setNewForm((f:any)=>({...f,[k]:k==="grade"?e.target.value:+e.target.value}))}/></div>
                ))}
              </div>
              <div className="flex gap-2 mt-2">
                <button onClick={()=>{if(addRecipe&&newForm.grade)addRecipe(newForm);setShowNew(false);setNewForm({grade:"",cement:0,sand:0,gravel:0,water:0,additive:0});}} className="flex-1 py-2 pr-cta-btn text-white rounded-xl text-[12px] font-medium">Илова</button>
                <button onClick={()=>setShowNew(false)} className="px-4 py-2 border border-gray-200 rounded-xl text-[12px]">Бекор</button>
              </div>
            </div>
          ):(
            <button onClick={()=>setShowNew(true)} className="w-full py-2 border border-dashed border-gray-300 rounded-xl text-[12px] text-gray-500 hover:bg-gray-50">
              + Рецепти нав илова кардан
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

/* ── Borhat Modal ── */
function BorhatModal({batch,trip,onClose}:{batch:any;trip?:any;onClose:()=>void}) {
  const tripNum  = trip?.tripNum??1;
  const tripVol  = trip?.vol??batch.volumeM3;
  const allTrips = batch.trips?.length??1;
  const borhatNum = `БХ-${batch.batchNumber}-${String(tripNum).padStart(2,"0")}`;
  const dateStr  = new Date().toLocaleDateString("ru",{day:"numeric",month:"long",year:"numeric"});

  const printBorhat = (forDriver=false) => {
    const iframe=document.createElement("iframe");
    iframe.style.cssText="position:fixed;top:-9999px;left:-9999px;width:0;height:0;border:0;";
    document.body.appendChild(iframe);
    const doc=iframe.contentWindow?.document;
    if(!doc)return;
    doc.open();
    doc.write(generateBorhatHTML(batch,trip,borhatNum,tripVol,tripNum,allTrips,dateStr,forDriver));
    doc.close();
    setTimeout(()=>{iframe.contentWindow?.print();setTimeout(()=>document.body.removeChild(iframe),2000);},500);
  };

  return (
    <div className="fixed inset-0 bg-black/30 z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl w-full max-w-2xl overflow-hidden" style={{maxHeight:"90vh",overflowY:"auto"}}>
        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100 sticky top-0 bg-white">
          <div>
            <span className="text-[14px] font-semibold">Борхат № {borhatNum}</span>
            {trip&&<span className="text-[12px] text-gray-400 ml-2">Рейс {tripNum} аз {allTrips}</span>}
          </div>
          <div className="flex gap-2">
            <button onClick={()=>printBorhat(false)} className="px-3 py-1.5 pr-cta-btn text-white rounded-lg text-[12px] font-medium">🖨 Пурра чоп</button>
            <button onClick={()=>printBorhat(true)} className="px-3 py-1.5 border border-gray-200 rounded-lg text-[12px] hover:bg-gray-50">🚚 Барои ронанда</button>
            <button onClick={onClose} className="text-gray-400 w-7 h-7 flex items-center justify-center rounded-lg hover:bg-gray-100">✕</button>
          </div>
        </div>
        {/* Preview */}
        <div className="p-5">
          <div dangerouslySetInnerHTML={{__html:generateBorhatPreview(batch,trip,borhatNum,tripVol,tripNum,allTrips,dateStr)}}/>
          <div className="mt-4 bg-blue-50 rounded-xl px-4 py-2.5 text-[11px] text-blue-700">
            «Пурра чоп» — барои ҳисобдор (ба ду нусха: ширкат + харидор)<br/>
            «Барои ронанда» — бе нарх ва маблағ, танҳо маълумоти техникӣ
          </div>
        </div>
      </div>
    </div>
  );
}

function generateBorhatPreview(batch:any,trip:any,borhatNum:string,tripVol:number,tripNum:number,allTrips:number,dateStr:string):string {
  return `
    <div style="font-family:Arial,sans-serif;font-size:11px;border:1px solid #e5e5e3;border-radius:12px;overflow:hidden;">
      <div style="background:#1a1a1a;color:#fff;padding:10px 14px;display:flex;justify-content:space-between;align-items:center;">
        <div style="font-size:13px;font-weight:700;">БОРХАТ БАРОИ РАСОДИНАИ БЕТОН</div>
        <div style="text-align:right;"><div style="font-size:12px;font-weight:700;">№ ${borhatNum}</div><div style="font-size:10px;opacity:.7;">${dateStr}</div></div>
      </div>
      <div style="padding:12px 14px;">
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:10px;font-size:11px;">
          <div><span style="color:#888;">Дархост №:</span> <b>${batch.batchNumber}</b></div>
          <div><span style="color:#888;">Навъи бетон:</span> <b>${batch.productType}</b></div>
          <div><span style="color:#888;">Гиранда:</span> <b>${batch.destination??"—"}</b></div>
          <div><span style="color:#888;">Ҳаҷм (ин рейс):</span> <b>${tripVol} м³</b></div>
          ${trip?`<div><span style="color:#888;">Ронанда:</span> <b>${trip.driver??"—"}</b></div><div><span style="color:#888;">Мошин:</span> <b>${trip.plate??"—"}</b></div>`:""}
          <div><span style="color:#888;">Рейс:</span> <b>${tripNum} аз ${allTrips}</b></div>
          <div><span style="color:#888;">Нарх/м³:</span> <b>${batch.pricePerM3?.toLocaleString()} TJS</b></div>
        </div>
        <div style="background:#f8f8f8;border-radius:8px;padding:8px 12px;display:flex;justify-content:space-between;">
          <span style="color:#555;">Маблағи ин рейс:</span>
          <span style="font-size:13px;font-weight:700;">${(tripVol*batch.pricePerM3).toLocaleString()} TJS</span>
        </div>
      </div>
    </div>`;
}

function generateBorhatHTML(batch:any,trip:any,borhatNum:string,tripVol:number,tripNum:number,allTrips:number,dateStr:string,forDriver:boolean):string {
  const logo = COMPANY.logo;
  const financial = !forDriver;

  const copySection = (copyLabel:string, showFinance:boolean) => `
    <div style="width:100%;min-height:${forDriver?"250mm":"128mm"};padding:8mm 10mm;box-sizing:border-box;font-family:Arial,sans-serif;font-size:10pt;color:#000;">
      <div style="display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:8px;padding-bottom:8px;border-bottom:2px solid #000;">
        <div style="display:flex;align-items:center;gap:10px;">
          <img src="${logo}" style="width:48px;height:48px;object-fit:contain;" onerror="this.style.display='none'"/>
          <div>
            <div style="font-size:13pt;font-weight:700;letter-spacing:.5px;">ҶДММ «БУРҶИ БОХТАР»</div>
            <div style="font-size:8pt;color:#555;">Ширкати сохтмонӣ · ИНН ${COMPANY.inn}</div>
          </div>
        </div>
        <div style="text-align:right;">
          <div style="font-size:12pt;font-weight:700;letter-spacing:1px;">БОРХАТ</div>
          <div style="font-size:11pt;font-weight:700;">БАРОИ РАСОДИНАИ БЕТОН</div>
          <div style="font-size:10pt;">№ ${borhatNum}</div>
          <div style="font-size:9pt;color:#555;">${dateStr}</div>
          ${!forDriver?`<div style="font-size:8pt;border:1px solid #ccc;border-radius:3px;padding:1px 5px;margin-top:2px;">${copyLabel}</div>`:""}
        </div>
      </div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-bottom:8px;font-size:10pt;">
        <div style="display:flex;gap:6px;"><span style="color:#777;min-width:80px;">Дархост №:</span><b>${batch.batchNumber}</b></div>
        <div style="display:flex;gap:6px;"><span style="color:#777;min-width:80px;">Навъи бетон:</span><b>${batch.productType}</b></div>
        <div style="display:flex;gap:6px;"><span style="color:#777;min-width:80px;">Гиранда:</span><b>${batch.destination??"—"}</b></div>
        <div style="display:flex;gap:6px;"><span style="color:#777;min-width:80px;">Ҳаҷм:</span><b>${tripVol} м³</b></div>
        <div style="display:flex;gap:6px;"><span style="color:#777;min-width:80px;">Ронанда:</span><b>${trip?.driver??batch.driverName??"—"}</b></div>
        <div style="display:flex;gap:6px;"><span style="color:#777;min-width:80px;">Мошин:</span><b>${trip?.plate??"—"}</b></div>
        <div style="display:flex;gap:6px;"><span style="color:#777;min-width:80px;">Рейс:</span><b>${tripNum} аз ${allTrips}</b></div>
        <div style="display:flex;gap:6px;"><span style="color:#777;min-width:80px;">Санаи рейс:</span><b>${trip?.date??batch.date}</b></div>
      </div>
      <table style="width:100%;border-collapse:collapse;margin-bottom:8px;font-size:10pt;">
        <thead>
          <tr style="background:#f0f0f0;">
            <th style="border:1px solid #bbb;padding:4px 6px;text-align:left;">Маҳсулот</th>
            <th style="border:1px solid #bbb;padding:4px 6px;text-align:center;">Ягон</th>
            <th style="border:1px solid #bbb;padding:4px 6px;text-align:right;">Ҳаҷм</th>
            ${showFinance?`<th style="border:1px solid #bbb;padding:4px 6px;text-align:right;">Нарх/м³</th>
            <th style="border:1px solid #bbb;padding:4px 6px;text-align:right;">Маблағ</th>`:""}
          </tr>
        </thead>
        <tbody>
          <tr>
            <td style="border:1px solid #bbb;padding:4px 6px;font-weight:600;">${batch.productType}</td>
            <td style="border:1px solid #bbb;padding:4px 6px;text-align:center;">м³</td>
            <td style="border:1px solid #bbb;padding:4px 6px;text-align:right;">${tripVol}</td>
            ${showFinance?`<td style="border:1px solid #bbb;padding:4px 6px;text-align:right;">${batch.pricePerM3?.toLocaleString()}</td>
            <td style="border:1px solid #bbb;padding:4px 6px;text-align:right;font-weight:700;">${(tripVol*batch.pricePerM3).toLocaleString()} TJS</td>`:""}
          </tr>
          ${showFinance?`<tr style="background:#f8f8f8;font-weight:700;">
            <td colspan="4" style="border:1px solid #bbb;padding:4px 6px;text-align:right;">ҶАМЪ:</td>
            <td style="border:1px solid #bbb;padding:4px 6px;text-align:right;">${(tripVol*batch.pricePerM3).toLocaleString()} TJS</td>
          </tr>`:""}
        </tbody>
      </table>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:30px;margin-top:12px;">
        <div>
          <div style="font-size:9pt;color:#666;margin-bottom:8px;">Ба ихтиёр дод (Фурӯшанда)</div>
          <div style="border-bottom:1px solid #000;margin-bottom:3px;height:20px;"></div>
          <div style="font-size:8.5pt;color:#888;">${COMPANY.director}</div>
          <div style="width:80px;border-bottom:1px solid #000;margin-top:10px;margin-bottom:3px;"></div>
          <div style="font-size:8.5pt;color:#888;">сана</div>
        </div>
        <div>
          <div style="font-size:9pt;color:#666;margin-bottom:8px;">Қабул кард (Гиранда / Ронанда)</div>
          <div style="border-bottom:1px solid #000;margin-bottom:3px;height:20px;"></div>
          <div style="font-size:8.5pt;color:#888;">имзо / насаб</div>
          <div style="width:80px;border-bottom:1px solid #000;margin-top:10px;margin-bottom:3px;"></div>
          <div style="font-size:8.5pt;color:#888;">сана</div>
        </div>
      </div>
      <div style="margin-top:10px;text-align:center;font-size:8pt;color:#aaa;border-top:0.5px solid #ddd;padding-top:6px;">
        ${COMPANY.name} · ИНН ${COMPANY.inn} · ${COMPANY.bank} · Борхат аз лаҳзаи имзо эътибор дорад
      </div>
    </div>`;

  if (forDriver) {
    return `<!DOCTYPE html><html><head><meta charset="utf-8"><style>@page{size:A4;margin:0}body{margin:0;background:#fff;}@media print{-webkit-print-color-adjust:exact;print-color-adjust:exact;}</style></head><body>${copySection("Барои ронанда",false)}</body></html>`;
  }
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><style>@page{size:A4;margin:0}body{margin:0;background:#fff;}.copy{border-bottom:1.5px dashed #888;}.copy:last-child{border-bottom:none;}@media print{-webkit-print-color-adjust:exact;print-color-adjust:exact;}</style></head><body>
    <div class="copy">${copySection("Нусхаи ширкат",true)}</div>
    <div class="copy">${copySection("Нусхаи харидор",true)}</div>
  </body></html>`;
}

/* ── RawMaterialReceiptModal ── */
function RawMaterialReceiptModal({stock,suppliers,onClose,onSubmit}:any) {
  const [itemId,setItemId]=useState(stock[0]?.id??"");
  const [qty,setQty]=useState("");
  const [price,setPrice]=useState("");
  const [suppId,setSuppId]=useState("");
  const [note,setNote]=useState("");
  const item=stock.find((s:any)=>s.id===itemId);
  const inp="w-full px-3 py-2 border border-gray-100 rounded-xl text-[12px]";
  return (
    <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl w-full max-w-sm shadow-xl">
        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100">
          <span className="text-[14px] font-semibold">+ Воридоти ашёи хом</span>
          <button onClick={onClose} className="text-gray-400 text-xl">✕</button>
        </div>
        <div className="p-5 space-y-3">
          <div><label className="text-[11px] text-gray-400 block mb-1">Ашёи хом</label>
            <select className={inp} value={itemId} onChange={e=>setItemId(e.target.value)}>
              {stock.map((s:any)=><option key={s.id} value={s.id}>{s.icon} {s.name} (мавҷуд: {s.currentQty} {s.unit})</option>)}
            </select></div>
          <div className="grid grid-cols-2 gap-2">
            <div><label className="text-[11px] text-gray-400 block mb-1">Миқдор ({item?.unit})*</label>
              <input type="number" inputMode="numeric" className={inp} value={qty} onChange={e=>setQty(e.target.value)} placeholder="0"/></div>
            <div><label className="text-[11px] text-gray-400 block mb-1">Нарх/ягон (TJS)</label>
              <input type="number" inputMode="numeric" className={inp} value={price} onChange={e=>setPrice(e.target.value)} placeholder={String(item?.pricePerUnit??0)}/></div>
          </div>
          <div><label className="text-[11px] text-gray-400 block mb-1">Таъминкор</label>
            <select className={inp} value={suppId} onChange={e=>setSuppId(e.target.value)}>
              <option value="">— интихоб кунед —</option>
              {suppliers.map((s:any)=><option key={s.id} value={s.id}>{s.name}</option>)}
            </select></div>
          <div><label className="text-[11px] text-gray-400 block mb-1">Эзоҳ</label>
            <input className={inp} value={note} onChange={e=>setNote(e.target.value)} placeholder="Рақами фармоиш..."/></div>
          {+qty>0&&<div className="bg-green-50 rounded-xl px-3 py-2 flex justify-between text-[12px]">
            <span className="text-gray-500">Умумии арзиш:</span>
            <span className="font-semibold text-green-700">{(+qty*(+price||item?.pricePerUnit||0)).toLocaleString()} TJS</span>
          </div>}
        </div>
        <div className="px-5 pb-5 flex gap-2">
          <button onClick={onClose} className="flex-1 py-2 border border-gray-200 rounded-xl text-[12px]">Бекор</button>
          <button onClick={()=>{if(!qty||!itemId)return;onSubmit(itemId,+qty,+price||0,suppId,note);}}
            className="flex-1 py-2 bg-green-600 text-white rounded-xl text-[12px] font-semibold hover:bg-green-700">✓ Воридот</button>
        </div>
      </div>
    </div>
  );
}
