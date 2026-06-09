"use client";
import React, { useState, useEffect } from "react";
import { useStore } from "@/lib/store";
import { useAuthStore } from "@/lib/authStore";
import { today } from "@/lib/utils";

const CATS: Record<string,{label:string;color:string}> = {
  materials:  { label:"Ашёи хом",   color:"#8b5cf6" },
  transport:  { label:"Нақлиёт",    color:"#f97316" },
  production: { label:"Истеҳсолот", color:"#3b82f6" },
  utilities:  { label:"Коммуналӣ",  color:"#06b6d4" },
  admin:      { label:"Идора",      color:"#94a3b8" },
  other:      { label:"Дигар",      color:"#64748b" },
};

function getYesterday(): string {
  const d = new Date(); d.setDate(d.getDate()-1);
  return d.toISOString().slice(0,10);
}

type Screen = "home"|"add"|"edit";
const EMPTY_FORM = {
  description:"", amount:"", currency:"TJS" as "TJS"|"USD",
  category:"materials", qty:"", unit:"", receiptNote:"", projectId:"",
};

export default function AgentPage() {
  const [mounted,  setMounted]  = useState(false);
  const [screen,   setScreen]   = useState<Screen>("home");
  const [editId,   setEditId]   = useState<string|null>(null);
  const [form,     setForm]     = useState(EMPTY_FORM);
  const [saved,    setSaved]    = useState(false);

  const { currentUser, isLoggedIn } = useAuthStore();
  const store = useStore();
  const { projects, addTx, updateTx, financeTx, usdRate } = store;
  const agentAdvances = (store as any).agentAdvances ?? [];
  const loadAgentAdvances = (store as any).loadAgentAdvances;

  useEffect(() => {
    useAuthStore.persist.rehydrate();
    useStore.persist.rehydrate();
    setMounted(true);
  }, []);

  // Load fresh data from Supabase on mount
  useEffect(() => {
    if (!mounted) return;
    // Load advances
    if (loadAgentAdvances) loadAgentAdvances();
    // Also reload all financeTx to get latest expenses
    const s = useStore.getState() as any;
    if (s.loadFromDB && !s._loading) s.loadFromDB();
  }, [mounted]);

  if (!mounted || !isLoggedIn) return null;

  const myId     = currentUser?.id ?? "";
  const myName   = currentUser?.name ?? "Таъминотчӣ";
  const todayStr = today();
  const yestStr  = getYesterday();

  // My expenses from finance_tx (stored in Supabase)
  const myExps = financeTx
    .filter((t:any) => {
      if (t.type !== "expense") return false;
      if (t.agentId === myId) return true;
      if (!t.agentId && t.createdBy === myName) return true;
      return false;
    })
    .sort((a:any,b:any) => (b.date||"").localeCompare(a.date||""));

  const todayExps = myExps.filter((e:any) => (e.date||"").slice(0,10) === todayStr);
  const yestExps  = myExps.filter((e:any) => (e.date||'').slice(0,10) === yestStr);

  // My advances from Supabase
  const myAdvsTJS = agentAdvances
    .filter((a:any) => a.agentId === myId)
    .filter((a:any) => a.currency === "TJS" || !a.currency)
    .reduce((s:number,a:any) => s+a.amount, 0);
  const myAdvsUSD = agentAdvances
    .filter((a:any) => a.agentId === myId)
    .filter((a:any) => a.currency === "USD")
    .reduce((s:number,a:any) => s+a.amount, 0);

  // Only count TJS expenses for TJS spent, USD expenses for USD spent
  const spentTJS = myExps
    .filter((e:any) => e.currency !== "USD")
    .reduce((s:number,e:any) => s+(e.amountTJS||e.amount||0), 0);
  const spentUSD = myExps
    .filter((e:any) => e.currency === "USD")
    .reduce((s:number,e:any) => s+e.amount, 0);

  const balTJS = myAdvsTJS - spentTJS;
  const balUSD = myAdvsUSD - spentUSD;

  const ff = (k:string) => (v:string) => setForm(p=>({...p,[k]:v}));

  const saveNew = () => {
    if (!form.description || !form.amount) { alert("Ном ва маблағро ворид кунед"); return; }
    const amt = +form.amount;
    const amtTJS = form.currency==="USD" ? Math.round(amt*usdRate) : amt;
    const amtUSD = form.currency==="USD" ? amt : Math.round((amt/usdRate)*100)/100;

    addTx({
      date: todayStr,
      type: "expense",
      category: form.category as any,
      amount: amt,
      currency: form.currency as any,
      amountTJS: amtTJS,
      amountUSD: amtUSD,
      description: form.description,
      projectId: form.projectId ? +form.projectId : undefined,
      createdBy: myName,
      agentId: myId,
      receiptNote: form.receiptNote||undefined,
    } as any);

    setForm(EMPTY_FORM);
    setSaved(true);
    setTimeout(() => { setSaved(false); setScreen("home"); }, 800);
  };

  const saveEdit = () => {
    if (!editId) return;
    const amt = +form.amount;
    const amtTJS = form.currency==="USD" ? Math.round(amt*usdRate) : amt;
    const amtUSD = form.currency==="USD" ? amt : Math.round((amt/usdRate)*100)/100;
    updateTx(editId, {
      description: form.description,
      amount: amt,
      currency: form.currency as any,
      amountTJS: amtTJS,
      amountUSD: amtUSD,
      category: form.category as any,
      receiptNote: form.receiptNote||undefined,
    } as any);
    setEditId(null);
    setForm(EMPTY_FORM);
    setScreen("home");
  };

  const openEdit = (e:any) => {
    setEditId(e.id);
    setForm({
      description: e.description||"",
      amount: String(e.amount||0),
      currency: e.currency||"TJS",
      category: e.category||"materials",
      qty:"", unit:"",
      receiptNote: e.receiptNote||"",
      projectId: String(e.projectId||""),
    });
    setScreen("edit");
  };

  const canEdit = (e:any) => (e.date||"").slice(0,10)===todayStr||(e.date||"").slice(0,10)===yestStr;

  // ── Styles ──
  const S = {
    page:  { minHeight:"100dvh", background:"#f5f5f3", display:"flex", flexDirection:"column" } as React.CSSProperties,
    hdr:   { background:"#fff", borderBottom:"1px solid #e5e5e5", padding:"16px 16px 12px", position:"sticky", top:0, zIndex:5 } as React.CSSProperties,
    inp:   { width:"100%", padding:"12px 14px", border:"1px solid #e0e0e0", borderRadius:12, fontSize:16, background:"#fafafa", color:"#1a1a1a", outline:"none", WebkitAppearance:"none" as any },
    label: { fontSize:13, color:"#666", display:"block", marginBottom:6 } as React.CSSProperties,
    field: { marginBottom:16 } as React.CSSProperties,
    btn:   { width:"100%", padding:16, background:"#1a1a1a", color:"#fff", border:"none", borderRadius:14, fontSize:16, fontWeight:500, cursor:"pointer" } as React.CSSProperties,
    btnSec:{ width:"100%", padding:16, background:"#fff", color:"#1a1a1a", border:"1px solid #e0e0e0", borderRadius:14, fontSize:16, cursor:"pointer" } as React.CSSProperties,
  };

  // ExpRow inline renderer (not a component to avoid closure issues)
  const renderExpRow = (e:any) => (
    <div key={e.id} style={{ display:"flex", alignItems:"center", padding:"13px 16px", borderBottom:"1px solid #f5f5f5" }}>
      <div style={{ width:10, height:10, borderRadius:"50%", background:CATS[e.category]?.color??"#ccc", flexShrink:0, marginRight:12 }}/>
      <div style={{ flex:1, minWidth:0 }}>
        <div style={{ fontSize:14, color:"#1a1a1a", overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap" }}>{e.description}</div>
        <div style={{ fontSize:12, color:"#888", marginTop:2 }}>
          {CATS[e.category]?.label}{e.receiptNote?` · ${e.receiptNote}`:""}
          <span style={{ marginLeft:6, fontSize:10, padding:"1px 5px", borderRadius:4, fontWeight:500,
            background:e.currency==="USD"?"#e3f2fd":"#e8f5e9",
            color:e.currency==="USD"?"#1565c0":"#2e7d32" }}>{e.currency||"TJS"}</span>
        </div>
      </div>
      <div style={{ textAlign:"right", marginRight:canEdit(e)?12:0 }}>
        <div style={{ fontSize:14, fontWeight:500, color:"#dc2626" }}>
          −{e.currency==="USD"?`$${e.amount}`:`${(e.amountTJS||e.amount||0).toLocaleString("ru")} TJS`}
        </div>
        {e.currency==="USD"&&<div style={{ fontSize:11, color:"#aaa" }}>≈{(e.amountTJS||0).toLocaleString("ru")} TJS</div>}
      </div>
      {canEdit(e)&&(
        <button onClick={()=>openEdit(e)} style={{ padding:"6px 12px", border:"1px solid #e0e0e0", borderRadius:8, background:"#fff", fontSize:13, cursor:"pointer", color:"#666", flexShrink:0 }}>✏️</button>
      )}
    </div>
  );

  // ── HOME ──
  if (screen==="home") return (
    <div style={S.page}>
      {/* ── Gradient hero header ── */}
      <div style={{
        background:"linear-gradient(115deg,#1e1b4b,#312e81,#4338ca,#1e1b4b)",
        backgroundSize:"300% 300%",animation:"agent-hero-pan 14s ease infinite",
        padding:"20px 16px 24px",position:"sticky",top:0,zIndex:5,
      }}>
        <style>{`@keyframes agent-hero-pan{0%{background-position:0% 50%}50%{background-position:100% 50%}100%{background-position:0% 50%}}`}</style>
        <div style={{fontSize:11,color:"rgba(255,255,255,.6)",fontWeight:700,letterSpacing:1.2,marginBottom:4}}>👤 ТАЪМИНОТЧӢ</div>
        <div style={{fontSize:20,fontWeight:800,color:"#fff",marginBottom:2}}>{myName}</div>
        <div style={{fontSize:12,color:"rgba(255,255,255,.6)"}}>{new Date().toLocaleDateString("ru",{day:"numeric",month:"long",year:"numeric"})}</div>
        <div style={{marginTop:16,display:"grid",gridTemplateColumns:"1fr 1fr 1fr",gap:10}}>
          <div style={{background:"rgba(255,255,255,.12)",borderRadius:14,padding:"10px 12px",backdropFilter:"blur(6px)"}}>
            <div style={{fontSize:9,color:"rgba(255,255,255,.65)",fontWeight:700,letterSpacing:.5,marginBottom:4}}>АВАНС TJS</div>
            <div style={{fontSize:18,fontWeight:800,color:"#fff"}}>{myAdvsTJS.toLocaleString("ru")}</div>
          </div>
          <div style={{background:"rgba(127,29,29,.35)",borderRadius:14,padding:"10px 12px",backdropFilter:"blur(6px)"}}>
            <div style={{fontSize:9,color:"rgba(255,255,255,.65)",fontWeight:700,letterSpacing:.5,marginBottom:4}}>ХАРҶ TJS</div>
            <div style={{fontSize:18,fontWeight:800,color:"#fca5a5"}}>{spentTJS.toLocaleString("ru")}</div>
          </div>
          <div style={{background:balTJS>=0?"rgba(21,128,61,.45)":"rgba(127,29,29,.45)",borderRadius:14,padding:"10px 12px",backdropFilter:"blur(6px)"}}>
            <div style={{fontSize:9,color:"rgba(255,255,255,.65)",fontWeight:700,letterSpacing:.5,marginBottom:4}}>БОҚИМОНДА</div>
            <div style={{fontSize:18,fontWeight:800,color:balTJS>=0?"#86efac":"#fca5a5"}}>{balTJS.toLocaleString("ru")}</div>
          </div>
        </div>
      </div>

      <div style={{ flex:1, padding:"12px 12px 100px", overflowY:"auto" }}>

        {/* Balance detail card (USD + extra info) */}
        <div style={{ background:"#fff", border:"1px solid #e5e5e5", borderRadius:16, padding:16, marginBottom:12 }}>
          {/* TJS row */}
          <div style={{ marginBottom:10 }}>
            <div style={{ fontSize:11, color:"#888", marginBottom:6, fontWeight:500, textTransform:"uppercase", letterSpacing:"0.05em" }}>TJS</div>
            <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:8, marginBottom:8 }}>
              <div style={{ background:"#f5f5f3", borderRadius:12, padding:"10px 14px" }}>
                <div style={{ fontSize:12, color:"#888", marginBottom:2 }}>Аванс</div>
                <div style={{ fontSize:18, fontWeight:500 }}>{myAdvsTJS.toLocaleString("ru")}</div>
              </div>
              <div style={{ background:"#fff5f5", borderRadius:12, padding:"10px 14px" }}>
                <div style={{ fontSize:12, color:"#888", marginBottom:2 }}>Харҷ</div>
                <div style={{ fontSize:18, fontWeight:500, color:"#dc2626" }}>{spentTJS.toLocaleString("ru")}</div>
              </div>
            </div>
            <div style={{ background:balTJS>=0?"#f0fdf4":"#fff5f5", borderRadius:12, padding:"10px 14px", display:"flex", justifyContent:"space-between" }}>
              <span style={{ fontSize:13, color:balTJS>=0?"#16a34a":"#dc2626" }}>Боқимонда</span>
              <span style={{ fontSize:18, fontWeight:500, color:balTJS>=0?"#16a34a":"#dc2626" }}>{balTJS.toLocaleString("ru")} TJS</span>
            </div>
          </div>

          {/* USD row */}
          {(myAdvsUSD>0||spentUSD>0)&&(
            <div style={{ borderTop:"1px solid #f0f0f0", paddingTop:10 }}>
              <div style={{ fontSize:11, color:"#888", marginBottom:6, fontWeight:500, textTransform:"uppercase", letterSpacing:"0.05em" }}>USD · 1$={usdRate} TJS</div>
              <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:8, marginBottom:8 }}>
                <div style={{ background:"#f5f5f3", borderRadius:12, padding:"10px 14px" }}>
                  <div style={{ fontSize:12, color:"#888", marginBottom:2 }}>Аванс</div>
                  <div style={{ fontSize:18, fontWeight:500 }}>${myAdvsUSD.toLocaleString("ru")}</div>
                </div>
                <div style={{ background:"#fff5f5", borderRadius:12, padding:"10px 14px" }}>
                  <div style={{ fontSize:12, color:"#888", marginBottom:2 }}>Харҷ</div>
                  <div style={{ fontSize:18, fontWeight:500, color:"#dc2626" }}>${spentUSD.toLocaleString("ru")}</div>
                </div>
              </div>
              <div style={{ background:balUSD>=0?"#f0fdf4":"#fff5f5", borderRadius:12, padding:"10px 14px", display:"flex", justifyContent:"space-between" }}>
                <span style={{ fontSize:13, color:balUSD>=0?"#16a34a":"#dc2626" }}>Боқимонда</span>
                <span style={{ fontSize:18, fontWeight:500, color:balUSD>=0?"#16a34a":"#dc2626" }}>${balUSD.toLocaleString("ru")}</span>
              </div>
            </div>
          )}
        </div>

        {/* Today */}
        {todayExps.length>0&&(
          <div style={{ background:"#fff", border:"1px solid #e5e5e5", borderRadius:16, overflow:"hidden", marginBottom:10 }}>
            <div style={{ padding:"12px 16px", borderBottom:"1px solid #f0f0f0", display:"flex", justifyContent:"space-between" }}>
              <span style={{ fontSize:14, fontWeight:500 }}>Имрӯз</span>
              <span style={{ fontSize:13, color:"#dc2626" }}>−{todayExps.reduce((s:number,e:any)=>s+(e.amountTJS||e.amount||0),0).toLocaleString("ru")} TJS</span>
            </div>
            {todayExps.map((e:any)=>renderExpRow(e))}
          </div>
        )}

        {/* Yesterday */}
        {yestExps.length>0&&(
          <div style={{ background:"#fff", border:"1px solid #e5e5e5", borderRadius:16, overflow:"hidden", marginBottom:10 }}>
            <div style={{ padding:"12px 16px", borderBottom:"1px solid #f0f0f0", display:"flex", justifyContent:"space-between" }}>
              <span style={{ fontSize:14, fontWeight:500 }}>Дирӯз</span>
              <span style={{ fontSize:13, color:"#dc2626" }}>−{yestExps.reduce((s:number,e:any)=>s+(e.amountTJS||e.amount||0),0).toLocaleString("ru")} TJS</span>
            </div>
            {yestExps.map((e:any)=>renderExpRow(e))}
          </div>
        )}

        {myExps.length===0&&(
          <div style={{ textAlign:"center", padding:"60px 20px", color:"#888" }}>
            <div style={{ fontSize:40, marginBottom:12 }}>📋</div>
            <div style={{ fontSize:15 }}>Харҷҳо нест</div>
            <div style={{ fontSize:13, marginTop:6, color:"#aaa" }}>Аввалинро илова кунед</div>
          </div>
        )}
      </div>

      <div style={{ position:"fixed", bottom:0, left:0, right:0, padding:"12px 16px", paddingBottom:"max(12px,env(safe-area-inset-bottom))", background:"#fff", borderTop:"1px solid #e5e5e5" }}>
        <button onClick={()=>{setForm(EMPTY_FORM);setScreen("add");}} style={S.btn}>+ Харҷи нав</button>
      </div>
    </div>
  );

  // ── ADD / EDIT ──
  const isEdit = screen==="edit";
  return (
    <div style={S.page}>
      <div style={{ ...S.hdr, display:"flex", alignItems:"center", gap:12 }}>
        <button onClick={()=>{setScreen("home");setForm(EMPTY_FORM);setEditId(null);}}
          style={{ background:"none", border:"none", fontSize:22, cursor:"pointer", color:"#1a1a1a", padding:"0 4px" }}>←</button>
        <div style={{ fontSize:17, fontWeight:500 }}>{isEdit?"Таҳрир":"Харҷи нав"}</div>
      </div>

      <div style={{ flex:1, overflowY:"auto", padding:"16px 16px 120px" }}>

        <div style={S.field}>
          <label style={S.label}>Чӣ харидем *</label>
          <input style={S.inp} value={form.description} onChange={e=>ff("description")(e.target.value)} placeholder="Арматура Ø16, цемент..." autoFocus/>
        </div>

        {/* Currency selector */}
        <div style={{ ...S.field }}>
          <label style={S.label}>Валюта</label>
          <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:8 }}>
            {(["TJS","USD"] as const).map(cur=>(
              <button key={cur} type="button" onClick={()=>ff("currency")(cur)} style={{
                padding:"12px", border:`2px solid ${form.currency===cur?"#1a1a1a":"#e0e0e0"}`,
                borderRadius:12, fontSize:15, fontWeight:500, cursor:"pointer",
                background:form.currency===cur?"#1a1a1a":"#fff",
                color:form.currency===cur?"#fff":"#888",
              }}>{cur}</button>
            ))}
          </div>
          {form.currency==="USD"&&<div style={{ fontSize:12, color:"#888", marginTop:6 }}>1 USD = {usdRate} TJS</div>}
        </div>

        <div style={S.field}>
          <label style={S.label}>Маблағ ({form.currency}) *</label>
          <input type="number" inputMode="numeric" style={S.inp} value={form.amount}
            onChange={e=>ff("amount")(e.target.value)} placeholder="0"/>
          {form.currency==="USD"&&form.amount&&(
            <div style={{ fontSize:12, color:"#888", marginTop:4 }}>≈ {Math.round(+form.amount*usdRate).toLocaleString("ru")} TJS</div>
          )}
        </div>

        {!isEdit&&(
          <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:10, marginBottom:16 }}>
            <div><label style={S.label}>Миқдор</label>
              <input type="number" inputMode="numeric" style={S.inp} value={form.qty} onChange={e=>ff("qty")(e.target.value)} placeholder="0"/></div>
            <div><label style={S.label}>Воҳид</label>
              <input style={S.inp} value={form.unit} onChange={e=>ff("unit")(e.target.value)} placeholder="т, м², дона"/></div>
          </div>
        )}

        <div style={S.field}>
          <label style={S.label}>Категория</label>
          <select style={S.inp} value={form.category} onChange={e=>ff("category")(e.target.value)}>
            {Object.entries(CATS).map(([k,v])=><option key={k} value={k}>{v.label}</option>)}
          </select>
        </div>

        {!isEdit&&(
          <div style={S.field}>
            <label style={S.label}>Объект</label>
            <select style={S.inp} value={form.projectId} onChange={e=>ff("projectId")(e.target.value)}>
              <option value="">— умумӣ —</option>
              {projects.filter((p:any)=>p.status==="active").map((p:any)=>
                <option key={p.id} value={p.id}>{p.name}</option>
              )}
            </select>
          </div>
        )}

        <div style={S.field}>
          <label style={S.label}>Рақами чек</label>
          <input style={S.inp} value={form.receiptNote} onChange={e=>ff("receiptNote")(e.target.value)} placeholder="Чек №..."/>
        </div>
      </div>

      <div style={{ position:"fixed", bottom:0, left:0, right:0, padding:"12px 16px", paddingBottom:"max(12px,env(safe-area-inset-bottom))", background:"#fff", borderTop:"1px solid #e5e5e5", display:"grid", gridTemplateColumns:"1fr 2fr", gap:10 }}>
        <button onClick={()=>{setScreen("home");setForm(EMPTY_FORM);setEditId(null);}} style={S.btnSec}>Бекор</button>
        <button onClick={isEdit?saveEdit:saveNew} style={{ ...S.btn, background:saved?"#16a34a":"#1a1a1a" }}>
          {saved?"✓ Сабт шуд!":"Сабт кардан"}
        </button>
      </div>
    </div>
  );
}
