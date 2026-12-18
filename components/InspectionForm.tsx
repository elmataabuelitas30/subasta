"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { completeInspection } from "@/app/actions/assets";
import { INSPECTION_RESULT } from "@/lib/legal";
import { ConfirmButton } from "./ConfirmButton";
import type { ChecklistItem } from "@/lib/types";

export function InspectionForm({ id, initial }: { id: string; initial: string[] }) {
  const router = useRouter();
  const [items, setItems] = useState<ChecklistItem[]>(initial.map((item) => ({ item, status: "ok" as const })));
  const [result, setResult] = useState("");
  const [obs, setObs] = useState("");
  const [msg, setMsg] = useState<{ e?: string; ok?: string }>({});
  const [pending, start] = useTransition();
  const upd = (i: number, p: Partial<ChecklistItem>) => setItems((a) => a.map((x, k) => (k === i ? { ...x, ...p } : x)));

  return (
    <form className="grid gap-5" onSubmit={(e) => e.preventDefault()}>
      <section className="card divide-y divide-line">
        <h2 className="p-5 text-lg font-bold">Lista de verificación</h2>
        {items.map((c, i) => (
          <div key={i} className="grid gap-2 p-4 sm:grid-cols-[1fr_auto]">
            <div>
              <p className="font-semibold">{c.item}</p>
              <label className="sr-only" htmlFor={`n${i}`}>Nota del punto {i + 1}</label>
              <input id={`n${i}`} className="field mt-2" placeholder="Nota (opcional)" value={c.note ?? ""} onChange={(e) => upd(i, { note: e.target.value })} maxLength={300} />
            </div>
            <fieldset className="flex items-start gap-3 text-sm"><legend className="sr-only">Estado del punto {i + 1}</legend>
              {([["ok", "OK"], ["obs", "Observación"], ["fail", "Falla"]] as const).map(([v, l]) => (
                <label key={v} className="flex items-center gap-1.5"><input type="radio" name={`s${i}`} checked={c.status === v} onChange={() => upd(i, { status: v })} />{l}</label>
              ))}
            </fieldset>
          </div>
        ))}
        <div className="flex gap-2 p-4">
          <label className="sr-only" htmlFor="newitem">Nuevo punto</label>
          <input id="newitem" className="field" placeholder="Añadir un punto a verificar" onKeyDown={(e) => {
            if (e.key === "Enter") { e.preventDefault(); const v = e.currentTarget.value.trim(); if (v) { setItems((a) => [...a, { item: v, status: "ok" }]); e.currentTarget.value = ""; } }
          }} />
        </div>
      </section>
      <section className="card grid gap-4 p-5">
        <div><label className="label" htmlFor="result">Resultado</label>
          <select id="result" className="field" required value={result} onChange={(e) => setResult(e.target.value)}>
            <option value="" disabled>Elige…</option>
            {Object.entries(INSPECTION_RESULT).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select></div>
        <div><label className="label" htmlFor="obs">Observaciones generales</label>
          <textarea id="obs" className="field min-h-24 py-3" value={obs} onChange={(e) => setObs(e.target.value)} maxLength={5000} /></div>
      </section>
      {msg.e && <p role="alert" className="font-medium text-hot">{msg.e}</p>}
      {msg.ok && <p role="status" className="font-medium text-ok">{msg.ok}</p>}
      <div>
        <ConfirmButton className="btn-accent" disabled={pending || !result} label={pending ? "Generando informe…" : "Cerrar inspección y generar informe"}
          confirmText="Se generará el informe PDF y no podrás modificar la inspección."
          onConfirm={() => start(async () => {
            const r = await completeInspection(id, { result, observations: obs, checklist: items });
            setMsg({ e: r?.error, ok: r?.ok });
            if (r?.ok) router.refresh();
          })} />
        {!result && <p className="mt-2 text-sm text-muted">Elige el resultado para poder cerrar.</p>}
      </div>
    </form>
  );
}
