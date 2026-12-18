"use client";
import { useState } from "react";
import { money } from "@/lib/format";

type Costs = { commission_percent: number | null; commission_payer: string | null; tax_note: string | null } | null;
const num = (v: string) => { const n = Number(v.replace(/[^\d.]/g, "")); return Number.isFinite(n) ? n : 0; };

/** Calculadora de costo de adquisición. Usa la comisión configurada por INGESERVE; transporte e impuestos los ingresa el usuario (no se inventan tarifas). */
export function CostCalculator({ base, costs }: { base: number; costs: Costs }) {
  const [offer, setOffer] = useState(String(Math.round(base)));
  const [transport, setTransport] = useState("");
  const [other, setOther] = useState("");
  const [taxPct, setTaxPct] = useState("");
  const o = num(offer);
  const pct = costs?.commission_percent ?? null;
  const commission = pct !== null && costs?.commission_payer === "buyer" ? Math.round(o * pct / 100) : 0;
  const tax = Math.round((o + commission) * num(taxPct) / 100);
  const total = o + commission + tax + num(transport) + num(other);
  const row = (k: string, v: number, strong = false) => <div className={`flex justify-between ${strong ? "border-t border-line pt-2 font-semibold" : ""}`}><dt className={strong ? "" : "text-muted"}>{k}</dt><dd className="tabular-nums">{money(v)}</dd></div>;
  const f = (id: string, label: string, v: string, set: (s: string) => void, ph = "0") => <div><label className="label" htmlFor={id}>{label}</label><input id={id} inputMode="decimal" className="field" value={v} placeholder={ph} onChange={(e) => set(e.target.value)} /></div>;
  return (
    <div className="grid gap-3 text-sm">
      <div className="grid gap-3 sm:grid-cols-2">{f("c-offer", "Mi oferta (COP)", offer, setOffer)}{f("c-tr", "Transporte y cargue (COP)", transport, setTransport)}{f("c-tax", "Impuestos aplicables (%)", taxPct, setTaxPct)}{f("c-ot", "Otros costos (COP)", other, setOther)}</div>
      <dl className="grid gap-1.5">
        {row("Oferta", o)}
        {pct === null ? <div className="flex justify-between"><dt className="text-muted">Comisión de INGESERVE</dt><dd className="text-muted">Pendiente de configurar</dd></div>
          : costs?.commission_payer === "buyer" ? row(`Comisión de INGESERVE (${pct} %)`, commission)
          : <div className="flex justify-between"><dt className="text-muted">Comisión de INGESERVE ({pct} %)</dt><dd className="text-muted">a cargo del vendedor</dd></div>}
        {tax > 0 && row("Impuestos", tax)}
        {num(transport) > 0 && row("Transporte y cargue", num(transport))}
        {num(other) > 0 && row("Otros", num(other))}
        {row("Costo estimado de adquisición", total, true)}
      </dl>
      <p className="text-xs text-muted">Estimación informativa. {costs?.tax_note ? costs.tax_note + " " : ""}Los impuestos y el transporte los defines tú; confírmalos con tu asesor y el vendedor.</p>
    </div>
  );
}
