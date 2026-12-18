import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { PdfViewer } from "@/components/PdfViewer";

export const metadata: Metadata = { title: "Compromiso de compraventa (PDF)" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const sb = await createClient();
  const { data: a } = await sb.from("order_acceptances").select("id, order_id, role, pdf_sha256").eq("id", id).maybeSingle();
  if (!a) notFound();
  return (
    <div className="container-x max-w-4xl py-10">
      <Link href={`/compromiso/${a.order_id}`} className="text-sm text-muted hover:text-ink">← Volver al compromiso</Link>
      <h1 className="mb-1 mt-2 text-2xl font-semibold">Compromiso formal de compraventa · {a.role === "buyer" ? "comprador" : "vendedor"}</h1>
      <p className="mb-1 break-all font-mono text-xs text-muted">SHA-256: {a.pdf_sha256}</p>
      <p className="mb-6 text-sm text-muted"><Link href={`/verificar/${a.id}`} className="font-medium text-brand underline">Verificación pública de esta aceptación</Link></p>
      <PdfViewer src={`/api/documentos/compromiso/${a.id}`} downloadHref={`/api/documentos/compromiso/${a.id}?descargar=1`} filename={`compromiso-${a.id.slice(0, 8)}.pdf`} />
    </div>
  );
}
