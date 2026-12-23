-- =========================================================
-- Ormo Shop Manager — Supabase Schema (Kyoka Ecosystem DB)
-- All tables are prefixed with `ormo_` to avoid collisions
-- with other bots in the shared Kyoka Supabase database.
-- =========================================================

create table if not exists ormo_config (
  guild_id text primary key,
  shop_name text default 'ORMO SHOP',
  banner_url text default '',
  ticket_category_id text,
  staff_role_id text,
  restock_role_id text,
  log_channel_id text,
  vouch_channel_id text,
  restock_channel_id text,
  payments_text text default 'PayPal (F&F) • Crypto (LTC / USDT / BTC) • Card / UPI',
  ticket_counter integer default 0,
  legit_message_id text,
  legit_channel_id text,
  custom_emojis jsonb default '{}'::jsonb,
  updated_at timestamptz default now()
);

create table if not exists ormo_categories (
  id serial primary key,
  guild_id text not null,
  slug text not null,
  name text not null,
  emoji text default '💙',
  description text default '',
  sort_order integer default 0,
  unique (guild_id, slug)
);

create table if not exists ormo_services (
  id serial primary key,
  guild_id text not null,
  category_slug text not null,
  name text not null,
  price_label text not null,
  price_num numeric(12, 2) default 0,
  description text default '',
  emoji text default '🛒',
  stock integer default -1, -- -1 = unlimited / manual delivery
  in_stock boolean default true,
  sort_order integer default 0,
  created_at timestamptz default now()
);

create table if not exists ormo_tickets (
  id serial primary key,
  ticket_number integer not null,
  guild_id text not null,
  channel_id text unique not null,
  user_id text not null,
  ticket_type text not null default 'order', -- order | custom | support
  service_name text,
  details text,
  status text not null default 'open', -- open | claimed | paid | delivered | closed
  claimed_by text,
  created_at timestamptz default now(),
  closed_at timestamptz
);

create table if not exists ormo_orders (
  id serial primary key,
  guild_id text not null,
  ticket_id integer references ormo_tickets(id) on delete set null,
  user_id text not null,
  service_id integer references ormo_services(id) on delete set null,
  service_name text not null,
  quantity integer default 1,
  price_label text,
  status text not null default 'pending', -- pending | paid | delivered | cancelled | refunded
  notes text,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create table if not exists ormo_legit_votes (
  guild_id text not null,
  user_id text not null,
  vote text not null check (vote in ('yes', 'no')),
  voted_at timestamptz default now(),
  primary key (guild_id, user_id)
);

create table if not exists ormo_vouches (
  id serial primary key,
  guild_id text not null,
  user_id text not null,
  staff_id text,
  rating integer not null check (rating between 1 and 5),
  item text not null,
  comment text not null,
  created_at timestamptz default now()
);

create index if not exists idx_ormo_services_guild on ormo_services (guild_id, category_slug);
create index if not exists idx_ormo_tickets_guild_user on ormo_tickets (guild_id, user_id);
create index if not exists idx_ormo_orders_guild_user on ormo_orders (guild_id, user_id);
create index if not exists idx_ormo_vouches_guild on ormo_vouches (guild_id);

create table if not exists ormo_stickies (
  channel_id text primary key,
  guild_id text not null,
  content text not null,
  last_message_id text,
  updated_by text,
  updated_at timestamptz default now()
);

create table if not exists ormo_warnings (
  id serial primary key,
  guild_id text not null,
  user_id text not null,
  moderator_id text not null,
  reason text not null,
  created_at timestamptz default now()
);

create index if not exists idx_ormo_warnings_guild_user on ormo_warnings (guild_id, user_id);
