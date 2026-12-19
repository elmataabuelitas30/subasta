"use server";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import { ADULT_VERSION } from "@/lib/legal";

export type LegalResult = { error?: string; ok?: string } | undefined;

/** El usuario (con sesión) declara mayoría de edad y capacidad legal; queda evidencia con fecha, IP y navegador. */
export async function declareAdult(_: LegalResult, f: FormData): Promise<LegalResult> {
  if (f.get("adult") !== "on") return { error: "Marca la casilla para declarar que eres mayor de edad y tienes capacidad legal." };
  const h = await headers();
  const ip = (h.get("x-forwarded-for") ?? "").split(",")[0].trim() || h.get("x-real-ip") || "";
  const sb = await createClient();
  const { error } = await sb.rpc("declare_adult", { p_ip: ip, p_ua: h.get("user-agent") ?? "", p_version: ADULT_VERSION });
  if (error) return { error: "No se pudo guardar la declaración. Inicia sesión e inténtalo de nuevo." };
  revalidatePath("/", "layout");
  return { ok: "Declaración registrada. Ya puedes participar en las subastas." };
}

const KEYS = ["sale_model", "owner_kind", "publication_by", "delivery_by", "warranty_by", "warranty_note", "invoicing_by", "owner_name"] as const;

/** Solo administradores: define quién es quién en la publicación. La base de datos lo valida y lo audita. */
export async function saveAuctionLegal(auctionId: string, _: LegalResult, f: FormData): Promise<LegalResult> {
  const data: Record<string, string> = {};
  for (const k of KEYS) data[k] = String(f.get(k) ?? "").trim();
  if (data.owner_kind === "other" && data.owner_name.length < 2) return { error: "Escribe el nombre del propietario (tercero)." };
  if (data.sale_model === "own" && data.owner_kind && data.owner_kind !== "ingeserve") return { error: "Si INGESERVE vende un activo propio, el propietario es INGESERVE." };
  const sb = await createClient();
  const { error } = await sb.rpc("set_auction_legal", { p_auction: auctionId, p: data });
  if (error) return { error: error.message.includes("administrador") ? "Solo un administrador puede editar esta ficha." : "No se pudo guardar la ficha. Revisa los datos." };
  revalidatePath(`/subasta/${auctionId}`);
  return { ok: "Ficha jurídica guardada." };
}
