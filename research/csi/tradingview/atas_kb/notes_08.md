# ATAS KB, group g8: ATAS indicators in practice and how to combine them (profiles, TPO, VWAP, levels; blog)

These are paraphrased notes; no article text is copied. "n/s" means not specified in the article.
Data codes: OHLCV = candles only; DELTA = aggressive buy/sell volume (tick aggressor side); OI = open interest; FP = tick-level footprint (volume at each price inside a bar, bid/ask split); DOM = order book.

---

## 1. Cluster Search vs Big Trades
URL: https://atas.net/ru/blog/otlychye-yndykatorov-cluster-search-y-big-trades/
- Big Trades: flags a single large trade (or trades aggregated in Cumulative mode). It has an Auto mode, which sets the threshold from activity; in the example about 122 lots counted as "big". Its only filter is time.
- Cluster Search: flags price cells inside a bar where the summed volume (Volume/Bid/Ask/Delta/Tick/Time mode) passes a minimum. The example used Volume mode with a 300-lot minimum. Filters: time, bar direction, delta, imbalance, and location in the bar.
- Examples on a 5-min CME EUR futures (6E) cluster chart:
  - A 194-lot market buy above 1.2170 was read as absorption by sellers; price then fell for about 2.5 h. Cluster Search stayed silent because 300 was not reached.
  - At 1.21635 the summed bid+ask passed 300 at a support level.
  - A 205-lot trade printed on the first touch of the round level 1.21500.
  - A cluster above 300 at the 7:30 bar was tied to news, a 30-min close, or the EU session open.
- No entry, stop, or target is given. Using both indicators together covers both single large prints and dense clusters. Check signals in Time&Sales.
- Data: FP + DELTA (tick trades with aggressor side). No profitability claim; the article says neither indicator guarantees profit.

## 2. Cluster Search (smart-money absorption template)
URL: https://atas.net/ru/blog/cluster-search/
- Template: two Cluster Search instances in delta mode, each summing three merged price levels.
  - Delta >= +150: red. Market buys dominated, but limit sellers held price.
  - Delta <= -150: green. Market sells were absorbed by limit buyers.
- Time filter: 4 instances in total, a buy and a sell instance for each of the EU and US sessions.
- Tuning: if levels show up too often, raise the delta threshold. On a roughly 2-week chart, a correct setting puts the marks at extremes and reversals. Retune when volatility changes.
- HRange (the author's indicator) marks a range once 2 consecutive bars form beyond a local extreme. It is used as confirmation.
- Setup: on a minute chart (6E, 6EH1), mark the cluster level, then trade according to whether price breaks or bounces from it. The exact break/bounce-to-direction mapping, stop, and target are n/s. Example: a red cluster at a local high, an HRange range, two tests of the range extreme, then a decline.
- Data: FP + DELTA. No profitability numbers.

## 3. Squeeze Momentum (John Carter)
URL: https://atas.net/ru/blog/squeeze-momentum/
- Squeeze Momentum (SM) compares Bollinger Bands (20, 2) with a Keltner Channel (20, 1.5).
  - Black dots: BB inside KC (squeeze).
  - Grey dots: BB outside KC (squeeze released).
  - Histogram: momentum; above 0 is bullish, below 0 is bearish. The shade changes as momentum fades.
- Entry: the first grey dot after a series of black dots, in the direction of the histogram's sign. Hold while the histogram keeps expanding; a typical move lasts about 8-10 bars. Exit at Fibonacci levels, a range extension, or support/resistance (no values given). Stop: n/s. Signals that agree across timeframes are stronger.
- Combinations, on 15-min RTS futures (RIH1) and ES (ESH1):
  - SM + ADX: the order of the DI lines (blue above red means up) confirms direction. When the lines are tangled, skip the trade.
  - SM + Cumulative Delta: a safer long when SM and CVD both turn green; aggressive traders enter at the first grey dot. Heavy market selling that cannot push price below the midpoint of the session's first bar means limit buyers are absorbing it.
  - SM + Dynamic Levels Channel: a run of green arrows marks a trend day. A grey-dot breakout that fails above the value area should not be trusted. Falling histogram peaks suggest closing longs early.
- Claims (Carter's, unverified): $18.2M and +1270% in 2020; SM catches breakout timing with more than 75% success; the market consolidates about 80% of the time.
- Data: OHLCV (SM, ADX); DELTA (CVD); value area needs volume-at-price (FP or volume).

## 4. What open interest hides (OI Analyzer)
URL: https://atas.net/ru/blog/chto-skryvaet-otkrytyi-ynteres/
- OI Analyzer (idea by D. Sotnikov) splits the change in OI into a buyer line and a seller line, according to the aggressor side of each trade.
  - Run two instances on the chart, one in Buy mode and one in Sell mode.
  - Grid step: tuned per contract, e.g. 5000 contracts for RTS.
  - Range limit: used so the two scales are comparable.
  - Works on futures and options only, with real-time OI only on MOEX. Not for FX. Do not rely on it alone for MOEX oil or gold, which are thin. For Si, use it only when futures volume far exceeds spot volume.
- Qualitative rules, on 5-min RTS (RIU0), GMKN and Si:
  - Price holding above a rising VWAP favors longs; below a falling VWAP favors shorts.
  - A profile stretched upward with single prints marks a trend day; do not short it.
  - About 20k new market shorts that are losing points to a squeeze up.
  - When buyer OI rises on a sharp move, do not fade it.
  - When OI falls while price rises, counter-trend trades from significant levels are allowed.
  - Market buys stop and market sells continue, yet price rises: limit buyers are lifting price.
- Entry, stop, and target: n/s. Not a mechanical system.
- Data: OI (tick-level) + DELTA + OHLCV; VWAP and a 30-min TPO/volume profile.

## 5. Analysing TPO (Jim Dalton's elements)
URL: https://atas.net/ru/blog/analyzyruem-tpo/
- TPO / Market Profile measures time at price: one letter per 30-min period (the default sub-period).
  - Settings: running vs compressed view, single-print highlighting and extension, Initial Balance highlight, session start time.
  - The TPO max may differ from the volume POC.
- Five elements:
  1. Balance-to-balance: a bell-shaped profile with overlapping value areas means balance; elongation with a value-area shift means trend. A large distance between balances means the trend is young; a small distance means it is near its end. A breakout from the 2nd balance comes with a vertical move and rising volume (TSLA, 30m).
  2. POC: POCs left behind in a trend act as brakes on a pullback. The intraday POC attracts price that has stretched far from it.
  3. Single prints show the aggression of one side. While they stay unfilled, the balance of power is unchanged; "one-timeframe" means no overlap. In the MOEX index futures (MX) example, a single print above the prior day's value-area high plus an IBH breakout at 11:20 on volume, confirmed by OI and the tape, meant shorting was risky until the single prints were erased.
  4. Excess tails should appear at both ends of a session. A poor high or low (no tail) is an unfinished auction, and price tends to return to it.
  5. A spike is a quick reversal at an extreme; a ledge is a level where price stopped several times and can act as support/resistance again.
- No mechanical entry, stop, or target. Check the monthly, weekly, and daily context first.
- Data: OHLCV (time at price), volume profile; OI and the tape for confirmation.

## 6. How to use Market Profile
URL: https://atas.net/ru/blog/kak-yspolzovat-profyl-rynka/
- Market Profile (TPO): one letter per 30 min. POC = the level with the most letters. A narrow IB (first hour) raises the chance of a breakout; the threshold for "narrow" is n/s.
- Rotation factor (Dalton), scored per period against the previous period:
  - Higher high: +1. Higher low: +1.
  - Lower high: -1. Lower low: -1.
  - Equal: 0.
  - Range per period is -2..+2; the day's score is the sum.
- TPO count above vs below POC: the article reads more letters above POC as seller strength. It warns this is misleading on trend days.
- Dalton daily-report factors: rotation, IB extension (by buyers or sellers), buying/selling tails, value-area overlap with the prior day, volume vs the prior day, VA width.
- Example: cocoa (CC), 15 min.
  - Tail in the first half-hour, then each period makes a lower high.
  - Price falls below POC and tests the low of a narrow IB; the break down leads to a short.
  - Unfilled single prints afterwards confirm strong sellers.
  - Entry, stop, and target: n/s.
- Next-day logic: an open inside the prior VA, a test of the prior low, and a new single print read as buyer strength. Prior-session single prints act as brakes and reversal zones.
- Combinations:
  - TPO + volume profile on one chart.
  - TPO on the left with the current-month volume profile on the right (ES daily).
  - Profiles can also be built from delta, trades, or bid/ask.
- Claim: prior-session levels "can increase the share of profitable trades" (no numbers).
- Data: OHLCV + volume at price; DELTA for delta/bid-ask profiles.

## 7. Combining RSI with cluster analysis
URL: https://atas.net/ru/blog/kak-sovmestit-indikator-rsi-i-klasterny/
- RSI (Wilder 1978): period 14, smoothed with SMMA; 70 = overbought, 30 = oversold.
- General signals:
  - Buy on an exit from <30; sell on an exit from >70.
  - Divergence.
  - Breakout of an RSI trendline.
  - Centre-line (50) cross.
- Colby test (Encyclopedia of Technical Market Indicators):
  - S&P futures, daily, long only.
  - Buy when RSI(5) < 30; exit when RSI(5) > 70.
  - Reported result: about 86% profitable signals; 100 grew to about 717 over 1982-2000 (book claim).
- Brent, 30 min:
  - An RSI exit from overbought plus a strong red cluster (executed sells) is a short. A weak-volume push above the high-volume level of that candle confirms it. The author judged shorts near 59.50 as having favourable odds.
  - An RSI exit from oversold after a gap down, without a confirming green cluster, lost money.
- Dual RSI (BTC on BitMEX, 1000-tick chart):
  - Inputs: RSI(14) of price and RSI(14) of cumulative delta.
  - Long: the CVD-RSI falls below the price-RSI in the oversold zone, i.e. selling effort without result.
  - Short: the CVD-RSI rises above the price-RSI in the overbought zone.
  - Presented as an idea only; it was not tested.
- Data: OHLCV (RSI); DELTA (CVD-RSI); FP (cluster flashes).

## 8. Cluster analysis with Cluster Search
URL: https://atas.net/ru/blog/klasternyiy-analiz-s-indikatorom-cluster-search/
- Cluster Search filters footprint cells by:
  - volume;
  - bid/ask;
  - delta, as an absolute value or as a % imbalance (e.g. -80% means bids exceed asks by 80%);
  - trade count or time vs average;
  - location in the bar (high, low, upper or lower wick);
  - aggregation of several price levels.
- It can run as multiple instances with different shapes and colours. Thresholds must be tuned per instrument and per time of day.
- RTS futures (RIH), 5 min, large market sells: cell volume >1000 contracts, bid imbalance 80%, delta < -1000.
- Severstal (CHMF), daily, after the Jun-Oct 2019 downtrend:
  - Seller instance: bid >= 30,000 shares on the upper wick with imbalance <= -80%. Confirms shorts at pre-marked levels.
  - Buyer instance: ask >= 30,000 on the lower wick with imbalance >= +80%. Confirms a reversal at local lows.
  - Risk/reward of 1:3 is mentioned at one point. Entry, stop, and target: n/s.
- Combination: Big Trades for single prints plus pre-marked support/resistance.
- No performance claims. Data: FP + DELTA.

## 9. Bollinger Bands (BBands)
URL: https://atas.net/ru/blog/polosy-bollindzhera-indikator-bbands/
- BBands: SMA(20) ± 2 SD.
  - Recommended pairs: period 10 with 1.9; 20 with 2.0; 50 with 2.1.
  - BBands on RSI: RSI(9) with bands of length 40 and width 2.0; RSI(14) with length 50 and width 2.1. These replace the fixed 30/70 levels.
- Patterns:
  - M top: the 1st peak touches or exceeds the upper band; the 2nd peak stays inside; momentum fades.
  - W bottom: the mirror image.
  - Band walk: repeated touches or closes beyond a band in a strong trend are not a reversal signal; the middle band acts as support.
  - Squeeze: narrow bands, followed by a breakout. False breaks are frequent, so require confirmation. The narrowness threshold, stop, and target are n/s.
  - RSI-band divergence: the 1st extreme is outside the band and the 2nd inside. In the ES daily example only buys were taken because the trend was up.
- ES 5 min examples (no numbers):
  - Volume confirms a breakout.
  - A pullback on low volume.
  - A double bottom confirmed by CVD.
- Combinations: BBands + volume + clusters; + Big Trades + CVD; + volume + ZigZag Pro.
- Claims: buying the lower band and selling the upper band is called a myth; mean reversion is weaker than the maths suggests; no win-rate data.
- Data: OHLCV; DELTA for CVD; tick trade size for Big Trades.

## 10. Cumulative delta
URL: https://atas.net/ru/blog/kumulyativnaya-delta/
- Delta per bar = aggressive buys minus aggressive sells. CVD = running total, with no reset per bar.
- Uses:
  - Trend confirmation: CVD moves with price.
  - Bullish divergence: CVD falls while price will not drop, so avoid shorts and consider longs (CL 15 min, Aug 28 example; crypto 30 min on Bitfinex).
  - At resistance: strong CVD buying that does not move price points to rejection (direction implied).
- No entry, stop, or target. Delta quality varies by exchange. Data: DELTA.

## 11. Dynamic Levels: what it is and how to use it
URL: https://atas.net/ru/blog/indikator-dynamic-levels-chto-yeto-i-kak-ispolzova/
- Dynamic Levels draws a channel around the 70%-of-volume zone for the current period, plus a moving balance (POC) line that migrates to new high-volume clusters.
  - Type: bid / ask / delta / volume / ticks / time.
  - Period: hour / day / week / month / all.
  - Filter: minimum cluster size. The example used Volume type, hourly period, filter 100 on 6E.
- Gazprom examples:
  - Volume migrating upward means buyers accept higher prices.
  - Price holding above the levels means upside potential is not exhausted.
  - An opening cluster above 60,000 lots marked fair value. After the 70% zone broke, migration accelerated.
  - Daily period: several daily closes above the level confirm the uptrend; a close below at a top warns of a break; a close back above means continuation.
- Delta type, intraday: negative-delta clusters after a fast rise mark seller resistance, a reason to close a long fully or partly.
- No entry, stop, or target; no performance claims. Data: FP (volume at price), plus DELTA for delta/bid/ask types.

## 12. Open interest (OI basics, COT, OTC detection)
URL: https://atas.net/ru/blog/otkrytyy-interes/
- Per-bar OI indicator: the OI change inside each bar. Used with Delta, Big Trades, Volume, and OI Analyzer.
- Patterns:
  - Roll: OI migrates to the next contract a few days before expiry.
  - Aggressive seller + rising OI: wait for a level to form inside the seller's zone; it acts as resistance, but this alone is no reason to short.
  - Failed breakdown trap (Si):
    - Price breaks support, a Big Trades seller appears, then price returns above the level while OI rises.
    - The trapped shorts are expected to be squeezed within about 200 ticks, which the article ties to roughly 1:25 leverage.
    - The implied trade is long; exact entry, stop, and target n/s.
  - Real breakout (price holds beyond the level): enter on a retest of the broken level.
  - OTC detection: if the per-bar OI change exceeds about 2x the bar's volume, an off-exchange trade is likely (example: OI +6424 vs volume 1588). The price of an OTC trade that increases OI can act as support/resistance. Common on MOEX RTS (Ri).
  - COT: managed money heavily net long reads as a bullish majority (CL on 15.10.2019: 211,183 longs vs 120,721 shorts). Published weekly with a lag.
  - Options: strikes with the largest OI act as support/resistance.
- No performance claims. Data: OI (tick-level for intraday; CME is only daily or lagged) + DELTA + trade size + volume.

## 13. TPO charts in ATAS: how to trade
URL: https://atas.net/ru/blog/tpo-grafiki-v-atas-kak-torgovat/
- Setup: TPO and Profile indicator (F3; fixed TPO with Ctrl+F3). Example profile period 4h; IB shaded; POC extended until touched; price chart can be hidden.
- Numeric read-outs:
  - About 3-4 letters per level in a trending move; rising counts at a level mean the trend is weakening.
  - 5 or more letters at a level means local fair value; fewer than 5 means imbalance.
  - Balance days: symmetric profile with a POC of about 10-11 letters.
  - Ledges of 3+ letters on a weekly profile act as support/resistance.
- Other rules:
  - IB extension on both sides means rising volatility.
  - Acceptance means price holds at the new level; a fast rejection means a stop run or manipulation.
  - Long tails mean strong conviction and later act as support/resistance.
  - A P-shape after an uptrend means long liquidation or absorption and a new value area.
  - Close above POC with volume in the upper part: expect an open near the prior close and a retest of the upper area.
  - A narrow, long profile with POC at the top is a trend day.
- Instruments: FDAX 30m, RTS 30m, ES 15m, HG 10m, ZF.
- No entry, stop, target, or performance claims. Data: OHLCV (time at price) + volume.

## 14. Trading levels with indicators (Market Profile, Dynamic Levels, Maximum Levels)
URL: https://atas.net/ru/blog/torgovlya-po-urovnyam-s-pomoshhyu-indikat/
- A. Brent, 30-min chart with a daily profile. MOST CONCRETE RULE IN THIS GROUP:
  - Skip the first candle.
  - Buy or sell on a test of the previous day's POC.
  - Stop beyond the previous day's value-area boundary.
  - Exit at session close.
  - Trades: 19 Jul +80 ticks; 22 Jul +50; 23 Jul -10 (had been +80 open); 24 Jul -40; 18 Jul no test.
  - Net about +80 ticks over one week before costs; anecdotal.
  - Suggested improvements: move the stop to breakeven, draw profiles manually.
- B. Gazprom futures, manual balance profiles: after a balance breaks down, short the retest of the POC or of the upper VA. Stop above the VA. Targets at prior lows; all hit near the round 21000.
- C. Gold, 500-tick chart, Dynamic Levels with weekly reset:
  - Monday: last week's POC is the reference.
  - Trade POC tests.
  - A decisive POC break means a trend change, so switch side.
  - One short on a POC test lost.
- D. YM (E-mini Dow), Dynamic POC as a filter: below it shorts only, above it longs only. Entry from a stochastic signal (settings n/s) on 1-min or 15-sec charts.
- E. XBTUSD on BitMEX, Maximum Levels "Last Week": below the line shorts only and a test of it is a short; a break from below turns it into support.
- F. Crude oil short:
  - Balance profile: POC 63.83, VA 63.71-63.92.
  - Breakdown on a negative-delta spike.
  - Price returns into the VA; buying clusters plus a positive delta spike, yet no rise, mark a buying climax.
  - Entry when price trades below the previous 5 bars.
  - Stop above VAH 63.92. About +20 ticks in 15 min.
- G. Ruble futures long:
  - Balance POC 63450, VA 63423-63468.
  - Breakout up on a positive-delta spike.
  - Return into the VA, a red cluster at the low (iceberg or stop run), then delta flips up: long.
  - Stop below VAL 63423.
- Data: OHLCV + volume at price; DELTA + FP for F and G.

## 15. Level trading with Big Trades, Stacked Imbalance, Speed of Tape
URL: https://atas.net/ru/blog/treyding-po-urovnyam-s-indikatorami/
- Indicators:
  - Big Trades: large market prints; auto-filter or min/max size.
  - Stacked Imbalance: % excess of one side over the other on N consecutive price levels; 200-400% is significant on RTS.
  - Speed of Tape: trade speed/count; two instances, sells (blue) and buys (yellow); best on fast, tick, or range charts.
- RTS (RIU9), 800-trade tick bars: mark the first large-buyer level. While pullbacks hold above it, stay long-biased. Entry, stop, and target n/s.
- Stacked Imbalance:
  - Reversals at levels with repeated imbalances.
  - When buyer and seller imbalances conflict, follow the most recent one or stand aside.
  - A level tested 5 or more times is good for short-term trades.
- Speed of Tape:
  - Sell acceleration without a price drop means passive-buyer absorption.
  - Buy acceleration followed by sell acceleration means sellers win.
  - Both sides accelerating means a battle.
  - Stop cascades come at round numbers.
- ES, range chart (US 0/2/6):
  - Avoid shorts while sellers fail.
  - Long at a buyer-imbalance level when there are no seller imbalances.
  - Long on buy acceleration near a held level.
- Combination: a level confirmed by all three indicators is stronger.
- No statistics. Data: DELTA + FP + timestamped tape.

## 16. Auction Market Theory (AMT)
URL: https://atas.net/ru/blog/teoriya-rynochnogo-aukciona/
- Concepts:
  - Balance (bell-shaped value area) vs a directional move; trends happen only about 9.5% of the time (statistic attributed to "Fireh").
  - Profile step = volume difference between adjacent levels. A sharp drop (73→33, 89→49 contracts) marks the balance edge.
  - Thin ranges (levels with very small volume) are crossed fast.
- Initiative (breakout) model (Donald Jones), CONCRETE:
  - Buy-limit 1 tick above the upper balance edge; sell-limit 1 tick below the lower edge.
  - Trailing stop = 1/8 of the balance range.
  - If the stop is not hit, exit at the close of the next day.
  - No fixed target; the new balance is the destination.
- E7M9, 5-min footprint variant:
  - Entry at the step-drop level.
  - Stop = 1/8 of the range from the day's high to the breakout level.
  - Exit at the midpoint of the next balance.
  - Optional confirmations: a lower new high; 3 red candles in a row before the breakdown.
  - Hourly variant: exit at matching POCs of 2 adjacent bars; stop at the breakout bar's POC.
- Responsive trades (from Tom Alexander's book): balance edge → POC, and POC → the extreme. Formulas n/s.
- MXM9 DOM scalp:
  - The upper edge at 273100 was found from a step drop (89→49).
  - Price crossed the thin range up to about 273450 in roughly 5 minutes (about 350 RUB per contract; anecdote).
  - Tape and OI used for confirmation.
- Data: OHLCV + volume at price (FP); OI, DOM, and tape for the scalp.

## 17. How to improve Market Profile trading (VA, POC, VPOC, IB, composite, 80/20)
URL: https://atas.net/ru/blog/kak-uluchshit-torgovlyu-po-profilyu-rynk/
- Tools:
  - Value area (VA) = 70% of volume. Shapes: bell = balance; P = bullish; b = bearish.
  - POC steps in the trend direction.
  - VPOC (a POC never revisited) works as a reversal zone and as a stop/target anchor.
  - IB = the first two 30-min bars (first hour). Extensions at ×1, ×1.5, ×3; ×3 marks a trend day.
  - Composite profile over a custom range of days; previous-day profile overlay.
- Rules:
  - Open above the prior VA is bullish; below is bearish; inside means range trading.
  - Responsive trades from the edges of the 70% zone.
  - Initiative trades: limit at the balance edge. Exit either at the first pause, or move the stop to breakeven and hold to the new balance.
  - IB breakout: distinguish a real breakout from a mere extension, which does not hold for a full 30-min period.
- Dalton 80/20 (CONCRETE):
  - Condition: the session opens outside the prior day's VA, comes back in, and 2 consecutive bars close inside the VA.
  - Claim: about 80% chance price traverses the whole prior VA.
  - Entry after 2 closed bars inside; target = the opposite edge of the prior VA; stop moved to entry or slightly above.
- Worked example, SiM9 15m:
  - Open inside the prior VA: wait for the IB.
  - The second hour's VA sits below the first: short below IBL, take profits at IBL×1 and ×2.
  - Reversal at a VPOC: buy-limit at IBL×1, stop at IBL×2.
  - Price back in the prior VA: after 2 bars, stop to entry, target the upper prior VA, scale out at IBH×1.
- Statistics (Fierch 2012, US exchanges):
  - IB breakout probability about 74% after no breakout the prior day, about 78% after one.
  - With a 1.5× threshold, about 90% of days are classified.
  - Next-day day-type probabilities are all below 50%, so the day type is not predictable.
- Data: OHLCV + volume at price; session times.

## 18. Weis Waves and delta analysis
URL: https://atas.net/ru/blog/analiz-voln-vaysa-i-delty/
- Weis Waves (cumulative volume per up/down wave) is too noisy for the author, so waves are split by hand from delta bars:
  - 2 consecutive green delta bars start an up-wave (it may contain 1 red bar).
  - 2 consecutive red delta bars start a down-wave.
- Volume bars: 5000 contracts per bar for gold.
- Bearish setups (no stops):
  - GCJ9:
    - Up-waves 5 and 7 weaken in duration, volume, and progress.
    - Down-wave 8 volume about 65k vs earlier down-waves of 35k and 15k, with a -0.5% drop.
    - Short in weak up-wave 9 (delta fading, upper wicks); cover at the selling climax ending wave 10.
    - Resistance near 1297.
  - GAZP daily: support at 153 broken on rising volume; retest. A wave that recovers less than 50% of the prior down-wave is bearish. Aggressive entry at the top of wave 5; conservative entry at the top of wave 11.
  - CL: wave 3 barely makes a new high (bull trap) and wave 4 erases it. Short the next, weaker up-wave. A green delta spike at about 50% of wave 4 is a buying climax.
- Data: DELTA + volume (volume bars need tick data).

## 19. Weis Waves indicator
URL: https://atas.net/ru/blog/indikator-volny-vaisa/
- Weis Waves: per-wave volume, length, and height. Best on Renko or tick charts (examples: Renko 4/6/8/10/30/48/300, 8000-tick, delta chart 1500).
- Patterns:
  - Shortening of thrust.
  - Consolidation (usually continuation; reversal if lows keep rising at the end of a downtrend on large volume).
  - Spring / upthrust (failed break of a low or high on smaller volume). MXH9 example: the low was made on 20,302 contracts, then retests on 1,943 and 820 with higher lows.
  - Effort vs result.
  - Ease of movement.
  - Wave reduction.
  - Divergence.
  - Breakout and retest on low volume.
- Weis's tips:
  - After 3-4 waves, look for a weak final wave (an ES example wave was about 3.5× the correction wave).
  - More than 4 waves with slow progress means the trend is too strong to fade.
  - Only 2 waves with small progress on the 2nd: look for a spring or upthrust.
- Other rules:
  - A pullback beyond 50% (Fibonacci) is treated as a trend change.
  - Target projection = number of waves × brick size × tick value (example: 12 × 6 × 25 = 1800 RUB). The author says it is unvalidated.
  - Range days: sell the day's high and buy the day's low on thrust shortening plus divergence.
- Combinations: Weis + Dynamic Levels; Weis + Fibonacci.
- Data: OHLCV + volume; tick data for Renko/tick bars; DELTA for wave colouring.

## 20. Combining cluster analysis and volume levels
URL: https://atas.net/ru/blog/kak-sovmestit-analiz-klasterov-i-urovni/
- Tools:
  - Dynamic Levels (max-volume line) on a 10-second 6EZ8 chart.
  - Bid/ask footprint on 5 min.
  - Cluster Statistic: bar delta as a % of volume; threshold >= 30%.
  - DOM Levels: large resting orders, used as targets.
- Setups:
  - Long breakout: a bar closes above the Dynamic Level, bright green market buys show on the footprint, and delta >= +30%. Target = red DOM level above. Stop n/s.
  - Short: the mirror, delta <= -30%.
  - Retest of a broken level: market sells dry up and a buyer appears, so long continuation.
  - Resistance test from below: buys absorbed by limit sellers, then sells absorbed by buyers, which precedes a breakout up.
- Avoid choppy markets; use higher-timeframe levels for context.
- Data: FP + DELTA + DOM.

## 21. Dynamic Levels indicator (Orderflowtrading)
URL: https://atas.net/ru/blog/indikator-dynamic-levels/
- What it is: a real-time moving VA (about 70% of volume) and POC on any timeframe. The basis can be volume, delta, bid, ask, or time.
- Setup A (6E intraday), short at POC resistance:
  - Price bounces down from the POC.
  - Strong sell clusters on the footprint.
  - Market sell, plus a sell limit for a retest.
  - Stop above resistance.
  - Trail into profit; exact distances n/s.
- Setup B, long breakout:
  - A strong level breaks with aggressive buyers.
  - The dynamic POC shifts up.
  - Market buy, plus a buy limit for a retest.
  - Protective sell stop.
- The article frames this as a demonstration, not a system. Data: FP + volume (DELTA optional).

## 22. What is delta
URL: https://atas.net/ru/blog/chto-takoe-delta/
- Definitions:
  - Delta = volume at ask minus volume at bid, per price level, bar, or period.
  - Delta indicator: a histogram with filters by bar direction and delta sign.
  - Cumulative Delta runs from the session or contract start.
  - Cluster Statistic has a "Session Delta" row.
- Pattern: a bearish bar with positive delta = passive sell limits absorbing market buys (5m CL, 6E).
  - Example: ES 30m range 2639.75-2644.25; the filter "bearish bar + positive delta" revealed sell absorption at the top of the range.
  - Short bias implied; no entry or exit.
- Cumulative delta sign = session bias.
- Data: DELTA + FP.

## 23. OI Analyzer indicator
URL: https://atas.net/ru/blog/indikator-oi-analyzer/
- OI logic:
  - Both sides open: OI rises.
  - Both sides close: OI falls.
  - One opens while the other closes: OI is flat.
- OI Analyzer splits OI changes into buyer and seller components.
  - A large sell print with the seller OI line falling by about the print's size means longs closed.
  - The seller line rising means new shorts were opened.
- USD/RUB futures, 5-min and RangeUS charts:
  - Setup 1, short: retest of a level where an active seller opened positions (an earlier buyer there was trapped). Stop beyond the level; target the nearest low.
  - Setup 2, long: the seller fails, price retests the broken seller level from above. Target the nearest high; stop n/s.
- Combination: Big Trades + OI Analyzer. No performance claims.
- Data: OI (real-time, MOEX) + DELTA + trade size.

## 24. ATAS indicators (catalogue)
URL: https://atas.net/ru/blog/atas-indicators/
- Volume and delta family:
  - Bars Volume Filter: colours bars by volume threshold (e.g. >5000 = yellow).
  - Volume On the Chart; Volume.
  - Delta; Cumulative Delta Volume (from session start); Cumulative Daily Volume.
  - Bid Ask: buys above zero, sells below.
- Footprint and profile family:
  - Cluster Search (e.g. >500 = pink).
  - Cluster Statistic (3 rows).
  - Dynamic Levels (VAL/VAH/POC over time).
  - Market Profile & TPO; Maximum Levels.
- COT: weekly and lagged, suits horizons above a month.
- Order flow family:
  - Adaptive Big Trades: the top 10 trades in view.
  - Big Trades.
  - DOM Levels (heatmap).
  - Market Power: CVD filtered by trade size. Example uses trades <= 1 lot; a falling line means small traders expect lower prices, and they are "usually wrong" (contrarian claim, no data).
  - OI Analyzer: candles; current day only.
  - Order Flow (prints chain); Order Flow Rhythm (trade-speed band).
  - Tape Patterns (trade chains matching criteria).
- Other: Depth of Market histogram; External Chart (higher-timeframe outlines); HRanges and RTIndicator (author reversal tools); Bar Numbering.
- Advice: 2-5 indicators per chart. Pair MACD, RSI, MA, or CCI with volume or cluster tools.
- Data: varies per indicator (OHLCV / DELTA / OI / FP / DOM / tick prints).

## 25. Cluster Search + Dynamic Levels Channel trend strategy
URL: https://atas.net/ru/blog/cluster-search-i-dynamic-levels-channel-2/
- DLC (period 60) shows POC/VAL/VAH over a rolling window. Rising levels = uptrend; falling = downtrend.
- Cluster Search (sell-cluster instance): imbalance -90, minimum volume 20 contracts, located on the lower wick. A mirror buy instance runs alongside.
- LONG rule (CONCRETE):
  - Levels rising.
  - Price dips below VAL.
  - A big sell cluster (a stop flush) is followed by a positive reaction: buy.
  - Exit at VAH intraday, or hold for a swing. Stop n/s.
  - CL 5m example: cluster near 101.25, entry 101.50, target VAH about 103.60.
- SHORT rule, the mirror:
  - Levels falling.
  - Price above VAH.
  - A big buy cluster on the upper wick, then a negative reaction confirmed by negative delta and a bearish candle.
  - Gold 10m example: stop-run above 1930, exit on a selling climax below 1920 (long lower wick).
  - Currency futures on Volume1000 bars:
    - Stop a few ticks above 1.108.
    - Hold to VAL, then move the stop to breakeven.
    - Stop-run above 1.10250.
- Claims: qualitative only. Data: FP + DELTA + volume.

## 26. Alligator + cluster analysis
URL: https://atas.net/ru/blog/alligator/
- Alligator (Bill Williams): three MAs, lips (green, fast), teeth (red), jaw (blue, slow). Periods are not given in the article; the classic values, not stated, are 5/8/13 shifted 3/5/8.
  - Fast > mid > slow, all rising = uptrend; the mirror = downtrend; intertwined lines = flat.
- Classic use (6E 5m, ES M15):
  - Enter in the trend direction once the lines are ordered. Exit when the trend signal ends; in the example, the green line turning down.
  - Results: 2 losing longs, 1 winning short that outweighed both; anecdotal.
- Multi-timeframe: Alligator on the higher timeframe sets direction; candle patterns on the lower timeframe give the entry.
- Gold hourly example (COMEX):
  - Short when the Alligator is bearish and delta shows buyer effort with no price lift.
  - Exit when the lines narrow or cross.
  - Cluster reads:
    - A Big Trades sell plus a long lower-delta wick at the 14:00 candle = absorption.
    - A false break of that low = stop run.
    - Red Big Trades squares at 17:00 and 18:00 = long stop-outs and exhaustion, so cover early.
  - Levels 1770 and 1780 noted.
- Combinations: Alligator (trend filter) + Delta + Big Trades + footprint. Data: OHLCV + DELTA + FP.

## 27. Combining indicators on one chart (practical how-to)
URL: https://atas.net/ru/blog/sovmeshchenye-yndykatorov/
- Example chart setups:
  - Imbalance (bid vs the diagonal ask) at two sensitivities: Volume=10 (thick lines) and Volume=3 (thin).
  - EMA(10) red + EMA(100) blue.
  - Stoch RSI + RSI in one panel (their scales clash).
  - SMA(10) on Volume: compare each bar's volume with the last 10 bars (VSA-style).
  - Bollinger Bands on Volume.
  - RSI(10) of cumulative delta vs RSI(10) of price (5000-tick oil, MOEX).
- Pattern: delta-RSI spiking far above price-RSI at peaks = aggressive buying without price result = bull trap or stop run at a top. The mirror at lows. No thresholds, entry, or stop.
- ATAS supports indicator-on-indicator only for some pairs. The author prefers order-flow tools over MACD-type indicators.
- Data: OHLCV; DELTA; FP (imbalance).

## 28. Delta indicator and its filters
URL: https://atas.net/ru/blog/indikatore-delta/
- Delta = Ask - Bid. Example bar: Ask 1204, Bid 742, Delta +462, Volume 1946.
- Filters:
  - Bar direction: Any / Bullish / Bearish.
  - Delta sign: Any / Positive / Negative.
  - Threshold N: values within ±N are set to 0.
- Examples:
  - GC on Volume-300 bars, filter 100: a buying spike on the breakout of 1737. Buying the spike risks buying the top; the conservative entry is the retest, which held as support.
  - 6E on Volume-5000 bars, Bearish + Negative + 500:
    - A sell spike on the break of 1.174: short on the break or on the pullback.
    - A sell spike on the exit from a triangle: same choice.
  - BTCUSD (Bitfinex), 1500-tick bars, Bullish + Positive + 50:
    - A big market-buy spike into a top = absorption by limit sellers.
    - Plan: short with limits near 44200 (volume-profile big-player zone, psychological 44k). The next day, price reached 41k (hindsight).
- Combinations: Delta + Volume Profile; + Speed of Tape / OI / RSI.
- No statistics. Data: DELTA (+ volume at price for the profile).

## 29. Coppock Curve (with backtests)
URL: https://atas.net/ru/blog/coppock-curve/
- Coppock = WMA(10) of [ROC(14) + ROC(11)]; originally on monthly charts for S&P / Dow.
  - Buy: the curve crosses above 0. Sell: crosses below 0 (some analysts).
  - Also used: buys at curve minimums; divergences.
- Backtests via the ATAS API (C#):
  - Exp. 1, ES 4h, about 2000 days, zero-cross reversal (entry at the next bar's open):
    - 308 longs and 307 shorts.
    - Gross +596 points; about $26,417 after $5.50 commission, before slippage.
    - Buy-and-hold beat it, and the market was in a steady uptrend.
  - Exp. 2, BTC Range X (6), 150 days: 581 long / 580 short. About -$16 per trade per BTC before commission; reversing the strategy is also unprofitable after costs.
  - Exp. 3, BTC 250 days, buy at curve minimum: 1403/1402 trades, about +$9 per trade before commission, i.e. near-zero expectancy.
- Discretionary comparisons:
  - GBP 500-tick chart: cluster and delta signals came earlier than the curve. Delta turning from negative to positive plus a green buyer cluster at the low and a close at the high = buy.
  - GBP hourly (8-15 Sep 2021): Market Profile range 1.3755-1.3780; a thin-profile return near 1.3800 bought on 13 and 15 Sep. Profile beat curve 2:1 by the author's tally.
- Conclusion: commissions eat the edge; false signals in flat markets. Data: OHLCV; FP + DELTA for the comparisons.

## 30. 5 best tools (smart-money detection)
URL: https://atas.net/ru/blog/5-luchshih-instrumentov/
- Cluster Search: location / bar-direction / imbalance / delta / volume / trades / time filters. Example: >300 contracts in one print on the lower wick, 6EZ0 5m.
- Smart Tape: grouped time & sales with a size filter (e.g. >=500) and a "delta OI" field for RIZ0.
- Order Flow indicator: prints on the chart, e.g. >300 contracts on SIZ0 5m.
- Cumulative Trades chart: prints >3000 contracts on SIZ0. Levels at the max/min and at prints with positive OI change (new money).
- No setups with entry or exit; no claims.
- Data: tick prints + DELTA + OI + FP.

## 31. 4 useful tricks of Big Trades
URL: https://atas.net/ru/blog/4-poleznye-fishki-indikatora-big-trades/
- Big Trades aggregates a sweep of many fills into one aggressive trade (green = buy, red = sell). Auto min/max filter, time filter, alert.
- Context checks for each big trade:
  - How many price levels it swept (from 2 to 20+ by instrument; many levels = no limit resistance).
  - Large limits nearby (DOM Levels).
  - Where price goes afterwards.
  - Does OI rise (opening) or fall (closing)?
- Examples on Si:
  1. Big sell sweeps several levels, pushes price down, OI rises: short with it.
  2. Big buy barely moves price, and the trend then goes the other way: fade it (short).
  3. In an uptrend, a big buy absorbs limit sells while OI falls and price keeps rising: no trade, wait for confirmation.
  4. Big sell sweeps levels; later price retests the seller level and bounces down: short on the retest.
- Entry, stop, target: n/s. Combination: Big Trades + DOM Levels + OI (+ Delta, Volume, Market Profile, RangeUS chart). No statistics.
- Data: tick prints with aggressor side + OI + DOM.

## 32. Two indicators for finding levels (Maximum Levels, Dynamic Levels; 2017)
URL: https://atas.net/ru/blog/2-indikatora-opredeleniye-urovnei/
- Maximum Levels: the strongest levels per period, up to contract scale. Basis: volume / delta / time / bid / ask / trades. Low CPU cost.
- Dynamic Levels: historical and intraday levels plus value zones; alerts when price approaches a level.
- Examples are descriptive only: at a level, price may consolidate, break and get absorbed, or break and trend. Delta is easier to read on M1.
- No rules or claims. Data: volume at price (+ DELTA for the delta basis).

## 33. Volume levels (Maximum Levels, 7 periods)
URL: https://atas.net/ru/blog/obemnyie-urovni/
- Maximum Levels at 7 periods together: current/previous day, current/previous week, current/previous month, contract. Longer periods give more important levels.
- Setup 1, breakout (H1, 6E):
  - The 1st candle closes beyond the level and the 2nd candle confirms.
  - Both are trend candles (body larger than wicks).
  - Trade with the breakout; entry, stop, and target n/s.
- Setup 2, bounce (H1):
  - A reversal candle (e.g. hammer) at the level, then a 2nd confirming candle.
  - Enter in the reversal direction.
  - Stop beyond the extreme of the confirmation candle; trail behind new candle extremes.
- No claims. Data: OHLCV + volume at price.

## 34. VWAP
URL: https://atas.net/ru/blog/vwap/
- VWAP = Σ(price×volume)/Σvolume, daily reset recommended. 5 lines by default (VWAP ± 2 SD bands each side; multipliers configurable). TWAP mode also available.
- Setups:
  - Flat day (VWAP roughly horizontal; AAPL 5m): buy near VWAP, exit near the upper SD band. Stop n/s.
  - A crossover alone is not a signal; wait for price to hold above or below (duration n/s). A steep VWAP brings many false crosses.
  - Trend day long (price above an upward-sloping VWAP):
    - Buy the first pullback to VWAP after the open; add on each later pullback.
    - Use a trailing stop; target n/s.
    - Switch the SD bands off: do not exit just because price is stretched.
  - Trend day short: the mirror image.
  - Gap away from VWAP that never returns: do not trade crossovers; take the first pullback toward VWAP.
  - GCZ0 5m example: single prints pre-US session; no 5m close below VWAP in the US session; Big Trades buying at each new high; elongated profile with POC and VA migrating up; close near the high.
- Combinations: VWAP + SD bands (flat days); + fixed volume profile (day-type confirmation); + Big Trades. No numbers.
- Data: OHLCV (+ tick prints for Big Trades, volume at price for the profile).

## 35. Initial Balance indicator
URL: https://atas.net/ru/blog/indikator-initial-balance-kak-ispolzovat-nachal/
- IB = high/low of the first session hour. Lines: IBH/IBL, ×2 (IBH2/IBL2), ×3 (IBH3/IBL3). Custom session start available; Session Color gives an IB per Asia/EU/US session.
- Day types (Steidlmayer):
  - Trend day: range well over 2× IB, one direction from the open.
  - Normal day: little extension; buy IBL, sell IBH; breakouts don't work.
  - Neutral day: extensions on both sides fail.
  - Normal variation: extension up to about 2× (IBH2/IBL2).
- Rules:
  - Narrow IB (threshold n/s, judge per instrument) means likely expansion or a trend day, especially near support/resistance.
  - Wide IB means a range is likely.
  - Open and IB above the prior VA is bullish; below is bearish.
  - Extensions in the 3rd half-hour often fail and reverse.
  - An open-drive often becomes a trend day.
  - Compare first-hour volume with the previous week's average.
- Examples: Polyus 10m (each IB opens above the previous one: bullish); ES 5m (narrow IB, failed pushes, then a break of IBH to IBH2).
- Euro Bund IB = 07:00-08:00 GMT. No statistics. Data: OHLCV + session times.

## 36. How to use the Moving Average
URL: https://atas.net/ru/blog/kak-ispolzovat-indikator-moving-average/
- Types: SMA, WMA, EMA.
- Lengths by trend horizon:
  - very short 5-13; short 14-25; medium-short 26-49; medium 50-100; long 100-200.
  - "Ideal" length = (cycle + 1)/2.
  - Common lengths: 22/11/5; 39-week; 200-day.
- Setups:
  - A. Close-above-SMA(22) = buy, close-below = sell, always in the market (BABA 5m). Many false signals.
  - B. SMA(5)/SMA(10) cross. Optional filter: enter only when price has closed beyond both MAs.
  - D. Turning points of the MA (Nikkei 15m, SMA(5)) as support/resistance levels.
- Backtests, BTCUSD 1h:
  - close vs SMA(50) reversal: about 700 trades, profit factor about 1.0, so it loses after costs;
  - SMA(9)/SMA(18) cross (exit rule references SMA(50), likely a typo): profit factor about 1.2, which costs may erase.
- Murphy cites a Merrill Lynch study (1980s): SMA better in 10 of 13 markets.
- Combination: MA + cluster analysis + Smart Tape. Data: OHLCV.

## 37. Choosing indicators by trading style (scalp / intraday / swing)
URL: https://atas.net/ru/blog/indikator/
- Scalping, M1, 6E, with Dynamic Levels Channel (POC/VAH/VAL) + Delta:
  - Breakout: POC broken on positive delta, then a retest on positive delta: long.
  - Bounce: POC holds on the first bounce and on the second retest: long.
  - Stops tight, targets a few ticks; exact values n/s.
- Intraday, M5-M15: Cluster Search + Big Trades. Big Trades levels act as support/resistance; trade the end of a correction or the start of an impulse at them (moves lasting hours).
- Swing, M30-D: pin bar + TPO/Profile.
  - Volume mostly in a long upper wick: bearish (CL, 12 May).
  - POC at the bottom of a long lower wick: bullish (GC, 12 Mar).
- No numbers. Data: OHLCV + DELTA + FP.

## 38. Which indicator suits best (tape, OI, Big Trades, Cluster Search, footprint, profile, IB)
URL: https://atas.net/ru/blog/kakoy-indikator-luchshe-vsego-podkhodit/
- Tools:
  - Smart Tape (size filter + alerts).
  - OI Analyzer (FORTS only, real time).
  - Big Trades (autofilter, last 7 days).
  - Cluster Search (e.g. bid >= 100,000 shares; ask >= 100,000).
  - Delta, footprint, Volume Profile/TPO, Weis Waves, IB, VSA.
- Examples (no stops or targets):
  - MX 1h: huge green clusters = buying climax, then a decline a few hours later.
  - Baidu 5m: gap down plus Big Trades sells at the open and near the close: short.
  - AAPL 10m: gap up holds above the max-bid level: long bias.
  - 6E (E-mini) 50-tick: market sells absorbed by limit buyers, then a weaker retest with delta-price divergence: reversal long.
  - USD/RUB 3000-tick: failed breakout from the VA, with delta + Weis Waves divergence at the low: return to value.
  - RTS 3000-tick IB:
    - Short after a close below the upper IB boundary (fading buyers; 2 inside bars with selling delta).
    - Cover shorts on a wide bar closing at its low that does not follow through, with delta divergence.
    - Long on a higher low with no new sellers.
- Claim: with reward:risk above 3:1, a trader can be wrong over 50% of the time and still profit (general arithmetic, not a test).
- Data: tick prints, DELTA, FP, OI, DOM.

## 39. MACD + volume analysis
URL: https://atas.net/ru/blog/indikator-macd/
- MACD(12,26,9). Appel's sets:
  - fast market 6/19/6; medium 13/26/9; slow 19/39/9.
  - A faster MACD for buys and a slower one for sells.
- Rules:
  - Line/signal crosses are not mechanical. In the 6E daily example, filtering with SMA(12)/SMA(26) on price cut trades and helped (no numbers).
  - Classic divergence (6E 15m): the 2nd price high is higher while the 2nd MACD peak is lower, AND MACD crosses zero between the peaks.
  - Slope table:
    - rising below 0: open long; rising above 0: take profit;
    - falling above 0: open short; falling below 0: take profit.
  - A new MACD high or low over 2-3 months on daily = strong trend.
- RTS 15m with Volume + Big Trades:
  - Levels drawn at the high and low of abnormal-volume bars (the first 5 minutes of the session).
  - No shorts while MACD is below 0 and price only slightly closes below the level; a small long scalp with a stop beyond the level.
  - Big Trades buys followed by sells block longs.
  - A close below support plus a MACD zero cross plus Big Trades market sells: hold shorts longer.
- Data: OHLCV + tick prints (Big Trades).

## 40. Introduction to ATAS: advantages of its indicators (catalogue)
URL: https://atas.net/ru/blog/znakomstvo-s-atas-preimuschestva-rabotyi-s-indikatorami/
- Volume and delta family:
  - Bar's Volume Filter (e.g. ES hourly > 50,000).
  - Bid Ask; Cumulative Daily Volume (midnight reset).
  - CVD (session or continuous); Delta (with filters); Volume coloured by delta.
- Footprint and profile family:
  - Cluster Search (imbalance %, delta, location, bar direction; alerts).
  - Cluster Statistic.
  - Dynamic Levels (VAH/VAL/POC by hour/day/week); Dynamic Levels Channel with trend arrows.
  - Market Profile/TPO (4 modes); Maximum Levels.
- COT: weekly, lagged.
- Order flow family:
  - Big Trades; Adaptive Big Trades (top 10).
  - CVD Pro (Market Power) / Multi: CVD filtered by trade size, for small-vs-large divergence.
  - DOM Levels (heatmap).
  - OI Analyzer (needs intraday OI; MOEX and some crypto).
  - On Balance Open Interest (OBV-like on OI; rising = buyers).
  - Order Flow; Order Flow Rhythm.
  - Speed of Tape (an MA autofilter highlights spikes).
  - Spread Volumes (blocks of trades while the spread is unchanged).
  - Tape Patterns; Trades Track.
- Other:
  - RT Indicator; External Chart; HRanges (ranges from local extremes of 5 candles); DOM.
  - Stacked Imbalance: imbalance %, default 3 adjacent levels, min-volume filter; bounce zones.
- No setups or claims.

## 41. Aroon + cluster charts (with backtests)
URL: https://atas.net/ru/blog/indikator-aroon/
- Aroon (Chande):
  - AroonUp = (N - bars since highest high)/N × 100; AroonDown uses the lowest low the same way. Default N = 10.
  - Oscillator = Up - Down.
  - Up crosses above Down = trend start.
  - Up at 70-100 with Down at 0-30 = uptrend.
  - Both low and crossing often = flat.
- Mechanical test: reverse on each cross at the next bar's open, 1 contract, no stop or target.
  - CL 10m, 25 days: 92+92 trades, +$3.91 total (about 2c per trade, roughly the cost of commission).
  - BTC Range XV(10), 122 days: 788+787 trades, -$34,530 (about -$21 per trade per BTC).
  - MES Renko(6), 52 days: 590+590 trades, +$349 (about 30c per trade; Renko open prices make it unreliable).
- Gold, discretionary: Aroon goes flat, then Down crosses above Up. Clusters show a selling climax, then a green buyer cluster: cover the short early. A big seller near 1800 (market buys at highs with weak closes) means short before Aroon confirms.
- Filters: higher-timeframe direction; shorts at resistance, longs at support. Data: OHLCV + FP/DELTA.

## 42. Super Trend (with backtests)
URL: https://atas.net/ru/blog/super-trend/
- Super Trend: ATR-based trailing line; 2 parameters, values not stated in the text.
  - Close below the line = downtrend; close above = uptrend.
- Backtest: reverse on the flip at the next bar's open, always in the market.
  - GC 5m, 111 days: 874 sells -83.6 pts, 875 buys -29.9 pts; average -6 ticks per trade; about $9.6k commission on top. Disappointing.
  - ES Range 8, 230 days: 598 trades, about +1 tick average before costs, i.e. about zero. Longs positive, shorts negative.
  - ES 30m, 1000 days:
    - All trades: 2463, average -1 tick.
    - Longs only: 1232 trades, about $46k gross / $39.2k net.
    - Buy-and-hold: about $96k, more than double.
  - GC Renko(6): about +$230 per trade (inflated by Renko construction).
  - BTC Bybit Renko(12): about +$90 per trade, >$100k, called "suspicious".
  - BTC Volume-500 bars: about +$29 per trade, roughly equal to commissions.
- Conclusion: not viable alone with defaults; Renko backtests are biased; slippage is ignored.
- Suggested filters: multi-timeframe agreement; support/resistance; clusters / Imbalance / Cluster Search / Tape Patterns.
- Data: OHLCV.

## 43. Volume analysis basics
URL: https://atas.net/ru/blog/analiz-obemov/
- Tools:
  - Tick vs real volume.
  - Footprint (400+ variants); Cluster Stat.
  - Horizontal profile: balance vs imbalance.
  - Vertical volume with bid/ask, delta, and CVD: effort vs result.
  - Big Trades, Imbalance, Time & Sales.
- VSA-style patterns (no stops or targets):
  - Demand deficit: a slow rise on falling volume into resistance: sell.
  - Supply shortage: a slow drop on falling volume into support: buy.
  - Absorption: big buy volume with no rise: sell.
  - Climax: extreme volume spike = far from fair value.
- BTC (BitMEX), daily, Jun-Jul 2019:
  - Buying climax on the break of 12,500.
  - On the 10 Jul retest, green clusters at the top (trapped buyers) and red dominating the body: expect a decline.
  - Time the entry with DOM or the tape.
- Data: OHLCV + DELTA + FP + tape; DOM for timing.

## 44. Cluster analysis vs CCI
URL: https://atas.net/ru/blog/klasternyy-analiz-vs-cci/
- CCI (Lambert): based on typical price (H+L+C)/3.
  - ±100 = strong trend; ±200/300 = extreme.
- Colby, DJIA daily 1928-2000, with reinvestment and no costs:
  - #1, CCI(14): long above +100, exit below +100; short below -100, exit above -100. $100 became +$10,816.84; average 12.49 days between trades; edge faded late in the period.
  - #2, CCI(2) zero-cross, always in the market: $100 became +$1,238,397.90; average 3.61 days between trades.
- Woodies CCI Zero-Line Reject (3-15m): red bars and CCI hooks down near 0 = short; blue bars and a hook up = long. Brent 5m on MOEX. Hook, Vegas, Famir, Ghost, and trendline-break patterns named but not described.
- BTC 3m with clusters:
  - False break of the 9300 round level, then a red cluster (delta flip); CCI turned one bar earlier.
  - Test of the previous profile's max-volume level, delta flips green to red together with a CCI sell: short with a tight stop.
- CCI is used as confirmation for cluster signals. Data: OHLCV + DELTA + FP.

## 45. Range charts + cluster analysis + volume levels
URL: https://atas.net/ru/blog/range-grafiki/
- Tools:
  - Dynamic Levels POC (basis bid/ask/trades/delta/time; daily mode; VA optional; alerts).
  - Bid/ask ladder footprint; Cluster Statistic (imbalance about 20% in the example); Delta.
  - Range US (0/45/15) chart; do not copy the settings across instruments.
- RTS (RIH1) 5m, 26 Feb 2021:
  - Short: on a test from below, limit sells absorb all market buys.
  - Long breakout: before the break, limit buys absorb sells; the break candle has strong positive delta; buy the retest of the broken level when a buyer pushes.
  - Reversal: a candle with about 20% buyer imbalance, then buyers lose control to limit sellers.
- Delta divergence rules:
  - Negative delta with price not falling = expect a rise.
  - Positive delta with price not rising = expect a decline.
- Range charts show balance zones; trade the breakout from balance.
- No stops, targets, or numbers. Data: FP + DELTA.

## 46. Voss Predictive Filter (with backtests)
URL: https://atas.net/ru/blog/voss-predictive-filter-indicator/
- VPF (Ehlers, TASC 2019, "negative delay" filter): blue line vs red line. Blue crosses above red = buy; below = sell. Parameters n/s.
- Backtest: always in the market, entry at the next bar's open.
  - Brent: 7 signals, mixed, profits outweigh losses (qualitative).
  - ES 5000-tick, 100 days:
    - About 1050+1050 trades.
    - Net 112 points = $5,600 gross vs $11,550 commission, so a net loss.
    - Longs only: about $6.8k net, but buy-and-hold made about $19.35k.
  - GC Range US 4/10/16, 113 days: about 1146 trades, 318.6 points ($31.8k gross, $12.6k commission). Unreliable because of range-bar opens.
- Discretionary:
  - GC 10m: clusters confirm VPF signals one bar later.
  - 6E Volume-300 with Speed of Tape (delta mode): a buyer near the level, then balanced delta with no progress = short.
- Conclusion: any edge is likely eaten by costs. Data: OHLCV (+ DELTA/FP for the comparisons).

## 47. Top 10 support/resistance indicators
URL: https://atas.net/ru/blog/top-indikatorov-urovnej-podderzhki-i-soprotivleniya/
- Ranked list:
  1. Market Profile: POC, thin profile, "steps" at the VA edges; Maximum Levels, Dynamic Channel, F3 tool.
  2. DOM Levels: limit-order heatmap; needs Level II.
  3. Psychological / round levels (Round Numbers indicator; BTC 20/25/30/50k false breaks).
  4. Stacked Imbalance: defaults, BTC 30m on Binance; tune manually.
  5. Fair Value Gap: 3 candles with a wide middle; a thin profile inside = dominance.
  6. Trendlines / channels.
  7. Margin Zones: from tick value and maintenance margin. CL: $10 tick, $5,184 short margin, zone about $77.40.
  8. Linear Regression Channel (dev = 2; period n/s).
  9. Volume-based S/R Zones (multi-timeframe, confirmed on close; GC 30m found 3 resistance / 5 support zones).
  10. Fibonacci (38.2 / 50 / 61.8).
- Trading approaches: bounce, breakout, false breakout, retest. Examples:
  - Profile step + big DOM bids reversed an impulse.
  - 50% Fibonacci + thin profile as resistance.
  - About 5000 contracts per minute near a trendline low = climax.
- Ranking is subjective; no statistics. Data: volume at price, FP, DOM, OHLCV, contract specs.

## 48. Six Cluster Search presets
URL: https://atas.net/ru/blog/6-nastroek-indikatora-cluster-search/
- Preset files are downloadable only (numbers not in the text). Categories:
  - Medium volumes: participation as the market leaves balance.
  - Extreme volumes: roughly the top 5%; big entries or exits, stop clusters; short-lived effect.
  - Imbalance: 70% threshold in the 6J example.
  - Large delta: above average.
- 6J 1-min observations:
  - Large clusters often come before a stop, correction, or impulse.
  - Imbalance clusters come near the end of an impulse.
  - Large-delta clusters come before a reversal or pause.
  - Use them for partial profit-taking and for trend re-entries after a correction.
  - Overlapping cluster types = stronger intraday levels.
- Settings vary per session. No claims. Data: FP + DELTA.

## 49. Cluster Statistic basics (part 1)
URL: https://atas.net/ru/blog/cluster-statistic-basics/
- 15 rows: Asks, Bids, Delta, Delta/Volume%, Session Delta, Session Delta/Volume%, Max Delta, Min Delta, Delta Change, Volume, Volume/Second, Session Volume, Trades Count, Height, Time. Alerts on values (e.g. delta > 200).
- Scaling-in ideas (no numbers):
  - Add to a long on a break of resistance with positive delta and rising volume.
  - Add on a pullback to support while Session Delta stays high.
  - Add to a short on a support break with a trades-count spike plus delta and volume.
  - Use a delta > 200 alert as a long entry filter.
- Data: DELTA + FP + tick timestamps.

## 50. 7 footprint methods with Cluster Statistic (part 2)
URL: https://atas.net/ru/blog/7-footprint-analysis-methods-with-cluster-statistic/
- The 7 methods:
  1. Abnormal-volume bar → its POC (via Market Profile). Hold above after a retest = long, stop below the bar. In a downtrend, rejection below the POC = short, stop above the bar.
  2. Strongly positive delta + rising volume at support, price holds above that bar = long, stop below the bar or recent lows. Mirror for shorts (example resistance 1.10100).
  3. Session Delta:
     - Steady rise with price = trend; buy pullbacks.
     - Divergence: Session Delta keeps rising while price consolidates, then turns down = bearish warning; the mirror is bullish.
  4. Max Delta bar on a pullback after a low, price holds above it = long, stop below the bar (mirror for shorts).
  5. Min Delta bar at support (e.g. 1.3247) with rising volume, price holds above = long, stop below; in a downtrend, a break below a mid-move Min Delta bar = continuation short.
  6. Delta/Volume%:
     - Rising with volume at support = defence, upside expected.
     - Falling sharply with rising volume at resistance = reversal down.
  7. Trades Count:
     - A spike with positive delta and volume = bullish reversal.
     - Sharp drop after a long rise = weakening.
     - An abnormal trade count on the final push, then a reversal with rising trades = end of the trend.
- Exits:
  - Delta flips negative in a buyer zone.
  - Session Delta flattens.
  - Trades Count falls over several bars.
- No thresholds or claims. Data: FP + DELTA + trade count.

## 51. Volume Profile: how the profile indicator works
URL: https://atas.net/ru/blog/volume-profile-kak-rabotaet-indikator-profilya/
- TPO and Profile modes: Profile / TPO / Profile and TPO / Profile over TPO.
  - Profile basis: volume (default), trades, time, delta, bid×ask.
  - TPO sub-period: 30 min (classic).
  - The TPO POC differs from the volume POC because one big trade skews volume but not time.
- Examples:
  - XBTUSD (BitMEX) daily profile:
    - The high-volume area about 6700 (25 Nov) seen as "cheap".
    - The decline slows above the round 7000: long.
    - Stop below that high-volume level; moved to breakeven after the rise to about 7500.
    - Target n/s.
  - Brent (MOEX) H4 delta profile: strong positive delta at daily highs followed by a fall = warning; day 3 with price falling and negative delta growing = bearish regime.
  - GAZP: the closing auction spikes the volume profile, so use a trades or time profile instead.
- Time profile suits range, Renko, and tick charts. No claims. Data: volume at price; DELTA for the delta profile.

## 52. Session Volume Profile
URL: https://atas.net/ru/blog/indikator-session-volume-profile-kak-primenyat/
- SVP: Period = Custom with Begin/End times (e.g. US 13:30-20:00 UTC). Also: Anchored Market Profile, F3 tool, ETH/RTH/Custom trading hours, a delta display, and Scale (level merging).
- Example on Dow futures: the US-session POC acted as support in the next Asian session, and the US VAH as resistance in the next European session. Illustrations, not a tested rule.
- Mentions SMC "Kill Zones": EU-session traders target Asian liquidity pools (no times given).
- Entry, stop, target n/s. Data: volume at price + session times.

## 53. Futures trading built on options (GEX / MenthorQ levels; English page)
URL: https://atas.net/blog/futures-trading-built-on-options/
- Levels:
  - GEX: dealer net gamma, expressed as futures contracts to hedge per 1% move.
  - Net GEX > 0: hedging stabilises price, so favour range and mean reversion.
  - Net GEX < 0: hedging amplifies moves, so favour breakouts and directional trades.
  - Gamma flip / High Volatility Level: where Net GEX changes sign.
  - Call Resistance (call wall) and Put Support (put wall).
  - 0DTE levels, blind spots, expected move.
- Setups:
  - Fade at Call Resistance with large positive GEX above it: tight stop above the zone, footprint absorption as confirmation.
  - Breakdown below Put Support into negative GEX: continuation.
  - Cross of the HVL into negative gamma: breakout acceleration.
  - 0DTE-level reversal confirmed by order flow.
- No numbers. MenthorQ guest/promo piece. Data: options chain (OTHER) + FP/DELTA for confirmation.

## 54. Fixed Range Volume Profile review
URL: https://atas.net/ru/blog/fixed-range-volume-profile-obzor-indikatora/
- FRVP (Anchored Volume Profile): fixed between Begin and End points. Shows POC, VAH/VAL, stats; optional bid/ask split; Scale.
  - Compared with Visible Range, Fixed (Ctrl+F3), F3, Volume Profile & TPO, Session VP, Anchored VWAP.
- Examples (no rules):
  - NDX: a local POC acted as resistance after a gap; a profile "step" acted as resistance.
  - DAX: the POC of profile A-B for a long entry, the POC of C-D for a short.
  - Gold: confirm the trend with an MA, find an HVN as support (near 2990, a round number), wait for the pullback, enter with the trend. Red clusters on lower wicks = buyers' stops being run.
  - BTC (Binance): a failed HVN = caution.
- Combinations: FRVP + CVD / Speed of Tape / Big Trades / DOM Levels / footprint / MA. No claims.
- Data: tick prints, FP, DELTA, DOM.

## 55. Custom indicator with an AI agent (ATAS)
URL: https://atas.net/ru/blog/custom-trading-indicator-ai/
- Indicators the AI agent coded (configurable):
  - Central Thin Imbalance (BTCUSDT, $10 tick step, M5): a thin zone inside the candle body away from the open/close (25% of the body), low volume, one side dominant.
  - Chandelier Exit: 2 copies, short and positional (BNBUSDT perpetual).
  - CVD divergence: price makes a higher high while CVD does not = bearish arrow; the mirror at lows.
  - Absorption at extremes: abnormal volume at a high or low with no continuation over the next 2 bars.
  - Stacked imbalances: 3+ consecutive levels at a 3:1 ratio; the zone extends until price revisits it.
  - VSA: volume up vs the previous bar while the spread narrows (filter: volume above the N-bar average).
  - Previous-day POC: label the first touch as a bounce or break within 5 bars.
  - Volume-confirmed breakout: N-bar high/low channel; the breakout bar's volume must exceed the N-bar average.
- The article reports no results and warns about in-sample bias. Data: OHLCV, DELTA, FP.

---
All 55 pages read successfully; no page failed.
