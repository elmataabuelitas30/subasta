import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { renderDocument, type Block } from "@/lib/pdfKit";
import type { LBlock } from "@/lib/legalCenter";

export async function GET(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const url = new URL(req.url);
  const vParam = url.searchParams.get("v");
  const sb = await createClient();
  const { data: doc } = await sb.from("legal_documents").select("id, slug, title, current_version_id").eq("slug", slug).maybeSingle();
  if (!doc) return NextResponse.json({ error: "Documento no encontrado" }, { status: 404 });
  let q = sb.from("legal_document_versions").select("*").eq("document_id", doc.id).in("status", ["published", "retired"]);
  q = vParam ? q.eq("version", Number(vParam)) : q.eq("id", doc.current_version_id ?? "00000000-0000-0000-0000-000000000000");
  const { data: ver } = await q.maybeSingle();
  if (!ver) return NextResponse.json({ error: "Versión no disponible" }, { status: 404 });
  const { data: company } = await sb.from("company_public").select("*").maybeSingle();
  const download = url.searchParams.get("descargar") === "1";
  const intact = ((await sb.rpc("legal_verify_version", { p_version: ver.id })).data as boolean | null) === true;
  const blocks: Block[] = [
    { t: "rows", rows: [
      ["Emisor", (company?.legal_name as string) || "[Pendiente: razón social]"], ["NIT", (company?.nit as string) || "[Pendiente: NIT]"],
      ["Versión", `${ver.version} (${ver.label})${ver.status === "retired" ? " — RETIRADA" : ""}`],
      ["Publicada", ver.published_at ? new Date(ver.published_at).toLocaleString("es-CO", { timeZone: "America/Bogota" }) : "—"],
      ["Huella SHA-256", ver.body_sha256 ?? "—"], ["Integridad", intact ? "Verificada" : "NO verificada"],
      ["Revisión jurídica", ver.reviewed_by ? `Declarada por ${ver.reviewed_by}${ver.reviewed_on ? ` (${ver.reviewed_on})` : ""}` : "Sin revisión jurídica registrada"],
    ] },
    { t: "gap", h: 6 },
    ...(ver.body as LBlock[]).map((b): Block => (b.t === "heading" ? { t: "heading", text: b.text } : b.t === "bullets" ? { t: "bullets", items: b.items } : { t: "p", text: b.text })),
  ];
  const pdf = await renderDocument({
    title: ver.title, docId: `legal-${doc.slug}-v${ver.version}`, version: `${ver.version} · ${ver.label}`, issuedAt: new Date(),
    note: ver.reviewed_by ? undefined : "BORRADOR: documento sin revisión jurídica registrada; no debe considerarse definitivo.", blocks,
  });
  await sb.rpc("log_document_download", { p_kind: "legal", p_ref: doc.slug, p_version: String(ver.version), p_action: download ? "download" : "view" });
  return new NextResponse(new Uint8Array(pdf), { headers: {
    "Content-Type": "application/pdf", "Cache-Control": "no-store",
    "Content-Disposition": `${download ? "attachment" : "inline"}; filename="ingeserve-${doc.slug}-v${ver.version}.pdf"`,
  } });
}
