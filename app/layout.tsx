import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { SetupNotice } from "@/components/SetupNotice";
import { CookieConsent } from "@/components/CookieConsent";
import { CompareBar } from "@/components/CompareControls";
import { ThemeScript } from "@/components/ThemeScript";
import { ThemeWatcher } from "@/components/ThemeControls";
import { createClient } from "@/lib/supabase/server";

const inter = Inter({ variable: "--font-inter", subsets: ["latin"] });

export const metadata: Metadata = {
  title: { default: "Ingeserve S.A.S · Subastas online", template: "%s · Ingeserve S.A.S" },
  description: "Subastas online de maquinaria, vehículos de carga, generadores y equipos industriales, con activos verificados.",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const configured = !!process.env.NEXT_PUBLIC_SUPABASE_URL && !!process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  let dbPref: string | null = null;
  if (configured) {
    const sb = await createClient();
    const { data } = await sb.auth.getUser();
    if (data.user) { const { data: p } = await sb.from("profiles").select("theme").eq("id", data.user.id).maybeSingle(); dbPref = (p as { theme?: string | null } | null)?.theme ?? null; }
  }
  return (
    <html lang="es" className={`${inter.variable} h-full antialiased`} suppressHydrationWarning>
      <head><ThemeScript dbPref={dbPref} /></head>
      <body className="flex min-h-full flex-col">
        <ThemeWatcher />
        {configured ? (
          <>
            <Navbar />
            <main className="flex-1">{children}</main>
            <Footer />
            <CookieConsent />
            <CompareBar />
          </>
        ) : (
          <SetupNotice />
        )}
      </body>
    </html>
  );
}
