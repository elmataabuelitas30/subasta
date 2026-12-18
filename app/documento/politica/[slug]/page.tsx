import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "next/link";
import { legalDoc } from "@/lib/legalDocs";
import { PdfViewer } from "@/components/PdfViewer";

export const metadata: Metadata = { title: "Documento legal (PDF)" };

export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const d = legalDoc(slug);
  if (!d) notFound();
  return (
    <div className="container-x max-w-4xl py-10">
      <Link href={d.page} className="text-sm text-muted hover:text-ink">← Ver como página</Link>
      <h1 className="mb-1 mt-2 text-2xl font-semibold">{d.title}</h1>
      <p className="mb-6 text-sm text-muted">Versión {d.version} · borrador sujeto a revisión jurídica</p>
      <PdfViewer src={`/api/documentos/politica/${d.slug}`} downloadHref={`/api/documentos/politica/${d.slug}?descargar=1`} filename={`ingeserve-${d.slug}-${d.version}.pdf`} />
    </div>
  );
}
