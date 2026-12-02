-- Rules from the owner's «Запросы_на_покупки_Slack.xlsx» (PLT-20, 2026-12-01). Global, idempotent.
-- Conference tickets bought for attendee lists = Маркетинг / Рассылки и сбор баз; Sales / Конференции only when
-- someone actually travels (TechArena, MEDICA). OpenAI = Artem's lead-gen API → Sales / Тулзы сейлз.

with cat as (
  select c.id, p.name || ' / ' || c.name as path
  from public.exp_categories c join public.exp_categories p on p.id = c.parent_id
)
update public.exp_rules r set category_id = cat.id, is_active = true, updated_at = now()
from (values
  ('OPENAI', 'Sales / Тулзы сейлз'),
  ('2COCOM*MAXON', 'LegionTD / Сервисы'),
  ('TRIPO AI', 'LegionTD / Сервисы')
) as v(rule_name, path)
join cat on cat.path = v.path
where r.name = v.rule_name;

with cat as (
  select c.id, p.name || ' / ' || c.name as path
  from public.exp_categories c join public.exp_categories p on p.id = c.parent_id
),
v(name, contains, path) as (values
  ('Namecheap (домены для рассылок)', 'NAMECHEAP', 'Маркетинг / Рассылки и сбор баз'),
  ('GoDaddy (домены для рассылок)', 'GODADDY', 'Маркетинг / Рассылки и сбор баз'),
  ('FullEnrich', 'FULLENRICH', 'Маркетинг / Рассылки и сбор баз'),
  ('NFWeek (список участников)', 'NFWEEK', 'Маркетинг / Рассылки и сбор баз'),
  ('Frontiers Health (список участников)', 'FRONTIERS HEALTH', 'Маркетинг / Рассылки и сбор баз'),
  ('TechEx (список участников)', 'TECHEX', 'Маркетинг / Рассылки и сбор баз'),
  ('Merge Madrid (список участников)', 'MERGE MADRID', 'Маркетинг / Рассылки и сбор баз'),
  ('UK ISUG (список участников)', 'ISUG', 'Маркетинг / Рассылки и сбор баз'),
  ('Ahrefs', 'AHREFS', 'Маркетинг / Прочие'),
  ('TechArena (едут лично)', 'TECHAREN', 'Sales / Конференции'),
  ('MEDICA / Messe Düsseldorf', 'MESSE DUESSEL', 'Sales / Конференции'),
  ('LinkedIn Sales Navigator', 'LinkedIn SN', 'Sales / LinkedIn-инструменты'),
  ('Edgegap (LegionTD)', 'EDGEGAP', 'LegionTD / Сервисы'),
  ('Runware (LegionTD)', 'RUNWARE', 'LegionTD / Сервисы'),
  ('Marmoset (LegionTD)', 'MARMOSET', 'LegionTD / Сервисы'),
  ('ZBrush (LegionTD)', 'ZBRUSH', 'LegionTD / Сервисы'),
  ('VDSina (LegionTD)', 'VDSINA', 'LegionTD / Сервисы'),
  ('Ryanair', 'RYANAIR', 'Командировки / Билеты')
)
insert into public.exp_rules (name, priority, is_active, account_id, direction, description_contains, category_id, mark_internal)
select v.name, 90, true, null, 'expense', v.contains, cat.id, false
from v join cat on cat.path = v.path
where not exists (select 1 from public.exp_rules r where r.name = v.name);

-- Already categorised imports that follow the changed rules.
update public.exp_transactions t set category_id = r.category_id, updated_at = now()
from public.exp_rules r
where t.rule_id = r.id and r.name in ('OPENAI', '2COCOM*MAXON') and t.category_id is distinct from r.category_id;

update public.exp_transactions t set category_id = c.id, updated_at = now()
from public.exp_categories c join public.exp_categories p on p.id = c.parent_id
where p.name = 'Маркетинг' and c.name = 'Рассылки и сбор баз'
  and t.source = 'import' and t.direction = 'expense' and t.description ilike '%ukisug%';

-- 2026-12-02: ZBrush renewals via PayPal (Verifone · maxon.net) → LegionTD / Сервисы.
insert into public.exp_rules (name, priority, is_active, account_id, direction, description_contains, category_id, mark_internal)
select 'maxon.net (ZBrush, LegionTD)', 90, true, null, 'expense', 'maxon.net', c.id, false
from public.exp_categories c join public.exp_categories p on p.id = c.parent_id
where p.name = 'LegionTD' and c.name = 'Сервисы'
  and not exists (select 1 from public.exp_rules where name = 'maxon.net (ZBrush, LegionTD)');

-- 2026-12-02 (owner): BNV Services LLC = monthly accounting, not an own account. Beats the old global
-- «Online transfer to CHK» internal rule (prio 50).
insert into public.exp_rules (name, priority, is_active, account_id, direction, description_contains, category_id, mark_internal)
select 'BNV Services LLC (бухгалтерия, ежемесячно)', 40, true, null, 'expense', 'BNV SERVICES', c.id, false
from public.exp_categories c join public.exp_categories p on p.id = c.parent_id
where p.name = 'Бухгалтерские и юридические услуги' and c.name = 'Ежемесячное обслуживание'
  and not exists (select 1 from public.exp_rules where name = 'BNV Services LLC (бухгалтерия, ежемесячно)');
