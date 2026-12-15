# План: Вайкофф — що відбувається перед великими рухами і чи можна на цьому заробити (записано до розрахунків)

Дата: 03.12.2026. На момент запису жодної ознаки, події, сигналу, угоди чи прибутковості за цими правилами ніхто не
рахував. До запису дивились лише на заголовки файлів, `manifest.json` (дати, кількість рядків, дірки, статуси монет)
і зведення з `analysis/wyckoff/DATA_NOTES.md`. Конспект джерел: `wyckoff/NOTES_UA.md` (21 ознака, F1–F21).
Попередні провали, на які спирається план: `RESULTS_ORDERFLOW_PATTERNS_UA.md` (96 правил), `RESULTS_COMBINATIONS_UA.md`
(5 400 комбінацій), `RESULTS_ATAS_TOP15_UA.md`, `RESULTS_CLUSTERS_UA.md` (80 кластерних патернів),
`RESULTS_TREND_DELTA_UA.md` (6 536 варіантів, 100 нульових переборів). Статистика (t-тест, BH, нульовий перебір зі
зсувом сигналів) — як у `PREREGISTRATION_TREND_DELTA_SEARCH.md`, з відмінностями, записаними нижче.

## Навіщо

Ви сказали: перед ростом чи падінням на 10–20% і більше в ринку мають відбуватися певні дії, які видно в ATAS
(обсяг, дельта, відкритий інтерес), — перевір це на всіх монетах, не лише на топових, і в обидва боки.

Досі ми перевіряли «сигнал → що далі» лише на BTC, ETH і SOL, і все провалилось після комісій. Двох речей ще не
робили: (1) не дивились **від великих рухів назад** — що було перед ними; (2) не брали **весь ринок альткоїнів**,
включно з монетами, які вже зняли з торгів. Цей план робить обидва.

Головна пастка такого дослідження: якщо взяти графік після росту на 20% і шукати перед ним «накопичення за Вайкоффом»,
його знайдеш майже завжди — бо будь-який бічний відрізок перед ростом можна так назвати. Тому план має дві частини:

- **Частина 1 — «що було перед великими рухами».** Знаходимо всі рухи на +10/20/30% і −10/20/30% (за 3 і 7 днів) на
  кожній монеті і міряємо ознаки Вайкоффа **до** початку руху. Порівнюємо з контрольними моментами **тієї ж монети** з
  такою ж волатильністю і таким же станом ринку (BTC), після яких великого руху **не було**. Якщо ознака перед
  великими рухами така сама, як перед «нічого», — вона нічого не віщує.
- **Частина 2 — «чи можна на цьому торгувати».** Ознаки перетворюються на правила, які видно в момент входу (без
  погляду в майбутнє): пружина, аптраст, кульмінація з поглинанням, повторний тест, прихована дельта в коридорі, ріст OI
  в коридорі, висихання обсягу і вихід з коридору, відкат після виходу, хвилі Вайса, «бал Вайкоффа» тощо. Кожне — з
  2–3 налаштуваннями, у лонг (накопичення) і шорт (розподіл), з комісією 0,15% за дію і фондуванням. Перевіряємо на
  всіх монетах, з поділом за часом і за монетами, і з перевіркою «чи краще це, ніж випадковість».

## Коротко

- **Монети:** усі USDT-перпетуали Binance з історією ≥ 180 днів — **649 криптомонет** (659 відрізків історії), з них
  **145 уже зняті з торгів** (143 за статусом Binance + старі ANT і MDT, чиї тікери тепер належать акціям; вони входять:
  зняття = примусовий вихід за останньою ціною зі штрафом 2%). Акції/метали (TradFi, 77 назв, майже всі з 2026 р.),
  індекс-контракти (BTCDOM, DEFI, BLUEBIRD, FOOTBALL) і стейблкоїн USDC не беруться. 19 монет, знятих раніше ніж через
  180 днів після лістингу, в архівному наборі відсутні — це залишкове «упередження вижилих», його записано в застереження.
- **Дані:** годинні свічки з обсягом агресивних покупок (дельта), фондування — для всіх; відкритий інтерес (OI) — лише
  для 80 монет (усі ще торгуються, тому OI-частина має «упередження вижилих» і окремо це позначається).
- **Великий рух:** ціна закриття протягом наступних 72 год (3 дні, ваш горизонт «години—дні») або 168 год (тиждень,
  свінг) хоча б раз стала на ≥ 10%, 20% або 30% вище (або нижче) за поточну. 3 пороги × 2 горизонти × 2 напрями =
  **12 типів подій**. Одна подія на один рух.
- **Частина 1:** 163 ознаки (33 числові: стиснення коридору, тривалість, ширина, висихання обсягу, дельта в коридорі,
  обсяг на ростах/падіннях, форма профілю, вищі мінімуми/нижчі максимуми, ріст OI, фондування, сила проти BTC, сплески
  обсягу, «зусилля без результату» тощо; плюс 130 «чи спрацював патерн з частини 2 за останні 72 год») × 12 типів =
  **1 956 перевірок**, поправка BH на всі. На кожну подію — 5 контрольних моментів тієї ж монети, після яких було тихо
  (фіксоване зерно), і ще 5 «звичайних» моментів, після яких просто не було такого руху в цей бік. Похибка рахується
  одночасно «кластерами за монетами і за тижнями» (події різних монет в один тиждень залежні).
  Ознака «стійка», лише якщо відрізняється значуще, помітно (AUC відходить від 0,5 щонайменше на 0,05) і в той самий бік
  у 2020–2023 і 2024–2026, на обох половинах монет і проти обох видів контролю.
- **Частина 2:** 65 правил входу (62 патерни Вайкоффа + 3 «просто коридор» для порівняння) × 2 напрями × 6 виходів =
  **780 варіантів**. Виходи розраховані на великі рухи: стоп 2–3 ATR або за мінімумом/максимумом останніх 72 год,
  тейк +10% або +20%, ліміт 72 або 168 год; плюс вихід лише за часом (24 і 72 год).
- **Поділ:** відбір — 2020–2023 на випадковій половині монет (половина A); перевірка — 2024–2026 на тій самій половині і
  обидва періоди на другій половині (B), правила без змін.
- **Статистика:** угоди різних монет в один тиждень залежні, і угоди однієї монети теж між собою схожі, тому похибка
  рахується «кластерами за тижнями і за монетами одночасно» (береться більша з оцінок). Поправка BH на всі 780 варіантів.
  100 «зіпсованих» переборів: сигнали всіх монет зсуваються в часі на ту саму випадкову кількість годин (від 30 до 120
  днів; кожен відрізок історії — по колу всередині себе), щоб побачити, скільки «знахідок» дає чиста випадковість, і
  при цьому зберегти те, що сигнали різних монет часто з'являються одночасно.
- **Проходить (PASS)** лише варіант, що: значущий після BH на відборі; у плюсі з t ≥ 2 і ≥ 100 угодами у 2024–2026 на
  половині A; у плюсі на половині B в обох періодах (з t ≥ 2 і ≥ 100 угодами у 2024–2026); і лишається в плюсі, якщо
  викинути три найприбутковіші монети.
- **Таблиця влучності:** для кожного правила — яка частка сигналів справді закінчилась рухом ≥ 10/20/30% у потрібний бік,
  порівняно з тим, як часто такий рух буває на цих монетах просто так (і окремо — при такій же волатильності).
- Два незалежні виконавці (A і B) пишуть код лише з цього тексту; звіт — тільки після збігу їхніх результатів.
- Якщо нічого не пройде, ми так і напишемо, з усіма числами. Прибутку ніхто не обіцяє.

### Як ознаки виглядають в ATAS (щоб ви могли їх відстежувати, якщо щось пройде)

| Ознака в плані | Що дивитись в ATAS |
|---|---|
| Коридор, стиснення, тривалість (T0, W01–W03) | бічний діапазон на 1h; профіль обсягу коридору |
| Висихання обсягу, сплески обсягу (W04, W15, G03) | гістограма обсягу, порівняння з середнім |
| Дельта і CVD у коридорі (T4, W06, G02) | Delta, Cumulative Delta |
| Кульмінація, пружина, аптраст, тест (T1–T3) | обсяг + дельта свічки на новому мінімумі/максимумі |
| Вихід з коридору і відкат (T6, T7) | пробій межі на великому обсязі з дельтою, ретест на малому |
| Зусилля без результату, хвилі Вайса (T8, T9) | обсяг проти розміру свічки; індикатор Weis Waves |
| Профіль «b»/«P» (T11, W08) | Volume Profile коридору (у плані — наближення по годинних свічках) |
| OI, фондування (T5, T12, W13, W14) | Open Interest, Funding |

---

**Technical sections below are written in English so that two programmers who never talk produce identical outputs.
Where this text is ambiguous, the ambiguity is recorded as a plan error in the results report, not silently resolved.**

All paths are relative to `research/csi/tradingview/`. Node v24, plain Node, no npm packages, no Python.
No ATAS or trading tools are used. Nothing here places orders.

## 1. Data (read-only)

| Item | File | Columns |
|---|---|---|
| Manifest | `exports/big/wyckoff/manifest.json` | `symbols[]`: `symbol, assetClass, delisted, included, firstBar, lastBar, rows, gaps, longGap7d, openJumps50pct, oi.status, …` |
| 1h bars | `exports/big/wyckoff/k1h/<SYMBOL>.csv.gz` | `ms,open,high,low,close,volume,quote_volume,trades,taker_buy_volume`; `ms` = bar **open** time UTC |
| 1h OI | `exports/big/wyckoff/oi1h/<SYMBOL>.csv.gz` (80 universe symbols) | `ms,open_interest`; value = last 5m snapshot in `(ms, ms+1h]` |
| Funding | `exports/big/wyckoff/funding/<SYMBOL>.csv` | `ms,funding_rate,interval_hours,source` |

Observed before writing (metadata only): 729 included symbols, 652 `assetClass = crypto`, 77 `tradfi`; 146 delisted
(all crypto); 81 with OI built (all active); first bar 2020-01-01 00:00, last bar 2026-11-30 23:00 UTC; gaps only on 15
symbols (all ≥ 7 days); OI coverage ≥ 99.9% inside each OI symbol's own range; funding for all 729.

**Integrity check at plan review (data only; no feature, event, signal or return computed).** Applying 1.1–1.2 to the
files gives: **649** universe symbols (650 candidates; NUUSDT dropped), **659** kept segments (3 dropped as shorter than
4,320 rows: the crypto segment of NUUSDT and the first, pre-relisting segments of AIAUSDT and PUMPUSDT), 10 symbols
with two kept segments (AERGO, BNX, CTK, CVC, CVX, ICP, LIT, MAVIA, SLP, TLM), 14,566,306 rows, **155 `closed`** and
**504 `end_of_data`** segments, smallest `M = b − a + 1` = 3,618; 143 universe symbols have manifest `delisted = true`;
245 symbols have a signal region (row `a`) starting before 2024-01-01; 134 have `firstBar` before 2022-01-01. Bars: all
`ms` on the hour and strictly ascending, all values finite, no `high < max(open, close)`, no `low > min(open, close)`, no
price ≤ 0, no negative volume; 306 bars with `volume = 0`, 349 bars with `high = low`, 1 bar with
`taker_buy_volume > volume` (used as is, no clamping). BTCUSDT is continuous: 60,624 rows, no gap. Funding: 649 files,
2,795,435 rows, strictly ascending, every `fms` exactly on the hour, no duplicate `fms` within a symbol. OI: 80 universe
files, 3,515,284 rows, on the hour, strictly ascending, all > 0. Builders must reproduce these counts exactly.

Parsing: `Number()` of each text field, float64, rows in file order (must be strictly ascending in `ms`; a builder
aborts otherwise). Row index (`i`, `j`, `s0`, `b`, …) = 0-based row number in the symbol's `k1h` file. Funding time is rounded: `fms = Math.round(ms / 60000) * 60000`. Only `funding_rate` is used
(`interval_hours` and `source` are ignored). OI rows with `open_interest <= 0` do not exist (already dropped upstream).

Each builder records path, bytes and SHA-256 of `manifest.json`, and for each of the folders `k1h`, `oi1h`, `funding`
a combined hash = SHA-256 of the concatenation of `<filename>:<sha256hex>\n` over all files used, in ascending filename
order. Both builders must report identical hashes; if not, both rerun on the same files.

### 1.1 Universe

1. Start from manifest entries with `included = true`.
2. Keep `assetClass = "crypto"`, plus the three relabelled tickers **ANTUSDT, MDTUSDT, NUUSDT**, of which only the
   **first segment** (before their first gap, when they were crypto coins) is used.
3. Drop index/stable contracts: **BTCDOMUSDT, DEFIUSDT, BLUEBIRDUSDT, FOOTBALLUSDT, USDCUSDT**.
4. Cut each remaining symbol into segments (1.2); drop segments with fewer than **4,320 rows** (180 days); drop a symbol
   with no remaining segment. The final universe is the list of remaining symbols (expected **649** symbols and **659**
   segments, see the integrity check above; the exact list is reported in `events_<X>.json → meta.universe`).
5. **OI subset** = universe symbols with an `oi1h` file (80 symbols: the 81 built minus BTCDOMUSDT).
6. **Delisted group** (3.7 and all reporting) = universe symbols with manifest `delisted = true` (143) plus ANTUSDT and
   MDTUSDT (their crypto contract was delisted; the ticker now belongs to a stock) = 145 symbols.

Symbol order everywhere = ascending JavaScript string comparison (`a < b`) of the symbol name.

### 1.2 Segments

A segment is a maximal run of rows with no cut. A cut is placed between rows `i−1` and `i` if
`ms[i] − ms[i−1] != 3,600,000` **or** `max(o[i]/c[i−1], c[i−1]/o[i]) >= 1.5`. Segments are numbered 0, 1, … per symbol in
time order; global segment index `g` = position in the list of all kept segments ordered by (symbol, segment number).

All features, triggers, events, trades and null shifts live **inside one segment**; no window or trade crosses a cut.
Indices below (`i`, `j`, `s`, …) are row indices; `s0` = first row and `b` = last row of the segment.
**Segment end type:** `end_of_data` if `ms[b] = 1796079600000` (2026-11-30 23:00), else `closed` (delisting, relisting
gap or price-jump cut).

**Signal region:** `a = s0 + 720` (first 30 days of every segment are warm-up; this also excludes listing-day chaos).
Trades enter only from signal bars `i` in `[a, b − 1]`; events and controls only at `t` in `[a, b − H]`.

### 1.3 Periods and coin halves

- Research **R** = [2020-01-01 00:00, 2024-01-01 00:00) = [1577836800000, 1704067200000).
- Holdout **H** = [2024-01-01 00:00, 2026-12-01 00:00) = [1704067200000, 1796083200000).
- Events and controls are assigned by `ms[t]`; trades by entry time `ms[i+1]`; precision signals by `ms[i]`.
- **Coin halves:** sort the final universe symbols (1.1 order), shuffle with Fisher–Yates using
  `mulberry32(20261205)`: for `k = n−1` down to `1`: `j = floor(rng() * (k+1))`, swap `[k]` and `[j]`. The first
  `ceil(n/2)` symbols of the shuffled list form half **A**, the rest half **B**. Both lists are written to
  `events_<X>.json → meta.halves`.
- Four cells: **RA** (selection), **HA** (time holdout), **RB** and **HB** (coin confirmation).

PRNG used everywhere (exactly):
`function mulberry32(a){return function(){a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;}}`

## 2. Base series (per segment, row `i`)

- `o, h, l, c, v, tb` = open, high, low, close, volume, taker_buy_volume; `qv` = quote_volume.
- Bar delta `D_i = 2·tb_i − v_i`; delta share `d_i = D_i / v_i` (null if `v_i = 0`). Bar span `S_i = h_i − l_i`.
- `CLV_i = (c_i − l_i)/(h_i − l_i)` (null if `h_i = l_i`). Typical price `TP_i = (h_i + l_i + c_i)/3`.
- `TR_{s0} = h − l`; for `i > s0`: `TR_i = max(h_i − l_i, |h_i − c_{i−1}|, |l_i − c_{i−1}|)`.
- `ATR_i = mean(TR[i−23..i])` (null if `i − 23 < s0`). Simple mean, not Wilder.
- `VMA168_i = mean(v[i−168..i−1])` (null if `i − 168 < s0`).
- **All window sums** (v, D, TR, v·TP, up-volume, down-volume) use float64 prefix sums inside the segment:
  `P[0] = 0`, `P[k+1] = P[k] + x[s0+k]` in ascending order; the sum over rows `[p, q]` is `P[q−s0+1] − P[p−s0]`; a mean
  is that sum divided by the row count. Builders must use exactly this (it fixes rounding identically for both).
- Window min/max are exact. Any window that reaches a row `< s0` makes the quantity null. Every condition that
  involves a null is **false**.
- **Non-finite rule:** any ratio whose denominator is 0, any `ln` of a value ≤ 0, and any other non-finite result is
  null (e.g. `v_i / VMA168_i` with `VMA168_i = 0`, `S_j / ATR_{j−1}` with `ATR_{j−1} = 0`, `W_t / ATR_t` with
  `ATR_t = 0`, `ΣD / Σv` with `Σv = 0`).
- **OI at decision bar `i`:** `OI*_i` = the `oi1h` value of the row with `ms = ms[i−1]` (one bar of lag, because the
  snapshot at bar close is published with a delay). Null if `i − 1 < s0` or the row is missing. Non-OI symbols: all OI
  quantities null.
- **BTC reference:** `B(ms)` = close of the BTCUSDT row with that `ms` (any BTCUSDT row; BTC has no gap in the data, so
  B is never null inside 2020-01-01..2026-11-30 23:00).
- **Funding window sum** `FUND_N,i = (Σ funding_rate over rows with fms in (ms[i] + 3,600,000 − N·3,600,000, ms[i] +
  3,600,000]) × 8 / N` (average funding per 8 h over the last N hours, known at the close of bar i); null if
  `i − N + 1 < s0` (the window must lie inside the segment, so funding of an earlier listing under the same ticker is
  never used) or if the window has no funding row.
- **Daily-sampled reference** of a quantity `Q`: `ref_k = Q_{i − 24k}`. Percentile rank over 90 days:
  `PR90(Q)_i = #{k in 1..90 : ref_k < Q_i} / 90` (null if `Q_i` or any of the 90 refs is null). z-score over 90 days:
  `Z90(Q)_i = (Q_i − mean(ref)) / sd(ref)` with sd using n−1 (null if any ref null or sd = 0).

### 2.1 Boxes (ranges)

Three box settings: **R1 = (N 72, k 8)**, **R2 = (N 168, k 12)**, **R3 = (N 336, k 17)** (k scales with √N; chosen
before any calculation).

- **Current box** at bar i (for states): rows `[i−N+1, i]`; `RH_i = max h`, `RL_i = min l`, `W_i = RH_i − RL_i`.
  `flat_i` ⇔ `0 < W_i <= k·ATR_i` AND `|c_i − o_{i−N+1}| <= 0.25·W_i`.
- **Prior box** at bar i (for events on bar i): rows `[i−N, i−1]`; `RH⁻_i, RL⁻_i, W⁻_i`, `VMA⁻_i = mean(v[i−N..i−1])`.
  `valid⁻_i` ⇔ `0 < W⁻_i <= k·ATR_{i−1}`.
- **State onset:** a state trigger fires at i iff state `S_i = 1` and `S_{i−1} = 0` (if `S_{i−1}` is null, no trigger).

## 3. Big-move events (Part 1)

### 3.1 Types

12 types, canonical order: dir (up, down) → X (0.10, 0.20, 0.30) → H (72, 168) → `typeIdx` 0..11, id e.g. `up_10_72`.
H = 72 h matches the owner's holds of hours to a few days; H = 168 h (one week) is the swing horizon. Longer horizons
are not tradable for him and are not tested.

A bar t in `[a, b − H]` is **qualifying** for an up type if `max(c[t+1..t+H]) >= c_t·(1 + X)`; for a down type if
`min(c[t+1..t+H]) <= c_t·(1 − X)`. Closes only (wicks ignored).

### 3.2 Event extraction (one event per move), per segment and type

```
t = a
while t <= b − H:
  if qualifying(t):
    t0 = t
    p  = first j in [t0+1, t0+H] with c_j >= c_t0·(1+X)          (down: c_j <= c_t0·(1−X))
    e  = earliest j in [t0+1, t0+H] with the maximum close        (down: minimum close)
    record event {t0, p, e}
    t = e + 1
  else:
    t = t + 1
```

`t0` is the **onset**: the first bar from which the full X% move was still ahead. All event features use rows `<= t0`.
Per event also recorded: `hit_hours = p − t0`, `gain = c_e/c_t0 − 1` (down: `1 − c_e/c_t0`), `dd_before_hit` = worst
adverse close in `[t0, p]` relative to `c_t0` (up: `min(c[t0..p])/c_t0 − 1`; down: `1 − max(c[t0..p])/c_t0`; both
are ≤ 0). These tell how deep the dip before the move usually is (stop sizing).

### 3.3 Matching variables

- `ATRP_t = mean(TR[t−167..t]) / c_t` (null if `t − 167 < s0`; never null for `t >= a`).
- **Decile:** for each (symbol, period), take all rows `t` with `ms[t]` in the period and `t` in `[a, b]` across the
  symbol's segments, sort by `(ATRP, ms)` ascending; the row at position `pos` (0-based) of `n` gets
  `dec = floor(10·pos/n)`.
- **BTC regime:** `r30 = B(ms[t]) / B(ms[t] − 720·3,600,000) − 1`; `down` if `r30 <= −0.10`, `up` if `r30 >= +0.10`,
  else `flat`. Null if either BTC close is missing (then the event or control cannot be matched: an event with a null
  regime is **unmatched** and the any-regime fallback of 3.4 is not used for it). With the 720-row warm-up and a gap-free
  BTC series this cannot occur for `t >= a`; the rule is kept for completeness.
- **Week of a row** (used for clustering everywhere): `week(ms) = floor((ms − 345,600,000) / 604,800,000)` (weeks start
  Monday 00:00 UTC).

### 3.4 Controls

For a type, a row t of a symbol is **control-eligible** if t in `[a, b − H]` of its segment,
`max(c[t+1..t+H]) < c_t·(1 + X/2)` AND `min(c[t+1..t+H]) > c_t·(1 − X/2)` (no move of half the size in either
direction), and its regime is not null.

Events of a type are ordered by (symbol, `ms[t0]`) → event index `q = 0, 1, …` within the type. For event q:
- Pool P = control-eligible rows of the **same symbol**, same period, same decile, same regime, ordered by `ms`.
- If `|P| < 5`: P = same symbol, period, decile (any regime). If still `< 5`: the event is **unmatched** (excluded from
  Part 1 feature tests, counted and reported).
- `rng = mulberry32(20261203 + 7919·typeIdx + q)`; repeat: `k = floor(rng()·|P|)`; add `P[k]` if not already chosen;
  until 5 chosen or 1,000 draws; then fill with the lowest-`ms` unchosen members of P. Controls may repeat across
  events.
- Unmatched events are reported per type, period and ATRP decile (the most volatile deciles are expected to lose the
  most events, because quiet-afterwards rows are rare there).

**Second control set ("ordinary" controls, C2).** The quiet-afterwards controls above differ from events in their future
*and*, through volatility clustering that the decile match removes only partly, in their recent past. To check that a
Part 1 difference is not just "calm before calm", each event also gets 5 controls from rows after which **this** move
did not happen: a row t is C2-eligible for a type if t in `[a, b − H]` of its segment, it is **not qualifying** for that
type (3.1), and its regime is not null. Pool, fallback, unmatched rule and draw procedure exactly as above, with
`rng = mulberry32(20261213 + 7919·typeIdx + q)`. C2 controls are drawn independently of the first set (they may
coincide with first-set controls).

### 3.5 Part 1 features (measured at t = event onset or control bar, rows `<= t` only)

Window features with N ∈ {72, 168}, window `Wn = [t−N+1, t]`, current box of that N (`RH_t, RL_t, W_t`):

| Id | Name | Definition |
|---|---|---|
| W01 | CR (compression) | `RW_t = W_t/c_t`; `CR = RW_t / median(RW_{t−24k}, k = 1..30)` (median of 30 = mean of 15th and 16th smallest); null if any ref null |
| W02 | AGE (days in box) | `(N + m)/24`, m = number of consecutive rows `j = t−N, t−N−1, …` (stop at the first failure, at `j < s0`, or after 720 rows) with `RL_t <= c_j <= RH_t` |
| W03 | WIDTH | `W_t / ATR_t` |
| W04 | VDU (dry-up) | `mean(v[t−23..t]) / mean(v over Wn)` (null if denominator 0) |
| W05 | VSLOPE | OLS slope of `v_j` on `x = j − (t−N+1)` (0..N−1) over Wn, times `N / mean(v over Wn)`. Exactly: `Sv` = Σv over Wn (prefix sum), `Sxv = Σ x·v_j` (direct loop, ascending j), `Sx = N(N−1)/2`, `Sxx = (N−1)N(2N−1)/6`; `slope = (N·Sxv − Sx·Sv) / (N·Sxx − Sx²)`; `VSLOPE = slope · N / (Sv/N)` (null if `Sv = 0`) |
| W06 | NTI (hidden delta) | `ΣD / Σv` over Wn |
| W07 | LUDV | `ln(Σ v_j[c_j > o_j] / Σ v_j[c_j < o_j])` over Wn (null if either sum is 0) |
| W08 | POS (b/P profile) | `(VWAP − RL_t)/W_t`, `VWAP = Σ v·TP / Σ v` over Wn |
| W09 | HLOW | `(min l over last third − min l over first third) / ATR_t`; thirds of Wn = N/3 rows (24 or 56): first third = `[t−N+1, t−N+N/3]`, last third = `[t−N/3+1, t]` |
| W10 | HHIGH | `(max h over last third − max h over first third) / ATR_t` |
| W11 | RET | `ln(c_t / c_{t−N})` |
| W12 | RS vs BTC | `ln(c_t/c_{t−N}) − ln(B(ms[t]) / B(ms[t−N]))`; null for BTCUSDT |
| W13 | OICHG | `ln(OI*_t / OI*_{t−N})` (OI subset only) |
| W14 | FUND | `FUND_N,t` |
| W15 | VSPIKE | `max over j in Wn of v_j / VMA168_j` (j with null VMA skipped; null if none) |

Global features (no N):

| Id | Name | Definition |
|---|---|---|
| G01 | EVR24 | `max over j in [t−23, t] of EVR_j`, `EVR_j = (v_j/VMA168_j) / (S_j/ATR_{j−1})` (null if `S_j = 0`; nulls skipped) |
| G02 | DLT24 | `ΣD / Σv` over `[t−23, t]` |
| G03 | VREL720 | `mean(v[t−23..t]) / mean(v[t−719..t])` |

Trigger-occurrence features (130): for each Part 2 trigger array (section 4, 65 triggers × 2 directions),
`OCC = 1` if the array is 1 at any row in `[t−71, t]`, else 0. OI triggers (T5) are null for non-OI symbols; T15 is
null for BTCUSDT.
**Warm-up rule for OCC (prevents "could not be computed yet" from being read as "did not fire"):** trigger arrays are 0
where inputs are null, and the longest trigger look-back (T5R3/T4R3 onset: PR90 over 90 days of a 336-row window, plus
one row for the onset, plus the 72-row OCC window) needs about 2,570 rows. Therefore **every** OCC feature is null if
`t < s0 + 2,600`. For T5 features additionally: let `o0` = the first row `i >= s0` of the segment with `OI*_i` non-null
(none → T5 OCC null); T5 OCC is null if `t < o0 + 2,600`. The 33 numeric features have no such rule (they are null by
their own windows).
Known duplicates (kept, so the test count stays 1,956; BH is slightly conservative because of them): the T0 long and
short arrays are identical; T4p-long = T4n-short and T4p-short = T4n-long; T5a-long = T5b-short and T5a-short =
T5b-long (same box). That is 15 duplicated OCC features per type; both copies stay in every list and count, and the
report says that they are the same array.

Feature order: W01..W15 each with N = 72 then 168 (30), then G01..G03, then the 130 occurrence features in Part 2
canonical order (dir L, S → trigger order). **163 features × 12 types = 1,956 tests.**

### 3.6 Part 1 statistics

For a (feature, type): event e is used if it is matched, its value is non-null and at least one of its 5 controls has a
non-null value. Score `s_e = mean over its non-null controls of ([f_e > f_c] + 0.5·[f_e = f_c]) − 0.5`.
- **AUC** = `0.5 + mean(s_e)` (matched AUC; > 0.5 means higher before the move).
- **Two-way cluster-robust t (symbol and week; used in Part 1 and Part 2).** For values `x_e` (e = 1..n) with mean m and
  a clustering K, cluster k has sum `S_k` and count `n_k`, `G_K` = number of clusters,
  `V_K = G_K/(G_K−1) · (Σ_k S_k² − 2m·Σ_k S_k·n_k + m²·Σ_k n_k²) / n²` (this expanded form is mandatory, with the three
  sums accumulated in ascending cluster-key order, so both builders round identically). Three clusterings: by symbol
  (`V_sym`, `G_sym`), by week of the row (`V_wk`, `G_wk`; week as in 3.3) and by (symbol, week) pair (`V_sw`).
  `V = max(V_sym, V_wk, V_sym + V_wk − V_sw)`; `t = m / √V`; degrees of freedom `df = min(G_sym, G_wk) − 1`.
  Events of different coins in the same week (alt-season pumps, market-wide crashes) are strongly dependent, and so are
  events of one coin; this covers both and never gives a smaller error than either one-way version.
- **Part 1 t:** `x_e = s_e`, week of `ms[t0]`; **two-sided** `p = 2·(1 − F_{t,df}(|t|))` (regularized incomplete beta
  as in `analysis/trend_delta/grid_A.js`; p may differ between builders by ≤ 1e-6). If `min(G_sym, G_wk) < 10` or
  `V = 0`: t null, p = 1, flagged. The one-way symbol t and week t are reported alongside, not used.
- **AUC vs C2** (`auc_c2`): the same score with the C2 controls; reported with its own two-way t (not in BH).
- **Median difference** = median of event values − median of control values (each used control value counted once per
  event that drew it).
- **Bootstrap CI of AUC** by symbol clusters: B = 1,000, `rng = mulberry32(20261207 + test index)`; each replicate
  draws `G_sym` symbols with replacement from the ascending list of used symbols (`k = floor(rng()·G_sym)`), AUC = 0.5 + ΣS/Σn
  over the drawn symbols; CI = sorted values at 0-based indices 25 and 974 (descriptive; it resamples coins only and
  ignores same-week dependence, so it can be narrower than the two-way t implies). Median-difference CI with the same draws,
  only for the top-100 table (below).
- **BH** (q = 0.05) over all 1,956 tests (combined R + H, both halves), p ascending, ties by test index;
  `k* = max{k : p_(k) <= 0.05·k/1956}`.
- **Stability:** AUC also computed (no p) in each subset R, H, A, B using only the events and their controls in that
  subset.
- **"Стійка ознака" (robust Part 1 finding):** BH-significant AND `|AUC − 0.5| >= 0.05` AND `AUC − 0.5` has the same
  sign in R, H, A and B AND `auc_c2 − 0.5` has the same sign as `AUC − 0.5`. A robust Part 1 finding says only that the
  feature differs before big moves; it is **not** a trading result.
- **Part 1 does not feed Part 2.** No Part 1 result (AUC, robust list, top-100) may be used to choose, drop, reorder or
  re-parameterize Part 2 triggers, variants or exits; Part 2 selection is only the RA procedure of section 6.
- Test index = `typeIdx·163 + featureIdx` (0-based), i.e. type outer, feature inner.

### 3.7 Base rates (how often big moves happen at all)

Per type, per period (R, H), per group: all universe; BTC; ETH; SOL; listed before 2022-01-01 (manifest `firstBar`);
listed 2022 or later; delisted group (1.1 item 6); half A; half B. Report: number of events, symbol-years
(eligible rows `[a, b−H]` in the period / 8,760), events per symbol-year, **qualifying share** (fraction of eligible
rows that are qualifying), median `hit_hours`, median `gain`, median and 10th percentile of `dd_before_hit`.
Also the qualifying share by ATRP decile (0–9) and by BTC regime for all universe: this shows how much plain
volatility alone predicts big moves (expected to be a lot; it is a known non-Wyckoff effect, and Part 1 removes it by
matching).

## 4. Trading rules (Part 2): triggers decided at the close of bar i using rows `<= i`

Long = accumulation reading; short = distribution reading, an exact mirror (swap high/low, max/min, inequality signs,
signs of delta, up/down volume) unless written otherwise. A trigger array is 0/1 per (trigger, dir) over all rows of the
segment (0 where any input is null).
**Short-column reading rule:** the short column lists only the parts that change; every condition of the long column
that it does not restate is kept unchanged. In particular: T1 short a = `v_i >= 1.5·VMA⁻_i` AND `d_i <= −0.10`; T1 short
t = `v_i >= 1.5·VMA⁻_i` AND `d_i >= +0.10`; T1 short keeps `valid⁻_i`. T2 short keeps `v_i >= m·VMA168_i` and
`S_i >= 1.5·ATR_{i−1}`. T6a short keeps `valid⁻_i`, `S_i >= 1.5·ATR_{i−1}`, `v_i >= 1.5·VMA⁻_i`. T7 short keeps
`mean(v[s+1..j]) <= 0.7·v_s`. T8 short keeps `valid⁻_i` and `EVR_i >= e`. T13 short keeps `valid⁻_i`. T12 and T15 are
written out in full in both columns (not mirrors). For BTCUSDT the T15 arrays are all 0.

| Id | Settings | Long condition at bar i | Short condition |
|---|---|---|---|
| **T0** box only (baseline) | R1, R2, R3 | onset of `flat_i` | same array |
| **T1** spring / upthrust | box R1–R3 × volume q, a, t (9) | `valid⁻_i`, `l_i < RL⁻_i`, `c_i > RL⁻_i`, `RL⁻_i − l_i <= ATR_{i−1}`; q: `v_i < VMA⁻_i`; a: `v_i >= 1.5·VMA⁻_i` and `d_i >= +0.10` (buying below the low); t: `v_i >= 1.5·VMA⁻_i` and `d_i <= −0.10` (sellers trapped below the low) | `h_i > RH⁻_i`, `c_i < RH⁻_i`, `h_i − RH⁻_i <= ATR_{i−1}`; q: `v_i < VMA⁻_i`; a: `d_i <= −0.10`; t: `d_i >= +0.10` (trapped buyers) |
| **T2** climax with absorption (SC/BC) | a (m 2.5, any d), b (2.5, d), c (4, any), d (4, d) | `v_i >= m·VMA168_i`, `l_i <= min(l[i−167..i−1])`, `S_i >= 1.5·ATR_{i−1}`, `CLV_i >= 0.5`; delta variant also `d_i <= −0.10` | `h_i >= max(h[i−167..i−1])`, `CLV_i <= 0.5`; delta variant `d_i >= +0.10` |
| **T3** secondary test after climax | a (r 0.5), b (r 0.33) | for every T2a-long bar c: j = first row in `[c+3, c+72]` with `l_j <= l_c + 0.5·ATR_c`; trigger at j iff `l_j >= l_c − 0.25·ATR_c` and `v_j <= r·v_c` | mirror on T2a-short: `h_j >= h_c − 0.5·ATR_c`, `h_j <= h_c + 0.25·ATR_c` |
| **T4p** hidden delta, popular reading | R1, R2, R3 | onset of (`flat_i` AND `PR90(NTI_N)_i >= 0.8`) | onset of (`flat_i` AND `PR90(NTI_N)_i <= 0.2`) |
| **T4n** hidden delta, ATAS passive-buyer reading | R1, R2, R3 | onset of (`flat_i` AND `PR90(NTI_N)_i <= 0.2`) | onset of (`flat_i` AND `PR90(NTI_N)_i >= 0.8`) |
| **T5a** OI build-up, aggressive sellers absorbed | R1, R2, R3 (OI subset) | onset of (`flat_i` AND `PR90(dOI_N)_i >= 0.8` AND `NTI_N,i < 0`) | onset of (`flat_i` AND `PR90(dOI_N)_i >= 0.8` AND `NTI_N,i > 0`) |
| **T5b** OI build-up, aggressive buyers | R1, R2, R3 (OI subset) | same with `NTI_N,i > 0` | same with `NTI_N,i < 0` |
| **T6a** SOS / SOW breakout | R1, R2, R3 | `valid⁻_i`, `c_i > RH⁻_i`, `S_i >= 1.5·ATR_{i−1}`, `v_i >= 1.5·VMA⁻_i`, `d_i >= +0.10` | `c_i < RL⁻_i`, `d_i <= −0.10` |
| **T6b** dry-up then SOS / SOW | R1, R2, R3 | T6a AND `mean(v[i−24..i−1]) / VMA⁻_i <= 0.7` | mirror |
| **T7** LPS / BU after SOS | R1, R2, R3 | for every T6a-long bar s (same box): j = first row in `[s+1, s+48]` with `l_j <= RH⁻_s + 0.5·ATR_s`; trigger at j iff `c_j >= RH⁻_s − 0.25·W⁻_s` and `mean(v[s+1..j]) <= 0.7·v_s` | on T6a-short s: `h_j >= RL⁻_s − 0.5·ATR_s`; `c_j <= RL⁻_s + 0.25·W⁻_s` |
| **T8** effort without result | a (e 2.5, any), b (2.5, abs), c (4, any), d (4, abs); box R2 | `valid⁻_i`, `EVR_i >= e`, `l_i <= RL⁻_i + 0.25·W⁻_i`; abs: also `d_i <= −0.10` and `c_i >= o_i` | `h_i >= RH⁻_i − 0.25·W⁻_i`; abs: `d_i >= +0.10` and `c_i <= o_i` |
| **T9** Weis waves | a (effort no result), b (fading) | see 4.1 | see 4.1 |
| **T10** up vs down volume | R1, R2, R3 | onset of (`flat_i` AND `UDV_N,i >= 1.3`) | onset of (`flat_i` AND `UDV_N,i <= 1/1.3`) |
| **T11** profile b / P | R1, R2, R3 | onset of (`flat_i` AND `POS_N,i <= 0.35`) | onset of (`flat_i` AND `POS_N,i >= 0.65`) |
| **T12** funding in range | a (z), b (level); box R2 | a: onset of (`flat_i` AND `Z90(FUND_168)_i <= −2`); b: onset of (`flat_i` AND `FUND_168,i <= −0.0001`) | a: `Z90 >= +2`; b: `FUND_168,i >= +0.0003` |
| **T13** No Supply / No Demand at the edge | R1, R2, R3 | `valid⁻_i`, (`c_i < c_{i−1}` or `l_i < l_{i−1}`), `v_i <= min(v_{i−1}, v_{i−2})`, `CLV_i >= 0.75`, `l_i <= RL⁻_i + 0.25·W⁻_i` | (`c_i > c_{i−1}` or `h_i > h_{i−1}`), same volume rule, `CLV_i <= 0.25`, `h_i >= RH⁻_i − 0.25·W⁻_i` |
| **T14** higher lows / lower highs on falling volume | R1, R2, R3 | onset of (`flat_i` AND `HL_i > 0.5·ATR_i` AND Σv last third < Σv first third) | onset of (`flat_i` AND `LH_i < −0.5·ATR_i` AND same volume rule) |
| **T15** strength vs BTC in range | R2, R3; not for BTCUSDT | onset of (`flat_i` AND `RS_N,i > 0` AND `ln(B(ms[i])/B(ms[i−N])) < 0`) | onset of (`flat_i` AND `RS_N,i < 0` AND BTC log return > 0) |
| **T16** Wyckoff score | R2 or R3 × threshold 3 or 4 | onset of (`flat_i` AND score `>= θ`), see 4.2 | mirror components |

Definitions for the table (N and k from the trigger's box): `NTI_N,i = ΣD/Σv` over `[i−N+1, i]`;
`dOI_N,i = OI*_i / OI*_{i−N} − 1`; `UDV_N,i = Σ v_j[c_j > o_j] / Σ v_j[c_j < o_j]` over `[i−N+1, i]` (null if the
denominator is 0); `POS_N,i` as W08; `HL_i` = W09 numerator, `LH_i` = W10 numerator (thirds of `[i−N+1, i]`);
`RS_N,i` as W12; `EVR_i` as in G01; `FUND_168` as in section 2. In T3 and T7 each anchor bar (c or s) is processed
independently (search rows must be inside the segment; a later anchor does not cancel an earlier one); the trigger array
is the OR over anchors.

### 4.1 T9 Weis waves (exact)

Zigzag on closes, per segment. Start at `i0 = s0 + 23` (first non-null ATR): `dir = +1, ws = i0, ext = i0`. For each
`i > i0`, threshold `θ_i = ATR_i`:
- if `dir = +1`: if `c_i > c_ext` → `ext = i`; else if `c_ext − c_i >= θ_i` → the up-wave `(ws, ext)` is **completed at
  bar i**; then `dir = −1, ws = ext(old), ext = i`.
- if `dir = −1`: mirror (`c_i < c_ext` → `ext = i`; else if `c_i − c_ext >= θ_i` → down-wave completed at i;
  `dir = +1, ws = ext(old), ext = i`).
- Ties never move `ext`.
Wave volume = `Σ v[ws+1 .. ext]`; travel = `|c_ext − c_ws|`. **Long** trigger at a bar i where a down-wave W2 completes
and W1 = the previous completed down-wave exists, with `VR = vol(W2)/vol(W1)`, `PR = travel(W2)/travel(W1)` (null if
a denominator is 0): T9a: `VR >= 1.3` AND `PR <= 0.7`; T9b: `VR <= 0.6`. **Short**: the same on up-waves.

### 4.2 T16 Wyckoff score (equal weights, not fitted)

Long components at bar i, with the trigger's box (N, k): (1) `CR_i <= 0.6` (W01 formula at i); (2) `VDU_i <= 0.7`
(W04 formula at i); (3) T2a-long fired in `[i−N+1, i]`; (4) a core spring fired in `[i−N+1, i]`, core spring =
T1 long without the volume condition, same box; (5) `HL_i > 0.5·ATR_i` AND Σv last third < Σv first third.
Null component = 0. Score = sum (0..5). Short: (1), (2) unchanged; (3) T2a-short; (4) core upthrust; (5) the T14 short
condition without `flat`. Settings: T16R2s3, T16R2s4, T16R3s3, T16R3s4.

### 4.3 Trigger list, ids and count

Order: T0R1, T0R2, T0R3; T1R1q, T1R1a, T1R1t, T1R2q, T1R2a, T1R2t, T1R3q, T1R3a, T1R3t; T2a, T2b, T2c, T2d; T3a, T3b;
T4pR1, T4pR2, T4pR3, T4nR1, T4nR2, T4nR3; T5aR1, T5aR2, T5aR3, T5bR1, T5bR2, T5bR3; T6aR1, T6aR2, T6aR3, T6bR1, T6bR2,
T6bR3; T7R1, T7R2, T7R3; T8a, T8b, T8c, T8d; T9a, T9b; T10R1, T10R2, T10R3; T11R1, T11R2, T11R3; T12a, T12b; T13R1,
T13R2, T13R3; T14R1, T14R2, T14R3; T15R2, T15R3; T16R2s3, T16R2s4, T16R3s3, T16R3s4.
**65 triggers** (3 baselines + 62 Wyckoff patterns) per direction. Thresholds come from `wyckoff/NOTES_UA.md` (sources:
Wyckoff Analytics, StockCharts, ATAS) and are never changed after calculation.

## 5. Trades and exits (Part 2)

- Signal at bar i in `[a, b−1]` → entry `E = o_{i+1}`, entry time `ms[i+1]`. `ATR_i` null → signal ignored.
- One open trade per variant per symbol: a signal is taken only if `i >= exitBar` of the previous trade of this variant
  on this symbol (not queued). Segments never overlap, so this carries over segments of one symbol.
- Exit bar processing for stop/take (long; short mirrored): (1) `o_j <= stop` → exit `o_j` (sl); (2) else `o_j >= take`
  → exit `o_j` (tp); (3) else `l_j <= stop` → exit `stop` (sl); (4) else `h_j >= take` → exit `take` (tp).
  Same-bar stop and take = **stop**. A swing stop above E (long) therefore exits at `o_{i+1} = E` on the first bar.
- Exit time = close time of the exit bar `ms[j] + 3,600,000`.
- A trade belongs to the cell of its entry time even if it exits in the next period (an R trade may run up to 168 h
  into 2024; this small overlap is accepted and not trimmed).
- Everything in sections 4–5 is causal: a trigger at bar i uses rows `<= i` (OI with one extra bar of lag), the entry is
  the next bar's open, stops use `ATR_i` and rows `<= i`. Deciles, regimes, events and controls of Part 1 are never used
  in Part 2 (the precision table of section 8 uses them only descriptively).

| Exit | Stop (long) | Take (long) | Cap (bars) |
|---|---|---|---|
| X1 | `E − 2·ATR_i` | `E·1.10` | 72 |
| X2 | `E − 3·ATR_i` | `E·1.20` | 168 |
| X3 | swing: `max(min(l[i−71..i]) − 0.25·ATR_i, 0.85·E)` | `E·1.10` | 72 |
| X4 | swing as X3 | `E·1.20` | 168 |
| X5 | none | none | 24 (exit at `c_{i+24}`) |
| X6 | none | none | 72 (exit at `c_{i+72}`) |

Short: stop `E + 2·ATR_i` (X1) / `E + 3·ATR_i` (X2), swing `min(max(h[i−71..i]) + 0.25·ATR_i, 1.15·E)`, take `E·0.90 / E·0.80`. Bars checked
`j = i+1 .. i+cap`; if no stop/take, exit at `c_{i+cap}` (time).

**Segment end before exit:** if the segment end type is `closed` and the trade has not exited by row b, it exits at
`c_b·(1 − 0.02·dir)` at bar b, reason `delist` (2% adverse penalty on top of normal costs). If the end type is
`end_of_data`, the trade is not recorded and the variant's simulation on that segment ends. A stop/take exit on or
before row b is always recorded.

Returns: `gross = dir·(exit/E − 1)`; `fund = dir·Σ funding_rate` over the symbol's funding rows with
`ms[i+1] < fms < exitTime` (strict both sides, ascending time; missing funding rows simply contribute nothing);
`net_c = gross − 2c − fund` for c ∈ {0.0015 (primary), 0.0005, 0}.

**Variants:** 2 dir × 65 triggers × 6 exits = **780**. Id `<L|S>_<trigger>_<exit>`, e.g. `L_T1R2a_X3`. Canonical order:
dir (L, S) → trigger (4.3) → exit (X1..X6); canonical index 1..780. Pattern variants (T1–T16) = 744; baselines (T0) = 36.

## 6. Part 2 statistics

Per variant and cell (RA, HA, RB, HB; also R = RA∪RB and H = HA∪HB for reporting): n, mean_gross, mean_net_015,
mean_net_005, mean_net_0, win_rate (share net_015 > 0), pf (Σ positive / |Σ negative| net_015, null if no loss),
avg hold, number of `delist` exits and their mean net, number of symbols traded, share of Σnet_015 from the top-5 symbols.

- **Week clusters:** `w = floor((entry_ms − 345,600,000) / 604,800,000)` (weeks start Monday 00:00 UTC).
- **Clustered t (primary), `t_cl`:** the two-way (symbol and week) t of 3.6 with `x` = net_015 of each trade, week of
  `entry_ms`, symbol of the trade; `df = min(G_sym, G_wk) − 1`; one-sided `p = 1 − F_{t,df}(t_cl)`.
  `min(G_sym, G_wk) < 2` or V = 0 → t null, p = 1. Reported alongside, not used: the week-only t (`t_wk`, the version
  written before review), the symbol-only t and the plain trade-level t (sd with n−1).
- **Week block bootstrap** (for every variant in the holdout set, every cell): B = 2,000,
  `rng = mulberry32(20261211 + canonical index)`; draw `G_wk` weeks with replacement from the ascending list of weeks
  with trades; replicate mean = ΣS/Σn; 95% CI = sorted 0-based indices 49 and 1,949.
- **Eligible:** RA n ≥ 100, `G_wk` ≥ 20 and `G_sym` ≥ 10. Non-eligible variants enter BH with p = 1.
- **BH** q = 0.05 over all **m = 780** variants using RA clustered p (ties by canonical index).
- **Holdout set** = top-20 eligible by RA `t_cl` (> 0; ties by canonical index) ∪ all BH-significant.
- **PASS** (all at once): (a) BH-significant, RA mean_net_015 > 0; (b) HA: n ≥ 100, mean > 0, `t_cl >= 2`;
  (c) RB: n ≥ 50, mean > 0; HB: n ≥ 100, mean > 0, `t_cl >= 2`; (d) HA mean_net_015 > 0 after removing all trades of
  the 3 symbols with the largest Σnet_015 in HA.
  A T0 baseline that passes is reported as "range-only pass", not as a Wyckoff pattern.
- **Lenient tier** (reported, explicitly not a pass): RA `t_cl >= 2` (n ≥ 100), HA mean > 0 with `t_cl >= 1.5` (n ≥ 50),
  and HB mean > 0 (n ≥ 50).
- Also reported: number of variants with RA p < 0.05 uncorrected; results by liquidity bucket for holdout-set variants
  (`QV720_i = mean(qv[i−719..i])` at the signal bar: low < 200,000, mid [200,000, 2,000,000), high ≥ 2,000,000 USDT per
  hour; cells R and H) — thin coins may not be tradable at 0.15%.

## 7. Null control (circular shift of signals)

- R = **100** replicates (r = 1..100). Only half A is simulated (cells RA and HA).
- **One common shift per replicate** (changed at review, see the change log): `u_r = mulberry32(20261209 + r)()` (first
  draw); `s_r = 720 + floor(u_r · 2,161)`, so 720 ≤ s_r ≤ 2,880 rows (30 to 120 days). For every half-A segment,
  `M = b − a + 1` (M ≥ 3,600 always; smallest observed 3,618, so `s_r <= M − 720` always holds).
- Every pattern trigger array (T1–T16, both dirs) of every half-A segment is shifted with the same `s_r` inside `[a, b]`:
  `T'[i] = T[a + ((i − a − s_r) mod M + M) mod M]`; rows `< a` stay unused. Prices, ATR, exits, funding are not shifted.
  T0 baselines are not shifted and not part of null statistics. One offset for all segments of a replicate keeps the
  clustering within each coin, the correlation between triggers, **and** the fact that signals of different coins tend
  to occur in the same weeks (signals that co-occur in real time still co-occur after the shift, except across a
  segment's wrap point). Real signals keep their own market timing; shifted ones get another, random, timing.
- Shifted signal lists can be built without new arrays: the sorted positions `p` of a trigger in `[a, b]` map to
  `a + ((p − a + s_r) mod M)`, which is the original list rotated at one point.
- Statistics over the 744 pattern variants, for the real grid and each replicate:
  S1 = best RA `t_cl` among eligible; S2 = # eligible with RA `t_cl >= 2`; S3 = # with HA n ≥ 100 and `t_cl >= 2`;
  **S4 (primary)** = # eligible with RA `t_cl >= 2` AND HA n ≥ 100, `t_cl >= 2`; S5 = # BH-significant (BH over the
  replicate's own 780 p-values, baselines unshifted).
- Empirical p = `(1 + #{r : S_null_r >= S_real}) / 101`; reported with null min, median (mean of the 50th and 51st
  sorted), 95th (the 95th of 100 sorted ascending) and max.
- **"Beyond chance"** only if p(S4) ≤ 0.05 and real S4 > 0.

## 8. Precision table (does the signal precede the move?)

For each trigger × dir (130), each period (R, H; both halves pooled; also by half) and each (X, H) in
{0.10, 0.20, 0.30} × {72, 168}: all rows i in `[a, b − H]` with trigger = 1 (not only taken trades).
- **precision** = share of those rows that are qualifying in the trigger's direction (long → up type, short → down type;
  section 3.1, reference close `c_i`); also the share qualifying in the **opposite** direction.
- **expected_sym** = mean over the signal rows of `q_sym`, where `q_sym` (per symbol, period, type) = number of
  qualifying rows / number of rows in `[a, b − H]` over all the symbol's segments with `ms` in that period (the period of a
  signal row is that of `ms[i]`); **expected_dec** = the same with `q_dec` per symbol × period × ATRP decile (decile of
  each row as assigned in 3.3; counted over rows in `[a, b − H]` of that decile). A `q` with zero rows is null and the
  signal row is skipped for that expectation (count of skipped rows reported).
- `lift_sym = precision / expected_sym`, `lift_dec = precision / expected_dec`, and n of signal rows.
Descriptive only; it is not a pass criterion. A lift above 1 that disappears with `expected_dec` means the trigger
mostly picks volatile moments.

## 9. "Робочий патерн" for the owner

A Wyckoff variant (T1–T16) is called a working pattern only if: (1) PASS; (2) its RA `t_cl` is greater than the 95th of
the 100 null S1 values; (3) it beats the box-only baseline T0 with the same dir and exit (same box for boxed families;
T0R2 for T2, T3, T8, T9, T12) in mean_net_015 on both RA and HA. Even then it is only a candidate for a separate forward
paper plan on new days. No real money, no orders.

## 10. Builders, outputs, determinism, runtime

Two builders write `analysis/wyckoff/wy_A.js` and `analysis/wyckoff/wy_B.js` from this text only, without seeing each
other's code. Usage: `node analysis/wyckoff/wy_<X>.js exports/big/wyckoff analysis/wyckoff`. Large outputs go to
`exports/big/wyckoff/out/` (git-ignored).

| File | Content |
|---|---|
| `analysis/wyckoff/events_<X>.json` | meta (plan name, input hashes, universe list with segments and end types, halves, excluded symbols with reason, run time); per type: event counts per period/half, unmatched count, control pool sizes (min/median), base-rate tables (3.7) |
| `exports/big/wyckoff/out/events_<X>.csv.gz` | `type,symbol,seg,t0_ms,p_ms,e_ms,c0,gain,dd_before_hit,period,half,dec,regime,controls,controls_c2` (controls = `;`-joined ms) in (type, symbol, t0) order |
| `analysis/wyckoff/features_<X>.json` | 1,956 tests in test-index order: `{type, feature, n_events, G_sym, G_wk, auc, auc_ci, t, p, t_sym, t_wk, median_diff, bh, robust, auc_R, auc_H, auc_A, auc_B, auc_c2, t_c2}`; BH k; robust list; top-100 by abs(AUC − 0.5) with median-difference CIs |
| `analysis/wyckoff/results_<X>.json` | 780 variants in canonical order with stats per cell (section 6), eligible, bh, in_holdout_set, pass, lenient, working; summary (BH k, PASS, lenient, top-50 by RA `t_cl`, top-10 by RA win rate with their means, baseline table, liquidity table, bootstrap CIs); precision table (section 8) |
| `analysis/wyckoff/null_<X>.json` | 100 entries `{r, S1..S5, bh_k, best_id}`, real S1–S5, null min/median/95th/max, empirical p, verdict |
| `analysis/wyckoff/trades_<X>_top.csv.gz` | trades of the top-50 variants by RA `t_cl`, all cells: `id,symbol,seg,cell,signal_ms,entry_ms,entry,exit_ms,exit,reason,gross,fund,net_015,net_005,net_0` |

- Numbers in JSON: returns, shares, AUC and p rounded to 8 decimals; t and pf to 4; comparisons and verdicts use
  unrounded values.
- Determinism: only the seeds above; symbols in 1.1 order, segments in time order, rows ascending, sums in ascending
  order; no `Math.random`, no date-dependent logic except `meta.run_time`.
- Runtime targets per builder (one pass over ~650 symbols, ~14.7 M rows): load + features + triggers ≤ 20 min;
  Part 1 ≤ 30 min; Part 2 real grid ≤ 20 min; 100 null replicates ≤ 3 h. Recommended: per symbol precompute exit tables
  for each (dir, exit) once, run the real grid and all 100 shifted grids on that symbol, and accumulate per-variant
  per-week sums/counts in typed arrays (about 100 × 780 × ~361 weeks of RA + HA, a float64 sum and an int32 count each; ~0.34 GB), then free the symbol.
  The symbol and (symbol, week) parts of the two-way t need no large arrays: one symbol is processed at a time and its
  trades of one (grid, variant) arrive in ascending entry time, so per (grid, variant, cell) keep the running `S`, `n`
  of the current symbol and of the current (symbol, week), and when the week or the symbol changes add `S²`, `S·n`,
  `n²` to three accumulators (the expanded form of 3.6). Sizes checked at review: 14.57 M rows in 659 segments; half A
  is about half of that.

**Reconciliation:** A and B must agree on: the integrity counts of section 1; universe, segments, halves; per type the
full event list (symbol, t0, p, e) and all control picks of both control sets; every Part 1 test's n, G_sym, G_wk and
AUC (within 1e-9), auc_c2 (within 1e-9), BH k and robust list; per variant per cell n (exact), means (within 1e-9) and
`t_cl` (within 1e-7); BH k, holdout set, PASS, lenient and working lists; null S1–S5 (S1 within 1e-7);
top-50 trades by `(id, symbol, entry_ms, exit_ms)`. Every mismatch is traced and fixed per this text; an ambiguity is
recorded as a plan error. The results report (`RESULTS_WYCKOFF_UA.md`, Ukrainian, plain) is written only after A and B
agree.

## 11. What we report if nothing passes

Base rates (how often 10/20/30% moves happen, by group and volatility); the Part 1 table with the strongest features and
their AUCs, saying plainly whether any is robust; the top-20 trading variants by RA with all four cells; the lenient list
labelled "не пройшло"; real vs null (S1–S5); the precision table with both lifts; results at 0.05% and 0 cost. "Nothing
passed" is written as clearly as a pass would be.

## 12. Honest caveats (written in advance)

1. **Hindsight in Part 1 is reduced, not removed.** Events are defined by the future; only the forward test (Part 2) and
   the precision table answer "can it be traded".
2. **Volatility predicts big moves by itself.** Matching on ATRP decile removes that from Part 1 on purpose; base rates by
   decile show its size separately. Controls are "quiet afterwards" bars, so Part 1 compares "before a big move" with
   "before nothing".
3. **One move can appear in several types** (a 30% move is also a 10% and 20% move); types are not independent.
4. **Survivorship is partial.** Delisted coins are included, but the archive lacks some early (2020–2022) delistings and
   early history (e.g. BNTUSDT before 2023-08). The OI subset (80 symbols) contains only coins that still trade.
   The 180-day minimum is itself a look at the future: 19 crypto contracts delisted less than 180 days after listing
   (e.g. 1000BTTC, ANC, BTCST, LEND, COCOS, STRAX, TROY in the manifest's excluded list) are not in the data, and three
   short segments (NUUSDT's crypto period, the first AIAUSDT and PUMPUSDT listings) are dropped. Quick deaths are likely
   to end in falls, so this omission probably flatters long rules and understates short rules slightly; it is not
   corrected (the bars of those 19 contracts were not downloaded).
5. **Few coins in 2020–2023.** 245 universe symbols have a signal region starting before 2024 (134 listed before 2022),
   so research half A has roughly 120; the holdout has many more young coins. Coin halves are random, not balanced by age.
6. **Costs on thin alts may be worse than 0.15%** (spread, slippage); see the liquidity table.
7. **The first 30 days of each segment are excluded** (warm-up), so listing pumps and dumps are not tested.
8. **1h bars are not a footprint.** Delta = taker buy minus taker sell per hour (the same aggressor split ATAS uses, but
   aggregated); the volume profile (T11, W08) is an approximation from hourly bars.
9. **Variants and tests are strongly correlated.** BH assumes positive dependence; the null measures chance with the real
   correlation structure. Clustering by week handles same-week trades across coins; trades of one coin are also serially
   correlated, which week clustering only partly covers.
10. **Shifted nulls move whole triggers**, including their price conditions; they test whether the timing beats random
    timing within each coin, not whether the volume/delta part alone adds value (that is the T0 comparison in section 9).
11. **The 2024–2026 holdout is not unseen by the project** (earlier tests used it on BTC/ETH/SOL), but none of these rules
    on this universe has been computed.
12. **Moves into a delisting are partly missed by Part 1.** Events and controls need H full rows ahead inside the segment,
    so the last 72 or 168 hours of a `closed` segment have no events. Part 2 is not affected: open trades are force-closed
    at the last bar with the 2% penalty.
13. **Young coins enter OCC features late.** Because of the OCC warm-up (3.5), events in the first ~108 days of a
    segment have only the 33 numeric features; listing-season moves are under-represented in the 130 OCC tests.
14. **Mirror pairs.** Some long and short variants use the same signal array in opposite directions (T0; T4p/T4n;
    T5a/T5b), so their results are nearly opposite and are not independent evidence.

## Зміни після запису (до розрахунків)

Немає.

## Зміни після рецензії плану (до розрахунків)

Рецензія 03.12.2026, до будь-якого розрахунку ознак, подій, сигналів, угод чи прибутковості. Під час рецензії рахували
лише перевірку цілісності даних (кількість монет, відрізків, рядків, дірок, дублікатів; без жодної ознаки чи доходності).
Усі зміни нижче внесено в текст плану вище; тут — що і чому, простими словами.

1. **Точний склад монет.** Перевірка файлів дала: 649 монет, 659 відрізків історії, 14,57 млн годинних свічок,
   155 відрізків закінчуються зняттям/перервою, 504 доходять до кінця даних. Знятих з торгів — 145 (143 за статусом
   Binance + старі ANT і MDT, чиї тікери тепер належать акціям; вони тепер явно входять у групу «зняті»). Дані чисті:
   свічки впорядковані, без від'ємних цін, фондування без дублікатів, OI без нулів. Обидва виконавці мають отримати ці
   самі числа.
2. **Нумерація рядків** — номер рядка у файлі монети (щоб правило «одна угода за раз» однаково працювало на монетах із
   двома відрізками).
3. **Ділення на нуль і подібне** — результат «порожній» (ознака не рахується), а не нескінченність.
4. **OI на першому барі відрізка** — порожній (раніше не було сказано). **Фондування** береться лише всередині
   відрізка: для монет, повторно залистованих під тим самим тікером, не можна підмішувати фондування старої монети.
5. **Нахил обсягу (W05)** і **«третини» коридору (W09)** записано точною формулою, щоб два виконавці не розійшлися
   через округлення.
6. **Пастка «ще не можна порахувати = не спрацювало».** Патерни з 90-денною історією (прихована дельта, OI, фондування)
   у перші ~3,5 місяці відрізка дорівнюють 0 просто тому, що їх ще не можна порахувати. Великі рухи часто бувають у
   молодих монет, тож це штучно робило б ці патерни «рідшими перед рухами». Тепер ознака «чи спрацював патерн за 72 год»
   не рахується, поки від початку відрізка не минуло 2 600 годин (~108 днів); для OI — від початку даних OI.
7. **Похибка з урахуванням залежності між монетами.** Раніше в Частині 1 похибку рахували лише «по монетах», а в
   Частині 2 лише «по тижнях». Але під час загального ралі чи обвалу сотні монет рухаються разом, а одна монета дає
   багато схожих угод. Тепер в обох частинах похибка рахується одночасно по монетах і по тижнях, і береться найбільша
   (найобережніша) оцінка. Для відбору варіанта потрібні ще й угоди щонайменше на 10 монетах. Стара версія (лише по
   тижнях) показується поруч для порівняння, але рішень не приймає.
8. **Другий набір контрольних моментів.** Порівняння «перед великим рухом» з моментами «після яких було зовсім тихо»
   може показати різницю лише тому, що тиша зазвичай іде після тиші. Тому додано 5 «звичайних» контрольних моментів (після
   яких просто не було такого руху в цей бік). Ознака «стійка», лише якщо різниця в той самий бік проти обох наборів.
9. **Нульовий перебір («випадковість»).** Раніше кожна монета зсувалась на свою випадкову кількість днів, через що
   зникала одночасність сигналів різних монет, і випадковість виглядала б «спокійнішою», ніж реальність. Тепер у кожному
   з 100 переборів усі монети зсуваються на однакову випадкову кількість годин (30–120 днів).
10. **Частина 1 не впливає на Частину 2.** Записано прямо: результати «що було перед рухами» не можна використати, щоб
    вибрати чи змінити торгові правила; відбір — лише за правилами розділу 6.
11. **Шорт-умови патернів** (пружина/аптраст, кульмінація, пробій тощо) розписано явно: умови обсягу з лонгу
    зберігаються і для шорту.
12. **Таблиця влучності** — точно визначено, з якою «звичайною» частотою рухів порівнюється сигнал.
13. **Нові застереження:** 19 монет, знятих раніше ніж за 180 днів після лістингу, в даних немає (залишкове
    «упередження вижилих», ймовірно трохи прикрашає лонги); рухи в останні 3–7 днів перед зняттям не потрапляють у
    Частину 1; молоді монети потрапляють в ознаки патернів пізніше; деякі лонг- і шорт-варіанти — дзеркальні пари одного
    сигналу.

Кількість перевірок (1 956 у Частині 1, 780 варіантів у Частині 2), пороги патернів, виходи, комісія 0,15% за дію,
поділ на періоди і половини монет, зерна випадковості для контролів і половин — без змін.
