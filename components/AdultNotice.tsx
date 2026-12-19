"use client";
import { useActionState } from "react";
import { declareAdult } from "@/app/actions/legal";
import { ADULT_TEXT } from "@/lib/legal";

/** Aviso para cuentas que aún no declaran mayoría de edad y capacidad legal (necesaria para pujar). Casilla sin marcar. */
export function AdultNotice() {
  const [s, action, pending] = useActionState(declareAdult, undefined);
  if (s?.ok) return <p role="status" className="rounded-lg bg-green-50 px-4 py-3 text-sm font-medium text-ok">{s.ok}</p>;
  return (
    <form action={action} className="grid gap-3 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
      <p className="font-semibold">Antes de pujar necesitamos tu declaración de capacidad legal</p>
      <label className="flex items-start gap-2.5"><input type="checkbox" name="adult" required defaultChecked={false} className="mt-1 size-4" /><span>{ADULT_TEXT}</span></label>
      {s?.error && <p role="alert" className="font-medium text-hot">{s.error}</p>}
      <button className="btn-primary justify-self-start" disabled={pending}>{pending ? "Guardando…" : "Declarar y continuar"}</button>
    </form>
  );
}
