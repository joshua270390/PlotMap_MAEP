-- EMI plans: total area (sq ft) and registration charges, shown on the payment receipt.
-- Run once in the Supabase SQL Editor (https://supabase.com/dashboard/project/wwdhewxagitayckzuygj/sql).
-- Safe to run again.
alter table public.emi_plans add column if not exists total_area_sqft numeric(12,2);
alter table public.emi_plans add column if not exists registration_amount numeric(14,2) not null default 0;

select 'EMI total area + registration charges ready' as status;
