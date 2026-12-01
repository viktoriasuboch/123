-- Upwork profiles (PLT-20, 2026-12-01): one account per profile, legal entity UAE (owner: money goes to her
-- Dubai cards), parser upwork_csv. Rules for the «Upwork · <type>» descriptions the parser writes.
-- Card-paid purchases are skipped by the parser (the card statement carries them). Idempotent.

insert into public.exp_accounts (name, bank, kind, legal_entity, currency, parser_kind, is_active, sort_order, notes)
select v.name, 'Upwork', 'upwork', 'interexy_uae', 'USD', 'upwork_csv', true, v.sort,
       'Профиль Upwork «' || v.profile || '»: CSV «Transactions» за месяц'
from (values
  ('Upwork · CodeLy Labs', 'CodeLy Labs', 61),
  ('Upwork · Lizaveta Sakharchuk', 'Lizaveta Sakharchuk', 62),
  ('Upwork · Tilek Chubakov', 'Tilek Chubakov', 63),
  ('Upwork · Vicode Solutions', 'Vicode Solutions', 64),
  ('Upwork · Viktoria Suboch', 'Viktoria Suboch', 65)
) as v(name, profile, sort)
where not exists (select 1 from public.exp_accounts a where a.name = v.name);

with cat as (
  select c.id, p.name || ' / ' || c.name as path
  from public.exp_categories c join public.exp_categories p on p.id = c.parent_id
),
v(name, prio, direction, contains, path, internal) as (values
  ('Upwork · вывод на Mashreq / Payoneer', 50, 'expense', 'Upwork · Withdrawal · ', null, true),
  ('Upwork · комиссия за вывод', 40, 'expense', 'Upwork · Withdrawal fee', 'Transaction Fee / Upwork', false),
  ('Upwork · комиссия с заработка', 60, 'expense', 'Upwork · Service fee', 'Transaction Fee / Upwork', false),
  ('Upwork · Connects', 60, 'expense', 'Upwork · Connects', 'Upwork / Connects', false),
  ('Upwork · Membership', 60, 'expense', 'Upwork · Membership', 'Upwork / Поддержание профилей и фаннела', false)
)
insert into public.exp_rules (name, priority, is_active, account_id, direction, description_contains, category_id, mark_internal)
select v.name, v.prio, true, null, v.direction, v.contains, cat.id, v.internal
from v left join cat on cat.path = v.path
where not exists (select 1 from public.exp_rules r where r.name = v.name);
