"use client";
import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { COMPANY } from "@/lib/company";
import { useAuthStore } from "@/lib/authStore";
import type { ModuleKey } from "@/lib/authStore";

// Returns first accessible page based on user's role/access
function getHomePage(user: any): string {
  if (!user) return "/";
  const role = user.role;
  // Role-based fast path
  if (role === "admin" || role === "office" || role === "viewer") return "/";
  if (role === "production") return "/production";
  if (role === "warehouse")  return "/warehouse";
  if (role === "finance")    return "/finance";
  // Custom access: find first accessible module
  const ORDER: { path: string; mod: ModuleKey }[] = [
    { path: "/production", mod: "production" },
    { path: "/warehouse",  mod: "warehouse"  },
    { path: "/tasks",      mod: "tasks"      },
    { path: "/finance",    mod: "finance"    },
    { path: "/crm",        mod: "crm"        },
  ];
  const access = user.access ?? {};
  const levels = ["none","view","edit","admin"];
  for (const { path, mod } of ORDER) {
    const lvl = access[mod] ?? "none";
    if (levels.indexOf(lvl) >= levels.indexOf("view")) return path;
  }
  return "/";
}

export default function LoginPage() {
  const [email, setEmail]     = useState("");
  const [pass, setPass]       = useState("");
  const [showPass, setShowPass] = useState(false);
  const [error, setError]     = useState("");
  const [countdown, setCountdown] = useState(0);
  const [attempts, setAttempts]   = useState(0);
  const { login, isLoggedIn, currentUser, isLockedOut, lockoutUntil } = useAuthStore();
  const router = useRouter();

  useEffect(() => {
    useAuthStore.persist.rehydrate();
  }, []);

  // If already logged in → redirect to home page
  useEffect(() => {
    if (isLoggedIn && currentUser) {
      router.replace(getHomePage(currentUser));
    }
  }, [isLoggedIn, currentUser]);

  // Lockout countdown
  useEffect(() => {
    if (!isLockedOut || !lockoutUntil) return;
    const update = () => {
      const secs = Math.max(0, Math.ceil((lockoutUntil - Date.now()) / 1000));
      setCountdown(secs);
    };
    update();
    const t = setInterval(update, 1000);
    return () => clearInterval(t);
  }, [isLockedOut, lockoutUntil]);

  const tryLogin = () => {
    if (countdown > 0) return;
    setError("");
    const result = login(email.trim(), pass);
    if (result === "ok") {
      const user = useAuthStore.getState().currentUser;
      router.replace(getHomePage(user));
    } else if (result === "locked") {
      // countdown handled by useEffect above
    } else {
      setError("Логин ё парол нодуруст аст");
      setAttempts(a => a + 1);
    }
  };

  const minutes = Math.floor(countdown / 60);
  const seconds = countdown % 60;
  const locked  = countdown > 0;

  return (
    <div className="min-h-screen bg-[#f7f7f5] flex items-center justify-center p-4">
      <div className="w-full max-w-sm">
        {/* Card */}
        <div className="bg-white border border-gray-100 rounded-3xl overflow-hidden shadow-sm">
          {/* Header */}
          <div className="px-8 pt-8 pb-6 border-b border-gray-50 text-center">
            {typeof window !== "undefined" && window.location.search.includes("timeout=1") && (
              <div className="w-full mb-4 bg-amber-50 border border-amber-200 rounded-xl px-4 py-3 text-[12px] text-amber-700 text-center">
                ⏱ Сессия ба охир расид. Лутфан дубора ворид шавед.
              </div>
            )}
            <img src="/logo.png" className="w-20 h-20 object-contain rounded-2xl mx-auto mb-4" alt="Бурҷи Бохтар"/>
            <h1 className="text-[18px] font-bold tracking-tight">{COMPANY.nameShort}</h1>
            <p className="text-[12px] text-gray-400 mt-1">{COMPANY.name}</p>
            <p className="text-[11px] text-gray-300 mt-0.5">Низоми идоракунии корпоративӣ</p>
          </div>

          {/* Body */}
          <div className="px-8 py-6">
            {/* Locked */}
            {locked && (
              <div className="bg-amber-50 border border-amber-200 rounded-2xl px-4 py-3 mb-5 text-center">
                <div className="text-[13px] font-semibold text-amber-800 mb-1">⏱ Ҳисоб қулфшуда</div>
                <div className="text-[22px] font-bold text-amber-700 font-mono">
                  {minutes}:{String(seconds).padStart(2,"0")}
                </div>
                <div className="text-[11px] text-amber-600 mt-1">3 кӯшиши нодуруст — 30 дақиқа интизор шавед</div>
              </div>
            )}

            {/* Error */}
            {error && !locked && (
              <div className="bg-red-50 border border-red-200 rounded-2xl px-4 py-3 mb-4 flex items-center gap-3">
                <span className="text-[16px]">🔒</span>
                <div>
                  <div className="text-[12px] font-medium text-red-700">{error}</div>
                  {attempts > 0 && attempts < 3 && (
                    <div className="flex gap-1.5 mt-1.5">
                      {[1,2,3].map(i => (
                        <div key={i} className={`w-2.5 h-2.5 rounded-full ${i <= attempts ? "bg-red-500" : "bg-gray-200"}`} />
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Email */}
            <div className="mb-3">
              <label className="text-[11px] font-medium text-gray-500 block mb-1.5">Логин (email)</label>
              <input
                type="email" value={email} onChange={e => setEmail(e.target.value)}
                onKeyDown={e => e.key === "Enter" && tryLogin()}
                disabled={locked}
                placeholder="admin@burji.tj"
                className="w-full px-4 py-3 border border-gray-200 rounded-2xl text-[13px] bg-white focus:outline-none focus:border-[#1a1a1a] transition-colors disabled:opacity-50"
              />
            </div>

            {/* Password */}
            <div className="mb-5">
              <label className="text-[11px] font-medium text-gray-500 block mb-1.5">Парол</label>
              <div className="relative">
                <input
                  type={showPass ? "text" : "password"} value={pass}
                  onChange={e => setPass(e.target.value)}
                  onKeyDown={e => e.key === "Enter" && tryLogin()}
                  disabled={locked}
                  placeholder="••••••••"
                  className="w-full px-4 py-3 border border-gray-200 rounded-2xl text-[13px] bg-white focus:outline-none focus:border-[#1a1a1a] transition-colors disabled:opacity-50 pr-11"
                />
                <button onClick={() => setShowPass(!showPass)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 text-[12px] w-7 h-7 flex items-center justify-center">
                  {showPass ? "🙈" : "👁"}
                </button>
              </div>
            </div>

            <button
              onClick={tryLogin} disabled={locked || !email || !pass}
              className="w-full py-3 bg-[#1a1a1a] text-white rounded-2xl text-[13px] font-semibold hover:bg-gray-800 transition-colors disabled:opacity-40 disabled:cursor-not-allowed">
              Вуруд кардан
            </button>

            <div className="text-center mt-4 text-[11px] text-gray-400">
              Паролро фаромӯш кардед?{" "}
              <span className="text-[#1a1a1a] font-medium cursor-pointer hover:underline">Бо админ тамос гиред</span>
            </div>
          </div>
        </div>

        {/* Demo hint */}
        <div className="mt-4 bg-white border border-gray-100 rounded-2xl px-4 py-3">
          <div className="text-[11px] font-medium text-gray-500 mb-2">Демо ҳисобҳо:</div>
          <div className="space-y-1">
            {[
              ["admin@burji.tj",   "admin123",  "Админ"],
              ["nazarova@burji.tj","ofis123",   "Офис"],
              ["usmonov@burji.tj", "zavod123",  "Завод"],
              ["rahimov@burji.tj", "anbar123",  "Анбор"],
              ["karimi@burji.tj",  "moliya123", "Молия"],
            ].map(([e,p,r]) => (
              <div key={e} className="flex items-center justify-between">
                <button onClick={() => { setEmail(e); setPass(p); }}
                  className="text-[11px] text-blue-600 hover:underline">{e}</button>
                <span className="text-[10px] text-gray-400">{r} · {p}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
