"use client";
// Recuperación de formularios: guarda en el navegador (localStorage, máx. 24 h) SOLO campos no sensibles.
// Nunca guarda contraseñas, números de documento, NIT, datos bancarios ni archivos.
import { useCallback, useEffect, useRef, useState } from "react";

const TTL = 24 * 3600 * 1000;
const BLOCKED = /pass|clave|confirm|document|nit|iban|bank|banco|cuenta|account|serial|token|card|tarjeta|cvv|ssn/i;
type Draft = { t: number; v: Record<string, string> };

function collect(form: HTMLFormElement) {
  const out: Record<string, string> = {};
  for (const el of Array.from(form.elements) as (HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement)[]) {
    const name = el.name; if (!name || BLOCKED.test(name) || BLOCKED.test(el.id)) continue;
    if (el instanceof HTMLInputElement && ["password", "file", "hidden", "submit", "button", "checkbox"].includes(el.type)) continue;
    if (el instanceof HTMLInputElement && el.type === "radio") { if (el.checked) out[name] = el.value; continue; }
    if (el.value) out[name] = el.value.slice(0, 2000);
  }
  return out;
}
function setValue(el: HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement, value: string) {
  const proto = el instanceof HTMLSelectElement ? HTMLSelectElement.prototype : el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, "value")?.set?.call(el, value);   // compatible con inputs controlados de React
  el.dispatchEvent(new Event(el instanceof HTMLSelectElement ? "change" : "input", { bubbles: true }));
}

export function useFormDraft(key: string, form: HTMLFormElement | null) {
  const [restored, setRestored] = useState(false);
  const snap = useRef<Record<string, string> | null>(null);
  const storeKey = `draft:${key}`;

  useEffect(() => {
    if (!form) return;
    try {
      const raw = localStorage.getItem(storeKey);
      if (raw) {
        const d = JSON.parse(raw) as Draft;
        if (Date.now() - d.t < TTL && Object.keys(d.v).length) {
          const apply = () => {
            for (const [name, val] of Object.entries(d.v)) {
              const els = form.querySelectorAll<HTMLInputElement>(`[name="${CSS.escape(name)}"]`);
              els.forEach((el) => {
                if (el.type === "radio") { if (el.value === val && !el.checked) el.click(); }
                else if (el.value !== val && !el.value) setValue(el, val);
              });
            }
          };
          apply(); setTimeout(apply, 150); setTimeout(apply, 500); // los campos dependientes aparecen después
          setTimeout(() => setRestored(true), 0);
        } else localStorage.removeItem(storeKey);
      }
    } catch { /* almacenamiento no disponible */ }
    let timer: ReturnType<typeof setTimeout>;
    const save = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        try { const v = collect(form); if (Object.keys(v).length) localStorage.setItem(storeKey, JSON.stringify({ t: Date.now(), v } satisfies Draft)); } catch { /* */ }
      }, 400);
    };
    form.addEventListener("input", save); form.addEventListener("change", save);
    return () => { clearTimeout(timer); form.removeEventListener("input", save); form.removeEventListener("change", save); };
  }, [form, storeKey]);

  const clear = useCallback(() => { try { localStorage.removeItem(storeKey); } catch { /* */ } }, [storeKey]);
  /** Llamar al enviar: guarda una copia y borra el borrador; si el servidor devuelve error, restoreOnError() lo vuelve a dejar. */
  const onSubmit = useCallback(() => { if (form) snap.current = collect(form); clear(); }, [form, clear]);
  const restoreOnError = useCallback(() => {
    if (snap.current && Object.keys(snap.current).length) { try { localStorage.setItem(storeKey, JSON.stringify({ t: Date.now(), v: snap.current } satisfies Draft)); } catch { /* */ } }
  }, [storeKey]);
  const discard = useCallback(() => { clear(); setRestored(false); location.reload(); }, [clear]);
  return { restored, discard, clear, onSubmit, restoreOnError };
}
