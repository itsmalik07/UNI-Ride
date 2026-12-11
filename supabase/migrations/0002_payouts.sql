-- Thawani pays UNI Ride; drivers are paid weekly by bank transfer. Track what is owed.
alter table bookings add column paid_out_at timestamptz;

create table app_settings (key text primary key, value text not null);
insert into app_settings values ('payout_weekday', 'Sunday');
alter table app_settings enable row level security;
create policy settings_read on app_settings for select using (true);

-- Owed = completed, paid online bookings not yet paid out. Cash never enters this: driver already holds it.
-- No grants: view is for the admin (dashboard / service role) only.
create view driver_balances as
  select t.driver_id, p.full_name, p.phone, count(*) as rides, sum(t.price_omr) as owed_omr
  from bookings b join trips t on t.id = b.trip_id join profiles p on p.id = t.driver_id
  where b.pay_method = 'online' and b.pay_status = 'paid' and b.status = 'completed' and b.paid_out_at is null
  group by t.driver_id, p.full_name, p.phone;
revoke all on driver_balances from anon, authenticated;

-- Driver sees own balance in the app.
create function my_balance() returns numeric language sql stable security definer set search_path = public as $$
  select coalesce(sum(t.price_omr), 0) from bookings b join trips t on t.id = b.trip_id
  where t.driver_id = auth.uid() and b.pay_method = 'online' and b.pay_status = 'paid'
    and b.status = 'completed' and b.paid_out_at is null
$$;
revoke execute on function my_balance() from public, anon;
grant execute on function my_balance() to authenticated;

-- Admin weekly run (SQL editor): select * from driver_balances; pay them; then
--   update bookings set paid_out_at = now() where id in (select b.id from bookings b join trips t on t.id=b.trip_id
--     where t.driver_id = '<driver>' and b.pay_method='online' and b.pay_status='paid' and b.status='completed' and b.paid_out_at is null);
