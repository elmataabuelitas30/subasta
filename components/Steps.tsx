"use client";
import { useState } from "react";

/** Formularios por pasos: todos los campos siguen en el DOM (se envían juntos); solo se muestra el paso actual. */
export function useSteps(labels: string[]) {
  const [step, setStep] = useState(0);
  const [form, setForm] = useState<HTMLFormElement | null>(null);
  const last = labels.length - 1;

  function valid(i: number) {
    const els = form?.querySelectorAll<HTMLInputElement>(`[data-step="${i}"] input, [data-step="${i}"] select, [data-step="${i}"] textarea`) ?? [];
    for (const el of els) if (!el.checkValidity()) { el.reportValidity(); return false; }
    return true;
  }
  const go = (to: number) => { setStep(to); window.scrollTo({ top: 0, behavior: "smooth" }); };
  return {
    step, last, setForm, form,
    next: () => { if (valid(step)) go(Math.min(step + 1, last)); },
    back: () => go(Math.max(step - 1, 0)),
    /** Úsalo en onSubmit: en pasos intermedios avanza; en el último devuelve true para enviar. */
    shouldSubmit: () => { if (step < last) { if (valid(step)) go(step + 1); return false; } return valid(step); },
    labels,
  };
}

export function StepHeader({ labels, step }: { labels: string[]; step: number }) {
  return (
    <ol className="mb-8 flex gap-2" aria-label="Pasos">
      {labels.map((l, i) => (
        <li key={l} className="flex-1" aria-current={i === step ? "step" : undefined}>
          <div className={`h-1 rounded-full ${i <= step ? "bg-ink" : "bg-line"}`} />
          <p className={`mt-2 text-xs font-medium ${i === step ? "text-ink" : "text-muted"}`}>{i + 1}. {l}</p>
        </li>
      ))}
    </ol>
  );
}

export function StepNav({ step, last, onBack, onNext, pending, submitLabel }: {
  step: number; last: number; onBack: () => void; onNext: () => void; pending: boolean; submitLabel: string;
}) {
  return (
    <div className="flex items-center justify-between gap-3 border-t border-line pt-6">
      {step > 0 ? <button type="button" className="btn-ghost" onClick={onBack}>Atrás</button> : <span />}
      {step < last
        ? <button key="next" type="button" className="btn-primary" onClick={onNext}>Continuar</button>
        : <button key="submit" type="submit" className="btn-accent" disabled={pending}>{pending ? "Guardando…" : submitLabel}</button>}
    </div>
  );
}

export function DraftBanner({ restored, onDiscard }: { restored: boolean; onDiscard: () => void }) {
  if (!restored) return null;
  return (
    <p role="status" className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-brand-soft px-3.5 py-2.5 text-sm text-brand">
      <span>Recuperamos lo que habías escrito (los campos sensibles no se guardan).</span>
      <button type="button" onClick={onDiscard} className="font-semibold underline">Descartar y empezar de nuevo</button>
    </p>
  );
}
