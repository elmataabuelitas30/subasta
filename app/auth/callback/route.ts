import { NextResponse, type NextRequest } from "next/server";
import type { EmailOtpType } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";

// Destino de los enlaces del correo: verificación de cuenta y recuperación de contraseña.
export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const code = searchParams.get("code");
  const tokenHash = searchParams.get("token_hash");
  const type = searchParams.get("type") as EmailOtpType | null;
  const nextRaw = searchParams.get("next") ?? "/panel";
  const next = nextRaw.startsWith("/") && !nextRaw.startsWith("//") ? nextRaw : "/panel";

  const sb = await createClient();
  let error: { message: string } | null = null;
  if (code) ({ error } = await sb.auth.exchangeCodeForSession(code));
  else if (tokenHash && type) ({ error } = await sb.auth.verifyOtp({ type, token_hash: tokenHash }));
  else error = { message: "missing" };

  if (error) return NextResponse.redirect(`${origin}/login?error=link`);
  return NextResponse.redirect(`${origin}${next}`);
}
