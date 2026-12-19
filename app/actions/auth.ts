"use server";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { recordAccess } from "@/lib/accessLog";
import { ADULT_VERSION, DATA_AUTH_VERSION, DOC_TYPES, PRIVACY_VERSION, TERMS_VERSION } from "@/lib/legal";

export type FormState = { error?: string; ok?: string; values?: Record<string, string> } | undefined;

async function siteUrl() {
  if (process.env.NEXT_PUBLIC_SITE_URL) return process.env.NEXT_PUBLIC_SITE_URL.replace(/\/$/, "");
  const h = await headers();
  return h.get("origin") ?? `http://${h.get("host")}`;
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const safeNext = (n: string) => (/^\/(?![\/\\])[^\r\n]*$/.test(n) ? n : "/panel");

function authError(msg: string) {
  const m = msg.toLowerCase();
  if (m.includes("invalid login")) return "Correo o contraseña incorrectos.";
  if (m.includes("not confirmed")) return "Aún no verificas tu correo. Revisa tu bandeja y abre el enlace de confirmación.";
  if (m.includes("already registered") || m.includes("already been registered")) return "Ya existe una cuenta con ese correo.";
  if (m.includes("rate limit") || m.includes("too many")) return "Demasiados intentos. Espera unos minutos e inténtalo de nuevo.";
  if (m.includes("same password") || m.includes("different from the old")) return "La nueva contraseña debe ser distinta de la anterior.";
  if (m.includes("weak") || m.includes("pwned") || m.includes("easy to guess")) return "Esa contraseña es muy común o insegura. Elige otra.";
  if (m.includes("password")) return "La contraseña no cumple los requisitos (mínimo 8 caracteres).";
  return "No pudimos completar la acción. Inténtalo de nuevo.";
}

export async function signUp(_: FormState, f: FormData): Promise<FormState> {
  const person_type = str(f, "person_type") === "juridica" ? "juridica" : "natural";
  const company_name = str(f, "company_name"), nit = str(f, "nit").replace(/[\s.]/g, "");
  const full_name = str(f, "full_name"), email = str(f, "email").toLowerCase();
  const document_type = str(f, "document_type"), document_number = str(f, "document_number").replace(/[\s.]/g, "");
  const phone = str(f, "phone"), city = str(f, "city"), address = str(f, "address");
  const password = String(f.get("password") ?? ""), confirm = String(f.get("confirm") ?? "");
  const wants_to_sell = f.get("wants_to_sell") === "on";
  const values = { person_type, company_name, nit, full_name, email, document_type, document_number, phone, city, address, wants_to_sell: wants_to_sell ? "on" : "", };

  if (person_type === "juridica") {
    if (company_name.length < 2) return { error: "Escribe la razón social.", values };
    if (!/^\d{6,10}-?\d?$/.test(nit)) return { error: "El NIT no es válido (ej. 900123456-1).", values };
  }
  if (full_name.length < 2) return { error: person_type === "juridica" ? "Escribe el nombre del representante legal." : "Escribe tu nombre completo.", values };
  if (!(document_type in DOC_TYPES)) return { error: person_type === "juridica" ? "Elige el tipo de documento del representante." : "Elige tu tipo de documento.", values };
  if (!/^[A-Za-z0-9]{4,20}$/.test(document_number)) return { error: "El número de documento no es válido.", values };
  if (!EMAIL.test(email)) return { error: "Escribe un correo válido.", values };
  if (!/^[0-9+\s()-]{7,20}$/.test(phone)) return { error: "Escribe un teléfono válido.", values };
  if (address.length < 5) return { error: "Escribe la dirección.", values };
  if (city.length < 2) return { error: "Escribe la ciudad.", values };
  if (password.length < 8) return { error: "La contraseña debe tener al menos 8 caracteres.", values };
  if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) return { error: "Usa letras y números en la contraseña.", values };
  if (password !== confirm) return { error: "Las contraseñas no coinciden.", values };
  if (f.get("accept_terms") !== "on") return { error: "Debes aceptar los términos y condiciones para registrarte.", values };
  if (f.get("accept_data_auth") !== "on") return { error: "Debes autorizar el tratamiento de tus datos personales para crear la cuenta.", values };
  if (f.get("accept_adult") !== "on") return { error: "Debes declarar que eres mayor de edad y tienes capacidad legal para contratar.", values };
  const marketing_comms = f.get("marketing_comms") === "on", marketing_ads = f.get("marketing_ads") === "on"; // opcionales: solo si las marcó

  const h = await headers();
  const ip = (h.get("x-forwarded-for") ?? "").split(",")[0].trim() || h.get("x-real-ip") || "";
  const sb = await createClient();
  const { data, error } = await sb.auth.signUp({
    email, password,
    options: {
      data: {
        person_type, company_name, nit, full_name, document_type, document_number, phone, city, address, wants_to_sell,
        terms_version: TERMS_VERSION, privacy_version: PRIVACY_VERSION, data_auth_version: DATA_AUTH_VERSION, adult_declaration: true, adult_version: ADULT_VERSION, marketing_comms, marketing_ads, consent_ip: ip, consent_ua: h.get("user-agent") ?? "",
      },
      emailRedirectTo: `${await siteUrl()}/auth/callback?next=/panel/verificacion`,
    },
  });
  if (error) {
    if (error.message.toLowerCase().includes("database error"))
      return { error: "No pudimos crear la cuenta. Verifica que el documento o el NIT no estén ya registrados.", values };
    return { error: authError(error.message), values };
  }
  // Correo ya registrado (Supabase no lo revela): identities vacío.
  if (data.user && data.user.identities?.length === 0) return { error: "Ya existe una cuenta con ese correo.", values };
  if (data.session) redirect("/panel/verificacion");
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
  await recordAccess("login");
  redirect(safeNext(str(f, "next")));
}

export async function signOut() {
  const sb = await createClient();
  await recordAccess("logout");
  await sb.auth.signOut();
  redirect("/");
}

export async function forgotPassword(_: FormState, f: FormData): Promise<FormState> {
  const email = str(f, "email").toLowerCase();
  if (!EMAIL.test(email)) return { error: "Escribe un correo válido." };
  const sb = await createClient();
  const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: `${await siteUrl()}/auth/callback?next=/restablecer` });
  if (error) {
    const m = `${error.message} ${error.code ?? ""}`.toLowerCase();
    if (m.includes("rate") || error.status === 429) return { error: "Se enviaron demasiados correos. Espera unos minutos e inténtalo de nuevo." };
    return { error: "No pudimos enviar el correo en este momento. Inténtalo más tarde o escribe a soporte." };
  }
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
  await sb.auth.signOut(); // la sesión de recuperación se cierra: entra con la contraseña nueva
  redirect("/login?ok=clave");
}
