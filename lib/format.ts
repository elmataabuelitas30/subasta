const cop = new Intl.NumberFormat("es-CO", { style: "currency", currency: "COP", maximumFractionDigits: 0 });
export const money = (n: number | string) => cop.format(Number(n));

export const dateTime = (iso: string) =>
  new Intl.DateTimeFormat("es-CO", { dateStyle: "medium", timeStyle: "short" }).format(new Date(iso));

export function remaining(endsAt: string, now = Date.now()) {
  const ms = new Date(endsAt).getTime() - now;
  if (ms <= 0) return { ms: 0, label: "Finalizada", urgent: false, done: true };
  const s = Math.floor(ms / 1000);
  const d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60), x = s % 60;
  const p = (n: number) => String(n).padStart(2, "0");
  const label = d > 0 ? `${d}d ${p(h)}h ${p(m)}m` : `${p(h)}:${p(m)}:${p(x)}`;
  return { ms, label, urgent: ms < 3600_000, done: false };
}

export const STATUS_LABEL: Record<string, string> = {
  scheduled: "Programada", active: "Activa", ended: "Finalizada", pending_award: "Pendiente de adjudicación", cancelled: "Cancelada", removed: "Retirada",
};
