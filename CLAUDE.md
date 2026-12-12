# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

UNI Ride: ride-sharing for verified Omani university students. Student drivers post trips, student riders book seats and pay (Thawani online, or cash). No tests or lint config exist yet.

## Layout
- `app/` Expo (React Native, TypeScript) mobile app. Run all commands from here.
- `supabase/migrations/` Postgres schema, RLS, and business-logic functions.
- `supabase/functions/` Deno edge functions (Thawani). Shared code in `_shared/thawani.ts`.
- `Thawani-ECommerce-API.yaml` Thawani's official API spec (UAT keys inside). The stoplight docs URL 404s; use this file.

## Commands (in `app/`)
```bash
npx expo start            # dev server (Expo Go)
npx tsc --noEmit          # typecheck: the only automated check today
npx expo install <pkg>    # always, never npm install <pkg>
```
Supabase (from repo root; project ref `fnrociojyoimkyfhmiub`): `npx supabase db push`, `npx supabase functions deploy <name>`. The webhook function must deploy with `--no-verify-jwt`.

`app/AGENTS.md` (Expo template) says to use Expo Router under `src/app/`. This project deliberately uses React Navigation tabs in `App.tsx` instead; do not mix the two. Its advice to check versioned Expo docs before using Expo APIs still applies.

## Architecture
**Auth gate (`app/App.tsx`):** `Root` routes by state from `src/session.tsx`: no session → `Auth`; profile not approved (or driver's `driver_details` not approved) → `Verify`; else role-specific tabs (rider: Trips/MyBookings, driver: PostTrip/Requests).

**The database is the backend.** Clients read through RLS and the views `trip_listing` / `booking_details`, and write only through `security definer` RPCs: `book_trip`, `respond_booking`, `cancel_booking`, `mark_cash_received`, `complete_booking`. Direct writes to `bookings` are revoked, and column-level grants stop users editing `status` fields. New write paths belong in a migration function, not in client code. Accepting a booking locks the trip row (`for update`) to prevent overselling seats.

**Signup:** trigger `handle_new_user` rejects emails whose domain is not in `universities` (format `StudentID@<short>.edu.om`), copies role/name/phone from signup metadata, and sets `student_id_no` from the email. Email verification uses a 6-digit OTP (dashboard email template must use `{{ .Token }}`). Admin approval is manual: set `status='approved'` on `profiles` (and `driver_details`) in the dashboard.

**Payments:** Thawani is called only from edge functions with the secret key. Flow: rider pays only after driver accepts → `create-thawani-session` (amount in baisa = OMR × 1000, min 100) → in-app browser → app calls `check-payment`. `thawani-webhook` (HMAC-SHA256 over `body-timestamp`) is a second trigger. Both end in `settle()`, which re-fetches the session from Thawani and checks `payment_status === "paid"` and `client_reference_id === booking id` before marking paid. Never mark paid from client or webhook data alone. `THAWANI_ENV=prod` switches from UAT to live hosts.

**Payouts:** Thawani pays UNI Ride, not drivers. Online-paid completed rides accumulate in view `driver_balances` (admin only); drivers are paid weekly by bank transfer on `app_settings.payout_weekday`, then `bookings.paid_out_at` is set manually. Cash rides never appear there.

## Conventions
- Trip `price_omr` is `numeric(6,3)`; Thawani needs integer baisa.
- Edge function secrets: `THAWANI_SECRET_KEY`, `THAWANI_PUBLISHABLE_KEY`, `THAWANI_WEBHOOK_SECRET`, `PAY_SUCCESS_URL`, `PAY_CANCEL_URL`, optional `THAWANI_ENV`.
- App env in `app/.env` (git-ignored): `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_KEY`.
- Code comments marked `shortcut:` or noted in migrations mark known limits (e.g. placeholder university list).

## Deployment notes (UAT setup)
- Supabase CLI here defaults to a local stack: pass `--remote` to `db push`, and `--yes` for hosted changes. On Windows PowerShell use `npx.cmd`.
- `THAWANI_WEBHOOK_SECRET` is a random value we generated, kept in git-ignored `supabase/.secrets.local` (Supabase cannot show it back). Thawani's merchant portal has its own webhook URL + secret fields: they must hold this same value and `https://fnrociojyoimkyfhmiub.supabase.co/functions/v1/thawani-webhook`. Not registered yet; payments still work without it because the app calls `check-payment` after the browser closes. Rotate: `supabase secrets set THAWANI_WEBHOOK_SECRET=...`, then update the portal.
- `PAY_SUCCESS_URL` / `PAY_CANCEL_URL` are currently Thawani's sample pages (`https://thw.om/success`, `/cancel`). Our own pages are in `docs/` (GitHub Pages serves only `/` or `/docs`) (static, any https host works). To switch: host `docs/`, then `supabase secrets set PAY_SUCCESS_URL=... PAY_CANCEL_URL=...`. No redeploy needed.
- Email OTP: Supabase dashboard > Authentication > Email Templates > "Confirm signup" body must contain `{{ .Token }}`.
