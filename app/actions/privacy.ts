"use server";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { DATA_AUTH_VERSION, DATA_REQUEST_KIND } from "@/lib/legal";

export type Res = { error?: string; ok?: string } | undefined;
const clean = (m: string) => m.replace(/^.*?: /, "");

export async function setOptionalConsent(kind: "comunicaciones_comerciales" | "publicidad", granted: boolean): Promise<Res> {
  const sb = await createClient();
  const { error } = await sb.rpc("set_optional_consent", { p_kind: kind, p_granted: granted, p_version: DATA_AUTH_VERSION });
  if (error) return { error: clean(error.message) };
  revalidatePath("/panel/privacidad");
  return { ok: granted ? "Autorización otorgada." : "Autorización retirada." };
}

export async function createDataRequest(kind: string, details: string): Promise<Res> {
  if (!(kind in DATA_REQUEST_KIND)) return { error: "Elige el tipo de solicitud." };
  if (details.trim().length < 5) return { error: "Describe tu solicitud (mínimo 5 caracteres)." };
  const sb = await createClient();
  const { error } = await sb.rpc("create_data_request", { p_kind: kind, p_details: details });
  if (error) return { error: clean(error.message) };
  revalidatePath("/panel/privacidad"); revalidatePath("/admin/privacidad");
  return { ok: "Solicitud radicada. Te responderemos por este mismo medio y te avisaremos por notificación." };
}

export async function resolveDataRequest(id: string, status: string, response: string): Promise<Res> {
  const sb = await createClient();
  const { error } = await sb.rpc("resolve_data_request", { p_id: id, p_status: status, p_response: response });
  if (error) return { error: clean(error.message) };
  revalidatePath("/admin/privacidad"); revalidatePath("/panel/privacidad");
  return { ok: "Respuesta registrada." };
}

export async function setAiPersonalization(granted: boolean): Promise<Res> {
  const sb = await createClient();
  const { error } = await sb.rpc("set_ai_personalization", { p_granted: granted, p_version: DATA_AUTH_VERSION });
  if (error) return { error: clean(error.message) };
  revalidatePath("/panel/privacidad"); revalidatePath("/");
  return { ok: granted ? "Personalización activada." : "Personalización desactivada y perfil aprendido eliminado." };
}
export async function clearAiProfile(): Promise<Res> {
  const sb = await createClient();
  const { error } = await sb.rpc("clear_ai_profile");
  if (error) return { error: clean(error.message) };
  revalidatePath("/panel/privacidad");
  return { ok: "Perfil de preferencias eliminado." };
}
export async function setAiAlerts(on: boolean): Promise<Res> {
  const sb = await createClient();
  const { error } = await sb.rpc("set_ai_alerts", { p_on: on });
  if (error) return { error: clean(error.message) };
  revalidatePath("/panel/privacidad");
  return { ok: on ? "Alertas inteligentes activadas." : "Alertas inteligentes desactivadas." };
}
