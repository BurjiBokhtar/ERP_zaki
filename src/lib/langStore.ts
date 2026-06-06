import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { Lang } from "./i18n";

interface LangState {
  lang: Lang;
  setLang: (l: Lang) => void;
}

export const useLangStore = create<LangState>()(
  persist(
    (set) => ({
      lang: "tj",
      setLang: (lang) => set({ lang }),
    }),
    { name: "burji-lang" }
  )
);
