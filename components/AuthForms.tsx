"use client";
import Link from "next/link";
import { useActionState, useState } from "react";
import { signIn, signUp, forgotPassword, resetPassword, type FormState } from "@/app/actions/auth";
import { DOC_TYPES } from "@/lib/legal";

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

function P({ id, label, ...p }: { id: string; label: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  const [show, setShow] = useState(false);
  return (
    <div>
      <label className="label" htmlFor={id}>{label}</label>
      <div className="relative">
        <input id={id} name={id} className="field pr-24" {...p} type={show ? "text" : "password"} />
        <button type="button" onClick={() => setShow(!show)} aria-pressed={show} aria-label={show ? "Ocultar contraseña" : "Mostrar contraseña"}
          className="absolute inset-y-0 right-0 px-4 text-sm font-semibold text-brand hover:underline">{show ? "Ocultar" : "Mostrar"}</button>
      </div>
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

export function RegisterForm() {
  const [s, action, pending] = useActionState(signUp, undefined);
  const [type, setType] = useState<"natural" | "juridica">(s?.values?.person_type === "juridica" ? "juridica" : "natural");
  if (s?.ok) return <Msg s={s} />;
  const v = s?.values;
  const j = type === "juridica";
  return (
    <form action={action} className="grid gap-4">
      <fieldset className="grid grid-cols-2 gap-2">
        <legend className="label">Tipo de cuenta</legend>
        {([["natural", "Persona natural"], ["juridica", "Empresa (persona jurídica)"]] as const).map(([val, lbl]) => (
          <label key={val} className={`flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border px-3.5 text-sm font-semibold ${type === val ? "border-brand bg-brand-soft text-brand" : "border-line"}`}>
            <input type="radio" name="person_type" value={val} checked={type === val} onChange={() => setType(val)} className="accent-[#5b3df5]" />{lbl}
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
      <P id="password" label="Contraseña" autoComplete="new-password" required minLength={8} aria-describedby="pw-hint" />
      <p id="pw-hint" className="-mt-2 text-xs text-muted">Mínimo 8 caracteres, con letras y números.</p>
      <P id="confirm" label="Confirmar contraseña" autoComplete="new-password" required minLength={8} />
      <label className="flex items-start gap-2.5 text-sm">
        <input type="checkbox" name="wants_to_sell" defaultChecked={v?.wants_to_sell === "on"} className="mt-1 size-4 accent-[#5b3df5]" />
        <span>Quiero también <strong>vender</strong> bienes en la plataforma (requiere verificación).</span>
      </label>
      <div className="grid gap-2 rounded-lg bg-surface p-3.5 text-sm">
        <label className="flex items-start gap-2.5"><input type="checkbox" name="accept_terms" required className="mt-1 size-4 accent-[#5b3df5]" />
          <span>Acepto los <Link href="/legal/condiciones" target="_blank" className="font-semibold text-brand underline">términos y condiciones</Link>.</span></label>
        <label className="flex items-start gap-2.5"><input type="checkbox" name="accept_privacy" required className="mt-1 size-4 accent-[#5b3df5]" />
          <span>Autorizo el tratamiento de mis datos personales según la <Link href="/legal/privacidad" target="_blank" className="font-semibold text-brand underline">política de privacidad</Link> (Ley 1581 de 2012).</span></label>
      </div>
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
      <P id="password" label="Nueva contraseña" autoComplete="new-password" required minLength={8} />
      <P id="confirm" label="Confirmar contraseña" autoComplete="new-password" required minLength={8} />
      <Msg s={s} />
      <Submit pending={pending}>Guardar contraseña</Submit>
    </form>
  );
}
