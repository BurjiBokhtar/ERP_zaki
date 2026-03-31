"use client";
import { useState, useEffect, useRef } from "react";
import { COMPANY } from "@/lib/company";
import { useAuthStore, type ModuleKey } from "@/lib/authStore";
import { useRouter, usePathname } from "next/navigation";
import { useStore } from "@/lib/store";

function GlobalSearch() {
  const [open, setOpen] = useState(false);
  const [q, setQ]       = useState("");
  const { projects, getApts, payments } = useStore();
  const router = useRouter();
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const h = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, []);

  const results: any[] = [];
  if (q.length >= 2) {
    projects.filter((p:any)=>p.status==="active").forEach((proj:any) => {
      getApts(proj.id).filter((a:any) => {
        const s = q.toLowerCase();
        return a.client?.toLowerCase().includes(s) ||
               a.clientPhone?.includes(s) ||
               String(a.number).includes(s);
      }).slice(0,4).forEach((a:any) => {
        const pays = payments[a.id]??[];
        const paid = pays.reduce((s:number,p:any)=>s+p.sumTJS,0);
        const total = a.area * a.pricePerSqm;
        results.push({ type:"apt", label:a.client??"кв."+a.number, sub:`кв.${a.number} · ${proj.name} · ${a.status==="sold"?paid.toLocaleString()+" TJS":"Холӣ"}`, href:"/crm", apt:a, proj });
      });
    });
  }

  return (
    <div ref={ref} className="relative ml-3 hidden sm:block">
      <div className="flex items-center gap-2 px-3 py-1.5 bg-gray-50 rounded-xl border border-gray-100 w-48 focus-within:border-gray-300 focus-within:w-64 transition-all">
        <span className="text-gray-400 text-[12px] flex-shrink-0">🔍</span>
        <input
          value={q} onChange={e=>{setQ(e.target.value);setOpen(true);}}
          onFocus={()=>setOpen(true)}
          placeholder="Ҷустуҷӯ..."
          className="bg-transparent text-[12px] outline-none flex-1 min-w-0"
        />
        {q&&<button onClick={()=>{setQ("");setOpen(false);}} className="text-gray-300 hover:text-gray-500 text-[11px]">✕</button>}
      </div>
      {open && q.length>=2 && (
        <div className="absolute top-full mt-1 left-0 w-72 bg-white border border-gray-200 rounded-2xl shadow-lg z-50 overflow-hidden">
          {results.length===0?(
            <div className="px-4 py-3 text-[12px] text-gray-400">Натиҷа ёфт нашуд</div>
          ):(
            results.map((r:any,i:number)=>(
              <button key={i} onClick={()=>{router.push(r.href);setOpen(false);setQ("");}}
                className="w-full flex items-start gap-3 px-4 py-2.5 hover:bg-gray-50 text-left border-b border-gray-50 last:border-0">
                <div className={`w-7 h-7 rounded-full flex items-center justify-center text-[10px] font-bold text-white flex-shrink-0 mt-0.5 ${r.apt?.status==="sold"?"bg-red-400":r.apt?.status==="res"?"bg-amber-400":"bg-green-500"}`}>
                  {(r.apt?.client??"?")[0]}
                </div>
                <div className="min-w-0">
                  <div className="text-[12px] font-medium truncate">{r.label}</div>
                  <div className="text-[11px] text-gray-400 truncate">{r.sub}</div>
                </div>
              </button>
            ))
          )}
        </div>
      )}
    </div>
  );
}

export default function Navbar() {
  const { currentUser, logout, hasAccess } = useAuthStore();
  const { tasks, stock } = useStore();
  const router  = useRouter();
  const path    = usePathname();

  const urgentTasks = tasks.filter(t => t.status !== "done" && (t.priority === "urgent" || new Date(t.dueDate) < new Date())).length;
  const lowStock    = stock.filter(s => s.currentQty < s.minQty * 0.3).length;

  const links: { href: string; label: string; mod: ModuleKey; badge?: number }[] = [
    { href:"/",           label:"Омор",            mod:"crm" },
    { href:"/crm",        label:"Фурӯши хонаҳо",  mod:"crm" },
    { href:"/production", label:"Истеҳсолот",      mod:"production" },
    { href:"/warehouse",  label:"Анбор",            mod:"warehouse" },
    { href:"/finance",    label:"Молия",            mod:"finance" },
    { href:"/tasks",      label:"Вазифаҳо",         mod:"tasks",   badge: urgentTasks || undefined },
    { href:"/sms",        label:"SMS",              mod:"sms" },
    { href:"/log",        label:"Журнал",           mod:"log" },
    { href:"/users",      label:"👥 Корбарон",      mod:"users" },
    { href:"/agents",     label:"🧾 Снабженцҳо",    mod:"finance" },
    { href:"/settings",   label:"⚙️ Танзимот",      mod:"settings" },
  ];

  const visibleLinks = links.filter(l => l.href === "/" || hasAccess(l.mod));

  const roleLabel: Record<string,string> = { admin:"Админ", office:"Офис", production:"Завод", warehouse:"Анбор", finance:"Молия" };
  const roleCls: Record<string,string> = { admin:"bg-[#1a1a1a] text-white", office:"bg-green-50 text-green-800", production:"bg-amber-50 text-amber-800", warehouse:"bg-blue-50 text-blue-800", finance:"bg-purple-50 text-purple-800" };

  return (
    <nav className="bg-white border-b border-gray-100 h-14 flex items-center px-5 gap-0 sticky top-0 z-40 print:hidden">
      {/* Logo */}
      <div className="flex items-center gap-2.5 mr-6 cursor-pointer flex-shrink-0" onClick={() => router.push("/")}>
        <img src="/logo.png" className="w-9 h-9 object-contain rounded-lg flex-shrink-0" alt="Бурҷи Бохтар"/>
        <div className="hidden sm:block">
          <div className="text-[13px] font-bold leading-tight tracking-tight">{COMPANY.nameShort}</div>
          <div className="text-[9px] text-gray-400 leading-tight">ҶДММ · </div>
        </div>
      </div>

      {/* Nav links */}
      <div className="flex gap-0.5 overflow-x-auto scrollbar-none flex-1">
        {visibleLinks.map(l => {
          const active = l.href === "/" ? path === "/" : path.startsWith(l.href);
          return (
            <button key={l.href} onClick={() => router.push(l.href)}
              className={`relative flex-shrink-0 flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] transition-all whitespace-nowrap ${active ? "bg-[#1a1a1a] text-white font-medium" : "text-gray-500 hover:bg-gray-50 hover:text-gray-800"}`}>
              {l.label}
              {l.badge ? (
                <span className="w-4 h-4 bg-red-500 text-white text-[9px] rounded-full flex items-center justify-center font-bold">{l.badge}</span>
              ) : null}
            </button>
          );
        })}
      </div>

      {/* Global search */}
      <GlobalSearch/>

      {/* Right */}
      <div className="ml-2 flex items-center gap-2 flex-shrink-0">
        {(lowStock > 0) && (
          <div className="w-2 h-2 rounded-full bg-red-500 animate-pulse" title={`${lowStock} материал кам аст`} />
        )}
        <button onClick={() => router.push("/settings")}
          className="flex items-center gap-2 pl-1.5 pr-3 py-1 bg-gray-50 rounded-full hover:bg-gray-100 transition-colors">
          <div className="w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-bold text-white flex-shrink-0"
            style={{ background: currentUser?.avatarColor ?? "#1a1a1a" }}>
            {currentUser?.initials ?? "?"}
          </div>
          <span className="text-[11px] text-gray-600 hidden sm:block">{currentUser?.name.split(" ")[0]}</span>
          <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-medium ${roleCls[currentUser?.role ?? ""] ?? "bg-gray-100 text-gray-500"}`}>
            {roleLabel[currentUser?.role ?? ""] ?? currentUser?.role}
          </span>
        </button>
        <button onClick={() => { logout(); router.push("/login"); }}
          className="w-8 h-8 rounded-lg bg-gray-50 hover:bg-red-50 hover:text-red-600 flex items-center justify-center text-gray-400 transition-colors text-[12px]"
          title="Баромадан">
          ⏻
        </button>
      </div>
    </nav>
  );
}
