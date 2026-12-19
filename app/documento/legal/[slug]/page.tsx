import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { PdfViewer } from "@/components/PdfViewer";

export const metadata: Metadata = { title: "Documento legal (PDF)" };
export const dynamic = "force-dynamic";

export default async function Page({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ v?: string }> }) {
  const { slug } = await params;
  const { v } = await searchParams;
  const sb = await createClient();
  const { data: d } = await sb.from("legal_documents").select("id, slug, title, current_version_id").eq("slug", slug).maybeSingle();
  if (!d) notFound();
  const { data: ver } = await (v ? sb.from("legal_document_versions").select("version, label").eq("document_id", d.id).eq("version", Number(v)) : sb.from("legal_document_versions").select("version, label").eq("id", d.current_version_id ?? "00000000-0000-0000-0000-000000000000")).maybeSingle();
  if (!ver) notFound();
  const q = `?v=${ver.version}`;
  return (
    <div className="container-x max-w-4xl py-10">
      <Link href={`/legal/d/${d.slug}${q}`} className="text-sm text-muted hover:text-ink">← Ver como página</Link>
      <h1 className="mb-1 mt-2 text-2xl font-semibold">{d.title}</h1>
      <p className="mb-6 text-sm text-muted">Versión {ver.version} ({ver.label})</p>
      <PdfViewer src={`/api/documentos/legal/${d.slug}${q}`} downloadHref={`/api/documentos/legal/${d.slug}${q}&descargar=1`} filename={`ingeserve-${d.slug}-v${ver.version}.pdf`} />
    </div>
  );
}
