
"use client";
import React, { useState, useEffect } from "react";
import Navbar from "@/components/layout/Navbar";
import { useAuthStore, DEFAULT_ACCESS } from "@/lib/authStore";
import { useStore } from "@/lib/store";
import { supabase, isConfigured } from "@/lib/supabase";
import { COMPANY } from "@/lib/company";
import type { ModuleKey, AccessLevel, AuthUser } from "@/lib/authStore";

const ROLES = [
  { key:"admin",      label:"Администратор",  color:"bg-red-50 text-red-700",       desc:"Ҳамаи ҳуқуқ" },
  { key:"office",     label:"Офис / Фурӯш",   color:"bg-blue-50 text-blue-700",     desc:"CRM, молия" },
  { key:"production", label:"Завод",           color:"bg-amber-50 text-amber-700",   desc:"Истеҳсолот" },
  { key:"warehouse",  label:"Анбордор",        color:"bg-green-50 text-green-700",   desc:"Анбор" },
  { key:"finance",    label:"Бухгалтер",       color:"bg-purple-50 text-purple-700", desc:"Молия" },
  { key:"agent",      label:"Таъминотчӣ",     color:"bg-teal-50 text-teal-700",     desc:"Фақат харҷ" },
  { key:"viewer",     label:"Назорат",         color:"bg-gray-100 text-gray-600",    desc:"Фақат хондан" },
];

const MODULES: { key: ModuleKey; label: string }[] = [
  { key:"crm",        label:"Фурӯши хонаҳо" },
  { key:"production", label:"Истеҳсолот" },
  { key:"warehouse",  label:"Анбор" },
  { key:"finance",    label:"Молия" },
  { key:"tasks",      label:"Вазифаҳо" },
  { key:"sms",        label:"SMS" },
  { key:"log",        label:"Журнал" },
  { key:"users",      label:"Идораи корбарон" },
  { key:"settings",   label:"Танзимот" },
];

const ACCESS_LEVELS: AccessLevel[] = ["none","view","edit","admin"];
const ACCESS_LABELS: Record<AccessLevel,string> = { none:"Нест", view:"Хондан", edit:"Таҳрир", admin:"Админ" };

// Agent preset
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

  useEffect(()=>{ useStore.persist.rehydrate();
    setMounted(true); useAuthStore.persist.rehydrate(); },[]);

  const { users, currentUser, hasAccess, deleteUser } = useAuthStore();
  const { usdRate, rubRate, initialBalance, setRates:saveRates, setInitialBalance } = useStore();

  useEffect(()=>{ if(!mounted)return; setRates({usd:usdRate,rub:rubRate}); setBalance({cash:initialBalance?.cash??0,card:initialBalance?.card??0}); },[mounted]);

  useEffect(()=>{
    if(!mounted||tab!=="settings")return;
    if(!isConfigured||!supabase){setDbStatus("error");setDbMsg("Supabase калидҳо насб нашудаанд");return;}
    (async()=>{
      try {
        const tables=["projects","apartments","payments","stock","finance_tx","app_users"];
        const stats:Record<string,number>={};
        for(const t of tables){
          const {count,error}=await supabase.from(t).select("*",{count:"exact",head:true});
          if(error){setDbStatus("error");setDbMsg(`Ҷадвал \u00ab${t}\u00bb ёфт нашуд`);return;}
          stats[t]=count??0;
        }
        setTableStats(stats);setDbStatus("ok");setDbMsg("Пайваст муваффақ!");
      }catch(e:any){setDbStatus("error");setDbMsg(e.message??"Хато");}
    })();
  },[mounted,tab]);

  if(!mounted)return null;
  const isAdmin=hasAccess("users","admin")||currentUser?.role==="admin";
  if(!isAdmin)return(<div className="min-h-screen bg-[#f7f7f5]"><Navbar/><div className="flex items-center justify-center h-64 text-gray-400">🔒 Фақат администратор</div></div>);

  const saveSettings=()=>{saveRates(rates.usd,rates.rub);setInitialBalance(balance.cash,balance.card);setSaved(true);setTimeout(()=>setSaved(false),2000);};
  const inp2="w-full px-3 py-2 border border-gray-200 rounded-xl text-[13px]";

  return (
    <div className="min-h-screen bg-[#f7f7f5]">
      <Navbar/>
      <div className="max-w-5xl mx-auto px-4 py-5">
        <div className="flex items-center justify-between mb-5">
          <div><h1 className="text-[18px] font-semibold">⚙️ Идораи система</h1><p className="text-[12px] text-gray-400 mt-0.5">Фақат администратор</p></div>
          {tab==="users"&&<button onClick={()=>setShowAdd(true)} className="px-4 py-2 bg-[#1a1a1a] text-white rounded-xl text-[12px] font-medium">+ Корбари нав</button>}
        </div>

        <div className="flex gap-1 mb-5 bg-gray-100 rounded-xl p-1 w-fit">
          {[["users","👥 Корбарон"],["settings","⚙️ Танзимот"]].map(([k,l])=>(
            <button key={k} onClick={()=>setTab(k)} className={`px-5 py-2.5 rounded-lg text-[12px] transition-all ${tab===k?"bg-white font-medium shadow-sm":"text-gray-500"}`}>{l}</button>
          ))}
        </div>

        {tab==="users"&&(
          <div>
            <div className="bg-blue-50 border border-blue-200 rounded-2xl px-4 py-3 mb-5 flex gap-3">
              <span className="text-lg flex-shrink-0">🔐</span>
              <div className="text-[11px] text-blue-700"><strong>Бехатарӣ:</strong> 10 дақ беэъмолӣ → хориҷ · 3 бор нодурус → 30 дақ блок</div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {users.map(u=>{
                const ri=ROLES.find(r=>r.key===u.role)??ROLES[ROLES.length-1];
                const ic=u.id===currentUser?.id;
                return(
                  <div key={u.id} className={`bg-white border rounded-2xl p-4 ${ic?"border-blue-300":"border-gray-100"}`}>
                    <div className="flex items-start justify-between mb-3">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl bg-[#1a1a1a] flex items-center justify-center text-white text-[13px] font-bold flex-shrink-0">{u.initials}</div>
                        <div>
                          <div className="text-[13px] font-semibold flex items-center gap-1.5">{u.name}{ic&&<span className="text-[9px] px-1.5 py-0.5 rounded-full bg-blue-100 text-blue-700">Шумо</span>}</div>
                          <div className="text-[11px] text-gray-400">{u.email}</div>
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 mb-3">
                      <span className={`text-[10px] px-2 py-0.5 rounded-full font-medium ${ri.color}`}>{ri.label}</span>
                      {u.isActive===false&&<span className="text-[10px] px-2 py-0.5 rounded-full bg-red-50 text-red-500">Блок</span>}
                    </div>
                    {u.phone&&<div className="text-[11px] text-gray-400 mb-3">📞 {u.phone}</div>}
                    <div className="flex gap-1.5 flex-wrap">
                      <button onClick={()=>setEditAccess(u)} className="text-[11px] px-2.5 py-1.5 border border-gray-200 rounded-lg hover:bg-gray-50">🔑</button>
                      <button onClick={()=>setEditUser(u)} className="text-[11px] px-2.5 py-1.5 border border-gray-200 rounded-lg hover:bg-gray-50">✏️</button>
                      {!ic&&<button onClick={()=>setPwUser(u)} className="text-[11px] px-2.5 py-1.5 border border-amber-200 text-amber-700 rounded-lg hover:bg-amber-50">🔒</button>}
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
                {[["ИНН",COMPANY.inn],["Бонк","Ориёнбонк · МФО 350101369"],["Директор","Сафарализода Умар Амирали"]].map(([k,v])=>(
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

      {showAdd&&<AddUserModal onClose={()=>setShowAdd(false)}/>}
      {editUser&&<EditUserModal user={editUser} onClose={()=>setEditUser(null)}/>}
      {editAccess&&<AccessModal user={editAccess} onClose={()=>setEditAccess(null)}/>}
      {pwUser&&<PasswordModal user={pwUser} onClose={()=>setPwUser(null)}/>}
    </div>
  );
}

function AddUserModal({onClose}:{onClose:()=>void}) {
  const {addUser,users}=useAuthStore();
  const [form,setForm]=useState({name:"",email:"",password:"",role:"office",phone:"",initials:""});
  const [error,setError]=useState("");const [saving,setSaving]=useState(false);
  const inp="w-full px-3 py-2 border border-gray-100 rounded-xl text-[12px]";
  const save=async()=>{
    if(!form.name||!form.email||!form.password){setError("Ҳамаи майдонҳоро пур кунед");return;}
    if(users.find(u=>u.email.toLowerCase()===form.email.toLowerCase())){setError("Email аллакай мавҷуд");return;}
    if(form.password.length<6){setError("Парол ≥6 аломат");return;}
    setSaving(true);
    const initials=form.initials||form.name.split(" ").map(n=>n[0]).join("").slice(0,2).toUpperCase();
    const access=(DEFAULT_ACCESS as any)[form.role]??DEFAULT_ACCESS.viewer;
    await addUser({...form,initials,access,isActive:true,createdAt:new Date().toISOString().slice(0,10)});
    onClose();
  };
  return(
    <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl w-full max-w-sm shadow-xl overflow-y-auto" style={{maxHeight:"90vh"}}>
        <div className="flex items-center justify-between px-5 py-4 border-b sticky top-0 bg-white"><span className="text-[14px] font-semibold">+ Корбари нав</span><button onClick={onClose} className="text-gray-400 text-xl">✕</button></div>
        <div className="p-5 space-y-3">
          {error&&<div className="bg-red-50 border border-red-200 rounded-xl px-3 py-2 text-[11px] text-red-700">{error}</div>}
          <div><label className="text-[11px] text-gray-400 block mb-1">Ном*</label><input className={inp} value={form.name} onChange={e=>setForm(f=>({...f,name:e.target.value}))} placeholder="Рустамов Алиҷон"/></div>
          <div><label className="text-[11px] text-gray-400 block mb-1">Email*</label><input type="email" className={inp} value={form.email} onChange={e=>setForm(f=>({...f,email:e.target.value}))} placeholder="ali@burji.tj"/></div>
          <div><label className="text-[11px] text-gray-400 block mb-1">Парол* (≥6)</label><input type="password" className={inp} value={form.password} onChange={e=>setForm(f=>({...f,password:e.target.value}))}/></div>
          <div><label className="text-[11px] text-gray-400 block mb-1">Нақш</label>
            <select className={inp} value={form.role} onChange={e=>setForm(f=>({...f,role:e.target.value}))}>
              {ROLES.map(r=><option key={r.key} value={r.key}>{r.label} — {r.desc}</option>)}
            </select></div>
          <div><label className="text-[11px] text-gray-400 block mb-1">Телефон</label><input className={inp} value={form.phone} onChange={e=>setForm(f=>({...f,phone:e.target.value}))} placeholder="+992 9XX XX-XX-XX"/></div>
          <div className="bg-amber-50 rounded-xl px-3 py-2 text-[11px] text-amber-700">💡 «Таъминотчӣ» — фақат ворид кардани харҷ ва таърихи 10 рӯз</div>
        </div>
        <div className="px-5 pb-5 flex gap-2">
          <button onClick={onClose} className="flex-1 py-2 border border-gray-200 rounded-xl text-[12px]">Бекор</button>
          <button onClick={save} disabled={saving} className="flex-1 py-2 bg-[#1a1a1a] text-white rounded-xl text-[12px] font-semibold disabled:opacity-50">{saving?"Сабт...":"Сохтан"}</button>
        </div>
      </div>
    </div>
  );
}

function EditUserModal({user,onClose}:{user:AuthUser;onClose:()=>void}) {
  const {updateUser}=useAuthStore();
  const [form,setForm]=useState({name:user.name,phone:user.phone||"",role:user.role,isActive:user.isActive!==false});
  const [saving,setSaving]=useState(false);
  const inp="w-full px-3 py-2 border border-gray-100 rounded-xl text-[12px]";
  return(
    <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl w-full max-w-sm shadow-xl p-5">
        <div className="flex items-center justify-between mb-4"><span className="text-[14px] font-semibold">✏️ {user.name}</span><button onClick={onClose} className="text-gray-400 text-xl">✕</button></div>
        <div className="space-y-3">
          <div><label className="text-[11px] text-gray-400 block mb-1">Ном</label><input className={inp} value={form.name} onChange={e=>setForm(f=>({...f,name:e.target.value}))}/></div>
          <div><label className="text-[11px] text-gray-400 block mb-1">Телефон</label><input className={inp} value={form.phone} onChange={e=>setForm(f=>({...f,phone:e.target.value}))}/></div>
          <div><label className="text-[11px] text-gray-400 block mb-1">Нақш</label>
            <select className={inp} value={form.role} onChange={e=>setForm(f=>({...f,role:e.target.value}))}>
              {ROLES.map(r=><option key={r.key} value={r.key}>{r.label}</option>)}
            </select></div>
          <label className="flex items-center gap-2 text-[12px] cursor-pointer"><input type="checkbox" checked={form.isActive} onChange={e=>setForm(f=>({...f,isActive:e.target.checked}))}/>Фаъол</label>
        </div>
        <div className="flex gap-2 mt-4">
          <button onClick={onClose} className="flex-1 py-2 border border-gray-200 rounded-xl text-[12px]">Бекор</button>
          <button onClick={async()=>{setSaving(true);await updateUser(user.id,{...form,access:(DEFAULT_ACCESS as any)[form.role]??DEFAULT_ACCESS.viewer});onClose();}} disabled={saving} className="flex-1 py-2 bg-[#1a1a1a] text-white rounded-xl text-[12px] font-semibold disabled:opacity-50">{saving?"Сабт...":"Сабт"}</button>
        </div>
      </div>
    </div>
  );
}

function AccessModal({user,onClose}:{user:AuthUser;onClose:()=>void}) {
  const {updateUser}=useAuthStore();
  const [access,setAccess]=useState<Record<ModuleKey,AccessLevel>>({...(DEFAULT_ACCESS.viewer),...(user.access??{})});
  const [saving,setSaving]=useState(false);
  return(
    <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl w-full max-w-lg shadow-xl overflow-y-auto" style={{maxHeight:"90vh"}}>
        <div className="flex items-center justify-between px-5 py-4 border-b sticky top-0 bg-white"><span className="text-[14px] font-semibold">🔑 {user.name}</span><button onClick={onClose} className="text-gray-400 text-xl">✕</button></div>
        <div className="p-5">
          <div className="mb-4 flex flex-wrap gap-2">
            {ROLES.map(r=><button key={r.key} onClick={()=>setAccess({...((DEFAULT_ACCESS as any)[r.key]??DEFAULT_ACCESS.viewer)})} className={`text-[11px] px-3 py-1.5 rounded-lg border ${r.color}`}>{r.label}</button>)}
          </div>
          <table className="w-full text-[12px]">
            <thead><tr className="border-b border-gray-100"><th className="text-left py-2 text-gray-400">Модул</th>{ACCESS_LEVELS.map(l=><th key={l} className="text-center py-2 text-[11px] text-gray-400">{ACCESS_LABELS[l]}</th>)}</tr></thead>
            <tbody>
              {MODULES.map(mod=>(
                <tr key={mod.key} className="border-b border-gray-50">
                  <td className="py-2.5 font-medium">{mod.label}</td>
                  {ACCESS_LEVELS.map(lvl=><td key={lvl} className="py-2.5 text-center"><input type="radio" name={`a-${mod.key}`} checked={access[mod.key]===lvl} onChange={()=>setAccess(a=>({...a,[mod.key]:lvl}))}/></td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="px-5 pb-5 flex gap-2">
          <button onClick={onClose} className="flex-1 py-2 border border-gray-200 rounded-xl text-[12px]">Бекор</button>
          <button onClick={async()=>{setSaving(true);await updateUser(user.id,{access});onClose();}} disabled={saving} className="flex-1 py-2 bg-[#1a1a1a] text-white rounded-xl text-[12px] font-semibold disabled:opacity-50">{saving?"Сабт...":"Сабт"}</button>
        </div>
      </div>
    </div>
  );
}

function PasswordModal({user,onClose}:{user:AuthUser;onClose:()=>void}) {
  const {updateUser}=useAuthStore();
  const [pw,setPw]=useState("");const [pw2,setPw2]=useState("");
  const [done,setDone]=useState(false);const [saving,setSaving]=useState(false);
  const match=pw===pw2;
  const inp="w-full px-3 py-2 border border-gray-100 rounded-xl text-[12px]";
  return(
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
