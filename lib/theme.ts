// Sistema de temas (cliente). La preferencia es 'light' | 'dark' | 'system'.
// Invitados: se guarda solo en este dispositivo (localStorage). Usuarios con sesión: además en Supabase (profiles.theme).
export type ThemePref = "light" | "dark" | "system";
export const THEME_KEY = "ingeserve-theme";
export const THEME_EVENT = "ingeserve-theme-change";

export const isPref = (v: unknown): v is ThemePref => v === "light" || v === "dark" || v === "system";

export function readPref(): ThemePref {
  try { const v = localStorage.getItem(THEME_KEY); if (isPref(v)) return v; } catch {}
  return "system";
}
export function resolve(pref: ThemePref): "light" | "dark" {
  return pref === "system" ? (window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light") : pref;
}
/** Aplica el tema sin recargar la página. */
export function applyTheme(pref: ThemePref, animate = true) {
  const el = document.documentElement;
  if (animate && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) { el.classList.add("theme-anim"); setTimeout(() => el.classList.remove("theme-anim"), 300); }
  el.classList.toggle("dark", resolve(pref) === "dark");
  el.dataset.theme = pref;
}
export function savePref(pref: ThemePref) {
  try { localStorage.setItem(THEME_KEY, pref); } catch {}
  applyTheme(pref);
  window.dispatchEvent(new CustomEvent(THEME_EVENT, { detail: pref }));
}
