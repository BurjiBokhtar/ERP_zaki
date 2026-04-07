import React from "react";
import type { Metadata } from "next";
import "./globals.css";
import AuthGuard from "@/components/layout/AuthGuard";
import DBProvider from "@/components/layout/DBProvider";

export const metadata: Metadata = {
  title: "Бурҷи Бохтар",
  description: "Низоми идоракунии ҶДММ «Бурҷи Бохтар»",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="tg">
      <body className="antialiased">
        <script src="https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js" defer></script>
        <DBProvider>
          <AuthGuard>
            {children}
          </AuthGuard>
        </DBProvider>
      </body>
    </html>
  );
}
