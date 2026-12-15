# Cycle study: calculation spec (for an independent re-calculation)

This text is the only input an independent checker gets. It defines every number published in
`RESULTS_CYCLE_UA.md` part 1. The checker writes its own program from this text and must not read
`cycle_study.js`, `cycle_zones.js` or any `results_*.json`.

## Input

`exports/btcusd_bitstamp_1d_20261126.csv` — daily bars, BITSTAMP:BTCUSD. The header row has quoted names
(names may contain commas inside quotes). Data rows contain no quotes. Columns are addressed by 0-based index:
0 = date (`YYYY-MM-DD`), 4 = close. **Drop the last data row** (the unclosed bar of the collection day).
Some calendar days are missing; rows are used as they are (no filling).

## Definitions

- **Distance in days** = calendar-day difference between two dates (not row difference). Negative = before the extreme.
- **pct(a, b)** = (a / b − 1) × 100.
- Publish ratios and percents rounded to 2 decimals.
- **SMA(n)** at row i = mean of the n closes ending at row i; undefined before n rows exist.
- **EMA(n)**: first value at row n−1 = SMA(n) there; then `ema = close × k + ema_prev × (1 − k)`, k = 2 / (n + 1).

### Cycle extremes (zigzag on closes)

Start in direction "up" with candidate peak = row 0. For each next row i:

- direction up: if close[i] > close[peak] → peak = i; else if close[i] ≤ 0.5 × close[peak] → record a **top** at `peak`
  (confirmed at row i), switch to "down", candidate trough = i.
- direction down: if close[i] < close[trough] → trough = i; else if close[i] ≥ 2 × close[trough] → record a **bottom**
  at `trough` (confirmed at row i), switch to "up", candidate peak = i.

### Open tools (per row)

- `mayer` = close / SMA(200)
- `pi_ratio` = SMA(111) / (2 × SMA(350))
- `to_2y` = close / SMA(730)
- `to_200w` = close / SMA(1400)
- `pi_bottom` = EMA(150) / (0.745 × SMA(471))

Each is undefined until its longest average exists.

### Nearest extreme

The extreme with the smallest absolute calendar-day distance; on a tie, the earlier extreme.

### Closed marks

Candidate columns: index ≥ 6 whose name starts with one of `Opportunity`, `Pi Pi`, `div`, `GLOBAL`, `Pifagor_ALTS`,
`Trader 01`, `bottomline`, `Trap line` **and** ends with `[shapes]`, `[alertcondition]` or `[bg_colorer]`.

A cell is **on** when it is non-empty and its numeric value is not 0. Exception: in a `[bg_colorer]` column whose
non-empty cells all hold the same single value 0, every non-empty cell is on.

An **onset** is a row that is on while the previous row is not on (row 0 counts if it is on).
Columns with 0 onsets are ignored. Columns with more than 30 onsets are "not rare" (only the onset count is reported).
Columns with 1–30 onsets are **rare marks**.

For each rare mark and each onset: date, close, nearest extreme (type and date), distance in days, pct(close at onset,
close at that extreme). An onset is **near** when |distance| ≤ 45. Per column: number of onsets, near a top, near a
bottom, far (all others).

**Coverage of an extreme**: for every rare-mark column, the onset with the smallest |distance| to this extreme among
onsets with |distance| ≤ 45 (if any); report column, distance and pct(close at onset, close at the extreme).
Here attribution is NOT by nearest extreme: one onset can appear under several extremes.

### Closed lines

For a line column j and an extreme: `close / line value` on the day of the extreme (undefined when the cell is empty or 0).
Line columns: 9, 13 (Opportunity), 108, 110 (ALTS), 117–121 (Trader 01), 122–124 (bottomline), 125 (Trap line).

### Open conditions and episodes

Top conditions: `mayer ≥ 2.4`; `pi_ratio ≥ 1`; `to_2y ≥ 5`.
Bottom conditions: `to_2y < 1`; `to_200w < 1`; `mayer < 0.8`; `pi_bottom ≤ 1`.
A condition is undefined where its tool is undefined.

**Runs** are maximal stretches of consecutive rows where the condition is true. Two neighbouring runs are merged into
one **episode** when (first row index of the later run − last row index of the earlier run) ≤ 30. For each episode:
first date, last date, calendar length (last − first + 1), close on the first day, nearest extreme of the matching
type (top for top conditions, bottom for bottom conditions) measured from the first day, distance in days of the
first day from it, pct(close on first day, close at that extreme), and whether that extreme's row lies inside the episode.

**Open coverage of an extreme** (top conditions for tops, bottom conditions for bottoms): for each condition that is
defined on the day of the extreme: true on the day?; true on any row within 45 calendar days either side?; and the
earliest such row in that window (date, distance, pct of its close to the extreme's close).

### Run-up readings

For extreme number k (k ≥ 1; for k = 0 start at row 0) take rows from the previous extreme's row to this extreme's row,
both inclusive. For a top: the highest defined value of each tool in that range; for a bottom: the lowest. Report the
value, its date, days before the extreme, pct(close on that date, close at the extreme) and the tool's value on the
extreme's own day. On equal values the earliest row wins.

### Forward change after an onset

`after_90d` / `after_365d` = pct(close at the first row whose date is at least 90 / 365 calendar days after the onset,
close at the onset); undefined when no such row exists.
