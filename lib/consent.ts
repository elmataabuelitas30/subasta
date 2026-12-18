// Consentimiento de cookies (cliente). La elección se guarda en una cookie propia necesaria («ing_consent») y,
// como evidencia, en la base de datos (tabla cookie_consents). Las categorías opcionales están APAGADAS hasta que el usuario las active.
import { COOKIES_VERSION, PRIVACY_VERSION } from "./legal";

export type Consent = { v: string; preferences: boolean; analytics: boolean; marketing: boolean; at: string };
export const CONSENT_COOKIE = "ing_consent";
export const SUBJECT_COOKIE = "ing_cid";
export const OPEN_EVENT = "open-cookie-settings";

export function readCookie(name: string): string | null {
  if (typeof document === "undefined") return null;
  const m = document.cookie.split("; ").find((c) => c.startsWith(name + "="));
  return m ? decodeURIComponent(m.slice(name.length + 1)) : null;
}
export function writeCookie(name: string, value: string, days: number) {
  const secure = location.protocol === "https:" ? "; Secure" : "";
  document.cookie = `${name}=${encodeURIComponent(value)}; Path=/; Max-Age=${days * 86400}; SameSite=Lax${secure}`;
}

/** Elección vigente, o null si no ha decidido (o la versión de la política cambió). Seguir navegando NO cuenta como aceptar. */
export function getConsent(): Consent | null {
  try {
    const raw = readCookie(CONSENT_COOKIE);
    if (!raw) return null;
    const c = JSON.parse(raw) as Consent;
    return c.v === COOKIES_VERSION ? c : null;
  } catch { return null; }
}
export function hasConsent(category: "preferences" | "analytics" | "marketing"): boolean {
  return getConsent()?.[category] === true;
}
export function subjectId(): string {
  let id = readCookie(SUBJECT_COOKIE);
  if (!id || !/^[0-9a-f-]{36}$/.test(id)) { id = crypto.randomUUID(); writeCookie(SUBJECT_COOKIE, id, 365); }
  return id;
}
export function saveLocal(c: Omit<Consent, "v" | "at">) {
  const full: Consent = { v: COOKIES_VERSION, at: new Date().toISOString(), ...c };
  writeCookie(CONSENT_COOKIE, JSON.stringify(full), 180);
  return full;
}
export const versions = { cookies: COOKIES_VERSION, privacy: PRIVACY_VERSION };
