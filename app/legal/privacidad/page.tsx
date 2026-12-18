import type { Metadata } from "next";
import Link from "next/link";
import { DraftNotice, getCompany, Pending } from "@/components/LegalDraft";

export const metadata: Metadata = { title: "Política de tratamiento de datos personales" };

export default async function Page() {
  const c = await getCompany();
  return (
    <article className="container-x max-w-3xl py-12 leading-relaxed [&_h2]:mb-2 [&_h2]:mt-8 [&_h2]:text-xl [&_h2]:font-semibold [&_li]:ml-5 [&_li]:list-disc">
      <h1 className="text-3xl font-semibold">Política de tratamiento de datos personales</h1>
      <p className="mb-6 mt-1 text-sm text-muted">Ley 1581 de 2012, Decreto 1074 de 2015 y normas que la reglamentan · Versión: borrador-1</p>
      <DraftNotice />
      <p className="mb-6"><Link href="/documento/politica/privacidad" className="btn-ghost">Ver y descargar en PDF</Link></p>
      <h2>1. Responsable del tratamiento</h2>
      <p><Pending v={c.legal_name} label="razón social" />, NIT <Pending v={c.nit} label="NIT" />, domicilio en <Pending v={c.address} label="dirección" />, {c.city ?? "Bogotá D.C."}. Correo: <Pending v={c.email} label="correo de contacto" />. Teléfono: <Pending v={c.phone} label="teléfono" />. Estos datos deben ser completados y verificados por la empresa.</p>
      <h2>2. Datos que recolectamos</h2>
      <ul><li>Identificación: nombre, tipo y número de documento, NIT y datos del representante legal.</li><li>Contacto: correo, teléfono, dirección y ciudad.</li><li>Documentos de verificación (documento de identidad, RUT, Cámara de Comercio, certificación bancaria), guardados en almacenamiento privado.</li><li>Actividad en la plataforma: ofertas, publicaciones, operaciones y registros de auditoría.</li><li>Datos técnicos: dirección IP y navegador al aceptar documentos y autorizaciones.</li></ul>
      <h2>3. Finalidades</h2>
      <p><strong>Necesarias</strong> (requeridas para crear y administrar la cuenta): verificar identidad, operar subastas y compraventas, prevenir fraude, cumplir obligaciones legales y contractuales, y comunicaciones de servicio.</p>
      <p><strong>Opcionales</strong> (independientes y voluntarias; no condicionan tu cuenta): comunicaciones comerciales y publicidad. Puedes otorgarlas o retirarlas en cualquier momento.</p>
      <h2>4. Derechos del titular</h2>
      <ul><li>Conocer, actualizar y rectificar sus datos.</li><li>Solicitar prueba de la autorización otorgada.</li><li>Ser informado del uso que se da a sus datos.</li><li>Presentar quejas ante la Superintendencia de Industria y Comercio.</li><li>Revocar la autorización y solicitar la supresión cuando proceda legalmente (no procede sobre información que deba conservarse por deber legal o contractual, como registros de operaciones y de auditoría).</li><li>Acceder en forma gratuita a sus datos personales.</li></ul>
      <h2>5. Procedimiento para consultas y reclamos</h2>
      <p>Desde tu cuenta, en <Link href="/panel/privacidad" className="font-medium text-brand underline">Privacidad y datos personales</Link>, puedes consultar y descargar tus datos, retirar autorizaciones opcionales y radicar solicitudes de consulta, actualización, corrección, supresión o revocatoria; cada solicitud queda registrada y se responde por el mismo medio. Plazos de respuesta: [Pendiente: confirmar con asesoría jurídica conforme a la ley]. Canal alterno: <Pending v={c.email} label="correo para solicitudes de datos personales" />.</p>
      <h2>6. Seguridad</h2>
      <p>Los documentos de verificación se almacenan de forma privada y solo acceden el titular y personal autorizado; las acciones sensibles quedan en un registro de auditoría inmutable. El acceso a los datos se controla en la base de datos (Row Level Security).</p>
      <h2>7. Cookies</h2>
      <p>Consulta la <Link href="/legal/cookies" className="font-medium text-brand underline">política de cookies</Link>.</p>
    </article>
  );
}
