"use client";
import React, { useState, useEffect } from "react";
import { useStore } from "@/lib/store";
import { useAuthStore } from "@/lib/authStore";
import { today } from "@/lib/utils";
import { dbGetAll } from "@/lib/supabase";

const CATS: Record<string,{label:string;color:string}> = {
  materials:  { label:"Ашёи хом",   color:"#8b5cf6" },
  transport:  { label:"Нақлиёт",    color:"#f97316" },
  production: { label:"Истеҳсолот", color:"#3b82f6" },
  utilities:  { label:"Коммуналӣ",  color:"#06b6d4" },
  admin:      { label:"Идора",      color:"#94a3b8" },
  other:      { label:"Дигар",      color:"#64748b" },
};

function getYesterday(): string {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return d.toISOString().slice(0, 10);
}

interface Expense {
  id: string; agentId: string; description: string; amount: number;
  category: string; qty?: number; unit?: string; receiptNote?: string;
  date: string; createdAt: string; createdBy: string; projectId?: number;
}

const STORAGE_KEY = "burji-agent-expenses-v1";

const loadExpenses = (): Expense[] => {
  try { return JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]"); } catch { return []; }
};
const saveExpenses = (data: Expense[]) => {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(data)); } catch {}
};

type Screen = "home" | "add" | "edit";

const EMPTY_FORM = { description:"", amount:"", category:"materials", qty:"", unit:"", receiptNote:"", projectId:"" };

export default function AgentPage() {
  const [mounted,   setMounted]   = useState(false);
  const [expenses,  setExpenses]  = useState<Expense[]>([]);
  const [advances,  setAdvances]  = useState(0);
  const [screen,    setScreen]    = useState<Screen>("home");
  const [editExp,   setEditExp]   = useState<Expense|null>(null);
  const [form,      setForm]      = useState(EMPTY_FORM);
  const [saved,     setSaved]     = useState(false);

  const { currentUser, isLoggedIn } = useAuthStore();
  const { projects, addTx } = useStore();

  useEffect(() => {
    useAuthStore.persist.rehydrate();
    useStore.persist.rehydrate();
    setExpenses(loadExpenses());
    setMounted(true);
  }, []);

  // Load advances from Supabase when user is known
  useEffect(() => {
    if (!currentUser?.id) return;
    const myId = currentUser.id;
    // Try Supabase first
    dbGetAll("settings").then((rows: any[]) => {
      const agentRow = rows.find((r:any) => r.id === "agent-advances");
      if (agentRow?.data?.advances) {
        const advList = agentRow.data.advances as any[];
        const total = advList
          .filter((a:any) => a.agentId === myId)
          .reduce((s:number,a:any) => s + a.amount, 0);
        setAdvances(total);
      } else {
        // Fallback: localStorage (same device)
        try {
          const data = JSON.parse(localStorage.getItem("burji-agents-v1") || '{"e":[],"a":[]}');
          const total = (data.a || [])
            .filter((a:any) => a.agentId === myId)
            .reduce((s:number,a:any) => s + a.amount, 0);
          setAdvances(total);
        } catch {}
      }
    }).catch(() => {
      // Fallback: localStorage
      try {
        const data = JSON.parse(localStorage.getItem("burji-agents-v1") || '{"e":[],"a":[]}');
        const myId2 = currentUser?.id ?? "";
        const total = (data.a || [])
          .filter((a:any) => a.agentId === myId2)
          .reduce((s:number,a:any) => s + a.amount, 0);
        setAdvances(total);
      } catch {}
    });
  }, [currentUser?.id]);

  if (!mounted || !isLoggedIn) return null;

  const myId      = currentUser?.id ?? "";
  const myName    = currentUser?.name ?? "Таъминотчӣ";
  const todayStr  = today();
  const yestStr   = getYesterday();

  const myExps    = expenses.filter(e => e.agentId === myId).sort((a,b) => b.createdAt.localeCompare(a.createdAt));
  const todayExps = myExps.filter(e => e.date === todayStr);
  const yestExps  = myExps.filter(e => e.date === yestStr);
  const totalSpent = myExps.reduce((s,e) => s+e.amount, 0);
  const balance   = advances - totalSpent;
  const canEdit   = (e: Expense) => e.date === todayStr || e.date === yestStr;

  const ff = (k: string) => (v: string) => setForm(p => ({...p,[k]:v}));

  const saveNew = () => {
    if (!form.description || !form.amount) { alert("Ном ва маблағро ворид кунед"); return; }
    const exp: Expense = {
      id: "exp-"+Date.now(), agentId: myId,
      description: form.description, amount: +form.amount,
      category: form.category,
      qty: +form.qty||undefined, unit: form.unit||undefined,
      receiptNote: form.receiptNote||undefined,
      date: todayStr, createdAt: new Date().toISOString(), createdBy: myName,
      projectId: form.projectId ? +form.projectId : undefined,
    };
    const updated = [exp, ...expenses];
    setExpenses(updated); saveExpenses(updated);
    addTx({ date:todayStr, type:"expense", category:exp.category as any,
      amount:exp.amount, currency:"TJS" as any, amountTJS:exp.amount,
      description:`${myName}: ${exp.description}`,
      projectId:exp.projectId, createdBy:myName });
    setForm(EMPTY_FORM); setSaved(true);
    setTimeout(() => { setSaved(false); setScreen("home"); }, 800);
  };

  const saveEdit = () => {
    if (!editExp || !form.description || !form.amount) return;
    const updated = expenses.map(e => e.id===editExp.id
      ? {...e, description:form.description, amount:+form.amount, category:form.category, receiptNote:form.receiptNote}
      : e);
    setExpenses(updated); saveExpenses(updated);
    setEditExp(null); setForm(EMPTY_FORM); setScreen("home");
  };

  const openEdit = (e: Expense) => {
    setEditExp(e);
    setForm({ description:e.description, amount:String(e.amount), category:e.category,
      qty:String(e.qty??""), unit:e.unit??"", receiptNote:e.receiptNote??"", projectId:String(e.projectId??"") });
    setScreen("edit");
  };

  // ── Shared styles ──
  const S = {
    page:  { minHeight:"100dvh", background:"#f5f5f3", display:"flex", flexDirection:"column" } as React.CSSProperties,
    hdr:   { background:"#fff", borderBottom:"1px solid #e5e5e5", padding:"16px 16px 12px", position:"sticky", top:0, zIndex:5 } as React.CSSProperties,
    card:  { background:"#fff", border:"1px solid #e5e5e5", borderRadius:16, overflow:"hidden", marginBottom:10 } as React.CSSProperties,
    inp:   { width:"100%", padding:"12px 14px", border:"1px solid #e0e0e0", borderRadius:12,
             fontSize:16, background:"#fafafa", color:"#1a1a1a", outline:"none", WebkitAppearance:"none" } as React.CSSProperties,
    label: { fontSize:13, color:"#666", display:"block", marginBottom:6 } as React.CSSProperties,
    field: { marginBottom:16 } as React.CSSProperties,
    btn:   { width:"100%", padding:16, background:"#1a1a1a", color:"#fff", border:"none",
             borderRadius:14, fontSize:16, fontWeight:500, cursor:"pointer", WebkitTapHighlightColor:"transparent" } as React.CSSProperties,
    btnSec:{ width:"100%", padding:16, background:"#fff", color:"#1a1a1a", border:"1px solid #e0e0e0",
             borderRadius:14, fontSize:16, cursor:"pointer", WebkitTapHighlightColor:"transparent" } as React.CSSProperties,
  };

  // ── HOME SCREEN ──
  if (screen === "home") return (
    <div style={S.page}>
      <div style={S.hdr}>
        <div style={{ fontSize:17, fontWeight:500, color:"#1a1a1a" }}>{myName}</div>
        <div style={{ fontSize:13, color:"#888", marginTop:2 }}>
          {new Date().toLocaleDateString("ru",{day:"numeric",month:"long",year:"numeric"})}
        </div>
      </div>

      <div style={{ flex:1, padding:"12px 12px 100px", overflowY:"auto" }}>

        {/* Balance */}
        <div style={{ background:"#fff", border:"1px solid #e5e5e5", borderRadius:16, padding:16, marginBottom:12 }}>
          <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:10, marginBottom:10 }}>
            <div style={{ background:"#f5f5f3", borderRadius:12, padding:"12px 14px" }}>
              <div style={{ fontSize:12, color:"#888", marginBottom:4 }}>Аванс гирифта</div>
              <div style={{ fontSize:20, fontWeight:500, color:"#1a1a1a" }}>{advances.toLocaleString("ru")}</div>
            </div>
            <div style={{ background:"#fff5f5", borderRadius:12, padding:"12px 14px" }}>
              <div style={{ fontSize:12, color:"#888", marginBottom:4 }}>Харҷ шуда</div>
              <div style={{ fontSize:20, fontWeight:500, color:"#dc2626" }}>{totalSpent.toLocaleString("ru")}</div>
            </div>
          </div>
          <div style={{ background: balance>=0?"#f0fdf4":"#fff5f5", borderRadius:12, padding:"12px 16px", display:"flex", justifyContent:"space-between", alignItems:"center" }}>
            <span style={{ fontSize:14, color: balance>=0?"#16a34a":"#dc2626" }}>Боқимонда</span>
            <span style={{ fontSize:22, fontWeight:500, color: balance>=0?"#16a34a":"#dc2626" }}>
              {balance.toLocaleString("ru")} TJS
            </span>
          </div>
        </div>

        {/* Today */}
        {todayExps.length > 0 && (
          <div style={S.card}>
            <div style={{ padding:"12px 16px", borderBottom:"1px solid #f0f0f0", display:"flex", justifyContent:"space-between" }}>
              <span style={{ fontSize:14, fontWeight:500 }}>Имрӯз</span>
              <span style={{ fontSize:13, color:"#dc2626" }}>−{todayExps.reduce((s,e)=>s+e.amount,0).toLocaleString("ru")} TJS</span>
            </div>
            {todayExps.map((e,i) => (
              <div key={e.id} style={{ display:"flex", alignItems:"center", padding:"13px 16px", borderBottom:i<todayExps.length-1?"1px solid #f5f5f5":"none" }}>
                <div style={{ width:10, height:10, borderRadius:"50%", background:CATS[e.category]?.color??"#ccc", flexShrink:0, marginRight:12 }}/>
                <div style={{ flex:1, minWidth:0 }}>
                  <div style={{ fontSize:14, color:"#1a1a1a", overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap" }}>{e.description}</div>
                  <div style={{ fontSize:12, color:"#888", marginTop:2 }}>{CATS[e.category]?.label}{e.receiptNote?` · ${e.receiptNote}`:""}</div>
                </div>
                <span style={{ fontSize:14, fontWeight:500, color:"#dc2626", marginRight:12 }}>−{e.amount.toLocaleString("ru")}</span>
                {canEdit(e) && (
                  <button onClick={()=>openEdit(e)} style={{ padding:"6px 12px", border:"1px solid #e0e0e0", borderRadius:8, background:"#fff", fontSize:13, cursor:"pointer", color:"#666" }}>✏️</button>
                )}
              </div>
            ))}
          </div>
        )}

        {/* Yesterday */}
        {yestExps.length > 0 && (
          <div style={S.card}>
            <div style={{ padding:"12px 16px", borderBottom:"1px solid #f0f0f0", display:"flex", justifyContent:"space-between" }}>
              <span style={{ fontSize:14, fontWeight:500 }}>Дирӯз</span>
              <span style={{ fontSize:13, color:"#dc2626" }}>−{yestExps.reduce((s,e)=>s+e.amount,0).toLocaleString("ru")} TJS</span>
            </div>
            {yestExps.map((e,i) => (
              <div key={e.id} style={{ display:"flex", alignItems:"center", padding:"13px 16px", borderBottom:i<yestExps.length-1?"1px solid #f5f5f5":"none" }}>
                <div style={{ width:10, height:10, borderRadius:"50%", background:CATS[e.category]?.color??"#ccc", flexShrink:0, marginRight:12 }}/>
                <div style={{ flex:1, minWidth:0 }}>
                  <div style={{ fontSize:14, color:"#1a1a1a", overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap" }}>{e.description}</div>
                  <div style={{ fontSize:12, color:"#888", marginTop:2 }}>{CATS[e.category]?.label}{e.receiptNote?` · ${e.receiptNote}`:""}</div>
                </div>
                <span style={{ fontSize:14, fontWeight:500, color:"#dc2626", marginRight:12 }}>−{e.amount.toLocaleString("ru")}</span>
                {canEdit(e) && (
                  <button onClick={()=>openEdit(e)} style={{ padding:"6px 12px", border:"1px solid #e0e0e0", borderRadius:8, background:"#fff", fontSize:13, cursor:"pointer", color:"#666" }}>✏️</button>
                )}
              </div>
            ))}
          </div>
        )}

        {myExps.length === 0 && (
          <div style={{ textAlign:"center", padding:"60px 20px", color:"#888" }}>
            <div style={{ fontSize:40, marginBottom:12 }}>📋</div>
            <div style={{ fontSize:15 }}>Харҷҳо нест</div>
            <div style={{ fontSize:13, marginTop:6, color:"#aaa" }}>Аввалинро илова кунед</div>
          </div>
        )}
      </div>

      {/* Fixed bottom button */}
      <div style={{ position:"fixed", bottom:0, left:0, right:0, padding:"12px 16px", paddingBottom:"max(12px, env(safe-area-inset-bottom))", background:"#fff", borderTop:"1px solid #e5e5e5" }}>
        <button onClick={()=>{ setForm(EMPTY_FORM); setScreen("add"); }} style={S.btn}>
          + Харҷи нав
        </button>
      </div>
    </div>
  );

  // ── ADD / EDIT SCREEN (full page, no modal) ──
  const isEdit = screen === "edit";
  return (
    <div style={S.page}>
      {/* Header */}
      <div style={{ ...S.hdr, display:"flex", alignItems:"center", gap:12 }}>
        <button onClick={()=>{ setScreen("home"); setForm(EMPTY_FORM); setEditExp(null); }}
          style={{ background:"none", border:"none", fontSize:22, cursor:"pointer", color:"#1a1a1a", padding:"0 4px", lineHeight:1 }}>
          ←
        </button>
        <div style={{ fontSize:17, fontWeight:500 }}>{isEdit ? "Таҳрир" : "Харҷи нав"}</div>
      </div>

      <div style={{ flex:1, overflowY:"auto", padding:"16px 16px 120px" }}>

        <div style={S.field}>
          <label style={S.label}>Чӣ харидем *</label>
          <input style={S.inp} value={form.description} onChange={e=>ff("description")(e.target.value)}
            placeholder="Арматура Ø16, цемент..." autoFocus/>
        </div>

        {!isEdit && (
          <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:10, marginBottom:16 }}>
            <div>
              <label style={S.label}>Миқдор</label>
              <input type="number" inputMode="numeric" style={S.inp} value={form.qty}
                onChange={e=>ff("qty")(e.target.value)} placeholder="0"/>
            </div>
            <div>
              <label style={S.label}>Воҳид</label>
              <input style={S.inp} value={form.unit} onChange={e=>ff("unit")(e.target.value)} placeholder="т, м², дона"/>
            </div>
          </div>
        )}

        <div style={S.field}>
          <label style={S.label}>Маблағ (TJS) *</label>
          <input type="number" inputMode="numeric" style={S.inp} value={form.amount}
            onChange={e=>ff("amount")(e.target.value)} placeholder="0"/>
        </div>

        <div style={S.field}>
          <label style={S.label}>Категория</label>
          <select style={S.inp} value={form.category} onChange={e=>ff("category")(e.target.value)}>
            {Object.entries(CATS).map(([k,v]) => <option key={k} value={k}>{v.label}</option>)}
          </select>
        </div>

        {!isEdit && (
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

      {/* Bottom buttons */}
      <div style={{ position:"fixed", bottom:0, left:0, right:0, padding:"12px 16px", paddingBottom:"max(12px, env(safe-area-inset-bottom))", background:"#fff", borderTop:"1px solid #e5e5e5", display:"grid", gridTemplateColumns:"1fr 2fr", gap:10 }}>
        <button onClick={()=>{ setScreen("home"); setForm(EMPTY_FORM); setEditExp(null); }} style={S.btnSec}>
          Бекор
        </button>
        <button onClick={isEdit ? saveEdit : saveNew} style={{ ...S.btn, background: saved?"#16a34a":"#1a1a1a" }}>
          {saved ? "✓ Сабт шуд!" : "Сабт кардан"}
        </button>
      </div>
    </div>
  );
}
