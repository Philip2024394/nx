-- NEX schema — initial migration (LOCAL REVIEW ONLY).
-- NOT applied to any live database by this repository. Applying this file
-- requires separate owner approval under the canonical nexapp governance
-- rule: no second Supabase project; canonical ref must be verified.

create table if not exists users (
  id uuid primary key,
  nex_id text unique not null,
  slug text unique,
  state text not null check (state in ('guest','claimed','business')),
  display_name text not null,
  country text,
  currency_pref text not null default 'GBP',
  profile_image text,
  about text,
  location jsonb,
  hide_online boolean not null default false,
  guest_lineage_nex_id text,
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now()
);

create table if not exists sessions (
  sid text primary key,
  user_id uuid not null references users(id) on delete cascade,
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now()
);

create table if not exists conversations (
  id text primary key,
  owner_user_id uuid not null references users(id) on delete cascade,
  visitor_user_id uuid not null references users(id) on delete cascade,
  status text not null check (status in ('pending','accepted','declined','blocked')),
  first_message_preview text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  last_message_at timestamptz not null default now(),
  unique (owner_user_id, visitor_user_id)
);

create table if not exists messages (
  id text primary key,
  conversation_id text not null references conversations(id) on delete cascade,
  sender_user_id uuid not null references users(id) on delete cascade,
  body text not null,
  created_at timestamptz not null default now(),
  read_at timestamptz
);
create index if not exists idx_messages_convo_created on messages (conversation_id, created_at);

create table if not exists products (
  id text primary key,
  shop_user_id uuid not null references users(id) on delete cascade,
  name text not null,
  description text not null default '',
  price_minor integer not null,
  currency text not null,
  images text[] not null default '{}',
  published boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_products_shop on products (shop_user_id, published);

create table if not exists subscriptions (
  user_id uuid primary key references users(id) on delete cascade,
  plan_id text not null check (plan_id in ('free','uk_monthly','asia_monthly')),
  market text check (market in ('UK','ASIA')),
  status text not null check (status in ('active','none','expired','cancelled')),
  renewed_at timestamptz,
  expires_at timestamptz,
  billing_active boolean not null default false
);

-- Row-level security sketch — must be reviewed against canonical nexapp
-- governance before enabling on a live database.
-- alter table conversations enable row level security;
-- create policy convo_participants on conversations
--   using (owner_user_id = auth.uid() or visitor_user_id = auth.uid());
-- alter table messages enable row level security;
-- create policy msg_participants on messages
--   using (exists (select 1 from conversations c
--                  where c.id = messages.conversation_id
--                  and (c.owner_user_id = auth.uid() or c.visitor_user_id = auth.uid())));
