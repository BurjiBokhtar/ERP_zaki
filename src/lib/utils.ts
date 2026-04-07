import React from "react";
import type { Currency } from "@/types";

export function numToWords(n: number): string {
  n = Math.round(n);
  if (n === 0) return "сифр";
  const ones = ["","як","ду","се","чор","панҷ","шаш","ҳафт","ҳашт","нӯҳ","даҳ","ёздаҳ","дувоздаҳ","сездаҳ","чордаҳ","понздаҳ","шонздаҳ","ҳабдаҳ","ҳаждаҳ","нӯздаҳ"];
  const tens = ["","","бист","си","чил","панҷоҳ","шаст","ҳафтод","ҳаштод","навад"];
  const hundreds = ["","сад","дусад","сесад","чорсад","панҷсад","шашсад","ҳафтсад","ҳаштсад","нӯҳсад"];
  function b1000(x: number): string {
    let r = "";
    const h = Math.floor(x / 100); const rem = x % 100;
    if (h) r += hundreds[h] + " ";
    if (rem < 20) r += ones[rem];
    else { r += tens[Math.floor(rem / 10)]; if (rem % 10) r += " у " + ones[rem % 10]; }
    return r.trim();
  }
  let res = "";
  const M = Math.floor(n / 1_000_000);
  const K = Math.floor((n % 1_000_000) / 1000);
  const R = n % 1000;
  if (M) res += b1000(M) + " миллион ";
  if (K) res += b1000(K) + " ҳазор ";
  if (R) res += b1000(R);
  return res.trim() + " сомонӣ";
}

export function fmtDate(d?: string | null): string {
  if (!d) return "—";
  try { return new Date(d).toLocaleDateString("ru", { day: "numeric", month: "long", year: "numeric" }); }
  catch { return d; }
}

export function fmtShort(d?: string | null): string {
  if (!d) return "—";
  try { return new Date(d).toLocaleDateString("ru", { day: "numeric", month: "short" }); }
  catch { return d ?? "—"; }
}

export function fmtMoney(n: number, cur: Currency = "TJS"): string {
  const sym: Record<Currency, string> = { TJS: " СМН", USD: " $", RUB: " ₽" };
  return n.toLocaleString("ru") + sym[cur];
}

export function convertToTJS(amount: number, from: Currency, usdRate: number, rubRate: number): number {
  if (from === "TJS") return amount;
  if (from === "USD") return Math.round(amount * usdRate);
  if (from === "RUB") return Math.round(amount * rubRate);
  return amount;
}

export function aptTotalPrice(area: number, pricePerSqm: number): number {
  return area * pricePerSqm;
}

export function stockStatus(current: number, min: number): "ok" | "warn" | "low" {
  const pct = min > 0 ? current / min : 1;
  if (pct < 0.3) return "low";
  if (pct < 0.8) return "warn";
  return "ok";
}

export function clsx(...classes: (string | undefined | false | null)[]): string {
  return classes.filter(Boolean).join(" ");
}

export function genId(): string {
  return Math.random().toString(36).slice(2) + Date.now().toString(36);
}

export function today(): string {
  return new Date().toISOString().slice(0, 10);
}

export function seededRng(seed: number) {
  let s = seed;
  return () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
}


// ── Input helper: fixes "0 doesn't clear" bug ──────────────
// Usage: <input {...numInputProps(value, onChange)} />
export function numInputProps(value: number, onChange: (v: number) => void) {
  return {
    type: "text" as const,
    inputMode: "numeric" as const,
    pattern: "[0-9]*\.?[0-9]*",
    value: value === 0 ? "" : String(value),
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => {
      const v = e.target.value;
      if (v === "" || v === "-") { onChange(0); return; }
      const n = parseFloat(v);
      if (!isNaN(n)) onChange(n);
    },
    placeholder: "0",
  };
}
