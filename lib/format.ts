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

/** Solo dígitos de lo que escribió la persona («98.000.000» → 98000000). */
export const digitsOnly = (s: string) => s.replace(/\D/g, "").replace(/^0+(?=\d)/, "");
/** «98000000» → «98.000.000» (puntos de miles, como se escribe en Colombia). */
export const groupDigits = (s: string) => digitsOnly(s).replace(/\B(?=(\d{3})+(?!\d))/g, ".");

const U = ["cero", "uno", "dos", "tres", "cuatro", "cinco", "seis", "siete", "ocho", "nueve", "diez", "once", "doce", "trece", "catorce", "quince",
  "dieciséis", "diecisiete", "dieciocho", "diecinueve", "veinte", "veintiuno", "veintidós", "veintitrés", "veinticuatro", "veinticinco", "veintiséis", "veintisiete", "veintiocho", "veintinueve"];
const T = ["", "", "", "treinta", "cuarenta", "cincuenta", "sesenta", "setenta", "ochenta", "noventa"];
const C = ["", "ciento", "doscientos", "trescientos", "cuatrocientos", "quinientos", "seiscientos", "setecientos", "ochocientos", "novecientos"];

function below1000(n: number): string {
  if (n === 100) return "cien";
  if (n < 30) return U[n];
  if (n < 100) return T[Math.floor(n / 10)] + (n % 10 ? " y " + U[n % 10] : "");
  return C[Math.floor(n / 100)] + (n % 100 ? " " + below1000(n % 100) : "");
}
function below1e6(n: number): string {
  if (n < 1000) return below1000(n);
  const k = Math.floor(n / 1000), r = n % 1000;
  return (k === 1 ? "mil" : below1000(k).replace(/veintiuno$/, "veintiún").replace(/uno$/, "un") + " mil") + (r ? " " + below1000(r) : "");
}
/** 110000000 → «ciento diez millones». Soporta hasta billones; más allá devuelve "". */
export function numberToWords(n: number): string {
  if (!Number.isFinite(n) || n < 0 || n >= 1e15) return "";
  if (n === 0) return "cero";
  const parts: string[] = [];
  const bn = Math.floor(n / 1e12), mm = Math.floor((n % 1e12) / 1e6), rest = n % 1e6;
  if (bn) parts.push(bn === 1 ? "un billón" : below1e6(bn).replace(/veintiuno$/, "veintiún").replace(/uno$/, "un") + " billones");
  if (mm) parts.push(mm === 1 ? "un millón" : below1e6(mm).replace(/veintiuno$/, "veintiún").replace(/uno$/, "un") + " millones");
  if (rest) parts.push(below1e6(rest));
  return parts.join(" ");
}
/** «ciento diez millones de pesos colombianos (COP)». */
export function copInWords(n: number): string {
  const w = numberToWords(n);
  if (!w) return "";
  const de = n >= 1e6 && n % 1e6 === 0 ? " de" : "";
  return `${w.charAt(0).toUpperCase()}${w.slice(1)}${de} pesos colombianos (COP)`;
}
