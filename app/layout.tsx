import type { Metadata } from "next";
import { Geist } from "next/font/google";
import "./globals.css";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { SetupNotice } from "@/components/SetupNotice";

const geist = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });

export const metadata: Metadata = {
  title: { default: "Ingeserve S.A.S · Subastas online", template: "%s · Ingeserve S.A.S" },
  description: "Compra, vende y puja en subastas online de tecnología, vehículos, coleccionables, maquinaria y más.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  const configured = !!process.env.NEXT_PUBLIC_SUPABASE_URL && !!process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  return (
    <html lang="es" className={`${geist.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col">
        {configured ? (
          <>
            <Navbar />
            <main className="flex-1">{children}</main>
            <Footer />
          </>
        ) : (
          <SetupNotice />
        )}
      </body>
    </html>
  );
}
