# Independent validation of the hedge / funding-carry backtest (S1, K1, K2)

Date: 2026-12-01. Validator code: `validation/hedge_validator.js` (own implementation, no imports from `analysis/`). Raw output: `validation/results_validator.json`.
Author's code: `analysis/hedge_carry_backtest.js`. Author's numbers: `analysis/results_hedge_carry.json`.

## Verdicts

| Claim | Verdict |
|---|---|
| K1 beats S1 on BTC in the whole period and in both halves | **PASS** (reproduced; survives every stress; no calculation defect found). Condition: the short is carried with spot as collateral or with a separate margin of about 50% of its size. The whole edge is funding income, see "Most serious weakness". |
| K2 on BTC is positive in both halves with max drawdown under 10% | **PASS** on the stated mechanics (equity marked at 4h opens; same at 1h closes). Condition: same as above. With a 25% margin the 2021-07-26 price spike on the perpetual would have exceeded the margin (last-price basis), which would have been a loss of well over 10%; with a 50% margin it left between 1% and 12% of margin depending on rebalancing timing. |

Procedure followed: my numbers were produced first (first run of the validator), then the author's JSON was opened. I also re-ran the author's script into a scratch file: its output is identical to the stored `results_hedge_carry.json`.

## 1. My numbers vs the author's (BTC)

Evaluation: first holding interval starts 2020-04-05 20:00 UTC, last ends 2026-11-30 20:00 UTC (6.653 years). Halves split at 2023-08-03 20:00. CAGR and max drawdown in %, position changes per year.

| Strategy | Period | CAGR mine | CAGR author | diff | MaxDD mine | MaxDD author | diff | Changes/yr mine | author |
|---|---|---|---|---|---|---|---|---|---|
| S1 | whole | 33.55 | 33.5 | 0.05 | -45.50 | -45.5 | 0.00 | 79.4 | 80 |
| S1 | half 1 | 53.47 | 53.4 | 0.07 | -45.50 | -45.5 | 0.00 | 74.3 | 75 |
| S1 | half 2 | 16.21 | 16.2 | 0.01 | -31.41 | -31.4 | 0.01 | 84.5 | 85 |
| K1 | whole | 38.82 | 38.8 | 0.02 | -41.56 | -41.6 | 0.04 | 79.4 | 80 |
| K1 | half 1 | 60.56 | 60.4 | 0.16 | -41.56 | -41.6 | 0.04 | 74.3 | 75 |
| K1 | half 2 | 20.02 | 20.0 | 0.02 | -30.01 | -30.0 | 0.01 | 84.5 | 85 |
| K2 | whole | 11.69 | 11.7 | 0.01 | -1.99 | -2.0 | 0.01 | 0 | 0 |
| K2 | half 1 | 16.15 | 16.1 | 0.05 | -1.99 | -2.0 | 0.01 | 0 | 0 |
| K2 | half 2 | 7.41 | 7.3 | 0.11 | -0.43 | -0.4 | 0.03 | 0 | 0 |
| S0 (buy and hold, reference) | whole | 38.04 | 38.0 | 0.04 | -77.05 | -77.0 | 0.05 | 0 | 0 |

Total return, whole period: S1 585.2% (author 585.2%), K1 786.5% (785.4%), K2 108.7% (108.7%).

Sum of funding rates over the evaluation period: **74.30%** (7,290 payments) vs author 74.3%.

Other assets, K2, whole period:

| Asset | CAGR mine | author | MaxDD mine | author | Funding sum mine | author |
|---|---|---|---|---|---|---|
| ETH | 13.29 | 13.3 | -2.51 | -2.5 | 81.86 | 81.9 |
| SOL | -2.44 | -2.5 | -47.40 | -48.3 | -7.67 | -7.6 |

BTC K2 per calendar year, return %:

| Year | mine | author |
|---|---|---|
| 2020 (from 5 Apr) | 11.83 | 11.8 |
| 2021 | 35.82 | 35.9 |
| 2022 | 4.25 | 4.3 |
| 2023 | 7.94 | 7.9 |
| 2024 | 12.78 | 12.8 |
| 2025 | 5.27 | 5.3 |
| 2026 (to 30 Nov) | 3.16 | 3.2 |

Every number is inside the tolerance (1 point CAGR, 1.5 points drawdown). The explained differences:

- K2 half 2 (7.41 vs 7.3) and K1 half 1 (60.56 vs 60.4): the author restarts each half from cash and charges the entry cost again, and puts the split 4 hours later; I cut one continuous equity curve.
- SOL K2 drawdown (-47.40 vs -48.3): the funding file has timestamps a few milliseconds after the hour. I snap them to the minute, the author does not. When I switch the snapping off I get -48.29, the author's number.

## 2. Defects looked for in `analysis/hedge_carry_backtest.js`

No defect that changes a verdict was found. Checked and clean:

- **Signal lookahead.** `E.donchian` uses `maxPrev/minPrev` over `k < i` only. `E.supertrend` updates bands with `close[i-1]` and decides on `close[i]`. The daily rule is mapped with `t.slice(11,16) === '20:00' ? dayOf[i] : dayOf[i] - 1`, so an unfinished day is never used. My independently written rules give the same exposure series (identical change counts and returns).
- **Execution timing.** `rs(t) = so[t+2]/so[t+1] - 1` with exposure `e[t]`: decision at close of t, held open t+1 to open t+2. Correct.
- **Funding sign.** `ret: rs(t) - h*rp(t) + h*fIn[t]`: the short receives positive funding and pays negative. Correct.
- **Funding window.** `fIn[t]` sums payments in `(ms[t+1], ms[t+2]]`. The payment of 2026-12-01 00:00 is not used in returns.
- **Spot and perpetual alignment.** Bars are joined on the same 4h bucket (`pm.has(S[i][0])`). The perpetual has no missing hours; spot has 16 incomplete 4h bars in the period and no missing 4h bar.
- **Costs.** S1: `|e[t] - prev|` with `prev = 0` at start (entry is charged). K1: `|h - prev|` plus 0.15% initial. K2: 0.3% initial. No double counting, nothing omitted relative to the plan.

Minor inaccuracies, none material:

1. **Millisecond jitter in funding stamps** (line 39, `F[fi][0] <= ms[t+1]`). 3,348 of 7,291 BTC payments are stamped 1 to 10 ms after the hour. Those are credited to the position opened at that very instant, the others to the position held before it. Effect on K1: 38.79% (author's handling) vs 38.82% (snapped), so it works slightly against K1. Crediting every payment to the new position gives 38.81%.
2. **Reported funding sum** (line 47, `if (m < from) continue`) includes one payment before the first holding interval and the one of 2026-12-01 00:00. Changes nothing at one decimal.
3. **Years** (line 22, `ms[last] - ms[first]`) is 8 hours shorter than the real holding span. Effect below 0.01 point.
4. **Spot outages.** In 5 bars of the period the first spot hour is missing, so the spot "open" is one hour later than the perpetual open (2020-06-28 04:00, 2020-12-21 16:00, 2021-02-11 04:00, 2021-08-13 04:00, 2021-09-29 08:00). This creates a one-bar false gap that reverses in the next bar. The simulation also assumes spot could be traded during outages.
5. **Funding is applied to the short size at entry**, not at the price of the funding moment. Second-order.

Simplifications stated in the plan that I tested with a second engine (real unit holdings, trades only at signal changes or when the short drifts 20% from target, 0.15% on every traded amount on either leg):

| BTC | CAGR whole | MaxDD | CAGR half 1 | CAGR half 2 |
|---|---|---|---|---|
| S1 | 33.52 | -45.61 | 53.41 | 16.20 |
| K1 as claimed (spot 100%, no margin) | 38.06 | -41.99 | 59.60 | 19.43 |
| K2 as claimed | 11.71 | -1.92 | 16.21 | 7.38 |

K1 loses 0.8 point because keeping spot at 100% of the account means selling a little spot at each signal change to cover the short's result; the author's formula does this for free every 4 hours. K1 still beats S1 by 4.5 points (6.2 and 3.2 in the halves). K2 is unchanged.

## 3. Stress checks (BTC, my code, author's mechanics)

| Case | S1 CAGR / MaxDD | K1 CAGR / MaxDD | K1 minus S1: whole, half 1, half 2 |
|---|---|---|---|
| Base | 33.55 / -45.50 | 38.82 / -41.56 | +5.27, +7.09, +3.81 |
| (a) One bar later (hold t+2 to t+3) | 29.27 / -52.43 | 34.32 / -47.73 | +5.06, +6.65, +3.74 |
| (b) Cost 0.30% | 27.83 / -49.80 | 32.84 / -44.65 | +5.01, +6.71, +3.64 |
| (a) and (b) together | 23.74 / -56.18 | 28.54 / -51.82 | +4.80, +6.29, +3.58 |

K1 stays ahead of S1 in the whole period and both halves in every case, and its drawdown stays smaller. The reason is structural: both pay the same trading costs and take the same price exposure, K1 only adds funding on the hedged part. Delay and cost hurt both equally (each loses about 4 to 6 points of CAGR).

| K2 case | CAGR whole | MaxDD | CAGR half 1 | CAGR half 2 |
|---|---|---|---|---|
| Base | 11.69 | -1.99 | 16.15 | 7.41 |
| (c) Funding receipts reduced by 25% (payments made by the short unchanged) | 8.41 | -1.99 | 11.52 | 5.38 |
| All funding scaled by 0.75 | 8.62 | -1.99 | 11.82 | 5.51 |
| Cost 0.30% (0.6% entry) | 11.64 | -1.99 | 16.04 | 7.41 |

K2 remains positive in both halves with drawdown under 2%.

## 4. What the simulation ignores, with numbers

### Margin for the short

The simulation puts 100% of the money in spot and still holds a short of up to 100%. The short then has no margin of its own. This works only if the exchange accepts the spot coins as collateral for the short (I could not check exchange rules offline). Otherwise part of the money must sit as margin and earns nothing. With a fraction of the hedged money kept as margin (units engine, rebalance on 20% drift):

| BTC | CAGR whole | MaxDD | half 1 | half 2 | Lowest margin inside a bar (last price) |
|---|---|---|---|---|---|
| K2, no margin (claim) | 11.71 | -1.92 | 16.21 | 7.38 | not defined |
| K2, margin 25% of the short | 9.15 | -1.53 | 12.61 | 5.80 | **-23.5% on 2021-07-26: margin exhausted** |
| K2, margin 50% of the short | 7.61 | -1.39 | 10.57 | 4.73 | 12.3% |
| K2, margin 100% of the short | 5.68 | -1.01 | 7.88 | 3.53 | 27.2% |
| K1, margin 25% of the short | 37.61 | -42.18 | 58.93 | 19.14 | -1.4% on 2021-01-14: margin exhausted |
| K1, margin 50% of the short | 36.93 | -42.53 | 58.02 | 18.65 | 18.3% |
| K1, margin 100% of the short | 36.07 | -42.98 | 56.86 | 18.04 | 57.6% |
| S1 (for comparison) | 33.52 | -45.61 | 53.41 | 16.20 | none needed |

With a 50% margin K1 still beats S1 by 3.4 points (4.6 and 2.4 in the halves) and K2 earns 7.6% instead of 11.7%. The rows with "margin exhausted" keep running in my table; in reality the short would have been closed by the exchange at a loss.

The lowest-margin column depends on when the last rebalance happened. With a tighter 10% drift rule: K2 with 25% margin still goes to -16.0% on 2021-07-26; K2 with 50% margin goes down to 0.9% (price had already risen 9% since the last rebalance when the spike came), CAGR 7.17%; K1 with 25% margin stays at 4.5% or above (the signal was fully in the market on 2021-07-26, so K1 had no short that day). So even a 50% margin is not comfortably safe for K2 on a last-price basis.

### Price moves that matter for a short (BTC perpetual, 1h bars, evaluation period)

| Measure | Value | When |
|---|---|---|
| Largest 1h rise, close to close | +12.67% | 2021-01-29 08:00 |
| Largest 1h rise, previous close to high | **+31.12%** | 2021-07-26 01:00 (high 48,168.6; spot high the same hour 39,800.0) |
| Largest 24h rise, close to close | +23.40% | 2021-02-09 06:00 |
| Largest 24h rise, close to high | +42.09% | 2021-07-26 01:00 |
| Largest 7-day rise, close to high | +52.5% | 2021-07-26 |
| Largest 30-day rise, close to high | +131.6% | 2021-01-10 |

On 2021-07-26 the perpetual printed 21% above the highest spot price of the same hour. Marked at those last prices, K2 was 24% under water inside that hour, against -1.99% at hourly closes. These are last-traded prices; the exchange liquidates on its own mark price, which I cannot reconstruct from the local files, so whether a thinly margined short would really have been closed there is unknown. The next largest 1h moves (14.3%, 13.8%, 11.1%) had the perpetual within 0.9% to 3.6% of spot.

### Gap between perpetual and spot (perp/spot - 1 at 1h closes)

| Asset | Largest positive | Largest negative | Mean absolute |
|---|---|---|---|
| BTC | +2.10% (2021-02-11 03:00) | -1.86% (2023-03-24 11:00) | 0.049% |
| ETH | +1.39% (2021-02-11 03:00) | -2.52% (2023-03-24 11:00) | |
| SOL | +0.86% (2021-05-19 15:00) | **-23.91%** (2022-11-09 20:00) | |

Both BTC extremes sit next to spot outages on Binance (missing spot hours follow each of them). Next largest BTC gaps: +1.21% and -0.59%.

### Funding can turn against the short

- BTC: 1,005 of 7,290 payments were negative (14%). Worst 30 days of funding -0.36%, worst 90 days -0.39%. Longest stretch with a negative trailing 30-day sum: 85 days. K2's worst rolling 30 days -1.45%, worst 365 days +3.26%, longest time below a previous peak 136 days.
- SOL shows what the BTC sample does not contain: funding of -35.5% in November 2022 alone, K2 drawdown -47%, K2 CAGR -2.4% over 5.6 years. K1 on SOL is worse than S1 (36.7% vs 46.4% CAGR, drawdown -74% vs -61%). The BTC drawdown of 2% is a property of this sample, not of the method.

### Most serious weakness: the edge is an interest rate, and the comparison gives cash 0%

K1 minus S1 is almost exactly the funding collected on the hedged part: 25.4% of the 74.3% total (the hedge is on 54% of the time, and funding is lower when the signal is out: 5.7 to 8.3% a year on the hedged amount against 8.9 to 23.2% a year when not hedged). The price gap between spot and perpetual adds 0.6%.

| Period | Funding earned per year on the hedged amount | Yield on S1's idle cash that would erase K1's advantage |
|---|---|---|
| Whole | 7.0% | 7.2% |
| Half 1 | 8.3% | 8.5% |
| Half 2 | 5.7% | 5.9% |
| 2025 | 4.9% | |
| 2026 | 3.7% | |

S1 is simulated with its idle money (54% of the time on average) earning nothing. If that money earned 5% a year, S1 would make 37.2% (whole) and 19.4% (half 2) against K1's 38.8% and 20.0%; with a 50% margin on the short K1 (36.9%, 18.7%) would then be behind. The same applies to K2: 7.4% a year in half 2 (4.7% with a 50% margin), 5.3% in 2025 and 3.2% in 2026, for which the holder takes exchange risk and liquidation risk. I have no interest-rate series in the local data, so the 5% is an illustration, not a measured number.

### Not quantifiable from the data

- All assets on one exchange (spot coins and the futures account).
- Spot outages: 16 incomplete spot 4h bars in the period; during an outage the spot leg cannot be adjusted.
- Costs of moving money between spot and futures wallets, borrowing costs if the futures balance goes negative, collateral haircuts.
- Taxes.

## 5. What was run

- `node validation/hedge_validator.js --json validation/results_validator.json` (all tables above except the two below).
- Author's script re-run into a scratch file; `assets` section identical to the stored JSON.
- Two ad-hoc scripts using the validator's functions: S1 with a cash yield and break-even yields; intrahour mark of K2, funding stretches, top moves and gaps. They are not saved in the repository.

No existing file was modified and no network was used. Git: one read-only `git status` was run by mistake at the end; nothing was staged, committed or pushed.
