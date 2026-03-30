"use client";
import { useState, useEffect } from "react";
import Navbar from "@/components/layout/Navbar";
import { useAuthStore } from "@/lib/authStore";
import { useStore } from "@/lib/store";
import { useRouter } from "next/navigation";

export default function SettingsPage() {
  const router = useRouter();
  const { currentUser, logout, changePassword } = useAuthStore();
  const { usdRate, rubRate, setRates } = useStore();
  const [rates, setRatesForm]  = useState({ usd: String(usdRate), rub: String(rubRate) });
  const [saved, setSaved]      = useState(false);
  const [pw, setPw]            = useState({ old:"", new1:"", new2:"" });
  const [pwErr, setPwErr]      = useState("");
  const [pwOk, setPwOk]        = useState(false);
  const [mounted, setMounted]  = useState(false);
  useEffect(() => { setMounted(true); useAuthStore.persist.rehydrate(); }, []);
  if (!mounted || !currentUser) return null;

  const saveRates = () => { setRates(+rates.usd||10.92, +rates.rub||0.12); setSaved(true); setTimeout(()=>setSaved(false),2000); };
  const savePw = () => {
    if (!pw.old || !pw.new1) { setPwErr("Ҳамаи майдонҳоро пур кунед"); return; }
    if (pw.new1.length < 6)  { setPwErr("Парол ҳадди ақал 6 аломат"); return; }
    if (pw.new1 !== pw.new2) { setPwErr("Паролҳо якхела нестанд"); return; }
    changePassword(currentUser.id, pw.new1);
    setPw({old:"",new1:"",new2:""}); setPwErr(""); setPwOk(true);
    setTimeout(()=>setPwOk(false),2000);
  };

  return (
    <div className="min-h-screen bg-[#f7f7f5]">
      <Navbar />
      <div className="max-w-xl mx-auto px-5 py-5">
        <h1 className="text-[18px] font-semibold mb-5">Танзимот</h1>

        {/* Profile */}
        <div className="bg-white border border-gray-100 rounded-2xl p-5 mb-4">
          <div className="text-[12px] font-medium text-gray-400 mb-3">Профили ман</div>
          <div className="flex items-center gap-4 mb-4">
            <div className="w-12 h-12 rounded-full flex items-center justify-center text-[14px] font-bold text-white" style={{background:currentUser.avatarColor}}>{currentUser.initials}</div>
            <div>
              <div className="text-[15px] font-semibold">{currentUser.name}</div>
              <div className="text-[12px] text-gray-400">{currentUser.email}</div>
            </div>
            <button onClick={()=>{logout();router.push("/login");}} className="ml-auto px-4 py-2 border border-gray-200 rounded-xl text-[12px] text-red-500 hover:bg-red-50">Баромадан ⏻</button>
          </div>
        </div>

        {/* Change password */}
        <div className="bg-white border border-gray-100 rounded-2xl p-5 mb-4">
          <div className="text-[12px] font-medium text-gray-400 mb-3">Иваз кардани парол</div>
          <div className="space-y-2">
            {[["old","Пароли кунунӣ"],["new1","Пароли нав"],["new2","Тасдиқи пароли нав"]].map(([k,l])=>(
              <div key={k}><label className="text-[11px] text-gray-400 block mb-1">{l}</label>
                <input type="password" className="w-full px-3 py-2 border border-gray-100 rounded-xl text-[12px]" value={(pw as any)[k]} onChange={e=>setPw(p=>({...p,[k]:e.target.value}))}/></div>
            ))}
            {pwErr && <div className="text-[11px] text-red-600 bg-red-50 rounded-xl px-3 py-2">{pwErr}</div>}
            <button onClick={savePw} className={`px-4 py-2 rounded-xl text-[12px] font-medium transition-all ${pwOk?"bg-green-50 text-green-700":"bg-[#1a1a1a] text-white hover:bg-gray-800"}`}>
              {pwOk?"✓ Иваз шуд":"Иваз кардан"}
            </button>
          </div>
        </div>

        {/* Rates (admin only) */}
        {currentUser.role === "admin" && (
          <div className="bg-white border border-gray-100 rounded-2xl p-5">
            <div className="text-[12px] font-medium text-gray-400 mb-3">Курси асъор</div>
            <div className="grid grid-cols-2 gap-3 mb-3">
              <div><label className="text-[11px] text-gray-400 block mb-1">1 USD = TJS</label><input type="number" step="0.01" className="w-full px-3 py-2.5 border border-gray-100 rounded-xl text-[13px] font-medium" value={rates.usd} onChange={e=>setRatesForm(r=>({...r,usd:e.target.value}))}/></div>
              <div><label className="text-[11px] text-gray-400 block mb-1">1 RUB = TJS</label><input type="number" step="0.001" className="w-full px-3 py-2.5 border border-gray-100 rounded-xl text-[13px] font-medium" value={rates.rub} onChange={e=>setRatesForm(r=>({...r,rub:e.target.value}))}/></div>
            </div>
            <button onClick={saveRates} className={`px-5 py-2.5 rounded-xl text-[13px] font-medium transition-all ${saved?"bg-green-50 text-green-700":"bg-[#1a1a1a] text-white hover:bg-gray-800"}`}>
              {saved?"✓ Сабт шуд":"Сабт кардан"}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
