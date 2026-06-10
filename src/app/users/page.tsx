"use client";
import React, { useState, useEffect } from "react";
import Navbar from "@/components/layout/Navbar";
import { useAuthStore, DEFAULT_ACCESS } from "@/lib/authStore";
import { useStore } from "@/lib/store";
import { useLangStore } from "@/lib/langStore";
import { t as tr } from "@/lib/i18n";
import { supabase, isConfigured } from "@/lib/supabase";
import { COMPANY } from "@/lib/company";
import { exportToExcel } from "@/lib/exportExcel";
import { exportToPDF } from "@/lib/exportPdf";
import ExportButtons from "@/components/ExportButtons";
import type { ModuleKey, AccessLevel, AuthUser } from "@/lib/authStore";

const ROLES = [
  { key:"admin",      label:"Администратор",  color:"bg-red-50 text-red-700",       desc:"Ҳамаи ҳуқуқ" },
  { key:"office",     label:"Офис фурӯш",     color:"bg-blue-50 text-blue-700",     desc:"Фақат фурӯш" },
  { key:"production", label:"Завод",           color:"bg-amber-50 text-amber-700",   desc:"Истеҳсолот" },
  { key:"warehouse",  label:"Анбордор",        color:"bg-green-50 text-green-700",   desc:"Анбор" },
  { key:"finance",    label:"Бухгалтер",       color:"bg-purple-50 text-purple-700", desc:"Молия" },
  { key:"agent",      label:"Таъминотчӣ",     color:"bg-teal-50 text-teal-700",     desc:"Фақат харҷ" },
  { key:"viewer",     label:"Назорат",         color:"bg-gray-100 text-gray-600",    desc:"Фақат хондан" },
];

const MODULES: { key: ModuleKey; label: string; desc: string }[] = [
  { key:"crm",        label:"Омор + Фурӯши хонаҳо", desc:"Дашборд ва шахматка" },
  { key:"production", label:"Истеҳсолот",             desc:"Бетон, дархостҳо" },
  { key:"warehouse",  label:"Анбор",                  desc:"Захира, воридот" },
  { key:"finance",    label:"Молия",                  desc:"Даромад, харҷ, ҳисобот" },
  { key:"tasks",      label:"Вазифаҳо",               desc:"Супориш, мӯҳлат" },
  { key:"sms",        label:"SMS",                    desc:"Огоҳиномаҳо" },
  { key:"log",        label:"Журнал",                 desc:"Таърихи тағйирот" },
  { key:"users",      label:"Идораи система",         desc:"Корбарон, танзимот" },
];

const ACCESS_LEVELS: AccessLevel[] = ["none","view","edit","admin"];
const ACCESS_LABELS: Record<AccessLevel,string> = { none:"Пӯшида", view:"Хондан", edit:"Таҳрир", admin:"Админ" };
const ACCESS_COLORS: Record<AccessLevel,string> = {
  none:"bg-gray-100 text-gray-400",
  view:"bg-blue-50 text-blue-700",
  edit:"bg-amber-50 text-amber-700",
  admin:"bg-red-50 text-red-700",
};

(DEFAULT_ACCESS as any)["agent"] = {
  crm:"none", production:"none", warehouse:"none",
  finance:"view", tasks:"none", sms:"none",
  log:"none", users:"none", settings:"none"
};

export default function AdminPage() {
  const [tab,        setTab]       = useState("users");
  const [mounted,    setMounted]   = useState(false);
  const [showAdd,    setShowAdd]   = useState(false);
  const [editUser,   setEditUser]  = useState<AuthUser|null>(null);
  const [editAccess, setEditAccess]= useState<AuthUser|null>(null);
  const [pwUser,     setPwUser]    = useState<AuthUser|null>(null);
  const [dbStatus,   setDbStatus]  = useState<"checking"|"ok"|"error">("checking");
  const [dbMsg,      setDbMsg]     = useState("");
  const [tableStats, setTableStats]= useState<Record<string,number>>({});
  const [rates,      setRates]     = useState({ usd:10.92, rub:0.12 });
  const [balance,    setBalance]   = useState({ cash:0, card:0 });
  const [saved,      setSaved]     = useState(false);

  useEffect(()=>{
    useAuthStore.persist.rehydrate();
    useStore.persist.rehydrate();
    setMounted(true);
    const st = useStore.getState();
    if (!st._dbLoaded && !st._loading) { st.loadFromDB(); }
  },[]);

  const { users, currentUser, hasAccess, deleteUser , isLoggedIn } = useAuthStore();
  const { lang } = useLangStore();
  const { projects, usdRate, rubRate, initialBalance, setRates:saveRates, setInitialBalance } = useStore();

  useEffect(()=>{ if(!mounted)return; setRates({usd:usdRate,rub:rubRate}); setBalance({cash:initialBalance?.cash??0,card:initialBalance?.card??0}); },[mounted]);

  useEffect(()=>{
    if(!mounted||tab!=="settings")return;
    if(!isConfigured||!supabase){setDbStatus("error");setDbMsg("Supabase калидҳо насб нашудаанд");return;}
    (async()=>{
      try {
        if(!supabase){setDbStatus("error");setDbMsg("Supabase калидҳо насб нашудаанд");return;}
        const tables=["projects","apartments","payments","stock","finance_tx","app_users"];
        const stats:Record<string,number>={};
        for(const t of tables){
          const {count,error}=await supabase.from(t).select("*",{count:"exact",head:true});
          if(error){setDbStatus("error");setDbMsg(`Ҷадвал «${t}» ёфт нашуд`);return;}
          stats[t]=count??0;
        }
        setTableStats(stats);setDbStatus("ok");setDbMsg("Пайваст муваффақ!");
      }catch(e:any){setDbStatus("error");setDbMsg(e.message??"Хато");}
    })();
  },[mounted,tab]);

  if(!mounted)return null;
  // Если currentUser ещё не загружен — ждём (не показываем лок)
  if(!currentUser) return null;
  const isAdmin=hasAccess("users","admin")||currentUser?.role==="admin";
  if(!isAdmin)return(<div className="min-h-screen bg-[#f7f7f5] "><Navbar/><div className="flex items-center justify-center h-64 text-gray-400">🔒 Фақат администратор</div></div>);

  const saveSettings=()=>{saveRates(rates.usd,rates.rub);setInitialBalance(balance.cash,balance.card);setSaved(true);setTimeout(()=>setSaved(false),2000);};

  const exportUsersExcel = () => {
    exportToExcel({
      sheetName:"Корбарон",
      headers:["Ном","Логин","Вазифа","Объектҳо"],
      colWidths:[22,16,18,30],
      rows: users.map(u=>{
        const ri=ROLES.find(r=>r.key===u.role)??ROLES[ROLES.length-1];
        const projNames = (u.allowedProjects??[]).map((id:any)=>projects.find((p:any)=>p.id===id)?.name).filter(Boolean).join(", ");
        return [u.name, u.email??"", ri.label, projNames || "Ҳамаи объектҳо"];
      }),
    }, "korbaron.xlsx");
  };

  const exportUsersPDF = () => {
    exportToPDF({
      title: "👥 Рӯйхати корбарон",
      subtitle: `Бо санаи чоп: ${new Date().toLocaleDateString("ru")} · Ҳамагӣ: ${users.length}`,
      columns: [{label:"Ном"},{label:"Логин"},{label:"Вазифа"},{label:"Объектҳо"}],
      rows: users.map(u=>{
        const ri=ROLES.find(r=>r.key===u.role)??ROLES[ROLES.length-1];
        const projNames = (u.allowedProjects??[]).map((id:any)=>projects.find((p:any)=>p.id===id)?.name).filter(Boolean).join(", ");
        return [u.name, u.email??"", ri.label, projNames || "Ҳамаи объектҳо"];
      }),
    });
  };
  const inp2="w-full px-3 py-2 border border-gray-200 rounded-xl text-[13px]";

  return (
    <div className="min-h-screen bg-[#f7f7f5] ">
      <Navbar/>
      <div className="max-w-5xl mx-auto px-4 py-5">
        <div className="flex items-center justify-between mb-5">
          <div><h1 className="text-[18px] font-semibold">⚙️ Идораи система</h1><p className="text-[12px] text-gray-400 mt-0.5">Фақат администратор</p></div>
          {tab==="users"&&(
            <div className="flex items-center gap-2">
              <ExportButtons onPdf={exportUsersPDF} onExcel={exportUsersExcel}/>
              <button onClick={()=>setShowAdd(true)} className="px-4 py-2 bg-[#1a1a1a] text-white rounded-xl text-[12px] font-medium">+ Корбари нав</button>
            </div>
          )}
        </div>

        <div style={{display:"flex",justifyContent:"center",marginBottom:20}}>
          {[["users","👥",tr("users_tab_users",lang)],["settings","⚙️",tr("users_tab_settings",lang)]].map(([k,icon,l])=>(
            <button key={k} onClick={()=>setTab(k)} className={`px-5 py-2.5 rounded-lg text-[12px] transition-all ${tab===k?"bg-white font-medium shadow-sm":"text-gray-500"}`}>{icon} {l}</button>
          ))}
        </div>

        {tab==="users"&&(
          <div>
            <div className="bg-blue-50 border border-blue-200 rounded-2xl px-4 py-3 mb-5 flex gap-3">
              <span className="flex-shrink-0">🔐</span>
              <div className="text-[11px] text-blue-700"><strong>Бехатарӣ:</strong> 8 соати беэъмолӣ → хориҷ · 3 бор нодурус → 30 дақ блок · Дастрасии объект танзим карда мешавад</div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {users.map(u=>{
                const ri=ROLES.find(r=>r.key===u.role)??ROLES[ROLES.length-1];
                const ic=u.id===currentUser?.id;
                const projCount=u.allowedProjects?.length??0;
                return (
                  <div key={u.id} className={`bg-white border rounded-2xl p-4 ${ic?"border-blue-300":"border-gray-100"}`}>
                    <div className="flex items-start gap-3 mb-3">
                      <div className="w-10 h-10 rounded-xl bg-[#1a1a1a] flex items-center justify-center text-white text-[13px] font-bold flex-shrink-0">{u.initials}</div>
                      <div className="min-w-0">
                        <div className="text-[13px] font-semibold flex items-center gap-1.5 flex-wrap">
                          {u.name}
                          {ic&&<span className="text-[9px] px-1.5 py-0.5 rounded-full bg-blue-100 text-blue-700">Шумо</span>}
                        </div>
                        <div className="text-[11px] text-gray-400 truncate">{u.email}</div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 mb-2 flex-wrap">
                      <span className={`text-[10px] px-2 py-0.5 rounded-full font-medium ${ri.color}`}>{ri.label}</span>
                      {u.isActive===false&&<span className="text-[10px] px-2 py-0.5 rounded-full bg-red-50 text-red-500">Блок</span>}
                      {projCount>0&&<span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-50 text-amber-700">{projCount} объект</span>}
                      {projCount===0&&u.role!=="admin"&&<span className="text-[10px] px-2 py-0.5 rounded-full bg-gray-100 text-gray-500">Ҳамаи объектҳо</span>}
                    </div>
                    {u.phone&&<div className="text-[11px] text-gray-400 mb-2">📞 {u.phone}</div>}
                    <div className="flex gap-1.5 flex-wrap">
                      <button onClick={()=>setEditAccess(u)} className="text-[11px] px-2.5 py-1.5 border border-gray-200 rounded-lg hover:bg-gray-50">🔑 Ҳуқуқ</button>
                      <button onClick={()=>setEditUser(u)} className="text-[11px] px-2.5 py-1.5 border border-gray-200 rounded-lg hover:bg-gray-50">✏️ Таҳрир</button>
                      {!ic&&<button onClick={()=>setPwUser(u)} className="text-[11px] px-2.5 py-1.5 border border-amber-200 text-amber-700 rounded-lg hover:bg-amber-50">🔒 Парол</button>}
                      {!ic&&<button onClick={()=>{if(window.confirm(`«${u.name}» ҳазф?`))deleteUser(u.id);}} className="text-[11px] px-2.5 py-1.5 border border-red-200 text-red-500 rounded-lg hover:bg-red-50">🗑</button>}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {tab==="settings"&&(
          <div className="flex flex-col gap-4">
            <div className={`rounded-2xl border p-5 ${dbStatus==="ok"?"bg-green-50 border-green-200":dbStatus==="error"?"bg-red-50 border-red-200":"bg-gray-50 border-gray-200"}`}>
              <div className="flex items-center gap-3 mb-2">
                {dbStatus==="checking"&&<div className="w-5 h-5 border-2 border-gray-400 border-t-transparent rounded-full animate-spin"/>}
                {dbStatus==="ok"&&<span>✅</span>}{dbStatus==="error"&&<span>❌</span>}
                <div>
                  <div className="text-[13px] font-semibold">{dbStatus==="checking"?"Тафтиш...":dbStatus==="ok"?"Supabase пайваст аст":"Supabase пайваст нест"}</div>
                  {dbMsg&&<div className={`text-[11px] ${dbStatus==="ok"?"text-green-600":"text-red-500"}`}>{dbMsg}</div>}
                </div>
              </div>
              {dbStatus==="ok"&&<div className="grid grid-cols-3 sm:grid-cols-6 gap-2 mt-2">
                {[["projects","Лоиҳаҳо"],["apartments","Хонаҳо"],["payments","Пардохт"],["stock","Анбор"],["finance_tx","Молия"],["app_users","Корбарон"]].map(([k,l])=>(
                  <div key={k} className="bg-white rounded-xl p-2 text-center"><div className="text-[16px] font-bold text-green-600">{tableStats[k]??0}</div><div className="text-[9px] text-gray-400">{l}</div></div>
                ))}
              </div>}
            </div>
            <div className="bg-white border border-gray-100 rounded-2xl p-5">
              <div className="text-[13px] font-semibold mb-3">🏢 {COMPANY.name}</div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[12px]">
                {[["ИНН",COMPANY.inn],["Директор","Сафарализода Умар Амирали"],["Бонк","Ориёнбонк · МФО 350101369"]].map(([k,v])=>(
                  <div key={k} className="flex gap-2"><span className="text-gray-400 w-20">{k}:</span><span className="font-medium">{v}</span></div>
                ))}
              </div>
            </div>
            <div className="bg-white border border-gray-100 rounded-2xl p-5">
              <div className="text-[13px] font-semibold mb-3">💱 Нархи асъор ва баланс</div>
              <div className="grid grid-cols-2 gap-3 mb-4">
                <div><label className="text-[11px] text-gray-400 block mb-1">1 USD = ? TJS</label><input type="number" step="0.01" className={inp2} value={rates.usd} onChange={e=>setRates(r=>({...r,usd:+e.target.value}))}/></div>
                <div><label className="text-[11px] text-gray-400 block mb-1">1 RUB = ? TJS</label><input type="number" step="0.001" className={inp2} value={rates.rub} onChange={e=>setRates(r=>({...r,rub:+e.target.value}))}/></div>
                <div><label className="text-[11px] text-gray-400 block mb-1">💵 Касса</label><input type="number" className={inp2} value={balance.cash} onChange={e=>setBalance(b=>({...b,cash:+e.target.value}))}/></div>
                <div><label className="text-[11px] text-gray-400 block mb-1">🏦 Банк</label><input type="number" className={inp2} value={balance.card} onChange={e=>setBalance(b=>({...b,card:+e.target.value}))}/></div>
              </div>
              <button onClick={saveSettings} className={`w-full py-2.5 rounded-xl text-[12px] font-semibold ${saved?"bg-green-600 text-white":"bg-[#1a1a1a] text-white"}`}>{saved?"✓ Сабт шуд!":"Сабт кардан"}</button>
            </div>
          </div>
        )}
      </div>

      {showAdd&&<AddUserModal projects={projects} onClose={()=>setShowAdd(false)}/>}
      {editUser&&<EditUserModal user={editUser} projects={projects} onClose={()=>setEditUser(null)}/>}
      {editAccess&&<AccessModal user={editAccess} projects={projects} onClose={()=>setEditAccess(null)}/>}
      {pwUser&&<PasswordModal user={pwUser} onClose={()=>setPwUser(null)}/>}
    </div>
  );
}

// ── ADD USER (3 tabs) ─────────────────────────────────────────
function AddUserModal({projects,onClose}:{projects:any[];onClose:()=>void}) {
  const {addUser,users}=useAuthStore();
  const [step,setStep]=useState<"basic"|"pages"|"projects">("basic");
  const [form,setForm]=useState({name:"",email:"",password:"",role:"office",phone:"",initials:""});
  const [access,setAccess]=useState<Record<ModuleKey,AccessLevel>>({...DEFAULT_ACCESS.office});
  const [allowedProjects,setAllowedProjects]=useState<number[]>([]);
  const [financeOnly,setFinanceOnly]=useState(true);
  const [error,setError]=useState("");
  const [saving,setSaving]=useState(false);
  const inp="w-full px-3 py-2 border border-gray-100 rounded-xl text-[12px]";

  const applyRole=(role:string)=>{
    setForm(f=>({...f,role}));
    setAccess({...((DEFAULT_ACCESS as any)[role]??DEFAULT_ACCESS.viewer)});
  };

  const save=async()=>{
    if(!form.name||!form.email||!form.password){setError("Ҳамаи майдонҳоро пур кунед");return;}
    if(users.find(u=>u.email.toLowerCase()===form.email.toLowerCase())){setError("Email аллакай мавҷуд");return;}
    if(form.password.length<6){setError("Парол ≥6 аломат");return;}
    setSaving(true);
    const initials=form.initials||form.name.split(" ").map(n=>n[0]).join("").slice(0,2).toUpperCase();
    await addUser({
      ...form, initials, access, isActive:true,
      createdAt:new Date().toISOString().slice(0,10),
      allowedProjects:allowedProjects.length>0?allowedProjects:undefined,
      financeOnlyOwnProjects:financeOnly&&allowedProjects.length>0,
    });
    onClose();
  };

  const steps=[["basic","Маълумот"],["pages","Саҳифаҳо"],["projects","Объектҳо"]];

  return (
    <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl w-full max-w-lg shadow-xl overflow-y-auto" style={{maxHeight:"92vh"}}>
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100 sticky top-0 bg-white z-10">
          <span className="text-[14px] font-semibold">+ Корбари нав</span>
          <button onClick={onClose} className="text-gray-400 text-xl">✕</button>
        </div>

        {/* Step tabs */}
        <div className="flex border-b border-gray-100 sticky top-[57px] bg-white z-10">
          {steps.map(([k,l],i)=>(
            <button key={k} onClick={()=>setStep(k as any)}
              className={`flex-1 py-3 text-[12px] border-b-2 transition-all ${step===k?"border-[#1a1a1a] font-medium text-gray-900":"border-transparent text-gray-400"}`}>
              <span className={`inline-flex items-center justify-center w-5 h-5 rounded-full text-[10px] mr-1.5 ${step===k?"bg-[#1a1a1a] text-white":"bg-gray-100 text-gray-400"}`}>{i+1}</span>
              {l}
            </button>
          ))}
        </div>

        <div className="p-5">
          {error&&<div className="bg-red-50 border border-red-200 rounded-xl px-3 py-2 text-[11px] text-red-700 mb-3">{error}</div>}

          {/* STEP 1: Basic */}
          {step==="basic"&&(
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div><label className="text-[11px] text-gray-400 block mb-1">Ном*</label><input className={inp} value={form.name} onChange={e=>setForm(f=>({...f,name:e.target.value}))} placeholder="Назарова Гулнора"/></div>
                <div><label className="text-[11px] text-gray-400 block mb-1">Телефон</label><input className={inp} value={form.phone} onChange={e=>setForm(f=>({...f,phone:e.target.value}))} placeholder="+992 9XX XX-XX-XX"/></div>
              </div>
              <div><label className="text-[11px] text-gray-400 block mb-1">Email*</label><input type="email" className={inp} value={form.email} onChange={e=>setForm(f=>({...f,email:e.target.value}))} placeholder="g.nazarova@burji.tj"/></div>
              <div><label className="text-[11px] text-gray-400 block mb-1">Парол* (≥6 аломат)</label><input type="password" className={inp} value={form.password} onChange={e=>setForm(f=>({...f,password:e.target.value}))}/></div>
              <div><label className="text-[11px] text-gray-400 block mb-1">Аббревиатура (ихтиёрӣ)</label><input className={inp} value={form.initials} onChange={e=>setForm(f=>({...f,initials:e.target.value.toUpperCase().slice(0,2)}))} placeholder="НГ — автоматӣ"/></div>
              <div>
                <label className="text-[11px] text-gray-400 block mb-2">Нақши асосӣ</label>
                <div className="flex flex-wrap gap-2">
                  {ROLES.map(r=>(
                    <button key={r.key} onClick={()=>applyRole(r.key)}
                      className={`text-[11px] px-3 py-1.5 rounded-lg border transition-all ${form.role===r.key?"bg-[#1a1a1a] text-white border-[#1a1a1a]":"border-gray-200 text-gray-600 hover:border-gray-300"}`}>
                      {r.label}
                    </button>
                  ))}
                </div>
                <div className="text-[10px] text-gray-400 mt-1">{ROLES.find(r=>r.key===form.role)?.desc}</div>
              </div>
            </div>
          )}

          {/* STEP 2: Pages */}
          {step==="pages"&&(
            <div>
              <div className="bg-blue-50 rounded-xl px-3 py-2 text-[11px] text-blue-700 mb-4">
                <div className="font-semibold mb-0.5">Нақши «{ROLES.find(r=>r.key===form.role)?.label}» насб шудааст.</div>
                <div>Омор = Фурӯши хонаҳо. Агар кормандро ба объекти мушаххас маҳдуд кунед, ӯ танҳо ҳамон объектро мебинад.</div>
              </div>
              <table className="w-full text-[12px]">
                <thead><tr className="border-b border-gray-100">
                  <th className="text-left py-2 text-gray-400 font-medium">Саҳифа</th>
                  {ACCESS_LEVELS.map(l=><th key={l} className="text-center py-2 text-[11px] text-gray-400 font-medium">{ACCESS_LABELS[l]}</th>)}
                </tr></thead>
                <tbody>
                  {MODULES.map(mod=>(
                    <tr key={mod.key} className="border-b border-gray-50">
                      <td className="py-2.5">
                        <div className="font-medium text-[12px]">{mod.label}</div>
                        <div className="text-[10px] text-gray-400">{mod.desc}</div>
                      </td>
                      {ACCESS_LEVELS.map(lvl=>(
                        <td key={lvl} className="py-2.5 text-center">
                          <input type="radio" name={`a-${mod.key}`} checked={access[mod.key]===lvl}
                            onChange={()=>setAccess(a=>({...a,[mod.key]:lvl}))} className="cursor-pointer"/>
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* STEP 3: Projects */}
          {step==="projects"&&(
            <div>
              <div className="bg-amber-50 rounded-xl px-3 py-2 text-[11px] text-amber-700 mb-4">
                💡 Агар ҳеч объект интихоб нашавад — ҳамаи объектҳо намоиш дода мешаванд. Барои маҳдуд кардан — объектҳои зарурӣ интихоб кунед.
              </div>

              <div className="flex flex-col gap-2 mb-4">
                {projects.filter((p:any)=>p.status==="active").map((p:any)=>{
                  const checked=allowedProjects.includes(p.id);
                  return (
                    <button key={p.id} onClick={()=>setAllowedProjects(prev=>checked?prev.filter(x=>x!==p.id):[...prev,p.id])}
                      className={`flex items-center gap-3 px-4 py-3 rounded-xl border text-left transition-all ${checked?"border-[#1a1a1a] bg-gray-50":"border-gray-200 hover:border-gray-300"}`}>
                      <div className={`w-5 h-5 rounded-md border-2 flex items-center justify-center flex-shrink-0 ${checked?"bg-[#1a1a1a] border-[#1a1a1a]":"border-gray-300"}`}>
                        {checked&&<span className="text-white text-[10px]">✓</span>}
                      </div>
                      <span className="text-[16px]">{p.icon}</span>
                      <div>
                        <div className="text-[13px] font-medium">{p.name}</div>
                        <div className="text-[10px] text-gray-400">{p.location}</div>
                      </div>
                      <span className="ml-auto text-[10px] px-2 py-0.5 rounded-full bg-green-50 text-green-700">Фаъол</span>
                    </button>
                  );
                })}
                {projects.filter((p:any)=>p.status==="active").length===0&&(
                  <div className="text-center py-8 text-gray-400 text-[12px]">Лоиҳаҳо нест. Аввал лоиҳа созед.</div>
                )}
              </div>

              {allowedProjects.length>0&&(
                <div className="border border-gray-200 rounded-xl p-3">
                  <label className="flex items-center gap-3 cursor-pointer">
                    <div onClick={()=>setFinanceOnly(f=>!f)} className={`w-5 h-5 rounded-md border-2 flex items-center justify-center flex-shrink-0 ${financeOnly?"bg-[#1a1a1a] border-[#1a1a1a]":"border-gray-300"}`}>
                      {financeOnly&&<span className="text-white text-[10px]">✓</span>}
                    </div>
                    <div>
                      <div className="text-[12px] font-medium">Молияро танҳо аз объектҳои худ нишон деҳ</div>
                      <div className="text-[10px] text-gray-400">Пардохтҳо ва харҷҳои дигар объектҳо пинҳон мешаванд</div>
                    </div>
                  </label>
                </div>
              )}

              {/* Summary */}
              <div className="mt-4 bg-gray-50 rounded-xl p-3 text-[11px]">
                <div className="font-medium mb-2 text-gray-600">Хулоса дастрасии корбар:</div>
                <div className="flex flex-col gap-1">
                  <div className="flex gap-2"><span className="text-gray-400 w-20">Нақш:</span><span>{ROLES.find(r=>r.key===form.role)?.label}</span></div>
                  <div className="flex gap-2"><span className="text-gray-400 w-20">Объектҳо:</span><span>{allowedProjects.length>0?`${allowedProjects.length} объект интихоб шуд`:"Ҳамаи объектҳо"}</span></div>
                  <div className="flex gap-2"><span className="text-gray-400 w-20">Молия:</span><span>{allowedProjects.length>0&&financeOnly?"Танҳо объектҳои худ":"Ҳамаи молия"}</span></div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 pb-5 flex gap-2 sticky bottom-0 bg-white border-t border-gray-100 pt-3">
          {step!=="basic"&&<button onClick={()=>setStep(step==="projects"?"pages":"basic")} className="px-4 py-2 border border-gray-200 rounded-xl text-[12px]">← Орқа</button>}
          <button onClick={onClose} className="px-4 py-2 border border-gray-200 rounded-xl text-[12px]">Бекор</button>
          <div className="flex-1"/>
          {step!=="projects"?(
            <button onClick={()=>setStep(step==="basic"?"pages":"projects")} className="px-5 py-2 bg-[#1a1a1a] text-white rounded-xl text-[12px] font-medium">Давом →</button>
          ):(
            <button onClick={save} disabled={saving} className="px-5 py-2 bg-green-600 text-white rounded-xl text-[12px] font-semibold disabled:opacity-50">{saving?"Сабт...":"✓ Корбар сохтан"}</button>
          )}
        </div>
      </div>
    </div>
  );
}

// ── EDIT USER ─────────────────────────────────────────────────
function EditUserModal({user,projects,onClose}:{user:AuthUser;projects:any[];onClose:()=>void}) {
  const {updateUser}=useAuthStore();
  const [form,setForm]=useState({name:user.name,phone:user.phone||"",role:user.role,isActive:user.isActive!==false});
  const [allowedProjects,setAllowedProjects]=useState<number[]>(user.allowedProjects||[]);
  const [financeOnly,setFinanceOnly]=useState(user.financeOnlyOwnProjects??true);
  const [saving,setSaving]=useState(false);
  const inp="w-full px-3 py-2 border border-gray-100 rounded-xl text-[12px]";

  const save=async()=>{
    setSaving(true);
    await updateUser(user.id,{
      ...form,
      access:(DEFAULT_ACCESS as any)[form.role]??DEFAULT_ACCESS.viewer,
      allowedProjects:allowedProjects.length>0?allowedProjects:undefined,
      financeOnlyOwnProjects:financeOnly&&allowedProjects.length>0,
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl w-full max-w-sm shadow-xl overflow-y-auto" style={{maxHeight:"90vh"}}>
        <div className="flex items-center justify-between px-5 py-4 border-b"><span className="text-[14px] font-semibold">✏️ {user.name}</span><button onClick={onClose} className="text-gray-400 text-xl">✕</button></div>
        <div className="p-5 space-y-3">
          <div><label className="text-[11px] text-gray-400 block mb-1">Ном</label><input className={inp} value={form.name} onChange={e=>setForm(f=>({...f,name:e.target.value}))}/></div>
          <div><label className="text-[11px] text-gray-400 block mb-1">Телефон</label><input className={inp} value={form.phone} onChange={e=>setForm(f=>({...f,phone:e.target.value}))}/></div>
          <div><label className="text-[11px] text-gray-400 block mb-1">Нақш</label>
            <select className={inp} value={form.role} onChange={e=>setForm(f=>({...f,role:e.target.value}))}>
              {ROLES.map(r=><option key={r.key} value={r.key}>{r.label}</option>)}
            </select></div>
          <label className="flex items-center gap-2 text-[12px] cursor-pointer"><input type="checkbox" checked={form.isActive} onChange={e=>setForm(f=>({...f,isActive:e.target.checked}))}/>Фаъол</label>

          <div className="border-t border-gray-100 pt-3">
            <div className="text-[11px] text-gray-400 mb-2">Объектҳо (холӣ = ҳамааш):</div>
            <div className="flex flex-col gap-1.5">
              {projects.filter((p:any)=>p.status==="active").map((p:any)=>{
                const checked=allowedProjects.includes(p.id);
                return (
                  <button key={p.id} onClick={()=>setAllowedProjects(prev=>checked?prev.filter(x=>x!==p.id):[...prev,p.id])}
                    className={`flex items-center gap-2 px-3 py-2 rounded-lg border text-left text-[12px] ${checked?"border-[#1a1a1a] bg-gray-50":"border-gray-200"}`}>
                    <span className={`w-4 h-4 rounded border flex-shrink-0 flex items-center justify-center text-[9px] ${checked?"bg-[#1a1a1a] border-[#1a1a1a] text-white":"border-gray-300"}`}>{checked?"✓":""}</span>
                    {p.icon} {p.name}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
        <div className="flex gap-2 px-5 pb-5">
          <button onClick={onClose} className="flex-1 py-2 border border-gray-200 rounded-xl text-[12px]">Бекор</button>
          <button onClick={save} disabled={saving} className="flex-1 py-2 bg-[#1a1a1a] text-white rounded-xl text-[12px] font-semibold disabled:opacity-50">{saving?"Сабт...":"Сабт"}</button>
        </div>
      </div>
    </div>
  );
}

// ── ACCESS MATRIX ─────────────────────────────────────────────
function AccessModal({user,projects,onClose}:{user:AuthUser;projects:any[];onClose:()=>void}) {
  const {updateUser}=useAuthStore();
  const [access,setAccess]=useState<Record<ModuleKey,AccessLevel>>({...(DEFAULT_ACCESS.viewer),...(user.access??{})});
  const [allowedProjects,setAllowedProjects]=useState<number[]>(user.allowedProjects||[]);
  const [saving,setSaving]=useState(false);

  return (
    <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl w-full max-w-lg shadow-xl overflow-y-auto" style={{maxHeight:"90vh"}}>
        <div className="flex items-center justify-between px-5 py-4 border-b sticky top-0 bg-white"><span className="text-[14px] font-semibold">🔑 {user.name}</span><button onClick={onClose} className="text-gray-400 text-xl">✕</button></div>
        <div className="p-5">
          <div className="mb-4 flex flex-wrap gap-2">
            {ROLES.map(r=><button key={r.key} onClick={()=>setAccess({...((DEFAULT_ACCESS as any)[r.key]??DEFAULT_ACCESS.viewer)})} className={`text-[11px] px-3 py-1.5 rounded-lg border ${r.color}`}>{r.label}</button>)}
          </div>
          <table className="w-full text-[12px] mb-4">
            <thead><tr className="border-b border-gray-100"><th className="text-left py-2 text-gray-400">Саҳифа</th>{ACCESS_LEVELS.map(l=><th key={l} className="text-center py-2 text-[11px] text-gray-400">{ACCESS_LABELS[l]}</th>)}</tr></thead>
            <tbody>
              {MODULES.map(mod=>(
                <tr key={mod.key} className="border-b border-gray-50">
                  <td className="py-2.5 font-medium">{mod.label}</td>
                  {ACCESS_LEVELS.map(lvl=><td key={lvl} className="py-2.5 text-center"><input type="radio" name={`a-${mod.key}`} checked={access[mod.key]===lvl} onChange={()=>setAccess(a=>({...a,[mod.key]:lvl}))}/></td>)}
                </tr>
              ))}
            </tbody>
          </table>

          <div className="border-t border-gray-100 pt-4">
            <div className="text-[12px] font-medium mb-2">Объектҳо (холӣ = ҳамааш):</div>
            <div className="flex flex-col gap-1.5">
              {projects.filter((p:any)=>p.status==="active").map((p:any)=>{
                const checked=allowedProjects.includes(p.id);
                return (
                  <button key={p.id} onClick={()=>setAllowedProjects(prev=>checked?prev.filter(x=>x!==p.id):[...prev,p.id])}
                    className={`flex items-center gap-2 px-3 py-2 rounded-lg border text-left text-[12px] ${checked?"border-[#1a1a1a] bg-gray-50":"border-gray-200"}`}>
                    <span className={`w-4 h-4 rounded border flex-shrink-0 flex items-center justify-center text-[9px] ${checked?"bg-[#1a1a1a] border-[#1a1a1a] text-white":"border-gray-300"}`}>{checked?"✓":""}</span>
                    {p.icon} {p.name}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
        <div className="px-5 pb-5 flex gap-2">
          <button onClick={onClose} className="flex-1 py-2 border border-gray-200 rounded-xl text-[12px]">Бекор</button>
          <button onClick={async()=>{setSaving(true);await updateUser(user.id,{access,allowedProjects:allowedProjects.length>0?allowedProjects:undefined});onClose();}} disabled={saving} className="flex-1 py-2 bg-[#1a1a1a] text-white rounded-xl text-[12px] font-semibold disabled:opacity-50">{saving?"Сабт...":"Сабт"}</button>
        </div>
      </div>
    </div>
  );
}

// ── PASSWORD MODAL ────────────────────────────────────────────
function PasswordModal({user,onClose}:{user:AuthUser;onClose:()=>void}) {
  const {updateUser}=useAuthStore();
  const [pw,setPw]=useState(""); const [pw2,setPw2]=useState("");
  const [done,setDone]=useState(false); const [saving,setSaving]=useState(false);
  const match=pw===pw2; const inp="w-full px-3 py-2 border border-gray-100 rounded-xl text-[12px]";
  return (
    <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl w-full max-w-sm shadow-xl p-5">
        <div className="flex items-center justify-between mb-4"><span className="text-[14px] font-semibold">🔒 {user.name}</span><button onClick={onClose} className="text-gray-400 text-xl">✕</button></div>
        {done?<div className="bg-green-50 rounded-xl p-4 text-center text-[12px] text-green-700 font-semibold">✅ Парол тағйир ёфт!</div>:(
          <>
            <div className="space-y-3 mb-4">
              <div><label className="text-[11px] text-gray-400 block mb-1">Пароли нав (≥6)</label><input type="password" className={inp} value={pw} onChange={e=>setPw(e.target.value)}/></div>
              <div><label className="text-[11px] text-gray-400 block mb-1">Тасдиқ</label>
                <input type="password" className={`${inp} ${pw2&&!match?"border-red-300":""}`} value={pw2} onChange={e=>setPw2(e.target.value)}/>
                {pw2&&!match&&<div className="text-[10px] text-red-500 mt-0.5">Мувофиқат намекунад</div>}
              </div>
            </div>
            <div className="flex gap-2">
              <button onClick={onClose} className="flex-1 py-2 border border-gray-200 rounded-xl text-[12px]">Бекор</button>
              <button onClick={async()=>{if(!pw||pw.length<6||!match)return;setSaving(true);await updateUser(user.id,{password:pw});setDone(true);setTimeout(onClose,1500);}} disabled={!pw||pw.length<6||!match||saving} className="flex-1 py-2 bg-[#1a1a1a] text-white rounded-xl text-[12px] font-semibold disabled:opacity-50">{saving?"Сабт...":"Тағйир"}</button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
