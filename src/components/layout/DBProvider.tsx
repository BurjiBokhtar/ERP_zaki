"use client";
import React, { useEffect } from "react";
import { useStore } from "@/lib/store";
import { useAuthStore } from "@/lib/authStore";
import { isConfigured, dbSubscribe } from "@/lib/supabase";

export default function DBProvider({ children }: { children?: React.ReactNode }) {
  const { loadFromDB, saveInitialData } = useStore();
  const { loadUsers } = useAuthStore();

  useEffect(() => {
    useStore.persist.rehydrate();
    useAuthStore.persist.rehydrate();

    const init = async () => {
      if (!isConfigured) return;
      try {
        const timeout = new Promise(r => setTimeout(r, 6000));
        await Promise.race([
          (async () => {
            await loadUsers();
            await loadFromDB();
            await saveInitialData();
          })(),
          timeout,
        ]);
      } catch (e) {
        console.error("DB init:", e);
      }
    };
    init();

    if (isConfigured) {
      const tables = ["projects","apartments","payments","stock","batches","finance_tx","employees","invoices","tasks","app_users","logs","stock_movements"];
      const unsubs = tables.map(t => dbSubscribe(t, () => {
        loadFromDB();
        if (t === "app_users") loadUsers();
      }));
      return () => unsubs.forEach(fn => fn());
    }
  }, []);

  // Render immediately — no blocking spinner
  return <>{children}</>;
}
