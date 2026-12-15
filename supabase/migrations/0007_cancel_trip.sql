-- Driver cancels a whole trip: live bookings are cancelled too. Paid online ones show up in refunds_due.
create function cancel_trip(p_trip uuid) returns void language plpgsql security definer set search_path = public as $$
declare t trips;
begin
  select * into t from trips where id = p_trip and driver_id = auth.uid() for update;
  if t.id is null or t.status <> 'open' then raise exception 'Cannot cancel'; end if;
  update bookings set status = 'cancelled' where trip_id = t.id and status in ('requested', 'accepted');
  update trips set status = 'cancelled' where id = t.id;
end $$;
revoke execute on function cancel_trip(uuid) from public, anon;
grant execute on function cancel_trip(uuid) to authenticated;

-- Cash is held by the driver, not us: only online payments are ours to refund.
create or replace view refunds_due as
  select b.id as booking_id, b.rider_id, p.full_name, p.phone, t.price_omr, b.status, b.thawani_session_id
  from bookings b join trips t on t.id = b.trip_id join profiles p on p.id = b.rider_id
  where b.pay_method = 'online' and b.pay_status = 'paid' and b.status in ('cancelled', 'declined');
