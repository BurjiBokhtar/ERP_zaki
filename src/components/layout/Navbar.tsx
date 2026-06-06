"use client";
import { useState, useEffect, useRef } from "react";
import { COMPANY } from "@/lib/company";
import { useAuthStore, type ModuleKey } from "@/lib/authStore";
import { useRouter, usePathname } from "next/navigation";
import { useStore } from "@/lib/store";
import { useLangStore } from "@/lib/langStore";
import { LANGS, t } from "@/lib/i18n";

function GlobalSearch({ onClose }: { onClose?: () => void }) {
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const { projects, getApts, payments } = useStore();
  const router = useRouter();
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const h = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, []);

  const results: any[] = [];
  if (q.length >= 2) {
    projects.filter((p: any) => p.status === "active").forEach((proj: any) => {
      getApts(proj.id).filter((a: any) => {
        const s = q.toLowerCase();
        return a.client?.toLowerCase().includes(s) ||
               a.clientPhone?.includes(s) ||
               String(a.number).includes(s);
      }).slice(0, 4).forEach((a: any) => {
        const pays = payments[a.id] ?? [];
        const paid = pays.reduce((s: number, p: any) => s + p.sumTJS, 0);
        results.push({
          label: a.client ?? "кв." + a.number,
          sub: `кв.${a.number} · ${proj.name}`,
          apt: a,
        });
      });
    });
  }

  return (
    <div ref={ref} className="relative flex-1 max-w-xs">
      <div className="flex items-center gap-2 px-3 py-1.5 bg-gray-50 rounded-xl border border-gray-100 focus-within:border-gray-300 transition-all">
        <span className="text-gray-400 text-[12px] flex-shrink-0">🔍</span>
        <input
          value={q}
          onChange={e => { setQ(e.target.value); setOpen(true); }}
          onFocus={() => setOpen(true)}
          placeholder="Ҷустуҷӯ..."
          className="bg-transparent text-[12px] outline-none flex-1 min-w-0"
        />
        {q && <button onClick={() => { setQ(""); setOpen(false); }} className="text-gray-300 text-[11px]">✕</button>}
      </div>
      {open && q.length >= 2 && (
        <div className="absolute top-full mt-1 left-0 w-72 bg-white border border-gray-200 rounded-2xl shadow-lg z-50 overflow-hidden">
          {results.length === 0 ? (
            <div className="px-4 py-3 text-[12px] text-gray-400">Натиҷа ёфт нашуд</div>
          ) : (
            results.map((r: any, i: number) => (
              <button key={i} onClick={() => { router.push("/crm"); setOpen(false); setQ(""); onClose?.(); }}
                className="w-full flex items-start gap-3 px-4 py-2.5 hover:bg-gray-50 text-left border-b border-gray-50 last:border-0">
                <div className={`w-7 h-7 rounded-full flex items-center justify-center text-[10px] font-bold text-white flex-shrink-0 mt-0.5 ${r.apt?.status === "sold" ? "bg-red-400" : r.apt?.status === "res" ? "bg-amber-400" : "bg-green-500"}`}>
                  {(r.apt?.client ?? "?")[0]}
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
  const router = useRouter();
  const path = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);
  const { lang, setLang } = useLangStore();

  const urgentTasks = tasks.filter(t => t.status !== "done" && (t.priority === "urgent" || new Date(t.dueDate) < new Date())).length;
  const lowStock = stock.filter(s => s.currentQty < s.minQty * 0.3).length;

  const links: { href: string; label: string; mod: ModuleKey; badge?: number; icon: string }[] = [
    { href: "/",           label: t("nav_omor",    lang), mod: "crm",        icon: "📊" },
    { href: "/crm",        label: t("nav_crm",     lang), mod: "crm",        icon: "🏠" },
    { href: "/production", label: t("nav_prod",    lang), mod: "production", icon: "🏭" },
    { href: "/warehouse",  label: t("nav_anbor",   lang), mod: "warehouse",  icon: "📦" },
    { href: "/finance",    label: t("nav_finance", lang), mod: "finance",    icon: "💰" },
    { href: "/tasks",      label: t("nav_tasks", lang), mod: "tasks",      icon: "✅", badge: urgentTasks || undefined },
    { href: "/sms",        label: t("nav_sms",   lang), mod: "sms",        icon: "📱" },
    { href: "/log",        label: t("nav_log",   lang), mod: "log",        icon: "📋" },
  ];

  const visibleLinks = links.filter(l => l.href === "/" ? hasAccess("crm", "view") : hasAccess(l.mod));

  const roleLabel: Record<string, string> = { admin: "Админ", office: "Офис", production: "Завод", warehouse: "Анбор", finance: "Молия", agent: "Агент", viewer: "Назорат" };
  const roleCls: Record<string, string> = { admin: "bg-[#1a1a1a] text-white", office: "bg-green-50 text-green-800", production: "bg-amber-50 text-amber-800", warehouse: "bg-blue-50 text-blue-800", finance: "bg-purple-50 text-purple-800", agent: "bg-teal-50 text-teal-800", viewer: "bg-gray-100 text-gray-500" };

  return (
    <>
      {/* ── DESKTOP NAV ── */}
      <nav className="hidden sm:flex bg-white border-b border-gray-100 h-14 sticky top-0 z-40 print:hidden items-center">
        {/* centered inner wrapper */}
        <div className="flex items-center w-full max-w-[1240px] mx-auto px-5 gap-0">
          {/* Logo */}
          <div className="flex items-center gap-2.5 mr-5 cursor-pointer flex-shrink-0" onClick={() => router.push("/")}>
            <img src="/logo.png" className="w-8 h-8 object-contain rounded-lg" alt="logo" />
            <div>
              <div className="text-[12px] font-bold leading-tight">{COMPANY.nameShort}</div>
              <div className="text-[9px] text-gray-400">ҶДММ</div>
            </div>
          </div>

          {/* Links — centered */}
          <div className="flex gap-0.5 overflow-x-auto scrollbar-none flex-1 justify-center">
            {visibleLinks.map(l => {
              const active = l.href === "/" ? path === "/" : path.startsWith(l.href);
              return (
                <button key={l.href} onClick={() => router.push(l.href)}
                  className={`relative flex-shrink-0 flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] transition-all whitespace-nowrap ${active ? "bg-[#1a1a1a] text-white font-medium" : "text-gray-500 hover:bg-gray-50"}`}>
                  {l.label}
                  {l.badge ? <span className="w-4 h-4 bg-red-500 text-white text-[9px] rounded-full flex items-center justify-center font-bold">{l.badge}</span> : null}
                </button>
              );
            })}
          </div>

          {/* Search */}
          <div className="mx-3 w-48">
            <GlobalSearch />
          </div>

          {/* Lang switcher */}
          <div className="flex items-center gap-0.5 mr-2 flex-shrink-0 bg-gray-50 rounded-lg p-0.5 border border-gray-100">
            {LANGS.map(l=>(
              <button key={l.code} onClick={()=>setLang(l.code)}
                className={`px-2 py-1 rounded-md text-[10px] font-bold transition-all ${lang===l.code?"bg-[#1a1a1a] text-white":"text-gray-400 hover:text-gray-600"}`}>
                {l.label}
              </button>
            ))}
          </div>

          {/* User */}
          <div className="flex items-center gap-2 flex-shrink-0">
            {lowStock > 0 && <div className="w-2 h-2 rounded-full bg-red-500 animate-pulse" title={`${lowStock} материал кам`} />}
            <button onClick={() => router.push("/users")}
              className="flex items-center gap-2 pl-1.5 pr-3 py-1 bg-gray-50 rounded-full hover:bg-gray-100 transition-colors">
              <div className="w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-bold text-white flex-shrink-0"
                style={{ background: currentUser?.avatarColor ?? "#1a1a1a" }}>
                {currentUser?.initials ?? "?"}
              </div>
              <span className="text-[11px] text-gray-600">{currentUser?.name?.split(" ")[0]}</span>
              <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-medium ${roleCls[currentUser?.role ?? ""] ?? "bg-gray-100 text-gray-500"}`}>
                {roleLabel[currentUser?.role ?? ""] ?? currentUser?.role}
              </span>
            </button>
            <button onClick={() => { logout(); router.push("/login"); }}
              className="w-8 h-8 rounded-lg bg-gray-50 hover:bg-red-50 hover:text-red-600 flex items-center justify-center text-gray-400 transition-colors text-[12px]"
              title="Баромадан">⏻</button>
          </div>
        </div>
      </nav>

      {/* ── MOBILE NAV ── */}
      <nav className="sm:hidden bg-white border-b border-gray-100 sticky top-0 z-40 print:hidden">
        <div className="flex items-center px-4 h-14 gap-3">
          {/* Logo */}
          <div className="flex items-center gap-2 cursor-pointer" onClick={() => { router.push("/"); setMenuOpen(false); }}>
            <img src="/logo.png" className="w-8 h-8 object-contain rounded-lg" alt="logo" />
            <span className="text-[13px] font-bold">{COMPANY.nameShort}</span>
          </div>

          <div className="flex-1" />

          {/* Badges */}
          {urgentTasks > 0 && <span className="w-5 h-5 bg-red-500 text-white text-[9px] rounded-full flex items-center justify-center font-bold">{urgentTasks}</span>}
          {lowStock > 0 && <div className="w-2 h-2 rounded-full bg-red-500 animate-pulse" />}

          {/* Для агента — сразу кнопка выхода */}
          {currentUser?.role === "agent" && (
            <button onClick={() => { logout(); router.push("/login"); }}
              className="px-3 py-1.5 bg-red-50 text-red-600 rounded-xl text-[12px] font-medium flex items-center gap-1.5">
              <span>⏻</span>
              <span>Баромадан</span>
            </button>
          )}

          {/* User avatar */}
          {currentUser?.role !== "agent" && (
          <div className="w-8 h-8 rounded-full flex items-center justify-center text-[11px] font-bold text-white flex-shrink-0"
            style={{ background: currentUser?.avatarColor ?? "#1a1a1a" }}
            onClick={() => router.push("/users")}>
            {currentUser?.initials ?? "?"}
          </div>
          )}

          {/* Hamburger — только не для агента */}
          {currentUser?.role !== "agent" && (
          <button onClick={() => setMenuOpen(m => !m)}
            className="w-9 h-9 rounded-xl bg-gray-50 flex items-center justify-center flex-shrink-0">
            <div className="flex flex-col gap-1.5">
              <div className={`w-5 h-0.5 bg-gray-600 transition-all ${menuOpen ? "rotate-45 translate-y-2" : ""}`} />
              <div className={`w-5 h-0.5 bg-gray-600 transition-all ${menuOpen ? "opacity-0" : ""}`} />
              <div className={`w-5 h-0.5 bg-gray-600 transition-all ${menuOpen ? "-rotate-45 -translate-y-2" : ""}`} />
            </div>
          </button>
          )}
        </div>

        {/* Mobile Drawer */}
        {menuOpen && (
          <div className="border-t border-gray-100 bg-white pb-4">
            {/* Search */}
            <div className="px-4 py-3">
              <GlobalSearch onClose={() => setMenuOpen(false)} />
            </div>

            {/* Nav links grid */}
            <div className="grid grid-cols-3 gap-2 px-4">
              {visibleLinks.map(l => {
                const active = l.href === "/" ? path === "/" : path.startsWith(l.href);
                return (
                  <button key={l.href}
                    onClick={() => { router.push(l.href); setMenuOpen(false); }}
                    className={`relative flex flex-col items-center gap-1 py-3 rounded-xl text-[11px] transition-all ${active ? "bg-[#1a1a1a] text-white" : "bg-gray-50 text-gray-600 hover:bg-gray-100"}`}>
                    <span className="text-[20px] leading-none">{l.icon}</span>
                    <span className="leading-tight text-center">{l.label}</span>
                    {l.badge ? <span className="absolute top-1.5 right-1.5 w-4 h-4 bg-red-500 text-white text-[9px] rounded-full flex items-center justify-center font-bold">{l.badge}</span> : null}
                  </button>
                );
              })}
            </div>

            {/* User info + logout */}
            <div className="mx-4 mt-3 flex items-center gap-3 p-3 bg-gray-50 rounded-xl">
              <div className="w-9 h-9 rounded-full flex items-center justify-center text-[12px] font-bold text-white flex-shrink-0"
                style={{ background: currentUser?.avatarColor ?? "#1a1a1a" }}>
                {currentUser?.initials ?? "?"}
              </div>
              <div className="flex-1 min-w-0">
                <div className="text-[13px] font-medium truncate">{currentUser?.name}</div>
                <div className={`text-[10px] px-2 py-0.5 rounded-full font-medium w-fit mt-0.5 ${roleCls[currentUser?.role ?? ""] ?? "bg-gray-100 text-gray-500"}`}>
                  {roleLabel[currentUser?.role ?? ""] ?? currentUser?.role}
                </div>
              </div>
              <button onClick={() => { logout(); router.push("/login"); setMenuOpen(false); }}
                className="px-3 py-2 bg-red-50 text-red-600 rounded-xl text-[12px] font-medium">
                Баромадан
              </button>
            </div>
          </div>
        )}
      </nav>

      {/* Mobile bottom tab bar (quick access) */}
      <div className="sm:hidden sticky bottom-0 left-0 right-0 z-40 bg-white border-t border-gray-100 print:hidden safe-area-bottom">
        <div className="flex">
          {visibleLinks.slice(0, 5).map(l => {
            const active = l.href === "/" ? path === "/" : path.startsWith(l.href);
            return (
              <button key={l.href} onClick={() => router.push(l.href)}
                className={`relative flex-1 flex flex-col items-center gap-0.5 py-2 transition-all ${active ? "text-[#1a1a1a]" : "text-gray-400"}`}>
                <span className="text-[18px] leading-none">{l.icon}</span>
                <span className={`text-[9px] leading-tight ${active ? "font-semibold" : ""}`}>{l.label.split(" ")[0]}</span>
                {l.badge ? <span className="absolute top-1 right-2 w-3.5 h-3.5 bg-red-500 text-white text-[8px] rounded-full flex items-center justify-center font-bold">{l.badge}</span> : null}
                {active && <div className="absolute bottom-0 left-1/2 -translate-x-1/2 w-4 h-0.5 bg-[#1a1a1a] rounded-full" />}
              </button>
            );
          })}
          <button onClick={() => setMenuOpen(m => !m)}
            className={`flex-1 flex flex-col items-center gap-0.5 py-2 ${menuOpen ? "text-[#1a1a1a]" : "text-gray-400"}`}>
            <span className="text-[18px] leading-none">⋯</span>
            <span className="text-[9px]">Бештар</span>
          </button>
        </div>
      </div>

    </>
  );
}
