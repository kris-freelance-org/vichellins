-- Public settings contain no credentials or private notification recipients.
insert into settings (key, value) values ('workspace.booking', '{"deposit_percent":50}') on conflict do nothing;
-- Replace only the former default copy; retain any client-written introductions.
update site_settings set value=jsonb_set(value,'{values,intro}',to_jsonb('Choose your visit date and transfer the deposit below. Staff will verify your payment to confirm your spot. Pay the remaining balance when you arrive.'::text))
  where key='page:booking' and value#>>'{values,intro}'='Reserve a seat for the day you want to visit. Pay when you arrive by cash, transfer or POS. We''ll have your name waiting.';
update site_settings set value=jsonb_set(value,'{values,instructions}',to_jsonb(E'Bring a valid ID and your booking reference.\nPay any remaining balance on arrival by cash, bank transfer or POS.\nNeed to change your date? Message us on WhatsApp.'::text))
  where key='page:booking-success' and value#>>'{values,instructions}'=E'Bring a valid ID at the door.\nPay on arrival by cash, bank transfer or POS.\nNeed to change your date? Message us on WhatsApp.';
create policy "public reads social and booking settings" on settings for select
  using (key in ('store.social', 'workspace.booking'));
create policy "commerce reads notification settings" on settings for select
  using (key = 'notifications.whatsapp' and is_staff());
create policy "commerce inserts booking settings" on settings for insert
  with check (key in ('store.social','workspace.booking','notifications.whatsapp') and is_staff());
create policy "commerce updates booking settings" on settings for update
  using (key in ('store.social','workspace.booking','notifications.whatsapp') and is_staff())
  with check (key in ('store.social','workspace.booking','notifications.whatsapp') and is_staff());
create policy "commerce inserts bank details" on settings for insert
  with check (key='payment.bank_account' and is_staff());
create policy "commerce updates bank details" on settings for update
  using (key='payment.bank_account' and is_staff()) with check (key='payment.bank_account' and is_staff());

alter table workspace_bookings
  add column access_token uuid not null default gen_random_uuid(),
  add column total_amount integer not null default 5000 check (total_amount > 0),
  add column deposit_percent integer not null default 50 check (deposit_percent between 1 and 100),
  add column deposit_amount integer not null default 2500 check (deposit_amount > 0 and deposit_amount <= total_amount),
  add column payment_reference text not null default '',
  add column whatsapp_opt_in boolean not null default false,
  add column deposit_method text,
  add column balance_method text,
  add column checked_in_at timestamptz,
  add column checked_in_by uuid references auth.users(id) on delete set null;

-- Legacy confirmed bookings already represented full payment and attendance.
update workspace_bookings b set checked_in_at = coalesce(b.confirmed_at,b.created_at),
  total_amount = greatest(1,s.amount), deposit_amount = greatest(1,s.amount), deposit_percent = 100
  from workspace_subscriptions s where b.subscription_id=s.id and b.status='confirmed';
update workspace_bookings set total_amount=coalesce((select (value#>>'{values,day_price}')::integer from site_settings where key='page:workspace'),5000),
  deposit_amount=ceil(coalesce((select (value#>>'{values,day_price}')::integer from site_settings where key='page:workspace'),5000)::numeric/2)::integer
  where status='pending';

-- Only the RPCs below can create/transition online bookings. No client can
-- choose their own price, mark themselves paid, or bypass the deposit stage.
drop policy "public creates bookings" on workspace_bookings;
drop policy "staff manage bookings" on workspace_bookings;
create policy "commerce reads bookings" on workspace_bookings for select using (is_staff());

create table admin_notifications (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  body text not null,
  href text not null,
  created_at timestamptz not null default now(),
  read_at timestamptz
);
alter table admin_notifications enable row level security;
create policy "commerce reads notifications" on admin_notifications for select using (is_staff());

create table whatsapp_outbox (
  id uuid primary key default gen_random_uuid(),
  event_key text not null unique,
  recipient text not null,
  template_kind text not null check (template_kind in ('booking_confirmed','admin_notification')),
  parameters jsonb not null,
  status text not null default 'queued' check (status in ('queued','sending','accepted','failed','cancelled')),
  attempts integer not null default 0,
  last_error text,
  provider_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table whatsapp_outbox enable row level security;
grant select,update on whatsapp_outbox to service_role;
create policy "commerce reads message status" on whatsapp_outbox for select using (is_staff());

create function notify_admin(p_title text, p_body text, p_href text) returns void
language plpgsql security definer set search_path=public as $$
declare v_id uuid; v_settings jsonb;
begin
  insert into admin_notifications(title,body,href) values(p_title,p_body,p_href) returning id into v_id;
  select value into v_settings from settings where key='notifications.whatsapp';
  if coalesce((v_settings->>'enabled')::boolean,false) and coalesce(v_settings->>'phone','') ~ '^[1-9][0-9]{7,14}$' then
    insert into whatsapp_outbox(event_key,recipient,template_kind,parameters)
    values('notification:'||v_id,v_settings->>'phone','admin_notification',jsonb_build_array(p_title,p_body,p_href));
  end if;
end; $$;
revoke all on function notify_admin(text,text,text) from public,anon,authenticated;

create function workspace_booking_event() returns trigger
language plpgsql security definer set search_path=public as $$
begin
  if TG_OP='INSERT' then
    perform notify_admin('Workspace deposit to verify',new.name||' requested '||new.booking_date||'. Verify NGN '||new.deposit_amount||' using reference: '||new.payment_reference,'/admin/workspace');
  elsif new.status='confirmed' and old.status='pending' then
    perform notify_admin('Workspace booking confirmed',new.name||' is booked for '||new.booking_date||'. Balance: NGN '||(new.total_amount-new.deposit_amount),'/admin/workspace');
    if new.whatsapp_opt_in then
      insert into whatsapp_outbox(event_key,recipient,template_kind,parameters)
      values('booking-confirmed:'||new.id,new.phone,'booking_confirmed',jsonb_build_array(new.name,new.id::text,new.booking_date::text,new.deposit_amount::text,(new.total_amount-new.deposit_amount)::text));
    end if;
  elsif new.checked_in_at is not null and old.checked_in_at is null then
    perform notify_admin('Workspace guest checked in',new.name||' arrived. Full payment recorded: NGN '||new.total_amount,'/admin/workspace');
  elsif new.status is distinct from old.status then
    update whatsapp_outbox set status='cancelled',updated_at=now(),last_error='Booking closed before confirmation was sent.'
      where event_key='booking-confirmed:'||new.id and status in ('queued','failed');
    perform notify_admin('Workspace booking '||replace(new.status::text,'_',' '),new.name||' / '||new.booking_date,'/admin/workspace');
  end if;
  return new;
end; $$;
create trigger workspace_booking_notifications after insert or update on workspace_bookings
  for each row execute function workspace_booking_event();

create function order_notification_event() returns trigger
language plpgsql security definer set search_path=public as $$
begin
  if TG_OP='INSERT' then
    perform notify_admin('New order '||new.order_number,new.customer_name||' placed an order. Open the order to review items and payment.','/admin/orders/'||new.id);
  elsif new.status is distinct from old.status or new.payment_status is distinct from old.payment_status then
    perform notify_admin('Order '||new.order_number||' updated',new.status||' / payment '||new.payment_status,'/admin/orders/'||new.id);
  end if;
  return new;
end; $$;
create trigger order_notifications after insert or update on orders for each row execute function order_notification_event();

create function request_workspace_booking(p_name text,p_phone text,p_email text,p_date date,p_notes text,p_reference text,p_opt_in boolean,p_expected_total integer,p_expected_percent integer) returns jsonb
language plpgsql security definer set search_path=public as $$
declare v_total integer; v_percent integer; v_booking workspace_bookings;
begin
  if length(trim(p_name)) not between 2 and 120 or p_phone !~ '^234[789][01][0-9]{8}$'
    or length(p_email)>120 or (p_email<>'' and p_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$')
    or p_date is null or p_date < (now() at time zone 'Africa/Lagos')::date
    or length(trim(p_reference)) not between 3 and 120 or length(p_notes)>500
    or p_name is null or p_phone is null or p_reference is null then raise exception 'Invalid booking details'; end if;
  select coalesce((value#>>'{values,day_price}')::integer,5000) into v_total from site_settings where key='page:workspace';
  v_total := coalesce(v_total,5000);
  select (value->>'deposit_percent')::integer into v_percent from settings where key='workspace.booking';
  v_percent := coalesce(v_percent,50);
  if v_total<=0 or v_percent not between 1 and 100 then raise exception 'Bookings are temporarily unavailable'; end if;
  if p_expected_total is distinct from v_total or p_expected_percent is distinct from v_percent then
    raise exception 'Booking price changed. Refresh this page before transferring.';
  end if;
  insert into workspace_bookings(name,phone,email,booking_date,notes,total_amount,deposit_percent,deposit_amount,payment_reference,whatsapp_opt_in)
  values(trim(p_name),p_phone,coalesce(p_email,''),p_date,coalesce(p_notes,''),v_total,v_percent,ceil(v_total::numeric*v_percent/100)::integer,trim(p_reference),coalesce(p_opt_in,false)) returning * into v_booking;
  return jsonb_build_object('id',v_booking.id,'token',v_booking.access_token);
end; $$;
revoke all on function request_workspace_booking(text,text,text,date,text,text,boolean,integer,integer) from public;
grant execute on function request_workspace_booking(text,text,text,date,text,text,boolean,integer,integer) to anon,authenticated;

create function get_workspace_booking(p_id uuid,p_token uuid) returns jsonb
language sql stable security definer set search_path=public as $$
  select jsonb_build_object('id',id,'name',name,'booking_date',booking_date,'status',status,'total_amount',total_amount,
    'deposit_amount',deposit_amount,'checked_in_at',checked_in_at,'confirmed_at',confirmed_at,'whatsapp_opt_in',whatsapp_opt_in)
  from workspace_bookings where id=p_id and access_token=p_token;
$$;
revoke all on function get_workspace_booking(uuid,uuid) from public;
grant execute on function get_workspace_booking(uuid,uuid) to anon,authenticated;

create function handle_workspace_booking(p_id uuid,p_action text,p_amount integer default null,p_method text default null) returns void
language plpgsql security definer set search_path=public as $$
declare b workspace_bookings; v_member uuid; v_sub uuid;
begin
  if not is_staff() then raise exception 'Not authorized'; end if;
  select * into b from workspace_bookings where id=p_id for update;
  if not found then raise exception 'Booking not found'; end if;
  if b.status not in ('pending','confirmed') or b.checked_in_at is not null then raise exception 'This booking has already been handled'; end if;
  if p_action in ('deposit','check_in') then
    if p_method is null or p_method not in ('cash','transfer','pos','card','other') then raise exception 'Choose a payment method'; end if;
    if p_action='deposit' then
      if b.status<>'pending' then raise exception 'Deposit already confirmed'; end if;
      if b.booking_date < (now() at time zone 'Africa/Lagos')::date then raise exception 'Visit date has passed'; end if;
      if p_amount is distinct from b.deposit_amount then raise exception 'Record the exact deposit due'; end if;
      update workspace_bookings set status='confirmed',confirmed_at=now(),confirmed_by=auth.uid(),deposit_method=p_method where id=p_id;
    else
      if b.status<>'confirmed' then raise exception 'Confirm the deposit first'; end if;
      if b.booking_date <> (now() at time zone 'Africa/Lagos')::date then raise exception 'Check in on the booked visit date'; end if;
      if p_amount is distinct from b.total_amount-b.deposit_amount then raise exception 'Record the exact remaining balance'; end if;
      select id into v_member from workspace_members where phone=b.phone order by created_at limit 1;
      if v_member is null then
        insert into workspace_members(name,phone,email) values(b.name,b.phone,b.email) returning id into v_member;
      end if;
      insert into workspace_subscriptions(member_id,plan,amount,payment_method,start_date,end_date,created_by,notes)
        values(v_member,'Day pass',b.total_amount,p_method,b.booking_date,b.booking_date,auth.uid(),
        'Booking '||b.id||'; deposit NGN '||b.deposit_amount||' via '||coalesce(b.deposit_method,'other')||'; balance NGN '||p_amount||' via '||p_method)
        returning id into v_sub;
      update workspace_bookings set checked_in_at=now(),checked_in_by=auth.uid(),balance_method=p_method,subscription_id=v_sub where id=p_id;
    end if;
  elsif p_action='cancel' then
    update workspace_bookings set status='cancelled' where id=p_id;
  elsif p_action='no_show' then
    if b.booking_date > (now() at time zone 'Africa/Lagos')::date then raise exception 'Visit date has not arrived'; end if;
    update workspace_bookings set status='no_show' where id=p_id;
  else raise exception 'Invalid booking action'; end if;
end; $$;
revoke all on function handle_workspace_booking(uuid,text,integer,text) from public,anon;
grant execute on function handle_workspace_booking(uuid,text,integer,text) to authenticated;

create function mark_notifications_read() returns void
language plpgsql security definer set search_path=public as $$
begin
  if not is_staff() then raise exception 'Not authorized'; end if;
  update admin_notifications set read_at=now() where read_at is null;
end; $$;
revoke all on function mark_notifications_read() from public,anon;
grant execute on function mark_notifications_read() to authenticated;

-- SKIP LOCKED gives concurrent dispatchers disjoint batches. Stale claims are
-- recovered, but delivery is at-least-once if a process dies after API acceptance.
create function claim_whatsapp_messages() returns setof whatsapp_outbox
language sql security definer set search_path=public as $$
  update whatsapp_outbox set status='sending', attempts=attempts+1, updated_at=now()
  where id in (select id from whatsapp_outbox where attempts<5 and
    (status='queued' or (status='failed' and updated_at<now()-interval '5 minutes') or (status='sending' and updated_at<now()-interval '10 minutes'))
    order by created_at limit 10 for update skip locked) returning *;
$$;
revoke all on function claim_whatsapp_messages() from public,anon,authenticated;
grant execute on function claim_whatsapp_messages() to service_role;
