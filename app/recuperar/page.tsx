import type { Metadata } from "next";
import { ForgotForm } from "@/components/AuthForms";

export const metadata: Metadata = { title: "Recuperar contraseña" };

export default function Page() {
  return (
    <div className="container-x flex justify-center py-14">
      <div className="card w-full max-w-md p-8">
        <h1 className="text-2xl font-bold">Recuperar contraseña</h1>
        <p className="mb-6 mt-1 text-sm text-muted">Te enviaremos un enlace para crear una nueva.</p>
        <ForgotForm />
      </div>
    </div>
  );
}
