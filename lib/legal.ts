// Versión de los documentos legales que el usuario acepta al registrarse.
// Mientras los textos sean borradores, la versión lo dice: cámbiala cuando un abogado los apruebe.
export const TERMS_VERSION = "borrador-1";
export const PRIVACY_VERSION = "borrador-1";
export const COOKIES_VERSION = "borrador-1";
export const DATA_AUTH_VERSION = "borrador-1";

export const CONSENT_LABEL: Record<string, string> = {
  terminos: "Términos y condiciones", privacidad: "Política de tratamiento de datos", autorizacion_datos: "Autorización de tratamiento de datos personales",
  comunicaciones_comerciales: "Comunicaciones comerciales", publicidad: "Publicidad y ofertas", personalizacion_ia: "Personalización con inteligencia artificial",
};
export const DATA_REQUEST_KIND: Record<string, string> = {
  consulta: "Consulta de mis datos", actualizacion: "Actualización", correccion: "Corrección / rectificación", supresion: "Supresión de datos", revocatoria: "Revocatoria de la autorización",
};
export const DATA_REQUEST_STATUS: Record<string, string> = { open: "Recibida", in_progress: "En trámite", resolved: "Resuelta", rejected: "No procede" };

export const DOC_TYPES: Record<string, string> = { CC: "Cédula de ciudadanía", CE: "Cédula de extranjería", PA: "Pasaporte", PPT: "Permiso por protección temporal" };

export const REQUIRED_DOCS: Record<"natural" | "juridica", { kind: string; label: string }[]> = {
  natural: [{ kind: "documento_identidad", label: "Documento de identidad (ambas caras)" }],
  juridica: [
    { kind: "rut", label: "RUT" },
    { kind: "camara_comercio", label: "Certificado de Cámara de Comercio" },
    { kind: "certificacion_bancaria", label: "Certificación bancaria" },
    { kind: "documento_representante", label: "Documento del representante legal" },
  ],
};
export const DOC_LABEL: Record<string, string> = {
  documento_identidad: "Documento de identidad", rut: "RUT", camara_comercio: "Cámara de Comercio",
  certificacion_bancaria: "Certificación bancaria", documento_representante: "Documento del representante", otro: "Otro documento",
};
export const ROLE_LABEL: Record<string, string> = {
  admin_general: "Superadministrador", admin_comercial: "Administrador", seller: "Vendedor autorizado", buyer: "Comprador",
  inspector: "Inspector de activos", auditor: "Auditor", operations: "Personal de operaciones",
};
export const VERIFICATION_LABEL: Record<string, string> = {
  unverified: "Sin verificar", pending: "En revisión", approved: "Verificada", rejected: "Rechazada",
};

export const ASSET_STATUS: Record<string, string> = { draft: "Borrador", submitted: "En revisión", approved: "Aprobado", rejected: "Rechazado" };
export const CONDITION_LABEL: Record<string, string> = {
  nuevo: "Nuevo", usado_excelente: "Usado · excelente", usado_bueno: "Usado · bueno", usado_regular: "Usado · regular", para_repuestos: "Para repuestos",
};
export const ASSET_DOC_LABEL: Record<string, string> = {
  propiedad: "Documento de propiedad", factura: "Factura de compra", manual: "Manual / ficha del fabricante", certificado: "Certificado técnico", otro: "Otro documento",
};
export const INSPECTION_STATUS: Record<string, string> = { requested: "Solicitada", assigned: "Asignada", completed: "Completada", cancelled: "Cancelada" };
export const INSPECTION_RESULT: Record<string, string> = { apto: "Apto", apto_con_observaciones: "Apto con observaciones", no_apto: "No apto" };
// Lista de verificación general; el inspector puede añadir o quitar puntos según el equipo.
export const DEFAULT_CHECKLIST = [
  "Identificación del equipo (placa / número de serie coincide con los documentos)",
  "Motor o unidad de potencia", "Sistema hidráulico o neumático", "Sistema eléctrico", "Estructura y chasis",
  "Cabina, controles e instrumentos", "Desgaste de componentes (neumáticos, orugas, cuchillas, etc.)", "Funcionamiento general en prueba",
];

export const SELLER_STATUS: Record<string, string> = {
  pending: "Pendiente de revisión", needs_info: "Falta información", approved: "Vendedor autorizado",
  rejected: "Rechazada", suspended: "Publicación suspendida", revoked: "Rol revocado",
};

// ── Capacidad para contratar ──
export const ADULT_VERSION = "borrador-1";
export const ADULT_TEXT = "Declaro que soy mayor de edad y tengo capacidad legal para contratar. Si actúo en nombre de una empresa o de otra persona, declaro que tengo facultades para representarla.";

// ── Ficha jurídica de cada subasta: quién es quién (borrador sujeto a revisión jurídica) ──
export type AuctionLegal = {
  sale_model: string | null; owner_kind: string | null; publication_by: string | null; delivery_by: string | null;
  warranty_by: string | null; warranty_note: string | null; invoicing_by: string | null;
};
export const SALE_MODEL: Record<string, { label: string; hint: string }> = {
  own: { label: "INGESERVE vende un activo propio", hint: "INGESERVE es el vendedor y el propietario del activo." },
  third_party: { label: "INGESERVE administra la venta por cuenta de un tercero", hint: "El propietario del activo es otra persona; INGESERVE gestiona el proceso." },
  contact_portal: { label: "INGESERVE solo pone en contacto a comprador y vendedor", hint: "El contrato de compraventa se celebra directamente entre comprador y vendedor." },
};
export const OWNER_KIND: Record<string, string> = { seller: "El vendedor publicado", ingeserve: "INGESERVE S.A.S.", other: "Un tercero distinto del vendedor" };
export const WHO_PUB: Record<string, string> = { seller: "El vendedor", ingeserve: "INGESERVE S.A.S." };
export const WHO_DELIVERY: Record<string, string> = { seller: "El vendedor", ingeserve: "INGESERVE S.A.S.", buyer_pickup: "El comprador retira el activo" };
export const WHO_WARRANTY: Record<string, string> = { none: "Sin garantía ofrecida (la legal, si aplica, no se excluye)", seller: "El vendedor", ingeserve: "INGESERVE S.A.S.", manufacturer: "El fabricante" };
export const WHO_INVOICE: Record<string, string> = { seller: "El vendedor", ingeserve: "INGESERVE S.A.S." };
