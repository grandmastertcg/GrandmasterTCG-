-- Private messages, verified reviews, and moderation.
-- Do not run this file until a deployment is approved.
-- It does not update products, orders, postage, commission, or catalogue rows.
-- Existing listings stay as they are. No review is inserted.

begin;

create table if not exists public.conversations (
  id uuid primary key default gen_random_uuid(),
  buyer_id uuid not null,
  seller_id uuid not null,
  listing_id uuid,
  order_id uuid,
  subject text not null default '',
  buyer_name text not null default 'Buyer',
  seller_name text not null default 'Seller',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  buyer_archived_at timestamptz,
  seller_archived_at timestamptz,
  buyer_read_at timestamptz,
  seller_read_at timestamptz,
  check (buyer_id <> seller_id),
  check (char_length(subject) <= 120),
  check (char_length(buyer_name) <= 40),
  check (char_length(seller_name) <= 40)
);

create unique index if not exists conversations_listing_pair
  on public.conversations (buyer_id, seller_id, listing_id)
  where order_id is null and listing_id is not null;

create unique index if not exists conversations_order_pair
  on public.conversations (order_id, seller_id)
  where order_id is not null;

create unique index if not exists conversations_profile_pair
  on public.conversations (buyer_id, seller_id)
  where listing_id is null and order_id is null;

create index if not exists conversations_buyer_idx on public.conversations (buyer_id, updated_at desc);
create index if not exists conversations_seller_idx on public.conversations (seller_id, updated_at desc);

create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations (id),
  sender_id uuid not null,
  body text not null,
  created_at timestamptz not null default now(),
  hidden_at timestamptz,
  check (char_length(body) between 1 and 2000)
);

create index if not exists messages_conversation_idx on public.messages (conversation_id, created_at);

create table if not exists public.user_blocks (
  blocker_id uuid not null,
  blocked_id uuid not null,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);

create table if not exists public.message_reports (
  id uuid primary key default gen_random_uuid(),
  message_id uuid not null references public.messages (id),
  conversation_id uuid not null,
  reporter_id uuid not null,
  reason text not null check (reason in ('spam', 'scam', 'abuse', 'other')),
  note text not null default '',
  status text not null default 'open' check (status in ('open', 'kept', 'hidden')),
  created_at timestamptz not null default now(),
  unique (message_id, reporter_id),
  check (char_length(note) <= 500)
);

create table if not exists public.seller_reviews (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null,
  shipment_id uuid not null,
  buyer_id uuid not null,
  seller_id uuid not null,
  buyer_name text not null default 'Buyer',
  stars integer not null check (stars between 1 and 5),
  condition_text text not null default '',
  packaging_text text not null default '',
  delivery_text text not null default '',
  communication_text text not null default '',
  body text not null default '',
  seller_response text not null default '',
  seller_responded_at timestamptz,
  hidden_at timestamptz,
  created_at timestamptz not null default now(),
  unique (order_id, seller_id),
  check (buyer_id <> seller_id),
  check (char_length(buyer_name) <= 40),
  check (char_length(condition_text) <= 500),
  check (char_length(packaging_text) <= 500),
  check (char_length(delivery_text) <= 500),
  check (char_length(communication_text) <= 500),
  check (char_length(body) <= 1000),
  check (char_length(seller_response) <= 1000)
);

create index if not exists seller_reviews_seller_idx on public.seller_reviews (seller_id, created_at desc);

create table if not exists public.review_reports (
  id uuid primary key default gen_random_uuid(),
  review_id uuid not null references public.seller_reviews (id),
  reporter_id uuid not null,
  reason text not null check (reason in ('spam', 'scam', 'abuse', 'other')),
  note text not null default '',
  status text not null default 'open' check (status in ('open', 'kept', 'hidden')),
  created_at timestamptz not null default now(),
  unique (review_id, reporter_id),
  check (char_length(note) <= 500)
);

create table if not exists public.user_restrictions (
  user_id uuid primary key,
  reason text not null,
  restricted_until timestamptz not null,
  created_by uuid not null,
  created_at timestamptz not null default now(),
  check (char_length(reason) <= 500)
);

create table if not exists public.moderation_actions (
  id uuid primary key default gen_random_uuid(),
  admin_id uuid not null,
  action text not null,
  target_type text not null,
  target_id uuid not null,
  note text not null default '',
  created_at timestamptz not null default now(),
  check (char_length(action) <= 40),
  check (char_length(target_type) <= 40),
  check (char_length(note) <= 500)
);

create index if not exists moderation_actions_created_idx on public.moderation_actions (created_at desc);

create table if not exists public.trust_notifications (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  kind text not null,
  title text not null,
  body text not null,
  ref_id uuid,
  created_at timestamptz not null default now(),
  read_at timestamptz,
  check (char_length(kind) <= 40),
  check (char_length(title) <= 120),
  check (char_length(body) <= 500)
);

create index if not exists trust_notifications_owner_idx on public.trust_notifications (owner_id, created_at desc);

alter table public.conversations enable row level security;
alter table public.messages enable row level security;
alter table public.user_blocks enable row level security;
alter table public.message_reports enable row level security;
alter table public.seller_reviews enable row level security;
alter table public.review_reports enable row level security;
alter table public.user_restrictions enable row level security;
alter table public.moderation_actions enable row level security;
alter table public.trust_notifications enable row level security;

revoke all on table public.conversations from public, anon, authenticated;
revoke all on table public.messages from public, anon, authenticated;
revoke all on table public.user_blocks from public, anon, authenticated;
revoke all on table public.message_reports from public, anon, authenticated;
revoke all on table public.seller_reviews from public, anon, authenticated;
revoke all on table public.review_reports from public, anon, authenticated;
revoke all on table public.user_restrictions from public, anon, authenticated;
revoke all on table public.moderation_actions from public, anon, authenticated;
revoke all on table public.trust_notifications from public, anon, authenticated;

grant select, insert, update, delete on table public.conversations to service_role;
grant select, insert, update, delete on table public.messages to service_role;
grant select, insert, update, delete on table public.user_blocks to service_role;
grant select, insert, update, delete on table public.message_reports to service_role;
grant select, insert, update, delete on table public.seller_reviews to service_role;
grant select, insert, update, delete on table public.review_reports to service_role;
grant select, insert, update, delete on table public.user_restrictions to service_role;
grant select, insert, update, delete on table public.moderation_actions to service_role;
grant select, insert, update, delete on table public.trust_notifications to service_role;

commit;
