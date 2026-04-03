"use client";
import { useRouter } from "next/navigation";
import { useAuthStore } from "@/lib/authStore";
export default function ForbiddenPage() {
  const router = useRouter();
  const { currentUser, logout } = useAuthStore();
  return (
    <div className="min-h-screen bg-[#f7f7f5] flex items-center justify-center p-4">
      <div className="bg-white border border-gray-100 rounded-3xl p-8 max-w-sm w-full text-center">
        <div className="text-5xl mb-4">🔒</div>
        <h1 className="text-[16px] font-bold mb-2">Дастрасӣ манъ аст</h1>
        <p className="text-[12px] text-gray-400 mb-6">
          {currentUser?.name} — ин раздел барои шумо дастрас нест.<br/>Бо админ тамос гиред.
        </p>
        <div className="flex gap-2">
          <button onClick={() => router.push("/")} className="flex-1 py-2.5 border border-gray-200 rounded-2xl text-[12px] hover:bg-gray-50">← Ба қафо</button>
          <button onClick={() => { logout(); router.push("/login"); }} className="flex-1 py-2.5 bg-[#1a1a1a] text-white rounded-2xl text-[12px] font-medium">Баромадан</button>
        </div>
      </div>
    </div>
  );
}
