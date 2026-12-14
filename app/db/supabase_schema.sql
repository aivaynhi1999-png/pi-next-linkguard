-- Chợ Pi + LinkGuard persistent storage for Supabase (Postgres + PostgREST).
-- Idempotent: safe to run many times in the Supabase SQL editor.
-- Access model: the Node server uses the SERVICE ROLE key only (server-side env SUPABASE_SERVICE_ROLE_KEY). RLS is ON for every table with
-- NO policies, so the public anon / authenticated roles can read or write nothing; service_role bypasses RLS.
-- Collections stored as (id text primary key, data jsonb): the server keeps the document shape, the DB keeps durability + indexes.

create table if not exists public.cho_sellers (
  id         text primary key,                       -- 'u-' + sha256(pi uid)[:16] (raw uid only lives inside data, server-side)
  data       jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.cho_listings (
  id         text primary key,
  data       jsonb not null,                         -- title, description, price, category, sellerId, sold, active, createdAt
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.cho_orders (      -- Testnet payments (id = Pi payment identifier) and their status
  id         text primary key,
  data       jsonb not null,                         -- listingId, sellerId, amount, status (approved|completed), txid
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.lg_domains (      -- LinkGuard community reports (id = reported registrable domain)
  id         text primary key,
  data       jsonb not null,                         -- reporters[], first
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.lg_payments (     -- LinkGuard "support" payments bookkeeping (id = Pi payment identifier)
  id         text primary key,
  data       jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.daily_quota (     -- per-user/day rate-limit counters (key already contains the hashed user + day)
  key   text primary key,
  day   date   not null default (now() at time zone 'utc')::date,
  count integer not null default 0
);
create table if not exists public.daily_stats (     -- anonymous KPI aggregates: no user, IP or device data
  day    date   not null,
  metric text   not null,                            -- 'cho_view' | 'listing_new'
  count  bigint not null default 0,
  primary key (day, metric)
);

create index if not exists cho_listings_created_idx on public.cho_listings (created_at);
create index if not exists cho_listings_seller_idx  on public.cho_listings ((data->>'sellerId'));
create index if not exists cho_orders_status_idx    on public.cho_orders ((data->>'status'));
create index if not exists daily_quota_day_idx      on public.daily_quota (day);
create index if not exists daily_stats_day_idx      on public.daily_stats (day);

-- Atomic counters (single INSERT ... ON CONFLICT statement; safe under concurrent requests). Called via /rest/v1/rpc/<name>.
create or replace function public.increment_stat(p_day date, p_metric text)
returns bigint language sql volatile security invoker set search_path = public as $$
  insert into public.daily_stats (day, metric, count) values (p_day, p_metric, 1)
  on conflict (day, metric) do update set count = public.daily_stats.count + 1
  returning count;
$$;

create or replace function public.increment_quota(p_key text)
returns integer language plpgsql volatile security invoker set search_path = public as $$
declare n integer;
begin
  delete from public.daily_quota where day < (now() at time zone 'utc')::date - 3;   -- keep the table tiny
  insert into public.daily_quota (key, count) values (p_key, 1)
  on conflict (key) do update set count = public.daily_quota.count + 1
  returning count into n;
  return n;
end $$;

-- Lock everything down: RLS on, no policies, no grants for public roles; only service_role may call the functions.
alter table public.cho_sellers  enable row level security;
alter table public.cho_listings enable row level security;
alter table public.cho_orders   enable row level security;
alter table public.lg_domains   enable row level security;
alter table public.lg_payments  enable row level security;
alter table public.daily_quota  enable row level security;
alter table public.daily_stats  enable row level security;

revoke all on public.cho_sellers, public.cho_listings, public.cho_orders, public.lg_domains, public.lg_payments, public.daily_quota, public.daily_stats from anon, authenticated;
revoke all on function public.increment_stat(date, text) from public, anon, authenticated;
revoke all on function public.increment_quota(text)      from public, anon, authenticated;
grant execute on function public.increment_stat(date, text) to service_role;
grant execute on function public.increment_quota(text)      to service_role;
grant all on public.cho_sellers, public.cho_listings, public.cho_orders, public.lg_domains, public.lg_payments, public.daily_quota, public.daily_stats to service_role;
