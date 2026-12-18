"use client";
import { useState, useTransition } from "react";
import { saveTerms } from "@/app/actions/orders";

type S = Record<string, string | number | null>;
export function TermsForm({ s }: { s: S }) {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ e?: string; ok?: string }>({});
  const v = (k: string) => (s[k] == null ? "" : String(s[k]));
  const area = (k: string, label: string, hint: string) => (
    <div><label className="label" htmlFor={k}>{label}</label><textarea id={k} name={k} className="field min-h-24 py-2" defaultValue={v(k)} maxLength={4000} /><p className="mt-1 text-xs text-muted">{hint}</p></div>
  );
  return (
    <form className="grid max-w-3xl gap-5" onSubmit={(e) => {
      e.preventDefault();
      const f = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
      start(async () => { const r = await saveTerms(f); setMsg({ e: r?.error, ok: r?.ok }); });
    }}>
      <div className="grid gap-5 sm:grid-cols-2">
        <div><label className="label" htmlFor="commission_percent">Comisión de INGESERVE (%)</label><input id="commission_percent" name="commission_percent" inputMode="decimal" className="field" defaultValue={v("commission_percent")} /><p className="mt-1 text-xs text-muted">Déjala vacía si aún no está definida: el documento dirá «no definida».</p></div>
        <div><label className="label" htmlFor="commission_payer">La comisión la asume</label>
          <select id="commission_payer" name="commission_payer" className="field" defaultValue={v("commission_payer")}><option value="">—</option><option value="buyer">El comprador (se suma al total)</option><option value="seller">El vendedor</option></select></div>
      </div>
      {area("tax_note", "Impuestos y gastos adicionales", "Texto libre. Vacío = «no definidos».")}
      {area("payment_terms", "Plazo y medios de pago", "Los datos bancarios se toman de «Datos de la empresa».")}
      {area("delivery_terms", "Condiciones de entrega y retiro", "Quién retira, dónde, en qué plazo, costos de transporte.")}
      {area("default_terms", "Incumplimiento", "Vacío = texto por defecto (sin penalizaciones ni intereses automáticos). Todo texto debe ser validado por un abogado.")}
      {area("dispute_terms", "Solución de controversias", "Vacío = texto por defecto.")}
      <div>
        <button className="btn-primary" disabled={pending} type="submit">{pending ? "Guardando…" : "Guardar condiciones"}</button>
        {msg.e && <p role="alert" className="mt-2 text-sm font-medium text-hot">{msg.e}</p>}
        {msg.ok && <p role="status" className="mt-2 text-sm font-medium text-ok">{msg.ok}</p>}
      </div>
    </form>
  );
}
