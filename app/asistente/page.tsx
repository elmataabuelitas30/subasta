import type { Metadata } from "next";
import { getUser } from "@/lib/queries";
import { AssistantChat } from "@/components/AssistantChat";

export const metadata: Metadata = { title: "Asistente de INGESERVE" };

export default async function Page() {
  const user = await getUser();
  return (
    <div className="container-x max-w-4xl py-10">
      <h1 className="text-2xl font-semibold sm:text-3xl">Asistente de INGESERVE</h1>
      <p className="mb-6 mt-1 text-muted">Pregunta por maquinaria y subastas. Consulta la base de datos real y muestra tarjetas con foto, precio y enlace.</p>
      <AssistantChat loggedIn={!!user} />
    </div>
  );
}
