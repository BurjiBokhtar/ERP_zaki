"use client";
import React from "react";
import { useEffect } from "react";
import { useRouter, usePathname } from "next/navigation";
import { useAuthStore } from "@/lib/authStore";

export default function AuthGuard({ children }: { children?: React.ReactNode }) {
  const router    = useRouter();
  const pathname  = usePathname();
  const { isLoggedIn, updateActivity, checkSession } = useAuthStore();

  // Track user activity — reset session timer
  useEffect(() => {
    const events = ["mousedown","keydown","scroll","touchstart","click"];
    const handler = () => updateActivity();
    events.forEach(e => window.addEventListener(e, handler, { passive: true }));

    // Check session every 30 seconds
    const interval = setInterval(() => {
      if (!checkSession()) {
        router.push("/login?timeout=1");
      }
    }, 30000);

    return () => {
      events.forEach(e => window.removeEventListener(e, handler));
      clearInterval(interval);
    };
  }, [updateActivity, checkSession, router]);

  // Redirect to login if not authenticated
  useEffect(() => {
    if (!isLoggedIn && pathname !== "/login") {
      router.push("/login");
    }
  }, [isLoggedIn, pathname, router]);

  if (!isLoggedIn && pathname !== "/login") return null;
  return <>{children}</>;
}
