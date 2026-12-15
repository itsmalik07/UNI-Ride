-- Newer Supabase projects do not auto-grant table privileges to API roles; RLS still limits rows.
grant select on universities, profiles, driver_details, trips, bookings to authenticated;
grant insert on trips to authenticated;
