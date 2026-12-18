import { timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { emailEnabled, sendEmail } from "@/lib/email";

export const dynamic = "force-dynamic";

// Se llama cada pocos minutos (Vercel Cron o cualquier scheduler) con: Authorization: Bearer $CRON_SECRET
// 1) cierra subastas vencidas y elige ganador  2) envía por correo las notificaciones pendientes.
export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  const given = Buffer.from(request.headers.get("authorization") ?? "");
  const want = Buffer.from(`Bearer ${secret ?? ""}`);
  if (!secret || given.length !== want.length || !timingSafeEqual(given, want)) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const sb = createAdminClient();
  const { data: closed, error } = await sb.rpc("tick_auctions");
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  let emailed = 0;
  if (emailEnabled()) {
    const since = new Date(Date.now() - 24 * 3600e3).toISOString();
    const { data: pending } = await sb.from("notifications")
      .select("id, user_id, title, body, auction_id, type")
      .is("emailed_at", null).neq("type", "new_bid").gte("created_at", since).limit(50);
    for (const n of pending ?? []) {
      try {
        const { data: u } = await sb.auth.admin.getUserById(n.user_id);
        if (u.user?.email) {
          await sendEmail(u.user.email, n.title, n.body, n.auction_id ? `/subasta/${n.auction_id}` : undefined);
          emailed++;
        }
        await sb.from("notifications").update({ emailed_at: new Date().toISOString() }).eq("id", n.id);
      } catch { /* queda pendiente y se reintenta en la siguiente ejecución */ }
    }
  }
  return NextResponse.json({ closed, emailed });
}
