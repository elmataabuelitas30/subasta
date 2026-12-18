"use client";
import { useState } from "react";

/** Confirmación en línea (sin ventanas emergentes): primer clic pide confirmar, segundo ejecuta. */
export function ConfirmButton({ label, confirmText, onConfirm, className = "btn-ghost", disabled }: {
  label: string; confirmText: string; onConfirm: () => void; className?: string; disabled?: boolean;
}) {
  const [armed, setArmed] = useState(false);
  if (!armed) return <button type="button" className={className} disabled={disabled} onClick={() => setArmed(true)}>{label}</button>;
  return (
    <span role="group" aria-label="Confirmar acción" className="inline-flex flex-wrap items-center gap-2 rounded-lg border border-line bg-surface px-3 py-1.5 text-sm">
      <span className="font-medium">{confirmText}</span>
      <button type="button" className="btn-primary !min-h-8 !px-3" onClick={() => { setArmed(false); onConfirm(); }}>Sí, confirmar</button>
      <button type="button" className="btn-ghost !min-h-8 !px-3" onClick={() => setArmed(false)}>Cancelar</button>
    </span>
  );
}
