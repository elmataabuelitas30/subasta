"use server";
import { recordAccess } from "@/lib/accessLog";

/** El navegador avisa que hizo una puja (las pujas van directo a la base de datos, sin pasar por el servidor de la web). */
export async function logBid(kind: "bid" | "auto_bid", auctionId: string) {
  if (!/^[0-9a-f-]{36}$/i.test(auctionId)) return;
  await recordAccess(kind, auctionId);
}
