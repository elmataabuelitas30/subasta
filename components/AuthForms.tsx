"use client";
import Link from "next/link";
import { useActionState, useEffect, useState } from "react";
import { useFormDraft } from "@/lib/useFormDraft";
import { signIn, signUp, forgotPassword, resetPassword, type FormState } from "@/app/actions/auth";
import { ADULT_TEXT, DOC_TYPES } from "@/lib/legal";

function Msg({ s }: { s: FormState }) {
  if (!s) return null;
  return s.error
    ? <p role="alert" className="rounded-lg bg-red-50 px-3.5 py-2.5 text-sm font-medium text-hot">{s.error}</p>
    : s.ok ? <p role="status" className="rounded-lg bg-green-50 px-3.5 py-2.5 text-sm font-medium text-ok">{s.ok}</p> : null;
}
function Submit({ pending, children }: { pending: boolean; children: React.ReactNode }) {
  return <button className="btn-primary w-full" disabled={pending} type="submit">{pending ? "Un momento…" : children}</button>;
}
function F({ id, label, ...p }: { id: string; label: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  return <div><label className="label" htmlFor={id}>{label}</label><input id={id} name={id} className="field" {...p} /></div>;
}

/** Puntúa la contraseña (0–4) con los mismos requisitos que valida el servidor: 8+ caracteres, letras y números. */
function strengthOf(v: string) {
  const checks = { len: v.length >= 8, letters: /[A-Za-z]/.test(v), digits: /\d/.test(v) };
  let score = 0;
  if (checks.len) score++;
  if (checks.letters && checks.digits) score++;
  if (v.length >= 12) score++;
  if (/[^A-Za-z0-9]/.test(v) && /[A-Z]/.test(v) && /[a-z]/.test(v)) score++;
  return { score: v ? score : 0, checks };
}
function Meter({ value }: { value: string }) {
  const { score, checks } = strengthOf(value);
  const label = ["", "Débil", "Aceptable", "Buena", "Muy segura"][score];
  const tone = ["bg-line", "bg-red-500", "bg-amber-500", "bg-lime-500", "bg-green-600"][score];
  const rule = (ok: boolean, t: string) => <li className={ok ? "text-ok" : "text-muted"}>{ok ? "✓" : "○"} {t}</li>;
  return (
    <div aria-live="polite" className="mt-2">
      <div className="flex gap-1" aria-hidden>{[1, 2, 3, 4].map((i) => <span key={i} className={`h-1.5 flex-1 rounded-full ${i <= score ? tone : "bg-line"}`} />)}</div>
      <p className="mt-1 text-xs font-medium">{value ? `Seguridad: ${label}` : "Usa 8 o más caracteres, con letras y números."}</p>
      {value && <ul className="mt-1 grid gap-0.5 text-xs"><>{rule(checks.len, "8 caracteres o más")}{rule(checks.letters, "Al menos una letra")}{rule(checks.digits, "Al menos un número")}</></ul>}
    </div>
  );
}

function P({ id, label, meter, ...p }: { id: string; label: string; meter?: boolean } & React.InputHTMLAttributes<HTMLInputElement>) {
  const [show, setShow] = useState(false);
  const [val, setVal] = useState("");
  return (
    <div>
      <label className="label" htmlFor={id}>{label}</label>
      <div className="relative">
        <input id={id} name={id} className="field pr-24" {...p} onChange={(e) => { setVal(e.target.value); p.onChange?.(e); }} type={show ? "text" : "password"} />
        <button type="button" onClick={() => setShow(!show)} aria-pressed={show} aria-label={show ? "Ocultar contraseña" : "Mostrar contraseña"}
          className="absolute inset-y-0 right-0 px-4 text-sm font-semibold text-brand hover:underline">{show ? "Ocultar" : "Mostrar"}</button>
      </div>
      {meter && <Meter value={val} />}
    </div>
  );
}

export function LoginForm({ next }: { next?: string }) {
  const [s, action, pending] = useActionState(signIn, undefined);
  return (
    <form action={action} className="grid gap-4">
      <input type="hidden" name="next" value={next ?? ""} />
      <F id="email" label="Correo electrónico" type="email" autoComplete="email" required defaultValue={s?.values?.email} />
      <P id="password" label="Contraseña" autoComplete="current-password" required />
      <Msg s={s} />
      <Submit pending={pending}>Ingresar</Submit>
      <Link href="/recuperar" className="text-center text-sm font-semibold text-brand hover:underline">Olvidé mi contraseña</Link>
    </form>
  );
}

type CompanyInfo = { legal_name?: string | null; nit?: string | null; address?: string | null; city?: string | null; email?: string | null; phone?: string | null };
const PEND = (v: string | null | undefined, l: string) => v ? v : <span className="rounded bg-amber-50 px-1 text-amber-900">[Pendiente: {l}]</span>;

function DataAuthorization({ c }: { c: CompanyInfo }) {
  return (
    <section aria-labelledby="da-title" className="grid gap-3 rounded-lg border border-line p-4 text-sm">
      <h2 id="da-title" className="font-semibold">Autorización para el tratamiento de datos personales</h2>
      <div className="max-h-52 overflow-y-auto rounded-md bg-surface p-3 text-xs leading-relaxed text-muted" tabIndex={0} role="region" aria-label="Texto de la autorización">
        <p><strong className="text-ink">Responsable:</strong> {PEND(c.legal_name, "razón social")}, NIT {PEND(c.nit, "NIT")}, {PEND(c.address, "dirección")}. Contacto: {PEND(c.email, "correo")} · {PEND(c.phone, "teléfono")}. <em>Datos sujetos a completar y verificar por la empresa.</em></p>
        <p className="mt-2"><strong className="text-ink">Datos que recolectamos:</strong> identificación (nombre, tipo y número de documento, NIT), contacto (correo, teléfono, dirección, ciudad), documentos de verificación, actividad en la plataforma y datos técnicos (IP y navegador).</p>
        <p className="mt-2"><strong className="text-ink">Finalidades necesarias:</strong> crear y administrar tu cuenta, verificar tu identidad, operar subastas y compraventas, prevenir fraude, cumplir obligaciones legales y enviarte comunicaciones de servicio.</p>
        <p className="mt-2"><strong className="text-ink">Tus derechos:</strong> conocer, actualizar, rectificar y suprimir tus datos cuando proceda; pedir prueba de esta autorización; ser informado del uso de tus datos; revocar la autorización; y presentar quejas ante la Superintendencia de Industria y Comercio.</p>
        <p className="mt-2"><strong className="text-ink">Cómo ejercerlos:</strong> desde tu cuenta, en «Privacidad y datos personales», o por el canal de contacto indicado arriba. Cada solicitud queda registrada.</p>
        <p className="mt-2">Política completa: <Link href="/legal/privacidad" target="_blank" className="font-semibold text-brand underline">política de tratamiento de datos personales</Link>. Borrador sujeto a revisión jurídica.</p>
      </div>
      <label className="flex items-start gap-2.5"><input type="checkbox" name="accept_data_auth" required defaultChecked={false} className="mt-1 size-4 accent-brand-btn" />
        <span><strong>Obligatoria.</strong> He leído la política de tratamiento de datos personales y autorizo el tratamiento necesario para crear y administrar mi cuenta.</span></label>
      <div className="grid gap-2 border-t border-line pt-3">
        <p className="text-xs font-medium text-muted">Opcionales — independientes y voluntarias; no afectan tu registro.</p>
        <label className="flex items-start gap-2.5"><input type="checkbox" name="marketing_comms" defaultChecked={false} className="mt-1 size-4 accent-brand-btn" /><span>Quiero recibir comunicaciones comerciales de INGESERVE S.A.S.</span></label>
        <label className="flex items-start gap-2.5"><input type="checkbox" name="marketing_ads" defaultChecked={false} className="mt-1 size-4 accent-brand-btn" /><span>Autorizo el uso de mis datos para publicidad y ofertas personalizadas.</span></label>
      </div>
    </section>
  );
}

export function RegisterForm({ company = {} }: { company?: CompanyInfo }) {
  const [s, action, pending] = useActionState(signUp, undefined);
  const [formEl, setFormEl] = useState<HTMLFormElement | null>(null);
  const draft = useFormDraft("registro", formEl);
  useEffect(() => { if (s?.error) draft.restoreOnError(); if (s?.ok) draft.clear(); }, [s]); // eslint-disable-line react-hooks/exhaustive-deps
  const [type, setType] = useState<"natural" | "juridica">(s?.values?.person_type === "juridica" ? "juridica" : "natural");
  if (s?.ok) return <Msg s={s} />;
  const v = s?.values;
  const j = type === "juridica";
  return (
    <form ref={setFormEl} action={action} onSubmit={draft.onSubmit} className="grid gap-4">
      {draft.restored && (
        <p role="status" className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-brand-soft px-3.5 py-2.5 text-sm text-brand">
          <span>Recuperamos lo que habías escrito (sin contraseña ni documentos).</span>
          <button type="button" onClick={draft.discard} className="font-semibold underline">Descartar y empezar de nuevo</button>
        </p>
      )}
      <fieldset className="grid grid-cols-2 gap-2">
        <legend className="label">Tipo de cuenta</legend>
        {([["natural", "Persona natural"], ["juridica", "Empresa (persona jurídica)"]] as const).map(([val, lbl]) => (
          <label key={val} className={`flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border px-3.5 text-sm font-semibold ${type === val ? "border-brand bg-brand-soft text-brand" : "border-line"}`}>
            <input type="radio" name="person_type" value={val} checked={type === val} onChange={() => setType(val)} className="accent-brand-btn" />{lbl}
          </label>
        ))}
      </fieldset>
      {j && (
        <div className="grid gap-4 sm:grid-cols-2">
          <F id="company_name" label="Razón social" required defaultValue={v?.company_name} />
          <F id="nit" label="NIT" required placeholder="900123456-1" defaultValue={v?.nit} />
        </div>
      )}
      <F id="full_name" label={j ? "Representante legal (nombre completo)" : "Nombre completo"} autoComplete="name" required minLength={2} defaultValue={v?.full_name} />
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor="document_type">{j ? "Tipo de documento del representante" : "Tipo de documento"}</label>
          <select id="document_type" name="document_type" className="field" required defaultValue={v?.document_type ?? ""}>
            <option value="" disabled>Elige…</option>
            {Object.entries(DOC_TYPES).map(([k, n]) => <option key={k} value={k}>{n}</option>)}
          </select>
        </div>
        <F id="document_number" label={j ? "Número de documento del representante" : "Número de documento"} required defaultValue={v?.document_number} />
      </div>
      <F id="email" label={j ? "Correo corporativo" : "Correo electrónico"} type="email" autoComplete="email" required defaultValue={v?.email} />
      <div className="grid gap-4 sm:grid-cols-2">
        <F id="phone" label="Teléfono" type="tel" autoComplete="tel" required defaultValue={v?.phone} />
        <F id="city" label="Ciudad" autoComplete="address-level2" required defaultValue={v?.city} />
      </div>
      <F id="address" label={j ? "Dirección comercial" : "Dirección"} autoComplete="street-address" required defaultValue={v?.address} />
      <P id="password" label="Contraseña" autoComplete="new-password" required minLength={8} meter />
      <P id="confirm" label="Confirmar contraseña" autoComplete="new-password" required minLength={8} />
      <p className="rounded-lg bg-surface p-3.5 text-sm text-muted">Tu cuenta nace como <strong className="text-ink">comprador</strong>: podrás ver subastas, ofertar y comprar. Si luego quieres vender, solicita la cuenta de vendedor desde tu panel; INGESERVE debe aprobarla expresamente.</p>
      <label className="flex items-start gap-2.5 rounded-lg bg-surface p-3.5 text-sm"><input type="checkbox" name="accept_terms" required defaultChecked={false} className="mt-1 size-4 accent-brand-btn" />
        <span>Acepto los <Link href="/legal/condiciones" target="_blank" className="font-semibold text-brand underline">términos y condiciones</Link>.</span></label>
      <label className="flex items-start gap-2.5 rounded-lg bg-surface p-3.5 text-sm"><input type="checkbox" name="accept_adult" required defaultChecked={false} className="mt-1 size-4 accent-brand-btn" />
        <span>{ADULT_TEXT}</span></label>
      <DataAuthorization c={company} />
      <Msg s={s} />
      <Submit pending={pending}>Crear mi cuenta</Submit>
    </form>
  );
}

export function ForgotForm() {
  const [s, action, pending] = useActionState(forgotPassword, undefined);
  return (
    <form action={action} className="grid gap-4">
      <F id="email" label="Correo electrónico" type="email" autoComplete="email" required />
      <Msg s={s} />
      <Submit pending={pending}>Enviar enlace</Submit>
    </form>
  );
}

export function ResetForm() {
  const [s, action, pending] = useActionState(resetPassword, undefined);
  return (
    <form action={action} className="grid gap-4">
      <P id="password" label="Nueva contraseña" autoComplete="new-password" required minLength={8} meter />
      <P id="confirm" label="Confirmar contraseña" autoComplete="new-password" required minLength={8} />
      <Msg s={s} />
      <Submit pending={pending}>Guardar contraseña</Submit>
    </form>
  );
}
