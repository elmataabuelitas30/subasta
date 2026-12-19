"use client";
import { useActionState } from "react";
import { updateCompanySettings } from "@/app/actions/identity";

type S = Record<string, string | null>;
const F = ({ id, label, s, ...p }: { id: string; label: string; s: S } & React.InputHTMLAttributes<HTMLInputElement>) => (
  <div><label className="label" htmlFor={id}>{label}</label><input id={id} name={id} className="field" defaultValue={s[id] ?? ""} {...p} /></div>
);

export function CompanyForm({ s }: { s: S }) {
  const [r, action, pending] = useActionState(updateCompanySettings, undefined);
  return (
    <form action={action} className="grid max-w-3xl gap-6">
      <section className="card grid gap-4 p-6 sm:grid-cols-2">
        <h2 className="text-lg font-bold sm:col-span-2">Identidad corporativa</h2>
        <F s={s} id="legal_name" label="Razón social" />
        <F s={s} id="nit" label="NIT" />
        <F s={s} id="legal_representative" label="Representante legal" />
        <F s={s} id="city" label="Ciudad" />
        <div className="sm:col-span-2"><F s={s} id="address" label="Domicilio principal" /></div>
        <F s={s} id="email" label="Correo corporativo" type="email" />
        <F s={s} id="phone" label="Teléfono corporativo" type="tel" />
        <F s={s} id="data_email" label="Correo para protección de datos" type="email" />
        <F s={s} id="website" label="Sitio web oficial" type="url" placeholder="https://" />
        <div className="sm:col-span-2"><F s={s} id="judicial_address" label="Dirección de notificaciones judiciales" /></div>
      </section>
      <section className="card grid gap-4 p-6 sm:grid-cols-2">
        <h2 className="text-lg font-bold sm:col-span-2">Cuenta bancaria <span className="text-sm font-normal text-muted">(visible solo para administradores)</span></h2>
        <F s={s} id="bank_entity" label="Entidad bancaria" />
        <F s={s} id="bank_account_type" label="Tipo de cuenta" />
        <F s={s} id="bank_account_number" label="Número de cuenta" inputMode="numeric" />
        <F s={s} id="bank_holder" label="Titular" />
        <F s={s} id="bank_holder_nit" label="NIT del titular" />
      </section>
      {r?.error && <p role="alert" className="font-medium text-hot">{r.error}</p>}
      {r?.ok && <p role="status" className="font-medium text-ok">{r.ok}</p>}
      <button className="btn-primary justify-self-start" disabled={pending}>{pending ? "Guardando…" : "Guardar datos"}</button>
    </form>
  );
}
