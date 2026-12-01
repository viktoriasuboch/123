-- Правила для выписок PKO BP (счёт «Poland Bank») по листу «Poland» файла владельца «Расходы 2026».
-- «Описание содержит» проверяет и описание, и контрагента. Формат строки: имя|содержит|приоритет|категория|подкатегория|внутренний
insert into public.exp_rules (name, priority, is_active, account_id, direction, description_contains, category_id, mark_internal)
select 'PKO · ' || split_part(l,'|',1),
  split_part(l,'|',3)::int, true,
  (select id from public.exp_accounts where name = 'Poland Bank'),
  case when split_part(l,'|',6) = 't' then null else 'expense' end,
  split_part(l,'|',2),
  case when split_part(l,'|',5) <> '' then (select c.id from public.exp_categories c join public.exp_categories p on p.id = c.parent_id where c.name = split_part(l,'|',5) and p.name = split_part(l,'|',4))
       when split_part(l,'|',4) <> '' then (select c.id from public.exp_categories c where c.name = split_part(l,'|',4) and c.parent_id is null)
       else null end,
  split_part(l,'|',6) = 't'
from regexp_split_to_table($b$
перевод между своими счетами|INTEREXY SPÓŁKA|50|||t
ведение счёта|OPŁATA ZA PROWADZENIE RACHUNKU|80|Transaction Fee||
комиссии за переводы|OPŁATY SR|80|Transaction Fee||
обслуживание карты|OPŁATA MIESIĘCZNA ZA KARTĘ|80|Transaction Fee||
бухгалтерия L&D|L&D POLAND|80|Бухгалтерские и юридические услуги|Ежемесячное обслуживание|
бухгалтерия IQ Group|IQ GROUP|80|Бухгалтерские и юридические услуги|Ежемесячное обслуживание|
ZUS|ZUS|80|Налоги|Налог Польша|
PIT-4 (Urząd Skarbowy)|URZĄD SKARBOWY|80|Налоги|Налог Польша|
$b$, E'\n') as l
where l <> '' and not exists (select 1 from public.exp_rules r where r.name = 'PKO · ' || split_part(l,'|',1));
