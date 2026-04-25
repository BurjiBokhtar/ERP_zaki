"use client";
import React, { useState, useEffect, useRef } from "react";
import { useStore } from "@/lib/store";
import { useAuthStore } from "@/lib/authStore";
import { today } from "@/lib/utils";
import { exportToExcel } from "@/lib/exportExcel";

const CATS: Record<string,{label:string;color:string}> = {
  materials:  { label:"Ашёи хом",    color:"#8b5cf6" },
  transport:  { label:"Нақлиёт",     color:"#f97316" },
  production: { label:"Истеҳсолот",  color:"#3b82f6" },
  utilities:  { label:"Коммуналӣ",   color:"#06b6d4" },
  admin:      { label:"Идора",       color:"#94a3b8" },
  other:      { label:"Дигар",       color:"#e2e8f0" },
};

function getYesterday(): string {
  const d = new Date(); d.setDate(d.getDate()-1);
  return d.toISOString().slice(0,10);
}

interface Expense {
  id:string; agentId:string; description:string; amount:number;
  category:string; qty?:number; unit?:string; receiptNote?:string;
  date:string; createdAt:string; createdBy:string; projectId?:number;
}

interface Weather {
  temp:string; desc:string; icon:string; humidity:string; wind:string;
}

const STORAGE_KEY      = "burji-agent-expenses-v1";
const FINANCE_AGENT_KEY = "burji-agents-v1";

const loadExpenses = (): Expense[] => {
  try { return JSON.parse(localStorage.getItem(STORAGE_KEY)||"[]"); } catch { return []; }
};
const saveExpenses = (d:Expense[]) => {
  try { localStorage.setItem(STORAGE_KEY,JSON.stringify(d)); } catch {}
};
const loadAdvances = (agentId:string): number => {
  try {
    const data = JSON.parse(localStorage.getItem(FINANCE_AGENT_KEY)||'{"e":[],"a":[]}');
    return (data.a||[]).filter((a:any)=>a.agentId===agentId).reduce((s:number,a:any)=>s+a.amount,0);
  } catch { return 0; }
};

// ── Export PDF ────────────────────────────────────────────────
function exportPDF(expenses:Expense[], name:string, advances:number) {
  const total = expenses.reduce((s,e)=>s+e.amount,0);
  const bal   = advances - total;
  const rows  = expenses.map(e=>`
    <tr>
      <td>${e.date}</td>
      <td>${e.description}</td>
      <td>${CATS[e.category]?.label??e.category}</td>
      <td>${e.qty?e.qty+(e.unit??" "):"—"}</td>
      <td>${e.receiptNote??"—"}</td>
      <td style="text-align:right;font-weight:600;color:#dc2626">−${e.amount.toLocaleString("ru")}</td>
    </tr>`).join("");

  const html = `<!DOCTYPE html><html><head><meta charset="UTF-8">
  <style>
    @page{size:A4;margin:15mm}
    body{font-family:Arial,sans-serif;font-size:10pt;color:#000}
    h2{font-size:13pt;margin:0 0 4px}
    .sub{font-size:10pt;color:#666;margin-bottom:16px}
    .stats{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin-bottom:16px}
    .stat{border:1px solid #e5e5e5;border-radius:6px;padding:10px 14px}
    .stat-l{font-size:9pt;color:#888;margin-bottom:2px}
    .stat-v{font-size:14pt;font-weight:600}
    table{width:100%;border-collapse:collapse;font-size:9pt}
    th{background:#f5f5f5;padding:6px 8px;border:1px solid #ddd;text-align:left}
    td{padding:5px 8px;border:1px solid #eee}
    tr:nth-child(even){background:#fafafa}
    .total-row td{font-weight:700;background:#f0f0f0;border-top:2px solid #ccc}
    @media print{button{display:none}}
  </style></head><body>
  <h2>ҶДММ «Бурҷи Бохтар» — Ҳисоботи харҷ</h2>
  <div class="sub">${name} · ${new Date().toLocaleDateString("ru",{day:"numeric",month:"long",year:"numeric"})}</div>
  <div class="stats">
    <div class="stat"><div class="stat-l">Аванс гирифта</div><div class="stat-v">${advances.toLocaleString("ru")} TJS</div></div>
    <div class="stat"><div class="stat-l">Харҷ шуда</div><div class="stat-v" style="color:#dc2626">${total.toLocaleString("ru")} TJS</div></div>
    <div class="stat"><div class="stat-l">Боқимонда</div><div class="stat-v" style="color:${bal>=0?"#16a34a":"#dc2626"}">${bal.toLocaleString("ru")} TJS</div></div>
  </div>
  <table>
    <thead><tr><th>Сана</th><th>Тавсиф</th><th>Категория</th><th>Миқдор</th><th>Чек</th><th>Маблағ</th></tr></thead>
    <tbody>${rows}
    <tr class="total-row"><td colspan="5" style="text-align:right">ҶАМЪ:</td><td style="text-align:right;color:#dc2626">−${total.toLocaleString("ru")} TJS</td></tr>
    </tbody>
  </table>
  </body></html>`;

  const w = window.open("","_blank","width=900,height=700");
  if (!w) { alert("Popup блок шуда. Иҷозат диҳед."); return; }
  w.document.open(); w.document.write(html); w.document.close();
  setTimeout(()=>w.print(),400);
}

// ── Chart Component ───────────────────────────────────────────
function ExpenseChart({expenses}:{expenses:Expense[]}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(()=>{
    const canvas = canvasRef.current; if(!canvas) return;
    const ctx = canvas.getContext("2d"); if(!ctx) return;
    const W = canvas.width = canvas.offsetWidth;
    const H = canvas.height = 140;

    // Last 7 days
    const days: {label:string;date:string;total:number}[] = [];
    for(let i=6;i>=0;i--){
      const d=new Date(); d.setDate(d.getDate()-i);
      const date=d.toISOString().slice(0,10);
      const label=d.toLocaleDateString("ru",{day:"numeric",month:"short"});
      const total=expenses.filter(e=>e.date===date).reduce((s,e)=>s+e.amount,0);
      days.push({label,date,total});
    }

    const max=Math.max(...days.map(d=>d.total),1);
    const pad={top:16,bottom:36,left:8,right:8};
    const barW=Math.floor((W-pad.left-pad.right)/7)-6;
    const chartH=H-pad.top-pad.bottom;

    ctx.clearRect(0,0,W,H);

    // Grid line
    ctx.strokeStyle="rgba(0,0,0,0.06)"; ctx.lineWidth=1;
    ctx.beginPath(); ctx.moveTo(pad.left,pad.top); ctx.lineTo(W-pad.right,pad.top); ctx.stroke();

    days.forEach((day,i)=>{
      const x=pad.left+i*(barW+6);
      const barH=day.total>0?Math.max(4,Math.round(day.total/max*chartH)):2;
      const y=pad.top+chartH-barH;
      const isToday=day.date===new Date().toISOString().slice(0,10);

      // Bar
      ctx.fillStyle=isToday?"#1a1a1a":"#e5e5e5";
      ctx.beginPath();
      ctx.roundRect(x,y,barW,barH,3);
      ctx.fill();

      // Amount label
      if(day.total>0){
        ctx.fillStyle=isToday?"#1a1a1a":"#888";
        ctx.font=`${isToday?"500 ":""}9px system-ui`;
        ctx.textAlign="center";
        const lbl=day.total>=1000?(day.total/1000).toFixed(1)+"K":String(day.total);
        ctx.fillText(lbl,x+barW/2,y-3);
      }

      // Day label
      ctx.fillStyle=isToday?"#1a1a1a":"#aaa";
      ctx.font=isToday?"500 10px system-ui":"10px system-ui";
      ctx.textAlign="center";
      ctx.fillText(day.label.split(" ")[0],x+barW/2,H-pad.bottom+14);
      ctx.fillStyle=isToday?"#888":"#ccc";
      ctx.font="9px system-ui";
      ctx.fillText(day.label.split(" ")[1]||"",x+barW/2,H-pad.bottom+24);
    });
  },[expenses]);

  return <canvas ref={canvasRef} style={{width:"100%",height:140,display:"block"}}/>;
}

// ── Weather Component ─────────────────────────────────────────
function WeatherBar() {
  const [weather,setWeather]=useState<Weather|null>(null);

  useEffect(()=>{
    // Bokhtar, Tajikistan (was Kurgan-Tyube)
    fetch("https://wttr.in/Bokhtar,Tajikistan?format=j1")
      .then(r=>r.json())
      .then(d=>{
        const c=d.current_condition[0];
        const code=+c.weatherCode;
        let icon="☀️";
        if(code>=200&&code<300)icon="⛈";
        else if(code>=300&&code<600)icon="🌧";
        else if(code>=600&&code<700)icon="❄️";
        else if(code>=700&&code<800)icon="🌫";
        else if(code===801||code===802)icon="⛅";
        else if(code>=803)icon="☁️";
        setWeather({
          temp:`${c.temp_C}°C`,
          desc:c.weatherDesc[0].value,
          icon,
          humidity:`${c.humidity}%`,
          wind:`${c.windspeedKmph} км/с`,
        });
      }).catch(()=>{
        const h=new Date().getHours();
        setWeather({temp:"—",desc:"Бохтар",icon:h>=21||h<5?"🌙":h>=17?"🌆":"☀️",humidity:"—",wind:"—"});
      });
  },[]);

  if(!weather) return (
    <div style={{background:"var(--color-background-primary)",border:"0.5px solid var(--color-border-tertiary)",borderRadius:"var(--border-radius-lg)",padding:"10px 14px",marginBottom:10,display:"flex",alignItems:"center",gap:8}}>
      <div style={{fontSize:18}}>🌤</div>
      <div style={{fontSize:11,color:"var(--color-text-secondary)"}}>Обу ҳаво бор мешавад...</div>
    </div>
  );

  return (
    <div style={{background:"var(--color-background-primary)",border:"0.5px solid var(--color-border-tertiary)",borderRadius:"var(--border-radius-lg)",padding:"10px 14px",marginBottom:10,display:"flex",alignItems:"center",gap:10}}>
      <div style={{fontSize:24,lineHeight:1}}>{weather.icon}</div>
      <div style={{flex:1}}>
        <div style={{display:"flex",alignItems:"baseline",gap:6}}>
          <span style={{fontSize:18,fontWeight:500,color:"var(--color-text-primary)"}}>{weather.temp}</span>
          <span style={{fontSize:11,color:"var(--color-text-secondary)"}}>{weather.desc}</span>
        </div>
        <div style={{fontSize:10,color:"var(--color-text-secondary)",marginTop:1}}>
          Бохтар · 💧{weather.humidity} · 💨{weather.wind}
        </div>
      </div>
    </div>
  );
}

// ── Main Page ─────────────────────────────────────────────────
export default function AgentPage() {
  const [mounted,  setMounted]  = useState(false);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [showAdd,  setShowAdd]  = useState(false);
  const [editExp,  setEditExp]  = useState<Expense|null>(null);
  const [form,     setForm]     = useState({description:"",amount:"",category:"materials",qty:"",unit:"",receiptNote:"",projectId:""});

  const { currentUser, isLoggedIn } = useAuthStore();
  const { projects, addTx } = useStore();

  useEffect(()=>{
    useAuthStore.persist.rehydrate();
    useStore.persist.rehydrate();
    setExpenses(loadExpenses());
    setMounted(true);
  },[]);

  if(!mounted||!isLoggedIn) return null;

  const myId    = currentUser?.id??"";
  const myName  = currentUser?.name??"Таъминотчӣ";
  const todayS  = today();
  const yestS   = getYesterday();
  const advTotal = loadAdvances(myId);

  const myExps     = expenses.filter(e=>e.agentId===myId).sort((a,b)=>b.createdAt.localeCompare(a.createdAt));
  const todayExps  = myExps.filter(e=>e.date===todayS);
  const yestExps   = myExps.filter(e=>e.date===yestS);
  const totalSpent = myExps.reduce((s,e)=>s+e.amount,0);
  const balance    = advTotal - totalSpent;

  const ff=(k:string)=>(v:string)=>setForm(p=>({...p,[k]:v}));
  const resetForm=()=>setForm({description:"",amount:"",category:"materials",qty:"",unit:"",receiptNote:"",projectId:""});

  const saveNew=()=>{
    if(!form.description||!form.amount){alert("Ном ва маблағро ворид кунед");return;}
    const exp:Expense={
      id:"exp-"+Date.now(), agentId:myId, description:form.description,
      amount:+form.amount, category:form.category,
      qty:+form.qty||undefined, unit:form.unit||undefined,
      receiptNote:form.receiptNote||undefined,
      date:todayS, createdAt:new Date().toISOString(), createdBy:myName,
      projectId:form.projectId?+form.projectId:undefined,
    };
    const updated=[exp,...expenses];
    setExpenses(updated); saveExpenses(updated);
    addTx({date:todayS,type:"expense",category:exp.category as any,amount:exp.amount,currency:"TJS" as any,amountTJS:exp.amount,description:`${myName}: ${exp.description}`,projectId:exp.projectId,createdBy:myName});
    resetForm(); setShowAdd(false);
  };

  const saveEdit=()=>{
    if(!editExp||!form.description||!form.amount){alert("Ном ва маблағро ворид кунед");return;}
    const updated=expenses.map(e=>e.id===editExp.id?{...e,description:form.description,amount:+form.amount,category:form.category,receiptNote:form.receiptNote}:e);
    setExpenses(updated); saveExpenses(updated); setEditExp(null); resetForm();
  };

  const openEdit=(exp:Expense)=>{
    setEditExp(exp);
    setForm({description:exp.description,amount:String(exp.amount),category:exp.category,qty:String(exp.qty??""),unit:exp.unit??"",receiptNote:exp.receiptNote??"",projectId:String(exp.projectId??"")});
  };

  const canEdit=(exp:Expense)=>exp.date===todayS||exp.date===yestS;

  const doExportExcel=()=>{
    exportToExcel({
      sheetName:"Харҷҳо",
      headers:["Сана","Тавсиф","Категория","Миқдор","Воҳид","Чек","Маблағ (TJS)"],
      rows:myExps.map(e=>[e.date,e.description,CATS[e.category]?.label??e.category,e.qty??"",e.unit??"",e.receiptNote??"",e.amount]),
    },"expenses.xlsx");
  };

  const inp:React.CSSProperties={width:"100%",padding:"10px 12px",border:"0.5px solid var(--color-border-secondary)",borderRadius:"var(--border-radius-md)",fontSize:13,background:"var(--color-background-secondary)",color:"var(--color-text-primary)",outline:"none"};

  const card:React.CSSProperties={background:"var(--color-background-primary)",border:"0.5px solid var(--color-border-tertiary)",borderRadius:"var(--border-radius-lg)",overflow:"hidden",marginBottom:10};

  const ExpRow=({e}:{e:Expense})=>(
    <div style={{display:"flex",alignItems:"center",gap:9,padding:"10px 13px",borderBottom:"0.5px solid var(--color-border-tertiary)"}}>
      <div style={{width:7,height:7,borderRadius:"50%",background:CATS[e.category]?.color??"#ccc",flexShrink:0}}/>
      <div style={{flex:1,minWidth:0}}>
        <div style={{fontSize:13,color:"var(--color-text-primary)",overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{e.description}</div>
        <div style={{fontSize:10,color:"var(--color-text-secondary)",marginTop:1}}>{CATS[e.category]?.label}{e.receiptNote?` · ${e.receiptNote}`:""}</div>
      </div>
      <div style={{fontSize:13,fontWeight:500,color:"var(--color-text-danger)",flexShrink:0}}>−{e.amount.toLocaleString("ru")}</div>
      {canEdit(e)&&<button onClick={()=>openEdit(e)} style={{fontSize:10,color:"var(--color-text-secondary)",padding:"2px 6px",border:"0.5px solid var(--color-border-tertiary)",borderRadius:"var(--border-radius-md)",background:"none",cursor:"pointer",marginLeft:4}}>✏</button>}
    </div>
  );

  return(
    <div style={{minHeight:"100vh",background:"var(--color-background-tertiary)",paddingBottom:80}}>

      {/* Topbar */}
      <div style={{background:"var(--color-background-primary)",borderBottom:"0.5px solid var(--color-border-tertiary)",padding:"13px 16px 11px",position:"sticky",top:0,zIndex:10,display:"flex",justifyContent:"space-between",alignItems:"center"}}>
        <div>
          <div style={{fontSize:15,fontWeight:500,color:"var(--color-text-primary)"}}>{myName}</div>
          <div style={{fontSize:11,color:"var(--color-text-secondary)",marginTop:1}}>
            {new Date().toLocaleDateString("ru",{day:"numeric",month:"long",year:"numeric"})}
          </div>
        </div>
        <div style={{display:"flex",gap:6}}>
          <button onClick={doExportExcel} style={{fontSize:11,padding:"5px 10px",border:"0.5px solid var(--color-border-secondary)",borderRadius:"var(--border-radius-md)",background:"none",cursor:"pointer",color:"var(--color-text-secondary)"}}>📊 Excel</button>
          <button onClick={()=>exportPDF(myExps,myName,advTotal)} style={{fontSize:11,padding:"5px 10px",border:"0.5px solid var(--color-border-secondary)",borderRadius:"var(--border-radius-md)",background:"none",cursor:"pointer",color:"var(--color-text-secondary)"}}>📄 PDF</button>
        </div>
      </div>

      <div style={{padding:"10px 12px 0"}}>

        {/* Weather */}
        <WeatherBar/>

        {/* Balance */}
        <div style={{...card,padding:14,marginBottom:10}}>
          <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:8,marginBottom:8}}>
            {[{label:"Аванс гирифта",val:advTotal,color:"var(--color-text-primary)"},{label:"Харҷ шуда",val:totalSpent,color:"var(--color-text-danger)"}].map(s=>(
              <div key={s.label} style={{background:"var(--color-background-secondary)",borderRadius:"var(--border-radius-md)",padding:"9px 11px"}}>
                <div style={{fontSize:10,color:"var(--color-text-secondary)",marginBottom:2}}>{s.label}</div>
                <div style={{fontSize:17,fontWeight:500,color:s.color}}>{s.val.toLocaleString("ru")}</div>
              </div>
            ))}
          </div>
          <div style={{background:balance>=0?"var(--color-background-success)":"var(--color-background-danger)",borderRadius:"var(--border-radius-md)",padding:"9px 13px",display:"flex",justifyContent:"space-between",alignItems:"center"}}>
            <span style={{fontSize:11,color:balance>=0?"var(--color-text-success)":"var(--color-text-danger)"}}>Боқимонда</span>
            <span style={{fontSize:18,fontWeight:500,color:balance>=0?"var(--color-text-success)":"var(--color-text-danger)"}}>{balance.toLocaleString("ru")} TJS</span>
          </div>
        </div>

        {/* Chart */}
        <div style={{...card,padding:"12px 12px 8px"}}>
          <div style={{fontSize:12,fontWeight:500,color:"var(--color-text-primary)",marginBottom:8}}>Харҷ — 7 рӯз</div>
          <ExpenseChart expenses={myExps}/>
        </div>

        {/* Category breakdown */}
        {myExps.length>0&&(
          <div style={{...card,padding:12}}>
            <div style={{fontSize:12,fontWeight:500,color:"var(--color-text-primary)",marginBottom:8}}>Аз рӯи категория</div>
            {Object.entries(CATS).map(([k,v])=>{
              const catTotal=myExps.filter(e=>e.category===k).reduce((s,e)=>s+e.amount,0);
              if(!catTotal) return null;
              const pct=totalSpent>0?Math.round(catTotal/totalSpent*100):0;
              return(
                <div key={k} style={{display:"flex",alignItems:"center",gap:8,marginBottom:6}}>
                  <div style={{width:7,height:7,borderRadius:"50%",background:v.color,flexShrink:0}}/>
                  <div style={{fontSize:11,color:"var(--color-text-secondary)",width:90,flexShrink:0}}>{v.label}</div>
                  <div style={{flex:1,height:4,background:"var(--color-background-secondary)",borderRadius:2,overflow:"hidden"}}>
                    <div style={{height:"100%",borderRadius:2,background:v.color,width:`${pct}%`}}/>
                  </div>
                  <div style={{fontSize:11,color:"var(--color-text-primary)",width:70,textAlign:"right",flexShrink:0,fontWeight:500}}>{catTotal.toLocaleString("ru")}</div>
                </div>
              );
            })}
          </div>
        )}

        {/* Today */}
        {todayExps.length>0&&(
          <div style={card}>
            <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",padding:"10px 13px",borderBottom:"0.5px solid var(--color-border-tertiary)"}}>
              <span style={{fontSize:12,fontWeight:500,color:"var(--color-text-primary)"}}>Имрӯз</span>
              <span style={{fontSize:10,color:"var(--color-text-info)",background:"var(--color-background-info)",padding:"2px 8px",borderRadius:10}}>−{todayExps.reduce((s,e)=>s+e.amount,0).toLocaleString("ru")} TJS</span>
            </div>
            {todayExps.map(e=><ExpRow key={e.id} e={e}/>)}
          </div>
        )}

        {/* Yesterday */}
        {yestExps.length>0&&(
          <div style={card}>
            <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",padding:"10px 13px",borderBottom:"0.5px solid var(--color-border-tertiary)"}}>
              <span style={{fontSize:12,fontWeight:500,color:"var(--color-text-primary)"}}>Дирӯз</span>
              <span style={{fontSize:10,color:"var(--color-text-secondary)",background:"var(--color-background-secondary)",padding:"2px 8px",borderRadius:10}}>−{yestExps.reduce((s,e)=>s+e.amount,0).toLocaleString("ru")} TJS</span>
            </div>
            {yestExps.map(e=><ExpRow key={e.id} e={e}/>)}
          </div>
        )}

        {myExps.length===0&&(
          <div style={{textAlign:"center",padding:"48px 16px",color:"var(--color-text-secondary)"}}>
            <div style={{fontSize:32,marginBottom:8}}>📋</div>
            <div style={{fontSize:13}}>Харҷҳо нест. Аввалинро илова кунед.</div>
          </div>
        )}
      </div>

      {/* FAB */}
      <div style={{position:"fixed",bottom:0,left:0,right:0,padding:"10px 16px 24px",background:"var(--color-background-tertiary)",borderTop:"0.5px solid var(--color-border-tertiary)"}}>
        <button onClick={()=>{resetForm();setShowAdd(true);}} style={{width:"100%",padding:13,background:"#1a1a1a",color:"#fff",border:"none",borderRadius:"var(--border-radius-lg)",fontSize:14,fontWeight:500,cursor:"pointer"}}>
          + Харҷи нав
        </button>
      </div>

      {/* Add Modal */}
      {showAdd&&(
        <div style={{position:"fixed",inset:0,background:"rgba(0,0,0,0.4)",zIndex:50,display:"flex",alignItems:"flex-end"}} onClick={e=>{if(e.target===e.currentTarget)setShowAdd(false);}}>
          <div style={{background:"var(--color-background-primary)",borderRadius:"var(--border-radius-lg) var(--border-radius-lg) 0 0",width:"100%",padding:"18px 16px 36px",maxHeight:"90vh",overflowY:"auto"}}>
            <div style={{fontSize:14,fontWeight:500,marginBottom:14,color:"var(--color-text-primary)"}}>+ Харҷи нав</div>
            {[
              {lbl:"Чӣ харидем *",key:"description",type:"text",ph:"Арматура, цемент..."},
              {lbl:"Маблағ (TJS) *",key:"amount",type:"number",ph:"0"},
            ].map(f=>(
              <div key={f.key} style={{marginBottom:10}}>
                <label style={{fontSize:10,color:"var(--color-text-secondary)",display:"block",marginBottom:3}}>{f.lbl}</label>
                <input type={f.type} style={inp} value={(form as any)[f.key]} onChange={e=>ff(f.key)(e.target.value)} placeholder={f.ph}/>
              </div>
            ))}
            <div style={{display:"grid",gridTemplateColumns:"2fr 1fr",gap:8,marginBottom:10}}>
              <div>
                <label style={{fontSize:10,color:"var(--color-text-secondary)",display:"block",marginBottom:3}}>Миқдор</label>
                <input type="text" style={inp} value={form.qty} onChange={e=>ff("qty")(e.target.value)} placeholder="2 тонна"/>
              </div>
              <div>
                <label style={{fontSize:10,color:"var(--color-text-secondary)",display:"block",marginBottom:3}}>Воҳид</label>
                <input style={inp} value={form.unit} onChange={e=>ff("unit")(e.target.value)} placeholder="т, м²"/>
              </div>
            </div>
            <div style={{marginBottom:10}}>
              <label style={{fontSize:10,color:"var(--color-text-secondary)",display:"block",marginBottom:3}}>Категория</label>
              <select style={inp} value={form.category} onChange={e=>ff("category")(e.target.value)}>
                {Object.entries(CATS).map(([k,v])=><option key={k} value={k}>{v.label}</option>)}
              </select>
            </div>
            <div style={{marginBottom:10}}>
              <label style={{fontSize:10,color:"var(--color-text-secondary)",display:"block",marginBottom:3}}>Объект</label>
              <select style={inp} value={form.projectId} onChange={e=>ff("projectId")(e.target.value)}>
                <option value="">— умумӣ —</option>
                {projects.filter((p:any)=>p.status==="active").map((p:any)=><option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </div>
            <div style={{marginBottom:14}}>
              <label style={{fontSize:10,color:"var(--color-text-secondary)",display:"block",marginBottom:3}}>Рақами чек</label>
              <input style={inp} value={form.receiptNote} onChange={e=>ff("receiptNote")(e.target.value)} placeholder="Чек №..."/>
            </div>
            <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:8}}>
              <button onClick={()=>setShowAdd(false)} style={{padding:11,border:"0.5px solid var(--color-border-secondary)",borderRadius:"var(--border-radius-md)",background:"var(--color-background-secondary)",color:"var(--color-text-primary)",fontSize:12,cursor:"pointer"}}>Бекор</button>
              <button onClick={saveNew} style={{padding:11,border:"none",borderRadius:"var(--border-radius-md)",background:"#1a1a1a",color:"#fff",fontSize:12,fontWeight:500,cursor:"pointer"}}>Сабт кардан</button>
            </div>
          </div>
        </div>
      )}

      {/* Edit Modal */}
      {editExp&&(
        <div style={{position:"fixed",inset:0,background:"rgba(0,0,0,0.4)",zIndex:50,display:"flex",alignItems:"flex-end"}} onClick={e=>{if(e.target===e.currentTarget)setEditExp(null);}}>
          <div style={{background:"var(--color-background-primary)",borderRadius:"var(--border-radius-lg) var(--border-radius-lg) 0 0",width:"100%",padding:"18px 16px 36px",maxHeight:"85vh",overflowY:"auto"}}>
            <div style={{fontSize:14,fontWeight:500,marginBottom:14,color:"var(--color-text-primary)"}}>✏ Таҳрир</div>
            {[
              {lbl:"Чӣ харидем",key:"description",type:"text"},
              {lbl:"Маблағ (TJS)",key:"amount",type:"number"},
            ].map(f=>(
              <div key={f.key} style={{marginBottom:10}}>
                <label style={{fontSize:10,color:"var(--color-text-secondary)",display:"block",marginBottom:3}}>{f.lbl}</label>
                <input type={f.type} style={inp} value={(form as any)[f.key]} onChange={e=>ff(f.key)(e.target.value)}/>
              </div>
            ))}
            <div style={{marginBottom:10}}>
              <label style={{fontSize:10,color:"var(--color-text-secondary)",display:"block",marginBottom:3}}>Категория</label>
              <select style={inp} value={form.category} onChange={e=>ff("category")(e.target.value)}>
                {Object.entries(CATS).map(([k,v])=><option key={k} value={k}>{v.label}</option>)}
              </select>
            </div>
            <div style={{marginBottom:14}}>
              <label style={{fontSize:10,color:"var(--color-text-secondary)",display:"block",marginBottom:3}}>Рақами чек</label>
              <input style={inp} value={form.receiptNote} onChange={e=>ff("receiptNote")(e.target.value)}/>
            </div>
            <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:8}}>
              <button onClick={()=>setEditExp(null)} style={{padding:11,border:"0.5px solid var(--color-border-secondary)",borderRadius:"var(--border-radius-md)",background:"var(--color-background-secondary)",color:"var(--color-text-primary)",fontSize:12,cursor:"pointer"}}>Бекор</button>
              <button onClick={saveEdit} style={{padding:11,border:"none",borderRadius:"var(--border-radius-md)",background:"#1a1a1a",color:"#fff",fontSize:12,fontWeight:500,cursor:"pointer"}}>Сабт</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
