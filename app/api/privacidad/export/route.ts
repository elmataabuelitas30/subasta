import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

// Descarga de la copia de los datos del titular. La función SQL solo devuelve los datos del usuario con sesión.
export async function GET() {
  const sb = await createClient();
  const { data: u } = await sb.auth.getUser();
  if (!u.user) return NextResponse.json({ error: "Inicia sesión" }, { status: 401 });
  const { data, error } = await sb.rpc("export_my_data");
  if (error) return NextResponse.json({ error: "No se pudo generar la copia" }, { status: 500 });
  const email = u.user.email ?? null;
  const body = JSON.stringify({ correo: email, ...(data as object) }, null, 2);
  return new NextResponse(body, {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="mis-datos-ingeserve-${new Date().toISOString().slice(0, 10)}.json"`,
      "Cache-Control": "no-store",
    },
  });
}
