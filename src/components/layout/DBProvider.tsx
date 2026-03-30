"use client";
import React from "react";
import { useEffect, useState } from "react";
import { useStore } from "@/lib/store";
import { useAuthStore } from "@/lib/authStore";
import { isConfigured, dbSubscribe } from "@/lib/supabase";

export default function DBProvider({ children }: { children?: React.ReactNode }) {
  const { loadFromDB, saveInitialData } = useStore();
  const { loadUsers } = useAuthStore();
  const [ready, setReady] = useState(false);

  useEffect(() => {
    // Rehydrate persisted state first
    useStore.persist.rehydrate();
    useAuthStore.persist.rehydrate();

    const init = async () => {
      // Load users from DB (so admin can manage them)
      await loadUsers();
      // Ensure fallback admin always exists if users list is empty
      const { users: loadedUsers } = useAuthStore.getState();
      if (loadedUsers.length === 0) {
        // DB might be empty — SUPABASE_SETUP.sql not run yet
        console.warn("No users in DB — using fallback admin");
      }
      // Load all app data from DB
      await loadFromDB();
      // Save initial stock/suppliers if DB is empty
      await saveInitialData();
      setReady(true);
    };
    init();

    // Subscribe to realtime — reload when any other user changes data
    if (isConfigured) {
      const tables = [
        "projects","apartments","payments","stock","batches",
        "finance_tx","employees","invoices","tasks","app_users"
      ];
      const unsubs = tables.map(t => dbSubscribe(t, () => {
        loadFromDB();
        if (t === "app_users") loadUsers();
      }));
      return () => unsubs.forEach(fn => fn());
    }
  }, []);

  if (!ready) {
    return (
      <div className="min-h-screen bg-[#f7f7f5] flex flex-col items-center justify-center gap-4">
        <div className="w-14 h-14 border-4 border-[#1a1a1a] border-t-transparent rounded-full animate-spin"/>
        <div className="text-center">
          <div className="text-[15px] font-semibold text-gray-800">ҶДММ «Бурҷи Бохтар»</div>
          <div className="text-[12px] text-gray-400 mt-1">
            {isConfigured ? "Пайваст ба пойгоҳи маълумот..." : "Системаро бор мекунем..."}
          </div>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
