"use client";
import React, { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import Navbar from "@/components/layout/Navbar";
import { useAuthStore, DEFAULT_ACCESS } from "@/lib/authStore";
import { useStore } from "@/lib/store";
import { supabase, isConfigured } from "@/lib/supabase";
import { COMPANY } from "@/lib/company";
import type { ModuleKey, AccessLevel, AuthUser } from "@/lib/authStore";

const ROLES=[
  {key:"admin",label:"Администратор",color:"bg-red-50 text-red-700",desc:"Ҳамаи ҳуқуқ"},
  {key:"office",label:"Офис / Фурӯш",color:"bg-blue-50 text-blue-700",desc:"CRM"},
  {key:"production",label:"Завод",color:"bg-amber-50 text-amber-700",desc:"Истеҳсолот"},
  {key:"warehouse",label:"Анбордор",color:"bg-green-50 text-green-700",desc:"Анбор"},
  {key:"finance",label:"Бухгалтер",color:"bg-purple-50 text-purple-700",desc:"Молия"},
  {key:"viewer",label:"Назорат",color:"bg-gray-100 text-gray-600",desc:"Хондан"},
];
const MODULES:[ModuleKey,string][]=[["crm","Фурӯш"],["production","Истеҳсолот"],["warehouse","Анбор"],["finance","Молия"],["tasks","Вазифаҳо"],["sms","SMS"],["log","Журнал"],["users","Корбарон"],["settings","Танзимот"]];
const ACCESS_LEVELS:AccessLevel[]=["none","view","edit","admin"];
const ACCESS_LABELS:Record<AccessLevel,string>={none:"Нест",view:"Хондан",edit:"Таҳрир",admin:"Админ"};

export default function SettingsPage() {
  const [mounted,setMounted]=useState(false);
  const [tab,setTab]=useState("users");
  const [dbStatus,setDbStatus]=useState<"checking"|"ok"|"error">("checking");
  const [dbMsg,setDbMsg]=useState("");
  const [tableStats,setTableStats]=useState<Record<string,number>>({});
  const [showAdd,setShowAdd]=useState(false);
  const [editUser,setEditUser]=useState<AuthUser|null>(null);
  const [editAccess,setEditAccess]=useState<AuthUser|null>(null);
  const [pwUser,setPwUser]=useState<AuthUser|null>(null);
  const [rates,setRates]=useState({usd:10.92,rub:0.12});
  const [balance,setBalance]=useState({cash:0,card:0});
  const [saved,setSaved]=useState(false);

  useEffect(()=>{
    setMounted(true);
    useAuthStore.persist.rehydrate();
  },[]);

  const {users,currentUser,hasAccess,deleteUser,isLoggedIn}=useAuthStore();
  const {usdRate,rubRate,initialBalance,setRates:saveRates,setInitialBalance}=useStore();

  useEffect(()=>{
    if(!mounted)return;
    setRates({usd:usdRate,rub:rubRate});
    setBalance({cash:initialBalance?.cash??0,card:initialBalance?.card??0});
  },[mounted,usdRate,rubRate]);

  // Check DB
  useEffect(()=>{
    if(!mounted)return;
    const check=async()=>{
      if(!isConfigured||!supabase){setDbStatus("error");setDbMsg("Supabase калидҳо насб нашудаанд");return;}
      try{
        const tables=["projects","apartments","payments","stock","finance_tx","app_users"];
        const stats:Record<string,number>={};
        for(const t of tables){const{count,error}=await supabase.from(t).select("*",{count:"exact",head:true});if(error){setDbStatus("error");setDbMsg(`Ҷадвал «${t}» нест — SUPABASE_SETUP.sql иҷро кунед`);return;}stats[t]=count??0;}
        setTableStats(stats);setDbStatus("ok");setDbMsg("Пайваст муваффақ!");
      }catch(e:any){setDbStatus("error");setDbMsg(e.message??"Хато");}
    };
    check();
  },[mounted]);

  if(!mounted)return null;
  const isAdmin=hasAccess("settings","admin")||currentUser?.role==="admin";
  if(!isLoggedIn||!isAdmin) return (
    <div className="min-h-screen bg-[#f7f7f5]"><Navbar/>
      <div className="flex items-center justify-center h-64 text-gray-400">🔒 Дастрасӣ маҳдуд — танҳо Администратор</div>
    </div>
  );

  const saveSettings=()=>{saveRates(rates.usd,rates.rub);setInitialBalance(balance.cash,balance.card);setSaved(true);setTimeout(()=>setSaved(false),2000);};

  return (
    <div className="min-h-screen bg-[#f7f7f5]">
      <Navbar/>
      <div className="max-w-5xl mx-auto px-4 py-5">
        <h1 className="text-[18px] font-semibold mb-5">⚙️ Танзимот ва Корбарон</h1>

        {/* Tabs */}
        <div className="flex gap-1 mb-5 bg-gray-100 rounded-xl p-1 w-fit">
          {[["users","👥 Корбарон"],["db","🗄 База"],["finance","💱 Молия"],["about","ℹ️ Ширкат"]].map(([k,l])=>(
            <button key={k} onClick={()=>setTab(k)} className={`px-4 py-2 rounded-lg text-[12px] transition-all ${tab===k?"bg-white font-medium shadow-sm":"text-gray-500"}`}>{l}</button>
          ))}
        </div>

        {/* USERS TAB */}
        {tab==="users"&&(
          <div>
            <div className="flex items-center justify-between mb-4">
              <p className="text-[12px] text-gray-500">{users.length} нафар</p>
              <button onClick={()=>setShowAdd(true)} className="px-4 py-2 bg-[#1a1a1a] text-white rounded-xl text-[12px] font-medium hover:bg-gray-800">+ Корбари нав</button>
            </div>
            <div className="bg-blue-50 border border-blue-200 rounded-2xl px-4 py-3 mb-4 flex gap-3">
              <span className="text-blue-400 text-lg">🔐</span>
              <div className="text-[11px] text-blue-700"><strong>Бехатарӣ:</strong> 10 дақиқа беэъмолӣ → хориҷ · 3 бори нодурус → 30 дақ блок</div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 mb-6">
              {users.map(u=>{
                const ri=ROLES.find(r=>r.key===u.role)??ROLES[ROLES.length-1];
                const isCur=u.id===currentUser?.id;
                return (
                  <div key={u.id} className={`bg-white border rounded-2xl p-4 ${isCur?"border-blue-300":"border-gray-100"}`}>
                    <div className="flex items-start justify-between mb-3">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl bg-[#1a1a1a] flex items-center justify-center text-white text-[13px] font-bold">{u.initials}</div>
                        <div>
                          <div className="text-[13px] font-semibold flex items-center gap-1.5">{u.name}{isCur&&<span className="text-[9px] px-1.5 py-0.5 rounded-full bg-blue-100 text-blue-700">Шумо</span>}</div>
                          <div className="text-[11px] text-gray-400">{u.email}</div>
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 mb-3">
                      <span className={`text-[10px] px-2 py-0.5 rounded-full font-medium ${ri.color}`}>{ri.label}</span>
                      {u.isActive===false&&<span className="text-[10px] px-2 py-0.5 rounded-full bg-red-50 text-red-500">Блок</span>}
                    </div>
                    <div className="flex gap-1.5 flex-wrap">
                      <button onClick={()=>setEditAccess(u)} className="text-[11px] px-3 py-1.5 border border-gray-200 rounded-lg hover:bg-gray-50">🔑 Ҳуқуқ</button>
                      <button onClick={()=>setEditUser(u)} className="text-[11px] px-3 py-1.5 border border-gray-200 rounded-lg hover:bg-gray-50">✏️ Таҳрир</button>
                      {!isCur&&<button onClick={()=>setPwUser(u)} className="text-[11px] px-3 py-1.5 border border-amber-200 text-amber-700 rounded-lg hover:bg-amber-50">🔒 Парол</button>}
                      {!isCur&&<button onClick={()=>{if(window.confirm(`«${u.name}» ҳазф?`))deleteUser(u.id);}} className="text-[11px] px-3 py-1.5 border border-red-200 text-red-500 rounded-lg hover:bg-red-50">🗑</button>}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* DB TAB */}
        {tab==="db"&&(
          <div className={`rounded-2xl border p-5 ${dbStatus==="ok"?"bg-green-50 border-green-200":dbStatus==="error"?"bg-red-50 border-red-200":"bg-gray-50 border-gray-200"}`}>
            <div className="flex items-center gap-3 mb-3">
              {dbStatus==="checking"&&<div className="w-5 h-5 border-2 border-gray-400 border-t-transparent rounded-full animate-spin"/>}
              {dbStatus==="ok"&&<span className="text-green-600 text-xl">✅</span>}
              {dbStatus==="error"&&<span className="text-red-500 text-xl">❌</span>}
              <div>
                <div className="text-[14px] font-semibold">{dbStatus==="checking"?"Тафтиш...":dbStatus==="ok"?"Supabase пайваст аст":"Supabase пайваст нест"}</div>
                {dbMsg&&<div className={`text-[11px] mt-0.5 ${dbStatus==="ok"?"text-green-600":"text-red-500"}`}>{dbMsg}</div>}
              </div>
            </div>
            {dbStatus==="ok"&&Object.keys(tableStats).length>0&&(
              <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 mt-3">
                {[["projects","Лоиҳаҳо"],["apartments","Хонаҳо"],["payments","Пардохтҳо"],["stock","Анбор"],["finance_tx","Молия"],["app_users","Корбарон"]].map(([k,l])=>(
                  <div key={k} className="bg-white rounded-xl px-3 py-2 text-center">
                    <div className="text-[18px] font-bold text-green-600">{tableStats[k]??0}</div>
                    <div className="text-[10px] text-gray-400">{l}</div>
                  </div>
                ))}
              </div>
            )}
            {dbStatus==="error"&&(
              <div className="mt-3 bg-white rounded-xl p-3 text-[11px] text-gray-600">
                <div className="font-semibold mb-2">Чӣ кор кунам:</div>
                <div>1. Supabase → SQL Editor → SUPABASE_SETUP.sql иҷро кунед</div>
                <div>2. Vercel → Settings → Environment Variables → калидҳо насб кунед</div>
                <div>3. Vercel → Redeploy</div>
              </div>
            )}
          </div>
        )}

        {/* FINANCE SETTINGS */}
        {tab==="finance"&&(
          <div className="bg-white border border-gray-100 rounded-2xl p-5 max-w-lg">
            <div className="text-[13px] font-semibold mb-4">Нархи асъор</div>
            <div className="grid grid-cols-2 gap-3 mb-4">
              <div><label className="text-[11px] text-gray-400 block mb-1">1 USD = ? TJS</label><input type="number" step="0.01" className="w-full px-3 py-2 border border-gray-200 rounded-xl text-[13px]" value={rates.usd} onChange={e=>setRates(r=>({...r,usd:+e.target.value}))}/></div>
              <div><label className="text-[11px] text-gray-400 block mb-1">1 RUB = ? TJS</label><input type="number" step="0.001" className="w-full px-3 py-2 border border-gray-200 rounded-xl text-[13px]" value={rates.rub} onChange={e=>setRates(r=>({...r,rub:+e.target.value}))}/></div>
            </div>
            <div className="text-[13px] font-semibold mb-4">Балансаи ибтидоӣ</div>
            <div className="grid grid-cols-2 gap-3 mb-4">
              <div><label className="text-[11px] text-gray-400 block mb-1">💵 Касса</label><input type="number" className="w-full px-3 py-2 border border-gray-200 rounded-xl text-[13px]" value={balance.cash} onChange={e=>setBalance(b=>({...b,cash:+e.target.value}))}/></div>
              <div><label className="text-[11px] text-gray-400 block mb-1">🏦 Банк</label><input type="number" className="w-full px-3 py-2 border border-gray-200 rounded-xl text-[13px]" value={balance.card} onChange={e=>setBalance(b=>({...b,card:+e.target.value}))}/></div>
            </div>
            <button onClick={saveSettings} className={`w-full py-2.5 rounded-xl text-[12px] font-semibold transition-all ${saved?"bg-green-600 text-white":"bg-[#1a1a1a] text-white hover:bg-gray-800"}`}>{saved?"✓ Сабт шуд!":"Сабт кардан"}</button>
          </div>
        )}

        {/* ABOUT */}
        {tab==="about"&&(
          <div className="bg-white border border-gray-100 rounded-2xl p-5">
            <div className="text-[13px] font-semibold mb-3">Ширкат</div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-[12px]">
              {[["Ном",COMPANY.name],["ИНН",COMPANY.inn],["Суроға",COMPANY.city],["Директор","Сафарализода Умар Амирали"]].map(([k,v])=>(
                <div key={k} className="flex gap-2"><span className="text-gray-400 w-20 flex-shrink-0">{k}:</span><span className="font-medium">{v}</span></div>
              ))}
            </div>
          </div>
        )}
      </div>

      {showAdd&&<AddUserModal onClose={()=>setShowAdd(false)} existingEmails={users.map(u=>u.email)}/>}
      {editUser&&<EditUserModal user={editUser} onClose={()=>setEditUser(null)}/>}
      {editAccess&&<AccessModal user={editAccess} onClose={()=>setEditAccess(null)}/>}
      {pwUser&&<PasswordModal user={pwUser} onClose={()=>setPwUser(null)}/>}
    </div>
  );
}

function AddUserModal({onClose,existingEmails}:any) {
  const {addUser}=useAuthStore();
  const [form,setForm]=useState({name:"",email:"",password:"",role:"office",phone:"",initials:""});
  const [error,setError]=useState("");const [saving,setSaving]=useState(false);
  const inp="w-full px-3 py-2 border border-gray-100 rounded-xl text-[12px]";
  const save=async()=>{
    if(!form.name||!form.email||!form.password){setError("Ҳамаи майдонҳоро пур кунед");return;}
    if(existingEmails.includes(form.email)){setError("Ин email мавҷуд аст");return;}
    if(form.password.length<6){setError("Парол ҳадди ақал 6 аломат");return;}
    setSaving(true);
    const initials=form.initials||form.name.split(" ").map((n:string)=>n[0]).join("").slice(0,2).toUpperCase();
    await addUser({...form,initials,access:DEFAULT_ACCESS[form.role]??DEFAULT_ACCESS.viewer,isActive:true,createdAt:new Date().toISOString().slice(0,10)});
    onClose();
  };
  return (
    <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl w-full max-w-sm shadow-xl overflow-y-auto" style={{maxHeight:"90vh"}}>
        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100 sticky top-0 bg-white"><span className="text-[14px] font-semibold">Корбари нав</span><button onClick={onClose} className="text-gray-400 text-xl">✕</button></div>
        <div className="p-5 space-y-3">
          {error&&<div className="bg-red-50 border border-red-200 rounded-xl px-3 py-2 text-[11px] text-red-700">{error}</div>}
          <div><label className="text-[11px] text-gray-400 block mb-1">Ном*</label><input className={inp} value={form.name} onChange={e=>setForm(f=>({...f,name:e.target.value}))} placeholder="Расулов Алиҷон"/></div>
          <div><label className="text-[11px] text-gray-400 block mb-1">Email*</label><input type="email" className={inp} value={form.email} onChange={e=>setForm(f=>({...f,email:e.target.value}))} placeholder="ali@burji.tj"/></div>
          <div><label className="text-[11px] text-gray-400 block mb-1">Парол* (≥6)</label><input type="password" className={inp} value={form.password} onChange={e=>setForm(f=>({...f,password:e.target.value}))} placeholder="••••••"/></div>
          <div><label className="text-[11px] text-gray-400 block mb-1">Нақш</label>
            <select className={inp} value={form.role} onChange={e=>setForm(f=>({...f,role:e.target.value}))}>
              {ROLES.map(r=><option key={r.key} value={r.key}>{r.label} — {r.desc}</option>)}
            </select></div>
          <div><label className="text-[11px] text-gray-400 block mb-1">Телефон</label><input className={inp} value={form.phone} onChange={e=>setForm(f=>({...f,phone:e.target.value}))}/></div>
        </div>
        <div className="px-5 pb-5 flex gap-2">
          <button onClick={onClose} className="flex-1 py-2 border border-gray-200 rounded-xl text-[12px]">Бекор</button>
          <button onClick={save} disabled={saving} className="flex-1 py-2 bg-[#1a1a1a] text-white rounded-xl text-[12px] font-semibold disabled:opacity-50">{saving?"Сабт...":"Сохтан"}</button>
        </div>
      </div>
    </div>
  );
}

function EditUserModal({user,onClose}:any) {
  const {updateUser}=useAuthStore();
  const [form,setForm]=useState({name:user.name,phone:user.phone||"",role:user.role,isActive:user.isActive!==false});
  const [saving,setSaving]=useState(false);
  const inp="w-full px-3 py-2 border border-gray-100 rounded-xl text-[12px]";
  const save=async()=>{setSaving(true);await updateUser(user.id,{...form,access:DEFAULT_ACCESS[form.role]??DEFAULT_ACCESS.viewer});onClose();};
  return (
    <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl w-full max-w-sm shadow-xl p-5">
        <div className="flex items-center justify-between mb-4"><span className="text-[14px] font-semibold">Таҳрир: {user.name}</span><button onClick={onClose} className="text-gray-400 text-xl">✕</button></div>
        <div className="space-y-3">
          <div><label className="text-[11px] text-gray-400 block mb-1">Ном</label><input className={inp} value={form.name} onChange={e=>setForm(f=>({...f,name:e.target.value}))}/></div>
          <div><label className="text-[11px] text-gray-400 block mb-1">Телефон</label><input className={inp} value={form.phone} onChange={e=>setForm(f=>({...f,phone:e.target.value}))}/></div>
          <div><label className="text-[11px] text-gray-400 block mb-1">Нақш</label>
            <select className={inp} value={form.role} onChange={e=>setForm(f=>({...f,role:e.target.value}))}>
              {ROLES.map(r=><option key={r.key} value={r.key}>{r.label}</option>)}
            </select></div>
          <label className="flex items-center gap-2 text-[12px] cursor-pointer"><input type="checkbox" checked={form.isActive} onChange={e=>setForm(f=>({...f,isActive:e.target.checked}))}/>Фаъол аст</label>
        </div>
        <div className="flex gap-2 mt-4">
          <button onClick={onClose} className="flex-1 py-2 border border-gray-200 rounded-xl text-[12px]">Бекор</button>
          <button onClick={save} disabled={saving} className="flex-1 py-2 bg-[#1a1a1a] text-white rounded-xl text-[12px] font-semibold disabled:opacity-50">{saving?"Сабт...":"Сабт"}</button>
        </div>
      </div>
    </div>
  );
}

function AccessModal({user,onClose}:any) {
  const {updateUser}=useAuthStore();
  const [access,setAccess]=useState<Record<ModuleKey,AccessLevel>>({...DEFAULT_ACCESS.viewer,...(user.access??{})});
  const [saving,setSaving]=useState(false);
  const save=async()=>{setSaving(true);await updateUser(user.id,{access});onClose();};
  return (
    <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl w-full max-w-lg shadow-xl overflow-y-auto" style={{maxHeight:"90vh"}}>
        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100 sticky top-0 bg-white">
          <span className="text-[14px] font-semibold">🔑 Ҳуқуқи {user.name}</span><button onClick={onClose} className="text-gray-400 text-xl">✕</button>
        </div>
        <div className="p-5">
          <div className="mb-4 flex flex-wrap gap-2">
            {ROLES.map(r=><button key={r.key} onClick={()=>setAccess({...DEFAULT_ACCESS[r.key]})} className={`text-[11px] px-3 py-1.5 rounded-lg border ${r.color}`}>{r.label}</button>)}
          </div>
          <table className="w-full text-[12px]">
            <thead><tr className="border-b border-gray-100"><th className="text-left py-2 text-gray-400 font-medium">Модул</th>{ACCESS_LEVELS.map(l=><th key={l} className="text-center py-2 text-gray-400 font-medium text-[11px]">{ACCESS_LABELS[l]}</th>)}</tr></thead>
            <tbody>{MODULES.map(([mod,label])=>(
              <tr key={mod} className="border-b border-gray-50">
                <td className="py-2.5 font-medium">{label}</td>
                {ACCESS_LEVELS.map(lvl=><td key={lvl} className="py-2.5 text-center"><input type="radio" name={`a-${mod}`} checked={access[mod]===lvl} onChange={()=>setAccess(a=>({...a,[mod]:lvl}))} className="cursor-pointer"/></td>)}
              </tr>
            ))}</tbody>
          </table>
        </div>
        <div className="px-5 pb-5 flex gap-2">
          <button onClick={onClose} className="flex-1 py-2 border border-gray-200 rounded-xl text-[12px]">Бекор</button>
          <button onClick={save} disabled={saving} className="flex-1 py-2 bg-[#1a1a1a] text-white rounded-xl text-[12px] font-semibold disabled:opacity-50">{saving?"Сабт...":"Сабт"}</button>
        </div>
      </div>
    </div>
  );
}

function PasswordModal({user,onClose}:any) {
  const {updateUser}=useAuthStore();
  const [pw,setPw]=useState(""),[pw2,setPw2]=useState("");
  const [done,setDone]=useState(false),[saving,setSaving]=useState(false);
  const match=pw===pw2;
  const inp="w-full px-3 py-2 border border-gray-100 rounded-xl text-[12px]";
  const save=async()=>{if(!pw||pw.length<6||!match)return;setSaving(true);await updateUser(user.id,{password:pw});setDone(true);setTimeout(onClose,1500);};
  return (
    <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl w-full max-w-sm shadow-xl p-5">
        <div className="flex items-center justify-between mb-4"><span className="text-[14px] font-semibold">🔒 Парол: {user.name}</span><button onClick={onClose} className="text-gray-400 text-xl">✕</button></div>
        {done?<div className="bg-green-50 rounded-xl px-4 py-4 text-center text-[12px] text-green-700 font-semibold">✅ Парол тағйир ёфт!</div>:(
          <>
            <div className="space-y-3 mb-4">
              <div><label className="text-[11px] text-gray-400 block mb-1">Пароли нав (≥6)</label><input type="password" className={inp} value={pw} onChange={e=>setPw(e.target.value)} placeholder="••••••"/></div>
              <div><label className="text-[11px] text-gray-400 block mb-1">Тасдиқ</label><input type="password" className={`${inp} ${pw2&&!match?"border-red-300":""}`} value={pw2} onChange={e=>setPw2(e.target.value)} placeholder="••••••"/>{pw2&&!match&&<div className="text-[10px] text-red-500 mt-0.5">Паролҳо мувофиқат намекунанд</div>}</div>
            </div>
            <div className="flex gap-2">
              <button onClick={onClose} className="flex-1 py-2 border border-gray-200 rounded-xl text-[12px]">Бекор</button>
              <button onClick={save} disabled={!pw||pw.length<6||!match||saving} className="flex-1 py-2 bg-[#1a1a1a] text-white rounded-xl text-[12px] font-semibold disabled:opacity-50">{saving?"Сабт...":"Тағйир додан"}</button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
