"use client";
import { useState, useEffect, useRef, useCallback } from "react";
import Navbar from "@/components/layout/Navbar";
import { useAuthStore } from "@/lib/authStore";
import { useLangStore } from "@/lib/langStore";
import { t as tr } from "@/lib/i18n";
import { useStore } from "@/lib/store";
import { today } from "@/lib/utils";
import { exportToExcel } from "@/lib/exportExcel";
import { exportToPDF } from "@/lib/exportPdf";
import ExportButtons from "@/components/ExportButtons";
import type { TaskPriority, TaskStatus } from "@/types";

const PRIORITY_CONFIG: Record<TaskPriority,{label:string;color:string;bg:string;dot:string}> = {
  urgent: { label:"Зарур!",   color:"#dc2626", bg:"#fef2f2", dot:"#dc2626" },
  high:   { label:"Баланд",   color:"#ea580c", bg:"#fff7ed", dot:"#f97316" },
  normal: { label:"Муъмулӣ", color:"#2563eb", bg:"#eff6ff", dot:"#3b82f6" },
  low:    { label:"Паст",     color:"#6b7280", bg:"#f9fafb", dot:"#9ca3af" },
};
const STATUS_CONFIG: Record<TaskStatus,{label:string;color:string;bg:string;icon:string}> = {
  todo:        { label:"Нашуд",    color:"#64748b", bg:"#f1f5f9", icon:"○" },
  in_progress: { label:"Дар иҷро", color:"#2563eb", bg:"#eff6ff", icon:"◑" },
  done:        { label:"Тамом",    color:"#16a34a", bg:"#f0fdf4", icon:"✓" },
};
const MODULE_ICON: Record<string,string> = {
  crm:"🏠", production:"🏭", warehouse:"📦", finance:"💰", tasks:"✅", general:"📋",
};

function useCntUp(target:number,active:boolean){
  const [val,setVal]=useState(0);
  const raf=useRef<number>(0);
  useEffect(()=>{
    if(!active){setVal(0);return;}
    const start=performance.now();
    const dur=900;
    const tick=(now:number)=>{
      const p=Math.min((now-start)/dur,1);
      const e=1-Math.pow(1-p,3);
      setVal(Math.round(e*target));
      if(p<1)raf.current=requestAnimationFrame(tick);
    };
    raf.current=requestAnimationFrame(tick);
    return()=>cancelAnimationFrame(raf.current);
  },[target,active]);
  return val;
}
function KpiNum({value,active}:{value:number;active:boolean}){return<>{useCntUp(value,active)}</>;}

type View = "list"|"kanban";

export default function TasksPage() {
  const [filter,   setFilter]   = useState<"all"|"todo"|"in_progress"|"done">("all");
  const [view,     setView]     = useState<View>("kanban");
  const [showAdd,  setShowAdd]  = useState(false);
  const [editTask, setEditTask] = useState<any>(null);
  const [kpiActive,setKpiActive]= useState(false);
  const [mounted,  setMounted]  = useState(false);

  useEffect(()=>{
    useAuthStore.persist.rehydrate();
    useStore.persist.rehydrate();
    setMounted(true);
    const st=useStore.getState();
    if(!st._dbLoaded&&!st._loading)st.loadFromDB();
    setTimeout(()=>setKpiActive(true),150);
  },[]);

  const { tasks, addTask, updateTaskStatus, deleteTask, updateTask, projects } = useStore() as any;
  const { users: authUsers } = useAuthStore();
  const { currentUser, hasAccess, isLoggedIn } = useAuthStore();
  const { lang } = useLangStore();

  if(!mounted)return null;
  if(!isLoggedIn)return null;

  const safeTasks: any[] = tasks ?? [];
  const todo        = safeTasks.filter(t=>t.status==="todo");
  const inProg      = safeTasks.filter(t=>t.status==="in_progress");
  const done        = safeTasks.filter(t=>t.status==="done");
  const overdue     = safeTasks.filter(t=>t.status!=="done"&&new Date(t.dueDate)<new Date());
  const filtered    = filter==="all"?safeTasks:safeTasks.filter(t=>t.status===filter);

  const canEdit = hasAccess("tasks","edit");

  const exportTasksExcel = () => {
    exportToExcel({
      sheetName:"Вазифаҳо",
      headers:["Сарлавҳа","Ҳолат","Дараҷа","Модул","Иҷрокунанда","Мӯҳлат","Тавсиф"],
      colWidths:[30,12,10,12,18,12,35],
      rows: filtered.map(t=>[t.title, STATUS_CONFIG[t.status as TaskStatus]?.label??t.status, PRIORITY_CONFIG[t.priority as TaskPriority]?.label??t.priority, MODULE_ICON[t.module]?`${MODULE_ICON[t.module]} ${t.module}`:t.module, t.assigneeName??"", t.dueDate??"", t.description??""]),
    }, "vazifaho.xlsx");
  };

  const exportTasksPDF = () => {
    exportToPDF({
      title: `📋 ${tr("page_title_tasks",lang)}`,
      subtitle: `Бо санаи чоп: ${today()} · Ҳамагӣ: ${filtered.length}`,
      columns: [
        {label:"Сарлавҳа"},{label:"Ҳолат"},{label:"Дараҷа"},{label:"Модул"},{label:"Иҷрокунанда"},{label:"Мӯҳлат"},
      ],
      rows: filtered.map(t=>[t.title, STATUS_CONFIG[t.status as TaskStatus]?.label??t.status, PRIORITY_CONFIG[t.priority as TaskPriority]?.label??t.priority, t.module, t.assigneeName??"", t.dueDate??""]),
      summary: [
        {label:lang==="ru"?"Выполнено":lang==="en"?"Done":"Тамом", value:String(done.length), color:"#16a34a"},
        {label:lang==="ru"?"В процессе":lang==="en"?"In progress":"Дар иҷро", value:String(inProg.length), color:"#2563eb"},
        {label:lang==="ru"?"Просрочено":lang==="en"?"Overdue":"Таъхир", value:String(overdue.length), color:"#dc2626"},
      ],
    });
  };

  return (
    <div className="min-h-screen bg-[#f7f7f5]">
      <Navbar/>
      <style>{`
        @keyframes tk-hero-pan{0%{background-position:0% 50%}50%{background-position:100% 50%}100%{background-position:0% 50%}}
        @keyframes tk-fade-up{from{opacity:0;transform:translateY(14px)}to{opacity:1;transform:translateY(0)}}
        @keyframes tk-orb{0%,100%{transform:translateY(0) scale(1)}50%{transform:translateY(-12px) scale(1.06)}}
        @keyframes tk-shimmer{0%{background-position:200% 0}100%{background-position:-200% 0}}
        @keyframes tk-pulse{0%,100%{box-shadow:0 0 0 0 rgba(99,102,241,.45)}70%{box-shadow:0 0 0 8px rgba(99,102,241,0)}}
        .tk-fade-up{animation:tk-fade-up .5s ease both}
        .tk-hero{
          background:linear-gradient(115deg,#1e1b4b,#312e81,#4338ca,#1e1b4b);
          background-size:300% 300%;animation:tk-hero-pan 14s ease infinite;
          border-radius:22px;padding:22px 26px;margin-bottom:16px;
          position:relative;overflow:hidden;
          box-shadow:0 14px 40px rgba(67,56,202,.28);
        }
        .tk-hero-orb{position:absolute;border-radius:50%;pointer-events:none}
        .tk-kpi{
          background:#fff;border:1px solid #e8e8e5;border-radius:18px;padding:16px 18px;
          display:flex;align-items:center;gap:12px;
          box-shadow:0 2px 10px rgba(0,0,0,.04);transition:transform .2s,box-shadow .2s;
          animation:tk-fade-up .5s ease both;
        }
        .tk-kpi:hover{transform:translateY(-2px);box-shadow:0 10px 24px rgba(0,0,0,.07)}
        .tk-kpi-ic{width:38px;height:38px;border-radius:11px;display:flex;align-items:center;justify-content:center;font-size:18px;flex-shrink:0}
        .tk-view-btn{padding:8px 14px;border-radius:10px;border:1px solid #e2e8f0;background:#fff;font-size:12px;font-weight:600;cursor:pointer;color:#6b7280;font-family:inherit;transition:all .18s}
        .tk-view-btn.active{background:#1a1a1a;color:#fff;border-color:#1a1a1a}
        .tk-filter-pill{padding:7px 14px;border-radius:22px;border:none;cursor:pointer;font-size:11.5px;font-weight:600;font-family:inherit;transition:all .2s;background:transparent;color:#94a3b8}
        .tk-filter-pill.active{background:#1a1a1a;color:#fff;box-shadow:0 4px 12px rgba(26,26,26,.2)}
        .tk-filter-pill:hover:not(.active){color:#1a1a1a;background:#f1f5f9}
        .tk-add-btn{
          display:flex;align-items:center;gap:8px;padding:10px 20px;border-radius:14px;border:none;cursor:pointer;
          background:linear-gradient(135deg,#312e81,#4338ca,#6366f1);color:#fff;font-size:12.5px;font-weight:700;
          font-family:inherit;animation:tk-pulse 2.5s ease-in-out infinite;
          box-shadow:0 4px 16px rgba(99,102,241,.4);transition:transform .18s,box-shadow .18s;
          position:relative;overflow:hidden;
        }
        .tk-add-btn::after{content:"";position:absolute;inset:0;background:linear-gradient(105deg,transparent 35%,rgba(255,255,255,.28) 50%,transparent 65%);background-size:200% 100%;animation:tk-shimmer 2.4s ease-in-out infinite}
        .tk-add-btn:hover{transform:translateY(-2px);box-shadow:0 8px 24px rgba(99,102,241,.5)}
        .tk-add-btn span{position:relative;z-index:1}

        /* ── Kanban column ── */
        .tk-col{background:#f8fafc;border:1px solid #e8e8e5;border-radius:18px;padding:14px;min-height:180px;flex:1}
        .tk-col-head{display:flex;align-items:center;gap:8px;margin-bottom:12px;padding-bottom:10px;border-bottom:1px solid #e8e8e5}
        .tk-card{
          background:#fff;border:1px solid #f1f5f9;border-radius:14px;padding:13px 14px;
          margin-bottom:8px;cursor:pointer;transition:transform .18s,box-shadow .18s;
          border-left-width:3px;
        }
        .tk-card:hover{transform:translateY(-2px);box-shadow:0 8px 20px rgba(0,0,0,.07)}
        .tk-card.done{opacity:.55}
        .tk-card-title{font-size:12.5px;font-weight:600;line-height:1.4;margin-bottom:7px}
        .tk-card-done .tk-card-title{text-decoration:line-through;color:#9ca3af}
        .tk-card-meta{display:flex;flex-wrap:wrap;gap:4px}
        .tk-badge{font-size:9.5px;padding:2px 7px;border-radius:20px;font-weight:700}
        .tk-due{font-size:10px;font-weight:600;margin-top:6px}
        .tk-due.overdue{color:#dc2626}
        .tk-due.ok{color:#9ca3af}

        /* List row */
        .tk-row{display:flex;align-items:center;gap:12px;background:#fff;border:1px solid #f1f5f9;border-radius:14px;padding:12px 16px;transition:box-shadow .18s}
        .tk-row:hover{box-shadow:0 6px 18px rgba(0,0,0,.06)}
        .tk-row.done{opacity:.55}
        .tk-status-btn{width:22px;height:22px;border-radius:6px;border:2px solid;display:flex;align-items:center;justify-content:center;flex-shrink:0;cursor:pointer;font-size:11px;font-weight:700;transition:all .2s;background:transparent;font-family:inherit}
      `}</style>

      <div className="max-w-6xl mx-auto px-4 py-5">
        {/* ── Hero ── */}
        <div className="tk-hero tk-fade-up">
          <div className="tk-hero-orb" style={{top:"-40%",right:"-6%",width:280,height:280,background:"radial-gradient(circle,rgba(129,140,248,.3),transparent 70%)",animation:"tk-orb 9s ease-in-out infinite"}}/>
          <div className="tk-hero-orb" style={{bottom:"-50%",left:"8%",width:200,height:200,background:"radial-gradient(circle,rgba(99,102,241,.2),transparent 70%)",animation:"tk-orb 11s ease-in-out infinite reverse"}}/>
          <div style={{position:"relative",zIndex:1,display:"flex",flexWrap:"wrap",alignItems:"center",justifyContent:"space-between",gap:16}}>
            <div>
              <div style={{fontSize:10,color:"rgba(255,255,255,.65)",fontWeight:700,letterSpacing:1.2,marginBottom:6}}>📋 {tr("page_title_tasks",lang).toUpperCase()}</div>
              <div style={{display:"flex",alignItems:"baseline",gap:10,flexWrap:"wrap"}}>
                <span style={{fontSize:34,fontWeight:800,color:"#fff",letterSpacing:-.5}}><KpiNum value={safeTasks.length} active={kpiActive}/></span>
                <span style={{fontSize:13,color:"rgba(255,255,255,.65)",fontWeight:600}}>
                  {lang==="ru"?"задач":lang==="en"?"tasks":"вазифа"}
                </span>
                {overdue.length>0&&(
                  <span style={{fontSize:11,padding:"3px 10px",borderRadius:20,background:"rgba(220,38,38,.4)",color:"#fca5a5",fontWeight:700,border:"1px solid rgba(220,38,38,.3)"}}>
                    ⚠️ {overdue.length} {lang==="ru"?"просрочено":lang==="en"?"overdue":"таъхир"}
                  </span>
                )}
              </div>
              <p style={{fontSize:11,color:"rgba(255,255,255,.55)",marginTop:5}}>
                ✓ {done.length} {lang==="ru"?"выполнено":lang==="en"?"done":"иҷро шуд"} ·
                ◑ {inProg.length} {lang==="ru"?"в процессе":lang==="en"?"in progress":"дар иҷро"} ·
                ○ {todo.length} {lang==="ru"?"ожидает":lang==="en"?"pending":"мунтазир"}
              </p>
            </div>
            {canEdit&&(
              <button onClick={()=>setShowAdd(true)} className="tk-add-btn">
                <span style={{fontSize:16}}>＋</span>
                <span>{lang==="ru"?"Новая задача":lang==="en"?"New task":"Вазифаи нав"}</span>
              </button>
            )}
          </div>
        </div>

        {/* ── KPI strip ── */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-5">
          {[
            {label:lang==="ru"?"Всего":lang==="en"?"Total":"Ҳамагӣ",   val:safeTasks.length, ic:"📋", bg:"#f1f5f9", vc:"#334155", delay:0},
            {label:lang==="ru"?"Ожидает":lang==="en"?"Pending":"Мунтазир", val:todo.length,     ic:"○",  bg:"#f8fafc", vc:"#64748b", delay:.05},
            {label:lang==="ru"?"Просрочено":lang==="en"?"Overdue":"Таъхир", val:overdue.length,  ic:"⚠️", bg:overdue.length>0?"#fef2f2":"#f0fdf4", vc:overdue.length>0?"#dc2626":"#16a34a", delay:.1},
            {label:lang==="ru"?"Выполнено":lang==="en"?"Done":"Тамом",      val:done.length,     ic:"✓",  bg:"#f0fdf4", vc:"#16a34a", delay:.15},
          ].map((k,i)=>(
            <div key={k.label} className="tk-kpi" style={{animationDelay:`${k.delay}s`}}>
              <div className="tk-kpi-ic" style={{background:k.bg,fontSize:k.ic.length>1?16:18}}>{k.ic}</div>
              <div>
                <div style={{fontSize:10,color:"#94a3b8",fontWeight:700,letterSpacing:.4,textTransform:"uppercase"}}>{k.label}</div>
                <div style={{fontSize:22,fontWeight:800,color:k.vc,letterSpacing:-.5}}><KpiNum value={k.val} active={kpiActive}/></div>
              </div>
            </div>
          ))}
        </div>

        {/* ── Toolbar: view toggle + filters ── */}
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div style={{display:"flex",gap:4,background:"#fff",border:"1px solid #e2e8f0",borderRadius:12,padding:3}}>
            {(["kanban","list"] as View[]).map(v=>(
              <button key={v} onClick={()=>setView(v)} className={`tk-view-btn${view===v?" active":""}`}>
                {v==="kanban"?"⬛ Kanban":"≡ "+tr("tasks_filter_all",lang)}
              </button>
            ))}
          </div>
          <div style={{display:"flex",gap:2,background:"#fff",border:"1px solid #e2e8f0",borderRadius:22,padding:3}}>
            {(["all","todo","in_progress","done"] as const).map(k=>(
              <button key={k} onClick={()=>setFilter(k)} className={`tk-filter-pill${filter===k?" active":""}`}>
                {k==="all"?tr("tasks_filter_all",lang):STATUS_CONFIG[k].label}
              </button>
            ))}
          </div>
          <ExportButtons onPdf={exportTasksPDF} onExcel={exportTasksExcel}/>
        </div>

        {/* ── KANBAN VIEW ── */}
        {view==="kanban"&&(
          <div className="flex gap-4 items-start flex-wrap">
            {(["todo","in_progress","done"] as TaskStatus[]).map(status=>{
              const cfg=STATUS_CONFIG[status];
              const colTasks=safeTasks.filter(t=>t.status===status);
              return(
                <div key={status} className="tk-col" style={{minWidth:280,flex:"1 1 280px"}}>
                  <div className="tk-col-head">
                    <span style={{width:26,height:26,borderRadius:8,background:cfg.bg,color:cfg.color,display:"flex",alignItems:"center",justifyContent:"center",fontWeight:800,fontSize:14}}>{cfg.icon}</span>
                    <span style={{fontSize:13,fontWeight:700,color:"#1a1a1a"}}>{cfg.label}</span>
                    <span style={{marginLeft:"auto",fontSize:11,fontWeight:700,color:cfg.color,background:cfg.bg,padding:"2px 8px",borderRadius:20}}>{colTasks.length}</span>
                  </div>
                  {colTasks.length===0&&(
                    <div style={{textAlign:"center",padding:"24px 0",color:"#cbd5e1",fontSize:12}}>
                      {status==="done"?"🎉 Нет выполненных":"📭 Нет задач"}
                    </div>
                  )}
                  {colTasks.map(task=>{
                    const pCfg=PRIORITY_CONFIG[task.priority as TaskPriority]||PRIORITY_CONFIG.normal;
                    const isOverdue=task.status!=="done"&&new Date(task.dueDate)<new Date();
                    return(
                      <div key={task.id} className={`tk-card${task.status==="done"?" done tk-card-done":""}`}
                        style={{borderLeftColor:pCfg.dot}}
                        onClick={()=>canEdit&&updateTaskStatus(task.id,task.status==="done"?"todo":task.status==="todo"?"in_progress":"done")}>
                        <div className="tk-card-title">{task.title}</div>
                        <div className="tk-card-meta">
                          <span className="tk-badge" style={{background:pCfg.bg,color:pCfg.color}}>{pCfg.label}</span>
                          <span className="tk-badge" style={{background:"#f1f5f9",color:"#64748b"}}>{MODULE_ICON[task.module]||"📋"} {task.module}</span>
                          {task.assigneeName&&<span className="tk-badge" style={{background:"#eff6ff",color:"#2563eb"}}>👤 {task.assigneeName}</span>}
                        </div>
                        <div className={`tk-due ${isOverdue?"overdue":"ok"}`}>
                          {isOverdue?"⚠️ Таъхир: ":"🗓 "}{task.dueDate}
                        </div>
                      </div>
                    );
                  })}
                  {canEdit&&status!=="done"&&(
                    <button onClick={()=>setShowAdd(true)}
                      style={{width:"100%",marginTop:6,padding:"8px 0",borderRadius:10,border:"1.5px dashed #cbd5e1",background:"transparent",color:"#94a3b8",fontSize:12,cursor:"pointer",fontFamily:"inherit",transition:"all .18s"}}
                      onMouseOver={e=>{(e.target as HTMLElement).style.background="#f8fafc";(e.target as HTMLElement).style.color="#4338ca"}}
                      onMouseOut={e=>{(e.target as HTMLElement).style.background="transparent";(e.target as HTMLElement).style.color="#94a3b8"}}>
                      ＋ {lang==="ru"?"Добавить":lang==="en"?"Add":"Илова"}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* ── LIST VIEW ── */}
        {view==="list"&&(
          <div className="flex flex-col gap-2">
            {filtered.length===0&&(
              <div style={{textAlign:"center",padding:"64px 0",color:"#94a3b8"}}>
                <div style={{fontSize:40,marginBottom:12}}>📋</div>
                <div style={{fontSize:14,fontWeight:600}}>{tr("not_found",lang)}</div>
              </div>
            )}
            {filtered.map(task=>{
              const pCfg=PRIORITY_CONFIG[task.priority as TaskPriority]||PRIORITY_CONFIG.normal;
              const sCfg=STATUS_CONFIG[task.status as TaskStatus]||STATUS_CONFIG.todo;
              const isOverdue=task.status!=="done"&&new Date(task.dueDate)<new Date();
              return(
                <div key={task.id} className={`tk-row${task.status==="done"?" done":""}`}>
                  <button
                    className="tk-status-btn"
                    style={{borderColor:sCfg.color,color:sCfg.color,background:task.status!=="todo"?sCfg.bg:"transparent"}}
                    onClick={()=>canEdit&&updateTaskStatus(task.id,task.status==="done"?"todo":task.status==="todo"?"in_progress":"done")}>
                    {task.status==="done"?"✓":task.status==="in_progress"?"◑":""}
                  </button>
                  <div style={{flex:1,minWidth:0}}>
                    <div style={{fontSize:13,fontWeight:600,textDecoration:task.status==="done"?"line-through":"none",color:task.status==="done"?"#9ca3af":"#1a1a1a"}}>{task.title}</div>
                    <div style={{display:"flex",gap:4,flexWrap:"wrap",marginTop:4}}>
                      <span className="tk-badge" style={{background:pCfg.bg,color:pCfg.color}}>{pCfg.label}</span>
                      {task.assigneeName&&<span className="tk-badge" style={{background:"#eff6ff",color:"#2563eb"}}>👤 {task.assigneeName}</span>}
                      <span className="tk-badge" style={{background:"#f1f5f9",color:"#64748b"}}>{MODULE_ICON[task.module]||"📋"} {task.module}</span>
                    </div>
                  </div>
                  <div style={{textAlign:"right",flexShrink:0}}>
                    <span style={{fontSize:10,fontWeight:700,padding:"3px 8px",borderRadius:20,background:isOverdue?"#fef2f2":"#f1f5f9",color:isOverdue?"#dc2626":"#9ca3af"}}>
                      {isOverdue?"⚠️ Таъхир":task.dueDate}
                    </span>
                    <div style={{fontSize:9,color:"#cbd5e1",marginTop:2}}>{sCfg.label}</div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* ── Add / Edit Modal ── */}
      {(showAdd||editTask)&&(
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4" onClick={()=>{setShowAdd(false);setEditTask(null);}}>
          <div className="bg-white rounded-2xl w-full max-w-md overflow-hidden shadow-2xl" onClick={e=>e.stopPropagation()}>
            <div style={{padding:"16px 20px",borderBottom:"1px solid #f1f5f9",display:"flex",alignItems:"center",justifyContent:"space-between"}}>
              <span style={{fontSize:14,fontWeight:700}}>{editTask?"Таҳрири вазифа":"Вазифаи нав"}</span>
              <button onClick={()=>{setShowAdd(false);setEditTask(null);}} style={{width:28,height:28,borderRadius:8,border:"none",background:"#f1f5f9",cursor:"pointer",fontSize:14,display:"flex",alignItems:"center",justifyContent:"center"}}>✕</button>
            </div>
            <AddTaskForm
              users={authUsers} projects={projects}
              currentUser={{id:currentUser?.id??"",name:currentUser?.name??""}}
              initialData={editTask}
              onSave={(t:any)=>{
                if(editTask&&updateTask) updateTask(editTask.id,t);
                else addTask(t);
                setShowAdd(false);setEditTask(null);
              }}
              onCancel={()=>{setShowAdd(false);setEditTask(null);}}
            />
          </div>
        </div>
      )}
    </div>
  );
}

function AddTaskForm({users,projects,currentUser,initialData,onSave,onCancel}:any){
  const [form,setForm]=useState(initialData??{
    title:"",assigneeId:currentUser.id,assigneeName:currentUser.name,
    dueDate:today(),priority:"normal" as TaskPriority,status:"todo" as TaskStatus,
    module:"general",projectId:undefined as number|undefined,
  });
  const inp="w-full px-3 py-2 border border-gray-100 rounded-xl text-[12px] focus:outline-none focus:border-indigo-300";
  return(
    <div>
      <div style={{padding:"18px 20px",display:"flex",flexDirection:"column",gap:12}}>
        <div>
          <label style={{fontSize:10,color:"#94a3b8",fontWeight:700,letterSpacing:.5,display:"block",marginBottom:4}}>УНВОН *</label>
          <input className={inp} value={form.title} onChange={e=>setForm((f:any)=>({...f,title:e.target.value}))} placeholder="Вазифаи нав..."/>
        </div>
        <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:10}}>
          <div>
            <label style={{fontSize:10,color:"#94a3b8",fontWeight:700,letterSpacing:.5,display:"block",marginBottom:4}}>ИҶРОКУНАНДА</label>
            <select className={inp} value={form.assigneeId} onChange={e=>{const u=users?.find((x:any)=>x.id===e.target.value);setForm((f:any)=>({...f,assigneeId:e.target.value,assigneeName:u?.name??""}));}}>
              {(users??[]).map((u:any)=><option key={u.id} value={u.id}>{u.name}</option>)}
            </select>
          </div>
          <div>
            <label style={{fontSize:10,color:"#94a3b8",fontWeight:700,letterSpacing:.5,display:"block",marginBottom:4}}>МӮҲЛАТ</label>
            <input type="date" className={inp} value={form.dueDate} onChange={e=>setForm((f:any)=>({...f,dueDate:e.target.value}))}/>
          </div>
        </div>
        <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:10}}>
          <div>
            <label style={{fontSize:10,color:"#94a3b8",fontWeight:700,letterSpacing:.5,display:"block",marginBottom:4}}>АҲАМИЯТ</label>
            <select className={inp} value={form.priority} onChange={e=>setForm((f:any)=>({...f,priority:e.target.value}))}>
              <option value="urgent">Зарур!</option><option value="high">Баланд</option>
              <option value="normal">Муъмулӣ</option><option value="low">Паст</option>
            </select>
          </div>
          <div>
            <label style={{fontSize:10,color:"#94a3b8",fontWeight:700,letterSpacing:.5,display:"block",marginBottom:4}}>МОДУЛ</label>
            <select className={inp} value={form.module} onChange={e=>setForm((f:any)=>({...f,module:e.target.value}))}>
              <option value="crm">🏠 Фурӯш</option><option value="production">🏭 Истеҳсол</option>
              <option value="warehouse">📦 Склад</option><option value="finance">💰 Молия</option>
              <option value="general">📋 Умумӣ</option>
            </select>
          </div>
        </div>
      </div>
      <div style={{padding:"0 20px 18px",display:"flex",gap:8}}>
        <button onClick={onCancel} style={{flex:1,padding:"10px 0",border:"1px solid #e2e8f0",borderRadius:12,fontSize:12,cursor:"pointer",background:"#fff",fontFamily:"inherit",color:"#6b7280",transition:"background .15s"}}
          onMouseOver={e=>(e.currentTarget.style.background="#f8fafc")} onMouseOut={e=>(e.currentTarget.style.background="#fff")}>
          Бекор
        </button>
        <button onClick={()=>{if(!form.title.trim())return;onSave(form);}}
          style={{flex:2,padding:"10px 0",borderRadius:12,fontSize:12,fontWeight:700,cursor:"pointer",border:"none",fontFamily:"inherit",
            background:"linear-gradient(135deg,#312e81,#4338ca)",color:"#fff",transition:"opacity .15s"}}
          onMouseOver={e=>(e.currentTarget.style.opacity="0.88")} onMouseOut={e=>(e.currentTarget.style.opacity="1")}>
          {initialData?"Сабт кардан":"＋ Илова кардан"}
        </button>
      </div>
    </div>
  );
}
