import type { Metadata } from "next";
import Link from "next/link";
import { DraftNotice, getCompany, Pending } from "@/components/LegalDraft";
import { CookieSettingsButton } from "@/components/CookieConsent";

export const metadata: Metadata = { title: "Política de cookies" };

const ROWS: [string, string, string, string][] = [
  ["Necesarias", "Sesión de usuario (Supabase: tokens de acceso, HttpOnly cuando el servidor los emite), seguridad y funcionamiento; «ing_consent» (tu elección) e «ing_cid» (identificador aleatorio para asociar tu elección como evidencia).", "Sesión / hasta 180 días / 365 días", "Siempre activas"],
  ["Preferencias", "Idioma y configuración del usuario. Hoy la plataforma no guarda preferencias en cookies; la categoría existe para cuando se habiliten.", "—", "Desactivadas hasta que las autorices"],
  ["Analíticas", "Medición del uso y rendimiento. Hoy no hay herramientas analíticas instaladas; si se instalan, solo se cargarán con tu autorización.", "—", "Desactivadas hasta que las autorices"],
  ["Marketing", "Publicidad y seguimiento comercial. Hoy no hay herramientas de marketing instaladas.", "—", "Desactivadas hasta que las autorices"],
];

export default async function Page() {
  const c = await getCompany();
  return (
    <article className="container-x max-w-3xl py-12 leading-relaxed [&_h2]:mb-2 [&_h2]:mt-8 [&_h2]:text-xl [&_h2]:font-semibold [&_li]:ml-5 [&_li]:list-disc">
      <h1 className="text-3xl font-semibold">Política de cookies</h1>
      <p className="mb-6 mt-1 text-sm text-muted">Versión: borrador-1 · Ley 1581 de 2012 y Decreto 1074 de 2015</p>
      <DraftNotice />
      <p className="mb-6"><Link href="/documento/politica/cookies" className="btn-ghost">Ver y descargar en PDF</Link></p>
      <h2>1. Quién es el responsable</h2>
      <p><Pending v={c.legal_name} label="razón social" />, NIT <Pending v={c.nit} label="NIT" />. Canal de contacto: <Pending v={c.email} label="correo de contacto" />.</p>
      <h2>2. Qué son las cookies</h2>
      <p>Son pequeños archivos o registros que el navegador guarda para que el sitio funcione, recuerde decisiones o mida su uso.</p>
      <h2>3. Categorías</h2>
      <div className="overflow-x-auto rounded-xl border border-line"><table className="w-full text-left text-sm">
        <thead className="border-b border-line bg-surface text-xs text-muted"><tr><th className="p-3 font-medium">Categoría</th><th className="p-3 font-medium">Uso</th><th className="p-3 font-medium">Duración</th><th className="p-3 font-medium">Estado inicial</th></tr></thead>
        <tbody className="divide-y divide-line">{ROWS.map((r) => <tr key={r[0]}>{r.map((x, i) => <td key={i} className={`p-3 align-top ${i === 0 ? "font-medium" : ""}`}>{x}</td>)}</tr>)}</tbody>
      </table></div>
      <h2>4. Almacenamiento local de formularios</h2>
      <p>Para que no pierdas lo que escribes si recargas la página, guardamos en tu navegador (almacenamiento local, por máximo 24 horas) los campos <strong>no sensibles</strong> de algunos formularios. Nunca se guardan contraseñas, números de documento, NIT, datos bancarios ni archivos. Puedes descartar lo recuperado en cualquier momento.</p>
      <h2>5. Tu consentimiento</h2>
      <ul><li>Las cookies opcionales permanecen desactivadas hasta que las aceptes; seguir navegando no equivale a aceptar.</li><li>Puedes cambiar o retirar tu decisión cuando quieras desde el enlace «Preferencias de cookies» del pie de página o desde «Privacidad y datos personales» en tu cuenta.</li><li>Guardamos la fecha, las categorías aceptadas y rechazadas y la versión de esta política como evidencia de tu elección.</li></ul>
      <p className="mt-4"><CookieSettingsButton className="btn-primary" /></p>
    </article>
  );
}
