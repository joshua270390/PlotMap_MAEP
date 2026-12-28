-- EMI: one plan for several plots of the same customer, and payment proofs.
-- Run once in the Supabase SQL Editor (https://supabase.com/dashboard/project/wwdhewxagitayckzuygj/sql).
-- Safe to run again.

-- All plots a plan covers (its own plot_id plus the customer's other plots).
-- Empty for a plan that covers only its own plot.
alter table public.emi_plans add column if not exists plot_ids bigint[] not null default '{}';

-- Uploaded proof for a payment (UPI screenshot, cheque, bank slip), kept in the
-- private Storage bucket "emi-proofs". Only the Netlify functions read or write it.
alter table public.emi_payments add column if not exists proof_path text not null default '';
alter table public.emi_payments add column if not exists proof_name text not null default '';
alter table public.emi_payments add column if not exists proof_type text not null default '';

insert into storage.buckets (id, name, public)
values ('emi-proofs', 'emi-proofs', false)
on conflict (id) do nothing;

select 'EMI combined plans + payment proofs ready' as status;
