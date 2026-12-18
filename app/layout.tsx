import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { SetupNotice } from "@/components/SetupNotice";
import { CookieConsent } from "@/components/CookieConsent";

const inter = Inter({ variable: "--font-inter", subsets: ["latin"] });

export const metadata: Metadata = {
  title: { default: "Ingeserve S.A.S · Subastas online", template: "%s · Ingeserve S.A.S" },
  description: "Subastas online de maquinaria, vehículos de carga, generadores y equipos industriales, con activos verificados.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  const configured = !!process.env.NEXT_PUBLIC_SUPABASE_URL && !!process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  return (
    <html lang="es" className={`${inter.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col">
        {configured ? (
          <>
            <Navbar />
            <main className="flex-1">{children}</main>
            <Footer />
            <CookieConsent />
          </>
        ) : (
          <SetupNotice />
        )}
      </body>
    </html>
  );
}
