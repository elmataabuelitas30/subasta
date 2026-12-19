import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { LoginForm } from "@/components/AuthForms";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Ingresar" };

export default async function Page({ searchParams }: { searchParams: Promise<{ next?: string; error?: string; ok?: string }> }) {
  const sp = await searchParams;
  const { data: { user } } = await (await createClient()).auth.getUser();
  if (user) redirect(/^\/(?![\/\\])[^\r\n]*$/.test(sp.next ?? "") ? sp.next! : "/panel"); // ya hay sesión: no se vuelve a pedir
  return (
    <div className="container-x flex justify-center py-14">
      <div className="card w-full max-w-md p-8">
        <h1 className="text-2xl font-bold">Ingresar</h1>
        <p className="mb-6 mt-1 text-sm text-muted">Entra para pujar, seguir subastas y vender.</p>
        {sp.ok === "clave" && <p role="status" className="mb-4 rounded-lg bg-green-50 px-3.5 py-2.5 text-sm font-medium text-ok">Tu contraseña se actualizó. Ingresa con la nueva.</p>}
        {sp.error && <p role="alert" className="mb-4 rounded-lg bg-red-50 px-3.5 py-2.5 text-sm font-medium text-hot">El enlace expiró o no es válido. Solicita uno nuevo.</p>}
        <LoginForm next={sp.next} />
        <p className="mt-6 text-center text-sm text-muted">¿Primera vez? <Link href="/registro" className="font-semibold text-brand hover:underline">Crea tu cuenta</Link></p>
      </div>
    </div>
  );
}
