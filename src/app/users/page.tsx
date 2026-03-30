"use client";
import { useState, useEffect } from "react";
import Navbar from "@/components/layout/Navbar";
import { useAuthStore, DEFAULT_ACCESS } from "@/lib/authStore";
import type { ModuleKey, AccessLevel, AuthUser } from "@/lib/authStore";

const ROLES = [
  { key:"admin",      label:"Администратор",  color:"bg-red-50 text-red-700",      desc:"Ҳамаи ҳуқуқ" },
  { key:"office",     label:"Офис / Фурӯш",   color:"bg-blue-50 text-blue-700",    desc:"CRM, молия" },
  { key:"production", label:"Завод",           color:"bg-amber-50 text-amber-700",  desc:"Истеҳсолот" },
  { key:"warehouse",  label:"Анбордор",        color:"bg-green-50 text-green-700",  desc:"Анбор" },
  { key:"finance",    label:"Бухгалтер",       color:"bg-purple-50 text-purple-700",desc:"Молия" },
  { key:"viewer",     label:"Назорат",         color:"bg-gray-100 text-gray-600",   desc:"Танҳо хондан" },
];

const MODULES: { key: ModuleKey; label: string }[] = [
  { key:"crm",        label:"Фурӯши хонаҳо" },
  { key:"production", label:"Истеҳсолот" },
  { key:"warehouse",  label:"Анбор" },
  { key:"finance",    label:"Молия" },
  { key:"tasks",      label:"Вазифаҳо" },
  { key:"sms",        label:"SMS" },
  { key:"log",        label:"Журнал" },
  { key:"users",      label:"Корбарон" },
  { key:"settings",   label:"Танзимот" },
];

const ACCESS_LEVELS: AccessLevel[] = ["none","view","edit","admin"];
const ACCESS_LABELS: Record<AccessLevel,string> = { none:"Нест", view:"Хондан", edit:"Таҳрир", admin:"Админ" };
const ACCESS_COLORS: Record<AccessLevel,string> = {
  none:"bg-gray-100 text-gray-400",
  view:"bg-blue-50 text-blue-600",
  edit:"bg-amber-50 text-amber-700",
  admin:"bg-red-50 text-red-700"
};

export default function UsersPage() {
  const [mounted, setMounted] = useState(false);
  const [showAdd, setShowAdd] = useState(false);
  const [editUser, setEditUser] = useState<AuthUser|null>(null);
  const [editAccess, setEditAccess] = useState<AuthUser|null>(null);
  const [pwUser, setPwUser] = useState<AuthUser|null>(null);
  useEffect(() => { setMounted(true); useAuthStore.persist.rehydrate(); }, []);

  const { users, currentUser, hasAccess, deleteUser } = useAuthStore();
  if (!mounted) return null;

  // Allow if role is admin OR has explicit users:admin access
  const isAdmin = hasAccess("users","admin") || currentUser?.role === "admin";
  if (!isAdmin) return (
    <div className="min-h-screen bg-[#f7f7f5]"><Navbar/>
      <div className="flex items-center justify-center h-64 text-gray-400">🔒 Дастрасӣ маҳдуд</div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#f7f7f5]">
      <Navbar/>
      <div className="max-w-5xl mx-auto px-4 py-5">
        <div className="flex items-center justify-between mb-5">
          <div>
            <h1 className="text-[18px] font-semibold">👥 Корбарон ва дастрасӣ</h1>
            <p className="text-[12px] text-gray-400 mt-0.5">{users.length} нафар · Идоракунии ҳуқуқ</p>
          </div>
          <button onClick={()=>setShowAdd(true)} className="px-4 py-2 bg-[#1a1a1a] text-white rounded-xl text-[12px] font-medium hover:bg-gray-800">
            + Корбари нав
          </button>
        </div>

        {/* Security info */}
        <div className="bg-blue-50 border border-blue-200 rounded-2xl px-4 py-3 mb-5 flex gap-3">
          <span className="text-blue-400 text-lg">🔐</span>
          <div className="text-[11px] text-blue-700">
            <strong>Бехатарӣ:</strong> 10 дақиқаи беэъмолӣ — хориҷ · 3 бори нодурус — 30 дақ блок · Паролҳо дар пойгоҳи маълумот захира мешаванд
          </div>
        </div>

        {/* Users grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 mb-6">
          {users.map(u => {
            const roleInfo = ROLES.find(r=>r.key===u.role) ?? ROLES[ROLES.length-1];
            const isCurrent = u.id === currentUser?.id;
            return (
              <div key={u.id} className={`bg-white border rounded-2xl p-4 ${isCurrent?"border-blue-300":"border-gray-100"}`}>
                <div className="flex items-start justify-between mb-3">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-[#1a1a1a] flex items-center justify-center text-white text-[13px] font-bold">
                      {u.initials}
                    </div>
                    <div>
                      <div className="text-[13px] font-semibold flex items-center gap-1.5">
                        {u.name}
                        {isCurrent && <span className="text-[9px] px-1.5 py-0.5 rounded-full bg-blue-100 text-blue-700">Шумо</span>}
                      </div>
                      <div className="text-[11px] text-gray-400">{u.email}</div>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 mb-3">
                  <span className={`text-[10px] px-2 py-0.5 rounded-full font-medium ${roleInfo.color}`}>{roleInfo.label}</span>
                  {u.isActive===false && <span className="text-[10px] px-2 py-0.5 rounded-full bg-red-50 text-red-500">Блок</span>}
                </div>

                {u.phone && <div className="text-[11px] text-gray-400 mb-3">📞 {u.phone}</div>}

                <div className="flex gap-1.5 flex-wrap">
                  <button onClick={()=>setEditAccess(u)} className="text-[11px] px-3 py-1.5 border border-gray-200 rounded-lg hover:bg-gray-50">🔑 Ҳуқуқ</button>
                  <button onClick={()=>setEditUser(u)} className="text-[11px] px-3 py-1.5 border border-gray-200 rounded-lg hover:bg-gray-50">✏️ Таҳрир</button>
                  {!isCurrent && <button onClick={()=>setPwUser(u)} className="text-[11px] px-3 py-1.5 border border-amber-200 text-amber-700 rounded-lg hover:bg-amber-50">🔒 Парол</button>}
                  {!isCurrent && <button onClick={()=>{ if(window.confirm(`«${u.name}» ҳазф?`)) deleteUser(u.id); }} className="text-[11px] px-3 py-1.5 border border-red-200 text-red-500 rounded-lg hover:bg-red-50">🗑</button>}
                </div>
              </div>
            );
          })}
        </div>

        {/* Access legend */}
        <div className="bg-white border border-gray-100 rounded-2xl p-4">
          <div className="text-[12px] font-semibold mb-3">Сатҳи дастрасӣ</div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {ACCESS_LEVELS.map(l=>(
              <div key={l} className="flex items-center gap-2">
                <span className={`text-[10px] px-2 py-0.5 rounded-full font-medium ${ACCESS_COLORS[l]}`}>{ACCESS_LABELS[l]}</span>
                <span className="text-[11px] text-gray-400">{l==="none"?"Дастрасӣ нест":l==="view"?"Танҳо хондан":l==="edit"?"Илова+Таҳрир":"Ҳамаи ҳуқуқ"}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {showAdd    && <AddUserModal    onClose={()=>setShowAdd(false)}/>}
      {editUser   && <EditUserModal   user={editUser}   onClose={()=>setEditUser(null)}/>}
      {editAccess && <AccessModal     user={editAccess} onClose={()=>setEditAccess(null)}/>}
      {pwUser     && <PasswordModal   user={pwUser}     onClose={()=>setPwUser(null)}/>}
    </div>
  );
}

// ── ADD USER ──────────────────────────────────────────────────
function AddUserModal({ onClose }:{ onClose:()=>void }) {
  const { addUser, users } = useAuthStore();
  const [form,setForm] = useState({ name:"",email:"",password:"",role:"office",phone:"",initials:"" });
  const [error,setError] = useState("");
  const [saving,setSaving] = useState(false);
  const inp = "w-full px-3 py-2 border border-gray-100 rounded-xl text-[12px]";
  const ff = (k:string) => (v:string) => setForm(p=>({...p,[k]:v}));

  const save = async () => {
    if (!form.name||!form.email||!form.password) { setError("Ҳамаи майдонҳоро пур кунед"); return; }
    if (users.find(u=>u.email.toLowerCase()===form.email.toLowerCase())) { setError("Ин email аллакай мавҷуд аст"); return; }
    if (form.password.length<6) { setError("Парол ҳадди ақал 6 аломат"); return; }
    setSaving(true);
    const initials = form.initials || form.name.split(" ").map(n=>n[0]).join("").slice(0,2).toUpperCase();
    const access = DEFAULT_ACCESS[form.role] ?? DEFAULT_ACCESS.viewer;
    await addUser({ ...form, initials, access, isActive:true, createdAt:new Date().toISOString().slice(0,10) });
    onClose();
  };

  return (
    <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl w-full max-w-sm shadow-xl overflow-y-auto" style={{maxHeight:"90vh"}}>
        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100 sticky top-0 bg-white">
          <span className="text-[14px] font-semibold">➕ Корбари нав</span>
          <button onClick={onClose} className="text-gray-400 text-xl">✕</button>
        </div>
        <div className="p-5 space-y-3">
          {error && <div className="bg-red-50 border border-red-200 rounded-xl px-3 py-2 text-[11px] text-red-700">{error}</div>}
          <div><label className="text-[11px] text-gray-400 block mb-1">Насаб ва ном*</label><input className={inp} value={form.name} onChange={e=>ff("name")(e.target.value)} placeholder="Рустамов Алиҷон"/></div>
          <div><label className="text-[11px] text-gray-400 block mb-1">Email*</label><input type="email" className={inp} value={form.email} onChange={e=>ff("email")(e.target.value)} placeholder="ali@burji.tj"/></div>
          <div><label className="text-[11px] text-gray-400 block mb-1">Парол* (ҳадди ақал 6 аломат)</label><input type="password" className={inp} value={form.password} onChange={e=>ff("password")(e.target.value)} placeholder="••••••"/></div>
          <div><label className="text-[11px] text-gray-400 block mb-1">Нақш</label>
            <select className={inp} value={form.role} onChange={e=>ff("role")(e.target.value)}>
              {ROLES.map(r=><option key={r.key} value={r.key}>{r.label} — {r.desc}</option>)}
            </select></div>
          <div><label className="text-[11px] text-gray-400 block mb-1">Телефон</label><input className={inp} value={form.phone} onChange={e=>ff("phone")(e.target.value)} placeholder="+992 9XX XXX-XX-XX"/></div>
          <div><label className="text-[11px] text-gray-400 block mb-1">Аббревиатура (2 ҳарф)</label><input className={inp} value={form.initials} onChange={e=>ff("initials")(e.target.value.toUpperCase().slice(0,2))} placeholder="РА — автоматӣ"/></div>
          <div className="bg-gray-50 rounded-xl px-3 py-2 text-[11px] text-gray-500">Дастрасӣ аз рӯи нақш насб мешавад. Баъдан тағйир додан мумкин.</div>
        </div>
        <div className="px-5 pb-5 flex gap-2">
          <button onClick={onClose} className="flex-1 py-2 border border-gray-200 rounded-xl text-[12px]">Бекор</button>
          <button onClick={save} disabled={saving} className="flex-1 py-2 bg-[#1a1a1a] text-white rounded-xl text-[12px] font-semibold disabled:opacity-50">
            {saving ? "Сабт..." : "Сохтан"}
          </button>
        </div>
      </div>
    </div>
  );
}

// ── EDIT USER ─────────────────────────────────────────────────
function EditUserModal({ user, onClose }:{ user:AuthUser; onClose:()=>void }) {
  const { updateUser } = useAuthStore();
  const [form,setForm] = useState({ name:user.name, phone:user.phone||"", role:user.role, isActive:user.isActive!==false });
  const [saving,setSaving] = useState(false);
  const inp = "w-full px-3 py-2 border border-gray-100 rounded-xl text-[12px]";
  const save = async () => {
    setSaving(true);
    const access = DEFAULT_ACCESS[form.role] ?? DEFAULT_ACCESS.viewer;
    await updateUser(user.id, { ...form, access });
    onClose();
  };
  return (
    <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl w-full max-w-sm shadow-xl p-5">
        <div className="flex items-center justify-between mb-4"><span className="text-[14px] font-semibold">✏️ Таҳрир: {user.name}</span><button onClick={onClose} className="text-gray-400 text-xl">✕</button></div>
        <div className="space-y-3">
          <div><label className="text-[11px] text-gray-400 block mb-1">Ном</label><input className={inp} value={form.name} onChange={e=>setForm(f=>({...f,name:e.target.value}))}/></div>
          <div><label className="text-[11px] text-gray-400 block mb-1">Телефон</label><input className={inp} value={form.phone} onChange={e=>setForm(f=>({...f,phone:e.target.value}))}/></div>
          <div><label className="text-[11px] text-gray-400 block mb-1">Нақш</label>
            <select className={inp} value={form.role} onChange={e=>setForm(f=>({...f,role:e.target.value}))}>
              {ROLES.map(r=><option key={r.key} value={r.key}>{r.label}</option>)}
            </select></div>
          <label className="flex items-center gap-2 text-[12px] cursor-pointer">
            <input type="checkbox" checked={form.isActive} onChange={e=>setForm(f=>({...f,isActive:e.target.checked}))}/>
            Корбар фаъол аст
          </label>
        </div>
        <div className="flex gap-2 mt-4">
          <button onClick={onClose} className="flex-1 py-2 border border-gray-200 rounded-xl text-[12px]">Бекор</button>
          <button onClick={save} disabled={saving} className="flex-1 py-2 bg-[#1a1a1a] text-white rounded-xl text-[12px] font-semibold disabled:opacity-50">{saving?"Сабт...":"Сабт"}</button>
        </div>
      </div>
    </div>
  );
}

// ── ACCESS MATRIX ─────────────────────────────────────────────
function AccessModal({ user, onClose }:{ user:AuthUser; onClose:()=>void }) {
  const { updateUser } = useAuthStore();
  const [access,setAccess] = useState<Record<ModuleKey,AccessLevel>>({ ...(DEFAULT_ACCESS.viewer), ...(user.access??{}) });
  const [saving,setSaving] = useState(false);
  const save = async () => {
    setSaving(true);
    await updateUser(user.id, { access });
    onClose();
  };
  return (
    <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl w-full max-w-lg shadow-xl overflow-y-auto" style={{maxHeight:"90vh"}}>
        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100 sticky top-0 bg-white">
          <span className="text-[14px] font-semibold">🔑 Ҳуқуқи {user.name}</span>
          <button onClick={onClose} className="text-gray-400 text-xl">✕</button>
        </div>
        <div className="p-5">
          <div className="mb-4">
            <div className="text-[11px] text-gray-400 mb-2">Шаблони нақш:</div>
            <div className="flex flex-wrap gap-2">
              {ROLES.map(r=>(
                <button key={r.key} onClick={()=>setAccess({...DEFAULT_ACCESS[r.key]})}
                  className={`text-[11px] px-3 py-1.5 rounded-lg border ${r.color}`}>{r.label}</button>
              ))}
            </div>
          </div>
          <table className="w-full text-[12px]">
            <thead><tr className="border-b border-gray-100">
              <th className="text-left py-2 text-gray-400 font-medium">Модул</th>
              {ACCESS_LEVELS.map(l=><th key={l} className="text-center py-2 text-gray-400 font-medium text-[11px]">{ACCESS_LABELS[l]}</th>)}
            </tr></thead>
            <tbody>
              {MODULES.map(mod=>(
                <tr key={mod.key} className="border-b border-gray-50">
                  <td className="py-2.5 font-medium">{mod.label}</td>
                  {ACCESS_LEVELS.map(lvl=>(
                    <td key={lvl} className="py-2.5 text-center">
                      <input type="radio" name={`acc-${mod.key}`} checked={access[mod.key]===lvl}
                        onChange={()=>setAccess(a=>({...a,[mod.key]:lvl}))} className="cursor-pointer"/>
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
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

// ── PASSWORD CHANGE ───────────────────────────────────────────
function PasswordModal({ user, onClose }:{ user:AuthUser; onClose:()=>void }) {
  const { updateUser } = useAuthStore();
  const [pw,setPw] = useState(""); const [pw2,setPw2] = useState("");
  const [done,setDone] = useState(false); const [saving,setSaving] = useState(false);
  const match = pw===pw2;
  const inp = "w-full px-3 py-2 border border-gray-100 rounded-xl text-[12px]";
  const save = async () => {
    if (!pw||pw.length<6||!match) return;
    setSaving(true);
    await updateUser(user.id, { password:pw });
    setDone(true); setTimeout(onClose,1500);
  };
  return (
    <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl w-full max-w-sm shadow-xl p-5">
        <div className="flex items-center justify-between mb-4"><span className="text-[14px] font-semibold">🔒 Парол: {user.name}</span><button onClick={onClose} className="text-gray-400 text-xl">✕</button></div>
        {done ? <div className="bg-green-50 rounded-xl px-4 py-4 text-center text-[12px] text-green-700 font-semibold">✅ Парол тағйир ёфт!</div> : (
          <>
            <div className="space-y-3 mb-4">
              <div><label className="text-[11px] text-gray-400 block mb-1">Пароли нав (ҳадди ақал 6)</label><input type="password" className={inp} value={pw} onChange={e=>setPw(e.target.value)} placeholder="••••••"/></div>
              <div><label className="text-[11px] text-gray-400 block mb-1">Тасдиқ</label><input type="password" className={`${inp} ${pw2&&!match?"border-red-300":""}`} value={pw2} onChange={e=>setPw2(e.target.value)} placeholder="••••••"/>
                {pw2&&!match&&<div className="text-[10px] text-red-500 mt-0.5">Паролҳо мувофиқат намекунанд</div>}
              </div>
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
