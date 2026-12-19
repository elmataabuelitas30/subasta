import { headers } from "next/headers";
import { createClient } from "@/lib/supabase/server";

export type AccessEvent = "login" | "logout" | "bid" | "auto_bid" | "asset_submit" | "auction_create";

/** Guarda la IP y el navegador del usuario en el registro de accesos (seguridad). Nunca interrumpe la acción principal. */
export async function recordAccess(event: AccessEvent, ref?: string) {
  try {
    const h = await headers();
    const ip = (h.get("x-forwarded-for") ?? "").split(",")[0].trim() || h.get("x-real-ip") || "";
    const sb = await createClient();
    await sb.rpc("log_access", { p_event: event, p_ip: ip, p_ua: h.get("user-agent") ?? "", p_ref: ref ?? null });
  } catch { /* el registro es complementario */ }
}
