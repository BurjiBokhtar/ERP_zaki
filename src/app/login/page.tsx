"use client";
import React from "react";
import { useState, useEffect, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useAuthStore } from "@/lib/authStore";
import { COMPANY } from "@/lib/company";

// Separate component that uses useSearchParams (must be wrapped in Suspense)
function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const timeout = searchParams?.get("timeout");

  const [form,    setForm]    = useState({ email: "", password: "" });
  const [error,   setError]   = useState("");
  const [loading, setLoading] = useState(false);
  const [lockMsg, setLockMsg] = useState("");

  const { login, isLockedOut, lockoutUntil, isLoggedIn } = useAuthStore();

  useEffect(() => {
    useAuthStore.persist.rehydrate();
  }, []);

  useEffect(() => {
    if (isLoggedIn) router.replace("/");
  }, [isLoggedIn, router]);

  // Countdown for lockout
  useEffect(() => {
    if (!isLockedOut) { setLockMsg(""); return; }
    const tick = () => {
      const remaining = Math.max(0, Math.ceil((lockoutUntil - Date.now()) / 1000));
      if (remaining > 0) {
        setLockMsg(`Ҳисоб ${Math.floor(remaining/60)}:${String(remaining%60).padStart(2,"0")} муваққатан баста шудааст`);
      } else {
        setLockMsg("");
      }
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [isLockedOut, lockoutUntil]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.email || !form.password) { setError("Ҳамаи майдонҳоро пур кунед"); return; }
    setLoading(true); setError("");
    const result = login(form.email, form.password);
    setLoading(false);
    if (result === "ok") router.replace("/");
    else if (result === "wrong") setError("Email ё парол нодуруст аст");
  };

  return (
    <div className="min-h-screen bg-[#f7f7f5] flex items-center justify-center px-4">
      <div className="w-full max-w-sm">
        {/* Logo */}
        <div className="text-center mb-8">
          <img
            src="/logo.png"
            className="w-24 h-24 object-contain mx-auto mb-4 rounded-2xl"
            alt="Бурҷи Бохтар"
          />
          <h1 className="text-[20px] font-bold text-gray-900">{COMPANY.nameShort}</h1>
          <p className="text-[12px] text-gray-400 mt-1">{COMPANY.name}</p>
          <p className="text-[11px] text-gray-300 mt-0.5">Низоми идоракунии корпоративӣ</p>
        </div>

        {/* Timeout warning */}
        {timeout && (
          <div className="bg-amber-50 border border-amber-200 rounded-2xl px-4 py-3 mb-4 text-[12px] text-amber-700 text-center">
            ⏱ Сессия ба охир расид. Лутфан дубора ворид шавед.
          </div>
        )}

        {/* Lockout */}
        {lockMsg && (
          <div className="bg-red-50 border border-red-200 rounded-2xl px-4 py-3 mb-4 text-[12px] text-red-700 text-center">
            🔒 {lockMsg}
          </div>
        )}

        {/* Form */}
        <form onSubmit={submit} className="bg-white rounded-2xl border border-gray-200 p-6 shadow-sm">
          <div className="space-y-4">
            <div>
              <label className="text-[12px] text-gray-500 block mb-1.5">Email</label>
              <input
                type="email"
                value={form.email}
                onChange={e => setForm(f => ({ ...f, email: e.target.value }))}
                placeholder="admin@burji.tj"
                className="w-full px-4 py-3 border border-gray-200 rounded-xl text-[13px] focus:outline-none focus:border-gray-400"
                disabled={isLockedOut}
                autoComplete="email"
              />
            </div>
            <div>
              <label className="text-[12px] text-gray-500 block mb-1.5">Парол</label>
              <input
                type="password"
                value={form.password}
                onChange={e => setForm(f => ({ ...f, password: e.target.value }))}
                placeholder="••••••••"
                className="w-full px-4 py-3 border border-gray-200 rounded-xl text-[13px] focus:outline-none focus:border-gray-400"
                disabled={isLockedOut}
                autoComplete="current-password"
              />
            </div>

            {error && (
              <div className="bg-red-50 border border-red-200 rounded-xl px-3 py-2 text-[12px] text-red-700 text-center">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading || isLockedOut}
              className="w-full py-3 bg-[#1a1a1a] text-white rounded-xl text-[13px] font-semibold hover:bg-gray-800 disabled:opacity-50 transition-all"
            >
              {loading ? "Тафтиш..." : "Ворид шудан →"}
            </button>
          </div>
        </form>

        <p className="text-center text-[11px] text-gray-400 mt-4">
          3 бори нодурус ворид кардан — 30 дақиқа блок
        </p>
      </div>
    </div>
  );
}

// Page wrapper with Suspense (required for useSearchParams in Next.js 14)
export default function LoginPage() {
  return (
    <Suspense fallback={
      <div className="min-h-screen bg-[#f7f7f5] flex items-center justify-center">
        <div className="w-10 h-10 border-4 border-[#1a1a1a] border-t-transparent rounded-full animate-spin"/>
      </div>
    }>
      <LoginForm />
    </Suspense>
  );
}
