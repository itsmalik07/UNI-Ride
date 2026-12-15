import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

// THAWANI_ENV=prod switches to the live host; anything else uses UAT.
const prod = Deno.env.get("THAWANI_ENV") === "prod";
export const API = prod ? "https://checkout.thawani.om/api/v1" : "https://uatcheckout.thawani.om/api/v1";
export const PAY = prod ? "https://checkout.thawani.om/pay" : "https://uatcheckout.thawani.om/pay";
export const SECRET = Deno.env.get("THAWANI_SECRET_KEY")!;
export const PUBLISHABLE = Deno.env.get("THAWANI_PUBLISHABLE_KEY")!;

export const admin = () =>
  createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

export async function thawani(path: string, init?: RequestInit) {
  const r = await fetch(API + path, {
    ...init,
    headers: { "Content-Type": "application/json", "thawani-api-key": SECRET },
  });
  const j = await r.json();
  if (!r.ok || j.success === false) throw new Error(`Thawani ${r.status}: ${j.description ?? "error"}`);
  return j.data;
}

// Ask Thawani (never trust the client or the webhook body alone), then mark the booking paid.
// Paid is recorded even if the booking was cancelled meanwhile (money was taken): view refunds_due lists those.
export async function settle(bookingId: string): Promise<boolean> {
  const db = admin();
  const { data: b } = await db.from("bookings").select("id, thawani_session_id, pay_status").eq("id", bookingId).single();
  if (!b?.thawani_session_id) return false;
  if (b.pay_status === "paid") return true;
  const s = await thawani(`/checkout/session/${b.thawani_session_id}`);
  if (s.payment_status !== "paid" || s.client_reference_id !== bookingId) return false;
  await db.from("bookings").update({ pay_status: "paid" }).eq("id", bookingId).eq("pay_status", "unpaid");
  return true;
}
