# Черга синтетичних лістингів для бота

[All 20 market identities](branding/identities.png). Browser screenshots from the isolated exchange:

| View | Previous | Updated |
| --- | --- | --- |
| Admin queue | [Before](branding/admin-before.png) | [After](branding/admin-after.png) |
| Admin 390 px | [Before](branding/admin-mobile-before.png) | [After](branding/admin-mobile-after.png) |
| Markets 1440 px | [Before](branding/markets-desktop-before.png) | [After](branding/markets-desktop-after.png) |
| Markets 390 px | [Before](branding/markets-mobile-before.png) | [After](branding/markets-mobile-after.png) |
| Chart | [Before](branding/chart-before.png) | [After](branding/chart-after.png) |

The marks use the supplied board (SHA-256 `d381b9ae1ad15fba56f1c8a37c4fb06b6cb5f83f973f60b17e0749fb325ad04f`). Each symbol was isolated from its labeled panel and fitted to a square field. PNG exports are 32, 128, 256 and 512 px. Enlarged exports retain the source raster's detail limit. [24 px in Markets](branding/markets-icons-24.png) · [32 px in Markets](branding/markets-icons-32.png).

The per-regime chart links below document the original #730 scenarios.


Усі 20 ринків ізольовані. Ціни й обсяги генерує VOLTEX, умовна одиниця котирування — **SIMUSDT**. Активи не реєструються в публічному каталозі або торговому рушії. Усі старти в таблиці о **13:00 UTC**, інтервал — **480 годин**. Посилання в колонці режиму відкриває знімок відповідного графіка в адмінпанелі на 4h.

| Слот | Логотип і назва | Тикер | Ціна, SIMUSDT | Режим генератора | Години | Дата UTC | Seed |
|---|---|---|---:|---|---:|---|---|
| LQ-01 | <img alt="MRVE" src="../../../frontend/public/listing-training/mrve.png" width="32" height="32"> Miravelle | MRVE | 0.48 | [G01 · Плавный тренд с остановками](charts/LQ-01.png) | 168 | 2026-12-20 | lq20-v1-miravelle-01 |
| LQ-02 | <img alt="VELK" src="../../../frontend/public/listing-training/velk.png" width="32" height="32"> Velkora | VELK | 1.75 | [G02 · Диапазон с ложными выходами](charts/LQ-02.png) | 96 | 2027-01-09 | lq20-v1-velkora-02 |
| LQ-03 | <img alt="ORBT" src="../../../frontend/public/listing-training/orbt.png" width="32" height="32"> Orbinth | ORBT | 0.092 | [G03 · Сжатие и прорыв](charts/LQ-03.png) | 120 | 2027-01-29 | lq20-v1-orbinth-03 |
| LQ-04 | <img alt="TESV" src="../../../frontend/public/listing-training/tesv.png" width="32" height="32"> Tessavon | TESV | 3.24 | [G04 · Импульс и повторная проверка уровня](charts/LQ-04.png) | 72 | 2027-02-18 | lq20-v1-tessavon-04 |
| LQ-05 | <img alt="CLVX" src="../../../frontend/public/listing-training/clvx.png" width="32" height="32"> Caelvexa | CLVX | 0.65 | [G05 · Ступени с глубокими откатами](charts/LQ-05.png) | 192 | 2027-03-10 | lq20-v1-caelvexa-05 |
| LQ-06 | <img alt="RAVD" src="../../../frontend/public/listing-training/ravd.png" width="32" height="32"> Ravodel | RAVD | 2.83 | [G06 · Снижение с отскоками](charts/LQ-06.png) | 144 | 2027-03-30 | lq20-v1-ravodel-06 |
| LQ-07 | <img alt="MNYX" src="../../../frontend/public/listing-training/mnyx.png" width="32" height="32"> Marnyx | MNYX | 5.16 | [G07 · Капитуляция и стабилизация](charts/LQ-07.png) | 96 | 2027-04-19 | lq20-v1-marnyx-07 |
| LQ-08 | <img alt="LUNE" src="../../../frontend/public/listing-training/lune.png" width="32" height="32"> Orelune | LUNE | 0.38 | [G08 · Восстановление через основание](charts/LQ-08.png) | 240 | 2027-05-09 | lq20-v1-orelune-08 |
| LQ-09 | <img alt="SLVH" src="../../../frontend/public/listing-training/slvh.png" width="32" height="32"> Solveth | SLVH | 7.42 | [G09 · Распределение и разворот](charts/LQ-09.png) | 216 | 2027-05-29 | lq20-v1-solveth-09 |
| LQ-10 | <img alt="VYTH" src="../../../frontend/public/listing-training/vyth.png" width="32" height="32"> Veyrith | VYTH | 0.815 | [G10 · Двойная проверка поддержки](charts/LQ-10.png) | 168 | 2027-06-18 | lq20-v1-veyrith-10 |
| LQ-11 | <img alt="IXVO" src="../../../frontend/public/listing-training/ixvo.png" width="32" height="32"> Ithravox | IXVO | 1.36 | [G11 · Расширяющийся диапазон](charts/LQ-11.png) | 120 | 2027-07-08 | lq20-v1-ithravox-11 |
| LQ-12 | <img alt="ESMY" src="../../../frontend/public/listing-training/esmy.png" width="32" height="32"> Esmoryn | ESMY | 0.164 | [G12 · Затухающие колебания](charts/LQ-12.png) | 144 | 2027-07-28 | lq20-v1-esmoryn-12 |
| LQ-13 | <img alt="KNTR" src="../../../frontend/public/listing-training/kntr.png" width="32" height="32"> Kinaltre | KNTR | 4.28 | [G13 · Ускорение и охлаждение](charts/LQ-13.png) | 96 | 2027-08-17 | lq20-v1-kinaltre-13 |
| LQ-14 | <img alt="DRPH" src="../../../frontend/public/listing-training/drph.png" width="32" height="32"> Drelphor | DRPH | 9.35 | [G14 · Резкое снижение и частичный выкуп](charts/LQ-14.png) | 72 | 2027-09-06 | lq20-v1-drelphor-14 |
| LQ-15 | <img alt="NVSA" src="../../../frontend/public/listing-training/nvsa.png" width="32" height="32"> Nivessa | NVSA | 0.725 | [G15 · Длительная консолидация](charts/LQ-15.png) | 288 | 2027-09-26 | lq20-v1-nivessa-15 |
| LQ-16 | <img alt="AUVR" src="../../../frontend/public/listing-training/auvr.png" width="32" height="32"> Auvrion | AUVR | 2.18 | [G16 · Короткие всплески в боковике](charts/LQ-16.png) | 48 | 2027-10-16 | lq20-v1-auvrion-16 |
| LQ-17 | <img alt="HLYT" src="../../../frontend/public/listing-training/hlyt.png" width="32" height="32"> Helythra | HLYT | 0.057 | [G17 · Возрастающие волны](charts/LQ-17.png) | 192 | 2027-11-05 | lq20-v1-helythra-17 |
| LQ-18 | <img alt="PVAR" src="../../../frontend/public/listing-training/pvar.png" width="32" height="32"> Pelvaris | PVAR | 6.48 | [G18 · Серия неудачных пробоев](charts/LQ-18.png) | 144 | 2027-11-25 | lq20-v1-pelvaris-18 |
| LQ-19 | <img alt="SKLO" src="../../../frontend/public/listing-training/sklo.png" width="32" height="32"> Skeloria | SKLO | 1.925 | [G19 · Тихий рынок со сменой волатильности](charts/LQ-19.png) | 240 | 2027-12-15 | lq20-v1-skeloria-19 |
| LQ-20 | <img alt="VDLS" src="../../../frontend/public/listing-training/vdls.png" width="32" height="32"> Vordalis | VDLS | 0.312 | [G20 · Чередование направленных импульсов](charts/LQ-20.png) | 120 | 2028-01-04 | lq20-v1-vordalis-20 |

[Календар CSV](schedule.csv) · [Конфігурації](../../../src/shared/trainingListingDefinitions.json) · [Маніфест OHLCV з SHA-256 кожного файлу](replay-manifest.json) · [Мобільний графік](charts/mobile.png)

## Робота з чергою

У розділі **Листинги → Очередь листингов** виберіть слот і натисніть **Открыть график**. Доступні 1m, 5m, 15m, 1h, 4h та 1d. Адмінський попередній перегляд показує завершений епізод. Штатний режим читання повертає лише завершені свічки станом на серверний час після старту слота.

Попереднє погодження черги й увімкнення — окремі дії адміністратора. Автозапуск вимкнено за замовчуванням. Лише в ізольованому середовищі його дозволяє налаштування LISTING_QUEUE_TRAINING=isolated. Власний простір ключів не успадковує згоду зі старого кандидата. Стан слота, запис аудиту та наступний системний alarm фіксуються однією транзакцією. Плановий час моделі залишається точним при доставці в межах 60 секунд, фактичний час обробки зберігається в аудиті. Більше запізнення зупиняє чергу до погодження майбутніх дат. Пауза не змінює вже відкриті епізоди.

## Прискорене тренування

У checkout з установленими залежностями Worker запустіть `node scripts/replay-training-listings.cjs --out ./private-training-run` із Node 22.13+ або 24. Каталог виведення має бути новим. Команда запускає той самий контролер черги з віртуальним годинником та SQLite у пам'яті. Вона генерує 120 файлів JSONL і manifest.json. Кожен рядок — завершена свічка з часом відкриття в секундах UTC, OHLC та обсягом. Маніфест містить порядок епізодів, час старту, seed, версію, кількість свічок і SHA-256 кожної серії. Прогін виконується офлайн. Для послідовної подачі боту використовуйте файли в порядку маніфесту й передавайте свічку після закриття її інтервалу. Наприкінці епізоду останній неповний календарний інтервал закривається в момент його завершення.

Годинник production не перемикається. Тренувальний запуск не створює угод, ордерів, фінансових балансів або записів у таблицях публікації лістингів. Для відкату зупиніть приватну чергу і поверніть попередній код, зберігши журнал. Тест відкату відкриває ті самі дані SQLite попереднім Worker.

[Процедура релізу й відкату та HTTP-доступ для бота](RELEASE.md) · [Перевірки](ACCEPTANCE.md) · [Адмінпанель на 1440 px](listing-queue-1440.png) · [Адмінпанель на 390 px](listing-queue-390.png)
