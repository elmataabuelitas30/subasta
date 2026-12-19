import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { CookieSettingsButton } from "./CookieConsent";

export async function Footer() {
  const sb = await createClient();
  const { data } = await sb.from("company_public").select("*").maybeSingle();
  const c = data as { legal_name?: string; nit?: string; address?: string; city?: string; email?: string; phone?: string } | null;
  return (
    <footer className="mt-28 border-t border-line bg-surface">
      <div className="container-x grid gap-8 py-12 text-sm text-muted md:grid-cols-[1.3fr_1fr_1fr]">
        <div>
          <div className="font-semibold text-ink">{c?.legal_name ?? "Ingeserve S.A.S."}</div>
          {c?.nit && <div>NIT {c.nit}</div>}
          {(c?.address || c?.city) && <div>{[c.address, c.city].filter(Boolean).join(", ")}</div>}
          {c?.email && <div>{c.email}</div>}
          {c?.phone && <div>{c.phone}</div>}
        </div>
        <nav className="grid content-start gap-1.5" aria-label="Plataforma">
          <Link href="/subastas" className="hover:text-brand">Explorar</Link>
          <Link href="/vender" className="hover:text-brand">Vender</Link>
          <Link href="/panel" className="hover:text-brand">Mi panel</Link>
        </nav>
        <nav className="grid content-start gap-1.5" aria-label="Legal">
          <Link href="/legal" className="font-semibold hover:text-brand">Centro documental</Link>
          <Link href="/legal/condiciones" className="hover:text-brand">Condiciones de venta y pago</Link>
          <Link href="/legal/privacidad" className="hover:text-brand">Política de datos personales</Link>
          <Link href="/legal/cookies" className="hover:text-brand">Política de cookies</Link>
          <Link href="/panel/privacidad" className="hover:text-brand">Privacidad y datos personales</Link>
          <CookieSettingsButton className="text-left hover:text-brand" />
        </nav>
      </div>
    </footer>
  );
}
