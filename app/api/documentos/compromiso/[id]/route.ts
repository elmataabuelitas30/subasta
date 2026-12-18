import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

// Entrega el PDF exacto que se guardó al aceptar (el mismo cuya huella SHA-256 está registrada). RLS limita el acceso a las partes y al personal autorizado.
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const sb = await createClient();
  const { data: u } = await sb.auth.getUser();
  if (!u.user) return NextResponse.json({ error: "Inicia sesión" }, { status: 401 });
  const { data: a } = await sb.from("order_acceptances").select("id, pdf_path, role, document:order_documents(version)").eq("id", id).maybeSingle();
  if (!a?.pdf_path) return NextResponse.json({ error: "Documento no encontrado" }, { status: 404 });
  const file = await sb.storage.from("order-documents").download(a.pdf_path);
  if (file.error || !file.data) return NextResponse.json({ error: "No se pudo leer el archivo" }, { status: 500 });
  const download = new URL(req.url).searchParams.get("descargar") === "1";
  const ver = (Array.isArray(a.document) ? a.document[0] : a.document)?.version;
  await sb.rpc("log_document_download", { p_kind: "compromiso", p_ref: a.id, p_version: String(ver ?? ""), p_action: download ? "download" : "view" });
  return new NextResponse(await file.data.arrayBuffer(), { headers: {
    "Content-Type": "application/pdf", "Cache-Control": "no-store",
    "Content-Disposition": `${download ? "attachment" : "inline"}; filename="compromiso-${a.role}-${a.id.slice(0, 8)}.pdf"`,
  } });
}
