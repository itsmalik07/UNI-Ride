-- UNI Ride v1 schema. Clients never write bookings or payment state directly: only the functions below do.

create table universities (
  id serial primary key,
  name text not null,
  email_domain text not null unique
);
-- student email format: StudentID@<short name>.edu.om. Add a row per supported university.
insert into universities (name, email_domain) values
  ('Sultan Qaboos University', 'squ.edu.om'),
  ('German University of Technology in Oman', 'gutech.edu.om'),
  ('University of Technology and Applied Sciences', 'utas.edu.om');

create type approval as enum ('pending', 'approved', 'rejected');

create table profiles (
  id uuid primary key references auth.users on delete cascade,
  role text not null check (role in ('rider', 'driver')),
  full_name text not null,
  phone text,
  university_id int not null references universities,
  student_id_no text,
  id_photo_path text,
  status approval not null default 'pending',
  created_at timestamptz not null default now()
);

create table driver_details (
  profile_id uuid primary key references profiles on delete cascade,
  licence_photo_path text,
  car_make text,
  car_plate text,
  seats int check (seats between 1 and 8),
  status approval not null default 'pending'
);

create table trips (
  id uuid primary key default gen_random_uuid(),
  driver_id uuid not null references profiles,
  origin text not null,
  destination text not null,
  depart_at timestamptz not null,
  seats_total int not null check (seats_total between 1 and 8),
  seats_left int not null check (seats_left >= 0),
  price_omr numeric(6,3) not null check (price_omr >= 0),
  status text not null default 'open' check (status in ('open', 'cancelled', 'done')),
  created_at timestamptz not null default now()
);
create index on trips (status, depart_at);

create table bookings (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references trips,
  rider_id uuid not null references profiles,
  status text not null default 'requested'
    check (status in ('requested', 'accepted', 'declined', 'cancelled', 'completed')),
  pay_method text not null check (pay_method in ('online', 'cash')),
  pay_status text not null default 'unpaid' check (pay_status in ('unpaid', 'paid', 'refunded')),
  thawani_session_id text,
  created_at timestamptz not null default now()
);
-- one live booking per rider per trip
create unique index on bookings (trip_id, rider_id) where status in ('requested', 'accepted', 'completed');

-- ---------- signup: enforce university email, build profile ----------
create function handle_new_user() returns trigger language plpgsql security definer set search_path = public as $$
declare uni int; r text;
begin
  select id into uni from universities where lower(split_part(new.email, '@', 2)) = email_domain;
  if uni is null then raise exception 'Use your university email address'; end if;
  r := coalesce(new.raw_user_meta_data->>'role', 'rider');
  if r not in ('rider', 'driver') then raise exception 'Bad role'; end if;
  insert into profiles (id, role, full_name, phone, university_id, student_id_no)
  values (new.id, r, coalesce(new.raw_user_meta_data->>'full_name', ''), new.raw_user_meta_data->>'phone',
          uni, split_part(new.email, '@', 1));
  if r = 'driver' then insert into driver_details (profile_id) values (new.id); end if;
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function handle_new_user();

create function is_approved() returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = auth.uid() and status = 'approved')
$$;

-- ---------- row level security ----------
alter table universities enable row level security;
alter table profiles enable row level security;
alter table driver_details enable row level security;
alter table trips enable row level security;
alter table bookings enable row level security;

create policy uni_read on universities for select using (true);
create policy profile_own on profiles for select using (id = auth.uid());
create policy profile_upd on profiles for update using (id = auth.uid());
create policy driver_own on driver_details for select using (profile_id = auth.uid());
create policy driver_upd on driver_details for update using (profile_id = auth.uid());
create policy trip_own on trips for select using (driver_id = auth.uid());
create policy trip_ins on trips for insert with check (
  driver_id = auth.uid() and is_approved()
  and exists (select 1 from driver_details where profile_id = auth.uid() and status = 'approved')
  and seats_left = seats_total and status = 'open');
create policy trip_upd on trips for update using (driver_id = auth.uid());
create policy booking_own on bookings for select using (
  rider_id = auth.uid() or exists (select 1 from trips t where t.id = trip_id and t.driver_id = auth.uid()));

-- users may only change their own details, never approval status or ownership
revoke update on profiles from authenticated, anon;
grant update (full_name, phone, id_photo_path) on profiles to authenticated;
revoke update on driver_details from authenticated, anon;
grant update (licence_photo_path, car_make, car_plate, seats) on driver_details to authenticated;
revoke update on trips from authenticated, anon;
grant update (status) on trips to authenticated;
revoke insert, update, delete on bookings from authenticated, anon;

-- ---------- read views (run as owner so riders can see driver name/car, but only if approved) ----------
create view trip_listing as
  select t.id, t.origin, t.destination, t.depart_at, t.seats_left, t.price_omr, t.status, t.driver_id,
         p.full_name as driver_name, d.car_make
  from trips t join profiles p on p.id = t.driver_id join driver_details d on d.profile_id = t.driver_id
  where is_approved() and t.status = 'open' and t.seats_left > 0 and t.depart_at > now();

create view booking_details as
  select b.id, b.trip_id, b.status, b.pay_method, b.pay_status, b.created_at,
         t.origin, t.destination, t.depart_at, t.price_omr, t.driver_id,
         dp.full_name as driver_name, b.rider_id, rp.full_name as rider_name, rp.phone as rider_phone
  from bookings b join trips t on t.id = b.trip_id
  join profiles dp on dp.id = t.driver_id join profiles rp on rp.id = b.rider_id
  where b.rider_id = auth.uid() or t.driver_id = auth.uid();

grant select on trip_listing, booking_details to authenticated;

-- ---------- booking actions ----------

create function book_trip(p_trip uuid, p_method text) returns uuid language plpgsql security definer set search_path = public as $$
declare bid uuid; t trips;
begin
  if not is_approved() then raise exception 'Account not approved yet'; end if;
  if p_method not in ('online', 'cash') then raise exception 'Bad pay method'; end if;
  select * into t from trips where id = p_trip;
  if t.id is null or t.status <> 'open' or t.seats_left < 1 or t.depart_at <= now() then raise exception 'Trip not available'; end if;
  if t.driver_id = auth.uid() then raise exception 'Cannot book your own trip'; end if;
  insert into bookings (trip_id, rider_id, pay_method) values (p_trip, auth.uid(), p_method) returning id into bid;
  return bid;
end $$;

create function respond_booking(p_booking uuid, p_accept boolean) returns void language plpgsql security definer set search_path = public as $$
declare t trips; b bookings;
begin
  select * into b from bookings where id = p_booking;
  select * into t from trips where id = b.trip_id for update;  -- lock row so two accepts cannot oversell
  if t.driver_id is distinct from auth.uid() then raise exception 'Not your trip'; end if;
  if b.status <> 'requested' then raise exception 'Already answered'; end if;
  if p_accept then
    if t.seats_left < 1 then raise exception 'No seats left'; end if;
    update trips set seats_left = seats_left - 1 where id = t.id;
    update bookings set status = 'accepted' where id = b.id;
  else
    update bookings set status = 'declined' where id = b.id;
  end if;
end $$;

create function cancel_booking(p_booking uuid) returns void language plpgsql security definer set search_path = public as $$
declare b bookings;
begin
  select * into b from bookings where id = p_booking and rider_id = auth.uid() for update;
  if b.id is null or b.status not in ('requested', 'accepted') then raise exception 'Cannot cancel'; end if;
  if b.pay_status = 'paid' then raise exception 'Paid bookings need a refund: contact support'; end if;
  if b.status = 'accepted' then update trips set seats_left = seats_left + 1 where id = b.trip_id; end if;
  update bookings set status = 'cancelled' where id = b.id;
end $$;

create function mark_cash_received(p_booking uuid) returns void language plpgsql security definer set search_path = public as $$
begin
  update bookings b set pay_status = 'paid'
  from trips t
  where b.id = p_booking and t.id = b.trip_id and t.driver_id = auth.uid()
    and b.pay_method = 'cash' and b.status = 'accepted' and b.pay_status = 'unpaid';
  if not found then raise exception 'Cannot mark paid'; end if;
end $$;

create function complete_booking(p_booking uuid) returns void language plpgsql security definer set search_path = public as $$
begin
  update bookings b set status = 'completed'
  from trips t
  where b.id = p_booking and t.id = b.trip_id and t.driver_id = auth.uid()
    and b.status = 'accepted' and b.pay_status = 'paid';
  if not found then raise exception 'Booking must be accepted and paid'; end if;
end $$;

revoke execute on all functions in schema public from public, anon;
grant execute on function is_approved(), book_trip(uuid, text), respond_booking(uuid, boolean), cancel_booking(uuid),
  mark_cash_received(uuid), complete_booking(uuid) to authenticated;

-- ---------- storage: private bucket, each user touches only their own folder ----------
insert into storage.buckets (id, name, public) values ('verification', 'verification', false);
create policy ver_ins on storage.objects for insert to authenticated
  with check (bucket_id = 'verification' and (storage.foldername(name))[1] = auth.uid()::text);
create policy ver_sel on storage.objects for select to authenticated
  using (bucket_id = 'verification' and (storage.foldername(name))[1] = auth.uid()::text);

-- Admin approval (v1): in the Supabase dashboard, review the files in bucket 'verification', then
--   update profiles set status='approved' where id='...';
--   update driver_details set status='approved' where profile_id='...';
