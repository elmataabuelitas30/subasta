// Modelo del documento «Compromiso formal de compraventa».
// BORRADOR sujeto a revisión de un abogado colombiano antes de su uso comercial.
// Una sola fuente para la pantalla y el PDF. Los datos vienen de la instantánea inmutable (order_documents.snapshot).
import { CONDITION_LABEL, DOC_TYPES, OWNER_KIND, SALE_MODEL, WHO_DELIVERY, WHO_INVOICE, WHO_PUB, WHO_WARRANTY, type AuctionLegal } from "./legal";

export const ORDER_STATUS: Record<string, string> = {
  pending_acceptance: "Pendiente de aceptación",
  buyer_accepted: "Compromiso aceptado por el comprador",
  pending_seller_acceptance: "Pendiente de aceptación del vendedor",
  bilateral_confirmed: "Compromiso bilateral confirmado",
  payment_pending: "Pago pendiente",
  payment_confirmed: "Pago confirmado",
  delivery_pending: "Pendiente de entrega",
  delivered: "Entregado",
  completed: "Operación finalizada",
  disputed: "En disputa",
  defaulted: "Incumplimiento",
};
export const FLOW = ["pending_acceptance", "pending_seller_acceptance", "bilateral_confirmed", "payment_pending", "payment_confirmed", "delivery_pending", "delivered", "completed"];

export const DECLARATION =
  "Declaro que he leído y comprendido las condiciones de esta operación. Reconozco que mi aceptación constituye un compromiso formal de adquirir el activo identificado en este documento por el precio y bajo las condiciones aquí establecidas. Me comprometo a cumplir las obligaciones de pago y demás condiciones acordadas, sujeto a las disposiciones legales aplicables y a las condiciones de la operación.";
export const LEGAL_NOTE =
  "Modelo contractual en BORRADOR, sujeto a revisión de un abogado colombiano antes de su uso comercial. La aceptación electrónica mediante casilla y botón identifica a quien acepta y deja constancia verificable, pero no equivale a una firma digital certificada.";

const BLANK = "__________________";

type Party = {
  name?: string; person_type?: string; document_type?: string; document_number?: string; address?: string; city?: string;
  company?: { legal_name?: string; nit?: string; legal_rep_name?: string } | null;
} | null;

export type Snapshot = {
  template: string;
  auction: { id: string; title: string; ended_at: string };
  price: number;
  commission: { percent: number | null; amount: number | null; payer: string | null };
  total_buyer: number;
  tax_note: string | null;
  terms: { payment: string | null; delivery: string | null; dispute: string | null; default: string | null };
  company: Record<string, string | null>;
  buyer: Party; seller: Party;
  asset: {
    title: string; description: string; brand: string | null; model: string | null; year: number | null; serial_number: string | null;
    condition: string | null; location_city: string | null; location_detail: string | null; images: string[]; specs: Record<string, string>;
  };
  inspection: { result: string; report_sha256: string | null } | null;
  /** Ficha jurídica de la subasta (ausente en versiones anteriores a la migración 0026). */
  legal?: Partial<AuctionLegal> & { owner_name?: string | null };
};

export type Section = { title: string; rows?: [string, string][]; paragraphs?: string[] };

const cop = (n: number | string) => new Intl.NumberFormat("es-CO", { style: "currency", currency: "COP", maximumFractionDigits: 0 }).format(Number(n));
const v = (x: unknown) => (x === null || x === undefined || x === "" ? BLANK : String(x));

function partyRows(p: Party): [string, string][] {
  if (!p) return [["Datos", BLANK]];
  const rows: [string, string][] = [];
  if (p.company) {
    rows.push(["Razón social", v(p.company.legal_name)], ["NIT", v(p.company.nit)], ["Representante legal", v(p.company.legal_rep_name)]);
  } else {
    rows.push(["Nombre", v(p.name)]);
  }
  rows.push(["Documento", p.document_number ? `${DOC_TYPES[p.document_type ?? ""] ?? p.document_type ?? ""} ${p.document_number}`.trim() : BLANK]);
  rows.push(["Dirección", [p.address, p.city].filter(Boolean).join(", ") || BLANK]);
  return rows;
}

const RESULT: Record<string, string> = { apto: "Apto", apto_con_observaciones: "Apto con observaciones", no_apto: "No apto" };

export function buildSections(s: Snapshot, meta: { orderId: string; version: number; snapshotHash: string }): Section[] {
  const c = s.company, a = s.asset;
  const payer = s.commission.payer === "buyer" ? "a cargo del comprador" : s.commission.payer === "seller" ? "a cargo del vendedor" : "";
  return [
    { title: "1. Partes y operación", rows: [
      ["Documento", "COMPROMISO FORMAL DE COMPRAVENTA"],
      ["Identificador único de la operación", meta.orderId],
      ["Versión del documento", String(meta.version)],
      ["Subasta", s.auction.title],
      ["Razón social de la plataforma", v(c.legal_name)],
      ["NIT de INGESERVE", v(c.nit)],
      ["Domicilio", [c.address, c.city].filter(Boolean).join(", ") || BLANK],
    ] },
    { title: "2. Comprador", rows: partyRows(s.buyer) },
    { title: "3. Vendedor y propietario del activo", rows: partyRows(s.seller) },
    ...(s.legal ? [{ title: "3 bis. Modalidad de la operación y responsables", rows: [
      ["Modalidad", s.legal.sale_model ? SALE_MODEL[s.legal.sale_model].label : `${BLANK} (pendiente de definir)`],
      ["Propietario del activo", (s.legal.owner_kind ? OWNER_KIND[s.legal.owner_kind] : `${BLANK} (pendiente de definir)`) + (s.legal.owner_kind === "other" && s.legal.owner_name ? ` · ${s.legal.owner_name}` : "")],
      ["Responsable de la publicación", s.legal.publication_by ? WHO_PUB[s.legal.publication_by] : `${BLANK} (pendiente de definir)`],
      ["Responsable de la entrega", s.legal.delivery_by ? WHO_DELIVERY[s.legal.delivery_by] : `${BLANK} (pendiente de definir)`],
      ["Garantía expresamente ofrecida por", s.legal.warranty_by ? WHO_WARRANTY[s.legal.warranty_by] : `${BLANK} (pendiente de definir)`],
      ...(s.legal.warranty_note ? [["Condiciones de la garantía", s.legal.warranty_note] as [string, string]] : []),
      ["Responsable de la facturación", s.legal.invoicing_by ? WHO_INVOICE[s.legal.invoicing_by] : `${BLANK} (pendiente de definir)`],
    ] as [string, string][] }] : []),
    { title: "4. Identificación del activo", rows: [
      ["Activo", a.title], ["Marca", v(a.brand)], ["Modelo", v(a.model)], ["Año", v(a.year)], ["Número de serie / placa", v(a.serial_number)],
      ["Ubicación", [a.location_detail, a.location_city].filter(Boolean).join(", ") || BLANK],
      ...Object.entries(a.specs ?? {}).filter(([, x]) => x).map(([k, x]) => [k.replace(/_/g, " "), String(x)] as [string, string]),
    ], paragraphs: [a.description] },
    { title: "5. Estado físico y condiciones conocidas", rows: [
      ["Estado declarado", CONDITION_LABEL[a.condition ?? ""] ?? v(a.condition)],
      ["Inspección de la plataforma", s.inspection ? `${RESULT[s.inspection.result] ?? s.inspection.result}${s.inspection.report_sha256 ? ` (informe SHA-256 ${s.inspection.report_sha256})` : ""}` : "Sin inspección registrada"],
    ], paragraphs: ["El activo se identifica con la descripción, la ficha técnica y las fotografías de este documento. El comprador conoce el estado declarado y, si existe, el resultado de inspección indicado."] },
    { title: "6. Precio y valor total", rows: [
      ["Precio final de adjudicación", cop(s.price)],
      ["Comisión de INGESERVE", s.commission.percent === null ? "No definida (pendiente de configurar)" : `${s.commission.percent} % = ${cop(s.commission.amount ?? 0)} ${payer}`.trim()],
      ["Impuestos y gastos adicionales", s.tax_note?.trim() || `${BLANK} (no definidos)`],
      ["VALOR TOTAL A PAGAR POR EL COMPRADOR", cop(s.total_buyer) + (s.tax_note ? " (más impuestos y gastos indicados)" : "")],
    ] },
    { title: "7. Plazo y medios de pago", rows: [
      ["Entidad", v(c.bank_entity)], ["Tipo y número de cuenta", [c.bank_account_type, c.bank_account_number].filter(Boolean).join(" ") || BLANK],
      ["Titular", v(c.bank_holder)], ["NIT del titular", v(c.bank_holder_nit)],
    ], paragraphs: [s.terms.payment?.trim() || `Plazo y medios de pago: ${BLANK} (pendientes de configurar por INGESERVE S.A.S.).`] },
    { title: "8. Condiciones de entrega y retiro", paragraphs: [s.terms.delivery?.trim() || `${BLANK} (pendientes de configurar por INGESERVE S.A.S.).`] },
    { title: "9. Responsabilidades", paragraphs: [
      "Comprador: pagar el valor total en el plazo y por los medios indicados; recibir o retirar el activo conforme a las condiciones de entrega; no desconocer el compromiso adquirido al aceptar este documento.",
      "Vendedor: entregar el activo en el estado y con las características descritas; acreditar que es propietario o que está facultado para venderlo y entregar la documentación de propiedad; informar cualquier condición conocida que afecte el activo.",
      "INGESERVE S.A.S.: facilitar la plataforma, conservar el expediente de la operación y su trazabilidad. La plataforma no custodia dinero de terceros.",
    ] },
    { title: "10. Incumplimiento", paragraphs: [s.terms.default?.trim() ||
      "El incumplimiento de cualquiera de las partes se tratará conforme a la ley colombiana aplicable y a lo acordado entre ellas. Este modelo no establece penalizaciones, intereses ni consecuencias automáticas distintas de las previstas en la ley."] },
    { title: "11. Solución de controversias", paragraphs: [s.terms.dispute?.trim() ||
      "Ante una controversia, las partes intentarán primero resolverla de forma directa y por los canales de la plataforma; si no hay acuerdo, podrán acudir a los mecanismos de solución de conflictos y a la jurisdicción competente en Colombia."] },
    { title: "12. Naturaleza de la aceptación y conservación", paragraphs: [
      LEGAL_NOTE,
      `Huella (SHA-256) de la versión ${meta.version} de este documento: ${meta.snapshotHash}. Cada aceptación guarda el SHA-256 del PDF generado. El registro en Blockchain está pendiente de implementación y no se simula.`,
    ] },
  ];
}
