# CSI Cycle Zones: calculation spec

Written 2026-11-30 BEFORE the zones were computed on the ten coins. It mirrors `pine/CSI_Cycle_Zones.pine`
with default settings and is the only input for the independent re-calculation (the checker must not read
`csi_zones.js`, `cycle_study.js`, `cycle_zones.js` or any `results_*.json`).

Status of the evidence: the fixed thresholds and the "2 of N" rule were first looked at on BTC in the first
descriptive pass, so BTC is in-sample. The adaptive measure (window 1460, limits 95 / 5) and the 4th loading
condition were fixed here by reasoning, before any calculation, and were not adjusted afterwards. The ten coins
were not looked at before this text was written.

## Inputs

- `BTC`: `exports/btcusd_bitstamp_1d_20261126.csv` — column 0 date, column 4 close; header row is quoted, data rows are not.
- Ten coins: `exports/coins_binance_spot_1d_20261126.json.gz` — `{"ETH": {"symbol": ..., "rows": [[date, open, high, low, close, volume], ...]}, ...}`.
- For every asset **drop the last row** (unclosed day). Missing calendar days are not filled.

## Definitions (per asset, per row)

- Distances in **calendar days**; negative = before. `pct(a, b) = (a / b − 1) × 100`. Publish ratios and percents rounded to 2 decimals.
- `SMA(n)`: mean of the n closes ending at the row; undefined before n rows. `EMA(n)`: seeded with SMA(n) at row n−1, then `ema = close·k + prev·(1−k)`, `k = 2/(n+1)`.
- Tools: `mayer = close/SMA200`; `pi_top = SMA111/(2·SMA350)`; `to_2y = close/SMA730`; `to_200w = close/SMA1400`; `pi_bottom = EMA150/(0.745·SMA471)`.
- **Rank** of a tool at row i (window L = 1460): defined only when the tool is defined at all rows i−L … i;
  `rank = 100 × (number of j in 1..L with tool[i−j] ≤ tool[i]) / L`. `rank_mayer` uses `mayer`, `rank_2y` uses `to_2y`.
- Cycle extremes: the zigzag on closes (start "up", peak candidate row 0; top when close ≤ 0.5 × highest close, then
  bottom when close ≥ 2 × lowest close, alternating), exactly as in `CYCLE_STUDY_SPEC.md`.

### Conditions

Loading (accumulation), fixed: `to_2y < 1`; `to_200w < 1`; `mayer < 0.8`; `pi_bottom ≤ 1`. Adaptive: `rank_mayer ≤ 5`; `rank_2y ≤ 5`.
Unloading (distribution), fixed: `mayer ≥ 2.4`; `pi_top ≥ 1`; `to_2y ≥ 5`. Adaptive: `rank_mayer ≥ 95`; `rank_2y ≥ 95`.
An undefined tool or rank makes its condition false.

`n_fixed(side)`, `n_adaptive(side)` = number of true conditions.

### Variants (flag per row, per side)

- `FIX1`: n_fixed ≥ 1. `FIX2`: n_fixed ≥ 2. Both are **undefined** on rows where `mayer` is undefined.
- `AD1`: n_adaptive ≥ 1. `AD2`: n_adaptive ≥ 2. Both are **undefined** on rows where `rank_mayer` is undefined.
- `ANY` (what the indicator colours): FIX2 is true, or AD1 is true. Undefined where FIX2 is undefined.

The flag belongs to the day whose close produced it. (The indicator shows it from the next daily bar.)

### Outputs

**Per extreme** (side = unloading for tops, loading for bottoms): tool and rank values on the day; `n_fixed`, `n_adaptive`;
and for each variant: `defined` (flag defined on the day), `on_the_day`, `within_45d` (true on any row within 45 calendar
days either side), and for the earliest true row in that window: its distance in days and pct(its close, the extreme's close).

**Episodes** per side and variant: maximal runs of true rows; neighbouring runs are merged when
(first row index of the later run − last row index of the earlier run) ≤ 30. For each episode: first date, last date,
calendar length, close on the first day; the nearest extreme of the matching type measured from the first day (date,
distance of the first day, pct of the first-day close to the extreme's close); `hit` = some matching-type extreme has a
date in [first date − 45 days, last date + 45 days]; `after_180d_pct` / `after_365d_pct` = pct(close at the first row at
least 180 / 365 calendar days after the first day, close on the first day), undefined if no such row;
`worst_move_365d_pct` = over rows from the first day up to 365 calendar days later (inclusive), the lowest close (loading)
or the highest close (unloading) as pct of the first-day close.

**Share of days**: true rows / rows where the variant is defined × 100, per side and variant.

**All-days reference**: over all rows that have a row at least 365 calendar days later, the median of
pct(that later close, close) — the "typical year" of the asset, to put the episode numbers in context.
Median of an even count = mean of the two middle values.

**Last day**: date, close, tools, ranks, `n_fixed` and `n_adaptive` for both sides.
