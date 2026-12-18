"use server";
import { createClient } from "@/lib/supabase/server";
import { isPref } from "@/lib/theme";

export async function saveTheme(pref: string): Promise<{ error?: string }> {
  if (!isPref(pref)) return { error: "Tema inválido." };
  const sb = await createClient();
  const { data } = await sb.auth.getUser();
  if (!data.user) return {};
  const { error } = await sb.rpc("set_theme", { p_theme: pref });
  return error ? { error: "No se pudo guardar la preferencia." } : {};
}
