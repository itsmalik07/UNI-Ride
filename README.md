# UNI Ride

A ride-sharing app for university students in Oman.

## The problem
Most students live far from their university, and many have no car, no driving licence, or both. At the start and end of each weekend they post in the university WhatsApp group asking for a ride. This often fails: messages go unanswered, plans change at the last minute, and drivers sometimes are not paid.

## The idea
Students who already drive to the same university offer their empty seats to other students. Drivers earn money from a trip they make anyway. Riders get a reliable, bookable ride with a clear price.

## Accounts
The app is for students only. Both account types sign up with their university email (`StudentID@squ.edu.om`, `utas.edu.om`, `gutech.edu.om`, and so on), confirm it with a 6-digit code, and upload a student ID photo that an admin approves.

- **Rider:** browses upcoming trips, books a seat, and pays.
- **Driver:** also uploads a driving licence and car details for approval. Drivers post trips with route, date and time, seats, and price per seat. They accept or decline booking requests.

## How a ride works
1. The driver posts a trip.
2. A rider requests a seat and chooses to pay online or in cash.
3. The driver accepts or declines.
4. If the booking is accepted and paid online, the rider pays through Thawani Pay. If paid in cash, the driver marks the cash as received.
5. After the ride the driver marks it done.

## Payments
- **Online:** through Thawani Pay. The money goes to UNI Ride first.
- **Driver payouts:** drivers are paid each week, on a day set in the app settings, for their completed online rides. The app shows each driver what they are owed.
- **Cash:** available as a backup. The driver keeps the cash, so it is not part of the weekly payout.

## Tech
- Mobile app: Expo (React Native) with TypeScript, for Android and iOS, in `app/`.
- Backend: Supabase (Postgres, auth, storage, edge functions) in `supabase/`.
- Payments: Thawani Pay checkout API (`Thawani-ECommerce-API.yaml`).

See `CLAUDE.md` for setup commands and architecture notes.

## Status
Early development. The first version is written but has not yet been tested against a live Supabase project or the Thawani sandbox.

## Not in version 1
Live GPS tracking, in-app chat, ratings, a platform commission, automated driver payouts, and Arabic language support.
