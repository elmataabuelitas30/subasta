import type { Metadata } from "next";
import { ResetForm } from "@/components/AuthForms";

export const metadata: Metadata = { title: "Nueva contraseña" };

export default function Page() {
  return (
    <div className="container-x flex justify-center py-14">
      <div className="card w-full max-w-md p-8">
        <h1 className="text-2xl font-bold">Crea tu nueva contraseña</h1>
        <div className="mt-6"><ResetForm /></div>
      </div>
    </div>
  );
}
