# План: альткоїн довго стоїть у «балансі» на дні + унизу з'являються великі обсяги → чи можна таких відстежувати і скласти з них портфель (записано до розрахунків)

Дата: 04.12.2026. На момент запису ніхто не рахував за цими правилами жодної бази, сигналу, події, позиції чи
прибутковості. До запису дивились лише на `analysis/alt_base/DATA_NOTES.md`, `exports/big/alt_base/manifest.json` і
зробили перевірку цілісності даних (кількість монет, відрізків історії, рядків, дірок, порожніх значень; розділ 1.4).
Стиль, статистика і правила відтворення взято з `PREREGISTRATION_WYCKOFF.md`; попередні результати, на які спирається
план: `RESULTS_WYCKOFF_UA.md` (649 монет, 0 з 780 пройшло), `RESULTS_SWING_UA.md` (Donchian 20/10 на дні),
`RESULTS_SPEC_PORTFOLIO_UA.md` (кошик альткоїнів 2018–2026: −16% на рік, просадка −96%; з Donchian 20/10 +22.8%,
але з 2022 року в мінусі).

План пройшов рецензію 04.12.2026 до будь-яких розрахунків; усі зміни — у розділі «Зміни після рецензії плану (до
розрахунків)» у кінці. Найважливіша: межа між періодом відбору і перевіркою перенесена з 01.01.2023 на **01.01.2024**,
бо монет «у базі на дні» у 2018–2022 майже не було (лише 9% усіх таких днів).

## Навіщо

Ваше питання: «і коли альткоїн в балансі як тут, і в низу появляються великі обєми, такі альткоіни прослідкувати можна?
і скласти з них портфель?»

Ви показали BRUSDT (Bybit, спот, 4 години, ATAS): після лістингу монета впала на дно, на дні ATAS показав великі обсяги і
великі угоди (фіолетові бульбашки), потім приблизно 8 місяців ціна стояла рівно внизу, а потім виросла в 10–20 разів.

Перевіряємо дві речі:
1. **Чи частіше вистрілюють** монети, які стоять у базі на дні **і мають великі обсяги**, ніж такі самі монети в базі
   **без великих обсягів** у ті самі дні (Частина 1).
2. **Чи заробляє портфель** з таких монет (купити на споті, тримати місяцями) більше, ніж той самий портфель з монет у базі
   без обсягів, ніж випадково вибрані монети в базі, ніж усі альткоїни порівну, ніж BTC і ніж уже перевірений Donchian
   20/10 (Частина 2).

**Головна пастка.** Ваш приклад — переможець, якого видно лише заднім числом. Більшість монет, що довго лежать на дні, так і
не виростають: їх знімають з торгів або вони падають ще нижче. Тому в перевірці є **всі** монети спота Binance до USDT з
2017 року, **разом із 171 знятою з торгів**, і порівняння завжди йде з такими ж монетами в базі без сигналу та з випадковими
монетами в ті самі дні. BRUSDT на споті Binance немає (він є лише на ф'ючерсах Binance з 2025-03-22), тому він може
потрапити лише в перевірку на ф'ючерсах.

## Коротко

- **Монети (основне):** спот Binance до USDT, денні свічки 2017-08-17 … 2026-11-30, **591 монета** (без стейблкоїнів, фіату,
  плечових токенів, токенізованих акцій, золота і самого BTC), з них **196 уже не торгуються** (171 знято, 25 перейменовано
  або обміняно на нову монету). **Підтвердження:** ф'ючерси Binance (647 монет, з 2020 року), там же — відкритий інтерес (OI)
  для 79 монет з грудня 2021.
- **Глибоке падіння:** ціна закриття на ≥ 70% або ≥ 85% нижче за найвище закриття від лістингу пари до USDT.
- **База (баланс):** за останні 60 днів увесь діапазон (від найнижчого мінімуму до найвищого максимуму) не більший за
  1.65 раза, або за останні 120 днів — не більший за 2 рази; ціна за цей час не зсунулась сильно ні вгору, ні вниз; низ бази
  не вище ніж на 25% від найнижчої ціни монети за всю історію; монета досить ліквідна (медіана обороту ≥ 100 000 $ на день).
- **Сигнал «великі обсяги на дні»** (рахується всередині бази, лише з минулих днів), чотири види:
  S1 — щонайменше 2 дні з оборотом у $ ≥ 3× медіани бази; S2 — щонайменше 2 дні, коли **середній розмір угоди** ≥ 2× медіани
  бази (наш замінник «великих угод» ATAS); S3 — сумарна дельта за базу додатна (агресивні покупки переважали);
  S4 — S1 і S3 разом. Додатково на ф'ючерсах: S5 — OI за базу виріс щонайменше в 1.5 раза.
- **Вхід:** E1 — наступного дня після сигналу; E2 — після першого денного закриття вище верхньої межі бази (до 90 днів після
  сигналу).
- **Варіантів, які можуть «пройти»: рівно 32** = 4 бази (60 або 120 днів × падіння 70% або 85%) × 4 сигнали (S1–S4) × 2 входи.
  Поправка на кількість перевірок (BH) — на всі 32. Усе інше (база без сигналу, випадкові монети, інші виходи, ф'ючерси)
  — лише для порівняння.
- **Частина 1 («чи частіше ракета»):** для кожної бази береться **один** момент — перший день сигналу. Порівнюємо з 5
  монетами, які в ті самі ±15 днів теж стоять у базі, але сигналу ще не мали, і мають схожий вік. Головне мірило:
  **чи виросла ціна закриття в ≥ 3 рази протягом 365 днів** від ціни входу. Також показуємо 2×, 5×, 10× за 90/180/365 днів
  і «смерть» (зняття з торгів або −80% протягом 365 днів).
- **Частина 2 («портфель»):** щонеділі дивимось, які монети в сигналі; купуємо в понеділок на відкритті, кожну на 1/20
  рахунку, не більше 20 монет одночасно; тримаємо 365 днів (головний вихід). Для довідки: 180 днів, Donchian 20/10, 365 днів зі
  стопом −50%. Знята з торгів монета продається за останньою ціною; у «жорсткій» версії — за нуль.
- **Періоди:** відбір і пояснення — входи 2018–2023; перевірка — входи 2024–2026, правила без змін. Плюс дві випадкові
  половини монет. (У 2018–2021 монет у базі на дні майже не було — монет було мало, і вони росли; основна маса баз — з
  кінця 2022 року. Тому межа — 01.01.2024, щоб в обох періодах було досить випадків.)
- **Проходить (PASS)** лише варіант, який: значущий після BH у Частині 1 і має той самий знак у 2018–2023, 2024–2026 і на обох
  половинах монет; на ф'ючерсах не протилежний; у портфелі кращий за той самий портфель з бази без сигналу в усіх чотирьох
  частинах; у 2024–2026 кращий за 95 зі 100 випадкових портфелів з монет у базі, у плюсі, і лишається кращим, якщо монети
  зі знятих з торгів рахувати за нуль і якщо прибрати 5 найкращих позицій. Повне правило — розділ 7.
- **Після розрахунку** програма видасть список монет, які зараз (30.11.2026) у сигналі. Це **не порада купувати**; що він
  означає, залежить від того, чи пройшла перевірка.
- Два незалежні виконавці (A і B) пишуть код лише з цього тексту; звіт — тільки після збігу їхніх результатів.
  Якщо нічого не пройде, так і напишемо, з усіма числами. Прибутку ніхто не обіцяє.

## Як це виглядатиме в ATAS

У тесті все рахується за **денними** закритими свічками. На 4 годинах та сама картина видна детальніше, але рішення в
тесті приймається лише після закриття дня.

| Умова з плану | Що дивитись в ATAS | Таймфрейм |
|---|---|---|
| Глибоке падіння | найвище денне закриття після лістингу — горизонтальна лінія; інструмент «лінійка» показує, на скільки % ціна нижче | 1D |
| База (баланс) | прямокутник на останні 60 або 120 днів: верх/низ ≤ 1.65 (60 днів) або ≤ 2.0 (120 днів); Volume Profile (Fixed Range) на прямокутнику — де саме торгувалось | 1D, 4H |
| Низ бази біля історичного дна | низ прямокутника не вище ніж на 25% над найнижчою ціною за всю історію монети | 1D |
| S1: великі обсяги | індикатор Volume; Bar's Volume Filter, щоб підсвітити дні з обсягом ≥ 3× звичайного для бази | 1D |
| S2: великі угоди (ваші фіолетові бульбашки) | Big Trades / Adaptive Big Trades (потрібна тикова історія; для старих місяців її може не бути), Cluster Search з фільтром середнього розміру угоди; найближче до того, що рахує тест, — індикатор **Volume Per Trade** (обсяг / кількість угод) | 1D (Big Trades — будь-який) |
| S3: дельта | Cumulative Delta (CVD) без скидання за сесію, за весь час бази: кінець вище за початок = агресивні покупки переважали | 1D, 4H |
| S5: OI (лише ф'ючерси) | Open Interest; на споті OI немає | 1D |
| E2: пробій | денне закриття вище верху прямокутника | 1D |

Застереження: бульбашки на вашому скріншоті — це угоди на Bybit; у тесті — Binance. Великі угоди на одній біржі не
обов'язково видно на іншій.

## Чесні застереження (коротко, простими словами)

1. **Приклад вибрано заднім числом.** Тест рахує всі бази, а не лише ті, що потім вистрілили.
2. **Мертві монети є, але не всі.** 171 знята монета в тесті є. Немає монет, які Binance ніколи не лістив, і монет, що мали
   лише пари до BTC/ETH. Для монет, що отримали пару до USDT пізно (наприклад LINK), «максимум після лістингу» рахується лише
   з появи пари до USDT.
3. **Тонкі монети.** На дні обороти малі; реальна ціна купівлі може бути гіршою за 0.15%. Великий «обсяг» на дні може бути
   накруткою, а не великим покупцем. Перед зняттям з торгів теж бувають сплески обсягу (люди виходять).
4. **Тікер не завжди та сама монета.** LUNA до і після краху — різні монети; після перейменування (MATIC→POL, FTM→S тощо)
   нова пара починає історію з нуля.
5. **Один період може зробити весь результат.** Монети в базі на дні майже всі припадають на 2022–2026 (у 2018–2021 —
   одиниці); великий ріст альткоїнів 2020–2021 у тест майже не потрапляє. Тому окремо показуємо кожен рік і окремо
   2024–2026.
6. **Позиції довгі (рік), незалежних випадків мало.** Сотні монет падають і стоять у базі в ті самі місяці; похибка
   рахується з урахуванням цього, але точність все одно низька.
7. **Денні свічки — не футпринт.** «Великі угоди» тут — середній розмір угоди за день, а не окремі угоди, як в ATAS.

---

**Technical sections below are written in English so that two programmers who never talk produce identical outputs.
Where this text is ambiguous, the ambiguity is recorded as a plan error in the results report, not silently resolved.**

Naming used below (to avoid clashes): the task's "universe A" is **SPOT**, "universe B" is **PERP**. Builders are **A**
and **B**. Coin halves are **K1** and **K2**. Periods are **R** (research) and **H** (holdout).

All paths are relative to `research/csi/tradingview/`. Node v24, plain Node, no npm packages, no Python. No ATAS tools,
no trading or authenticated endpoints, no network access at all (all inputs are local files). Nothing here places
orders.

## 1. Data (read-only)

| Item | File | Columns / content |
|---|---|---|
| Manifest | `exports/big/alt_base/manifest.json` | `spotSymbols[]` (`symbol, delisted, flag, rows, firstBar, lastBar, anyQuoteFirstBar, …`), `perpSymbols[]` (`symbol, delisted, firstDay, lastDay, oiDays, spot, …`), `spot.renameOrMigrationPairsPresent[]`, `spot.symbolsWithOpenJump50pct[]` |
| SPOT 1d | `exports/big/alt_base/spot1d/<SYMBOL>.csv.gz` | `ms,open,high,low,close,volume,quote_volume,trades,taker_buy_volume,taker_buy_quote_volume`; `ms` = bar open 00:00 UTC |
| PERP 1d | `exports/big/alt_base/perp1d/<SYMBOL>.csv.gz` | `ms,open,high,low,close,volume,quote_volume,trades,taker_buy_volume,seg,oi_close,funding_sum,funding_n` |

Parsing: `Number()` of each text field, float64, rows in file order (must be strictly ascending in `ms`; abort otherwise).
An empty `oi_close` field is null. Each builder records path, bytes and SHA-256 of `manifest.json`, and for `spot1d` and
`perp1d` a combined hash = SHA-256 of the concatenation of `<filename>:<sha256hex>\n` over the files used, ascending
filename order. Both builders must report identical hashes.

Notation per row i: `o, h, l, c` prices; `v` = base volume; `qv` = quote volume (USDT); `n` = trades; `tbv` =
taker_buy_volume (base). `D = 86,400,000` ms. Row index `i` is the 0-based row number inside the **kept rows** of a
segment's symbol series as defined in 1.2 (i.e. after the first-row drop); `s` = first kept row, `b` = last kept row.

### 1.1 SPOT universe

1. Start from `manifest.spotSymbols` with `rows > 0` (594).
2. Drop `flag = "commodity_backed"` (PAXGUSDT, XAUTUSDT) and **BTCUSDT** (BTC is the benchmark, not an altcoin).
   Result: **591 symbols**. ETHUSDT stays (it is an altcoin for this purpose).
3. **Migration-old set M** = `old` of every entry of `manifest.spot.renameOrMigrationPairsPresent` whose `oldStatus` is not
   `"TRADING"` (25 symbols: BTT, MATIC, FTM, RNDR, EOS, MKR, FXS, BCHABC, BCC, ERD, NPXS, KEEP, NU, AGIX, OCEAN, LEND, GAL,
   VEN, STRAT, TOMO, MC, KLAY, BZRX, MFT, STORM, each + `USDT`). LUNAUSDT is not in M (its entry has `oldStatus = TRADING`).
4. Symbol order everywhere = ascending JavaScript string comparison of the symbol name.

### 1.2 SPOT segments (cuts and redenomination bridges)

**Redenomination bridges (exactly these 7, no others):** on the listed date the previous rows are rescaled and the series
continues (no cut). Factor `f` = new price / old price.

| Symbol | First row after the change | f |
|---|---|---|
| BNXUSDT | 2023-02-22 | 0.01 |
| BTCSTUSDT | 2021-03-19 | 0.1 |
| COCOSUSDT | 2021-01-23 | 1000 |
| DREPUSDT | 2021-04-02 | 100 |
| QUICKUSDT | 2023-07-21 | 0.001 |
| STRAXUSDT | 2024-03-28 | 0.1 |
| SUNUSDT | 2021-06-18 | 0.001 |

For every row before that date: `o, h, l, c` are multiplied by `f`; `v` and `tbv` are divided by `f`; `qv`, `n` and
`taker_buy_quote_volume` are unchanged. The calendar hole before the bridge row (3–7 days) stays a hole (no rows are
invented). Check: after rescaling, `max(o_k/c_{k−1}, c_{k−1}/o_k) < 1.5` at the bridge row k; abort if not (integrity check
at plan writing: all 7 pass).

**Cuts.** Between consecutive raw rows `k−1`, `k` (not a bridge row) a cut is placed if `ms_k − ms_{k−1} ≠ D` or
`max(o_k/c_{k−1}, c_{k−1}/o_k) ≥ 1.5`. A segment is a maximal run of raw rows without a cut. **The first row of every
segment is dropped** (it is a partial listing day or the first day after a gap/relisting); a segment with no remaining row
is discarded. Segments of a symbol are numbered 0, 1, … in time order.

**Segment end type** (decides what happens to an open position or a forward window at the last kept row `b`):
- the last kept segment of a symbol: `end_of_data` if `ms_b = 2026-11-30` (1795996800000); else `migration` if the symbol
  is in M; else `delisted`;
- every earlier segment: `cut`.

Within a segment, windows are counted in **rows** (for the 7 bridged symbols a row window spans a few more calendar days;
accepted). Forward outcome windows are counted in **calendar days** (section 4.4).

### 1.3 PERP universe

1. `manifest.perpSymbols` minus BTCUSDT, PAXGUSDT, XAUTUSDT → **647 symbols**.
2. Segments = runs of equal `seg` value (already cut upstream; rows inside a segment are consecutive days). Drop the first
   row of each segment (for consistency with SPOT).
3. End type: last segment of a symbol: `end_of_data` if its last `ms` = 2026-11-30; else `migration` if the symbol name is
   in M or is NUUSDT; else `delisted`; earlier segments: `cut`.
4. OI: `oi_close` of row i (open interest in coins, last snapshot of that UTC day). Used with one day of lag (4.3, S5).
   **OI subset** = PERP symbols with at least one non-null `oi_close` (79; all still trading).
5. PERP is used only for Part 1 confirmation (and the PERP watchlist). Part 2 is SPOT only (the owner asks about spot,
   holding months; long perp holds would add funding and liquidation questions that are not tested here).

### 1.4 Integrity check at plan writing (data only; no base, signal, outcome or return was computed)

Applying 1.1–1.3 to the files gives:
- SPOT: **591** symbols; **597** kept segments (CVC, FTT, KEY, LUNA, SCR, VIDT have two segments; VEN's second raw segment
  has a single row and is discarded); **806,389** kept rows; end types: `end_of_data` 395, `delisted` 171, `migration` 25,
  `cut` 6; 7 bridges, all passing the check; 0 rows with `qv <= 0`; 0 rows with `n <= 0`; 5 raw rows with `tbv > v`
  (BTTUSDT; used as is); timestamps strictly ascending in every file; 8 kept segments shorter than 150 rows.
- BTCUSDT (benchmark): 3,393 rows, 2017-08-17 … 2026-11-30, no calendar gap.
- PERP: **647** symbols, 145 with manifest `delisted = true`; **659** segments; **602,704** kept rows; end types:
  `end_of_data` 501, `delisted` 131, `migration` 15, `cut` 12; no non-consecutive days inside a segment; OI subset 79
  symbols, 144,253 raw rows with OI, first OI day 2021-11-30 or 2021-12-01 for every OI symbol.

Builders must reproduce these counts exactly and report them in `events_<X>.json → meta.integrity`.

### 1.5 Periods and coin halves

- Part 1 events, controls and Part 2 positions belong to a period by their **entry** day `ms_{e+1}`:
  **R** = entry before 2024-01-01 (1704067200000); **H** = entry on or after 2024-01-01.
  Why this split (changed at review, see the change log; based on base-state counts only, no signal or outcome): SPOT
  base-true rows by calendar year, L60X70: 2018 151, 2019 617, 2020 314, 2021 54, 2022 3,574, 2023 16,111, 2024 5,636,
  2025 8,323, 2026 17,250 (other base definitions have the same shape). A split at 2023-01-01 would leave only 9% of
  base days in R. With the split at 2024-01-01, episodes starting in R / in 2024–2025 are 534 / 377 (L60X70),
  452 / 314 (L60X85), 367 / 276 (L120X70), 311 / 228 (L120X85). R covers the 2018 and 2022 alt bear markets and the 2023
  bottoming; H (2024–2026) is a later, separate alt market. A 365-day outcome of a late-2023 R event runs into 2024; this
  overlap is accepted.
- **Coin halves (SPOT only):** sort the 591 symbols (1.1 order), Fisher–Yates with `mulberry32(20261204)`: for
  `k = n−1` down to 1: `j = floor(rng()·(k+1))`, swap `[k]` and `[j]`. The first `ceil(n/2)` = 296 symbols → **K1**, the
  remaining 295 → **K2**. Both lists go to `events_<X>.json → meta.halves`.

PRNG used everywhere (exactly):
`function mulberry32(a){return function(){a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;}}`

## 2. Listing date and the first days

- **Listing** of a segment = its first raw row; the age of row i is `age_i = i − s + 1` (kept rows up to and including i).
- **What is skipped:** only the first (partial) row of each segment (1.2). No further block of days after listing is
  ignored, because the owner's pattern **starts** at the listing: the listing pump sets the maximum from which the deep
  fall is measured. Instead every base window must lie fully inside the segment and start at least 30 rows after the
  first kept row (`age_i >= L + 30`, section 3), so the listing week itself is never inside a base.
- `manifest.anyQuoteFirstBar` (first bar of the coin in any quote) is **not** used in any rule (ticker reuse makes it
  unreliable, e.g. SKYUSDT gets Skycoin's 2018 date). It is reported in the watchlist and in one descriptive Part 1 split
  ("USDT pair came > 365 days after the coin's first Binance pair" vs not).

## 3. Base state (causal; at the close of row i, rows ≤ i only)

Four base definitions (fixed before any calculation):

| Id | L (rows) | X (fall from max) | w (max log width) | Drift limit |
|---|---|---|---|---|
| L60X70 | 60 | 0.70 | 0.50 | 0.25 |
| L60X85 | 60 | 0.85 | 0.50 | 0.25 |
| L120X70 | 120 | 0.70 | 0.70 | 0.35 |
| L120X85 | 120 | 0.85 | 0.70 | 0.35 |

Width rationale (written before any calculation): for a coin with ~5% daily volatility, the expected log high-low range of
a random walk over L days is about `1.6·0.05·√L` = 0.62 (L = 60) and 0.88 (L = 120); the thresholds are ≈ 0.8× that and
scale with √L (0.50·√2 ≈ 0.70). `exp(0.50)` = 1.65 and `exp(0.70)` = 2.01.

Quantities at row i (window `W_i = [i−L+1, i]`):
- `MAXC_i = max(c[s..i])`; `DD_i = 1 − c_i / MAXC_i`.
- `ATL_i = min(l[s..i])`.
- `RH_i = max(h over W_i)`, `RL_i = min(l over W_i)`, `WID_i = ln(RH_i / RL_i)`.
- `LQ_i = median(qv[i−29..i])` (30 rows; median of an even count = mean of the two middle values).

**BASE_i** (for a base definition) ⇔ all of:
1. `age_i >= L + 30`;
2. `DD_i >= X`;
3. `WID_i <= w`;
4. `|ln(c_i / o_{i−L+1})| <= drift limit`;
5. `RL_i <= 1.25 · ATL_i`;
6. `LQ_i >= 100,000`.

(With `X >= 0.70` and `WID <= 0.70`, the maximum close since listing is necessarily before the window. By construction every
close of the window is inside `[RL_i, RH_i]`, so any volume spike counted in section 4 happened while price stayed inside
the base — "absorption, not breakdown".)

**Episodes (causal).** Per segment and base definition: a base-true row i starts a **new episode** if there is no earlier
base-true row in the segment or the previous base-true row is `< i − 31` (more than 30 base-false rows in between);
otherwise it belongs to the episode of the previous base-true row. Episode membership of row i therefore uses only rows ≤ i.
Episode id = (symbol, segment, base definition, first row).

## 4. Volume signals, signal state, entries

### 4.1 Signal families (at row i, window `W_i` of the base definition)

| Id | Name | Condition at row i |
|---|---|---|
| S0 | base only (reference, not a variant) | always true |
| S1 | big quote volume | `#{j ∈ W_i : qv_j >= 3 · median(qv over W_i)} >= 2` |
| S2 | big average trade size (proxy for ATAS big trades) | `ATS_j = qv_j / n_j`; `#{j ∈ W_i : ATS_j >= 2 · median(ATS over W_i)} >= 2` |
| S3 | positive cumulative taker delta | `Σ_{W_i}(2·tbv_j − v_j) / Σ_{W_i} v_j > 0` |
| S4 | volume spikes with net buying | S1 AND S3 |
| S5 | OI build-up (PERP OI subset only, confirmation only) | `OI_{i−1} / OI_{i−L} >= 1.5`, both non-null (`OI_k = oi_close` of row k; one row of lag) |

Medians are exact (sort a copy; even count → mean of the two middle values). Any condition involving a null or a zero
denominator is false. ATS uses SPOT `qv/n` or PERP `qv/trades`.

**SIG_i** (for base definition and family) ⇔ `BASE_i` AND family condition at i.
**"No signal so far"** at row i ⇔ i is base-true and no row k ≤ i of the same episode has `SIG_k` true.

### 4.2 Entry modes

- **E1 (at signal):** decision at the close of a SIG row; entry at the next row's open.
- All row-index ranges in this plan are clipped to the current segment (`[j−90, j−1]` means `[max(s, j−90), j−1]`); no
  window, anchor or look-back ever crosses a segment boundary.
- **E2 (on breakout):** `BO_j` (row j) ⇔ let `a = max{k ∈ [j−90, j−1] : SIG_k}` (none → false); `c_j > RH_a` AND
  `max(c[a+1..j−1]) <= RH_a` (empty max = −∞). Decision at the close of j; entry at the next row's open. (`RH_a` is the base
  high of the window ending at the anchor a.)
- **Reference (a) "base without signal":** E1-type: base-true row with "no signal so far". E2-type: `BO'_j` with anchor
  `a' = max{k ∈ [j−90, j−1] : BASE_k}` that satisfies "no signal so far" at a' (if the latest base row has had a signal in
  its episode, there is no reference breakout), and the same two price conditions with `RH_{a'}`.
- **S0 references:** E1-type: any base-true row; E2-type: anchor = latest base-true row in `[j−90, j−1]`.

### 4.3 Variants

**Variants = 4 base definitions × 4 families (S1–S4) × 2 entries = 32.** Id `<base>_<family>_<entry>`, e.g.
`L60X70_S1_E1`. Canonical order: base (L60X70, L60X85, L120X70, L120X85) → family (S1, S2, S3, S4) → entry (E1, E2);
test/variant index `v = 8·baseIdx + 2·famIdx + entryIdx` (0..31). Only these 32 can pass. BH is over these 32.

Not variants (reported only): S0 (8 = 4 bases × 2 entries), the 32 "(a)" references, exits X2–X4, all PERP tests
(32 + 8 S5 tests, index 32..39 = base → entry), benchmarks.

PERP test index: the 32 S1–S4 tests use the same `v` (0..31) as SPOT; the S5 tests use `v = 32 + 2·baseIdx + entryIdx`.
**Seed index** `u` = `v` for SPOT tests and `100 + v` for PERP tests; every per-test seed below uses `u`, so SPOT and PERP
draws never share a seed. If any test has ≥ 100,000 events, abort (seed ranges would overlap).

## 5. Part 1 — event study (one evaluation per base episode)

### 5.1 Events

Per (universe, variant) and segment:
- **E1 event:** for each episode that has at least one SIG row, the **first** SIG row `e` of the episode.
- **E2 event:** for each episode with at least one SIG row, the first row `e > e1` (e1 = the episode's first SIG row) with
  `BO_e` true whose anchor `a` belongs to that episode.
- The event needs a kept row `e+1` in the same segment (entry); otherwise it is dropped and counted (`no_entry`).
Entry price `P0 = o_{e+1}`. Events of a test are ordered by (`ms_e`, symbol) → event index `q = 0, 1, …`.

### 5.2 Controls: base without signal, same dates, same age

For event q (symbol Y, day `ms_e`, age bucket `AB(age_e)`: `< 365`, `365–729`, `>= 730`):
- **Candidates** = episodes of **other symbols** (same universe, same base definition) not yet used as a control in this
  test, that contain a control row `e'` with `|ms_{e'} − ms_e| <= 15·D`, `AB(age_{e'}) = AB(age_e)`, a kept row `e'+1`, and:
  E1 tests: `e'` base-true with "no signal so far" (e' belongs to its own episode); E2 tests: `BO'_{e'}` true (4.2
  reference), and the row e' belongs to the episode of its anchor `a'` (e' itself need not be base-true; the same rule
  as for E2 events, whose breakout row belongs to the episode of its anchor `a`).
  Per candidate episode the control row is the qualifying `e'` nearest to `ms_e` (ties → earlier).
  Age buckets use `age` in kept rows (section 2), not calendar days.
- Sort candidates by (symbol, `ms_{e'}`), shuffle (Fisher–Yates as in 1.5) with `mulberry32(20261210 + 100000·u + q)`, take
  the first 5 (fewer if fewer exist). Mark their episodes **used** for this test (one evaluation per episode; an episode
  may still be an event of the same test later, after its own signal — at most twice in total).
- 0 candidates → event **unmatched** (excluded, counted per period).
- PERP S5 tests: events and candidates only from the OI subset with non-null OI at the needed rows.

**Random-coin references (descriptive):** for event q, all segments of other symbols with kept rows at `ms_e` and the next
day, `LQ >= 100,000` and `age >= 90` at that row (any state), sorted by symbol, shuffled with
`mulberry32(1000000000 + 100000·u + q)`, first 5. Same outcome rules from their own next-day open.

**Balance table (descriptive, per test):** for events and for their used controls, the median and mean of `LQ` at the
event/control row, `DD`, `WID`, age (rows) and days since the episode's first row; and the median over events of
`LQ_e / median(LQ of its controls)`. This shows whether a difference could come from liquidity or from time already
spent in the base rather than from the volume signal. Not used in PASS.

### 5.3 Outcomes (from `P0`, calendar windows)

Forward window `F_H` = kept rows of the same segment with `ms ∈ [ms_{e+1}, ms_{e+1} + H·D)`, H ∈ {90, 180, 365}.
- **Hit(k, H)** = 1 if `max(c over F_H) >= k·P0`, k ∈ {2, 3, 5, 10}.
- **Death365** = 1 if (end type `delisted` and `ms_b < ms_{e+1} + 365·D`) or `min(c over F_365) <= 0.2·P0`.
- **Complete window:** the segment has a kept row with `ms >= ms_{e+1} + (H−1)·D`, **or** the segment end type is `delisted`
  and `ms_b` lies inside the window (the coin died; the window counts as complete with the data until delisting, so dead
  coins are failures, not dropped).
- **Censored** (`end_of_data`, `migration` or `cut` before the window is complete): the observation is **excluded** for that
  outcome, even if a hit happened before censoring (including early hits only would bias towards hits). For Death365 a
  censored observation is likewise excluded.
- Also recorded: `MM365 = max(c over F_365)/P0` (complete windows only) for distribution tables.

**Primary outcome = Hit(3, 365)** (3× on a closing basis within a year: a "rally" large enough for a months-long holder,
still frequent enough to test; 10× is reported but expected to be too rare for power).

### 5.4 Statistics (per test; primary outcome; also each other outcome descriptively)

Event q is **usable** if its outcome is non-excluded and at least one of its controls has a non-excluded outcome.
`d_q = Y_q − mean(Y over its usable controls)`. `m = mean(d_q)`.

- **Two-way cluster-robust t (symbol and month).** As `PREREGISTRATION_WYCKOFF.md` 3.6 with "week" replaced by **month**
  (`month = 12·UTCyear + UTCmonth` of `ms_e`): for clustering K with cluster sums `S_k`, counts `n_k`, `G_K` clusters,
  `V_K = G_K/(G_K−1) · (Σ S_k² − 2m·Σ S_k·n_k + m²·Σ n_k²) / n²` (expanded form, sums accumulated in ascending cluster-key
  order); `V = max(V_sym, V_mon, V_sym + V_mon − V_sm)` (sm = (symbol, month) pairs); `t = m/√V`;
  `df = min(G_sym, G_mon) − 1`; **one-sided** `p = 1 − F_{t,df}(t)` (regularized incomplete beta as in
  `analysis/trend_delta/grid_A.js`). If `n < 30`, `G_sym < 10`, `G_mon < 10` or `V = 0`: t null, p = 1, flagged.
- **Rates and odds ratio:** `p_sig = mean(Y_q)`, `p_ctl = mean over q of mean(Y over its usable controls)`,
  `OR = p_sig(1−p_ctl) / (p_ctl(1−p_sig))` (null if any term is 0). Same against random references (`p_rnd`, `OR_rnd`) and
  controls against random references (descriptive "does the base itself matter").
- **Bootstrap CI** of `m` and `OR` by symbol clusters: B = 1,000, `rng = mulberry32(20261212 + u)`, draw `G_sym` symbols with
  replacement from the ascending list of used event symbols (`k = floor(rng()·G_sym)`); CI = sorted values at 0-based
  indices 25 and 974. Descriptive.
- **BH** (q = 0.05) over the **32 SPOT primary tests**, p ascending, ties by v; `k* = max{k : p_(k) <= 0.05·k/32}`.
- **Subsets** (same events and their controls, no new draws): R, H, K1, K2 (by event symbol), and descriptive: without
  events whose entry `ms_{e+1}` is in 2020–2021 (their 365-day windows overlap the 2021 alt season); USDT-late coins vs
  others (section 2); delisted-at-end vs not; by year of `ms_e`.
- **PERP:** the same 32 tests plus 8 S5 tests, same procedure, no BH, no halves (pooled R+H, also R and H separately).

### 5.5 Base rates (descriptive)

Per universe and base definition: number of base-true rows, episodes, symbols with ≥ 1 episode, share of episodes on
symbols that ended `delisted`; for the first row of every episode (E1-type, entry next open): rates of all Hit(k, H),
Death365 and MM365 quantiles (50/75/90/99%), by period and by year; and the same for all random coin-days (every kept
row whose `ms` is the 1st calendar day of a UTC month, all segments, with `LQ >= 100,000` and `age >= 90` at that row;
entry at the next row's open). This shows how often "a coin at the bottom" turns into a rally or dies, before any volume
condition. Quantile p of n values sorted ascending = the value at 0-based index `ceil(p·n) − 1` (nearest rank).

## 6. Part 2 — portfolio (SPOT only, long only, spot, no leverage)

### 6.1 Cells

| Cell | Coins | Start (equity = 1 at the open) | End (mark at the close) | Role |
|---|---|---|---|---|
| R | all 591 | 2018-01-01 | 2023-12-31 | research |
| H | all 591 | 2024-01-01 | 2026-11-30 | holdout |
| K1 | half K1 | 2018-01-01 | 2026-11-30 | coin half 1 |
| K2 | half K2 | 2018-01-01 | 2026-11-30 | coin half 2 |
| RK1, RK2, HK1, HK2 | half × period | as R / H | as R / H | descriptive |

Each cell is a separate simulation starting from cash 1. Positions still open at the cell end are marked at the last close
(equity without exit cost; position statistics with an exit cost, reason `period_end`).

### 6.2 Rules (same engine for variants, references and the null)

- **Decision days** = every Sunday (UTC) `d` whose Monday `t = d + 1 day` lies inside the cell (so the first decision of
  a cell starting on Monday 2018-01-01 or 2024-01-01 is the Sunday before it, and the last one is the last Sunday whose
  Monday is ≤ the cell end); candidates use rows with `ms <= d` only. A coin is a candidate only if it has a kept row
  with `ms = d` and a kept row with `ms = t` in the same segment. **Entry** at the open of row t.
- **Candidates at d:** variant E1: `SIG_d`; variant E2: there exists a row j of the same segment with
  `ms_j ∈ [d − 6 days, d]`, `BO_j` true and `c_d > RH_a` for that j's anchor a (still above the base high). Reference (a):
  the E1-type / E2-type reference of 4.2 (`BO'`, anchor `a'`), same structure. S0: base-true at d / S0 breakout. Coins
  already held are not candidates. One position per symbol.
- **Priority** when there are more candidates than free slots: descending `LQ_d`, ties by symbol. Buys on day t are
  executed in this priority order.
- **Sizing:** max **20** positions. Order of operations on day t: (1) exits scheduled at the open of t (proceeds go to
  cash); (2) buys at the open of t; (3) mark at the close. Free slots = 20 − positions still open after step (1). Target
  per new position `T = E_d / 20`, where `E_d` = cash + Σ qty·(last close ≤ d) after the close of d (cash and quantities
  as they stood after the close of d). For each candidate in priority order while free slots > 0: `S = min(T, cash)` with
  the cash after step (1) and earlier buys of the day; if `S < T/2`, this candidate is not bought and no more buys happen
  that day; otherwise buy with `qty = S·(1 − 0.0015)/o_t`. Sale proceeds `qty·price·(1 − 0.0015)`. Cash earns nothing.
- A portfolio that never opens a position (for example an (a) reference with no candidates in a cell) stays in cash:
  CAGR 0, max DD 0. Comparisons in section 7 are made with these values; the number of positions of every reference is
  reported next to it.
- **Exits** (checked every day, not only on decision days):

| Exit | Rule | Role |
|---|---|---|
| **X1** | sell at the open of the first row with `ms >= entry_ms + 365·D` | **primary** |
| X2 | same with 180·D | descriptive |
| X3 | Donchian 20/10 trailing: at the close of any row `j >= entry row`, if `c_j < min(l[j−10..j−1])` (all inside the segment) → sell at `o_{j+1}` | descriptive (as already tested on coins) |
| X4 | X1, plus: if `c_j <= 0.5·entry price` → sell at `o_{j+1}` | descriptive |

- **Segment ends before the exit:** at the close of the last kept row `b`: `delisted` or `cut` → sold at `c_b` with cost
  (main) or at **0** (stressed run); `migration` → sold at `c_b` with cost in both runs (the holder received the new token);
  `end_of_data` cannot happen before the cell end (cells end at or before 2026-11-30, where the position is marked).
  If the exit row `j+1` does not exist because the segment ended at j, the segment-end rule applies at j.
- Days on which a held coin has no row (bridged holes): value at the last close.

### 6.3 Benchmarks (per cell, same costs)

- **(a)** reference "base without signal" for each variant (same base, same entry type, same exit, same engine).
- **(S0)** all bases, any volume (per base and entry type).
- **(b)** equal weight of all altcoins: on the first row of each calendar month inside the cell, decided at the previous
  close: eligible = cell coins with a row that day, `LQ >= 100,000` and `age >= 31` at the decision row. Portfolio value at
  the open `V`; turnover `TO = Σ|w_target − w_current|` over the union of coins (w = value share of V; target 1/n each);
  `V' = V·(1 − 0.0015·TO)`; new `qty = (V'/n)/o`. Between rebalances, coins whose segment ends are sold per 6.2
  (proceeds stay in cash until the next rebalance). No eligible coin → all cash.
- **(c)** BTC hold: BTCUSDT bought at the cell start open with 0.15% cost, marked daily.
- **(d)** Donchian 20/10 on the top 10: on the first row of each month the basket = the 10 cell coins with the largest
  `LQ` at the previous close (age ≥ 60). Each coin's Donchian state (from its own history): turns **in** at a close above
  `max(h[j−20..j−1])`, **out** at a close below `min(l[j−10..j−1])`. A basket coin whose state is in is held (bought at the
  next open with `min(E/10, cash)`, E at the decision close); it is sold at the next open after its state turns out, or at
  the month-start open if it leaves the basket. (The same rule as `RESULTS_SPEC_PORTFOLIO_UA.md` P2, with 10 coins instead
  of 30.)
- **(e) Null**: section 6.5.

### 6.4 Metrics (per variant × cell × exit; benchmarks per cell)

CAGR = `E_end^(365.25 / N) − 1`, N = calendar days from the start day to the end day inclusive; max drawdown of the daily
close equity (including the starting 1); CAGR/|maxDD|; calendar-year returns; number of positions opened; positions per
month; mean number of open positions; mean invested share; % winning positions (net return incl. both costs > 0); mean
win, mean loss, median and maximum position return; **share of total profit from the top-5 positions** = Σpnl(top 5 by pnl)
/ Σpnl(all) (equity units; null if Σpnl(all) ≤ 0, then both sums are reported); turnover = Σ traded notional / mean
daily equity / years; counts and mean returns of exits by reason (`hold`, `donchian`, `stop`, `delisted`, `cut`,
`migration`, `period_end`); the stressed run (dead coins at 0) for X1.
**Top-5 neutralised run (X1, cells H, K1, K2):** rerun with the 5 positions of the main run that had the largest pnl
(ties by symbol, then entry_ms) priced at their entry price on every day until their scheduled exit (same entry, same exit
day, costs kept). The 5 are identified by (symbol, entry_ms); the rerun uses the same engine, and whenever it opens a
position with one of these (symbol, entry_ms) pairs, that position is valued at its entry price on every day and sold at
its entry price (with the exit cost) on its exit day, whatever the exit reason. All other positions and the sizing follow
the engine normally (they may differ from the main run because equity differs).

### 6.5 Null: 100 random portfolios from coins in the base (X1 only; cells R, H, K1, K2)

For variant v, cell c, replicate r = 1..100: `rng = mulberry32(2000000000 + 100000·cellIdx + 1000·v + r)` (cellIdx R 0,
H 1, K1 2, K2 3). On every entry day t where the real variant opened `n_t > 0` positions, the random portfolio opens
`min(n_t, its free slots, |pool|)` positions drawn without replacement (`k = floor(rng()·|pool|)` on the pool sorted by
symbol, remove, repeat) from **pool** = cell coins with `BASE_d` true for v's base definition at the decision day d (any
volume, any signal state), not held by this random portfolio, with a row at t. Same sizing, exits, costs, segment-end rules.
Statistic: CAGR. `p_null = (1 + #{r : CAGR_r >= CAGR_real}) / 101`; reported with null min, median (mean of the 50th and
51st sorted), 95th (the 95th of 100 ascending) and max. The null tests whether choosing **by the volume signal** beats
choosing **at random among coins in the base on the same dates** (it does not test base vs non-base; that is benchmark (b)).

## 7. PASS rule (fixed in advance)

A variant v passes only if **all** hold:

1. **Part 1 SPOT:** `m > 0` and BH-significant (q = 0.05, m = 32).
2. **Part 1 stability:** `m > 0` in each of R, H, K1, K2, each subset with ≥ 15 usable events (fewer → fail).
3. **PERP confirmation:** if PERP test v has ≥ 30 usable events, its `m > 0`; with fewer it is reported as
   "не перевірити" and does not fail the variant.
4. **Part 2 vs base without signal:** X1 CAGR(v) > CAGR((a) of v) in each of R, H, K1, K2.
5. **Part 2 vs null:** H: `p_null <= 0.05`; K1 and K2: CAGR(v) > null median.
6. **Holdout robustness:** H CAGR(v) > 0; H stressed CAGR(v) > H stressed CAGR((a) of v); H top-5-neutralised CAGR(v) >
   H CAGR((a) of v).
7. **Activity:** ≥ 30 positions opened in H and ≥ 30 in R, each from ≥ 10 symbols.

**"Корисно для власника"** (reported only for PASS variants): also H CAGR(v) > H CAGR of (b), (c) and (d), and H maxDD(v)
not deeper than H maxDD of (b).

**Lenient tier** (reported, explicitly "не пройшло"): uncorrected Part 1 p < 0.05 with `m > 0`; X1 CAGR(v) > (a) in R and H;
H CAGR(v) > null median.

Nothing in Part 1 subsets, PERP, other outcomes, X2–X4, S0 or the watchlist may be used to change, add or drop variants.

## 8. "Список монет зараз" (watchlist, descriptive)

After the tests each builder writes `analysis/alt_base/watchlist_<X>.json` for the state at the close of **2026-11-30**:
- SPOT: for each of the 32 variants: coins with `SIG` true on 2026-11-30 (E1) and coins with a `BO_j` in
  2026-11-24 … 2026-11-30 still closing above `RH_a` (E2); for each base definition also the S0 list. Fields: symbol,
  variant ids, `DD`, `WID`, `RH`, `RL`, last close, days since episode start, first SIG row date, S1 spike count, S2 count,
  S3 delta ratio, `LQ`, `firstBar`, `anyQuoteFirstBar`.
- PERP: the same plus S5 (OI ratio) for the OI subset; BRUSDT's state history (dates when it was in base / in each signal),
  descriptive, because it is the owner's example and was chosen in hindsight.
The report section "Список монет зараз" must say: this is not a recommendation; if no variant passed, the list only
shows which coins currently match a pattern that **did not** beat its references; if a variant passed, it is a candidate
for a separate forward paper plan written before any forward look, not for real money.

## 9. Builders, outputs, determinism

Two builders write `analysis/alt_base/ab_A.js` and `analysis/alt_base/ab_B.js` from this text only, without seeing each
other's code. Usage: `node analysis/alt_base/ab_<X>.js exports/big/alt_base analysis/alt_base`. Large outputs go to
`exports/big/alt_base/out/` (git-ignored by `exports/.gitignore`).

| File | Content |
|---|---|
| `analysis/alt_base/events_<X>.json` | meta (plan name, input hashes, integrity counts 1.4, universes, segments with end types, halves, run time); per universe × base: base-row counts, episode counts; per test: events, `no_entry`, unmatched, usable counts by period; base rates (5.5) |
| `exports/big/alt_base/out/events_<X>.csv.gz` | `universe,test,role,q,symbol,seg,e_ms,entry_ms,P0,age,period,half,hit2_90,…,hit10_365,death365,mm365` (role = event / control / random; excluded outcome = empty) |
| `analysis/alt_base/part1_<X>.json` | 32 SPOT tests in index order: `n, G_sym, G_mon, p_sig, p_ctl, p_rnd, m, t, p, OR, OR_rnd, ci_m, ci_OR, bh`, subsets; all outcomes descriptive; 40 PERP tests; BH k* |
| `analysis/alt_base/part2_<X>.json` | per variant × cell × exit: metrics 6.4; (a) and S0 the same; benchmarks (b), (c), (d) per cell; stressed and top-5-neutralised runs; PASS, "корисно", lenient lists with the reason for every failed condition |
| `analysis/alt_base/null_<X>.json` | per variant × cell: 100 CAGRs, min/median/95th/max, `p_null` |
| `exports/big/alt_base/out/positions_<X>.csv.gz` | every position of variants, (a), S0 and (d) (not the null): `kind,id,cell,exit,symbol,seg,decision_ms,entry_ms,entry_px,qty,exit_ms,exit_px,reason,net_ret,pnl,pnl_stressed` |
| `analysis/alt_base/watchlist_<X>.json` | section 8 |

- Numbers in JSON: rates, returns, OR, CAGR, DD, p rounded to 8 decimals; t to 4; all decisions use unrounded values.
- Determinism: only the seeds above; symbols in 1.1 order; segments in time order; rows ascending; sums in ascending row
  order; no `Math.random`, no date-dependent logic except `meta.run_time`.
- Runtime target per builder: ≤ 30 min in total (daily data, ~1.4 M rows; the null is 32 × 4 × 100 = 12,800 daily
  simulations).

**Reconciliation (A vs B):** integrity counts and input hashes identical; per universe × base: base-true row count and
episode list identical; per test: event list (symbol, seg, `e_ms`), all control and random picks identical; Part 1 `n`,
`G_sym`, `G_mon` exact, `m`, rates and OR within 1e-12, t within 1e-7, p within 1e-6, BH k* and set identical; Part 2 position
lists `(kind, id, cell, exit, symbol, entry_ms, exit_ms, reason)` identical, final equity, CAGR and max DD within 1e-9
(relative); null CAGRs within 1e-9 and `p_null` identical; PASS / корисно / lenient lists identical; watchlists identical.
Every mismatch is traced and fixed according to this text; an ambiguity is recorded as a plan error. The results report
(`RESULTS_ALT_BASE_UA.md`, Ukrainian, plain) is written only after A and B agree, and must include the section
"Список монет зараз".

## 10. What we report if nothing passes

Base rates (how often a coin at the bottom becomes 2×/3×/5×/10× or dies, by year, SPOT and PERP); the 32 Part 1 tests with
rates, OR, t and p, saying plainly whether the volume signal changes anything; the strongest Part 2 variants with all cells
against (a), the null, (b), (c), (d); per-year returns; the lottery concentration (top-5 share); the lenient list labelled
"не пройшло"; the watchlist with the warning of section 8. "Nothing passed" is written as clearly as a pass would be.

## 11. Honest caveats (written in advance)

1. **Hindsight example.** BRUSDT was chosen after its rally and is not on Binance spot; the test counts every base, winners
   and losers alike.
2. **Survivorship is reduced, not removed.** 171 delisted SPOT pairs (and 25 renamed) are included and dead coins count as
   failures; but coins Binance never listed, coins that only had BTC/ETH pairs, and history before a late USDT pair are
   missing (for 86 coins the USDT pair came more than a year after the first Binance pair, so "max since listing" is
   understated). The PERP OI subset contains only coins still trading, and OI history starts in December 2021.
   Left-truncated series: ETHUSDT spot starts at the archive start 2017-08-17, and PERP series of coins listed before 2020
   start on 2020-01-01; for them "listing", age and "max since listing" are counted from the first available row (still
   causal, only less history).
3. **Spot liquidity.** Costs of 0.15% per side may be too low for thin coins at the bottom; the 100,000 USDT median daily
   turnover floor removes the thinnest. Volume spikes on small coins can be wash trading or pre-delisting exits; the
   Death365 outcome shows the latter.
4. **Tickers reused / migrated.** LUNA (Terra vs new LUNA) and other gap cuts are separate segments; after a migration
   (MATIC→POL, FTM→S, …) the new pair starts as a fresh listing, so its deep fall is measured only from the new ticker's
   maximum. Migration ends are censored in Part 1 and sold at the last price in Part 2.
5. **One period can dominate.** Base states are rare before late 2022 (section 1.5 counts), so R is mostly the 2022–2023
   bear market and the 2020–2021 alt season enters only through a few windows; per-year tables and the "without entries in
   2020–2021" Part 1 subset are reported, and the holdout 2024–2026 must pass on its own.
6. **Few independent observations.** Windows are 365 days and hundreds of coins form bases in the same bear months; the
   two-way clustering (symbol, month) widens the error, but power stays limited, especially for 10×.
7. **Censoring.** Events whose 365-day window runs past 2026-11-30 (entries after about 2025-12-01) have no primary outcome;
   the holdout for Part 1 is effectively 2024-01 … 2025-11. The many 2026 bases enter Part 2 only, where positions opened
   in 2026 are marked at 2026-11-30 after less than a year.
8. **Daily bars are not a footprint.** S2 (average trade size = quote volume / trades) is a proxy for ATAS Big Trades
   bubbles; it can also move because Binance's mix of small and large orders changes over time. Delta is taker buy minus
   taker sell per day.
9. **Null scope.** The random portfolios pick among coins in the base on the same dates; they test the volume signal, not
   the base itself (benchmark (b) and the S0 portfolios show the base). The real variant ranks candidates by liquidity
   (`LQ`), the null draws uniformly, so part of a gap to the null can be "more liquid coins" rather than "volume signal";
   PASS item 4 (against (a), which uses the same ranking) and the Part 1 balance table guard against this. For E2 variants
   the null still draws coins that are in the base at d, so it measures signal plus breakout, not the signal alone.
10. **Many earlier tests in this project.** BH covers the 32 variants of this plan only; earlier failed searches
    (Wyckoff 0/780, confluence 0/1,536, clusters 0/80) are not corrected for here.

## Зміни після запису (до розрахунків)

Немає.

## Зміни після рецензії плану (до розрахунків)

Рецензія 04.12.2026, до будь-якого розрахунку сигналів, подій, результатів чи прибутковості за цим планом. Рецензент
рахував лише перевірки даних: повторив усі числа розділу 1.4 для спота і ф'ючерсів (усі збіглися: 591 монета, 597
відрізків, 806 389 рядків, кінці 395/171/25/6, 7 редномінацій пройшли перевірку; ф'ючерси 647 монет, 659 відрізків,
602 704 рядки, кінці 501/131/15/12, OI у 79 монет, 144 253 рядки з OI) і порахував, **скільки днів і епізодів «у базі»**
припадає на кожен рік (лише сама база, без жодного сигналу обсягу і без того, що було з ціною потім). Жодне правило не
змінено «під результат»: результатів ще немає.

1. **Межа між відбором і перевіркою перенесена з 01.01.2023 на 01.01.2024** (розділи «Коротко», 1.5, 6.1, застереження).
   Причина: днів «у базі на дні» у 2018–2021 майже немає (для бази 60 днів / падіння 70%: 2018 — 151 день, 2019 — 617,
   2020 — 314, 2021 — 54; а 2023 — 16 111, 2026 — 17 250). Зі старою межею у періоді відбору було б лише 9% таких днів,
   і варіанти падали б просто через брак випадків. З новою межею епізодів бази: до 2024 року 534, у 2024–2025 — 377 (для
   інших баз пропорція схожа). Старе пояснення «2018–2022 дали багато баз» було неправильним: у бичачому 2020–2021 монети
   росли і в базі на дні майже не стояли.
2. Опис підмножини «без 2021» замінено на «без входів у 2020–2021» (їхні річні вікна припадають на сезон альткоїнів 2021).
3. **Контролі для входу на пробої (E2):** уточнено, що день пробою належить до епізоду бази, з якої стався пробій (той
   самий принцип, що й для подій). Без цього два програмісти могли б вибрати різні контролі.
4. Усі вікна «назад на N рядків» обрізаються на початку відрізка і ніколи не переходять через розріз історії.
5. **Номери і випадкові числа:** записано номери ф'ючерсних тестів (S5 — 32..39); для ф'ючерсних тестів насіння інше,
   ніж для спотових; насіння для «випадкових монет» і для 100 випадкових портфелів рознесено (раніше випадкові монети
   події № q і контролі події № q+1 отримували однаковий ряд випадкових чисел).
6. **Портфель (6.2), точні правила:** рішення в неділю, вхід у понеділок; у монети має бути денна свічка і в неділю, і в
   понеділок; спершу продажі, потім покупки за пріоритетом ліквідності; гроші від продажів того ж ранку можна
   витрачати; якщо вільних грошей менше половини частки — ця й наступні покупки того дня не робляться. Портфель, що не
   купив нічого, рахується як гроші (річний результат 0), і поруч завжди показано, скільки позицій він відкрив.
7. Точно описано прогін «без 5 найкращих угод» (які саме угоди і як вони рахуються, якщо решта портфеля зміниться).
8. Записано, як рахувати процентилі (50/75/90/99%) і що таке «перший день місяця» для випадкових днів монет.
9. **Додано таблицю порівнянності** (лише для звіту): у подій і їхніх контролів — ліквідність, глибина падіння, ширина
   бази, вік монети, скільки днів монета вже в базі. Це покаже, чи різниця не від того, що монети з великими обсягами
   просто ліквідніші або довше стоять у базі.
10. Нові застереження: для ETH (спот) і ф'ючерсів, що з'явились до 2020 року, історія починається з початку архіву, тому
    «максимум від лістингу» рахується від першого наявного дня; портфель-сигнал вибирає найліквідніші монети, а
    випадкові портфелі — будь-які, тому частина переваги над ними може бути від ліквідності (від цього захищає умова 4:
    порівняння з базою без сигналу з тим самим вибором); для входу на пробої випадкові портфелі перевіряють «сигнал +
    пробій» разом.

Перевірено і **залишено без змін**: усе рахується лише з минулих рядків (падіння, база, дно, ліквідність, сигнали);
дата лістингу — перший рядок пари, відомий у той день; список знятих і перейменованих монет використовується лише для
того, як закінчується вікно або позиція, а не для вибору монет; знята монета у Частині 1 — це невдача, а не викинутий
випадок; варіантів, які можуть пройти, рівно 32, поправка BH — на 32; правило PASS не змінене (змінено лише межу
періодів). Відомий дрібний недолік залишено: якщо історія монети обривається розрізом (на споті таких 6: CVC, FTT, KEY,
LUNA, SCR, VIDT), основний прогін продає за останньою ціною перед розрізом, хоча наперед про розріз не знали б; у FTT і
LUNA обвал уже є в даних до розрізу, а «жорсткий» прогін рахує такі монети за нуль. Розрахунок самих станів бази для
всіх 591 монет зайняв кілька секунд, тож ціль часу з розділу 9 виглядає досяжною (повний розрахунок не
запускали).
