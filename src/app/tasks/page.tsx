"use client";
import { useState, useEffect } from "react";
import Navbar from "@/components/layout/Navbar";
import { useAuthStore } from "@/lib/authStore";
import { useLangStore } from "@/lib/langStore";
import { t as tr } from "@/lib/i18n";

import { useStore } from "@/lib/store";
import { today } from "@/lib/utils";
import type { TaskPriority, TaskStatus } from "@/types";

const PRIORITY_CLS: Record<TaskPriority, string> = { urgent:"bg-red-50 text-red-700", high:"bg-orange-50 text-orange-700", normal:"bg-blue-50 text-blue-700", low:"bg-gray-100 text-gray-500" };
const PRIORITY_LABEL: Record<TaskPriority, string> = { urgent:"Зарур!", high:"Баланд", normal:"Муъмулӣ", low:"Паст" };
const STATUS_LABEL: Record<TaskStatus, string> = { todo:"Иҷро нашуд", in_progress:"Дар иҷро", done:"Иҷро шуд" };

export default function TasksPage() {
  const [filter, setFilter] = useState<"all"|"todo"|"in_progress"|"done">("all");
  const [showAdd, setShowAdd] = useState(false);
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    useAuthStore.persist.rehydrate();
    useStore.persist.rehydrate();
    setMounted(true);
    // Грузим данные из Supabase в фоне
    const st = useStore.getState();
    if (!st._dbLoaded && !st._loading) { st.loadFromDB(); }
  }, []);
  const { tasks, addTask, updateTaskStatus, projects } = useStore();
  const { users: authUsers } = useAuthStore();
  const { currentUser, hasAccess , isLoggedIn } = useAuthStore();
  const { lang } = useLangStore();
  if (!mounted) return null;
  if (!isLoggedIn) { return null; }
  const filtered = tasks.filter(t => filter === "all" ? true : t.status === filter);
  const overdue = tasks.filter(t => t.status !== "done" && new Date(t.dueDate) < new Date()).length;

  return (
    <div className="min-h-screen bg-[#f7f7f5] ">
      <Navbar />
      <div className="max-w-5xl mx-auto px-6 py-6">
        <div className="flex items-center justify-between mb-5">
          <div><h1 className="text-[18px] font-semibold">{tr("page_title_tasks",lang)}</h1><p className="text-[12px] text-gray-400 mt-1">{tasks.length} умумӣ · {overdue > 0 ? `${overdue} таъхир` : "Ҳамаи мӯҳлатҳо меъёр"}</p></div>
          {hasAccess("tasks", "edit") && <button onClick={() => setShowAdd(true)} className="px-4 py-2 bg-[#1a1a1a] text-white rounded-xl text-[12px] font-medium hover:bg-gray-800">+ Вазифаи нав</button>}
        </div>
        <div className="grid grid-cols-4 gap-3 mb-5">
          {[{lbl:"Ҳама",val:tasks.length,c:""},{lbl:"Иҷро нашуд",val:tasks.filter(t=>t.status==="todo").length,c:""},{lbl:"Таъхир",val:overdue,c:overdue>0?"text-red-600":"text-green-600"},{lbl:"Иҷро шуд",val:tasks.filter(t=>t.status==="done").length,c:"text-green-600"}].map(k=>(
            <div key={k.lbl} className="bg-white border border-gray-100 rounded-2xl p-4"><div className="text-[11px] text-gray-400 mb-1">{k.lbl}</div><div className={`text-[20px] font-semibold ${k.c}`}>{k.val}</div></div>
          ))}
        </div>
        <div style={{display:"flex",justifyContent:"center",marginBottom:20}}>
          {([["all",tr("tasks_filter_all",lang)],["todo",tr("tasks_filter_todo",lang)],["in_progress",tr("tasks_filter_progress",lang)],["done",tr("tasks_filter_done",lang)]] as const).map(([k,l])=>(
            <button key={k} onClick={()=>setFilter(k)} className={`px-4 py-1.5 rounded-lg text-[12px] transition-all ${filter===k?"bg-white font-medium shadow-sm":"text-gray-500"}`}>{l}</button>
          ))}
        </div>
        <div className="flex flex-col gap-2">
          {filtered.map(task => {
            const isOverdue = task.status !== "done" && new Date(task.dueDate) < new Date();
            const dueCls = task.status==="done"?"bg-gray-100 text-gray-400":isOverdue?"bg-red-50 text-red-700":"bg-gray-100 text-gray-500";
            return (
              <div key={task.id} className={`bg-white border border-gray-100 rounded-2xl px-5 py-4 flex items-start gap-4 ${task.status==="done"?"opacity-60":""}`}>
                <button onClick={()=>updateTaskStatus(task.id,task.status==="done"?"todo":task.status==="todo"?"in_progress":"done")}
                  className={`w-5 h-5 rounded-md border-2 flex items-center justify-center flex-shrink-0 mt-0.5 transition-all ${task.status==="done"?"bg-[#1a1a1a] border-[#1a1a1a] text-white text-[10px]":task.status==="in_progress"?"border-blue-400 bg-blue-50":"border-gray-300"}`}>
                  {task.status==="done"?"✓":task.status==="in_progress"?<div className="w-2 h-2 rounded-sm bg-blue-400"/>:null}
                </button>
                <div className="flex-1 min-w-0">
                  <div className={`text-[13px] font-medium ${task.status==="done"?"line-through text-gray-400":""}`}>{task.title}</div>
                  <div className="flex items-center gap-2 mt-2 flex-wrap">
                    <span className={`text-[10px] px-2 py-0.5 rounded-full font-medium ${PRIORITY_CLS[task.priority]}`}>{PRIORITY_LABEL[task.priority]}</span>
                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-blue-50 text-blue-600">{task.assigneeName}</span>
                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-gray-100 text-gray-500">{task.module}</span>
                  </div>
                </div>
                <span className={`text-[10px] px-2 py-0.5 rounded-full font-medium flex-shrink-0 ${dueCls}`}>{isOverdue?"Таъхир!":task.dueDate}</span>
              </div>
            );
          })}
          {filtered.length===0 && <div className="text-center text-gray-400 text-[13px] py-12">Вазифаҳо нест ✓</div>}
        </div>
      </div>
      {showAdd && (
        <div className="fixed inset-0 bg-black/30 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-sm overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100">
              <span className="text-[14px] font-semibold">Вазифаи нав</span>
              <button onClick={()=>setShowAdd(false)} className="text-gray-400 w-7 h-7 flex items-center justify-center rounded-lg hover:bg-gray-100">✕</button>
            </div>
            <AddTaskForm users={authUsers} projects={projects} currentUser={{ id: currentUser?.id??'', name: currentUser?.name??'' }} onSave={(t:any)=>{addTask(t);setShowAdd(false);}} onCancel={()=>setShowAdd(false)} />
          </div>
        </div>
      )}
    </div>
  );
}

function AddTaskForm({users,projects,currentUser,onSave,onCancel}:any){
  const [form,setForm]=useState({title:"",assigneeId:currentUser.id,assigneeName:currentUser.name,dueDate:today(),priority:"normal" as TaskPriority,status:"todo" as TaskStatus,module:"general",projectId:undefined as number|undefined});
  const inp="w-full px-3 py-2 border border-gray-100 rounded-xl text-[12px]";
  return(
    <div>
      <div className="p-5 flex flex-col gap-2.5">
        <div><label className="text-[11px] text-gray-400 block mb-1">Унвон</label><input className={inp} value={form.title} onChange={e=>setForm(f=>({...f,title:e.target.value}))} placeholder="Вазифа..."/></div>
        <div className="grid grid-cols-2 gap-2">
          <div><label className="text-[11px] text-gray-400 block mb-1">Иҷрокунанда</label>
            <select className={inp} value={form.assigneeId} onChange={e=>{const u=users.find((x:any)=>x.id===e.target.value);setForm(f=>({...f,assigneeId:e.target.value,assigneeName:u?.name??""}));}}>
              {users.map((u:any)=><option key={u.id} value={u.id}>{u.name}</option>)}
            </select></div>
          <div><label className="text-[11px] text-gray-400 block mb-1">Мӯҳлат</label><input type="date" className={inp} value={form.dueDate} onChange={e=>setForm(f=>({...f,dueDate:e.target.value}))}/></div>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <div><label className="text-[11px] text-gray-400 block mb-1">Аҳамият</label>
            <select className={inp} value={form.priority} onChange={e=>setForm(f=>({...f,priority:e.target.value as TaskPriority}))}>
              <option value="urgent">Зарур!</option><option value="high">Баланд</option><option value="normal">Муъмулӣ</option><option value="low">Паст</option>
            </select></div>
          <div><label className="text-[11px] text-gray-400 block mb-1">Модул</label>
            <select className={inp} value={form.module} onChange={e=>setForm(f=>({...f,module:e.target.value}))}>
              <option value="crm">Фурӯш</option><option value="production">Истеҳсол</option><option value="warehouse">Склад</option><option value="finance">Молия</option><option value="general">Умумӣ</option>
            </select></div>
        </div>
      </div>
      <div className="px-5 pb-5 flex gap-2">
        <button onClick={onCancel} className="flex-1 py-2 border border-gray-200 rounded-xl text-[12px]">Бекор</button>
        <button onClick={()=>{if(!form.title.trim())return;onSave(form);}} className="flex-1 py-2 bg-[#1a1a1a] text-white rounded-xl text-[12px] font-medium">Сабт</button>
      </div>
    </div>
  );
}
