# Дані v2 для суворої перевірки "кілька справжніх китів тижнями набирають малу монету" (ERC-20, Ethereum)

Зібрано 2026-12-04 (вечір) і 2026-12-05. Великі файли - у `exports/big/whale_accum/` (перекази) і `exports/big/whale_accum2/`
(нові позначки і нові вхідні дані); обидві папки не в git. Тут лише факти про дані.
**Жодних цін, прибутковостей, результатів чи сигналів тут не рахувалося.**

Навіщо: у першій перевірці (`PREREGISTRATION_WHALE_ACCUM.md`, `RESULTS_WHALE_ACCUM_UA.md`, 105 токенів) "китами" часто були біржові
гаманці та депозитні адреси. Для суворішого повтору потрібні: (1) більше токенів, (2) дані, з яких можна відрізнити справжнього кита
від біржової "сантехніки" - звідки гаманець отримав гроші, чи відсилає назад на біржу, скільки в нього контрагентів, і чи пов'язані
між собою кілька "китів". Ці дані тут зібрано. Правил "хто кит" тут **немає** - їх треба записати в плані до розрахунків.

## Коротко
- Повністю завантажено переказів: **255 токенів із 282** (у v1 було 105) - **150 нових**, разом **122 521 712** переказів
  (нові - 75 808 200), 7.1 ГБ gzip. З них ≥ 18 місяців історії у вікні: 210 (нових - 117).
- Найменш ліквідні дві чверті тепер майже повні: 71 з 71 і 69 з 70.
- Не завантажено: 6 почато й не дочекано, 5 пропущено як надто важкі (> 3 млн переказів), 16 не почато (усі - великі,
  прогноз > 1.5 млн переказів, найліквідніша чверть).
- Файли v1 не змінено (перевірено SHA-256, див. "Перевірки"). Нові позначки адрес і нові вхідні дані лежать окремо в `whale_accum2`.

## 1. Покриття
| ліквідність (квартиль, 1 = найменш ліквідні) | токенів | повністю | з них нових (не було у v1) | почато, не дочекано | пропущено як важкі | не почато |
|---|---|---|---|---|---|---|
| 1 | 71 | 71 | 28 | 0 | 0 | 0 |
| 2 | 70 | 69 | 37 | 0 | 1 | 0 |
| 3 | 71 | 69 | 49 | 0 | 2 | 0 |
| 4 | 70 | 46 | 36 | 6 | 2 | 16 |
| **разом** | **282** | **255** | **150** | **6** | **5** | **16** |

- **Нові повні токени (150)**: CELR, NEWT, PROVE, HFT, Q, TLM, STG, CHR, FF, ACX, PERL, MOCA, ICNT, DENT, BIGTIME, SNX, LUMIA, EUL,
  ORDER, MAV, ZRX, ZBT, AMP, POWR, TOWNS, FRONT, SPELL, API3, PROM, KNC, ANKR, TRIA, RAD, KP3R, CTSI, IDEX, INX, DUSK, TURTLE, BAL, ID,
  SAHARA, PYR, BAND, WAXP, SOPH, USUAL, OBOL, XAN, PIXEL, MORPHO, CLV, PHA, ATA, G, YB, HYPER, DODO, BREV, BARD, MANA, BADGER, ZETA,
  SUPER, RLC, PTB, YGG, COTI, JASMY, SIGN, RED, MAGIC, YFII, POWER, SYRUP, ERA, NKN, LPT, COW, ALICE, TRB, SXT, HOT, NIL, IOTX, NOM,
  LINEA, ZKC, ESP, STO, EDEN, BAT, LQTY, ZKP, REZ, CFG, KERNEL, BEAMX, OPN, STORJ, OMG, TURBO, SSV, SPK, ROBO, ALT, ARKM, REN, APR, RSR,
  RE, PEOPLE, LIT, GWEI, OPEN, SENT, SKY, RAVE, MKR, BLUR, MOVE, CHZ, HEMI, RESOLV, STRK, UNFI, IMX, EDGE, BILL, BIO, AGIX, AXS, BSB,
  ZRO, ZAMA, BASED, NEIRO, INJ, RIVER, VIRTUAL, WLD, FIS, ELF, RAMP, DEGO, MC, PROMPT, SWELL, KEEP, H.
  Усі 20 токенів, які у v1 були "почато, не дочекано", тепер повні. 31 з нових - уже зняті з Binance.
- Нові з історією < 18 місяців у вікні (з'явилися пізно), місяців: Q 15.3, FF 14.4, ZBT 13.5, TRIA 10.5, INX 10.3, TURTLE 14.0,
  SAHARA 17.5, XAN 14.4, YB 14.5, BREV 11.4, BARD 15.4, PTB 15.3, NOM 15.4, LINEA 15.9, ESP 10.0, EDEN 14.5, ZKP 12.1, OPN 10.8, SPK 17.9,
  ROBO 13.3, APR 14.5, RE 6.6, LIT 13.1, GWEI 10.7, OPEN 16.9, RAVE 13.5, EDGE 9.4, BILL 11.7, BSB 12.8, ZAMA 12.6, BASED 10.7,
  RIVER 14.4, H 5.7.
- **Почато, не дочекано (6)**: GRT, ENS, FLOKI, SAND, POL, PENDLE (часткові `logs/*.csv` лишилися, наступний запуск продовжить).
- **Пропущено як важкі (5)**: QNT і MEME (як у v1), MOG (прогноз 5.37 млн), 1INCH (9.44 млн), SPX (4.08 млн).
- **Не почато (16)**: APE, RENDER, EIGEN, LDO, ETHFI, GALA, FET, UNI, AAVE, ONDO, CRV, WLFI, SHIB, LINK, ENA, PEPE - усі з прогнозом
  > 1.5 млн переказів, свідомо в кінці черги; більшість понад 3 млн, тобто на публічних серверах їх не взяти.
- Перекіс: нерозібране - лише найліквідніші великі монети; для питання про **малу** капіталізацію набір тепер майже повний.
- Звідки нові токени (останній сервер): BlockPI 51, Tenderly 42, Polkachu 35, MEV Blocker 22.

## 2. Як качали (сервери)
- Той самий скрипт і ті самі правила, що у v1: `analysis/whale_accum/fetch_logs.js` (без змін), публічні сервери без ключів,
  пропуск токена, якщо > 3 млн переказів. Запуски: 2026-12-04 17:02-20:25 UTC (перервано, бо закінчилася сесія; процеси зникли)
  і 2026-12-05 06:36-11:01 UTC.
- **Відновлення після перерви 2026-12-04**: для всіх 40 почато-недочеканих токенів розмір файлу збігся із збереженим у
  `fetch_state.json` до байта (обрізати нічого не довелося), завантаження продовжилося з того самого блоку.
- **Tenderly** (`gateway.tenderly.co/public/mainnet` і `mainnet.gateway.tenderly.co`): ліміт 1 ГБ трафіку **спільний для обох адрес**,
  і це не "оновлення о фіксованій годині", а 24 години від першого запиту (заголовок `x-tdly-egress-reset-timestamp`). 2026-12-05 о 06:35
  ліміт був повний (1 000 МБ); використано з 06:36 до 07:17 UTC. Спостерігач `tenderly_watch.js` зупинив завантаження, коли лишилося < 40 МБ.
  Наступне оновлення - 2026-12-06 ~06:35 UTC.
- Після зупинки на Tenderly один токен (OMG) уже був повністю стиснутий, але стан ще не встиг записатися. Перевірено вручну: розпакований
  файл має рівно збережену кількість байтів (87 677 662) і рядків (441 271 з заголовком) - позначено "done". Недописаний тимчасовий
  `TURBO...csv.gz.tmp` видалено; 15 токенів, повністю скачаних з Tenderly, стиснуто окремим коротким запуском (`--only=...`).
- Далі - BlockPI public, Polkachu, MEV Blocker. Одна група з 22 токенів (RSR, MKR, IMX, ...) на BlockPI йшла надто повільно (~2% вікна
  за 16 хв). О 10:08 її розділено на 3 частини скриптом `split_group2.js`: 7 токенів передано Polkachu (крок назад на 1 блок),
  7 - MEV Blocker (на 2 блоки), 8 лишилося на BlockPI. Для перенесених токенів рядки з блоків, що качаються повторно, мали б бути
  обрізані з кінця файлу - таких рядків виявилося 0, тож нічого не видалено; ці 1-2 блоки просто скачано ще раз. Журнал - `split_group2.log`,
  стан до поділу - `fetch_state_before_split.json`. Усі 22 токени після цього завершено.
- О 11:01 завантаження зупинено вручну: три групи, що щойно почалися (FLOKI/SAND/POL/PENDLE, ENS, GRT), не встигали до кінця.
- Etherscan у v2 **не відкривався взагалі** (див. розділ 4).

## 3. Перевірки (що реально запускали)
- **Файли v1 не змінено**: SHA-256 116 файлів v1 (105 файлів переказів + позначки + coverage) порівняно зі знімком
  `exports/big/whale_accum2/v1_snapshot/SHA256SUMS_v1.txt`: усі збіглися, крім `fetch_state.json` і `coverage.json`, які за задумом
  оновлюються при кожному запуску (їх стан на кінець v1 збережено в `v1_snapshot/`). Перевірено на початку й наприкінці роботи.
- **Цілісність 150 нових файлів** (`check_logs2.js` → `logs_integrity2.json`): кожен файл повністю розпаковано; розмір = збереженому,
  кількість рядків = збереженій, заголовок правильний, у кожному рядку 7 полів, блоки в межах вікна і без повторів (пара блок + logIndex
  строго зростає), час не спадає і в межах вікна. **150 з 150 без помилок**, 75 808 200 рядків.
- **Незалежна перекачка** (`verify_logs_sample2.js`): випадкові діапазони по 5 000 блоків з нових токенів перекачано з іншого сервера,
  ніж той, що качав токен останнім, і порівняно поштучно (блок, logIndex, from, to, amount): 40 з 40 і 38 з 38 однакові (2 діапазони MEV
  Blocker не відповів - пропущено). Результати - `verify_sample2_run1.json`, `verify_sample2.json`.
- **Час блоку**: 40 випадкових рядків порівняно із заголовками блоків - 0 розбіжностей (`fetch_state.json`, `timestampCheck`).
  Подій без точного часу (`tsInterpolated`) - 0, нестандартних подій - 0 у всіх нових токенах.
- **Нові вхідні дані** (розділ 5) перевірено окремим кодом `verify_inputs2.js`: 40 випадкових адрес, для них заново з сирих файлів усіх 255 токенів пораховано накопичені перекази, контрагентів, токени і кількості біржових отримань/відправок на кожен їхній день (3 203 рядки `addr_day`), суми `ex_flows` (123 092 рядки), перших відправників (427 пар токен-адреса) і кількість переказів між кандидатами по кожному з 255 токенів - **0 розбіжностей** (`inputs/verify_inputs2.json`). Суми часток пропозиції (`*_supply_share`) цією звіркою не перевірялися. Ще раніше та сама звірка на пробних наборах (3 і 173 токени): 0 розбіжностей. Звірка бере ті самі файли позначок, тож помилку в самих позначках вона не виявить.

## 4. Позначки адрес v2 (`exports/big/whale_accum2/labels/`)
- Той самий алгоритм, що у v1 (`analysis/whale_accum2/classify_addresses2.js` - копія `classify_addresses.js`), але на всіх 255 повних
  токенах; позначки v1 у `exports/big/whale_accum/labels/` не чіпалися.
- Зміни v2: (1) Etherscan **не відкривався**: назви сторінок беруться лише з кешу v1 (44 відомі адреси + 150 ймовірних біржових
  гаманців, перевірених у v1). Із 150 найбільших ймовірних біржових гаманців v2 назва з кешу є в 107 (82 мають публічну назву, 78 з
  них - біржові); решта 43 - "не перевірено" (порожня назва). (2) `eth_getCode` - пакетами (Polkachu по 50, MEV Blocker по 10).
- Підсумок: 82 відомі адреси (42 перевірені біржові), 1 286 пулів Uniswap V2/V3 і SushiSwap, ймовірних біржових гаманців 2 793
  (з них звичайних гаманців, що використовуються, 2 243), пересилачів на відомі біржі - 1 247 952 адреси, на ймовірні біржові
  гаманці - 1 753 369; тип коду перевірено для 69 602 адрес (56 204 звичайні гаманці, 10 019 контрактів, 3 379 з EIP-7702).
  Файли: `known_addresses.json`, `lp_pools.json`, `code_cache.json`, `candidate_sink_tags.json`, `address_flags.csv.gz`,
  `per_token/<файл>.json.gz`, `classify_summary.json`.
- **Ці позначки статичні**: "пересилач" і "ймовірний біржовий гаманець" визначено за всім вікном 2022-2026, тобто з участю майбутніх
  переказів. Відомі біржі - теж на сьогодні. Для причинної (без зазирання вперед) перевірки використовувати їх треба обережно
  (див. розділ 5, застереження).

## 5. Нові вхідні дані для "справжніх китів" (`exports/big/whale_accum2/inputs/`, скрипт `analysis/whale_accum2/build_inputs2.js`)
Лише локальні файли, без мережі. **День** = UTC-день, номер `floor(ts / 86400)` (18993 = 2022-01-01, 20787 = 2026-11-30).
Кожне значення "за день d" - **накопичене з початку вікна до кінця дня d включно**; для рішення на початку дня d треба брати день d-1
(або останній рядок адреси з днем < d). Рядки пишуться лише для днів, коли в адреси був переказ; між ними значення не змінюються.
Перекази з `from = to` і з нульовою сумою не рахуються. "Біржовий клас" контрагента: 1 = відома біржа (перевірена), 2 = ймовірний
біржовий гаманець (звичайний гаманець), 3 = пересилач (депозитна адреса) цього токена на відому біржу або на ймовірний біржовий гаманець.

| файл | що всередині |
|---|---|
| `addr_day/shard_XXX.csv.gz` (128 частин за адресою) | **по адресі по дню, по ВСІХ токенах разом**: `cum_transfers` (переказів), `cum_counterparties` (різних контрагентів, без 0x0), `cum_tokens` (різних токенів), кількість отримань від / відправок до біржового класу 1/2/3 (`cum_in_exchange_n`, `cum_in_sink_n`, `cum_in_forwarder_n`, `cum_out_*`), у скількох токенах були такі отримання / відправки (`cum_tokens_in_from_exclass`, `cum_tokens_out_to_exclass`), і **сума отриманого від / відправленого до біржового класу в частках обігової пропозиції** відповідного токена на день переказу (`cum_in_exclass_supply_share`, `cum_out_exclass_supply_share`; сума часток по токенах - різні токени мають різні одиниці, тому сумуються частки) |
| `ex_flows/<файл>.csv.gz` | **по токену, по адресі, по дню** (лише дні з біржовим переказом): накопичені суми в найменших одиницях токена, отримані від класу 1/2/3 і відправлені до класу 1/2/3 (`cum_in_exchange, cum_in_sink, cum_in_forwarder, cum_out_exchange, cum_out_sink, cum_out_forwarder`) |
| `first_funder/<файл>.csv.gz` | **по токену, по адресі**: перше надходження цього токена - день, блок, logIndex, хеш транзакції, хто надіслав (`funder`), сума, і клас відправника (`mint`, `exchange`, `dex`, `bridge`, `lp_pool`, `candidate_exchange_sink`, `forwarder` або порожньо) |
| `candidates.csv.gz` | по токену: адреси, у яких нижня межа балансу хоч раз досягла ≥ 0.05% обігової пропозиції (день першого досягнення), і причина виключення як інфраструктури (`known_exchange`, `known_dex`, `known_bridge`, `lp_pool`, `candidate_exchange_sink`, `token_contract`, `burn_or_zero`, або порожньо = кандидат). Поріг навмисно нижчий за поріг кита в плані v1 (0.25%), щоб будь-яке суворіше правило було підмножиною |
| `edges_candidates.csv.gz` | **усі прямі перекази будь-якого токена між двома кандидатами** (не інфраструктура): токен, день, блок, logIndex, хеш, from, to, сума, частка від обігової пропозиції - для зв'язування "кількох китів", які насправді один власник |
| `supply/<файл>.csv.gz` | по токену по дню: пропозиція `S`, обігова `CS` (без 0x…dead і 0x…0001), сума нижніх меж балансів `SL` і прапорець `SL > S` - ті самі правила, що в плані v1, розділ 1.5 |
| `summary.json`, `build_inputs2.log` | підсумки по кожному токену і по всьому набору |

- **Обсяги**: 255 токенів, 12 888 168 різних адрес, 37 833 149 рядків "адреса-день" (`addr_day`, 613 МБ gzip), `ex_flows` 773 МБ, `first_funder` 1.3 ГБ, 122 074 пари токен-кандидат (83 099 різних адрес-кандидатів не інфраструктура; як інфраструктуру позначено: ймовірні біржові гаманці 7 155, відомі біржі 2 322, пули 397, мости 131, DEX 141, контракти токенів 16), 8 481 754 прямі перекази між кандидатами (450 МБ). Збірка тривала 45 хв
- **Пропозиція (`supply/`)**: для BNT, EUL, MKR, ZETA сума нижніх меж балансів перевищує пропозицію (`SL > S`), бо токени випускаються/знищуються через власний контракт або інший механізм. Для BNT це виправляє правило "контракт токена = джерело випуску" (1 665 днів → 0). Для **EUL (1 624 дні), MKR (1 774) і ZETA (1 765)** розбіжність лишається майже на всі дні - за правилом плану v1 ці дні не придатні для оцінки; частки пропозиції для цих трьох токенів ненадійні.
- **Застереження**:
  - Біржовий клас контрагента береться зі **статичних** позначок (розділ 4): чи є адреса пересилачем або ймовірним біржовим гаманцем,
    визначено за всім вікном. Відомі біржі - мітки на сьогодні. Самі лічильники й суми накопичуються строго в часі, але позначка "біржа"
    у минулому дні може спиратися на майбутню поведінку адреси. У плані треба або прийняти це як обмеження, або перерахувати клас
    причинно.
  - "Перший відправник" - лише перше надходження **цього токена** на Ethereum; ETH чи інші токени, якими гаманець поповнювали, тут не
    видно (транзакцій ETH немає в даних). Для "звідки гроші" доступні лише перекази 255 токенів.
  - Кількість контрагентів і переказів - лише по 255 завантажених токенах; справжня активність гаманця ширша.
  - Сума часток пропозиції різних токенів - умовна одиниця (зручна для порівняння "переважно з бірж / переважно на біржі"), а не гроші.

## 6. Обмеження (як у v1, коротко)
Лише Ethereum mainnet; L2 і інші мережі не видно; перекази всередині бірж не видно; позначки бірж неповні (невідомий біржовий гаманець
може виглядати як кит - для цього й зібрано розділ 5); тип коду адреси - на сьогодні; відповідність тікера через CoinGecko для знятих
монет слабша.

## Скрипти (усі в `analysis/whale_accum2/`)
`build_inputs2.js` (нові вхідні дані), `classify_addresses2.js` (позначки v2), `verify_inputs2.js` (незалежна звірка нових вхідних
даних), `check_logs2.js` (цілісність нових файлів), `verify_logs_sample2.js` (перекачка з іншого сервера), `split_group2.js` (поділ
повільної групи), `tenderly_watch.js` (спостерігач ліміту Tenderly). Завантаження - незмінний `analysis/whale_accum/fetch_logs.js`.

Повторити: `node analysis/whale_accum/fetch_logs.js --hours=5 --eps=blockpi,tenderly,polkachu,mevblocker` (з `tenderly_watch.js` поруч),
потім `node --max-old-space-size=16384 analysis/whale_accum2/classify_addresses2.js`,
`node --max-old-space-size=40000 analysis/whale_accum2/build_inputs2.js`, `node analysis/whale_accum2/verify_inputs2.js --n=40`.

---

# English summary

Dataset v2 for a strict "several real whales accumulate a low-cap token for weeks" re-test. No prices, returns, outcomes or signals
were computed.

- **Coverage**: 255 of 282 tokens have complete Transfer logs for 2022-01-01..2026-11-30 (v1: 105), i.e. **150 new tokens**;
  122,521,712 transfers in total (75,808,200 in new tokens), 7.1 GB gzip; 210 with >= 18 months in the window (117 of the new ones).
  By liquidity quartile (1 = least liquid) complete 71/71, 69/70, 69/71, 46/70. Not complete: 6 started but unfinished (GRT, ENS,
  FLOKI, SAND, POL, PENDLE; partial files kept, resumable), 5 skipped as too heavy (> 3 M transfers: QNT, MEME, MOG, 1INCH, SPX),
  16 never started (APE, RENDER, EIGEN, LDO, ETHFI, GALA, FET, UNI, AAVE, ONDO, CRV, WLFI, SHIB, LINK, ENA, PEPE; all projected
  > 1.5 M transfers). All 20 tokens left partial by v1 are now complete. The list of the 150 new tokens is in section 1.
- **Download**: unchanged `analysis/whale_accum/fetch_logs.js`, same rules. Resumed from the interrupted 2026-12-04 run (all 40
  partial files matched the saved byte length exactly). Tenderly's 1 GB egress cap is shared by both gateway hostnames and is a 24 h
  window from the first request (`x-tdly-egress-reset-timestamp`); used 06:36-07:17 UTC on 2026-12-05 until < 40 MB remained, then
  BlockPI public, Polkachu, MEV Blocker. One token (OMG) finished gzipping just before the watcher stopped the process; its gz was
  checked (exact saved bytes and rows) and marked done by hand. A slow 22-token BlockPI group was split across three endpoints with
  `split_group2.js` (moved tokens step back 1-2 blocks; 0 rows had to be cut); all 22 completed. Stopped by hand at 11:01 UTC.
  Etherscan was not contacted in v2.
- **Checks actually run**: SHA-256 of all 116 v1 files vs the v1 snapshot - identical except `fetch_state.json`/`coverage.json`,
  which are updated by design (v1 copies kept in `v1_snapshot/`); full integrity check of all 150 new files (gunzip, bytes, rows,
  7 fields, window, strictly increasing (block, logIndex), non-decreasing ts) - 150/150 OK; independent re-fetch from a different RPC
  of random 5,000-block ranges - 40/40 and 38/38 identical (2 no-answer skips); 40 random rows vs block headers - 0 timestamp
  mismatches; 0 interpolated timestamps, 0 non-standard logs. New inputs: an independent recomputation from the raw files (`verify_inputs2.js`, 40 random addresses: 3,203 addr_day rows, 123,092 ex_flows rows, 427 first-funder pairs, candidate-edge counts for all 255 tokens) found 0 mismatches; the supply-share sums were not checked by it, and it reuses the same label files.
- **Labels v2** (`exports/big/whale_accum2/labels/`): v1 algorithm on all 255 tokens; Etherscan titles from the v1 cache only (43 of the
  top-150 candidate sinks therefore untagged = not checked); batched `eth_getCode`. 42 verified exchange addresses, 1,286 pools,
  2,243 EOA candidate exchange sinks, 1.25 M forwarders to known exchanges, 1.75 M to candidate sinks, 69,602 code checks.
  Forwarder / sink labels are **static whole-window labels** (they use future transfers).
- **New inputs** (`exports/big/whale_accum2/inputs/`, `build_inputs2.js`; values are cumulative through the end of UTC day d inclusive,
  use day d-1 for decisions at day d): per address per day across all tokens (`addr_day/`: cumulative transfers, distinct counterparties,
  tokens, counts of inflows from / outflows to exchange-class addresses = known exchange / candidate sink / forwarder, number of tokens
  with such flows, and summed supply shares of those flows); per token per address per day raw cumulative amounts from / to each
  exchange class (`ex_flows/`); first funder of each address per token (`first_funder/`); candidate large holders (lower-bound balance
  >= 0.05% of circulating proxy at least once; infrastructure flagged) and every direct transfer between two non-infrastructure candidates
  (`candidates.csv.gz`, `edges_candidates.csv.gz`); daily supply proxy as in the v1 plan 1.5 (`supply/`). Sizes: 12,888,168 distinct addresses, 37,833,149 address-day rows, 122,074 token-candidate pairs (83,099 distinct non-infrastructure candidates), 8,481,754 candidate-to-candidate transfers. Supply proxy: BNT fixed by the self-issuer rule; EUL, MKR, ZETA keep `SL > S` on almost all days (not evaluable under the v1 rule).
- **Caveats**: exchange class of a counterparty uses static labels; first funder covers only the same token on Ethereum (no ETH
  transfers in the data); counterparties/transfers count only the 255 fetched tokens; cross-token amount sums are sums of supply
  shares, not money.
