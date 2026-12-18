"use client";
import { useEffect, useState, useTransition } from "react";
import { saveTheme } from "@/app/actions/theme";
import { applyTheme, readPref, resolve, savePref, THEME_EVENT, type ThemePref } from "@/lib/theme";

function usePref(): [ThemePref, (p: ThemePref) => void] {
  const [pref, setPref] = useState<ThemePref>("system");
  useEffect(() => {
    const sync = () => setPref(readPref());
    const t = setTimeout(sync, 0);
    window.addEventListener(THEME_EVENT, sync);
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const onSys = () => { if (readPref() === "system") applyTheme("system", false); };
    mq.addEventListener("change", onSys);
    return () => { clearTimeout(t); window.removeEventListener(THEME_EVENT, sync); mq.removeEventListener("change", onSys); };
  }, []);
  return [pref, setPref];
}

const persist = (p: ThemePref, loggedIn: boolean) => { savePref(p); if (loggedIn) void saveTheme(p); };

/** Botón rápido de la barra de navegación: alterna claro/oscuro sin recargar. Los iconos se alternan por CSS (sin desajuste de hidratación). */
export function ThemeToggle({ loggedIn }: { loggedIn: boolean }) {
  return (
    <button type="button" aria-label="Cambiar entre modo claro y oscuro" title="Cambiar tema"
      onClick={() => persist(resolve(readPref()) === "dark" ? "light" : "dark", loggedIn)}
      className="flex size-9 items-center justify-center rounded-md text-muted hover:bg-surface hover:text-ink">
      <svg viewBox="0 0 24 24" className="size-[18px] dark:hidden" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" /></svg>
      <svg viewBox="0 0 24 24" className="hidden size-[18px] dark:block" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></svg>
    </button>
  );
}

const OPTIONS: [ThemePref, string, string][] = [["system", "Automático (predeterminado)", "Sigue la configuración de tu dispositivo y cambia solo con ella."], ["light", "Modo claro", "Fondos blancos y textos oscuros."], ["dark", "Modo oscuro", "Fondos gris oscuro, cómodo de noche."]];

/** Sección «Apariencia» del perfil. */
export function AppearanceSettings({ loggedIn, saved }: { loggedIn: boolean; saved?: ThemePref | null }) {
  const [pref] = usePref();
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState("");
  const current = pref ?? saved ?? "system";
  return (
    <section className="card p-5">
      <h2 className="font-semibold">Apariencia</h2>
      <p className="mb-3 mt-1 text-sm text-muted">Elige cómo quieres ver INGESERVE. Si no eliges nada, se usa «Automático». Si eliges claro u oscuro, se respeta aunque tu dispositivo cambie. El cambio es inmediato y {loggedIn ? "se guarda en tu cuenta para tus próximos ingresos." : "se recuerda en este dispositivo."}</p>
      <div role="radiogroup" aria-label="Apariencia" className="grid gap-3 sm:grid-cols-3">
        {OPTIONS.map(([v, label, hint]) => (
          <label key={v} className={`cursor-pointer rounded-xl border p-4 text-sm transition ${current === v ? "border-brand bg-brand-soft" : "border-line hover:border-ink/30"}`}>
            <input type="radio" name="theme" value={v} className="sr-only" checked={current === v} disabled={pending}
              onChange={() => { savePref(v); if (loggedIn) start(async () => { const r = await saveTheme(v); setMsg(r.error ?? "Preferencia guardada."); }); else setMsg("Preferencia guardada en este dispositivo."); }} />
            <span className="block font-semibold">{label}</span><span className="mt-0.5 block text-xs text-muted">{hint}</span>
          </label>
        ))}
      </div>
      <p role="status" className="mt-3 min-h-5 text-sm text-muted">{msg}</p>
    </section>
  );
}

/** Mantiene el tema al día sin recargar: si la preferencia es «Automático» y el dispositivo cambia de claro a oscuro (o al revés), se actualiza al instante. */
export function ThemeWatcher() {
  useEffect(() => {
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const onSys = () => { if (readPref() === "system") applyTheme("system", true); };
    mq.addEventListener("change", onSys);
    return () => mq.removeEventListener("change", onSys);
  }, []);
  return null;
}
