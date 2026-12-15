# Short-timeframe test: reading notes for an independent re-calculation

The protocol is `../PREREGISTRATION_TV_SHORT.md` (Ukrainian). Where its text leaves a choice, the reference
calculation reads it as below. A checker implements the protocol plus these notes and must not read
`tv_backtest_short.py` or `results_short.json`.

## Data

- SQLite database (unpacked `research/csi/v1/data/csi.db.gz`), table `series(source, metric, asset, date, available_at, value)`.
  Binance rows: `source='binance_vision'`, assets `btcusdt` / `ethusdt`. DVOL: `source='deribit'`, `metric='dvol_close'`, assets `btc` / `eth`.
  Rows with NULL value are absent. A day without a row is "missing".
- **Open interest of exactly 0 is treated as missing** (3 BTC days, 1 ETH day; a data fault).
- Hourly CSV (gzip): columns `time` (`YYYY-MM-DDTHH:MMZ`, UTC bar open time), `open, high, low, close, volume`; drop the last row.
- Daily closes for the 200-day regime: BTC from the Bitstamp CSV (column 0 date, column 4 close, drop the last row);
  ETH from the coins JSON (`["ETH"]["rows"]`, element 0 date, element 4 close, drop the last row). The 200-day average is the mean of
  the last 200 rows as they are (missing calendar days are not filled); the regime of a day is undefined before 200 rows exist.
  "Day above the 200-day average" = close > average; "day below" = defined and not above.

## Timing

- A window names the bars on which a position is **held**. The position held on bar u is the decision taken at the close of bar u−1.
- Daily: position held on day E = target decided from data of day E−1. Gross return of day E = `O[E+1]/O[E] − 1` (`spot_open`). Funding of day E = `F(E)` (0 if missing).
  The 200-day benchmark on day E uses `spot_close` of E−1 and the mean of the 200 `spot_close` values ending at E−1.
- Hourly: gross return of bar u = `open[u+1]/open[u] − 1`; for the LAST bar of a window `close[u]/open[u] − 1`.
  A decision at the close of bar t (held on bar t+1) uses the daily values (200-day regime, A1 rank) of the day **before the UTC day of bar t+1**.
  Funding of bar u = `F(UTC day of bar u) / 24` (0 if missing; not applied at all in the extra window).
- Rule state machines run from the first bar of the file; evaluation starts flat (previous position 0) at the first bar of the window.

## Accounting

- Bar factor = `(1 − fee × |pos − prev_pos|) × (1 + pos × (r − funding))`; equity = running product starting from 1. Benchmarks use funding 0.
- Total = last equity − 1. Days in the window = held bars / 24 (hourly) or held days (daily). Annual = `(1 + total)^(365/days) − 1`.
- Max drawdown: minimum of `equity / running maximum − 1`, the running maximum including the starting 1.
- Ratio = annual / |max drawdown| (undefined when the drawdown is 0).
- Entries: bars where the position is non-zero and the previous position was 0 or of the opposite sign (the first bar counts if non-zero).
- Halves: the first floor(N/2) held bars and the remaining bars, each accounted separately from a flat start.

## Rules: details

- `R(x, D)`: needs `x(D)` and at least 180 earlier available values; uses the 180 most recent earlier ones; undefined if the oldest of them is
  more than 270 calendar days before D. `R` = count(value ≤ x(D)) / 180.
- A1/A2/A5 three-day values need all three calendar days D−2, D−1, D present. A6/A7 need both OI values and both closes present;
  A6/A8 hold: target +1 on decision days T, T+1, T+2 for a trigger day T (held on T+1, T+2, T+3). A7/A9 with equal closes → 0.
- Comparisons with an undefined value (not enough bars for HH, LL, VA, EMA, q, or an undefined rank) are false.
- B2: `TR` is undefined on bar 0 (no previous close); `ATR[t]` is the mean of `TR[t−23..t]` and is first defined at bar 24;
  `q[t]` is first defined at bar 744 and needs all 720 earlier `v`; squeeze on bar t looks at `q[t−1]`.
- State machines (B1, B2, B3, C1), at each close: flat → enter long if the long signal, else short if the short signal.
  In a long: age += 1; if the short signal → short with age 0; else (B3 only) if the long signal → age 0; else if the exit condition
  or age ≥ limit → flat. Shorts mirrored. Limits: B1/C1 48, B2 72, B3 24 (B3 has no price exit).
- C1 gate: long signals need rank < 0.90, short signals need rank > 0.10, both need a defined rank. Exits are not gated.
- B4/B5/C2 use hourly EMA(50) and EMA(200), each seeded with the simple mean of its first n closes.
- Walk-forward: period starts are 1 January and 1 July (part A) or the first hour of 1 January / April / July / October (parts B+C).
  For a period starting at held bar s, each rule is accounted on held bars [0, s) from a flat start at fee 0.15% with funding; eligible rules
  have at least 5 entries there and a ratio > 0; the highest ratio wins, on a tie the earlier rule in the order A1…A9 or B1…B5, C1, C2.
  The composite holds the chosen rule's positions inside the period and 0 if none is eligible. The composite and both benchmarks are then
  accounted from the first selection period to the end of the window (from a flat start), at both fees.
  First selection period: part A BTC 2023-01-01, part A ETH 2023-07-01, parts B+C 2024-07-01 00:00.
- Placebo (BTC only, fee 0.15%): 1000 circular shifts of the held-position array by k bars, k uniform integer in [0.1·N, 0.9·N];
  p = (1 + number of shifts whose ratio is defined and ≥ the actual ratio) / 1001; undefined when the actual ratio is undefined.
  The random numbers differ between implementations, so p agrees only approximately.
