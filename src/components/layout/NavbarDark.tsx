"use client";
import { useState, useEffect, useRef } from "react";
import { COMPANY } from "@/lib/company";
import { useAuthStore, type ModuleKey } from "@/lib/authStore";
import { useRouter, usePathname } from "next/navigation";
import { useStore } from "@/lib/store";

function DarkSearch({ onClose }: { onClose?: () => void }) {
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
        results.push({ label: a.client ?? "кв." + a.number, sub: `кв.${a.number} · ${proj.name}`, apt: a });
      });
    });
  }

  return (
    <div ref={ref} className="relative flex-1 max-w-xs">
      <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl border transition-all"
        style={{ background: "rgba(255,255,255,.07)", borderColor: "rgba(255,255,255,.12)" }}>
        <span style={{ color: "rgba(255,255,255,.35)", fontSize: 12 }}>🔍</span>
        <input
          value={q}
          onChange={e => { setQ(e.target.value); setOpen(true); }}
          onFocus={() => setOpen(true)}
          placeholder="Ҷустуҷӯ..."
          style={{ background: "transparent", fontSize: 12, outline: "none", flex: 1, color: "#fff" }}
          className="placeholder:text-white/30"
        />
        {q && <button onClick={() => { setQ(""); setOpen(false); }} style={{ color: "rgba(255,255,255,.25)", fontSize: 11 }}>✕</button>}
      </div>
      {open && q.length >= 2 && (
        <div className="absolute top-full mt-1 left-0 w-72 rounded-2xl shadow-2xl z-50 overflow-hidden"
          style={{ background: "#1e293b", border: "1px solid rgba(255,255,255,.1)" }}>
          {results.length === 0 ? (
            <div className="px-4 py-3 text-[12px]" style={{ color: "rgba(255,255,255,.4)" }}>Натиҷа ёфт нашуд</div>
          ) : results.map((r: any, i: number) => (
            <button key={i} onClick={() => { router.push("/crm"); setOpen(false); setQ(""); onClose?.(); }}
              className="w-full flex items-start gap-3 px-4 py-2.5 text-left"
              style={{ borderBottom: "1px solid rgba(255,255,255,.05)" }}
              onMouseEnter={e => (e.currentTarget.style.background = "rgba(255,255,255,.05)")}
              onMouseLeave={e => (e.currentTarget.style.background = "transparent")}>
              <div className={`w-7 h-7 rounded-full flex items-center justify-center text-[10px] font-bold text-white flex-shrink-0 mt-0.5 ${r.apt?.status === "sold" ? "bg-red-500" : r.apt?.status === "res" ? "bg-amber-500" : "bg-emerald-500"}`}>
                {(r.apt?.client ?? "?")[0]}
              </div>
              <div className="min-w-0">
                <div className="text-[12px] font-medium truncate text-white">{r.label}</div>
                <div className="text-[11px] truncate" style={{ color: "rgba(255,255,255,.4)" }}>{r.sub}</div>
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export default function NavbarDark() {
  const { currentUser, logout, hasAccess } = useAuthStore();
  const { tasks, stock } = useStore();
  const router = useRouter();
  const path = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);

  const urgentTasks = tasks.filter(t => t.status !== "done" && (t.priority === "urgent" || new Date(t.dueDate) < new Date())).length;
  const lowStock = stock.filter(s => s.currentQty < s.minQty * 0.3).length;

  const links: { href: string; label: string; mod: ModuleKey; badge?: number; icon: string }[] = [
    { href: "/",           label: "Омор",           mod: "crm",        icon: "📊" },
    { href: "/crm",        label: "Фурӯши хонаҳо", mod: "crm",        icon: "🏠" },
    { href: "/production", label: "Истеҳсолот",     mod: "production", icon: "🏭" },
    { href: "/warehouse",  label: "Анбор",           mod: "warehouse",  icon: "📦" },
    { href: "/finance",    label: "Молия",           mod: "finance",    icon: "💰" },
    { href: "/tasks",      label: "Вазифаҳо",        mod: "tasks",      icon: "✅", badge: urgentTasks || undefined },
    { href: "/sms",        label: "SMS",             mod: "sms",        icon: "📱" },
    { href: "/log",        label: "Журнал",          mod: "log",        icon: "📋" },
  ];

  const visibleLinks = links.filter(l => l.href === "/" ? hasAccess("crm", "view") : hasAccess(l.mod));

  const roleLabel: Record<string, string> = { admin: "Админ", office: "Офис", production: "Завод", warehouse: "Анбор", finance: "Молия", agent: "Агент", viewer: "Назорат" };

  const navBg = "rgba(15,23,42,.96)";
  const navBorder = "rgba(255,255,255,.08)";

  return (
    <>
      {/* ── DESKTOP ── */}
      <nav className="hidden sm:flex h-14 items-center px-5 gap-0 sticky top-0 z-40 print:hidden"
        style={{ background: navBg, borderBottom: `1px solid ${navBorder}`, backdropFilter: "blur(16px)" }}>

        {/* Logo */}
        <div className="flex items-center gap-2.5 mr-5 cursor-pointer flex-shrink-0" onClick={() => router.push("/")}>
          <div className="w-8 h-8 rounded-lg overflow-hidden" style={{ outline: "1px solid rgba(37,194,110,.3)" }}>
            <img src="/logo.png" className="w-full h-full object-contain" alt="logo" />
          </div>
          <div>
            <div className="text-[12px] font-bold leading-tight text-white">{COMPANY.nameShort}</div>
            <div className="text-[9px]" style={{ color: "rgba(255,255,255,.35)" }}>ҶДММ</div>
          </div>
        </div>

        {/* Links */}
        <div className="flex gap-0.5 overflow-x-auto scrollbar-none flex-1">
          {visibleLinks.map(l => {
            const active = l.href === "/" ? path === "/" : path.startsWith(l.href);
            return (
              <button key={l.href} onClick={() => router.push(l.href)}
                className="relative flex-shrink-0 flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-medium transition-all whitespace-nowrap"
                style={active
                  ? { background: "#25C26E", color: "#fff", boxShadow: "0 2px 12px rgba(37,194,110,.4)" }
                  : { color: "rgba(255,255,255,.55)" }}
                onMouseEnter={e => { if (!active) { e.currentTarget.style.color = "#fff"; e.currentTarget.style.background = "rgba(255,255,255,.08)"; } }}
                onMouseLeave={e => { if (!active) { e.currentTarget.style.color = "rgba(255,255,255,.55)"; e.currentTarget.style.background = "transparent"; } }}>
                {l.label}
                {l.badge ? <span className="w-4 h-4 bg-red-500 text-white text-[9px] rounded-full flex items-center justify-center font-bold">{l.badge}</span> : null}
              </button>
            );
          })}
        </div>

        {/* Search */}
        <div className="mx-3 w-48">
          <DarkSearch />
        </div>

        {/* User */}
        <div className="flex items-center gap-2 flex-shrink-0">
          {lowStock > 0 && <div className="w-2 h-2 rounded-full bg-red-500 animate-pulse" title={`${lowStock} материал кам`} />}
          <button onClick={() => router.push("/users")}
            className="flex items-center gap-2 pl-1.5 pr-3 py-1 rounded-full transition-colors"
            style={{ background: "rgba(255,255,255,.07)", border: "1px solid rgba(255,255,255,.08)" }}
            onMouseEnter={e => (e.currentTarget.style.background = "rgba(255,255,255,.12)")}
            onMouseLeave={e => (e.currentTarget.style.background = "rgba(255,255,255,.07)")}>
            <div className="w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-bold text-white flex-shrink-0"
              style={{ background: currentUser?.avatarColor ?? "#25C26E" }}>
              {currentUser?.initials ?? "?"}
            </div>
            <span className="text-[11px]" style={{ color: "rgba(255,255,255,.7)" }}>{currentUser?.name?.split(" ")[0]}</span>
            <span className="text-[10px] px-1.5 py-0.5 rounded-full font-medium"
              style={{ background: "rgba(37,194,110,.2)", color: "#25C26E" }}>
              {roleLabel[currentUser?.role ?? ""] ?? currentUser?.role}
            </span>
          </button>
          <button onClick={() => { logout(); router.push("/login"); }}
            className="w-8 h-8 rounded-lg flex items-center justify-center text-[12px] transition-colors"
            style={{ background: "rgba(255,255,255,.05)", border: "1px solid rgba(255,255,255,.08)", color: "rgba(255,255,255,.35)" }}
            onMouseEnter={e => { e.currentTarget.style.background = "rgba(239,68,68,.2)"; e.currentTarget.style.color = "#f87171"; }}
            onMouseLeave={e => { e.currentTarget.style.background = "rgba(255,255,255,.05)"; e.currentTarget.style.color = "rgba(255,255,255,.35)"; }}
            title="Баромадан">⏻</button>
        </div>
      </nav>

      {/* ── MOBILE TOP ── */}
      <nav className="sm:hidden sticky top-0 z-40 print:hidden"
        style={{ background: navBg, borderBottom: `1px solid ${navBorder}`, backdropFilter: "blur(16px)" }}>
        <div className="flex items-center px-4 h-14 gap-3">
          <div className="flex items-center gap-2 cursor-pointer" onClick={() => { router.push("/"); setMenuOpen(false); }}>
            <div className="w-8 h-8 rounded-lg overflow-hidden" style={{ outline: "1px solid rgba(37,194,110,.3)" }}>
              <img src="/logo.png" className="w-full h-full object-contain" alt="logo" />
            </div>
            <span className="text-[13px] font-bold text-white">{COMPANY.nameShort}</span>
          </div>
          <div className="flex-1" />
          {urgentTasks > 0 && <span className="w-5 h-5 bg-red-500 text-white text-[9px] rounded-full flex items-center justify-center font-bold">{urgentTasks}</span>}
          {lowStock > 0 && <div className="w-2 h-2 rounded-full bg-red-500 animate-pulse" />}
          {currentUser?.role === "agent" ? (
            <button onClick={() => { logout(); router.push("/login"); }}
              className="px-3 py-1.5 rounded-xl text-[12px] font-medium flex items-center gap-1.5"
              style={{ background: "rgba(239,68,68,.2)", color: "#f87171" }}>
              <span>⏻</span><span>Баромадан</span>
            </button>
          ) : (
            <>
              <div className="w-8 h-8 rounded-full flex items-center justify-center text-[11px] font-bold text-white flex-shrink-0 cursor-pointer"
                style={{ background: currentUser?.avatarColor ?? "#25C26E" }}
                onClick={() => router.push("/users")}>
                {currentUser?.initials ?? "?"}
              </div>
              <button onClick={() => setMenuOpen(m => !m)}
                className="w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0"
                style={{ background: "rgba(255,255,255,.07)", border: "1px solid rgba(255,255,255,.1)" }}>
                <div className="flex flex-col gap-1.5">
                  <div className={`w-5 h-0.5 transition-all ${menuOpen ? "rotate-45 translate-y-2" : ""}`} style={{ background: "rgba(255,255,255,.6)" }} />
                  <div className={`w-5 h-0.5 transition-all ${menuOpen ? "opacity-0" : ""}`} style={{ background: "rgba(255,255,255,.6)" }} />
                  <div className={`w-5 h-0.5 transition-all ${menuOpen ? "-rotate-45 -translate-y-2" : ""}`} style={{ background: "rgba(255,255,255,.6)" }} />
                </div>
              </button>
            </>
          )}
        </div>

        {menuOpen && (
          <div style={{ borderTop: `1px solid ${navBorder}`, background: "#0f172a", paddingBottom: 16 }}>
            <div className="px-4 py-3"><DarkSearch onClose={() => setMenuOpen(false)} /></div>
            <div className="grid grid-cols-3 gap-2 px-4">
              {visibleLinks.map(l => {
                const active = l.href === "/" ? path === "/" : path.startsWith(l.href);
                return (
                  <button key={l.href} onClick={() => { router.push(l.href); setMenuOpen(false); }}
                    className="relative flex flex-col items-center gap-1 py-3 rounded-xl text-[11px] transition-all"
                    style={active ? { background: "#25C26E", color: "#fff", boxShadow: "0 2px 12px rgba(37,194,110,.35)" } : { background: "rgba(255,255,255,.06)", color: "rgba(255,255,255,.6)" }}>
                    <span className="text-[20px] leading-none">{l.icon}</span>
                    <span className="leading-tight text-center">{l.label}</span>
                    {l.badge ? <span className="absolute top-1.5 right-1.5 w-4 h-4 bg-red-500 text-white text-[9px] rounded-full flex items-center justify-center font-bold">{l.badge}</span> : null}
                  </button>
                );
              })}
            </div>
            <div className="mx-4 mt-3 flex items-center gap-3 p-3 rounded-xl" style={{ background: "rgba(255,255,255,.05)", border: "1px solid rgba(255,255,255,.08)" }}>
              <div className="w-9 h-9 rounded-full flex items-center justify-center text-[12px] font-bold text-white flex-shrink-0"
                style={{ background: currentUser?.avatarColor ?? "#25C26E" }}>
                {currentUser?.initials ?? "?"}
              </div>
              <div className="flex-1 min-w-0">
                <div className="text-[13px] font-medium text-white truncate">{currentUser?.name}</div>
                <div className="text-[10px] px-2 py-0.5 rounded-full font-medium w-fit mt-0.5"
                  style={{ background: "rgba(37,194,110,.2)", color: "#25C26E" }}>
                  {roleLabel[currentUser?.role ?? ""] ?? currentUser?.role}
                </div>
              </div>
              <button onClick={() => { logout(); router.push("/login"); setMenuOpen(false); }}
                className="px-3 py-2 rounded-xl text-[12px] font-medium"
                style={{ background: "rgba(239,68,68,.2)", color: "#f87171" }}>
                Баромадан
              </button>
            </div>
          </div>
        )}
      </nav>

      {/* Mobile bottom tab */}
      <div className="sm:hidden sticky bottom-0 left-0 right-0 z-40 bg-white border-t border-gray-100 print:hidden safe-area-bottom">
        <div className="flex">
          {visibleLinks.slice(0, 5).map(l => {
            const active = l.href === "/" ? path === "/" : path.startsWith(l.href);
            return (
              <button key={l.href} onClick={() => router.push(l.href)}
                className="relative flex-1 flex flex-col items-center gap-0.5 py-2 transition-all"
                style={{ color: active ? "#25C26E" : "#9ca3af" }}>
                <span className="text-[18px] leading-none">{l.icon}</span>
                <span className={`text-[9px] leading-tight ${active ? "font-semibold" : ""}`}>{l.label.split(" ")[0]}</span>
                {l.badge ? <span className="absolute top-1 right-2 w-3.5 h-3.5 bg-red-500 text-white text-[8px] rounded-full flex items-center justify-center font-bold">{l.badge}</span> : null}
                {active && <div className="absolute bottom-0 left-1/2 -translate-x-1/2 w-4 h-0.5 rounded-full" style={{ background: "#25C26E" }} />}
              </button>
            );
          })}
          <button onClick={() => setMenuOpen(m => !m)}
            className="flex-1 flex flex-col items-center gap-0.5 py-2"
            style={{ color: menuOpen ? "#25C26E" : "#9ca3af" }}>
            <span className="text-[18px] leading-none">⋯</span>
            <span className="text-[9px]">Бештар</span>
          </button>
        </div>
      </div>
    </>
  );
}
