"use client";
import Link from "next/link";
import { useActionState } from "react";
import { signIn, signUp, forgotPassword, resetPassword, type FormState } from "@/app/actions/auth";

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

export function LoginForm({ next }: { next?: string }) {
  const [s, action, pending] = useActionState(signIn, undefined);
  return (
    <form action={action} className="grid gap-4">
      <input type="hidden" name="next" value={next ?? ""} />
      <F id="email" label="Correo electrónico" type="email" autoComplete="email" required />
      <F id="password" label="Contraseña" type="password" autoComplete="current-password" required />
      <Msg s={s} />
      <Submit pending={pending}>Ingresar</Submit>
      <Link href="/recuperar" className="text-center text-sm font-semibold text-brand hover:underline">Olvidé mi contraseña</Link>
    </form>
  );
}

export function RegisterForm() {
  const [s, action, pending] = useActionState(signUp, undefined);
  if (s?.ok) return <Msg s={s} />;
  return (
    <form action={action} className="grid gap-4">
      <F id="full_name" label="Nombre completo" autoComplete="name" required minLength={2} />
      <F id="email" label="Correo electrónico" type="email" autoComplete="email" required />
      <div className="grid gap-4 sm:grid-cols-2">
        <F id="phone" label="Teléfono (opcional)" type="tel" autoComplete="tel" />
        <F id="city" label="Ciudad (opcional)" autoComplete="address-level2" />
      </div>
      <F id="password" label="Contraseña" type="password" autoComplete="new-password" required minLength={8} aria-describedby="pw-hint" />
      <p id="pw-hint" className="-mt-2 text-xs text-muted">Mínimo 8 caracteres, con letras y números.</p>
      <F id="confirm" label="Confirmar contraseña" type="password" autoComplete="new-password" required minLength={8} />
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
      <F id="password" label="Nueva contraseña" type="password" autoComplete="new-password" required minLength={8} />
      <F id="confirm" label="Confirmar contraseña" type="password" autoComplete="new-password" required minLength={8} />
      <Msg s={s} />
      <Submit pending={pending}>Guardar contraseña</Submit>
    </form>
  );
}
