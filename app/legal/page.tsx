import type { Metadata } from "next";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { DraftNotice } from "@/components/LegalDraft";
import { AUDIENCE_LABEL, KIND_LABEL, type LegalDocRow } from "@/lib/legalCenter";

export const metadata: Metadata = { title: "Centro documental" };
export const dynamic = "force-dynamic";

const STATIC: { href: string; title: string; note: string }[] = [
  { href: "/legal/privacidad", title: "Política de tratamiento de datos personales", note: "Ley 1581 de 2012 · borrador" },
  { href: "/legal/cookies", title: "Política de cookies", note: "Borrador" },
  { href: "/legal/condiciones", title: "Condiciones generales de venta y pago", note: "Borrador · configurable por el administrador" },
];

export default async function Page() {
  const sb = await createClient();
  const { data } = await sb.from("legal_documents").select("id, slug, title, kind, audience, requires_acceptance, current_version_id").not("current_version_id", "is", null).order("title");
  const docs = (data as LegalDocRow[] | null) ?? [];
  return (
    <div className="container-x max-w-3xl py-12">
      <h1 className="text-3xl font-semibold">Centro documental</h1>
      <p className="mb-6 mt-1 text-muted">Documentos legales de INGESERVE S.A.S., con su versión y su historial.</p>
      <DraftNotice />
      <ul className="grid gap-3">
        {docs.map((d) => (
          <li key={d.id}><Link href={`/legal/d/${d.slug}`} className="card block p-4 hover:border-brand">
            <span className="font-semibold">{d.title}</span>
            <span className="mt-1 block text-sm text-muted">{KIND_LABEL[d.kind] ?? d.kind} · {AUDIENCE_LABEL[d.audience]}{d.requires_acceptance ? " · requiere aceptación" : ""}</span>
          </Link></li>
        ))}
        {STATIC.map((d) => (
          <li key={d.href}><Link href={d.href} className="card block p-4 hover:border-brand"><span className="font-semibold">{d.title}</span><span className="mt-1 block text-sm text-muted">{d.note}</span></Link></li>
        ))}
      </ul>
      <p className="mt-8 text-sm text-muted">¿Un reclamo o una solicitud sobre tus datos? Desde tu cuenta, en <Link href="/panel/privacidad" className="font-semibold text-brand hover:underline">Privacidad y datos personales</Link>. Tus aceptaciones: <Link href="/panel/aceptaciones" className="font-semibold text-brand hover:underline">Mis aceptaciones</Link>.</p>
    </div>
  );
}
