"use server";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { parseBody } from "@/lib/legalCenter";

export type LcResult = { error?: string; ok?: string } | undefined;
const msg = (m: string) => (m.includes("administrador general") ? "Solo un administrador general puede gestionar documentos legales." : m.includes("duplicate") || m.includes("unique") ? "Ya existe un documento con ese identificador." : m.includes("no es válido") ? "El contenido no es válido." : m.includes("no tiene contenido") ? "El documento no tiene contenido." : "No se pudo completar la acción.");

export async function createLegalDocument(_: LcResult, f: FormData): Promise<LcResult> {
  const slug = String(f.get("slug") ?? "").trim().toLowerCase(), title = String(f.get("title") ?? "").trim();
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)) return { error: "El identificador solo admite minúsculas, números y guiones (ej. reglamento-subastas)." };
  if (title.length < 3) return { error: "Escribe el título del documento." };
  const sb = await createClient();
  const { data, error } = await sb.rpc("legal_create_document", {
    p_slug: slug, p_title: title, p_kind: String(f.get("kind") ?? "otro"), p_audience: String(f.get("audience") ?? "all"), p_requires: f.get("requires") === "on",
  });
  if (error) return { error: msg(error.message) };
  revalidatePath("/admin/legal");
  redirect(`/admin/legal/${data}`);
}

export async function saveLegalDraft(docId: string, _: LcResult, f: FormData): Promise<LcResult> {
  const title = String(f.get("title") ?? "").trim(), label = String(f.get("label") ?? "").trim();
  const body = parseBody(String(f.get("body") ?? ""));
  if (title.length < 3) return { error: "Escribe el título." };
  if (!body.length) return { error: "Escribe el contenido del documento." };
  const reviewer = String(f.get("reviewed_by") ?? "").trim(), on = String(f.get("reviewed_on") ?? "").trim();
  const sb = await createClient();
  const { error } = await sb.rpc("legal_save_draft", { p_doc: docId, p_title: title, p_label: label || "borrador", p_body: body, p_reviewed_by: reviewer || null, p_reviewed_on: on || null });
  if (error) return { error: msg(error.message) };
  revalidatePath(`/admin/legal/${docId}`);
  return { ok: "Borrador guardado. Aún no es público." };
}

/* eslint-disable @typescript-eslint/no-unused-vars */
export async function publishLegalVersion(docId: string, versionId: string, _: LcResult): Promise<LcResult> {
  const sb = await createClient();
  const { error } = await sb.rpc("legal_publish", { p_version: versionId });
  if (error) return { error: msg(error.message) };
  revalidatePath(`/admin/legal/${docId}`); revalidatePath("/legal", "layout");
  return { ok: "Versión publicada. Ya no puede modificarse; para cambiarla crea una nueva." };
}

export async function discardLegalDraft(docId: string, versionId: string, _: LcResult): Promise<LcResult> {
  const sb = await createClient();
  const { error } = await sb.rpc("legal_discard_draft", { p_version: versionId });
  if (error) return { error: msg(error.message) };
  revalidatePath(`/admin/legal/${docId}`);
  return { ok: "Borrador descartado." };
}

/* eslint-enable @typescript-eslint/no-unused-vars */

/** El usuario acepta la versión vigente (método: clic). Queda versión exacta, huella, fecha, IP y navegador. */
export async function acceptLegalVersion(versionId: string, slug: string, _: LcResult, f: FormData): Promise<LcResult> {
  if (f.get("accept") !== "on") return { error: "Marca la casilla para aceptar el documento." };
  const h = await headers();
  const ip = (h.get("x-forwarded-for") ?? "").split(",")[0].trim() || h.get("x-real-ip") || "";
  const sb = await createClient();
  const { error } = await sb.rpc("accept_legal_document", { p_version: versionId, p_ip: ip, p_ua: h.get("user-agent") ?? "" });
  if (error) return { error: error.message.includes("Inicia sesión") ? "Inicia sesión para aceptar el documento." : "No se pudo registrar la aceptación. Recarga la página: puede haber una versión nueva." };
  revalidatePath(`/legal/d/${slug}`); revalidatePath("/panel/aceptaciones");
  return { ok: "Aceptación registrada." };
}
