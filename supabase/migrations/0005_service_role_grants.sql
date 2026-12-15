-- Edge functions use the service_role key; newer Supabase projects do not auto-grant it table privileges (same cause as 0003).
grant select, update on bookings to service_role;
grant select on trips, profiles to service_role;
