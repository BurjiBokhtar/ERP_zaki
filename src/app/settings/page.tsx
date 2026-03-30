"use client";
import { useState, useEffect } from "react";
import Navbar from "@/components/layout/Navbar";
import { useAuthStore } from "@/lib/authStore";
import { useStore } from "@/lib/store";
import { supabase, isConfigured } from "@/lib/supabase";
import { COMPANY } from "@/lib/company";

export default function SettingsPage() {
  const [mounted, setMounted] = useState(false);
  const [dbStatus, setDbStatus] = useState<"checking"|"ok"|"error">("checking");
  const [dbMsg, setDbMsg] = useState("");
  const [tableStats, setTableStats] = useState<Record<string,number>>({});
  const [rates, setRates] = useState({ usd: 10.92, rub: 0.12 });
  const [balance, setBalance] = useState({ cash: 0, card: 0 });
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    setMounted(true);
    useAuthStore.persist.rehydrate();
  }, []);

  const { currentUser, hasAccess } = useAuthStore();
  const { usdRate, rubRate, initialBalance, setRates: saveRates, setInitialBalance } = useStore();

  useEffect(() => {
    if (!mounted) return;
    setRates({ usd: usdRate, rub: rubRate });
    setBalance({ cash: initialBalance?.cash ?? 0, card: initialBalance?.card ?? 0 });
  }, [mounted]);

  // Check Supabase connection
  useEffect(() => {
    if (!mounted) return;
    const checkDB = async () => {
      if (!isConfigured || !supabase) {
        setDbStatus("error");
        setDbMsg("Supabase калидҳо насб нашудаанд (NEXT_PUBLIC_SUPABASE_URL ва NEXT_PUBLIC_SUPABASE_ANON_KEY)");
        return;
      }
      try {
        const tables = ["projects","apartments","payments","stock","finance_tx","employees","app_users"];
        const stats: Record<string,number> = {};
        for (const t of tables) {
          const { count, error } = await supabase.from(t).select("*", { count:"exact", head:true });
          if (error) { setDbStatus("error"); setDbMsg(`Ҷадвал «${t}» ёфт нашуд — SUPABASE_SETUP.sql иҷро нашудааст`); return; }
          stats[t] = count ?? 0;
        }
        setTableStats(stats);
        setDbStatus("ok");
        setDbMsg("Пайваст муваффақ!");
      } catch(e:any) {
        setDbStatus("error");
        setDbMsg(e.message ?? "Хатои номаълум");
      }
    };
    checkDB();
  }, [mounted]);

  const saveSettings = () => {
    saveRates(rates.usd, rates.rub);
    setInitialBalance(balance.cash, balance.card);
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  };

  if (!mounted) return null;
  const isAdmin = hasAccess("settings", "admin");

  return (
    <div className="min-h-screen bg-[#f7f7f5]">
      <Navbar />
      <div className="max-w-3xl mx-auto px-4 py-5">
        <h1 className="text-[18px] font-semibold mb-5">⚙️ Танзимот</h1>

        {/* ── Supabase Status ── */}
        <div className={`rounded-2xl border p-5 mb-4 ${dbStatus==="ok"?"bg-green-50 border-green-200":dbStatus==="error"?"bg-red-50 border-red-200":"bg-gray-50 border-gray-200"}`}>
          <div className="flex items-center gap-3 mb-3">
            {dbStatus==="checking" && <div className="w-5 h-5 border-2 border-gray-400 border-t-transparent rounded-full animate-spin"/>}
            {dbStatus==="ok"       && <span className="text-green-600 text-xl">✅</span>}
            {dbStatus==="error"    && <span className="text-red-500 text-xl">❌</span>}
            <div>
              <div className="text-[14px] font-semibold">
                {dbStatus==="checking" && "Тафтиши пайваст..."}
                {dbStatus==="ok"       && "Supabase пайваст аст"}
                {dbStatus==="error"    && "Supabase пайваст нест"}
              </div>
              {dbMsg && <div className={`text-[11px] mt-0.5 ${dbStatus==="ok"?"text-green-600":"text-red-500"}`}>{dbMsg}</div>}
            </div>
          </div>

          {dbStatus==="ok" && Object.keys(tableStats).length > 0 && (
            <div className="grid grid-cols-3 sm:grid-cols-4 gap-2 mt-3">
              {[
                ["projects",   "Лоиҳаҳо"],
                ["apartments", "Хонаҳо"],
                ["payments",   "Пардохтҳо"],
                ["stock",      "Анбор"],
                ["finance_tx", "Молия"],
                ["employees",  "Кормандон"],
                ["app_users",  "Корбарон"],
              ].map(([key, label]) => (
                <div key={key} className="bg-white rounded-xl px-3 py-2 text-center">
                  <div className="text-[18px] font-bold text-green-600">{tableStats[key] ?? 0}</div>
                  <div className="text-[10px] text-gray-400">{label}</div>
                </div>
              ))}
            </div>
          )}

          {dbStatus==="error" && (
            <div className="mt-3 bg-white rounded-xl p-3 text-[11px] text-gray-600">
              <div className="font-semibold mb-2">Чӣ кор кунам?</div>
              <div className="space-y-1">
                <div>1. Supabase.com → SQL Editor → файли SUPABASE_SETUP.sql-ро иҷро кунед</div>
                <div>2. Vercel → Settings → Environment Variables → ду калид насб кунед:</div>
                <div className="bg-gray-50 rounded p-2 font-mono text-[10px] mt-1">
                  NEXT_PUBLIC_SUPABASE_URL = https://xxx.supabase.co<br/>
                  NEXT_PUBLIC_SUPABASE_ANON_KEY = eyJ...
                </div>
                <div>3. Vercel → Deployments → Redeploy</div>
              </div>
            </div>
          )}
        </div>

        {/* ── Company Info ── */}
        <div className="bg-white border border-gray-100 rounded-2xl p-5 mb-4">
          <div className="text-[13px] font-semibold mb-3">🏢 Ширкат</div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-[12px]">
            {[
              ["Ном", COMPANY.name],
              ["ИНН", COMPANY.inn],
              ["Суроға", COMPANY.city],
              ["Директор", "Сафарализода Умар Амирали"],
              ["Бонк", "Ориёнбонк · МФО 350101369"],
            ].map(([k,v]) => (
              <div key={k} className="flex gap-2">
                <span className="text-gray-400 w-20 flex-shrink-0">{k}:</span>
                <span className="font-medium">{v}</span>
              </div>
            ))}
          </div>
        </div>

        {/* ── Currency Rates ── */}
        {isAdmin && (
          <div className="bg-white border border-gray-100 rounded-2xl p-5 mb-4">
            <div className="text-[13px] font-semibold mb-3">💱 Нархи асъор</div>
            <div className="grid grid-cols-2 gap-3 mb-3">
              <div>
                <label className="text-[11px] text-gray-400 block mb-1">1 USD = ? TJS</label>
                <input type="number" step="0.01"
                  className="w-full px-3 py-2 border border-gray-200 rounded-xl text-[13px]"
                  value={rates.usd} onChange={e=>setRates(r=>({...r,usd:+e.target.value}))}/>
              </div>
              <div>
                <label className="text-[11px] text-gray-400 block mb-1">1 RUB = ? TJS</label>
                <input type="number" step="0.001"
                  className="w-full px-3 py-2 border border-gray-200 rounded-xl text-[13px]"
                  value={rates.rub} onChange={e=>setRates(r=>({...r,rub:+e.target.value}))}/>
              </div>
            </div>

            <div className="text-[13px] font-semibold mb-3 mt-4">💼 Балансаи ибтидоӣ</div>
            <div className="grid grid-cols-2 gap-3 mb-3">
              <div>
                <label className="text-[11px] text-gray-400 block mb-1">💵 Касса (нақд)</label>
                <input type="number"
                  className="w-full px-3 py-2 border border-gray-200 rounded-xl text-[13px]"
                  value={balance.cash} onChange={e=>setBalance(b=>({...b,cash:+e.target.value}))}/>
              </div>
              <div>
                <label className="text-[11px] text-gray-400 block mb-1">🏦 Банк</label>
                <input type="number"
                  className="w-full px-3 py-2 border border-gray-200 rounded-xl text-[13px]"
                  value={balance.card} onChange={e=>setBalance(b=>({...b,card:+e.target.value}))}/>
              </div>
            </div>

            <button onClick={saveSettings}
              className={`w-full py-2.5 rounded-xl text-[12px] font-semibold transition-all ${saved?"bg-green-600 text-white":"bg-[#1a1a1a] text-white hover:bg-gray-800"}`}>
              {saved ? "✓ Сабт шуд!" : "Сабт кардан"}
            </button>
          </div>
        )}

        {/* ── User Info ── */}
        <div className="bg-white border border-gray-100 rounded-2xl p-5">
          <div className="text-[13px] font-semibold mb-3">👤 Профили ман</div>
          <div className="space-y-2 text-[12px]">
            {[
              ["Ном", currentUser?.name ?? "—"],
              ["Email", currentUser?.email ?? "—"],
              ["Нақш", currentUser?.role ?? "—"],
            ].map(([k,v]) => (
              <div key={k} className="flex justify-between py-1.5 border-b border-gray-50 last:border-0">
                <span className="text-gray-400">{k}</span>
                <span className="font-medium">{v}</span>
              </div>
            ))}
          </div>
          <div className="mt-3 text-[11px] text-gray-400">
            Барои тағйири парол: Корбарон → худатро ёбед → 🔒 Парол
          </div>
        </div>
      </div>
    </div>
  );
}
