alter table products add column if not exists business_legal_name text;
alter table products add column if not exists business_address text;
alter table products add column if not exists business_contact text;

alter table shipments add column if not exists payout_approved_at timestamptz;
