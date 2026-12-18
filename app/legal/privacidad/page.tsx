import type { Metadata } from "next";
import { DraftNotice, getCompany, Pending } from "@/components/LegalDraft";

export const metadata: Metadata = { title: "Política de tratamiento de datos personales" };

export default async function Page() {
  const c = await getCompany();
  return (
    <article className="container-x max-w-3xl py-12 leading-relaxed [&_h2]:mb-2 [&_h2]:mt-8 [&_h2]:text-xl [&_h2]:font-bold [&_li]:ml-5 [&_li]:list-disc">
      <h1 className="text-3xl font-bold">Política de tratamiento de datos personales</h1>
      <p className="mb-6 mt-1 text-sm text-muted">Ley 1581 de 2012 y normas que la reglamentan · Versión: borrador</p>
      <DraftNotice />
      <h2>1. Responsable del tratamiento</h2>
      <p><Pending v={c.legal_name} label="razón social" />, NIT <Pending v={c.nit} label="NIT" />, domicilio en <Pending v={c.address} label="dirección" />, {c.city ?? "Bogotá D.C."}. Correo: <Pending v={c.email} label="correo de contacto" />. Teléfono: <Pending v={c.phone} label="teléfono" />.</p>
      <h2>2. Datos que recolectamos</h2>
      <ul><li>Identificación: nombre, tipo y número de documento, NIT y datos del representante legal.</li><li>Contacto: correo, teléfono, dirección y ciudad.</li><li>Documentos de verificación (documento de identidad, RUT, Cámara de Comercio, certificación bancaria), guardados en almacenamiento privado.</li><li>Actividad en la plataforma: ofertas, publicaciones y registros de auditoría.</li><li>Datos técnicos: dirección IP y navegador al aceptar documentos.</li></ul>
      <h2>3. Finalidades</h2>
      <p>Crear y administrar la cuenta, verificar identidad, operar subastas y ventas, prevenir fraude, cumplir obligaciones legales y contractuales y comunicarnos con el usuario. [Pendiente: revisión jurídica de finalidades.]</p>
      <h2>4. Derechos del titular</h2>
      <ul><li>Conocer, actualizar y rectificar sus datos.</li><li>Solicitar prueba de la autorización otorgada.</li><li>Ser informado del uso que se da a sus datos.</li><li>Presentar quejas ante la Superintendencia de Industria y Comercio.</li><li>Revocar la autorización y solicitar la supresión cuando proceda.</li></ul>
      <h2>5. Canal para consultas y reclamos</h2>
      <p><Pending v={c.email} label="correo para solicitudes de datos personales" /></p>
      <h2>6. Seguridad</h2>
      <p>Los documentos de verificación se almacenan de forma privada y solo acceden el titular y personal autorizado; las acciones sensibles quedan en un registro de auditoría inmutable.</p>
    </article>
  );
}
