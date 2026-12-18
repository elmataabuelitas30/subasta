// Versión de los documentos legales que el usuario acepta al registrarse.
// Mientras los textos sean borradores, la versión lo dice: cámbiala cuando un abogado los apruebe.
export const TERMS_VERSION = "borrador-1";
export const PRIVACY_VERSION = "borrador-1";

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
  admin_general: "Administrador general", admin_comercial: "Administrador comercial", seller: "Vendedor", buyer: "Comprador",
  inspector: "Inspector de activos", auditor: "Auditor", operations: "Personal de operaciones",
};
export const VERIFICATION_LABEL: Record<string, string> = {
  unverified: "Sin verificar", pending: "En revisión", approved: "Verificada", rejected: "Rechazada",
};
