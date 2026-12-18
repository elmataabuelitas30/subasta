import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { legalDoc } from "@/lib/legalDocs";
import { renderDocument } from "@/lib/pdfKit";

export async function GET(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const d = legalDoc(slug);
  if (!d) return NextResponse.json({ error: "Documento no encontrado" }, { status: 404 });
  const sb = await createClient();
  const { data: company } = await sb.from("company_public").select("*").maybeSingle();
  const download = new URL(req.url).searchParams.get("descargar") === "1";
  const pdf = await renderDocument({ title: d.title, docId: `politica-${d.slug}-${d.version}`, version: d.version, issuedAt: new Date(), note: d.note, blocks: d.build(company ?? {}) });
  await sb.rpc("log_document_download", { p_kind: "politica", p_ref: d.slug, p_version: d.version, p_action: download ? "download" : "view" });
  return new NextResponse(new Uint8Array(pdf), { headers: {
    "Content-Type": "application/pdf", "Cache-Control": "no-store",
    "Content-Disposition": `${download ? "attachment" : "inline"}; filename="ingeserve-${d.slug}-${d.version}.pdf"`,
  } });
}
