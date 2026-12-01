# Independent validation of rule P2 (altcoin basket, own Donchian 20/10 per coin)

Date: 2026-12-01. Validator: independent agent, no shared code with the author.
Claim tested: part C of `PREREGISTRATION_SPEC_PORTFOLIO.md`, rule P2, period 2018-01-01 .. 2026-11-30.

## Verdict: PASS, with three serious caveats

The claim as written is reproduced and survives every stress that was asked for:

- P2's maximum drawdown is smaller than EW's (-57.5% against -96.2%).
- P2's ratio (annual return / max drawdown) is better than EW's and BTC's over the whole period (0.40 against -0.18 and 0.22).
- P2's ratio is better than EW's in each half (1.21 against 0.29; -0.09 against -0.44).

None of the FAIL conditions is met: P2 and EW are reproduced within tolerance (P2 to 0.01 points, EW to 1.14 points of annual return, both to 0.03 points of drawdown), the defects found in the author's code do not change the conclusion (they slightly favour the benchmark, not P2), and the claim holds with trades one day later.

PASS here means "the stated criterion is met and is not an artefact of the code". It does not mean the rule is good to trade. Three things the criterion does not look at:

1. **The same Donchian 20/10 applied to BTC alone beats P2 on every measure.** BTC long-or-cash with the identical rule, cost and timing: 33.8% a year, max drawdown -54.3%, ratio 0.62, against P2's 22.8%, -57.5%, 0.40. In the second half BTC-with-the-rule made +7.0% a year while P2 lost 5.0% a year. The altcoin basket adds nothing to the trend rule; it subtracts. P2 passes only because both benchmarks in the criterion are unfiltered buy-and-hold.
2. **P2 has lost money since 2022 and has been under water for more than five years.** Second half: -5.0% a year, -22% in total (BTC buy-and-hold +29%). The last equity high was 2021-09-06 (11.99 times the start); on 2026-11-30 the account stands at 6.24, still 48% below it after 1,911 days. "Better than EW in the second half" is a comparison of two negative ratios (-0.09 against -0.44).
3. **"Better than BTC" depends on the start date.** With a fresh start on every month start from 2018-01 to 2023-12 (72 starts, all run to 2026-11-30), P2's ratio beats EW's in 72 of 72 and its drawdown is smaller in 72 of 72, but it beats BTC's ratio in only 26 of 72, and in none from 2021-04 onwards. 2018-01-01 is close to the worst possible start for BTC buy-and-hold.

## 1. My numbers against the author's

My implementation: `validation/portfolio_validator.js` (written from the text description before opening the author's code or results). The author's JSON was opened only after `validation/results_portfolio_validator.json` existed. Re-running the author's current script on the data file reproduces `analysis/results_portfolio.json`, `portfolio_series.json` and `portfolio_universe.json` byte for byte.

| Period | Rule | Annual % (mine) | Annual % (author) | diff | Max DD % (mine) | Max DD % (author) | diff | Ratio (mine) | Ratio (author) |
|---|---|---|---|---|---|---|---|---|---|
| whole | EW | -17.14 | -16.0 | -1.14 | -96.23 | -96.2 | -0.03 | -0.178 | -0.17 |
| whole | P2 | 22.81 | 22.8 | +0.01 | -57.53 | -57.5 | -0.03 | 0.396 | 0.40 |
| whole | BTC | 17.90 | 17.9 | 0.00 | -81.18 | -81.2 | +0.02 | 0.220 | 0.22 |
| half 1 | EW | 26.63 | 29.9 | -3.27 | -91.65 | -90.7 | -0.95 | 0.291 | 0.33 |
| half 1 | P2 | 68.38 | 68.3 | +0.08 | -56.76 | -56.6 | -0.16 | 1.205 | 1.21 |
| half 1 | BTC | 35.44 | 35.4 | +0.04 | -81.18 | -81.2 | +0.02 | 0.436 | 0.44 |
| half 2 | EW | -41.33 | -41.1 | -0.23 | -93.37 | -93.3 | -0.07 | -0.443 | -0.44 |
| half 2 | P2 | -5.02 | -5.0 | -0.02 | -53.22 | -53.2 | -0.02 | -0.094 | -0.09 |
| half 2 | BTC | 5.28 | 5.3 | -0.02 | -66.93 | -66.9 | -0.03 | 0.079 | 0.08 |

Calendar years, each a fresh start (total return, %):

| Year | P2 (mine) | P2 (author) | diff | P2 max DD (mine) | P2 max DD (author) | EW (mine) | EW (author) | BTC (mine) | BTC (author) |
|---|---|---|---|---|---|---|---|---|---|
| 2018 | -12.72 | -12.4 | -0.32 | -55.73 | -55.6 | -74.63 | -71.4 | -73.04 | -73.1 |
| 2019 | 3.47 | 2.6 | +0.87 | -30.65 | -30.6 | -9.15 | -10.4 | 94.11 | 93.8 |
| 2020 | 137.72 | 138.3 | -0.58 | -29.66 | -29.7 | 170.01 | 168.8 | 301.38 | 300.8 |
| 2021 | 273.92 | 274.2 | -0.28 | -33.78 | -33.8 | 311.96 | 311.8 | 59.55 | 59.3 |
| 2022 | -34.06 | -34.1 | +0.04 | -35.87 | -35.9 | -85.20 | -85.2 | -64.26 | -64.3 |
| 2023 | 60.08 | 60.1 | -0.02 | -39.80 | -39.8 | 92.70 | 93.7 | 155.23 | 154.9 |
| 2024 | -9.33 | -9.4 | +0.07 | -45.71 | -45.7 | 11.46 | 11.7 | 120.97 | 120.6 |
| 2025 | -19.86 | -19.9 | +0.04 | -29.05 | -29.1 | -61.98 | -61.6 | -6.48 | -6.6 |
| 2026 | 1.14 | 1.1 | +0.04 | -16.99 | -17.0 | -40.05 | -40.1 | -32.09 | -32.2 |

Other figures agree too: P2 turnover 10.8 times equity a year (author 10.8), 381 orders a year (author 381), average invested share 36% (author 36%); EW turnover 5.6 (author 5.6).

### Every difference is traced

To find where the differences come from I added a tracing mode to my engine that imitates two of the author's choices (`validation/portfolio_extra.js`). With both switched on, my independent engine reproduces the author's daily equity curves of P2 and EW exactly (largest daily gap 0.00% over 3,256 days).

| Variant of my engine | EW annual / max DD, whole | P2 annual / max DD, whole | EW annual, half 1 | largest daily gap to the author's EW curve | to the author's P2 curve |
|---|---|---|---|---|---|
| mine | -17.14 / -96.23 | 22.81 / -57.53 | 26.63 | 13.15% | 1.06% |
| mine + author's exclusion list | -17.25 / -96.23 | 22.70 / -57.53 | 26.23 | 13.15% | 0.96% |
| mine + author's order handling | -15.92 / -96.17 | 22.90 / -57.54 | 30.28 | 1.34% | 0.88% |
| mine + both | -16.04 / -96.17 | 22.79 / -57.54 | 29.88 | 0.00% | 0.00% |

1. **Order handling at the monthly rebalance (the whole EW difference).** See defect D1 below. It moves EW by +1.2 points a year over the whole period and +3.6 points in half 1, and P2 by +0.1.
2. **Exclusion list.** The author excludes USTC (I do not; it never reached the top 30, so no effect). I exclude USDSOLD, KGST and RWUSD (the author does not). The only effect: the author's basket of 2019-05 contains the stablecoin USDSOLD. Effect on P2: 0.1 point a year.
3. **BTC.** The author charges a selling cost on the last day (the strategies are not charged one). Effect 0.01 point a year.
4. **Rounding.** The author's JSON is rounded to one decimal.

## 2. Defects in `analysis/portfolio_backtest.js`

What I checked and found clean:

- **Basket selection uses the past only.** `universe(d)`: `for (let k = d - 30; k < d; k++) v.push(at(ins, ins.q, k))` and `if (ins.d0 > d - 60 || ins.d1 < d - 1) continue;`. Volume of days d-30..d-1, history of 60 days, a bar on d-1.
- **Donchian state uses the past only.** `donch()`: highs of `i - nIn .. i - 1`, lows of `i - nOut .. i - 1`, compared with `ins.c[i]`. The state is computed over the instrument's whole history, not from the day it enters the basket.
- **Trade timing.** `want(ins, d - 1, U)` decides, `px(ins, d, ins.o)` trades: decision at close d-1, trade at open d.
- **Costs.** `cash -= delta + COST * Math.abs(delta)`: charged once on every buy and every sell, including the sale of a delisted coin. Nothing omitted, nothing doubled.
- **Dead coins are in the test.** 56 of the 233 instruments that were ever in my basket no longer trade (author: 57), among them LUNA, FTT, ANC, SRM, BCC, BCHSV. `NOT_COINS` does not remove any coin for having died; LUNA and FTT are not on it.
- **Published numbers come from the current script** (byte-identical on re-run), although the script file is newer than the results file.

Defects found (none changes the conclusion):

- **D1. Monthly rebalance starves buys of cash; this distorts EW.** `orders.sort((a, b) => a[1] - b[1])` sorts by target weight, not by the size or sign of the trade. All basket coins have the same weight, so sell-downs and buys are processed in volume-rank order. A buy that comes before the sell-down that should fund it hits `delta = Math.min(delta, cash / (1 + COST))` and then `if (delta <= 0 && have === 0) continue;`, so it is cut or skipped and never retried until the next month. The money stays in cash. With this handling EW was on average only 95.9% invested in 2018 (lowest 83.1%) and 99.4-100% in later years. Effect: EW -16.0% instead of -17.1% a year (whole), +29.9% instead of +26.6% (half 1). Direction: it makes the benchmark look better, so it works against P2. P2 itself has spare cash and is not affected (0.1 point).
- **D2. Exclusion list misses three stable or fiat-pegged bases.** `NOT_COINS` has `USDS` and `USDSB` but not `USDSOLD` (the old StableUSD, renamed in the data file), nor `KGST` (pegged to the Kyrgyz som, price flat at 0.0112-0.0115) nor `RWUSD`. Only USDSOLD ever entered the basket (2019-05). Effect on P2 0.1 point a year.
- **D3. Tokenised stocks are in the basket in 2026.** Bases ending in B listed from 2026-06 (SNDKB, SPCXB, SOXLB, CRCLB) take 3% of the 2026 basket slots. The plan does not exclude them, so this is not a coding error, but they are not altcoins. SNDKBUSDT shows 748.96 -> 81.01 on 2026-11-20 (probably a split), held by EW, not by P2. Without stock tokens: P2 22.69% / -57.53%, EW -17.07% / -96.17% (the author's `EXCLUDE_STOCK_TOKENS` switch exists but is not the registered run). No change.
- **D4. A capped P2 buy is never retried inside the month.** `tgt.set(ins, w)` is written before the order is cut by cash. In my engine cash limited 19 of 1,283 P2 entries. Negligible.
- **D5. BTC benchmark pays an exit cost and its drawdown starts from `peak = 0`.** `btcC(to) / p0 * (1 - COST)`. 0.01 point; slightly against BTC.
- **D6. Instrument splitting and "sold at the last price" use a mild form of hindsight.** Whether a gap will reach four days is not known on its first day; the code ends the instrument at the last real bar and sells at that close on a day when the exchange had no trading. In practice: none of the 16 gaps of four or more days starts in the three days before a month start, P2 made only 2 "data ended" exits in the whole period (EW: 12) and no trade on a zero-volume day. Stress (c) bounds the effect.
- **D7. Data are not adjusted for redenominations.** Fake one-day moves in the file: COCOS 2021-01-23 (x1295), DREP 2021-04-02 (x108), SUN 2021-06-18 (/834), QUICK 2023-07-21 (/1243), BTCST 2021-03-19 (/7.8). I checked every day on which a coin was a basket member (30- and 50-coin baskets) for close-to-close moves above x3 or below x0.25: only LUNA in May 2022 (real), OM 2025-04-13 and DEXE 2026-07-21 (50-coin basket only) and SNDKB (D3). None of the fake moves is inside the basket, so the result is not driven by them. The risk remains for other tests on this file.

Not verifiable offline: whether the data file really contains every USDT pair that ever traded. It has 789 symbols, 257 of them no longer trading, and all the delisted names I looked for are there except BCHAUSDT (2020-21), which I expected and did not find.

## 3. Stress checks (my engine)

Whole period unless stated. "Halves" shows P2 ratio / EW ratio for half 1; half 2.

| Stress | P2 annual % | P2 max DD % | EW annual % | EW max DD % | P2 ratio | EW ratio | BTC ratio | DD < EW | ratio > EW and BTC | ratio > EW in both halves | All three |
|---|---|---|---|---|---|---|---|---|---|---|---|
| base | 22.81 | -57.53 | -17.14 | -96.23 | 0.396 | -0.178 | 0.220 | yes | yes | yes (1.205/0.291; -0.094/-0.443) | HOLD |
| (a) trade at open t+2 | 24.79 | -56.93 | -17.38 | -96.28 | 0.436 | -0.181 | 0.224 | yes | yes | yes (1.464/0.289; -0.130/-0.450) | HOLD |
| (b) cost 0.30% | 20.85 | -58.88 | -17.83 | -96.41 | 0.354 | -0.185 | 0.220 | yes | yes | yes (1.147/0.279; -0.120/-0.447) | HOLD |
| (c) delisted coin worth zero | 21.65 | -59.16 | -21.41 | -97.00 | 0.366 | -0.221 | 0.220 | yes | yes | yes (1.205/0.206; -0.116/-0.465) | HOLD |
| (d) basket of 20 | 24.56 | -56.76 | -14.29 | -93.19 | 0.433 | -0.153 | 0.220 | yes | yes | yes (1.100/0.235; 0.007/-0.397) | HOLD |
| (d) basket of 50 | 24.79 | -56.76 | -20.08 | -97.69 | 0.437 | -0.206 | 0.220 | yes | yes | yes (1.478/0.389; -0.170/-0.499) | HOLD |
| (e) start 2020-01-01 | 32.23 | -57.53 | -3.00 | -96.23 | 0.560 | -0.031 | 0.466 | yes | yes | yes (5.861/3.413; -0.094/-0.443) | HOLD |
| (f) trade at close t+1 | 24.79 | -56.94 | -17.41 | -96.27 | 0.435 | -0.181 | 0.225 | yes | yes | yes (1.467/0.288; -0.130/-0.450) | HOLD |
| extra: trade at open t+3 | 17.51 | -59.89 | -18.36 | -96.15 | 0.292 | -0.191 | 0.209 | yes | yes | yes (1.033/0.238; -0.167/-0.446) | HOLD |
| extra: (a)+(b)+(c) together | 21.11 | -62.73 | -22.25 | -97.18 | 0.337 | -0.229 | 0.224 | yes | yes | yes (1.301/0.196; -0.166/-0.476) | HOLD |
| extra: (a)+(b)+(c)+(e) together | 30.62 | -62.73 | -8.67 | -97.18 | 0.488 | -0.089 | 0.466 | yes | yes | yes (6.785/3.116; -0.166/-0.476) | HOLD |

Notes:

- In (e) the halves are 2020-2021 and 2022-2026. The margin over BTC narrows to 0.56 against 0.47, and in the combined run to 0.49 against 0.47.
- One day of delay does not hurt overall, but that is the sum of two opposite effects: it helped in 2020 and 2021 (+166.7% and +311.4% against +137.7% and +273.9%) and hurt in every year from 2024 (-11.9%, -25.1%, -9.2% against -9.3%, -19.9%, +1.1%). Two days of delay costs 5 points a year.
- In every stress P2's second half is negative (between -5% and -10% a year), except the 20-coin basket (+0.3%).
- Neighbouring Donchian lengths (not a re-optimisation, only to see whether 20/10 is an isolated peak): 10/5 gives 12.4% / -67.3%, 15/7 18.8% / -63.0%, 30/15 22.7% / -60.3%, 40/20 17.7% / -68.8%, 55/20 16.3% / -63.7%. All beat EW; 10/5 (ratio 0.184) does not beat BTC (0.220). 20/10 is the best of the six, so expect less out of sample.

## 4. Real-world weaknesses, with numbers (base P2, whole period)

**Where the profit came from**

- P2 held 187 distinct coins; 68 made money, 119 lost. Of 1,283 holdings (entry to exit) 36.5% were profitable.
- The 10 best coins account for 134% of the total gain in money terms (the other 177 together lost money) and for 66% when each day's contribution is measured against the equity of that day. The 10 best single holdings account for 49% on the second measure.
- The largest single holding is ETH from 2018-01-01 to 2018-02-06, when the "basket" consisted of ETH alone and P2 was 100% in one coin. It gives 16% of the whole sum of daily returns (0.427 of 2.693). The worst day of the whole test, -21.3% on 2018-01-16, is the same one-coin position.
- Without the best coin P2 makes 17.8% a year; without the best three 13.8%; without the best five 10.7%; without the best ten 5.9%.
- Equity (start 1.00): 0.87 at the end of 2018, 0.90 at the end of 2019, 2.15 at the end of 2020, 11.99 at the high on 2021-09-06, 8.04 at the end of 2021, 6.24 on 2026-11-30. All of the profit was made in 2020 and 2021.

**Bad periods**

- Worst day -21.3% (2018-01-16). Worst month -20.5% (2018-02). 69 of 107 months are losing months (EW: 64).
- Maximum drawdown -57.5% from 2021-09-06 to 2023-10-12; not recovered by 2026-11-30 (48% below the high on that day).
- P2 lost in four of nine calendar years (2018, 2022, 2024, 2025); with one day of delay also in 2026.

**Trading load**

- 1,283 entries and 1,283 exits: 144 round trips a year; with monthly rebalancing adjustments 381 orders a year (more than one every day). Turnover 10.8 times the account a year, which at 0.15% costs 1.6% a year; EW turns over 5.6 times.
- On average 9.4 coins are held and 36% of the account is invested; on 11.8% of days the account is entirely in cash.
- Signals are checked once a day at 00:00 UTC and up to 30 orders must be placed at the open. The test assumes all of them fill at the opening price.

**The basket in the early years**

| Year | Average basket size | Share of members listed less than 180 days | Median daily volume of the smallest member, worst month (USDT) | The same, median month | Account size at which one position is 1% of that volume, worst month (USD) |
|---|---|---|---|---|---|
| 2018 | 9.1 | 57.8% | 271,066 | 2,690,289 | 43,370 |
| 2019 | 25.7 | 26.0% | 151,634 | 380,384 | 27,294 |
| 2020 | 30 | 10.0% | 717,044 | 2,157,688 | 215,113 |
| 2021 | 30 | 13.3% | 8,782,613 | 69,201,150 | 2,634,784 |
| 2022 | 30 | 7.2% | 10,274,969 | 33,171,057 | 3,082,491 |
| 2023 | 30 | 8.3% | 7,431,851 | 12,172,482 | 2,229,555 |
| 2024 | 30 | 10.3% | 23,337,422 | 33,353,407 | 7,001,227 |
| 2025 | 30 | 5.8% | 18,745,371 | 26,650,466 | 5,623,611 |
| 2026 | 30 | 7.9% | 5,346,278 | 9,690,621 | 1,603,883 |

- The basket has 1 coin in January 2018 and reaches 30 only in 2020. In 2018-2019 "top 30 by volume" means "everything Binance listed against USDT", and the share per coin is 1/(number of coins), so positions are far larger than 1/30. Over all months 12.6% of basket members were new listings.
- Liquidity is not a constraint for a small account from 2021. In 2018-2020 the smallest members traded USDT 150,000-700,000 a day; the 0.15% cost is too low for them.

**What the test does not model**

- Spread and slippage beyond the flat 0.15% (0.30% in stress b), partial fills, exchange outages, minimum order sizes, withdrawal or trading suspensions before a delisting (stress c bounds the last one).
- Intraday moves: a coin can fall far below the 10-day low within a day and is sold only at the next open.
- Taxes, and the practical burden of 381 orders a year.

**Benchmarks**

- EW is a very weak benchmark: it loses 81% over the period and 17% a year. Any rule that sits in cash 64% of the time beats it on drawdown and ratio. Beating EW says little.
- The relevant comparison is the same rule on BTC alone (not in the plan, computed here with the same cost and timing):

| Period | P2 annual / max DD / ratio | BTC with Donchian 20/10 | BTC buy and hold |
|---|---|---|---|
| whole | 22.81 / -57.53 / 0.396 | 33.77 / -54.25 / 0.622 | 17.90 / -81.18 / 0.220 |
| half 1 | 68.38 / -56.76 / 1.205 | 75.96 / -37.69 / 2.015 | 35.44 / -81.18 / 0.436 |
| half 2 | -5.02 / -53.22 / -0.094 | 7.01 / -39.25 / 0.179 | 5.28 / -66.93 / 0.079 |
| from 2020 | 32.23 / -57.53 / 0.560 | 37.52 / -54.25 / 0.692 | 35.73 / -76.63 / 0.466 |

- Start-date dependence of the BTC comparison (fresh start on the date shown, run to 2026-11-30; annual % / max DD % / ratio):

| Start | P2 | EW | BTC |
|---|---|---|---|
| 2018-01-01 | 22.81 / -57.53 / 0.396 | -17.14 / -96.23 / -0.178 | 17.90 / -81.18 / 0.220 |
| 2018-07-01 | 21.03 / -57.53 / 0.366 | -15.21 / -96.23 / -0.158 | 30.35 / -76.63 / 0.396 |
| 2019-01-01 | 28.20 / -57.53 / 0.490 | -3.79 / -96.23 / -0.039 | 42.04 / -76.63 / 0.549 |
| 2019-07-01 | 25.29 / -57.53 / 0.440 | -13.93 / -96.23 / -0.145 | 25.78 / -76.63 / 0.336 |
| 2020-01-01 | 32.23 / -57.53 / 0.560 | -3.00 / -96.23 / -0.031 | 35.73 / -76.63 / 0.466 |
| 2020-07-01 | 27.82 / -57.53 / 0.483 | -6.99 / -96.23 / -0.073 | 33.91 / -76.63 / 0.443 |
| 2021-01-01 | 19.75 / -57.53 / 0.343 | -18.43 / -96.23 / -0.191 | 12.98 / -76.63 / 0.169 |
| 2021-07-01 | -4.00 / -57.53 / -0.069 | -35.91 / -95.41 / -0.376 | 10.27 / -76.63 / 0.134 |
| 2022-01-01 | -5.02 / -53.22 / -0.094 | -41.33 / -93.37 / -0.443 | 5.28 / -66.93 / 0.079 |
| 2022-07-01 | -1.95 / -53.22 / -0.037 | -23.56 / -84.66 / -0.278 | 28.08 / -52.97 / 0.530 |
| 2023-01-01 | 4.26 / -53.22 / 0.080 | -16.62 / -84.66 / -0.196 | 38.69 / -52.97 / 0.730 |
| 2023-07-01 | 2.93 / -53.22 / 0.055 | -23.50 / -84.66 / -0.278 | 21.63 / -52.97 / 0.408 |

  Over all 72 monthly starts: P2 beats BTC's ratio in 26, loses in 46 (every start from 2021-04 to 2023-12, and 2018-04..07, 2018-12..2019-05, 2020-04, 2020-09, 2020-10). P2's annual return is positive in 48 of 72.

## 5. How I implemented it (choices that could differ)

- Filled day: zero volume and high equal to low. A run of four or more splits the symbol; the filled days belong to neither part. 803 instruments in total, 14 symbols split.
- Excluded bases: BTC; stable and fiat-pegged AEUR, BFUSD, BKRW, BUSD, DAI, EURI, FDUSD, KGST, PAX, RLUSD, RWUSD, SUSD, TUSD, U, USD1, USDC, USDE, USDP, USDS, USDSB, USDSOLD, UST, XUSD; fiat AUD, EUR, GBP; wrapped or staked BETH, BNSOL, WBETH, WBTC; gold PAXG, XAUT; 50 leveraged tokens by the UP/DOWN/BULL/BEAR rule.
- Monthly rebalance: target value = share x equity after costs (solved by iteration), so all sells and buys are consistent and no cash is left idle in EW.
- P2 inside the month: a coin whose state is "in" and that is not held is bought to equity/N, limited by available cash; a coin whose state is "out" is sold in full.
- A coin whose data ended is sold on the next day at its last close, with the cost.
- Annual return = (final equity)^(365.25 / days) - 1; drawdown from daily closes with the starting equity as the first peak.
- One day later (stress a): everything shifts, including the monthly rebalance (basket fixed at the end of the previous month, traded at the open of the 2nd).

## Files

- `validation/portfolio_validator.js` - my implementation, base run, yearly table, stress checks, real-world numbers.
- `validation/results_portfolio_validator.json` - its output.
- `validation/portfolio_extra.js` - tracing against the author's curves, start-date sensitivity, Donchian neighbours, BTC with the same rule, capacity.
- `validation/results_portfolio_extra.json` - its output.

No existing file was changed. The author's script was run once, unmodified, with its output directed to a temporary folder, only to confirm that the published JSON comes from the current code.
