# План: «тренд + вхід по дельті» і великий перебір налаштувань (записано до розрахунків)

Дата: 03.12.2026. На момент запису жодного сигналу, угоди чи прибутковості за цими правилами ніхто не рахував.
До запису дивились лише на заголовки файлів, перші й останні дати, кількість рядків і пропуски в рядах (див. розділ 1).
Попередні провали, на які спирається план: `RESULTS_ORDERFLOW_PATTERNS_UA.md` (96 правил), `RESULTS_COMBINATIONS_UA.md`
(5 400 комбінацій), `RESULTS_ATAS_TOP15_UA.md` (55 варіантів), `RESULTS_CLUSTERS_UA.md` (80 варіантів). Механіка угод,
поправка BH і звірка двох виконавців — як у `PREREGISTRATION_ATAS_TOP15.md`, з відмінностями, записаними нижче.

## Навіщо

Ви попросили дві речі. Перше — перевірити ідею «тренд дає напрямок, дельта дає момент входу»: старший таймфрейм
(ваш сигнал E3 «CSI Signal», 200-денна середня, Supertrend 4H) каже, у який бік торгувати, а дельта, CVD і OI на 15m
або 1h кажуть, коли саме входити. Друге — справді перебрати тисячі комбінацій і налаштувань, бо є підозра, що ми
перевіряли мало й абияк.

Перебір тисяч варіантів для комп'ютера — це хвилини, а не тижні. Тут **6 536 варіантів на кожну монету**, а разом із
перевіркою на випадковість — понад 640 000 прогонів. Справжня небезпека великого перебору інша: серед тисяч варіантів
**завжди** знайдуться «гарні» просто випадково. Якщо кинути монету 6 500 разів по сто кидків, сотня серій виглядатиме
як «система». Тому в план вбудовано головний захист: той самий перебір повторюється 100 разів на «зіпсованих» сигналах
дельти (зсунутих у часі на випадкову кількість днів, тобто свідомо безглуздих). Якщо справжній перебір дає не більше
«знахідок», ніж зіпсований, — знахідки випадкові, хоч би якими гарними вони виглядали.

## Коротко

- **Напрямок (фільтр тренду), 6 варіантів:** без фільтра; E3 > 0; E3 ≥ 2/3; E3 = 1 (усі три частини «в ринку»);
  ціна вище 200-денної середньої; Supertrend 10/3 на 4H угору. Для шортів — дзеркально (E3 < 1, E3 ≤ 1/3, E3 = 0,
  нижче 200-денної, Supertrend униз). Лонги й шорти — окремі варіанти.
- **Момент входу, 40 налаштувань у 12 родинах:** сильна дельта свічки; аномальна дельта (z-оцінка); відкат проти тренду
  з дельтою за трендом (поглинання); дивергенція CVD (дві версії); нахил CVD; пробій CVD; OI росте на відкаті; OI падає
  на відкаті; сплеск обсягу з дельтою; виснаження після кількох свічок дельти проти тренду; і **база без дельти**
  (вхід просто тому, що тренд відкритий) — з нею порівнюється кожна дельта-родина.
- **Вихід, 7 варіантів:** стоп/тейк в ATR (1/1,5; 1/2; 1,5/3; 2/4, не довше 24 свічок), вихід за часом (8 або 24 свічки),
  і «тримати, доки тренд-фільтр не закриється» зі стопом 2 ATR (не довше 96 свічок).
- **Таймфрейми входу:** 15m і 1h (ваш горизонт — години). Разом: 2 × 2 × 1 634 = **6 536 варіантів**.
- **Дані:** Binance, безстрокові ф'ючерси BTC, ETH, SOL. Відбір — лише на BTC з 01.09.2020 по 31.12.2023. Перевірка —
  BTC з 01.01.2024 по 30.11.2026 (ці роки для відбору не використовуються), а також ETH і SOL. OI (відкритий інтерес)
  для ETH і SOL є лише з 01.12.2021 (раніше Binance його не публікує), тож OI-правила на ETH/SOL перевіряються з цієї
  дати; період перевірки 2024–2026 покритий повністю.
- **Комісія 0,15% за дію (0,30% за угоду) плюс фондування.** Довідково — 0,05% і 0.
- **Проходить (PASS)** лише варіант, що: значущий після поправки на 6 536 перевірок; у плюсі з t ≥ 2 на BTC 2024–2026;
  у плюсі на ETH і SOL 2024–2026 тим самим правилом без змін.
- **«Робочий патерн для вас»** — PASS, плюс його результат кращий за найкращий випадковий щонайменше у 95 зі 100 зіпсованих переборів,
  плюс він кращий за «вхід без дельти» з тим самим трендом і виходом (тобто дельта справді щось додає).
- **Частка виграшних угод** рахується для кожного варіанта, але сама по собі не критерій: вузький тейк і широкий стоп
  легко дають 70% виграшів і збиток у сумі.
- Рахують два незалежні виконавці (A і B), які не бачать коду один одного. Звіт — лише після того, як їхні результати
  збіглися.
- Якщо нічого не пройде, ми все одно покажемо найкращі варіанти з усіма числами і скажемо прямо, що вони не кращі
  за випадковість. Прибутку ніхто не обіцяє.

---

**Technical sections below are written in English so that two programmers who never talk produce identical trade lists.
Where this text is ambiguous, the ambiguity is recorded as a plan error, not silently resolved.**

All paths are relative to `research/csi/tradingview/`. Node v24, plain Node, no npm packages, no Python.

## 1. Data

| Item | File | Columns |
|---|---|---|
| Bars 15m, 1h | `exports/big/{btc,eth,sol}usdt_binance_perp_{15m,1h}_20261130.csv.gz` | `ms,open,high,low,close,volume,taker_buy_volume`; `ms` = bar **open** time UTC |
| Funding | `exports/big/{btc,eth,sol}usdt_binance_perp_funding_20261130.csv` | `ms,rate` (funding time, rate as a fraction) |
| BTC OI 5m | `exports/big/btcusdt_perp_metrics_5m_vision.csv` | `ms,open_interest,open_interest_value` |
| ETH/SOL OI 5m | `exports/big/{eth,sol}usdt_perp_metrics_5m_vision.csv` | same as BTC (built 2026-12-03 by the data agent) |

Observed before writing this plan (metadata only):
- BTC 15m: 253,465 rows, 2019-09-08 17:45 .. 2026-11-30 23:45; 1h: 63,367 rows. ETH 15m: 245,825 rows from 2019-11-27;
  1h: 61,457. SOL 15m: 217,796 rows from 2020-09-14; 1h: 54,449. No missing bars in any of the six files (every step
  is exactly 15 min / 1 h). The first BTC/ETH rows are listing-day placeholder prints; they are far before any period used.
- BTC OI: 656,870 rows, 2020-09-01 00:00 .. 2026-12-01 23:55, 156 gaps (634 missing 5m rows, largest 10.4 h on
  2024-02-16). ETH OI: 525,748 rows, SOL OI: 525,731 rows, both 2021-12-01 00:00 .. 2026-11-30 23:55 (the public archive
  has no ETH/SOL metrics before 2021-12-01); ETH 10 gaps / 140 rows, SOL 14 gaps / 157 rows; no gap of a day or more.
  `ms` = snapshot time (the archive's create_time), always on the 5-minute grid.
- **OI cleaning (fixed now, before any calculation; only `open_interest` is used, `open_interest_value` is ignored):**
  1. Rows with `open_interest <= 0` are dropped (bad prints: BTC 481, ETH 215, SOL 201 rows).
  2. Two windows of non-zero bad prints found by the pre-calculation integrity check (any 5-minute OI jump > 15%) are
     dropped, both ends inclusive: BTC `ms` 1621660500000 .. 1621661700000 (2021-05-22 05:15–05:35 UTC, a ramp from
     2,772 to 25,848 after a zero hole while the true level is ~28,000; 5 rows); ETH `ms` 1792061700000 .. 1792068300000
     (2026-10-15 10:55–12:45 UTC, ~1.9M prints interleaved with the true ~2.31M level; 21 non-zero rows). After this no
     5-minute jump > 15% remains in any file; the largest remaining moves (8–13%) are real liquidation days
     (2021-05-19, 2025-10-10 etc.) and are kept.
  3. BTC rows with `ms` > 1796083200000 (after 2026-12-01 00:00) are ignored. Dropped rows simply do not exist for the
     alignment rule in section 4 (the previous valid row is used if it is not stale).
- Each builder records path, bytes, SHA-256, rows and first/last `ms` of every input file in
  `results_<X>.json → meta.inputs`. Both builders must run on identical inputs (same hashes); if hashes differ, both rerun.
- **ETH/SOL OI coverage rule:** OI features on ETH/SOL are `null` before 2021-12-01 (plus warm-up), so F8/F9 have no
  ETH/SOL trades before about 2021-12. The ETH/SOL confirmation periods (holdout 2024-01-01 .. end) are fully covered,
  so F8/F9 are confirmed on ETH/SOL exactly like other families. ETH/SOL "full" numbers for F8/F9 cover only
  2021-12 .. end; the report states the first F8/F9 trade date per coin. No other change of rules for OI families.
- Funding `ms` values carry exchange jitter of up to 47 ms (e.g. 1600012800004). Each builder uses
  `fms = Math.round(ms / 60000) * 60000` for every funding row; all funding comparisons use `fms`. SOL has periods with
  2 h and 4 h funding intervals; every row is used as is.
- All parsing: `Number()` of the text field, float64. Rows in file order. The last row of each file is treated as complete.

## 2. Periods

Trades are assigned to a period by **entry time** (open time of the entry bar). The simulation of each variant on a
coin is one continuous pass from the coin's start to the end of data, so the one-open-trade rule carries across period
borders.

| Coin | Simulation start (first allowed entry time) | Periods reported |
|---|---|---|
| BTC | 2020-09-01 00:00 UTC (OI start) | research = [2020-09-01, 2024-01-01); holdout = [2024-01-01, end]; holdout years 2024, 2025, 2026 |
| ETH | 2020-09-01 00:00 UTC | full = [2020-09-01, end]; holdout = [2024-01-01, end]; years 2024, 2025, 2026 |
| SOL | 2021-05-01 00:00 UTC (≥ 200 days after listing, for SMA200) | full = [2021-05-01, end]; holdout = [2024-01-01, end]; years 2024, 2025, 2026 |

`end` = last row of the file (2026-11-30 23:45 for 15m, 23:00 for 1h). Year 2026 = [2026-01-01, end].

Exact boundaries (UTC epoch ms; a trade belongs to a period if `entry_ms` is in [from, to)):

| Boundary | ms |
|---|---|
| BTC/ETH simulation start 2020-09-01 00:00 | 1598918400000 |
| SOL simulation start 2021-05-01 00:00 | 1619827200000 |
| ETH/SOL OI start 2021-12-01 00:00 | 1638316800000 |
| research end = holdout start = 2024 start, 2024-01-01 00:00 | 1704067200000 |
| 2025-01-01 00:00 | 1735689600000 |
| 2026-01-01 00:00 | 1767225600000 |
| last 15m bar open 2026-11-30 23:45 / last 1h bar open 2026-11-30 23:00 | 1796082300000 / 1796079600000 |
| end of data (close of the last bar), used as the open upper bound of holdout and 2026 | 1796083200000 |

Row indices for reference (first row with `ms` >= boundary): BTC 15m 2020-09-01 → 34393, 2024-01-01 → 151225;
BTC 1h → 8599 and 37807. ETH 15m → 26753 / 143585; ETH 1h → 6689 / 35897. SOL 15m 2021-05-01 → 21956, 2024 → 115556;
SOL 1h → 5489 / 28889.
Nothing on ETH or SOL is used for selection. BTC holdout is not used for selection.

Warm-up: every feature is computed from the first row of the file; a feature whose window is not full (or contains a
`null`) is `null`, and a condition involving a `null` is false. Any reference to a row index < 0 makes the condition
false (e.g. `c[i-P]` with i < P). All windows are counted in **rows** of the entry
timeframe (there are no missing bars, so rows = time). For OI, rows whose OI value is `null` make the window `null`.

## 3. Higher-timeframe bars and gates (direction filter G)

### 3.1 Bars
- 4H bars are built from the coin's **1h file** (for both entry timeframes, so gates are identical on 15m and 1h):
  4H bar key = `floor(ms / 14,400,000) * 14,400,000` (aligned to 00:00 UTC). open = first 1h open, high = max, low = min,
  close = last 1h close. 4H bar close time = key + 4h.
- Daily bars: key = `floor(ms / 86,400,000) * 86,400,000`; built from the same 1h rows; close time = key + 24h.
- The first 4H and daily bar of each file are partial (the 1h files start at 17:00 BTC, 07:00 ETH and SOL). They are kept
  as built from the rows that exist and count as bar index 0 for Donchian, Supertrend and SMA200; every later bar is
  complete (no 1h row is missing). All HTF indicators run from that first bar, so path-dependent states are identical in
  both builders.
  (This equals the frozen rule's "days built from six 4-hour bars, complete at the close of the 20:00 bar".)

### 3.2 Components (each is 1 or 0 at the close of its own bar)
Definitions are those of `paper_signal/frozen_rule.json` and `analysis/swing_backtest.js`, applied to Binance perp bars:
- `D` = Donchian 20/10 on daily bars: state starts 0; for bar index `i >= 20`: if state 0 and `close[i] > max(high[i-20..i-1])` → 1;
  else if state 1 and `close[i] < min(low[i-10..i-1])` → 0. Bars `i < 20` keep state 0.
- `C` = Donchian 55/20 on 4H bars, same rule with 55 and 20.
- `S` = Supertrend on 4H bars, TradingView `ta.supertrend` with Wilder ATR(10), factor 3, exactly as `supertrend()` in
  `analysis/swing_backtest.js`: ATR as `atrWilder` (TR[0] = high−low; first ATR at index n−1 = mean of the first n TRs;
  then `(prev*(n-1) + TR)/n`); mid = (high+low)/2; basic upper/lower = mid ± 3·ATR; first bar with ATR sets final bands
  and state **down**; then `finalUpper = (basicUpper < prevFinalUpper || close[i-1] > prevFinalUpper) ? basicUpper : prevFinalUpper`,
  `finalLower = (basicLower > prevFinalLower || close[i-1] < prevFinalLower) ? basicLower : prevFinalLower`;
  if up: up = !(close[i] < finalLower) else up = close[i] > finalUpper. S = 1 if up else 0 (0 before ATR exists).
- `E3 = (D + S + C) / 3` ∈ {0, 1/3, 2/3, 1}. Compare with exact rationals (use the integer `D+S+C` ∈ {0,1,2,3}).
- `SMA200`: mean of the last 200 daily closes including the current day (`null` if fewer than 200 days).

### 3.3 Causal alignment
For an entry-timeframe bar `i` with open time `t_i` and close time `C_i = t_i + tf`, each component takes the state of
its **latest HTF bar whose close time ≤ C_i** (D and SMA200 from daily bars, S and C from 4H bars). If no such bar exists,
the component is 0 (D, S, C) or `null` (SMA200). That HTF bar is
therefore closed no later than the moment the entry bar `i+1` opens. Call this the gate state "at the close of bar i".

### 3.4 Gates (long / short)
Let `k = D+S+C`.

| Gate | Long open when | Short open when |
|---|---|---|
| G0 | always | always |
| G1 | k ≥ 1 (E3 > 0) | k ≤ 2 (E3 < 1) |
| G2 | k ≥ 2 (E3 ≥ 2/3) | k ≤ 1 (E3 ≤ 1/3) |
| G3 | k = 3 (E3 = 1) | k = 0 (E3 = 0) |
| G4 | daily close > SMA200 (strict) | daily close < SMA200 (strict); SMA200 `null` → closed both ways |
| G5 | S = 1 | S = 0 |

Note: E3 is a long-only system; its mirror (E3 = 0 etc.) is used as the short gate as instructed, not as a tested short
system.

## 4. Entry-timeframe features (per coin, per tf; arrays over all rows)

Rolling sums (meanV20, zDelta, slope, zOI) are recomputed for every row as a fresh left-to-right float64 sum over the
window, never by adding/subtracting a running window sum, so both builders get bit-identical values. Only CVD is a running
sum.

Notation for row `i`: `o,h,l,c,v,tb`; `delta[i] = 2*tb[i] - v[i]`; `dp[i] = v[i] > 0 ? delta[i]/v[i] : 0`.
- `CVD[i]` = running float64 sum of `delta` from the first row of the file, in row order (`CVD[0] = delta[0]`).
- `ATR[i]` = Wilder ATR(14) on the entry tf rows, same `atrWilder` as in 3.2.
- `meanV20[i]` = (sum of `v[i-20..i-1]` in ascending order) / 20.
- `zDelta_W[i]`: m = mean of `delta[i-W..i-1]`, sd = population sd (`sqrt(max(0, sumsq/W - m*m))`, sums in ascending
  order); `null` if `i < W` or sd = 0; else `(delta[i] - m)/sd`.
- `slope_L[i]` = (sum of `delta[i-L+1..i]`) / (sum of `v[i-L+1..i]`), sums in ascending order; `null` if the volume sum is 0.
- OI on entry rows: `oi[i]` = `open_interest` of the last **valid** OI row (after the cleaning of section 1) with
  `ms <= C_i`; `null` if no such row or if `C_i - ms > 1,800,000` (stale > 30 min). A row with `ms == C_i` is used
  (the snapshot taken at the bar close, as in `analysis/orderflow_patterns.js`). OI row at time T is the state at T.
- `oiChg_L[i] = oi[i]/oi[i-L] - 1` (`null` if either is `null`).
- `zOI_L[i]`: mean and population sd of `oiChg_L[i-200..i-1]` (all 200 non-null, else `null`); sd = 0 → `null`;
  `(oiChg_L[i] - m)/sd`.

## 5. Triggers (entry family F), decided at the close of bar `i` using rows ≤ i only

`dir` = +1 long, −1 short. A trigger is a 0/1 array per (setting, dir). Short = exact mirror (swap high/low, min/max,
inequality signs, sign of delta), as written.

| Family | Setting letters (first parameter outer, second inner) | Long condition at bar i | Short condition at bar i |
|---|---|---|---|
| F0a trend only, every bar | 1 setting | 1 (always) | 1 |
| F0b trend only, first bar of gate | 1 setting; only with gates G1–G5 | gate open at close of i AND closed at close of i−1 | same, short gate |
| F1 strong bar delta | θ ∈ {0.10, 0.20, 0.30} → a,b,c | `dp[i] >= θ` | `dp[i] <= -θ` |
| F2 delta z-score | W ∈ {50, 200} × z ∈ {1.5, 2.5} → a=(50,1.5) b=(50,2.5) c=(200,1.5) d=(200,2.5) | `zDelta_W[i] >= z` | `zDelta_W[i] <= -z` |
| F3 pullback with absorption | P ∈ {3, 6} × θ ∈ {0.05, 0.15} → a=(3,.05) b=(3,.15) c=(6,.05) d=(6,.15) | `c[i] < o[i]` AND `c[i] < c[i-P]` AND `dp[i] >= θ` | `c[i] > o[i]` AND `c[i] > c[i-P]` AND `dp[i] <= -θ` |
| F4 CVD divergence, rolling | L ∈ {10, 20, 50} → a,b,c | `l[i] < min(l[i-L..i-1])` AND `CVD[i] > min(CVD[i-L..i-1])` | `h[i] > max(h[i-L..i-1])` AND `CVD[i] < max(CVD[i-L..i-1])` |
| F5 CVD divergence, pivots | k ∈ {3, 5} → a,b | see below | see below |
| F6 CVD slope | L ∈ {12, 48} × θ ∈ {0.05, 0.10} → a=(12,.05) b=(12,.10) c=(48,.05) d=(48,.10) | `slope_L[i] >= θ` | `slope_L[i] <= -θ` |
| F7 CVD breakout | L ∈ {20, 50, 100} → a,b,c | `CVD[i] > max(CVD[i-L..i-1])` | `CVD[i] < min(CVD[i-L..i-1])` |
| F8 OI rising on pullback | L ∈ {4, 16} × z ∈ {1.0, 2.0} → a=(4,1) b=(4,2) c=(16,1) d=(16,2) | `c[i] < c[i-L]` AND `zOI_L[i] >= z` | `c[i] > c[i-L]` AND `zOI_L[i] >= z` |
| F9 OI falling on pullback | same 4 settings | `c[i] < c[i-L]` AND `zOI_L[i] <= -z` | `c[i] > c[i-L]` AND `zOI_L[i] <= -z` |
| F10 volume spike with delta | m ∈ {2, 3} × θ ∈ {0.05, 0.20} → a=(2,.05) b=(2,.20) c=(3,.05) d=(3,.20) | `v[i] >= m*meanV20[i]` AND `dp[i] >= θ` | `v[i] >= m*meanV20[i]` AND `dp[i] <= -θ` |
| F11 delta exhaustion | N ∈ {3, 5, 7} → a,b,c | `delta[k] < 0` for all k in [i−N, i−1] AND `delta[i] > 0` | `delta[k] > 0` for all k in [i−N, i−1] AND `delta[i] < 0` |

F5 (pivot divergence, k ∈ {3,5}): row p is a pivot low if `l[p] < l[q]` for every q in [p−k, p+k], q ≠ p (strict);
pivot high mirrored with `h` and `>`. A pivot at p is known at the close of bar `i = p + k`. Long trigger at i: p = i−k is a
pivot low, and q* = the largest q in [p−100, p−1] that is a pivot low exists, and `l[p] < l[q*]` AND `CVD[p] > CVD[q*]`.
Short trigger: p is a pivot high, q* = largest pivot high in [p−100, p−1], `h[p] > h[q*]` AND `CVD[p] < CVD[q*]`.
(Pivot status of q* uses its own k-window, which ends at q*+k ≤ p+k−1 < i, so it is causal.) A row p with p−k < 0 is not a
pivot; the search for q* is limited to q >= 0.

Settings were chosen from common practice before any calculation (delta% 10/20/30, z 1.5/2.5, lookbacks of a few bars
to ~1 day on 15m, volume ×2/×3, 3/5/7 bars) and are never changed after calculation.

Trigger counts: F0a 1, F0b 1, F1 3, F2 4, F3 4, F4 3, F5 2, F6 4, F7 3, F8 4, F9 4, F10 4, F11 3 = 40 settings
(38 delta/CVD/OI settings F1–F11 + 2 trend-only baselines).

The variant's signal at bar i = trigger[i] AND gate open at close of i (for G0: trigger only). For F0b the gate is part of
the trigger.

## 6. Trades and exits (X)

- Entry at `E = o[i+1]` (open of the bar after the signal bar). Entry time `t_{i+1}`. Signals are considered only if
  `t_{i+1} >=` the coin's simulation start.
- One open trade per variant per coin: a signal at bar i is taken only if `i >= exitBar` of the previous trade of this
  variant (the previous trade has exited at or before the close of bar i). Otherwise it is ignored (not queued).
- `ATR_i` = ATR of the signal bar. Stop/take distances use `ATR_i`. A signal with `ATR_i` = `null` is ignored for every
  exit (only affects warm-up rows far before any simulation start). A signal on the last row (no next bar) is ignored.
- Before the first trade of a variant on a coin there is no restriction (previous exitBar = −1).
- Exit bar `j` processing for stop/take exits (long; short mirrored): (1) if `o[j] <= stop` → exit at `o[j]`, reason sl;
  (2) else if `o[j] >= take` → exit at `o[j]`, reason tp; (3) else if `l[j] <= stop` → exit at `stop`, sl; (4) else if
  `h[j] >= take` → exit at `take`, tp. Stop is checked before take, so **same-bar stop+take = stop**.
- Exit time of any exit = close time of the exit bar `t_j + tf` (also for an exit at `o[j]`; this only matters for
  funding: a funding print exactly at `t_j` is charged, one at `t_j + tf` is not).

| Exit | Rule | Bars checked |
|---|---|---|
| X1 | stop E − 1.0·ATR, take E + 1.5·ATR | j = i+1 .. i+24; if none hit, exit at `c[i+24]` (time) |
| X2 | stop 1.0, take 2.0 ATR | same |
| X3 | stop 1.5, take 3.0 ATR | same |
| X4 | stop 2.0, take 4.0 ATR | same |
| X5 | time only | exit at `c[i+8]` |
| X6 | time only | exit at `c[i+24]` |
| X7 | gate close, stop E − 2.0·ATR (no take); only with gates G1–G5 | for j = i+1 .. i+96: stop steps (1) and (3); else if the variant's gate is closed at close of j → exit at `c[j]` (reason gate); else if j = i+96 → exit at `c[j]` (time) |

Bars: 24 bars = 6 h on 15m, 24 h on 1h; 8 bars = 2 h / 8 h; 96 bars = 24 h / 4 days.
If a trade's exit is not reached by the last row (stop/take/gate not hit and its time limit i+H lies beyond the last
row), the trade is not recorded and the variant's simulation on that coin ends. A trade whose stop/take/gate exit
happens on or before the last row is recorded even if i+H would lie beyond it.

Returns per trade, for cost `c` ∈ {0.0015, 0.0005, 0}:
- `gross = dir * (exitPrice / E - 1)`
- `fund = dir * Σ rate` over funding rows with `entryTime < fms < exitTime` (strict on both sides; `fms` = funding time
  rounded to the minute, section 1), on entry notional; sum in ascending time order
- `net_c = gross - 2c - fund`

## 7. The grid and its exact size

Gate × exit combinations allowed per (tf, dir):
- for triggers F0a and F1–F11 (39 settings): gates G0–G5 × exits X1–X6 = 36, plus gates G1–G5 × X7 = 5 → **41**;
- for F0b (1 setting): gates G1–G5 × exits X1–X7 → **35**.

**Variants per coin = 2 tf × 2 dir × (39 × 41 + 1 × 35) = 4 × (1,599 + 35) = 4 × 1,634 = 6,536.**
Of these, delta/CVD/OI variants (F1–F11) = 4 × 38 × 41 = 6,232; trend-only baselines = 4 × (41 + 35) = 304.
The same 6,536 rules are run on BTC, ETH and SOL (ETH/SOL only for confirmation).

Variant id: `<tf>_<L|S>_<gate>_<trigger>_<exit>`, e.g. `15m_L_G2_F3b_X4`, `1h_S_G4_F0a_X6`.
Canonical order (used for every list and every tie-break): tf (15m, 1h) → dir (L, S) → trigger (F0a, F0b, F1a, F1b, F1c,
F2a..F2d, F3a..F3d, F4a..F4c, F5a, F5b, F6a..F6d, F7a..F7c, F8a..F8d, F9a..F9d, F10a..F10d, F11a..F11c) → gate (G0..G5)
→ exit (X1..X7), skipping disallowed combinations. Canonical index 1..6,536.

## 8. Statistics

Per variant, per coin, per period: n, mean_gross, mean_net_015, mean_net_005, mean_net_0, sd (n−1), `t = mean/(sd/√n)`
on net_015, one-sided p (H1: mean > 0) = `1 − F_{t,n−1}(t)` via the regularized incomplete beta function (p may differ
between builders by ≤ 1e-6; BH k must match). n < 2 or sd = 0 → t = null, p = 1.
- **win_rate** = share of trades with `net_015 > 0`. **pf** = Σ positive net_015 / |Σ negative net_015| (null if no losses).
- Average hold in bars, trades per year.
- **Win rate is reported, not a criterion.** A tight take with a wide stop raises win rate while lowering the mean;
  the criterion is the mean net per trade after costs and funding.
- Caveat stated in every report: t treats trades as independent; variants overlap heavily, so they are not independent
  of each other (the null search in section 10 handles that).

## 9. Selection and verdict (fixed in advance)

1. **Eligible**: BTC research n ≥ 100. Non-eligible variants enter BH with p = 1 and are never selected.
2. **BH** (Benjamini–Hochberg), q = 0.05, over **all m = 6,536** variants, using BTC research p at 0.15%: sort p ascending
   (ties by canonical index), `k* = max{k : p_(k) <= 0.05·k/m}`; the first k* are BH-significant.
3. **Holdout set** = top-20 eligible variants by BTC research t (t > 0; ties by canonical index) ∪ all BH-significant.
   Holdout and ETH/SOL numbers are computed for every variant (needed for section 10), but verdicts are given only for
   this set, except the lenient tier.
4. **PASS** (all at once): (a) BH-significant and research mean_net_015 > 0; (b) BTC holdout n ≥ 50, mean_net_015 > 0,
   t ≥ 2; (c) ETH holdout n ≥ 30 and mean_net_015 > 0; (d) SOL holdout n ≥ 30 and mean_net_015 > 0.
5. **Lenient tier** (reported, explicitly **not** a pass; evaluated over all variants): BTC research n ≥ 100 and t ≥ 2;
   BTC holdout n ≥ 50, mean > 0, t ≥ 1.5; at least one of ETH/SOL holdout n ≥ 30 with mean > 0.
6. Also reported for scale: the number of variants with research p < 0.05 without correction, and the number expected
   by pure chance from the null search.

## 10. Null search control (the main protection against chance)

Question: does the real grid produce more "findings" than the identical grid with meaningless delta timing?

- Replicates r = 1..100 (R = 100). PRNG mulberry32 exactly:
  `function mulberry32(a){return function(){a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;}}`
  with seed `20261203 + r` (a fresh generator per replicate). First draw `u1` → 15m offset, second draw `u2` → 1h offset.
- The shift is done **inside the BTC simulation segment only**, so that the year of BTC history before OI exists
  (where F8/F9 are always 0) is never rotated into the tested years (that would make null OI variants artificially
  sparse and the null too easy to beat). Segment rows = [a, N−1], where a = index of the last row whose next row opens at
  or after 2020-09-01 00:00, i.e. a = (first row with `ms` >= 1598918400000) − 1: 15m a = 34,392, N = 253,465,
  M = N − a = 219,073; 1h a = 8,598, N = 63,367, M = 54,769.
- Offset for a tf with Dm = rows in 30 days (15m: 2,880; 1h: 720): `s = Dm + floor(u * (M - 2*Dm + 1))`, so
  s ∈ [Dm, M − Dm].
- Every raw trigger array of F1–F11 (both directions, computed over all rows exactly as in the real grid) is shifted:
  for i in [a, N−1], `T'[i] = T[a + ((i - a - s) mod M + M) mod M]`; for i < a, `T'[i] = 0` (never used, since signals
  need `t_{i+1}` >= simulation start). One offset per (replicate, tf) for all triggers, which keeps the correlation between
  triggers and the clustering of each trigger. Gates, prices, ATR, exits and funding are **not** shifted; F0a/F0b are not
  shifted. So the null keeps everything the trend filter gives and destroys only the alignment of delta/CVD/OI timing
  with price.
- Each replicate runs the full 6,536-variant grid on BTC (research and holdout) with identical mechanics, BH over its own
  6,536 p-values. ETH/SOL are not run in the null.
- Statistics per grid (real and each replicate), over the 6,232 trigger variants F1–F11:
  - S1 = best research t among eligible variants (−Infinity if none is eligible; reported as null);
  - S2 = number of eligible variants with research t ≥ 2;
  - S3 = number of variants with BTC holdout n ≥ 50 and t ≥ 2;
  - **S4 (primary)** = number of eligible variants with research t ≥ 2 AND BTC holdout n ≥ 50, t ≥ 2;
  - S5 = number of BH-significant trigger variants;
  - S6 = paired count from section 11 (pairs beating their baseline in mean on both parts).
- Empirical p for each statistic = `(1 + #{r : S_null_r >= S_real}) / (R + 1)` = `/ 101`. Reported with the null min /
  median (mean of the 50th and 51st values sorted ascending) / 95th percentile (the 95th of 100 values sorted ascending)
  / max.
- **Verdict on "anything beyond chance"**: yes only if p(S4) ≤ 0.05, i.e. at most 4 of the 100 null S4 values are
  >= the real S4. If the real S4 = 0 the answer is "no" regardless. Other statistics are secondary.
- What this null answers: whether the **timing of the F1–F11 triggers as a whole** beats the same triggers placed at
  random times inside the same trend gates, exits and costs. Some triggers contain price conditions as well as
  delta/CVD/OI (F3, F4, F5, F8, F9); the shift moves the whole trigger, so the null does not isolate the delta part.
  Whether delta adds value beyond "enter whenever the trend is on" is answered by the paired test in section 11.

## 11. Paired value of delta (does the delta entry beat "trend only"?)

- Cell = (tf, dir, gate, exit) with gate × exit as in section 7 for F0a: 4 × 41 = 164 cells. Baseline in each cell =
  F0a (enter on every bar while the gate is open, one trade at a time). Each of the 38 F1–F11 settings in the cell is
  compared with it: 6,232 pairs.
- Per pair, BTC research and BTC holdout: Δmean = mean_net_015(trigger) − mean_net_015(F0a); Δwin = win_rate difference.
  A pair is valid if the trigger and the baseline both have research n ≥ 100 and holdout n ≥ 50.
- Report: number of valid pairs with Δmean > 0 on both parts; with Δwin > 0 on both parts; the same per family F1..F11
  (as a share of its valid pairs); the same for E3 gates G1–G3 only (the owner's question); and the same counts in the
  100 null replicates (S6, F0a not shifted) with empirical p.
- Also report every F0a/F0b baseline itself (does the trend filter alone make money on 15m/1h after costs?).

## 12. Builders, outputs, determinism, runtime

Two builders A and B write their code from this text only, without seeing each other's code.

- `analysis/trend_delta/grid_<A|B>.js` — usage: `node analysis/trend_delta/grid_<X>.js exports/big analysis/trend_delta`.
- `analysis/trend_delta/results_<X>.json`:
  - `meta`: plan file name, inputs (path, bytes, SHA-256, rows, first/last ms), m = 6536, run time;
  - `variants`: array in canonical order, each `{idx, id, tf, dir, gate, family, trigger, params, exit, btc: {research:
    {n, mean_gross, mean_net_015, mean_net_005, mean_net_0, t, p, win_rate, pf, avg_hold_bars}, holdout: {same},
    years: {2024: {n, mean_net_015, t, win_rate}, 2025: …, 2026: …}}, eth: {full: {…}, holdout: {…}, years: {…}},
    sol: {same}, eligible, bh, in_holdout_set, pass, lenient}`;
  - `summary`: `bh_k`, counts at p < 0.05 uncorrected, holdout-set list with verdicts, PASS list, lenient list,
    top-50 by research t, top-10 by research win rate among eligible (with their means), F0a/F0b baseline table,
    paired-delta summary (section 11), null summary (section 10: real S1–S6, null distributions, empirical p, verdict).
- `analysis/trend_delta/null_<X>.json`: R = 100 entries, per replicate `{r, seed, s_15m, s_1h, S1..S6, bh_k, best_id}`.
- `analysis/trend_delta/trades_<X>_top.csv.gz`: trades of the top-50 variants by BTC research t (all coins, all periods):
  `id,coin,period,signal_ms,entry_ms,entry,exit_ms,exit,reason,gross,fund,net_015,net_005,net_0`.
- Numbers in JSON: returns, win rates and p rounded to 8 decimals, t and pf to 4; all comparisons and verdicts use
  unrounded values.
- Determinism: fixed seeds, canonical order everywhere, sums in ascending row order. No `Math.random`, no Date-dependent
  logic except `meta.run_time`.
- Runtime target: under 2 hours per builder for the real grid on three coins plus 100 null grids on BTC (about 640,000
  variant runs; each is a single walk over at most ~219,000 rows using precomputed exit tables).
- Precomputation (recommended): per coin and tf compute features once; build trigger bit arrays
  (`Uint8Array`, 38 × 2 + baselines) and gate arrays per (gate, dir); because exits X1–X6 depend only on (i, dir, exit),
  precompute per signal bar i the exit bar, exit price, gross and funding (funding via prefix sums + binary search) once;
  X7 additionally per gate. A variant then is a single walk over its signal indices with the `i >= exitBar` rule.
  The null only changes trigger arrays, so the exit tables are reused.

**Reconciliation:** A and B are compared per variant on every coin and period: n must be identical; means equal within
1e-9 absolute; BH k, holdout set, PASS and lenient lists identical; null S1–S6 identical (S1 within 1e-9). Top-50 trades are
compared by `(id, coin, entry_ms, exit_ms)`. Every mismatch is traced and fixed according to this text; if the text is
ambiguous, that is recorded as a plan error in the results report. The report is written only after A and B agree.

## 13. What would count as a working pattern for the owner

A variant is called **"робочий патерн"** only if it is a delta/CVD/OI variant (F1–F11) and all of the following hold
(a trend-only F0a/F0b variant that reaches PASS is reported separately as "trend-only pass", not as a delta pattern):
1. PASS (section 9.4);
2. its BTC research t is greater than the 95th percentile of the null best-of-grid t (S1, section 10), i.e. it beats the
   best chance finding in at least 95 of 100 meaningless grids (strictly greater than the 95th of the 100 null S1 values
   sorted ascending);
3. it beats its trend-only baseline F0a of the same cell in mean_net_015 on both BTC research and BTC holdout
   (section 11), so the delta entry adds something beyond the trend filter.

Even then it is a candidate for a separate forward paper-trading plan on new days only. No real money, no orders.
A higher win rate without a higher mean net after costs does not count.

## 14. What we report if nothing passes

The same tables with numbers, without softening: top-20 by research t with holdout, ETH and SOL results; the lenient
list labelled "не пройшло"; the real-vs-null table (S1–S6) saying plainly whether the real grid differs from chance;
the paired table (how often delta entry beat "trend only"); the trend-only baselines; the highest-win-rate variants with
their mean net, to show why win rate alone misleads; and results at 0.05% and 0 cost, to show how much the result
depends on fees. "Nothing passed" will be written as clearly as a pass would be.

## 15. Honest caveats (written in advance)

1. **Stops on 15m are small.** A 1 ATR stop on 15m is often around 0.3–0.6% of price, comparable to the 0.30% round-trip
   cost; X1/X2 on 15m start with a heavy handicap. This is kept because it is how such entries are traded.
2. **The holdout years are not "unseen" by the project.** 2024–2026 were part of earlier tests and E3 was itself chosen
   on history including them. What is new is that none of these 6,536 combinations has been computed.
3. **BTC, ETH and SOL move together**, so ETH/SOL confirmation is weaker than three independent markets.
4. **Variants are strongly correlated** (shared gates, exits, overlapping triggers). BH assumes positive dependence,
   which is plausible here; the null search measures chance directly with the real correlation structure.
5. **The null keeps the trend filter.** If trend-only baselines are profitable, null grids will be profitable too; the
   null tests whether delta timing adds anything, not whether the trend filter works.
6. **Short gates mirror a long-only system.** E3 = 0 means "all three trend parts are out", not a tested short signal.
7. **OI on ETH/SOL starts only on 2021-12-01**, so OI rules have about 5 years of ETH/SOL history instead of 6–7; the
   2024–2026 confirmation window is fully covered.
8. **The null shifts whole triggers**, including their price conditions; it tests entry timing beyond chance, not the
   delta component alone (section 10). The delta component is judged by the paired test against F0a (section 11).

## Зміни після запису (до розрахунків)

Немає.

## Зміни після рецензії плану (до розрахунків)

Рецензія 03.12.2026, до будь-якого розрахунку сигналів, угод чи прибутковості. Дивились лише на заголовки, дати, кількість
рядків, пропуски й аномальні значення у файлах даних. Розмір перебору не змінено: **6 536 варіантів на монету**.

1. **OI для ETH і SOL тепер є**, але лише з 01.12.2021 (архів Binance раніше їх не має). Правило «BTC only» прибрано:
   OI-правила підтверджуються на ETH/SOL так само, як інші, бо період перевірки 2024–2026 покритий повністю. «Повні»
   цифри ETH/SOL для F8/F9 починаються з грудня 2021, і це буде вказано у звіті (розділ 1).
2. **Чистка OI записана наперед:** нульові рядки відкидаються (як і було), плюс два вікна явно хибних ненульових значень,
   знайдені перевіркою «стрибок OI > 15% за 5 хвилин»: BTC 22.05.2021 05:15–05:35 і ETH 15.10.2026 10:55–12:45 (UTC).
   Після цього таких стрибків не лишилось; справжні різкі рухи OI у дні ліквідацій (8–13%) залишено. Рядки BTC після
   01.12.2026 00:00 ігноруються (розділ 1).
3. **Час фондування округлюється до хвилини**: у файлах є зсуви до 47 мс (наприклад, 1600012800004), через які строге
   порівняння «вхід < фондування < вихід» могло б дати різні результати у двох виконавців (розділи 1 і 6).
4. **Точні межі періодів у мілісекундах** і номери рядків додано таблицею (розділ 2).
5. **Перевірка на випадковість посилена: 100 «зіпсованих» переборів замість 20.** З 20 найменше можливе p = 0,048, а
   «95-й процентиль» — це просто 19-те з 20 значень, тобто дуже грубо. Тепер вердикт «краще за випадковість» означає:
   не більше 4 зі 100 зіпсованих переборів дали стільки ж «знахідок» або більше; «робочий патерн» має бути кращим за
   найкращий випадковий у 95 зі 100 (розділи 10 і 13).
6. **Зсув сигналів у перевірці на випадковість — лише всередині періоду симуляції BTC** (з 01.09.2020). Раніше зсув
   ішов по всьому файлу з 2019 року, і рік без OI (де F8/F9 завжди 0) потрапляв би в тестовані роки, роблячи «зіпсовані»
   OI-правила штучно рідкими і тому слабшими — справжній перебір виглядав би кращим, ніж він є (розділ 10).
7. **Чесно записано, що саме перевіряє ця перевірка:** вона зсуває весь сигнал, разом із ціновою умовою (F3, F4, F5,
   F8, F9), тож відповідає на питання «чи момент входу кращий за випадковий усередині тренду». Чи додає щось саме
   дельта, відповідає парне порівняння з «входом без дельти» (розділ 11). Додано застереження 8.
8. **«Робочий патерн» — лише правило з дельтою/CVD/OI (F1–F11).** Якщо PASS отримає правило «лише тренд» (F0a/F0b), воно
   буде показане окремо як «пройшов сам тренд», а не як патерн дельти (розділ 13).
9. **Прибрано неоднозначності, через які два виконавці могли б розійтися:** ковзні суми рахуються щоразу заново зліва
   направо (не «додати новий, відняти старий»); перші неповні 4H і денні свічки залишаються і рахуються як свічка 0;
   посилання на рядок до початку файлу робить умову хибною; півот біля початку файлу не рахується; рядок OI точно на
   закритті свічки використовується (як у `analysis/orderflow_patterns.js`), відкинуті рядки OI не існують для
   вирівнювання; сигнал без ATR або на останньому рядку ігнорується; угода, що закрилась по стопу/тейку/тренду до кінця
   даних, записується, навіть якщо її ліміт часу виходив би за кінець; час виходу по відкриттю свічки для фондування —
   закриття цієї свічки (розділи 2–6, 10).
10. **Перевірено без змін:** вирівнювання старшого таймфрейму (беруться лише свічки, закриті не пізніше закриття свічки
    сигналу; вхід — з наступної) не заглядає в майбутнє; CVD від першого рядка файлу (порівнюється лише всередині вікон);
    розрахунок 6 536 = 4 × (39 × 41 + 35) і 6 232 пар; відбір (BH по всіх 6 536, топ-20 за t, критерії PASS) зафіксований
    до розрахунку. Час роботи з 100 перевірками — орієнтовно до 2 годин на виконавця (розділ 12).
