export type AuctionStatus = "scheduled" | "active" | "ended" | "cancelled" | "removed" | "pending_award";

export type Auction = {
  id: string;
  seller_id: string;
  title: string;
  description: string;
  category: string;
  images: string[];
  start_price: number;
  min_increment: number;
  starts_at: string;
  ends_at: string;
  status: AuctionStatus;
  current_price: number;
  bid_count: number;
  /** Solo «hay ganador»: quién lidera o ganó es privado (cada usuario consulta lo suyo con my_auction_state). */
  has_winner?: boolean;
  views: number;
  reported_count: number;
  /** Solo indica si hay reserva; el valor es privado del vendedor. */
  has_reserve?: boolean;
  asset_id?: string | null;
  location_city?: string | null;
  extension_seconds: number;
  award_mode: "automatic" | "conditional";
  award_deadline: string | null;
  created_at: string;
};

export type SpecField = { key: string; label: string; type: "number" | "text"; unit?: string };
export type Category = { slug: string; name: string; sort: number; active?: boolean; specs?: SpecField[] };

export type Asset = {
  id: string; owner_id: string; category: string; title: string; description: string;
  brand: string | null; model: string | null; year: number | null; serial_number: string | null;
  condition: string; location_city: string; location_detail: string | null;
  place_id: number | null; department: string | null; lat: number | null; lng: number | null; location_privacy: "exact" | "approximate" | "city";
  specs: Record<string, string | number>; images: string[];
  status: "draft" | "submitted" | "approved" | "rejected"; inspection_required: boolean;
  review_notes: string | null; reviewed_at: string | null; created_at: string;
};
export type AssetDoc = { id: string; asset_id: string; kind: string; storage_path: string; file_name: string; created_at: string };
export type ChecklistItem = { item: string; status: "ok" | "obs" | "fail"; note?: string };
export type Inspection = {
  id: string; asset_id: string; inspector_id: string | null; status: "requested" | "assigned" | "completed" | "cancelled";
  scheduled_at: string | null; completed_at: string | null; result: string | null;
  checklist: ChecklistItem[]; observations: string | null; report_path: string | null; report_sha256: string | null; created_at: string;
};

export type Profile = {
  id: string;
  full_name: string;
  phone: string | null;
  city: string | null;
  avatar_url: string | null;
  theme?: "light" | "dark" | "system" | null;
  role: "user" | "admin";
  suspended: boolean;
  person_type: "natural" | "juridica";
  document_type: string | null;
  document_number: string | null;
  address: string | null;
  wants_to_sell: boolean;
  verification_status: "unverified" | "pending" | "approved" | "rejected";
  verification_notes: string | null;
  created_at: string;
};

export type BidRow = { id: string; auction_id: string; amount: number; created_at: string; bidder_alias: string; is_mine: boolean; is_auto?: boolean };

export type Notification = {
  id: string; user_id: string; type: string; title: string; body: string;
  auction_id: string | null; read: boolean; created_at: string;
};

export type Place = { id: number; department: string; city: string; lat: number; lng: number; is_capital: boolean };
export type Accuracy = "exact" | "approximate" | "city";
/** Ubicación que el público puede ver (ya filtrada por la privacidad que eligió el vendedor). */
export type PublicGeo = { accuracy: Accuracy; lat: number; lng: number; city: string; department: string | null; address: string | null };
export type MapAuction = {
  id: string; title: string; image: string | null; price: number; bids: number; starts_at: string; ends_at: string; status: string;
  category: string; city: string; department: string | null; accuracy: Accuracy; lat: number; lng: number; distance_km: number | null;
};
