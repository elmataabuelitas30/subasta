"use client";
import { useSyncExternalStore } from "react";
import { remaining } from "@/lib/format";

// Un solo reloj compartido por todas las cuentas regresivas de la página.
const listeners = new Set<() => void>();
let timer: ReturnType<typeof setInterval> | undefined;
function subscribe(cb: () => void) {
  listeners.add(cb);
  if (!timer) timer = setInterval(() => listeners.forEach((l) => l()), 1000);
  return () => {
    listeners.delete(cb);
    if (!listeners.size && timer) { clearInterval(timer); timer = undefined; }
  };
}
const snapshot = () => Math.floor(Date.now() / 1000) * 1000;

export function useNow() { return useSyncExternalStore(subscribe, snapshot, () => 0); }

export function Countdown({ endsAt, className = "" }: { endsAt: string; className?: string }) {
  const now = useNow();
  if (now === 0) return <span className={className} aria-hidden>--:--:--</span>;
  const r = remaining(endsAt, now);
  return (
    <time dateTime={endsAt} className={`${className} tabular-nums ${r.urgent && !r.done ? "text-hot" : ""}`}>
      {r.label}
    </time>
  );
}
