-- Naudmeklis | Supabase SQL Editor. Var izpildīt atkārtoti.
begin;
create extension if not exists pg_cron;
create extension if not exists pg_net;
create table if not exists public.nm_push_config (
  id int primary key check (id=1),
  token uuid not null default gen_random_uuid(),
  vapid jsonb
);
create table if not exists public.nm_devices (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  endpoint text not null unique,
  keys jsonb not null,
  categories text[] not null,
  km int not null check (km in (0,5,10,25,50,100)),
  lat double precision, lon double precision,
  changed timestamptz not null default now()
);
create table if not exists public.nm_deliveries (
  id bigint generated always as identity primary key,
  device uuid not null references public.nm_devices(id) on delete cascade,
  gig text not null,
  created_at timestamptz not null default now(),
  next_try timestamptz not null default now(),
  attempts int not null default 0,
  unique(device,gig)
);
alter table public.nm_push_config enable row level security;
alter table public.nm_devices enable row level security;
alter table public.nm_deliveries enable row level security;
revoke all on public.nm_push_config,public.nm_devices,public.nm_deliveries from public,anon,authenticated;
grant select,update on public.nm_push_config to service_role;
grant select,insert,update,delete on public.nm_devices to service_role;
grant select,delete on public.nm_deliveries to service_role;
insert into public.nm_push_config(id) values(1) on conflict do nothing;

create or replace function public.nm_enqueue() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if new.hidden is not false or coalesce(new.awaiting_payment,false)
     or new.expires_at is null or new.expires_at<=now() then return new; end if;
  if tg_op='UPDATE' and old.awaiting_payment is not true and old.hidden is false then return new; end if;
  insert into public.nm_deliveries(device,gig)
  select d.id,new.id::text from public.nm_devices d
  where d.owner_id<>new.user_id and new.category=any(d.categories)
    and (d.km=0 or 6371*acos(least(1.0,greatest(-1.0,
      sin(radians(d.lat))*sin(radians(new.lat::float8))+
      cos(radians(d.lat))*cos(radians(new.lat::float8))*cos(radians(new.lon::float8-d.lon))
    )))<=d.km)
  on conflict do nothing;
  return new;
exception when others then
  raise warning 'nm_enqueue %',sqlstate;
  return new;
end $$;
revoke all on function public.nm_enqueue() from public,anon,authenticated;
create or replace trigger nm_publication after insert or update of awaiting_payment,hidden on public.gigs
for each row execute function public.nm_enqueue();

-- Rezervē sūtījumus, pirms nosūtīšanas atkārtoti pārbauda pieejamību.
create or replace function public.nm_claim() returns setof jsonb
language sql security definer set search_path='' as $$
  with batch as (
    select id from public.nm_deliveries where next_try<=now() and attempts<5
    order by id limit 30 for update skip locked
  ), taken as (
    update public.nm_deliveries q set attempts=attempts+1,
      next_try=now()+interval '2 minutes'*(attempts+1)
    from batch where q.id=batch.id returning q.*
  )
  select jsonb_build_object('id',t.id,'device',d.id,'endpoint',d.endpoint,'keys',d.keys,
    'gig',t.gig,'category',g.category,'lat',g.lat,'lon',g.lon,
    'km',d.km,'x',d.lat,'y',d.lon,'valid',
    g.id is not null and g.hidden is false and not coalesce(g.awaiting_payment,false)
    and g.expires_at>now() and g.user_id<>d.owner_id and g.category=any(d.categories)
    and t.created_at>=d.changed)
  from taken t join public.nm_devices d on d.id=t.device
  left join public.gigs g on g.id::text=t.gig;
$$;
revoke all on function public.nm_claim() from public,anon,authenticated;
grant execute on function public.nm_claim() to service_role;

-- Tikai tad, ja rindā ir darbs. Atslēga neparādās cron uzdevuma tekstā.
select cron.schedule('naudmeklis-push','* * * * *',$job$
  delete from public.nm_deliveries where attempts>=5 or created_at<now()-interval '24 hours';
  select net.http_post(
    url:='https://skyfwmjjchvjnudhrjea.supabase.co/functions/v1/naudmeklis-push',
    headers:=jsonb_build_object('Content-Type','application/json','x-nm-job',token::text),
    body:='{}'::jsonb,timeout_milliseconds:=45000
  ) from public.nm_push_config where id=1 and vapid is not null
  and exists(select 1 from public.nm_deliveries where next_try<=now());
$job$);
commit;
