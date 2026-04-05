"use client";
import React, { useEffect, useRef } from "react";
import { useRouter, usePathname } from "next/navigation";
import { useAuthStore } from "@/lib/authStore";

export default function AuthGuard({ children }: { children?: React.ReactNode }) {
  const router   = useRouter();
  const pathname = usePathname();
  const { isLoggedIn, updateActivity, checkSession } = useAuthStore();
  const intervalRef = useRef<any>(null);

  useEffect(() => {
    const events = ["mousedown","keydown","scroll","touchstart","click","pointermove"];
    const handler = () => updateActivity();
    events.forEach(e => window.addEventListener(e, handler, { passive: true }));

    // Check session every minute
    intervalRef.current = setInterval(() => {
      if (!checkSession()) {
        router.replace("/login?timeout=1");
      }
    }, 60000);

    return () => {
      events.forEach(e => window.removeEventListener(e, handler));
      clearInterval(intervalRef.current);
    };
  }, [updateActivity, checkSession, router]);

  useEffect(() => {
    if (!isLoggedIn && pathname !== "/login") {
      router.replace("/login");
    }
  }, [isLoggedIn, pathname, router]);

  if (!isLoggedIn && pathname !== "/login") return null;
  return <>{children}</>;
}
