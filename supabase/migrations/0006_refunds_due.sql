-- A rider can pay a Thawani session after cancelling; settle() records the money as paid (it was taken),
-- so those rows show up here for a manual refund in the Thawani portal. Admin only, like driver_balances.
-- After refunding: update bookings set pay_status = 'refunded' where id = '<id>';
create view refunds_due as
  select b.id as booking_id, b.rider_id, p.full_name, p.phone, t.price_omr, b.status, b.thawani_session_id
  from bookings b join trips t on t.id = b.trip_id join profiles p on p.id = b.rider_id
  where b.pay_status = 'paid' and b.status in ('cancelled', 'declined');
revoke all on refunds_due from anon, authenticated;
