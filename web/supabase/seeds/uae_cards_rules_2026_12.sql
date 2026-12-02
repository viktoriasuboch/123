-- UAE personal cards (PLT-20, 2026-12-01): account «Mashreq Neo» and recurring rules for Mashreq Neo and
-- Wio («Dubai Card») from the owner's sheet «Выписки_ноябрь_2026_Mashreq_Wio.xlsx» (status «Готово» only).
-- One-off purchases and rows marked «Проверить» / «Требует решения» are not rules. Idempotent.

insert into public.exp_accounts (name, bank, kind, legal_entity, currency, is_active, sort_order, notes)
select 'Mashreq Neo', 'Mashreq', 'personal', 'interexy_uae', 'AED', true, 45,
       'Карта Mashreq Neo (AED), выписка PDF «Account-Statement-…»'
where not exists (select 1 from public.exp_accounts where name = 'Mashreq Neo');

with acc as (select id, name from public.exp_accounts where name in ('Mashreq Neo', 'Dubai Card')),
cat as (
  select c.id, p.name || ' / ' || c.name as path
  from public.exp_categories c join public.exp_categories p on p.id = c.parent_id
),
v(name, account, prio, direction, contains, path, internal) as (values
  ('Mashreq · Upwork Connects', 'Mashreq Neo', 60, 'expense', 'CONN AED DUBLIN', 'Upwork / Connects', false),
  ('Mashreq · Upwork Membership', 'Mashreq Neo', 60, 'expense', 'MEMB AED DUBLIN', 'Upwork / Поддержание профилей и фаннела', false),
  ('Mashreq · Payoneer входящий', 'Mashreq Neo', 50, 'income', 'PAYONEER INC', null, true),
  ('Wio · комиссия за валюту', 'Dubai Card', 40, 'expense', 'Foreign exchange transaction fee', 'Transaction Fee / Прочие банки', false),
  ('Wio · комиссия за международный платёж', 'Dubai Card', 40, 'expense', 'International payment fee', 'Transaction Fee / Прочие банки', false),
  ('Wio · пополнение от Interexy Sp. z o.o.', 'Dubai Card', 50, 'income', 'From INTEREXY SPOLKA', null, true),
  ('Wio · Google Ads', 'Dubai Card', 90, 'expense', 'GOOGLE*ADS', 'Маркетинг / Реклама', false),
  ('Wio · Render', 'Dubai Card', 90, 'expense', 'Render com', 'Тулзы / Прочие', false),
  ('Wio · SlyNumber', 'Dubai Card', 90, 'expense', 'Slynumber', 'LegionTD / Сервисы', false),
  ('Wio · Timeweb', 'Dubai Card', 90, 'expense', 'timeweb', 'LegionTD / Сервисы', false),
  ('Wio · OpenRouter', 'Dubai Card', 90, 'expense', 'openrouter', 'LegionTD / Сервисы', false),
  ('Wio · Typefully', 'Dubai Card', 90, 'expense', 'Typefully', 'Маркетинг / Прочие', false)
)
insert into public.exp_rules (name, priority, is_active, account_id, direction, description_contains, category_id, mark_internal)
select v.name, v.prio, true, acc.id, v.direction, v.contains, cat.id, v.internal
from v join acc on acc.name = v.account left join cat on cat.path = v.path
where not exists (select 1 from public.exp_rules r where r.name = v.name);

-- 2026-12-01: Higgsfield = AI-видео для соцсетей (Арсений Тигин, Social Manager) → Маркетинг / Контент и агентства.
insert into public.exp_rules (name, priority, is_active, account_id, direction, description_contains, category_id, mark_internal)
select 'Higgsfield (AI-видео, Арсений Тигин)', 90, true, null, 'expense', 'Higgsfield', c.id, false
from public.exp_categories c join public.exp_categories p on p.id = c.parent_id
where p.name = 'Маркетинг' and c.name = 'Контент и агентства'
  and not exists (select 1 from public.exp_rules where name = 'Higgsfield (AI-видео, Арсений Тигин)');

-- 2026-12-01: transfers to the owner's own account (Personal investments) were caught by the employee-name rule
-- «VIKTORYIA SUBOCH» and landed in «ФОТ из выписок»; they are internal transfers.
insert into public.exp_rules (name, priority, is_active, account_id, direction, description_contains, category_id, mark_internal)
select 'Mashreq · перевод на свой счёт (Personal investments)', 45, true, a.id, 'expense', 'PERSONAL INVESTMENTS', null, true
from public.exp_accounts a
where a.name = 'Mashreq Neo'
  and not exists (select 1 from public.exp_rules where name = 'Mashreq · перевод на свой счёт (Personal investments)');

-- 2026-12-02: transfers between the UAE company's own accounts («Acct to Acct transfer … INTEREXY IT INFRA»,
-- «OWN ACCOUNT TRANSFER») are internal, not income or expense.
insert into public.exp_rules (name, priority, is_active, account_id, direction, description_contains, category_id, mark_internal)
select 'UAE Bank · перевод между своими счетами (INTEREXY IT INFRA)', 50, true, a.id, null, 'INTEREXY IT INFRA', null, true
from public.exp_accounts a
where a.name = 'UAE Bank'
  and not exists (select 1 from public.exp_rules where name = 'UAE Bank · перевод между своими счетами (INTEREXY IT INFRA)');

-- 2026-12-02: bank charges on international transfers → Transaction Fee / Прочие банки (owner). Corr.Bank.Charges
-- already has a rule (prio 40); add Funds Transfer Charges. The four November charges on «UAE Bank · USD» were
-- moved out of «Зарплата» by hand.
insert into public.exp_rules (name, priority, is_active, account_id, direction, description_contains, category_id, mark_internal)
select 'Банковские комиссии · Funds Transfer Charges', 40, true, null, 'expense', 'Funds Transfer Charges', c.id, false
from public.exp_categories c join public.exp_categories p on p.id = c.parent_id
where p.name = 'Transaction Fee' and c.name = 'Прочие банки'
  and not exists (select 1 from public.exp_rules where name = 'Банковские комиссии · Funds Transfer Charges');
