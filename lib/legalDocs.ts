import "server-only";
import { COOKIES_VERSION, PRIVACY_VERSION } from "./legal";
import type { Block } from "./pdfKit";

// Textos legales en BORRADOR (sujetos a revisión de un abogado colombiano) para los PDF.
// Deben mantenerse alineados con las páginas /legal/*. Lo que falta se muestra como [Pendiente: …], nunca inventado.
export type Company = { legal_name?: string | null; nit?: string | null; address?: string | null; city?: string | null; email?: string | null; phone?: string | null };

export type LegalDoc = { slug: string; title: string; version: string; page: string; note: string; build: (c: Company) => Block[] };

const pend = (v: string | null | undefined, label: string) => (v && v.trim() ? v : `[Pendiente: ${label}]`);
const DRAFT = "BORRADOR: documento aún no revisado por un abogado colombiano; no debe considerarse definitivo.";
const owner = (c: Company): Block => ({ t: "rows", rows: [["Responsable", pend(c.legal_name, "razón social")], ["NIT", pend(c.nit, "NIT")], ["Domicilio", pend(c.address, "dirección")], ["Contacto", pend(c.email, "correo de contacto")]] });

export const LEGAL_DOCS: LegalDoc[] = [
  {
    slug: "privacidad", title: "Política de tratamiento de datos personales", version: PRIVACY_VERSION, page: "/legal/privacidad", note: DRAFT,
    build: (c) => [
      { t: "p", small: true, text: "Ley 1581 de 2012, Decreto 1074 de 2015 y normas que la reglamentan." },
      { t: "heading", text: "1. Responsable del tratamiento" }, owner(c),
      { t: "heading", text: "2. Datos que recolectamos" },
      { t: "bullets", items: ["Identificación: nombre, tipo y número de documento, NIT y datos del representante legal.", "Contacto: correo, teléfono, dirección y ciudad.", "Documentos de verificación que el usuario carga voluntariamente.", "Actividad en la plataforma: ofertas, subastas, operaciones y registros de auditoría.", "Datos técnicos: dirección IP y navegador en aceptaciones, inicios y cierres de sesión, ofertas y otras acciones sensibles, que se guardan en un registro de seguridad."] },
      { t: "heading", text: "3. Finalidades" },
      { t: "p", text: "Necesarias (para crear y administrar la cuenta): verificar identidad, operar subastas y compraventas, prevenir fraude, cumplir obligaciones legales y atender solicitudes." },
      { t: "p", text: "Opcionales (independientes y voluntarias; no condicionan la cuenta): comunicaciones comerciales y publicidad. Pueden otorgarse o retirarse en cualquier momento." },
      { t: "heading", text: "4. Derechos del titular" },
      { t: "bullets", items: ["Conocer, actualizar y rectificar sus datos.", "Solicitar prueba de la autorización otorgada.", "Ser informado del uso dado a sus datos.", "Presentar quejas ante la Superintendencia de Industria y Comercio.", "Revocar la autorización y solicitar la supresión cuando legalmente proceda."] },
      { t: "heading", text: "5. Procedimiento para consultas y reclamos" },
      { t: "p", text: "Desde la cuenta, en «Privacidad y datos personales», el titular puede consultar sus datos, descargar una copia, retirar autorizaciones opcionales y radicar solicitudes. Los plazos de respuesta están [Pendiente: confirmar con asesor jurídico]." },
      { t: "heading", text: "6. Seguridad" },
      { t: "p", text: "Los documentos de verificación se almacenan de forma privada y solo acceden el titular y personal autorizado; las acciones sensibles quedan en un registro de auditoría inalterable. No se guardan contraseñas, documentos ni datos bancarios en cookies ni en el almacenamiento del navegador." },
    ],
  },
  {
    slug: "cookies", title: "Política de cookies", version: COOKIES_VERSION, page: "/legal/cookies", note: DRAFT,
    build: (c) => [
      { t: "heading", text: "1. Quién es el responsable" }, owner(c),
      { t: "heading", text: "2. Qué son las cookies" },
      { t: "p", text: "Son pequeños archivos o registros que el navegador guarda para que el sitio funcione, recuerde decisiones o mida su uso." },
      { t: "heading", text: "3. Categorías" },
      { t: "table", head: ["Categoría", "Uso", "Estado inicial"], rows: [
        ["Necesarias", "Sesión de usuario, seguridad y funcionamiento; guardan la elección de cookies y un identificador aleatorio como evidencia.", "Siempre activas"],
        ["Preferencias", "Hoy la plataforma no guarda preferencias en cookies; la categoría existe para cuando se habiliten.", "Desactivadas hasta autorizar"],
        ["Analíticas", "Hoy no hay herramientas analíticas instaladas; si se instalan, solo se cargarán con autorización.", "Desactivadas hasta autorizar"],
        ["Marketing", "Hoy no hay herramientas de marketing instaladas.", "Desactivadas hasta autorizar"]] },
      { t: "heading", text: "4. Almacenamiento local de formularios" },
      { t: "p", text: "Para no perder lo escrito al recargar, se guardan en el navegador (máximo 24 horas) los campos no sensibles de algunos formularios. Nunca se guardan contraseñas, documentos, NIT, datos bancarios ni archivos." },
      { t: "heading", text: "5. Consentimiento" },
      { t: "bullets", items: ["Las cookies opcionales permanecen desactivadas hasta que el usuario las acepte; seguir navegando no equivale a aceptar.", "La elección puede cambiarse o retirarse cuando se quiera, y cada decisión queda registrada con fecha y versión."] },
    ],
  },
  {
    slug: "condiciones", title: "Condiciones generales de venta y pago", version: "borrador", page: "/legal/condiciones", note: DRAFT + " Solo contiene la estructura; las cláusulas se redactarán y revisarán antes de publicarse.",
    build: (c) => [
      { t: "heading", text: "Identificación de la plataforma" }, owner(c),
      { t: "p", text: "El texto de cada cláusula se redactará en la fase de condiciones comerciales. Cada subasta tendrá además sus condiciones particulares (precio mínimo, garantía, comisiones, plazos de pago, inspección, ubicación y retiro)." },
    ],
  },
];

export const legalDoc = (slug: string) => LEGAL_DOCS.find((d) => d.slug === slug) ?? null;
