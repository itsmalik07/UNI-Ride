import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { admin, PAY, PUBLISHABLE, thawani } from "../_shared/thawani.ts";

const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, content-type" };
const out = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    // Identify the caller from their JWT.
    const userDb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } },
    });
    const { data: { user } } = await userDb.auth.getUser();
    if (!user) return out({ error: "Not signed in" }, 401);

    const { booking_id } = await req.json();
    const db = admin();
    const { data: b } = await db
      .from("bookings")
      .select("id, rider_id, status, pay_method, pay_status, trips(origin, destination, price_omr)")
      .eq("id", booking_id).single();
    if (!b || b.rider_id !== user.id) return out({ error: "Booking not found" }, 404);
    if (b.pay_method !== "online" || b.status !== "accepted" || b.pay_status !== "unpaid")
      return out({ error: "Booking is not payable" }, 400);

    const trip = b.trips as unknown as { origin: string; destination: string; price_omr: number };
    const baisa = Math.round(Number(trip.price_omr) * 1000); // OMR has 1000 baisa
    if (baisa < 100) return out({ error: "Thawani minimum is 0.100 OMR" }, 400);

    const session = await thawani("/checkout/session", {
      method: "POST",
      body: JSON.stringify({
        client_reference_id: b.id,
        mode: "payment",
        products: [{ name: `${trip.origin} to ${trip.destination}`.slice(0, 40), quantity: 1, unit_amount: baisa }],
        success_url: Deno.env.get("PAY_SUCCESS_URL"),
        cancel_url: Deno.env.get("PAY_CANCEL_URL"),
        metadata: { booking_id: b.id },
      }),
    });
    await db.from("bookings").update({ thawani_session_id: session.session_id }).eq("id", b.id);
    return out({ url: `${PAY}/${session.session_id}?key=${PUBLISHABLE}` });
  } catch (e) {
    return out({ error: String(e) }, 500);
  }
});
