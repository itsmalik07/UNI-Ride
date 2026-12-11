import { settle } from "../_shared/thawani.ts";

// Deploy with --no-verify-jwt: Thawani cannot send a Supabase JWT. Auth is the HMAC signature.
const secret = Deno.env.get("THAWANI_WEBHOOK_SECRET")!;

async function hmacHex(text: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(text));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

Deno.serve(async (req) => {
  const body = await req.text();
  const ts = req.headers.get("thawani-timestamp") ?? "";
  const sig = req.headers.get("thawani-signature") ?? "";
  if (!ts || (await hmacHex(`${body}-${ts}`)) !== sig) return new Response("bad signature", { status: 401 });

  const evt = JSON.parse(body);
  if (evt.event_type === "checkout.completed" && evt.data?.client_reference_id) {
    await settle(evt.data.client_reference_id); // re-checks with Thawani before marking paid
  }
  return new Response("ok");
});
