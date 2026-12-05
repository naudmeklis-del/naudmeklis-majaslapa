begin;

-- Keep existing listings editable, including accounts with older duplicates.
create or replace function public.check_one_seeker_per_account()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' then
    if new.user_id is not distinct from old.user_id then
      return new;
    end if;
  end if;

  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(new.user_id::text, 81084));
  if exists (select 1 from public.seekers where user_id = new.user_id) then
    raise exception 'Tev jau ir sludinājums par sevi.' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

revoke all on function public.check_one_seeker_per_account() from public, anon, authenticated;
drop trigger if exists one_seeker_per_account on public.seekers;
create trigger one_seeker_per_account
before insert or update of user_id on public.seekers
for each row execute function public.check_one_seeker_per_account();

commit;
