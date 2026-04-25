import React from "react";
import type { Metadata } from "next";
import "./globals.css";
import AuthGuard from "@/components/layout/AuthGuard";
import DBProvider from "@/components/layout/DBProvider";
import PWARegister from "@/components/layout/PWARegister";

export const metadata: Metadata = {
  title: "Бурҷи Бохтар",
  description: "Низоми идоракунии ҶДММ «Бурҷи Бохтар»",
  manifest: "/manifest.json",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="tg">
      <head>
        <script src="https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js" async></script>
        <meta name="theme-color" content="#1a1a1a"/>
        <meta name="apple-mobile-web-app-capable" content="yes"/>
        <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent"/>
        <meta name="apple-mobile-web-app-title" content="ББ Харҷ"/>
      </head>
      <body className="antialiased">
        <PWARegister/>
        <DBProvider>
          <AuthGuard>
            {children}
          </AuthGuard>
        </DBProvider>
      </body>
    </html>
  );
}
