import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { settle } from "../_shared/thawani.ts";

const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, content-type" };
const out = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

// App calls this after the payment browser closes. Webhook may arrive later or never; this is the backup.
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const userDb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } },
    });
    const { data: { user } } = await userDb.auth.getUser();
    if (!user) return out({ error: "Not signed in" }, 401);
    const { booking_id } = await req.json();
    // RLS: only the rider or the driver can see this booking.
    const { data: own } = await userDb.from("bookings").select("id").eq("id", booking_id).maybeSingle();
    if (!own) return out({ error: "Booking not found" }, 404);
    return out({ paid: await settle(booking_id) });
  } catch (e) {
    return out({ error: String(e) }, 500);
  }
});
