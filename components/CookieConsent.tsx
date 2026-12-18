"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { getConsent, OPEN_EVENT, saveLocal, subjectId, versions, type Consent } from "@/lib/consent";

type Cat = "preferences" | "analytics" | "marketing";
const CATS: { key: "necessary" | Cat; title: string; desc: string }[] = [
  { key: "necessary", title: "Necesarias", desc: "Inicio de sesión, seguridad y funcionamiento de la plataforma (incluye recordar esta misma elección). Siempre activas." },
  { key: "preferences", title: "Preferencias", desc: "Recuerdan idioma y configuración del usuario." },
  { key: "analytics", title: "Analíticas", desc: "Miden el uso y el rendimiento de la página." },
  { key: "marketing", title: "Marketing", desc: "Publicidad y seguimiento comercial." },
];

/** Registra la elección en la base de datos (evidencia con fecha, categorías y versiones). */
export async function persistConsent(c: Pick<Consent, Cat>, action: "accept_all" | "reject_optional" | "custom" | "withdraw") {
  const { error } = await createClient().rpc("record_cookie_consent", {
    p_subject: subjectId(), p_preferences: c.preferences, p_analytics: c.analytics, p_marketing: c.marketing,
    p_action: action, p_cookie_version: versions.cookies, p_privacy_version: versions.privacy,
  });
  return !error;
}

export function CookieConsent() {
  const [ready, setReady] = useState(false);
  const [open, setOpen] = useState(false);       // aviso visible
  const [config, setConfig] = useState(false);   // panel por categorías
  const [sel, setSel] = useState<Record<Cat, boolean>>({ preferences: false, analytics: false, marketing: false }); // nunca premarcadas
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const c = getConsent();
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setReady(true); setOpen(!c);
    if (c) setSel({ preferences: c.preferences, analytics: c.analytics, marketing: c.marketing });
    // Si el usuario ya inició sesión, el historial de este navegador pasa a su cuenta.
    if (c && !sessionStorage.getItem("cookie-linked")) {
      sessionStorage.setItem("cookie-linked", "1");
      void createClient().rpc("link_cookie_consents", { p_subject: subjectId() });
    }
    const show = () => { const cur = getConsent(); if (cur) setSel({ preferences: cur.preferences, analytics: cur.analytics, marketing: cur.marketing }); setConfig(true); setOpen(true); };
    window.addEventListener(OPEN_EVENT, show);
    return () => window.removeEventListener(OPEN_EVENT, show);
  }, []);

  const choose = useCallback(async (c: Record<Cat, boolean>, action: "accept_all" | "reject_optional" | "custom") => {
    setSaving(true);
    saveLocal(c);
    await persistConsent(c, action);
    setSaving(false); setOpen(false); setConfig(false);
  }, []);

  if (!ready || !open) return null;
  return (
    <div role="dialog" aria-modal="false" aria-labelledby="ck-title" className="fixed inset-x-3 bottom-3 z-50 mx-auto max-w-2xl rounded-xl border border-line bg-white p-5 shadow-[0_12px_40px_rgba(15,23,42,.18)] sm:bottom-5">
      <h2 id="ck-title" className="font-semibold">Tu privacidad en Ingeserve</h2>
      <p className="mt-1 text-sm leading-relaxed text-muted">
        Usamos cookies necesarias para que la plataforma funcione. Las demás (preferencias, analíticas y marketing) están desactivadas y solo se activan si tú lo autorizas. Puedes cambiar tu decisión cuando quieras. Más información en la{" "}
        <Link href="/legal/cookies" className="font-medium text-brand underline">política de cookies</Link> y la{" "}
        <Link href="/legal/privacidad" className="font-medium text-brand underline">política de datos personales</Link>.
      </p>
      {config && (
        <ul className="mt-4 grid gap-3 border-t border-line pt-4">
          {CATS.map((c) => (
            <li key={c.key} className="flex items-start justify-between gap-4">
              <div><p className="text-sm font-medium">{c.title}</p><p className="text-xs text-muted">{c.desc}</p></div>
              {c.key === "necessary"
                ? <span className="shrink-0 rounded-full bg-surface px-2.5 py-1 text-xs font-medium text-muted">Siempre activas</span>
                : (
                  <label className="relative inline-flex shrink-0 cursor-pointer items-center">
                    <input type="checkbox" className="peer sr-only" checked={sel[c.key]} onChange={(e) => setSel({ ...sel, [c.key]: e.target.checked })} aria-label={c.title} />
                    <span className="h-6 w-11 rounded-full bg-line transition peer-checked:bg-ink peer-focus-visible:ring-2 peer-focus-visible:ring-brand/40" />
                    <span className="absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-white shadow transition peer-checked:translate-x-5" />
                  </label>
                )}
            </li>
          ))}
        </ul>
      )}
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <button className="btn-primary" disabled={saving} onClick={() => choose({ preferences: true, analytics: true, marketing: true }, "accept_all")}>Aceptar todas</button>
        <button className="btn-ghost" disabled={saving} onClick={() => choose({ preferences: false, analytics: false, marketing: false }, "reject_optional")}>Rechazar opcionales</button>
        {config
          ? <button className="btn-ghost" disabled={saving} onClick={() => choose(sel, "custom")}>Guardar mi selección</button>
          : <button className="btn-ghost" onClick={() => setConfig(true)}>Configurar cookies</button>}
      </div>
    </div>
  );
}

export function CookieSettingsButton({ className = "" }: { className?: string }) {
  return <button type="button" className={className} onClick={() => window.dispatchEvent(new Event(OPEN_EVENT))}>Preferencias de cookies</button>;
}
