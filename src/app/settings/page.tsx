"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
export default function SettingsRedirect() {
  const router = useRouter();
  useEffect(() => { router.replace("/users"); }, [router]);
  return <div className="min-h-screen bg-[#f7f7f5] flex items-center justify-center text-gray-400 text-[13px]">Танзимот...</div>;
}
