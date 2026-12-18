"use server";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

export type Res = { error?: string; ok?: string } | undefined;
const clean = (m: string) => m.replace(/^.*?: /, "");
const s = (f: FormData, k: string) => String(f.get(k) ?? "").trim();

export async function requestSeller(_: unknown, f: FormData): Promise<Res> {
  if (s(f, "assets_info").length < 10) return { error: "Describe los activos que quieres comercializar (mínimo 10 caracteres)." };
  if (f.get("confirm") !== "on") return { error: "Confirma que la información es verídica." };
  const sb = await createClient();
  const { error } = await sb.rpc("request_seller", {
    p_legal_name: s(f, "legal_name"), p_doc_type: s(f, "doc_type"), p_doc_number: s(f, "doc_number"), p_phone: s(f, "phone"), p_email: s(f, "email"),
    p_company_info: s(f, "company_info"), p_assets_info: s(f, "assets_info"), p_message: s(f, "message"),
  });
  if (error) return { error: clean(error.message) };
  revalidatePath("/panel/solicitar-vendedor"); revalidatePath("/admin/vendedores");
  return { ok: "Solicitud enviada. Un administrador la revisará y te avisaremos por notificación." };
}

export async function updateSellerRequest(_: unknown, f: FormData): Promise<Res> {
  if (s(f, "assets_info").length < 10) return { error: "Describe los activos (mínimo 10 caracteres)." };
  const sb = await createClient();
  const { error } = await sb.rpc("update_seller_request", { p_id: s(f, "id"), p_company_info: s(f, "company_info"), p_assets_info: s(f, "assets_info"), p_message: s(f, "message") });
  if (error) return { error: clean(error.message) };
  revalidatePath("/panel/solicitar-vendedor"); revalidatePath("/admin/vendedores");
  return { ok: "Información enviada. La solicitud volvió a revisión." };
}

export async function reviewSeller(id: string, decision: string, note: string): Promise<Res> {
  const sb = await createClient();
  const { error } = await sb.rpc("review_seller", { p_id: id, p_decision: decision, p_note: note });
  if (error) return { error: clean(error.message) };
  revalidatePath("/admin/vendedores"); revalidatePath("/admin/usuarios");
  return { ok: "Decisión registrada y notificada al usuario." };
}
