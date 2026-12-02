-- 2026-12-02 (PLT-20): two November statements of USD accounts had been uploaded to PLN / AED accounts, so every
-- amount was converted as złoty / dirham. Fix: USD accounts «Poland Bank · USD» (PKO BP) and «UAE Bank · USD»
-- (Mashreq 019100835990); the two imports, their 14 + 14 transactions (currency USD, dedup_hash recomputed for the
-- new account), account rules (copied with « (USD)») and November closing balances moved there; the PLN / AED
-- accounts got their own November balances back (1 156.43 PLN, 240.89 AED). Applied once via Supabase MCP;
-- import ids are specific to the live database.

insert into public.exp_accounts (name, bank, kind, legal_entity, currency, is_active, sort_order, notes)
select v.name, v.bank, 'bank', v.entity, 'USD', true, v.sort, v.notes
from (values
  ('Poland Bank · USD', 'PKO BP', 'interexy_pl', 51, 'Долларовый счёт PKO BP (выписка «Zestawienie operacji», Waluta USD)'),
  ('UAE Bank · USD', 'Mashreq', 'interexy_uae', 31, 'Долларовый счёт 019100835990 (Account Currency USD)')
) as v(name, bank, entity, sort, notes)
where not exists (select 1 from public.exp_accounts a where a.name = v.name);

with m(import_id, new_name) as (values
  ('35e0f4d8-1d0c-416b-a05b-062df413e280'::uuid, 'Poland Bank · USD'),
  ('8586c751-6407-4983-9e0d-8f56af74811c'::uuid, 'UAE Bank · USD')
),
tgt as (select m.import_id, a.id as acc from m join public.exp_accounts a on a.name = m.new_name),
base as (
  select t.id, tgt.acc,
    tgt.acc::text || '|' || t.tx_date::text || '|' || to_char(t.amount, 'FM999999999990.00') || '|' || t.direction || '|' ||
    btrim(regexp_replace(lower(t.description), '\s+', ' ', 'g')) || '|' ||
    coalesce(btrim(regexp_replace(lower(t.operation_ref), '\s+', ' ', 'g')), '') as k
  from public.exp_transactions t join tgt on tgt.import_id = t.import_id
),
occ as (select id, acc, k, row_number() over (partition by k order by id) - 1 as n from base)
update public.exp_transactions t
set account_id = occ.acc, currency = 'USD',
    dedup_hash = encode(sha256(convert_to(occ.k || '|' || case when occ.n > 0 then '#' || occ.n else '' end, 'UTF8')), 'hex'),
    updated_at = now()
from occ where occ.id = t.id;

update public.exp_imports i set account_id = a.id
from public.exp_accounts a
where (i.id = '35e0f4d8-1d0c-416b-a05b-062df413e280' and a.name = 'Poland Bank · USD')
   or (i.id = '8586c751-6407-4983-9e0d-8f56af74811c' and a.name = 'UAE Bank · USD');

insert into public.exp_rules (name, priority, is_active, account_id, direction, description_contains, counterparty_contains, amount_min, amount_max, category_id, mark_internal)
select r.name || ' (USD)', r.priority, r.is_active, nacc.id, r.direction, r.description_contains, r.counterparty_contains, r.amount_min, r.amount_max, r.category_id, r.mark_internal
from public.exp_rules r
join public.exp_accounts oacc on oacc.id = r.account_id
join public.exp_accounts nacc on nacc.name = case oacc.name when 'Poland Bank' then 'Poland Bank · USD' when 'UAE Bank' then 'UAE Bank · USD' end
where oacc.name in ('Poland Bank', 'UAE Bank')
  and not exists (select 1 from public.exp_rules x where x.name = r.name || ' (USD)');

update public.exp_balances b set account_id = a.id
from public.exp_accounts a
where (b.import_id = '35e0f4d8-1d0c-416b-a05b-062df413e280' and a.name = 'Poland Bank · USD')
   or (b.import_id = '8586c751-6407-4983-9e0d-8f56af74811c' and a.name = 'UAE Bank · USD');
insert into public.exp_balances (account_id, month, balance, source, import_id, note)
select a.id, '2026-11-01', v.bal, 'statement', v.imp::uuid, 'восстановлено 2026-12-02 после разделения USD-выписки'
from (values ('Poland Bank', 1156.43, '8904e35f-1a3d-4a5d-9021-fca7b8891dbb'), ('UAE Bank', 240.89, '56e0d7c1-23b0-4f90-8f84-261b803ae261')) as v(acc, bal, imp)
join public.exp_accounts a on a.name = v.acc
on conflict (account_id, month) do update set balance = excluded.balance, source = excluded.source, import_id = excluded.import_id, note = excluded.note;
