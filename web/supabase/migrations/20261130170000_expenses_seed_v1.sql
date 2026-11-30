-- expenses_seed_v1 — owner's category tree, historical source accounts and keyword rules (PLT-20).
-- Generated from «Правила_и_категории_расходов.xlsx» (2026-11-30). Idempotent: on conflict / not exists.

alter table public.exp_accounts alter column legal_entity drop not null;
alter table public.exp_categories add column if not exists default_amortize_months smallint
  check (default_amortize_months is null or default_amortize_months between 1 and 120);

insert into public.exp_categories (name, parent_id, sort_order, is_payroll, default_amortize_months)
select split_part(l,'|',1), null, split_part(l,'|',2)::int, split_part(l,'|',3)='t', nullif(split_part(l,'|',4),'')::smallint
from regexp_split_to_table($b$
HR|10|f|
Сотрудники|20|f|
Лицензии и регистрация компаний|30|f|
Transaction Fee|40|f|
Бухгалтерские и юридические услуги|50|f|
Затраты на оплату труда|60|t|
Маркетинг|70|f|
Upwork|80|f|
Командировки|90|f|
Налоги|100|f|
Расходы на офисы|110|f|
Тулзы|120|f|
Sales|130|f|
Техника|140|f|12
LegionTD|150|f|
Прочие|160|f|
$b$, E'\n') l where l <> ''
on conflict do nothing;

insert into public.exp_categories (name, parent_id, sort_order)
select split_part(l,'|',2), p.id, split_part(l,'|',3)::int
from regexp_split_to_table($b$
HR|Сервисы и подписки|10
HR|Найм|20
Сотрудники|Корпоратив|10
Сотрудники|Тимбилдинг|20
Сотрудники|Подарки|30
Сотрудники|Мерч|40
Сотрудники|Обучение|50
Лицензии и регистрация компаний|Лицензии|10
Лицензии и регистрация компаний|Продление регистрации и адрес|20
Transaction Fee|BoA USA|10
Transaction Fee|Alfa|20
Transaction Fee|PayPal|30
Transaction Fee|Stripe|40
Transaction Fee|Upwork|50
Transaction Fee|Прочие банки|60
Бухгалтерские и юридические услуги|Ежемесячное обслуживание|10
Бухгалтерские и юридические услуги|Аудит|20
Бухгалтерские и юридические услуги|Разовые услуги|30
Затраты на оплату труда|Зарплата|10
Затраты на оплату труда|Бонусы|20
Затраты на оплату труда|Фриланс|30
Затраты на оплату труда|Партнеры|40
Затраты на оплату труда|Founders|50
Затраты на оплату труда|Соц. пакет|60
Маркетинг|Реклама|10
Маркетинг|Рассылки и сбор баз|20
Маркетинг|Контент и агентства|30
Маркетинг|Прочие|40
Upwork|Connects|10
Upwork|Поддержание профилей и фаннела|20
Upwork|Верификация и документы|30
Командировки|Билеты|10
Командировки|Проживание|20
Командировки|Прочие|30
Налоги|Налог USA|10
Налоги|Налог Польша ФОТ|20
Налоги|Налог Польша|30
Налоги|Налог РБ|40
Налоги|ПВТ|50
Налоги|ФСЗН|60
Налоги|БГС|70
Налоги|Налог на недвижимость|80
Налоги|Транспортный налог|90
Расходы на офисы|Аренда|10
Расходы на офисы|Еда|20
Расходы на офисы|Интернет и связь|30
Расходы на офисы|Коммунальные|40
Расходы на офисы|Ремонт и уборка|50
Расходы на офисы|Покупки на офис|60
Тулзы|Разработчики|10
Тулзы|Дизайнеры|20
Тулзы|Компания|30
Тулзы|Прочие|40
Sales|Тулзы сейлз|10
Sales|LinkedIn-инструменты|20
Sales|Конференции|30
Sales|Прочие|40
LegionTD|Команда|10
LegionTD|Сервисы|20
$b$, E'\n') l
join public.exp_categories p on p.name = split_part(l,'|',1) and p.parent_id is null
where l <> ''
on conflict do nothing;

insert into public.exp_accounts (name, bank, kind, legal_entity, currency, parser_kind, is_active, sort_order, notes)
select split_part(l,'|',1), nullif(split_part(l,'|',2),''), split_part(l,'|',3), nullif(split_part(l,'|',4),''), split_part(l,'|',5), nullif(split_part(l,'|',6),''), split_part(l,'|',7)='t', split_part(l,'|',8)::int, split_part(l,'|',9)
from regexp_split_to_table($b$
BoA USA|Bank of America|bank|interexy_us|USD|generic_csv|t|10|Источник истории 2026: лист «USA»
Альфа-Банк BY|Альфа-Банк|bank|interexy_by|BYN||t|20|Источник истории 2026: лист «ALFA»
UAE Bank||bank|interexy_uae|AED||t|30|Источник истории 2026: лист «UAE»
Dubai Card|WIO|personal|interexy_uae|AED||t|40|Источник истории 2026: лист «Карта»
Poland Bank||bank|interexy_pl|PLN||t|50|Источник истории 2026: лист «Польша»
Upwork|Upwork|upwork|interexy_us|USD||t|60|Источник истории 2026: лист «Upwork»
PayPal|PayPal|paypal|interexy_us|USD||t|70|Источник истории 2026: лист «Paypal»
Stripe|Stripe|stripe|interexy_us|USD||t|80|Источник истории 2026: лист «Stripe»
Cash||cash||USD||t|90|Источник истории 2026: лист «Cash» · без юрлица: источник средств
Crypto||crypto||USDT||t|100|Источник истории 2026: лист «CRYPTO» · без юрлица: источник средств
ФОТ · все счета (история)|История 2026|bank||USD||f|110|Источник истории 2026: лист «Все счета» · без юрлица: источник средств
$b$, E'\n') l
where l <> '' and not exists (select 1 from public.exp_accounts a where a.name = split_part(l,'|',1));

insert into public.exp_rules (name, priority, is_active, description_contains, category_id, mark_internal)
select split_part(l,'|',1), case when split_part(l,'|',5)='t' then 50 else 100 end, split_part(l,'|',4)='t', split_part(l,'|',1),
  case when split_part(l,'|',3) <> '' then (select c.id from public.exp_categories c join public.exp_categories p on p.id=c.parent_id where c.name=split_part(l,'|',3) and p.name=split_part(l,'|',2))
       when split_part(l,'|',2) <> '' then (select c.id from public.exp_categories c where c.name=split_part(l,'|',2) and c.parent_id is null)
       else null end,
  split_part(l,'|',5)='t'
from regexp_split_to_table($b$
NATURALREADERS|Тулзы|Прочие|t|f
OPENAI|Тулзы|Прочие|t|f
ZOOM|Тулзы|Прочие|t|f
VISUALCV|HR|Сервисы и подписки|t|f
SLACK|Тулзы|Компания|t|f
ATLASSIAN|Тулзы|Компания|t|f
PANDADOC|Тулзы|Компания|t|f
BROWSERSTACK|Тулзы|Разработчики|t|f
BUSINESS MENTOR|Тулзы|Прочие|t|f
FIGMA|Тулзы|Компания|t|f
Hubspot|Тулзы|Прочие|f|f
BLUEDOTHQ|Тулзы|Компания|t|f
Google Workspace|Тулзы|Компания|t|f
Amazon web servic|Тулзы|Компания|t|f
Microsoft-G|Тулзы|Компания|t|f
MICROSOFT#G|Тулзы|Компания|t|f
YESWARE|Sales|Тулзы сейлз|t|f
LOOM SUBSCRIPTION|Sales|Тулзы сейлз|t|f
ANTHROPIC|Тулзы|Разработчики|t|f
Adobe|Тулзы|Дизайнеры|t|f
PEOPLEFORCE|HR|Сервисы и подписки|t|f
CRISP|Маркетинг|Прочие|t|f
MICROSOFT*Ads|Маркетинг|Реклама|t|f
NOTION LABS|Маркетинг|Прочие|f|f
SOKO MEDIA|Маркетинг|Контент и агентства|t|f
SYNERGY AI|Маркетинг|Прочие|t|f
APOLLO.IO|Sales|LinkedIn-инструменты|t|f
HEYREACH|Sales|LinkedIn-инструменты|t|f
CLAY LABS|Sales|LinkedIn-инструменты|t|f
LINKBOOST|Sales|LinkedIn-инструменты|t|f
ZEROBOUNCE|Маркетинг|Рассылки и сбор баз|t|f
MIRRORPROFILES|Sales|LinkedIn-инструменты|t|f
ZAPMAIL|Маркетинг|Рассылки и сбор баз|t|f
FS *PERIODIX|Маркетинг|Рассылки и сбор баз|f|f
INSTANTLY|Маркетинг|Рассылки и сбор баз|t|f
Wire Transfer Fee|Transaction Fee|BoA USA|t|f
External transfer fee|Transaction Fee|BoA USA|t|f
INTERNATIONAL TRANSACTION FEE|Transaction Fee|BoA USA|t|f
Prfd Rwds for Bus|Transaction Fee|BoA USA|t|f
NIC*-DOS DIVISION|Лицензии и регистрация компаний|Продление регистрации и адрес|t|f
Online transfer to CHK|||t|t
IO S. R. O.|Затраты на оплату труда|Партнеры|t|f
WHISKERZ AB|Затраты на оплату труда|Партнеры|t|f
EKATERINA BARANOVA|Затраты на оплату труда|Зарплата|f|f
YESOFT CONSULTING|Затраты на оплату труда|Фриланс|t|f
TATSIANA ZAYATS|Затраты на оплату труда|Фриланс|t|f
ANDREI ZAKHARAU|Затраты на оплату труда|Фриланс|t|f
Viktor Bezai|Затраты на оплату труда|Фриланс|t|f
AXONT LLC|Затраты на оплату труда|Фриланс|t|f
VICTOR OSIPOV|Затраты на оплату труда|Фриланс|t|f
MARIA IZOKH|Затраты на оплату труда|Фриланс|t|f
ARMAN GRIGORYAN|Затраты на оплату труда|Фриланс|t|f
THOTH AI LIMITED|Затраты на оплату труда|Фриланс|t|f
ALEKSEI MALYSHEV|Затраты на оплату труда|Фриланс|t|f
DARWINAPPS|Затраты на оплату труда|Фриланс|t|f
ANDREI LISAU|Затраты на оплату труда|Фриланс|t|f
PE OLEG ABRAMOV|Затраты на оплату труда|Фриланс|t|f
RUSLAN MIRZAZADA|Затраты на оплату труда|Фриланс|t|f
ANTON SHKURAY|Затраты на оплату труда|Фриланс|t|f
VREZH BABAKEKHIAN|Затраты на оплату труда|Фриланс|t|f
MATSVEI BALAKHONAU|Затраты на оплату труда|Фриланс|t|f
YULIYA BABITSKAYA|Затраты на оплату труда|Фриланс|t|f
DZMITRY SHUSHKEVICH|Затраты на оплату труда|Фриланс|t|f
MAKSIM VASILENKA|Затраты на оплату труда|Фриланс|t|f
VIKTORYIA BADRUNOVA|Затраты на оплату труда|Фриланс|t|f
ANDREI ZELENKOWSKI|Затраты на оплату труда|Фриланс|t|f
KSENIYA MARDVINAVA|Затраты на оплату труда|Фриланс|t|f
YUHENI HARABETS|Затраты на оплату труда|Фриланс|t|f
NIKITA KISIALEU|Затраты на оплату труда|Фриланс|t|f
ANNA SLIVANKOVA|Затраты на оплату труда|Фриланс|t|f
EGOR KORTI|Затраты на оплату труда|Фриланс|t|f
YAKAU HRYHORYEU|Затраты на оплату труда|Фриланс|t|f
YURY ANTONAU|Затраты на оплату труда|Фриланс|t|f
TSIMAFEI KRAMKO|Затраты на оплату труда|Фриланс|t|f
NATALLIA PRAKAPCHUK|Затраты на оплату труда|Зарплата|t|f
DANIIL MELIKHOV|Затраты на оплату труда|Зарплата|t|f
Dmitriy Spirin|Затраты на оплату труда|Фриланс|t|f
waqar aze|Маркетинг|Прочие|t|f
REDHEAD DIGITAL|Маркетинг|Контент и агентства|t|f
PE HUL IVAN|Затраты на оплату труда|Фриланс|t|f
VIKTORYIA SUBOCH|Затраты на оплату труда|Зарплата|t|f
IE ELENA KOSCHAEVA|Затраты на оплату труда|Зарплата|t|f
HANNA KORENCHUK|Затраты на оплату труда|Зарплата|t|f
Korenchuk Hanna|Затраты на оплату труда|Зарплата|t|f
TSIMAFEI BYKAU|Затраты на оплату труда|Зарплата|t|f
ULADZISLAU KRUTSIKAU|Затраты на оплату труда|Зарплата|t|f
IE HLEB KAVALEUSKI|Затраты на оплату труда|Зарплата|t|f
PAVEL KHMYZ|Затраты на оплату труда|Зарплата|t|f
MARINA DASHUK|Затраты на оплату труда|Зарплата|t|f
ANASTASIYA KALENKOVICH|Затраты на оплату труда|Зарплата|t|f
ALIAKSANDR LIASHKO|Затраты на оплату труда|Зарплата|t|f
MARYIA KLACHKOVA|Затраты на оплату труда|Зарплата|t|f
MIKHAIL VIARYHA|Затраты на оплату труда|Зарплата|t|f
EKATERINA KHMELEVSKAYA|Затраты на оплату труда|Зарплата|t|f
IE MIKALAI YURKEVICH|Затраты на оплату труда|Зарплата|t|f
Mikalai Yurkevich|Затраты на оплату труда|Зарплата|t|f
TAMARA VALODZINA|Затраты на оплату труда|Зарплата|t|f
IVAN YELISEYEU|Затраты на оплату труда|Зарплата|t|f
ULADZISLAU MANIUKOU|Затраты на оплату труда|Зарплата|t|f
IVAN KARACHUN|Затраты на оплату труда|Зарплата|t|f
VYACHASLAU SAPRONENKO|Затраты на оплату труда|Зарплата|t|f
DMITRY MELNIKOV|Затраты на оплату труда|Зарплата|t|f
DZMITRY DANKOU|Затраты на оплату труда|Зарплата|t|f
ALIAKSANDRA BASLYK|Затраты на оплату труда|Зарплата|t|f
ALIAKSEI ANOKHAU|Затраты на оплату труда|Зарплата|t|f
ALIAKSEI SAHANOVICH|Затраты на оплату труда|Зарплата|t|f
ALI SALEHI ABBAS|Затраты на оплату труда|Зарплата|t|f
ANASTASIYA KALINNIKAVA|Затраты на оплату труда|Зарплата|t|f
KIRYL FILIPOVICH|Затраты на оплату труда|Зарплата|t|f
MARYIA ANTANOVICH|Затраты на оплату труда|Зарплата|t|f
MIKHAIL KUDRAVETS|Затраты на оплату труда|Зарплата|t|f
NADZEYA HURINOVICH|Затраты на оплату труда|Зарплата|t|f
NIKITA SHONTS|Затраты на оплату труда|Зарплата|t|f
KSENIA BARNAVITSKAYA|Затраты на оплату труда|Зарплата|t|f
PALINA KANAVALAVA|Затраты на оплату труда|Зарплата|t|f
ROMAN TSIKHAMIRAV|Затраты на оплату труда|Зарплата|t|f
ULADZISLAU KAZELA|Затраты на оплату труда|Зарплата|t|f
VLADISLAV FEDOTOV|Затраты на оплату труда|Зарплата|t|f
SIARHEI KUZMICH|Затраты на оплату труда|Зарплата|t|f
EGOR SHCHUKIN|Затраты на оплату труда|Зарплата|t|f
ANZHELIKA PALAHINA|Затраты на оплату труда|Зарплата|t|f
LIZAVETA SHUBIANOK|Затраты на оплату труда|Зарплата|t|f
ARTEM MOROZOV|Затраты на оплату труда|Зарплата|t|f
ALIAKSANDR KULESH|Затраты на оплату труда|Зарплата|t|f
ANDREI BUBIANTSOU|Затраты на оплату труда|Зарплата|t|f
VLADISLAV ROMANOVSKY|Затраты на оплату труда|Зарплата|t|f
HANNA BRANAVETS|Затраты на оплату труда|Зарплата|t|f
ILYA STAKHNO|Затраты на оплату труда|Зарплата|t|f
YAN MARINICH|Затраты на оплату труда|Зарплата|t|f
SP YAN MARYNICH|Затраты на оплату труда|Зарплата|t|f
DARYA VIALICHKA|Затраты на оплату труда|Зарплата|t|f
DARYIA SHATSIANOK|Затраты на оплату труда|Зарплата|t|f
MAKSIM BALASHOV|Затраты на оплату труда|Зарплата|t|f
ULADZISLAU KARATAI|Затраты на оплату труда|Зарплата|t|f
Do IT Programming|Затраты на оплату труда|Фриланс|t|f
PAYONEER INC DES:ACH DEBIT|||t|t
KRISP|HR|Сервисы и подписки|t|f
GAMMA.APP|Тулзы|Прочие|t|f
CLOUDFLARE|Тулзы|Прочие|t|f
2COCOM*MAXON|Тулзы|Разработчики|t|f
Google ADS|Маркетинг|Реклама|t|f
THOTH A|Затраты на оплату труда|Фриланс|t|f
MARK ANTHONY CRICHLOW|Затраты на оплату труда|Зарплата|t|f
SARA BALGABAYEVA|Затраты на оплату труда|Фриланс|t|f
ILYA KUDZIN|Затраты на оплату труда|Зарплата|t|f
BARZDOVA|Затраты на оплату труда|Зарплата|t|f
DRAHUN|Затраты на оплату труда|Зарплата|t|f
NEBOVA|Затраты на оплату труда|Зарплата|t|f
BEREZHNIAK|Затраты на оплату труда|Фриланс|t|f
SAKHARCHUK|Затраты на оплату труда|Зарплата|t|f
STSEPAVY|LegionTD|Команда|t|f
PRANOVICH|Затраты на оплату труда|Зарплата|t|f
RUDENKO|LegionTD|Команда|t|f
TRIPO AI|Тулзы|Прочие|f|f
RENDER.COM|Тулзы|Прочие|t|f
Value Added Tax|Transaction Fee|Прочие банки|t|f
COURSERA|Сотрудники|Обучение|t|f
$b$, E'\n') l
where l <> '' and not exists (select 1 from public.exp_rules r where r.name = split_part(l,'|',1));
