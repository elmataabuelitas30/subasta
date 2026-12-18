"use server";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export type FormState = { error?: string; ok?: string; values?: Record<string, string> } | undefined;

async function siteUrl() {
  if (process.env.NEXT_PUBLIC_SITE_URL) return process.env.NEXT_PUBLIC_SITE_URL.replace(/\/$/, "");
  const h = await headers();
  return h.get("origin") ?? `http://${h.get("host")}`;
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const safeNext = (n: string) => (n.startsWith("/") && !n.startsWith("//") ? n : "/panel");

function authError(msg: string) {
  const m = msg.toLowerCase();
  if (m.includes("invalid login")) return "Correo o contraseña incorrectos.";
  if (m.includes("not confirmed")) return "Aún no verificas tu correo. Revisa tu bandeja y abre el enlace de confirmación.";
  if (m.includes("already registered") || m.includes("already been registered")) return "Ya existe una cuenta con ese correo.";
  if (m.includes("rate limit") || m.includes("too many")) return "Demasiados intentos. Espera unos minutos e inténtalo de nuevo.";
  if (m.includes("password")) return "La contraseña no cumple los requisitos (mínimo 8 caracteres).";
  return "No pudimos completar la acción. Inténtalo de nuevo.";
}

export async function signUp(_: FormState, f: FormData): Promise<FormState> {
  const full_name = str(f, "full_name"), email = str(f, "email").toLowerCase();
  const password = String(f.get("password") ?? ""), confirm = String(f.get("confirm") ?? "");
  const phone = str(f, "phone"), city = str(f, "city");
  const values = { full_name, email, phone, city };
  if (full_name.length < 2) return { error: "Escribe tu nombre completo.", values };
  if (!EMAIL.test(email)) return { error: "Escribe un correo válido.", values };
  if (password.length < 8) return { error: "La contraseña debe tener al menos 8 caracteres.", values };
  if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) return { error: "Usa letras y números en la contraseña.", values };
  if (password !== confirm) return { error: "Las contraseñas no coinciden.", values };
  if (phone && !/^[0-9+\s()-]{7,20}$/.test(phone)) return { error: "El teléfono no es válido.", values };

  const sb = await createClient();
  const { data, error } = await sb.auth.signUp({
    email, password,
    options: { data: { full_name, phone, city }, emailRedirectTo: `${await siteUrl()}/auth/callback?next=/panel` },
  });
  if (error) return { error: authError(error.message), values };
  // Correo ya registrado (Supabase no lo revela): identities vacío.
  if (data.user && data.user.identities?.length === 0) return { error: "Ya existe una cuenta con ese correo.", values };
  if (data.session) redirect("/panel");
  return { ok: `Te enviamos un correo a ${email}. Ábrelo y confirma tu cuenta para poder ingresar.` };
}

export async function signIn(_: FormState, f: FormData): Promise<FormState> {
  const email = str(f, "email").toLowerCase(), password = String(f.get("password") ?? "");
  const values = { email };
  if (!EMAIL.test(email) || !password) return { error: "Escribe tu correo y contraseña.", values };
  const sb = await createClient();
  const { error } = await sb.auth.signInWithPassword({ email, password });
  if (error) return { error: authError(error.message), values };
  const { data: u } = await sb.auth.getUser();
  const { data: p } = await sb.from("profiles").select("suspended").eq("id", u.user!.id).single();
  if (p?.suspended) {
    await sb.auth.signOut();
    return { error: "Tu cuenta está suspendida. Contacta a soporte.", values };
  }
  redirect(safeNext(str(f, "next")));
}

export async function signOut() {
  const sb = await createClient();
  await sb.auth.signOut();
  redirect("/");
}

export async function forgotPassword(_: FormState, f: FormData): Promise<FormState> {
  const email = str(f, "email").toLowerCase();
  if (!EMAIL.test(email)) return { error: "Escribe un correo válido." };
  const sb = await createClient();
  await sb.auth.resetPasswordForEmail(email, { redirectTo: `${await siteUrl()}/auth/callback?next=/restablecer` });
  // Misma respuesta exista o no la cuenta (no revelamos qué correos están registrados).
  return { ok: "Si el correo existe, te enviamos un enlace para crear una nueva contraseña." };
}

export async function resetPassword(_: FormState, f: FormData): Promise<FormState> {
  const password = String(f.get("password") ?? ""), confirm = String(f.get("confirm") ?? "");
  if (password.length < 8 || !/[A-Za-z]/.test(password) || !/\d/.test(password)) return { error: "Mínimo 8 caracteres, con letras y números." };
  if (password !== confirm) return { error: "Las contraseñas no coinciden." };
  const sb = await createClient();
  const { data } = await sb.auth.getUser();
  if (!data.user) return { error: "El enlace expiró. Solicita uno nuevo desde “Olvidé mi contraseña”." };
  const { error } = await sb.auth.updateUser({ password });
  if (error) return { error: authError(error.message) };
  redirect("/panel");
}
