begin;
create table if not exists public.shared_links (
  token text primary key check (token ~ '^[A-Za-z0-9_-]{16}$'),
  payload jsonb not null,
  content_hash text not null unique,
  created_at timestamptz not null default now()
);
create table if not exists public.share_rate_limits (
  bucket text primary key,
  hits integer not null default 0,
  expires_at timestamptz not null
);
alter table public.shared_links enable row level security;
alter table public.share_rate_limits enable row level security;
revoke all on public.shared_links, public.share_rate_limits from anon, authenticated;
grant all on public.shared_links, public.share_rate_limits to service_role;

create or replace function public.tenkuru_share_create(p_payload jsonb, p_requester text)
returns text language plpgsql security definer set search_path = public, extensions as $$
declare result text; fingerprint text; day_key text; hits integer;
begin
  if jsonb_typeof(p_payload) is distinct from 'object' or coalesce(p_payload->>'kind','') not in ('deck','route','part')
     or jsonb_typeof(p_payload->'data') is distinct from 'object'
     or coalesce(length(trim(p_payload->'data'->>'title')),0) = 0
     or length(p_payload->'data'->>'title') > 200
     or octet_length(p_payload::text) > 524288
     or p_requester is null or p_requester !~ '^[a-f0-9]{64}$' then
    raise exception 'invalid_payload';
  end if;
  if (p_payload->>'kind' = 'deck' and jsonb_typeof(p_payload->'data'->'cards') is distinct from 'object')
     or (p_payload->>'kind' in ('route','part') and (jsonb_typeof(p_payload->'data'->'hand') is distinct from 'array' or jsonb_typeof(p_payload->'data'->'steps') is distinct from 'array')) then
    raise exception 'invalid_payload';
  end if;
  perform pg_advisory_xact_lock(2026122002);
  delete from public.share_rate_limits where expires_at < now();
  day_key := to_char(now() at time zone 'UTC','YYYY-MM-DD');
  insert into public.share_rate_limits(bucket,hits,expires_at) values (day_key||':'||p_requester,1,now()+interval '1 day')
  on conflict(bucket) do update set hits = share_rate_limits.hits + 1 returning share_rate_limits.hits into hits;
  if hits > 30 then raise exception 'rate_limited'; end if;
  fingerprint := encode(digest(p_payload::text,'sha256'),'hex');
  select token into result from public.shared_links where content_hash=fingerprint;
  if result is not null then return result; end if;
  if (select count(*) from public.shared_links where created_at >= date_trunc('day',now())) >= 200
     or (select coalesce(sum(octet_length(payload::text)),0) from public.shared_links) > 150000000 then
    raise exception 'rate_limited';
  end if;
  loop
    result := translate(encode(gen_random_bytes(12),'base64'),'+/','-_');
    begin
      insert into public.shared_links(token,payload,content_hash) values(result,p_payload,fingerprint);
      return result;
    exception when unique_violation then
      select token into result from public.shared_links where content_hash=fingerprint;
      if result is not null then return result; end if;
    end;
  end loop;
end;
$$;
revoke all on function public.tenkuru_share_create(jsonb,text) from public,anon,authenticated;
grant execute on function public.tenkuru_share_create(jsonb,text) to service_role;

create or replace function public.tenkuru_shared_link(p_token text)
returns jsonb language sql stable security definer set search_path = public as $$
  select payload from public.shared_links where token = p_token and p_token ~ '^[A-Za-z0-9_-]{16}$';
$$;
revoke all on function public.tenkuru_shared_link(text) from public;
grant execute on function public.tenkuru_shared_link(text) to anon,authenticated,service_role;
commit;
