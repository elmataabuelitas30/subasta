export type AuctionStatus = "scheduled" | "active" | "ended" | "cancelled" | "removed";

export type Auction = {
  id: string;
  seller_id: string;
  title: string;
  description: string;
  category: string;
  images: string[];
  start_price: number;
  reserve_price: number | null;
  min_increment: number;
  starts_at: string;
  ends_at: string;
  status: AuctionStatus;
  current_price: number;
  bid_count: number;
  leader_id: string | null;
  winner_id: string | null;
  views: number;
  reported_count: number;
  created_at: string;
};

export type Category = { slug: string; name: string; sort: number };

export type Profile = {
  id: string;
  full_name: string;
  phone: string | null;
  city: string | null;
  avatar_url: string | null;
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

export type BidRow = { id: string; auction_id: string; amount: number; created_at: string; bidder_alias: string; is_mine: boolean };

export type Notification = {
  id: string; user_id: string; type: string; title: string; body: string;
  auction_id: string | null; read: boolean; created_at: string;
};
