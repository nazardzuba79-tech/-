# ATAS KB — group g9: price patterns, TA, SMC/ICT, market structure, levels, general strategies (blog)

Notes are written in own words (paraphrase) from atas.net blog pages, read 2026-12-02. No profitability numbers are invented: where an article gives none, it says so.
Data tags: [OHLCV] bars only; [DELTA] aggressive buy/sell volume; [FOOTPRINT] volume at each price inside a bar; [DOM] order book; [OI] open interest; [TAPE] time & sales.

---

## 1. Intraday levels — https://atas.net/ru/blog/vnutridnevnyie-urovni/
- Idea: strong intraday levels = Dynamic Levels (delta mode) + "traps" found by Cluster Search; confluence with round numbers is a plus. Range chart is used to remove noise. Example: 6E (Euro FX futures, CME).
- Dynamic Levels settings: Type = Delta; Period = Hourly; Filter = 100 (only levels with strong delta imbalance); value area hidden, only levels shown.
- Cluster Search "sell trap" (for longs): min value 50, delta filter -80 (aggressive selling) on a BULLISH candle, colour red. "Buy trap" (for shorts): min 50, delta +80 on a BEARISH candle, colour green. Alerts can be enabled.
- Long: sell trap coincides with a dynamic level, ideally at the end of a down move. Stop below signal bar low, then trailed under each new bar low. Target not specified. Short = mirror (stop above signal bar high, trail above highs).
- Entry price, range-bar size, target: not specified. No win-rate claims (disclaimer only).
- Data: [DELTA] + [FOOTPRINT].

## 2. False breakout — https://atas.net/ru/blog/lozhnyiy-proboy/
- False breakout: price crosses a level (horizontal S/R, pattern boundary, round number, trendline, Fibonacci, channel) without follow-through and returns. Linked to stop hunting; Wyckoff spring / upthrust = false breakout.
- Common filter "next candle closes beyond level" is called unreliable on its own.
- Trend filter: in an uptrend trade failed breakdowns (long); in a downtrend trade failed breakouts up (short).
- Entries: aggressive = right after the candle that pierces the level and reverses; conservative = on a large green (buy) cluster at the level at the end of the formation. Stop/target not specified (mentions stops are commonly under prior bar low).
- Multi-TF: spot the false breakout on higher TF, trigger on lower TF with Speed of Tape in delta mode (sell-speed spike at the level, then positive delta on next bar). Alternatives for confirmation: cumulative delta, Cluster Search. ATR(1) to show day volatility; volume/market profile for trend vs balance.
- Examples: BTC round numbers 30k/40k; open-drive false break of prior session high/low; EUR/USD futures.
- Claims: qualitative only ("false breakouts happen every day", series of false breakouts often precede a true one). No numbers.
- Data: [OHLCV] for levels; [DELTA], [FOOTPRINT], [TAPE] for confirmations.

## 3. Playbook (7 steps of trade review) — https://atas.net/ru/blog/playbook/
- Playbook concept (Mike Bellafiore, SMB Capital): written catalogue of one's best setups, reviewed daily. 7 steps: global picture, intraday news, intraday technical/cluster analysis, tape reading, written plan per setup, risk management, written review.
- Named setups without rules: Second day play, Trend trend trade, Bullish flag, Fade trade, Trade2hold, Pullback trade, Opening consolidation.
- Second Day Play: after strong news; candidate = prior session moved about ±5% and closed at the session extreme; mark day-1 key levels, extremes and high-volume prices; trade when price holds above/below such a level; size up when broad market moves the same way. Entry/stop/target not specified. Examples on 5-min + daily.
- Euro futures example (5-min): repeated market-sell clusters of a set size at a support low, next candle fails to make a lower low, repeated → possible reversal (absorption).
- Tools: Cluster Search, Smart Tape, Spread Tape, Smart DOM, Speed of Tape, TPO profile, alerts.
- Claims: "about 80% of stocks move with the index" (no source). No win rates.
- Data: [OHLCV], [DELTA], [FOOTPRINT], [TAPE], [DOM].

## 4. Short squeeze — https://atas.net/ru/blog/chto-takoe-short-squeeze/
- Short squeeze: rally driven by forced short covering. Long squeeze = mirror. Short Interest Ratio (SIR, days-to-cover) = short interest / average daily volume; higher SIR → higher squeeze potential.
- Ideal candidate (qualitative): uptrend, high short interest, strong fundamentals, catalyst (news/earnings). Confirmation: breakout with rising volume (Tesla 2019: breakout of consolidation + $1000 round level, weekly chart).
- Entry/stop/exit: not specified. Facts given: Tesla >18% of shares short end-2019, price rose >2.5x. No win rate.
- Data: [OHLCV] + short-interest reports (stocks). For crypto the analogue would be [OI]+[funding], but the article does not say this.

## 5. Choosing stocks in premarket — https://atas.net/ru/blog/kak-vybrat-aktsyy-na-premarkete/
- "Stocks in play" screen before 09:30 ET: average daily volume > 1M shares; premarket volume > 10% of average daily volume; gap > 5% vs previous close. Shortlist about 10 names.
- Hasbro gap-down example: previous local highs/lows as levels; price broke level 1, touched level 2, slowed, bounced to about middle of first bar → short opportunity. Exact entry/stop/target not specified.
- Tools: scanners (Trade-Ideas, Finviz, Benzinga, StockFetcher, MarketChameleon, ChartMill, TradingView, etc.), footprint (POC, single prints), short interest, news.
- Claims: risk:reward of active stocks "much more than 1:3" (no data). No win rate.
- Data: [OHLCV] (+premarket volume), [FOOTPRINT] optional.

## 6. Flat/range trading — https://atas.net/ru/blog/lajfhaki-i-strategii-dlja-torgovli-vo-fljete/
- Flat = price oscillating between nearest extremes; balance in Market Profile terms; volume usually falls.
- Detect flat: VWAP flat; SMA(22) flat with price crossing it; RSI(22) stuck mid-range; Stochastic / Bollinger mentioned without settings. Profile: bell-shaped symmetric = balance; elongated/split = trend. Example 6E 5-min.
- Responsive trades: sell near top, buy near bottom, intermediate target = range midpoint. Initiative trades: trade the breakout; longer the range lasts, higher the breakout probability (claim, no numbers). Stops not specified.
- Copper (HG) daily case: tests of range top on falling volume; lowest-volume green candle = lack of buyers; breakout after clustering near the bottom.
- Claims: price is in flat "more than half the time" (not measured); breakout trades give bigger profit. No statistics.
- Data: [OHLCV]; profile needs [FOOTPRINT]/volume-at-price.

## 7. Fractality / Williams fractals — https://atas.net/ru/blog/fraktalnost-chto-takoe-princip-frak/
- Williams fractal: up fractal = bar whose high is above the highs of 2 bars each side; down fractal = mirror on lows; needs 5 bars (cannot form on last bar). Self-similarity across timeframes; stops cluster beyond fractals (liquidity grab).
- Passive approach (M15–H1): trend filter = today's POC moved up vs yesterday AND price above yesterday's POC. In uptrend place BUY STOP at the 3 nearest up-fractals above price and BUY LIMIT at the 2 nearest fractals below. Size so that several filled orders risk total 1–2% of deposit. Close everything at end of US session. Stop/target not specified. Downtrend mirror implied only.
- Active approach (M5, with Dynamic Levels POC + Value Area 70%): trade only with trend. Bull false break: price breaks a lower fractal, exits Value Area, returns inside → long. Bull continuation: breaks upper fractal and exits VA upward → long. Exit end of US session. Stops not specified.
- Says indicator/pattern analysis is not recommended; prefers volume (footprint, delta, DOM, tape).
- Claims: "more stable" with volume, no numbers.
- Data: [OHLCV] + volume profile ([FOOTPRINT]).

## 8. Types of strategies — https://atas.net/ru/blog/tipy-strategiy-na-finansovykh-rynkakh/
- Strategy must define instruments, entry/exit, sizing, risk. Testing: backtest 2–3+ years and at least about 100 trades; forward/demo 3–6 months; then live with minimal size.
- Holding-period classes: scalping (10–100 trades/day, tick–M5, few ticks), intraday (1–10/day, M5–H1, tens of ticks), swing (1–2/week, H1–D), position (up to 10/year, W–M).
- Market-state classes: trend, retracement, range, breakout, reversal (hardest). Pyramiding, locking, averaging/martingale (called dangerous). Arbitrage example BTC 9100 vs 9700 across exchanges. HFT, Market Profile/volume methods as "professional".
- No setup rules, no performance claims.
- Data: [OHLCV]; volume-profile methods need [FOOTPRINT].

## 9. Unfinished auction — https://atas.net/ru/blog/nezavershennyy-aukcion/
- Finished auction: bar extreme has trades on one side only (no bid trades at the high / no ask trades at the low). Unfinished: both bid and ask trades at the extreme (bid volume at the high, ask volume at the low) → price tends to come back to that price later (no guarantee; in strong trends may never be retested).
- Uses: retest level as S/R; close beyond an unfinished auction in trend direction → continuation; unfinished auction after a decline = sellers weakening → possible reversal. Entry/stop/target not specified. Any timeframe; higher TF → fewer signals.
- Tools: Cluster chart (bid x ask), Cluster Statistic (Ask, Bid, Delta, Delta/Volume, Session Delta, Session Delta/Volume, Volume, Session Volume, Time), Unfinished Auction indicator (min ask/bid volume filter; draws line until price returns), TPO.
- No statistics.
- Data: [FOOTPRINT] (bid/ask per price) + [DELTA].

## 10. How to create your own strategy — https://atas.net/ru/blog/kak-sozdat-svoyu-strategiyu/
- Strategy components: analysis, entry, holding, exit, risk, review. Trend (HH/HL), counter-trend (overbought/oversold), flat (edge to edge).
- Trend example (S&P futures, H1): 5-day flat breaks up; confirmation by higher highs and high-volume levels on Market Profile shifting up; stop and target from ATR (multipliers/period not specified).
- Counter-trend example (Si futures, M5): new low with long lower wick on session-high volume spike; delta shows rising selling (exhaustion); open-interest candle small body with long wicks; long at the low, very tight stop just under the low, target nearest high-volume level, move stop to breakeven when in profit. Called very risky.
- "Margin zones" in stocks: from a heavy-selling zone (negative profile delta) add the exchange risk parameter (17/21/28%) to estimate a forced-liquidation level that acts as S/R. Gazprom: key 203.52, buy retest ~203, target 259.84, stop ~9.3% below (~184.12). Sberbank: base 191.5, target 245.12, stop ~9.3% (~173.69). Apple daily: moves of ~23/31/35% after extreme volume. Worked examples, not tested statistics.
- Claim: ~27M strategies found on Google, most unprofitable. No win rate.
- Data: [OHLCV], [DELTA], [FOOTPRINT] (profile delta), [OI].

## 11. ATAS indicators improve a Forex strategy (ICWR) — https://atas.net/ru/blog/kak-indikatory-atas-uluchshayut-foreks-strategii/
- ICWR (Impulse/Corrective Wave Retracement). Wave = local high to local low; minimum size 40 points on M5, 150 points on H4; a new qualifying wave replaces the old one.
- Fibonacci on wave: 0 (low), 0.25 (lower confirmation), 0.382 / 0.618 (channel), 0.75 (upper confirmation), 1 (high).
- Filter: daily RSI(14) > 50 → longs only; < 50 → shorts only.
- Long: a candle closes inside 0.382–0.618 and price moves back toward 0.75, OR a full candle closes above 0.75. Short: candle closes in channel and moves toward 0.25, OR full candle closes below 0.25. Hard stop 50 points; exit only on opposite signal or stop; no breakeven/trailing.
- ATAS add-ons (discretionary): Delta chart period 30 (new bar every +/-30 contracts of delta), cumulative delta (avoid buying while CVD falls), Stacked Imbalance at 300% ratio; sell limits at seller-imbalance levels, trail to local highs, close at session end (5-min micro EUR/USD M6E); H4 range: trade imbalance levels with Fib exits.
- Claims: 5-min example 3 winning trades with ATAS tools; H4 example 3 wins + 1 breakeven/small loss (anecdotal, tiny sample). Cites Market Profile research: trend days = 9.5% of days. Author: strategy fails in flats. Not a complete system.
- Data: base strategy [OHLCV]; add-ons [DELTA] + [FOOTPRINT].

## 12. Fibonacci and trading — https://atas.net/ru/blog/fibonachchi-i-treyding/
- Retracements 38.2/50/61.8/78.6 drawn from wick extremes; 61.8 "most significant"; break of 61.8 usually means trend change → redraw.
- Internal correction "IP2": touch 38.2, bounce to 14.6 (article's figure; standard is 23.6 — possible typo) → likely move to 61.8; break of 61.8 = prior trend broken. Other IP patterns not detailed.
- Extensions 127.2 / 161.8 (Derrik Hobbs): type 1 single reversal levels; type 2 zone between extensions. Projections (3 points) 61.8/100/161.8/261.8; 161.8 called key reversal from H1 to monthly.
- Fibo zones = clusters of levels from several swings / timeframes (e.g. daily + H4).
- Footprint confirmation: virgin POC or matching POCs near Fib levels; trapped sellers / sell exhaustion inside a Fib zone; enter on bar after exhaustion when POC starts moving up. Discretionary; no exact stops.
- Tools: ZigZag Pro (40 ticks on 10-min gold, 100 ticks on H1), Fibonacci Extensions, mirror levels. Example: micro gold MGC.
- No statistics.
- Data: [OHLCV]; confirmation [FOOTPRINT].

## 13. Candlestick patterns and clusters on M5 — https://atas.net/ru/blog/poisk-svechnykh-patternov-i-klasterov/
- Claim: candle patterns work poorly below H1 (cited "literature", no numbers). Value Area defined here as 68% of day volume.
- Kangaroo tail (Elder; long lower wick): long at the base of the body away from tail; stop around middle of tail; exit if next candles "eat" the tail; higher-than-normal buy volume supports. Target not specified.
- Volume reversal: heavy buying then heavy selling; volume > 2x normal warns of trend change.
- Upthrust: break above day high or VAH, then delta turns negative → short bias. Spring: failed break below VAL, test of tail low fails to go lower → long with small stop. Breakout above VAH with long upper wick and new highs on negative delta → false.
- Cluster S/R: long 1 tick above support (maybe twice); short with limits at high-volume level at day top, tight stop. Stacked imbalance: buyer imbalances = support; seller imbalance at prior-day high = failed breakout trap → short; zones often retested.
- GBP/USD example: spring at VAL with delta still negative; retest with rising volume and positive delta confirms; POC rising bar-by-bar warns of reversal; several buy limits; trailing stops behind prior imbalance levels.
- No statistics.
- Data: [OHLCV], [DELTA], [FOOTPRINT].

## 14. What is scalping — https://atas.net/ru/blog/chto-takoe-skalping-v-treydinge/
- Holding seconds–minutes, few ticks; volatile tight-spread markets (oil, gold, NQ, major FX). Expectancy = winrate*avg win − lossrate*avg loss (ticks/trade); payoff ratio = avg win / avg loss (said to matter more than hit rate because of commissions).
- Candle trend phases: start = growing candles; strengthening = bodies grow; fading = bodies shrink, opposite-side shadow grows, no new extreme; consolidation/reversal = dojis, long two-sided wicks.
- Mini-DAX 1-min example: trade breakouts from consolidation; small candle at end of up-leg → take profit / look for short; double top in range → short with limit order, small stop.
- Heiken Ashi rules: enter at significant levels (S/R, day high/low, round numbers); enter when price leaves consolidation in direction of new colour; exit on first opposite-colour candle. Stop/target not specified.
- Tick-chart cluster approach (NQ, 25-tick bars + delta): max-volume levels form S/R for limit/stop orders; max-volume levels stepping up/down confirm trend; delta changing colour at a trend extreme warns of reversal; price/delta divergence warns of reversal.
- Weis Waves (works worse on time charts): smaller wave volume on second peak confirmed a short. Daily HighLow for tight stops. Speed of Tape mentioned.
- Numbers: example trade 38 ticks in 8 min (Si). Hit rate 55–60% called "very decent". Example week: 40 trades, 24 wins (60%), avg win 4.5 ticks, avg loss 6.5 ticks, payoff 0.69, expectancy 0.1 tick/trade (shows how thin the edge is). "100x per month" internet claims called theoretically possible but very risky. Many scalps ~1:1 R:R.
- Data: [OHLCV], [DELTA], [FOOTPRINT], tick bars.

## 15. Candlestick patterns (with Bulkowski stats) — https://atas.net/ru/blog/svechnye-patterny/
- Pattern definitions and Bulkowski reliability %, as cited by the article (not ATAS-tested):
  - 3 outside up (bull reversal) 74%: after downtrend: black candle, white candle whose body engulfs it, white candle closing above 2nd close.
  - 3 outside down (bear reversal) 69%: mirror.
  - 3 white soldiers (bull reversal) 83%: three long white overlapping candles closing near highs.
  - Takuri / hammer (bull reversal) 64%: at downtrend bottom, small body, lower shadow > 3x body.
  - Belt hold bullish 71%: white candle, no lower shadow, closes near high, at bottom. Belt hold bearish 68%: black, no upper shadow, closes near low, at top.
  - Engulfing bullish 62%; engulfing bearish 79% (second body fully covers first body).
  - Last engulfing bottom (bear continuation) 66%; last engulfing top (bull continuation) 67% (shadows ignored).
  - Doji star bearish / bullish: 68% continuation per Bulkowski (many sources call them reversal).
- Entry/stop/target not given for any. Need confirmation by next candle. Harder on small TFs.
- ATAS enhancement (RTS RIH9 5-min/H4/D): check whether doji/reversal candle sits at max-volume level of daily horizontal profile / Dynamic Levels; Bid/Ask Imbalance clusters at 300%; Cluster Statistic; seller exhaustion + buyer imbalance + confirmation next bar. Improvement is qualitative, no stats.
- Data: patterns [OHLCV]; confirmation [FOOTPRINT] + [DELTA].

## 16. Market analysis and trading plan — https://atas.net/ru/blog/analyz-rynoka-y-torhovyi-plan/
- Top-down: daily first, then H1; trade only when both align. Trend systems in trends, range systems (short targets) in flats.
- Daily: Dynamic Levels (period Monthly, VA hidden) max-volume level rising and price above it → uptrend (BTC example: level kept rising despite deep pullbacks → buy bounces from levels). Erratic Dynamic Level → flat; Fixed TPO & Profile (period Contract) max-volume levels mark corridor edges; trade bounces back into the corridor.
- H1: Fixed TPO & Profile (Current Week), Dynamic Levels (Weekly), two Maximum Levels (Last week, Current week); price oscillates between maximum levels; bounce/break at them in direction of the higher-TF trend → entry (oil example).
- Entry/stop/target numbers not specified. No statistics.
- Data: volume-at-price [FOOTPRINT]/profile + [OHLCV].

## 17. Spinning Top — https://atas.net/ru/blog/kak-torgovat-po-patternu-spinning-top/
- Small body, long upper and lower shadows, open/close near middle; neutral (indecision); colour irrelevant; usually daily. Possible reversal hint only at key resistance after a rally / support after a decline; needs footprint confirmation.
- Strategy: find spinning top on daily → go to intraday footprint (hourly in example) for levels. Gold short example: after spinning top, price pushes above prior high, forms an intraday volume bulge, falls back below it → short on test of the bulge; stop above the bulge; target below the spinning-top candle's low. No numbers.
- DAX 15-min example (long): close above a large green (buy) cluster at 18695; entries on retest / rejection / breakout / breakout-retest candles. Stops/targets not specified.
- Stat cited: Bulkowski ranks Spinning Top black/white #1 and #2 by frequency (not by profitability). No win rate.
- Data: [OHLCV] + [FOOTPRINT].

## 18. Bear trap — https://atas.net/ru/blog/chto-takoe-medvezhya-lovushka-v-trejdinge/
- False move down below support/trendline/prior low/round number, triggers shorts and long stops, then sharp reversal up. Wyckoff "terminal shakeout" at end of accumulation.
- Examples: ES 3-min (close below local low with red sell clusters, then reversal through resistance); BTC daily below $65k and rising channel, close near highs; AAPL gap; LTC dip under $60 round number with negative delta spikes; MSFT (EMA 100 as trend reference); CPI-news trap (5450–5500 range).
- Strategy 1 (aggressive): after false breakdown, long above a red (sell) volume-profile bulge, confirmed by negative delta spikes while price holds above the bulge; stop below the bulge. Strategy 2 (conservative): wait for buyers to "close the trap" — positive delta spike / green clusters — then long; wider stop. Exact levels not specified.
- Tools: footprint, Delta, TPO & Profile, Round Numbers, Volume chart (delta % of volume), EMA(100), Range XV, Market Replay.
- No win rates (mentions ESMA: most retail lose, no figure quoted).
- Data: [OHLCV], [DELTA], [FOOTPRINT].

## 19. Inverted cup and handle — https://atas.net/ru/blog/figura-chashka-s-ruchkoj-v-trejdinge/
- Bearish: rounded top (cup) then smaller weak bounce (handle), neckline across lows; short after neckline break; more sensible in a downtrend. Target sometimes = cup height (FAQ). Stop not specified; proportions not strictly defined; neckline is subjective. Bullish cup-and-handle = mirror (continuation in uptrend). Related: dead cat bounce, H&S without left shoulder, double top.
- Failed example: neckline break followed by rally; a big volume bulge below the pattern was support for a long.
- Tools: footprint (buy/sell clusters, bull traps, absorption), volume profile bulges, delta spikes, economic calendar, DOM Levels, Market Replay.
- No statistics.
- Data: pattern [OHLCV]; confirmation [DELTA], [FOOTPRINT], optional [DOM].

## 20. Wolfe Waves — https://atas.net/ru/blog/kak-pribylno-torgovat-po-volnam-vulfa/
- 5-point pattern (Bill Wolfe), usually a narrowing wedge of points 1–4; entry at point 5. Bullish: point 5 is a new local low, points 2 and 4 above points 1 and 3, price at end of wave 5 should reach a line (the article's text points to the 1–4 line; the classic Wolfe rule is that point 5 pierces the extension of line 1–3 — ambiguous). Bearish = mirror.
- Target (EPA) = line through points 1 and 4, read at ETA = time where lines 2–4 and 1–3(–5) intersect. Conservative target: nearest S/R. Sweet Zone = between line 1–3 and a parallel from point 1 → best R:R.
- Stop: Wolfe had no fixed rule; example: distance to target divided by 2 or 3 (buy 100, target 105 → stop zone about 97.75–98.33); or beyond the reversal formation on a range chart at point 5.
- Trend variant: in an established trend, look for a counter-trend Wolfe wave (often lower TF) as the correction; enter at point 5 for trend resumption.
- Tools: ZigZag, range charts, footprint, volume spikes, profile bulge/max level, DOM Levels.
- Claims: "high reward-to-risk", but pattern is rare and visual so hard to test statistically; no numbers.
- Data: [OHLCV]; confirmation [FOOTPRINT], optional [DOM].

## 21. Megaphone (broadening formation) — https://atas.net/ru/blog/torgovlya-po-patternu-megafon/
- Expanding triangle: highs rising, lows falling; typically 5 touches (3 one side, 2 other; not strict). Neutral, rising volatility; can be pause or reversal; often used by big players for false breakouts. Schabacker (1932): rare and ambiguous.
- Detection: Range XV chart + ATR(period 1) volatility spike; ZigZag/Fractals for swings; Bollinger Bandwidth.
- Reversal inside pattern (gold 5-min): at new high on upper boundary, a sharp positive delta spike (1-min Delta) absorbed by sellers → short; stop slightly above new peak; target near lower boundary.
- Breakout example (BTC Binance Futures): after break above $60k with large buy-limit nearby (DOM Levels), footprint shows seller aggression/buyer weakness → short entry 60,200–60,300, stop above 60,500, target at least the megaphone height below. Sellers stuck at a candle low (close above strong red clusters) → possible upward reversal from lower boundary.
- False-break (AAPL): trend up by moving average; bearish break of second megaphone treated as false; long at low of a candle testing a large volume level; stop/target not specified.
- No statistics.
- Data: [OHLCV], [DELTA], [FOOTPRINT], [DOM].

## 22. Hammer — https://atas.net/ru/blog/pattern-molot-osobennosti-torgovli/
- Hammer: small body, long lower wick, after a decline (bullish reversal). Inverted hammer: long upper wick after decline (bullish or bearish reading). Same shape in uptrend = hanging man. No numeric wick thresholds given here.
- Entry long after hammer or after a confirming bullish candle; stop under hammer low is noted but may be too wide with long wicks; target not specified.
- Cluster Search preset for seller exhaustion in the wick: Minimum Volume 300 (market-specific), negative delta filter, candle direction Bullish (or any), Price Location = Lower wick. Confirm with DOM Levels (visible buy limits under price), Magnifier (M) for clusters, volume profile acceptance zone. Not usable on Range XV (needs time candles).
- Examples: LTC 15-min, BTC 8h inverted hammer (~57,650 / 60k), NQ daily hammer testing high-volume zone below 18,300 breakout; 5-min negative-delta bar closing at its high; AAPL inverted hammer at $170 → trap.
- Stats cited (third-party): Bulkowski ~60% bullish reversal, up to 80% in bull trend after short declines; CandleScanner (S&P 500 stocks daily 1995–2015): hammer frequency ~1% of candles, false signals 20–21%, "large profit" probability 35–44%. Article warns not to build strategies only on candles.
- Data: [OHLCV]; confirmation [DELTA], [FOOTPRINT], [DOM].

## 23. Bull trap — https://atas.net/ru/blog/bychya-lovushka-v-trejdinge-chto-eto/
- False break above resistance; trapped longs' stop-selling accelerates the drop. Key idea: effort (aggressive buying) vs result (no rise).
- Explicit setup (S&P 500 futures 5-min with 15-sec footprint): resistance across local highs 5525; buying spike above 5525 (breakout buyers + short stop-runs); confirmation = price falls back below the bright green buy clusters of the breakout candle and that candle closes in its lower part; optional = large sell limit above price; short; stop above highs 1–3; target near support (5505). Entry timing "when confident" (not specified); R:R not quantified.
- Other examples: NQ 2h at prior high (buy clusters 20900), BTC 15-min at downtrend line, BNB 10-min false breaks of 595 (Round Numbers, Big Trades, Stacked Imbalance), gold, S&P ATH July 2024.
- Tools: Delta, footprint, Stacked Imbalance, Big Trades, Round Numbers, Magnifier.
- No win rate; no guarantee (false breakout can turn real).
- Data: [DELTA] + [FOOTPRINT] essential; [DOM] optional.

## 24. Swing trading — https://atas.net/ru/blog/chto-takoe-sving-trejding-na-primerach/
- Holding days–weeks (Taylor 3-day cycle). Exits: near resistance, trailing stop, fixed R:R 5–10x, etc.
- Limit buys at profile "bulges" (high-volume nodes): futures example buy limits at 5245.00 and 5212.00 with stops 5233.50 and 5199.75 → results −46 ticks and +650 ticks (trail). BTC: limits at two bulges after a rally, stops at thin-profile zones; one took ~2 months to fill.
- Breakout buy-stops: BTC above 40,800 (former support with heavy selling) or above 44,000 (resistance later held from above). Gold 2023: gap above $1863 resistance after bulge at 1833 → buy above 1863, add on further resistance breaks. MSFT daily: break of resistance after retest of high-volume support ~$310, inside bar as pause.
- Pullback short (silver daily): after break of $30, lower highs/lows (ZigZag Pro) + rising volume on decline → short on test of high-volume level ~$31.50.
- Swing Failure Pattern (Thomas Dante): long after false break of prior swing low in an uptrend; short after false break of prior swing high in a downtrend (EUR futures 4H example). Counter-trend SFP long after selling climax (POC 17285), stop below Monday gap and POC. GBP 4H: false break of a prior low where stops sit → long.
- Says DOM too sensitive for swing; MAs/oscillators unreliable (cites MDPI study on MACD/RSI not consistently predictive). Range chart 10 points on ES.
- No win rates; examples only.
- Data: [OHLCV], [DELTA], [FOOTPRINT]/profile.

## 25. Wave analysis basics — https://atas.net/ru/blog/osnovy-volnovogo-analiza-v-trejdinge/
- Elliott: 5 impulse + 3 corrective (A-B-C). Rules (uptrend): wave 2 never below start of wave 1; wave 3 not the shortest of 1/3/5; wave 4 does not overlap wave 1 territory. Also Wolfe, Kondratiev, Weis waves.
- Weis Waves (Wyckoff): sum volume over consecutive up-bars (up-wave) and down-bars (down-wave). Heuristics: large up-wave volume → continuation; small down-wave volume in bull market → uptrend resumes; declining up-wave volumes → demand exhausted; volume spike on down-wave → sellers taking control.
- Examples: DX climax at 104 → short bias on bearish reversals/resistance tests; 6J down-wave 669k contracts for only 21 ticks → selling exhaustion, then bull reaction 26 ticks; BTC 12-wave breakdown (Bitfinex): impulse resumption after correction = entry at start of next trend.
- Range XV recommended (Scale 5 for USD/JPY, 100 for BTC intraday). ZigZag Pro gives volume/time/price per leg.
- Entry/stop/target not specified; no statistics.
- Data: [OHLCV] (bar volume) is enough for Weis Waves; footprint/DOM complementary.

## 26. Channels — https://atas.net/ru/blog/kanaly-v-treidinge/
- Channel = parallel support and resistance (converging = wedge/triangle). Median line often reacts and flips role.
- Strategies: (1) buy at support / sell at resistance, stop "some distance" beyond line; (2) trade breakout direction (weak approach to boundary = momentum fading); (3) breakout retest; (4) after break, project a parallel line one channel-width away and look for long from it. Trend weakening: price stops reaching the boundary; reversal often begins with break of median. No numbers.
- ATAS example BTC futures 1-min near upper boundary: delta spike + long upper wicks (buying climax), bell-shaped profile (range), seller activity, upthrust trigger → short.
- No statistics.
- Data: [OHLCV]; confirmation [DELTA], [FOOTPRINT], [TAPE], [DOM].

## 27. Intraday trading — https://atas.net/ru/blog/intraday/
- Bounce from high-volume levels (ES, gold, EUR futures; 1-min with TPO, 15-min with 6-hour profile, H1 with daily profile): enter on test of high-volume node; stop behind the high-volume area; target not specified; confirm on lower TF/cluster chart.
- False breakout / liquidity grab (GBP, BTC Binance, NQ, cotton; 5/10/30-min): strong negative delta but close above the sell clusters, bullish-engulfing-like footprint, consolidation, then buyers on rallies above broken level → long (bearish mirror).
- Worked cotton example: short 81.80, target 80.20 (160 ticks, ~$800/contract), stop 82.20 (40 ticks, $200) → R:R 1:4.
- Claims: Charles Schwab study cited: 60% of day traders lose money; anecdote about a trader earning ~$20M/yr (unverified). No strategy win rates.
- Data: [OHLCV], [DELTA], [FOOTPRINT], [DOM], [TAPE].

## 28. Level breakouts — https://atas.net/ru/blog/proboi-urovney/
- Support breakout: two local lows define support, point 3 = break below, point 4 = optional retest. Resistance = mirror. Levels: prior highs/lows, round numbers, pattern lines, high-volume profile areas.
- Process: mark levels → enter during breakout or after hold beyond level → stop/target with favourable R:R (numbers not specified). Range X charts suggested (less lag).
- LTC Binance Futures example: bell-shaped profile above $85, break of its bottom confirmed by Stacked Imbalances + accelerating Speed of Tape (delta mode); line from the imbalance used as resistance for stop or retest entry.
- Claims: most breakouts are false (qualitative). No numbers.
- Data: [DELTA] + [FOOTPRINT] (+ [TAPE]); [DOM] optional.

## 29. Parallel channels — https://atas.net/ru/blog/parallel-channels/
- Main channel (lines 1–2) from swing extremes; after a break, a parallel line 3 one channel-width beyond acts as reaction/reversal zone. Bullish case = long bounce from line 3 (descending channel mirror for shorts).
- Index example: on day 3 long from line 3 confirmed by three negative delta spikes with diminishing price response (selling exhausted), b-shaped profile with max volume ~4137 near line 3.
- BNB futures H1 (M30 entry): line 3 set after spike above 310 USD; long after sharp delta shift following panic selling and tests; stop below line 3 at 1/3 or 1/2 of initial channel width. Target not specified.
- No statistics ("best trades of the year" anecdotes).
- Data: [OHLCV], [DELTA], [FOOTPRINT]/profile.

## 30. Magic of 50% — https://atas.net/ru/blog/magiya-50-procentov/
- After impulse A→B, a ~50% pullback raises the odds of trend continuation (claim, no stats). Typical: volume shrinks in pullback and pullback is slower than the impulse.
- Setup: identify impulse, wait for 50% retrace, enter in impulse direction with confirmation; stop not specified ("don't let losses grow" if trend doesn't resume); target allowing trend renewal.
- ES hourly example (ABCD): day A bear impulse breaks prior-day low, day B bounces ~50% → short near B highs (~4020 zone); day C bull impulse breaks prior-day high, day D drops ~50% → long near D low.
- Second example: daily long upper wicks near 50%; 4H volume-spike bear candles, failed low-volume breakouts, bearish engulfing; short on pullback to 50% coinciding with high-volume level.
- Tools: Fibonacci (F8), horizontal level with alerts (F4), Range X, Dynamic Channel, Delta, free-form profile.
- No statistics.
- Data: [OHLCV]; confirmation [DELTA], [FOOTPRINT].

## 31. "Test" in trading — https://atas.net/ru/blog/testirovanie-v-treidinge/
- Test = price reacts from a reference (prior high/low, S/R, MA such as 200-hour or 100-day). Ask who/what/why. VSA (Tom Williams): test of supply = low-volume push into a level shows sellers passive; test of panic selling = revisit on low volume shows selling exhausted.
- Examples: NQ daily ~12800 (low-volume bearish candle = supply test, then above-average-volume bull candles → long); Monday supply probes; EUR 30-min resistance 1.023 (weak sellers then breakout close at high); BTC Binance dip below 23200 on heavy negative delta, recovery, low-volume retest → long bias.
- No exact rules; stat mention: S&P weakest on Mondays since 1950s (chart, no figure).
- Data: [OHLCV] basic; [DELTA], [FOOTPRINT] for confirmation.

## 32. Bounce / dead cat bounce — https://atas.net/ru/blog/otskok-v-treidinge/
- Bounce from support (swing low, trendline, round number, 50% Fib). Touch types: exact, undershoot, pierce/false break. Shapes: V, W, bounce with consolidation. Entries: anticipatory (at level, tighter stop) vs confirmation (after buyers show, wider stop below bounce low).
- Dead cat bounce short: series of progressively weaker bounces from a key level in a bear market → short on intraday break of support or on daily close below; stop above the last (weakest) bounce; target not specified. ETH 3-min (10 Jun 2022): break of 1750 with sharp negative delta spike, wide bear candle closing below, imbalances at 1762 and 1742; stop above 1762; price fell to ~1660. Alt entry: short on rebound to 1750 after dipping below 1742 when delta flips positive→negative.
- Confirmation long (ES 15-min → 1-min): max-volume level turns horizontal, failed sell attempt, shrinking negative delta bars; trigger = close above upper Dynamic Levels channel boundary; stop below lower boundary, then trail. Crude oil: daily trendline ~$97, tick chart in US session, trigger = price above upper Dynamic Levels line with large positive delta bar; stop below lower boundary, trail.
- No statistics.
- Data: [OHLCV], [DELTA], [FOOTPRINT].

## 33. Pin bar — https://atas.net/ru/blog/pattern-pin-bar-pattern-pin-bar/
- Pin bar = long tail candle (bearish: long upper tail; bullish: long lower tail); no strict proportions (subjective). Basic rule: short right after bearish pin / long right after bullish; stop/target unspecified and the article says tweaking them is unlikely to help — "simple pin bar strategies will likely disappoint".
- Improvements: clusters of several pin bars at a level (gold H1 ~1920 lower wicks), volume spikes, context (location at VAH, e.g. NQ H1 ~14600), Big Trades on wicks, delta confirmation (BTC H1 above ~47k), footprint double top with weaker second buying wave.
- ATAS Bar Patterns pin bar config: minimum candle height; maximum body several times smaller than min height; optional filters volume, bid/ask/delta, direction, trade count; alerts. Cluster Search with volume threshold + Price Location = Upper/Lower Wick. Pin bars not identifiable on Reversal charts.
- No statistics.
- Data: [OHLCV] for pattern; [DELTA], [FOOTPRINT] for filters.

## 34. Double top / double bottom — https://atas.net/ru/blog/dvoynoe-dno-i-dvoynaya-vershina-v-treydinge/
- M / W reversal patterns; neckline through intermediate extreme; second extreme can deviate slightly.
- Double bottom (ES 30-min): anticipation = long at support formed by first bottom, stop some distance below first bottom; confirmation = long after second bottom confirmed or neckline break, stop near second bottom.
- Target: measured move AB = BC (often not reached, sometimes exceeded).
- Busted double top (Bulkowski; DAX H1): neckline break down fails → long as shorts cover. Bulkowski: 36% of double tops become busted. DAX example peak move "+44%" as summarized (single example).
- BTC Range XV ~27,300 double top: first top = highest-volume bar, negative delta, bright red cluster; rally back on weak volume/delta; second bear reversal candle with rising volume on negative delta → short, tight stop.
- AUD futures 30-min double bottom near 0.7: panic selling first bottom, wide bull rebound, low-volume bear candle at second bottom, large buy → long.
- Tools: BidAsk, Big Trades, Stacked Imbalance, volume histogram with delta.
- Data: [OHLCV]; confirmation [DELTA], [FOOTPRINT].

## 35. Gaps — https://atas.net/ru/blog/gep-v-treydinge/
- Gap = open far from prior close (gap up above prior close/high; gap down below prior close/low). Causes: session breaks, news, low liquidity, unsuitable tick size (crypto). Dividend gaps. VSA (Tom Williams): strong players may gap past resistance in premarket.
- Gap on breakout: open with gap above prior-day resistance (TSLA 407) = potential long; drop to lower TF (30-sec example) to trade continuation. Gap fill / gap zone as support: buy when price returns into the gap zone. Gap + Morning Star (TSLA weekly, SBER daily): after gap up, price enters gap zone, cluster chart shows selling at 294.30 that fails to push lower → long. Stops/targets not specified.
- Tools: DOM (to explain gap formation), automatic tick size, cluster charts.
- No statistics.
- Data: [OHLCV]; [FOOTPRINT] for confirmation.

## 36. 10 Price Action patterns (English page) — https://atas.net/blog/10-price-action-patterns/
- General: stop usually 1 tick beyond the pattern (or ATR-based); early entry before bar close = more risk; context = trend + key levels.
- 1 Reversal bar: buy above bullish reversal bar in uptrend; sell below bearish one in downtrend (6E H1).
- 2 Key reversal: bullish = 2nd bar opens below prior low and closes above prior high (bearish mirror); best on daily+ (gaps). Buy above bar 2 (or after close above it); sell below bearish bar 2.
- 3 Exhaustion bar: bullish = gaps down at open then closes near high (bearish mirror), usually higher volume on 2nd bar. Buy above / sell below.
- 4 Pinocchio (pin) bar: buy above bullish pin bouncing from support; sell below bearish pin after resistance (false) breakout.
- 5 Two-bar reversal (= engulfing): buy above highest point of the two bars; sell below lowest point (article text says "buy", apparent typo).
- 6 Three-bar reversal: third bar confirms; most conservative; buy above latest bullish bar / sell below latest bearish; cluster data may allow earlier entry.
- 7 Three-bar pullback: three counter-trend bars inside a trend → in uptrend buy above next bullish bar; in downtrend sell below next bearish bar (typo "buy" in text). Volume-profile gap 1.3810–1.3820 cited as support.
- 8 Inside bar: high lower and low higher than previous bar (contraction); breakout orders either side; formal rule section empty.
- 9 Outside bar: range engulfs prior bars; either fade the breakout after impulse fades, or buy breakout for trend resumption (wheat ~670–680, COT used as warning).
- 10 NR7: last of 7 bars has narrowest range → buy break above its high in uptrend / sell break below its low in downtrend; ATR(1) histogram to see compression.
- Targets not specified for any. Explicitly: no proof of profitability, no stats.
- Data: [OHLCV]; enhancements [DELTA], [FOOTPRINT], Big Trades, COT.

## 37. Head and shoulders — https://atas.net/ru/blog/golova-i-plechi-v-treydinge/
- Three peaks, head highest; neckline through intermediate lows. Inverse = mirror.
- Bearish H&S: short on neckline break; stop above right shoulder (peak 3); target = neckline − (head − neckline), e.g. 69.42 − (69.78 − 69.42) = 69.06. ETH 4H example. Inverse: long on neckline break (oil ~68.40, 4H; DAX daily); stop/target not given. Optional: wait for pullback after break (~50% Fib in example) for lower risk.
- Right shoulder above head → pattern spoiled (still weakness).
- Confirmation: ZigZag Pro wave stats (volume, time, delta, ticks) — low selling volume on final down-wave and high buying volume on last up-wave for inverse; Range XV charts; Fibonacci (F8), Ruler (F9); cluster/profile bulges.
- Stats (third-party, cited): Bulkowski (2000) 431 patterns, 500 stocks daily 1991–1996: only 7% not followed by further decline; average decline 23% over ~3 months. Savin (2007): predictive value, no theory. No ATAS-own win rate.
- Data: [OHLCV]; confirmation [DELTA], [FOOTPRINT].

## 38. Magic of round numbers — https://atas.net/ru/blog/magiya-kruglykh-chisel/
- Round levels (00, 50, sometimes 0/5) attract orders. Take-profits cluster at 00; stops around 50 (roughly the 40–70 zone); stop cascades push price level to level.
- Setups (no numbers): breakout scalp ahead of round level (high risk); wait for stops/TPs to be consumed and new orders to appear, then join; trend leg from one round level to the next; watch large orders/volume just before the level (100-contract example); don't place own stops just beyond round numbers.
- Tools: footprint (POC on the level, zero-volume cells hint at stops), OI Analyzer (buyer/seller OI actions), Smart Tape history. Examples gold GCQ9 15-min, RTS RIU9 15-min (136,300–136,500, 138,000).
- Stats (Osler study, FX 1996–1998, six banks): >70% of published S/R levels end in 00, 95% in 00 or 50; ~75% of levels reused next day, effective ~5 more days; TP buy orders at 00 ~8%, TP sell ~12%; cascades at most ~once a week. No win rate.
- Data: [OHLCV], [FOOTPRINT], [OI], [TAPE].

## 39. Combining timeframes — https://atas.net/ru/blog/sovmeshhenie-raznyh-tajmfrejmov-dlja-analiza-rynkov/
- Signal TF + higher trend TF + lower entry TF; trade only with higher-TF trend (fewer trades/commissions, misses counter-trend winners). Pairings (table partly garbled): 1-min signal / 15–30-min trend / tick entry; 15–30-min / 4H / 5-min; H1 / daily / 15-min; daily / weekly / H1. Elder Triple Screen named.
- Confirmation: volume-profile "step" + large resting limits at same level (DOM), run of same-direction market orders in tape at S/R (beware spoofing).
- Si futures case (Mar–Apr 2020): daily trendline through lows broken 24 Mar; aggressive short after lower high (point 1), conservative after lower low (point 2); 10-min: shorts at points 1–2 with stop above local high; cover/trail at failure to break prior low; re-short on failure to exceed day high; add on lower highs. OI context: sellers adding shorts while buyers exit → further decline; individuals kept adding longs while Si fell 7 of 9 sessions.
- Tools: OI Analyzer (buyer/seller OI), CFTC/COT, MOEX trader-type OI.
- No statistics.
- Data: [OHLCV], [DOM], [TAPE], [OI].

## 40. True vs false support/resistance — https://atas.net/ru/blog/urovny-podderzhky-y-soprotyvlenyia/
- Levels: graphical extremes; Pivot Points, Murray; dynamic (MA 50/100/200, Bollinger, Ichimoku); Fibonacci. Verify with cluster chart "maximum cluster" (max-volume price in the candle).
- True breakout checklist (EUR futures M5, 1.1920): max cluster has moved beyond the level; breakout candle's max-cluster volume > previous candles'; candle closes near its high (up) / low (down); max cluster dominated by breakout side (positive delta for up).
- True bounce checklist: max cluster stays on correct side of level; its volume > previous candles'; close beyond the max cluster in bounce direction; bounce side dominates max cluster. Example: hammer with seller-dominated max cluster → wait; next with buyer dominance → long. Entry/stop/target per own system (not specified).
- No statistics.
- Data: [OHLCV], [DELTA], [FOOTPRINT].

## 41. Technical analysis overview — https://atas.net/ru/blog/tehnicheskiy-analiz-ryinka/
- Dow principles (price discounts everything; trends primary/secondary/minor; history repeats). Methods: charts, lines/figures, indicators.
- Pattern list with direction only (no numbers): ascending triangle buy; symmetrical triangle with trend; descending triangle sell; triple bottom buy; cup buy; double bottom buy; double top sell; falling wedge buy; flag buy; pennant with trend; H&S sell on neckline break; inverse H&S buy on neckline break; rounded bottom buy; channel with trend; triple top sell on support break.
- Indicators named without settings: RSI, MACD, Bollinger, Coppock, MA, SuperTrend, CCI, Big Trades, COT/OI, Delta, market profile, footprint (400+ variants), Range XV. Stocks: daily TF suggested.
- No statistics.
- Data: [OHLCV] (+ optional [DELTA], [FOOTPRINT], [OI]).

## 42. Harami — https://atas.net/ru/blog/pattern-harami-v-trejdinge/
- Bullish harami: large bearish candle, then small bullish candle whose open and close are inside the first body. Bearish harami: mirror. Harami cross: second candle is a doji. Often signals a pause rather than a reversal.
- Bullish long (SPY daily): entry on break of second candle's high; stop below first candle's low; target prior resistance. Refinement: enter on retest of a high-volume cluster near the first candle's low (same target, less risk). Bear-trap (false breakdown) context increases odds (qualitative).
- Bearish short (NFLX daily, 21–22 May 2024): entry on break of second candle's low; stop above first candle; target former resistance ~$625 → stopped out next day; author says volume (VSA No Supply/No Demand) would have warned.
- Stats (third-party): CandleScanner: harami on ~4–5% of daily candles, bullish harami false signal 19%; Bulkowski: bullish harami fails 47%; across sources 16–53% losing.
- Data: [OHLCV]; [FOOTPRINT] for confirmation.

## 43. Chart patterns (Bulkowski ranking) — https://atas.net/ru/blog/graficheskie-patterny/
- Bulkowski: ~38,500 pattern instances on 1,000 US stocks (1991–mid-1996, 1999–2004). Patterns symmetric (inverted versions equally valid).
- H&S: target at least head-to-neckline distance; volume highest at head and left shoulder; rank 1st bullish / 6th bearish.
- Falling wedge: two lines with at least 5 touches each; target = height of wide part; rank 18 bull / 21 bear; many failures.
- Tube bottom (2-bar): best weekly; ~18% failure on daily; target ~ bar height; rank 2 bull / 3 bear.
- Broadening formation: ≥5 touches per side; partial move that fails to reach opposite line warns of trend change; rank 6 bull / 10 bear.
- Diamond top: target from widest part; rank 7 bull / 10 bear. Flags: steep trend, parallel lines, ideally several weeks. Double top (4 Bulkowski types). Symmetrical triangle (RTS example).
- Claim: patterns have more potential on daily; small TFs fail more.
- ATAS setup: triangle on Delta chart (new bar every 500 contracts of delta change, adjustable): longs before breakout at 3 points, each = bullish engulfing at max-volume level; stops: pt1 above previous max-volume level (as summarized), pt2 below triangle lower boundary or pt1 low, pt3 at previous max-volume level; target not specified. Same on 30-min candles: one entry at breakout, stop below previous low/triangle boundary (higher risk). Tube top/bottom on ES 15-min.
- Cluster reversal signals: bearish = volume fading at day high, negative delta on high bar, lower max volume than prior bar; bullish = positive delta at day low, rising max volume, selling exhausting at candle low.
- Tools: Delta chart, Dynamic Levels, Volume, Bid*Ask Volume Profile, Cluster Statistic, Daily HighLow.
- Data: [OHLCV]; [DELTA], [FOOTPRINT].

## 44. Hanging man — https://atas.net/ru/blog/svechnoj-pattern-poveshennyj-kak-pravilno-ispolzovat-v-trejdinge/
- After an uptrend: small body at top, lower shadow ≥ 2x body, little/no upper shadow. Daily TF optimal.
- Classic short: next candle closes below the hanging man; stop just above its high; target not precise (math target, prior supports, Fibonacci). Filter: near key resistance + extra confirmation (not specified). Intraday alternative: volume charts (contract count not given) + delta.
- Stats (third-party): CandleScanner (S&P 500 daily 1995–2015): within 5 candles significant decline 30%, rise 14%; within 10 candles decline 40%, rise 13%; frequency ~3%. Bulkowski: price rose (false signal) 59%; profitable 86% when with support break in bear market. Loss probability across studies ~13–59%; accuracy often near 50%.
- Data: [OHLCV]; confirmation [DELTA], [FOOTPRINT].

## 45. Widening spreads — https://atas.net/ru/blog/spread-trading/
- Spread = best ask − best bid. Widens overnight/holidays, at news, level breaks, stop clusters, illiquid contracts, glitches/HFT. Risk: stop triggers, slippage.
- Detection: gaps on range chart when spread > range size; ATR spikes on tick chart (thresholds not specified). Examples: 6E range chart (ATR spike during drop then rise = weak buyers shaken out), BTC Binance below 19300 → bounce at 19275 (F3 profile shows activity), meme-coin short-stop cascade above 8.46 then gap down, DAX night ATR spikes.
- No rules, no stats.
- Data: [DOM] (bid/ask), tick data, [OHLCV].

## 46. Mirror S/R levels — https://atas.net/ru/blog/podderzhka-i-soprotivlenie-zerkalny/
- Support/resistance, zones of overlapping levels, causes (fundamental, big players, technical, psychological, organizational, algorithmic). Mirror level: broken resistance becomes support and vice versa (trapped traders' stops on retest). Round numbers, sloped levels (rays).
- Setup A long (oil futures, 2-min): broken resistance 56.70 as support; set alert; wait for price to enter zone from above; enter when Momentum applied to Cumulative Delta turns up (sellers → buyers). Stop/target not specified.
- Setup B short (oil, 256-tick): after break of support, retest from below; buying pressure dries up → Momentum of Cumulative Delta turns down → short. Stop/target not specified (stops too close to breakout zone get hit).
- Gold 1500-tick ray rejected twice → shorts on approach in falling market.
- Momentum on CVD: add Momentum (Ctrl+I), source = Cumulative Delta instead of Close; period not specified.
- Level tools: Volume Profile max level, Stacked Imbalance, Big Trades, Speed of Tape, Maximum Levels, Dynamic Levels, DOM Levels, Margin Levels; MA(15) only in trends.
- No statistics.
- Data: [OHLCV], [DELTA], [FOOTPRINT], [DOM], tick data.

## 47. Rising wedge — https://atas.net/ru/blog/pattern-voskhodyashhij-klin-v-trejdinge/
- Higher highs and higher lows with converging up-sloping lines; bearish, usually near top of uptrend; can be continuation inside downtrend.
- Short: candle closes below the lower support line; stop just above last high inside the wedge; conservative: wait for retest of broken line. Targets: (1) wedge's tallest height projected down from breakout; (2) parallel channel line one channel-height below; (3) Fibonacci and/or trailing stop.
- Confirmation: volume spike on breakout, profile bulge at top (distribution), negative delta spike (crude oil example), Magnifier footprint of breakout bar, FVG zones as short entries. Examples gold ~$3000 (bulge 2945–2955), NQ H1 Feb 2025, ES range chart.
- Stats (third-party): Bulkowski ~1,400 rising wedges — among worst-ranked patterns, esp. bearish breakouts; ~72% of cases retest the breakout. No win rate.
- Data: [OHLCV]; [DELTA], [FOOTPRINT].

## 48. Support/resistance zones — https://atas.net/ru/blog/opredeliaem-zony-podderzhky-y-soprotyvlenyia/
- Zones (wider than levels): bounce, break or consolidate; flip after break.
- Methods: candle extremes (Tesla 30-min), session/week opens & closes (WTI daily), round numbers, pivots/Fibonacci/Gann, TPO single prints and profile bulges (CSIQ 10-min; mid-profile single print = buyer strength, lost if price passes back through), footprint absorption (MOEX MXM 5-min: 356-contract market sell fails to push lower, limit buying above VWAP, retest → support).
- Dynamic Levels: moving POC + Value Area 70% for chosen period, can be computed by volume/trades/bids/asks/time. Maximum Levels: price of max negative delta (red) and max positive delta (green) for session; also max volume/trades for week/month/contract. Combination: max negative delta coinciding with POC = more significant area. Footprint imbalance at 400%; Smart Tape filter >25 contracts with OI changes.
- E7 10-min example: price fails several times at VAH, falls, bounce at Maximum level; selling bounces with trend was more effective (retrospective).
- No statistics.
- Data: [OHLCV], [DELTA], [FOOTPRINT], TPO, [TAPE], [OI].

## 49. 5 simple reversal models — https://atas.net/ru/blog/5-prostykh-y-rabochykh-razvorotnykh-modelei/
- Reversal shapes V / W / U. Models: (1) Nison candles (hammer, hanging man, engulfing, dark cloud, piercing, harami; Nison advises closing positions rather than counter-trend entries); (2) Bulkowski chart patterns incl. "Big M" qualitative rules (slow small rise → unlikely big breakout; explosive short rise → significant breakout possible; small bounce after big drop → decline continues); (3) harmonic patterns (butterfly, shark, bat; 5 points with Fibonacci ratios, ratios not specified); (4) VSA climax (VTB daily: volume >3x prior days, long candle closing near high, but Smart Tape (>10,000-share filter) shows no follow-through); (5) footprint imbalances / trapped traders.
- Footprint reversal (eBay 5-min): price drops below monthly VWAP on low volume, higher low, close back above VWAP; bar 1 = highest selloff volume, closes off low, red sell imbalance (400%) at the tail; bar 2 lower volume, green, tests VWAP; next bar wide, closes at high above VWAP = confirmation.
- Rules: don't catch exact extreme nor chase; trade only defined rules (local low + positive delta + trapped sellers at bar low); no reversal trades on trend days.
- Confirmation for candles: Bollinger, RSI, Stochastic, envelopes (no settings).
- No statistics in text.
- Data: [OHLCV], [DELTA], [FOOTPRINT], [TAPE].

## 50. Piercing line — https://atas.net/ru/blog/kak-torgovat-s-pomoshyu-patterna-piercing-line/
- After a decline: candle 1 large bearish; candle 2 large bullish opening below candle 1's low and closing above 50% of candle 1's body. Classic on daily stocks; gap requirement makes it rare on intraday futures/crypto.
- Long; optional confirmation: near support, third candle closes above candle 2 close, divergences. Entry at candle 2 close or next open; stop below candle 1/2 low; target prior resistance or fixed distance; trail.
- Examples: NFLX daily near $550; ES Aug 2024 long near high-volume zone 5135–5140 with stop below it; BTC CME daily close above bulge ~15,850; DAX close above bulge ~17,430 with POC above close as caution.
- Stats (third-party): TradingWolf 72.9% confirmation across 4,120 markets (confirm within ~2.3 candles, invalidation ~4.3); Bulkowski rank 21/103, bullish reversal 64%; CandleScanner (S&P 500 daily 1995–2015) frequency 0.50%; outcomes within 5 candles: high efficiency 36.86%, medium 18.21%, low 24.91%, loss 20.02%; FAQ: 64–80% reversal probability across studies.
- Data: [OHLCV]; [FOOTPRINT] for confirmation.

## 51. Trading by signals — https://atas.net/ru/blog/torgovlya-po-signalam-na-rynkah/
- Signal services / copy trading / social trading overview. Costs $30–100/month; Binance copy-trading providers take ~10% of profit.
- Claim scrutiny: Binance Killers claims 92% success; author shows this could be a ~50% real win rate with stops 10x targets. Following 36 Binance copy-trading providers gave a cumulative negative result; none survived long term. Rule of thumb: expected profit ≥ 5x fixed costs; 20% drawdown unacceptable for pros; observed copy-trade stops 15–20% of invested amount.
- ATAS approach: large volume node on market profile → draw level → alert (Telegram) → confirm with volume/price on lower TF.
- Data: [OHLCV], profile; [DOM]/[TAPE] mentioned.

## 52. Supply and demand zones — https://atas.net/ru/blog/chto-takoe-zony-sprosa-i-predlozheniya-v-trejdinge/
- Zone methods (7): (1) Order block (BTC 30-min Binance: strong bull candle, failure above 69k with long upper wick + negative delta, break below 69k on higher volume with negative delta spike; block from body or high-low projected right; short on test + wide bear candle with negative delta spike); (2) FVG (3-candle OHLC gap; BTC 30-min supply near $68k; short on test with positive delta spike being absorbed); (3) Wyckoff accumulation (GOOGL: selling climax below $150 on wide high-volume bars, low-volume automatic rally, secondary test, Phase B, markup; demand zone $149–151.60); (4) Market Profile bulges / thin areas; (5) footprint (BNB ~$586 sell clusters with rising volume = resistance; test ~6h later with buy clusters and rising volume → reversal down); (6) range charts (NQ oscillation around 20337.50 then drop = supply; short on test); (7) order book liquidity (large sell limits below 68,700 BTC).
- General rules: buy at demand, sell at supply; identify → mark → wait for test → confirm → enter; stop beyond the zone; target ≥ stop distance (≥1:1), toward the opposite zone.
- No statistics.
- Data: [OHLCV], [DELTA], [FOOTPRINT], [DOM], tick data.

## 53. Doji — https://atas.net/ru/blog/svecha-dodzhi-znachenie-primery-prakticheskie-sovety/
- Open ≈ close; types Dragonfly, Gravestone, Four-Price, Standard, Long-legged. Dragonfly after decline → possible up-reversal esp. if next candle closes above doji body; Gravestone after rise → possible down-reversal esp. if next closes below body.
- Bulkowski (cited): price behaves randomly after dojis; article: effect "often close to randomness".
- Examples AAPL (doji + upthrust + wide bear candle near $235), USO, gold (EMA 50 trend), BTC (negative delta spike), S&P volume chart near profile bulge. No entry/stop/target.
- Data: [OHLCV]; [DELTA], [FOOTPRINT] for context.

## 54. Triple bottom — https://atas.net/ru/blog/pattern-trojnoe-dno-kak-torgovat/
- Three lows at about the same level after downtrend; resistance through intermediate peaks.
- Long: candle close above resistance; stop below lowest of three lows (some: below third); target = pattern height added to breakout; risk 1–3% of capital. Bulkowski tip: if peak 1–2 > peak 2–3, draw down trendline across peaks and buy its break.
- Triple top short: close below support between troughs (or retest); stop slightly above peaks; target = support-to-peak distance; risk 1–3%.
- AAPL example: support 406, resistance 411, target 416; volume-based stop below high-volume candle 3 = about half the distance. ZigZag Pro delta per down-wave −185k, −73k, −43k = weakening selling. LTC false break of $120. Dow failed pattern (never closed above peaks → no entry).
- Stats (Bulkowski cited): rank 12 of 39; 13% fail to reach breakeven after breakout; 65% throwback. Classic targets give R:R below 1:2–1:3.
- Data: [OHLCV]; [DELTA], [FOOTPRINT].

## 55. Cheat sheets: candle and chart patterns — https://atas.net/ru/blog/chit-listy-po-svechnym-i-graficheskim-patternam/
- Candle sheet (direction only): short/long candles; marubozu green bull / red bear; doji neutral; dragonfly bull; gravestone bear; abandoned baby reversal; bullish/bearish engulfing; piercing bull; dark cloud cover bear (2nd closes below midpoint of 1st); bullish/bearish harami; hammer bull; hanging man bear; inverted hammer bull; shooting star bear; morning star bull; evening star bear; three white soldiers bull; three black crows bear; spinning top neutral.
- Chart sheet: double bottom bull; double top bear; H&S bear (short below neckline); inverse H&S bull; bull flag / bear flag continuation; rising wedge bear; falling wedge bull; symmetrical triangle (breakout either way); megaphone (volatility); channels; dead cat bounce bear; cup & handle bull; bull trap bearish / bear trap bullish; Wolfe waves.
- Management menu: stops beyond local extreme / key level / pattern edge / ATR; targets prior extreme / key level / R:R / trailing; confirm on lower TF or footprint, Delta, Bid & Ask.
- No numbers or statistics.
- Data: [OHLCV]; [DELTA], [FOOTPRINT] for confirmation.

## 56. Bearish pennant — https://atas.net/ru/blog/pattern-medvezhij-vympel-kak-ispolzovat-v-trejdinge/
- Steep drop (flagpole) → small converging symmetrical triangle (pennant) → break below lower line = continuation short. Flag = parallel channel against trend (different).
- Rules: confirm sharp prior decline; don't enter early; short on a candle close below support confirmed by higher sell volume and negative delta. Stop above upper pennant line or above intermediate local high before the break; alt above POC/VAL of profile. Target = flagpole height projected from the breakout point.
- Examples: crude 30-min, AAPL gap-down flagpole (false upside break traps buyers; gap stops can slip), NQ (after break, sweep of prior lows was bullish → classic stop hit first), BTC below 80k (stop above 79,700/79,900).
- Stats (third-party): Liberated Stock Trader 54% success (vs 82% for inverted cup & handle); other sources 32–72%; article: no clear picture.
- Data: [OHLCV]; [DELTA], [FOOTPRINT].

## 57. Bullish pennant — https://atas.net/ru/blog/bychij-vympel-v-trejdinge-kak-torgovat-s-obemnym-analizom/
- Mirror of 56 in an uptrend: flagpole A→B, converging pennant (R/S), breakout above R.
- Entries: buy stop slightly above R, or above last high forming R, or manual after signal candle closes above R, or on retest. Stop below S or below intermediate low before breakout. Target = flagpole height A→B projected from breakout point C (to D), or trailing stop. Breakout volume spike = genuine.
- Profile use: pennant "convexity" (bell), trigger on VAH/VAL breakout, stop at pennant POC, lower-TF profile confirmation. Footprint/delta for effort vs result; DOM for absorption of sell limits.
- Stats (Bulkowski cited): ~54% of upside breakouts succeed; ~35% reach target. NQ example target ~19,650 not reached first try.
- Data: [OHLCV]; [DELTA], [FOOTPRINT], [DOM] optional.

## 58. Falling wedge — https://atas.net/ru/blog/figura-niskhodyashhij-klin-v-trejdinge/
- Two converging down-sloping lines; typically ≥5 touches (3 support, 2 resistance); classic bullish reversal at end of downtrend; can be continuation (bear market) or consolidation in uptrend.
- Long: confirm downtrend → draw lines → wait for breakout above upper line (higher volume = positive) → enter right after breakout or at open of candle after a signal candle closing above resistance. Stop: slightly below lower line or last local low (WTI example below ~65.70); or footprint-based short stop / manual trail. Target: max wedge height added to breakout (WTI: breakout 65.80, height 0.60 → 66.40, hit within 2 candles) or BSL liquidity zone with partial exit.
- Other: nested wedges (oil), EUR Asian session (aggressive ~1.0605), NVDA target from height 111.5–125. SMA trend filter (period not given).
- Stats (Bulkowski, 800 falling wedges in bull markets): ~2/3 retest breakout level; ~3/4 reach breakeven; Bulkowski calls upward-breakout trading poor, breakdowns in bear markets may work better.
- Data: [OHLCV]; [DELTA], [FOOTPRINT].

## 59. Triple top — https://atas.net/ru/blog/pattern-trojnaya-vershina-v-trejdinge/
- Three peaks at about same resistance in uptrend, troughs give support; volume per up-wave should weaken (gold example ZigZag Pro cumulative volumes 158k, 58k, 46k).
- Short: candle close below support (or retest; or immediately on break of previous low; or lower-TF retest). Stop slightly above resistance (volatility-dependent). Target = support-to-peak distance projected down. Risk 1–3% of capital.
- Examples: gold H1 (paused, not reversed), DAX (peaks 1-3-5; short below ~19500, stop above peak 5, target = 3–4 distance), Euro Stoxx 50 (delta aggressive selling at peak 2; stop options above peak 3 / local high ~5023 / profile bulge ~4994), replay case near 0.800.
- Stats (Bulkowski, daily stocks): rank 24/36; breakeven failure 25%; average decline 14%; pullback after breakdown 66%; target met 49%; volume declining across peaks in 61%. Article: classic rules give expected profit slightly below risk; 1:3 not achievable classically.
- Data: [OHLCV]; [DELTA], [FOOTPRINT].

## 60. Rectangle — https://atas.net/ru/blog/pattern-pryamougolnika-v-treydinge/
- Horizontal support and resistance box; bullish rectangle in uptrend = continuation pause; bearish mirror; Rectangle Tops/Bottoms = reversal variants. Touch count/duration subjective.
- Range trading: fade the border (incl. after false break), target opposite border, stop no larger than profit potential, move to breakeven at midpoint (Dow futures 30/15-min, target ~44770).
- Breakout: long on candle close above resistance; stop below lower border or intermediate lows; target = rectangle height from breakout (AAPL daily ~$198/$200).
- Retest (LTC H1 ~$108): long on retest after breakout; supported by higher lows, bear trap, Quasimodo 1-2-3-4, CHoCH (higher high) confirmed with footprint delta.
- Stats (Bulkowski cited): Rectangle Bottoms in bull market reach target 79%, rank 8/39. Ideal R:R 1:3 (hard with wide stops). Soybean oil range ~2 weeks 39.65–40.95.
- Data: [OHLCV]; [DELTA], [FOOTPRINT].

## 61. Consolidation — https://atas.net/ru/blog/consolidation-meaning-how-it-works/
- Consolidation = short pause in a trend (balance); flat = longer directionless period. POC = centre of the zone. Markets spend more time consolidating than trending (qualitative).
- Detection: Bollinger Bands narrowing; ADX below 25 (or 20) = no trend; Market Profile/TPO shape.
- Shapes: rectangle (BNBUSDT climax rally to ~1300 then range; low-volume retest of former support = weakening demand / Wyckoff distribution), triangle (gold double top ~$4380 with lower volume on second top, break of uptrend line ~$4257, selling accelerates on rising volume), flags/pennants.
- Strategies: range (AAPL 10-min footprint, resistance $261.50 short toward lower bound); breakout (EUR 1H: upthrust, decline to 1.1790, rebound into zone bounded by volume density + 50% Fib + local trendline; breakdown confirmed on lower-TF footprint sell clusters). Stops/targets not specified.
- No statistics.
- Data: [OHLCV]; [DELTA], [FOOTPRINT].

## 62. Trendlines — https://atas.net/ru/blog/trendovyie-linii-na-birzhe/
- Line through local lows (uptrend) / highs (downtrend), at least 2 extremes; treat as zone; redraw as data comes. Tom Williams method: connect two successive higher lows, parallel through the intermediate high → channel.
- Setups: breakout (gold 15-min: bearish candle closing clearly below line → short); bounce (BTC H4 bearish line + 1H cluster confirmation → short); breakout retest (ES 3-min after news; bright red cluster can mark end of a bullish retest = local selling climax). Stops/targets not specified. Don't enter on touch alone.
- Tools: ZigZag Pro (per-wave volume, delta, duration, bars; option to include/ignore wicks), Delta, Cumulative Delta, Big Trades, TPO daily, range charts.
- No statistics.
- Data: [OHLCV]; [DELTA], [FOOTPRINT].

## 63. Liquidity grab — https://atas.net/ru/blog/chto-takoe-liquidity-grab-v-trejdinge/
- LG (SMC/ICT): brief, shallow false break of a prior extreme where stops sit; stops become fuel for the big player; immediate reversal. Differs from Liquidity Sweep (goes deeper, oscillates in zone) and from CHoCH (LG = continuation pattern; CHoCH = early reversal). BOS = continuation without breaking HH-HL.
- 3-step strategy: mark liquidity levels at extremes (set alerts) → price pierces → enter when a candle closes back beyond the level. Stop just beyond the new (grab) extreme; target = opposite liquidity zone. EUR futures example: stop below swing low, target prior high or bearish FVG, R:R ≥ 1.5:1 or 2:1. BTC Binance, gold COMEX (stop above LG high or above FVG candle; target sell-side liquidity), crypto 1.8200 example (sharp drop on low volume).
- Confirmation: vertical volume spike at the extreme (stops triggered together), footprint (stop-triggered market orders, absorption), delta / cumulative delta, profile, zero-volume clusters in fast moves (FVG), range charts.
- No statistics ("reward can exceed risk by more than 2x" — qualitative).
- Data: [OHLCV] for pattern; [DELTA], [FOOTPRINT] for confirmation.

## 64. Catching falling knives — https://atas.net/ru/blog/lovlja-nozhey-v-treidinge/
- Buying into a sharp fall (or shorting a spike); high-risk; never average down without stops.
- Idea 1: high-volume level on volume profile → expect bounce; confirm on lower TF; stop below the high-volume zone (R:R "acceptable", no numbers). NVDA daily ~$140; index/euro futures (small pierce, false break of 1.10).
- Idea 2: break below local extreme AND round number, then a positive delta spike = long signal (crude tick chart $76.00; XBT −5% in 1h, bounce at $22,000 with positive delta spike and Bid x Ask zeros = no sellers; gold 15-min below prior-day low then Big Trades signal).
- Idea 3: Stacked Imbalance or Big Trades signal after sharp drop below local low/psychological level (DAX).
- Entry/stop/target not specified; no statistics.
- Data: [DELTA], [FOOTPRINT], [TAPE], [DOM] (DOM Levels).

## 65. 5 volume trading strategies (counter-trend & trend) — https://atas.net/ru/blog/5-strategiy-torgovli-po-obemam-sdelki/
- Concepts: balance/imbalance (Steidlmayer), overextension, pullback ~50% (70–80% = weak), breakout retest, volume per wave (ZigZag Pro), delta colour/spikes, imbalances, climax, traps, profile shapes (P → down-correction, b → up-correction, bell = balance).
- Strategies 1 (reversals) and 2 (false breakouts) only referenced to part 1 (not on this page).
- Strategy 3 counter-trend: Brent BRN9 26 Jun 2019 — up-wave volumes shrinking (wave 1 ≈ 91k, later lower), larger down-wave (≈52k), weak final push/trap, 4x Imbalances on final push → short 66.70, stop 66.95, target 65.57 (midpoint of 64.31→66.84 rally), R:R ~4.5; low 65.62 (missed by 5 cents). AAPL long vs intraday downtrend: b-profile, down-wave volumes 227k→118k over waves 3–9, wave 11 fails new low, strong green cluster breaks resistance near 201 → entry ~200.80 over POC, stop 200.65 (15 ticks), exit at close ~201.71 (+91 ticks). FB short 184.20, stop 184.70, target 183 (prior-day low), R:R 2.4, hit in ~15 min. Triggers: delta colour change, break of prior bar extreme or POC; target ≥ 2:1.
- Strategy 4 pullbacks: ESU9 10-min 17 Jun 2019 — long after breakout from short balance; ~50% pullback on declining volume, selling climax (volume spike + negative delta) near 50%, thinning profile; entry on lower TF green delta spike and/or break of prior 1-min bar high; stop below POC of former balance; target new highs / trail, minimum = pullback's starting high; R:R ~1.5. AAPL 30-sec short: correction 65 ticks vs impulse 109 (~50%+), correction volume ~704k vs 1.4M impulse; bar with volume spike + positive delta then bar turning red delta → short 200.40, stop 200.70 (above balance POC), target 199.90, R:R 2.6, hit in ~45 min.
- Strategy 5 breakouts: AMZN daily long breakouts above ~1710, 1820, 1850; stops in "no supply" zones (beware manipulative wicks); trail; VSA test of supply (low-volume down bar closing up) then rising volume. BTC BitMEX: bell balance POC 12700, failed positive-delta push, trapped buyers → sell limit 12630, stop 12730 (200 ticks), target 12430 (400 ticks, 2:1). False breakouts more common before the real move. R:R ≥ 2:1.
- No win rate; examples omit commissions; single trades only.
- Data: [OHLCV], [DELTA], [FOOTPRINT].

## 66. Premarket — https://atas.net/ru/blog/premarket/
- US premarket 04:00–09:30 ET (some from 08:00), postmarket 16:00–20:00 via ECNs. Low liquidity, wide spreads, gaps, slippage; brokers may allow only limits and cap size (e.g. $25,000); single-ECN data incomplete.
- Only guidance: premarket activity hints at a volatile day; premarket trend may reverse at the open. No setups, no indicators, no stats.
- Data: [OHLCV] (extended hours).

## 67. CHoCH (Change of Character) — https://atas.net/ru/blog/chto-takoe-choch-v-treidinge/
- Bullish CHoCH: in a downtrend, break of the last lower high (structure starts making HH/HL). Bearish CHoCH: in uptrend, break of last higher low. BOS = continuation; MSS = stronger momentum shift confirming the change. CHoCH on 15-min/H1 = short-term; daily/weekly weightier. A CHoCH can also be continuation (mirror levels).
- Confirmation checklist: candle CLOSE beyond level (not wick); price doesn't return to old trend; volume supports new direction (bearish CHoCH: lower volume on rises... as summarized: lower on declines/higher on rises cited — ambiguous); order flow shows who controls; FVG retest or lower-TF entry.
- Short strategy: uptrend HH-HL → price breaks below previous HL → find FVG in the down-move → short on FVG retest; stop beyond FVG; target opposite liquidity zone. Long = mirror. Numbers not specified (examples EUR 1.0500, DYDX 1.100/1.000, oil $74/$72.60).
- Tools: Reversal chart, line chart, ZigZag, Fractals, volume histogram, Delta (negative spikes confirm), Cumulative Delta, footprint, Market Profile (narrow profile may match FVG).
- No statistics.
- Data: [OHLCV]; [DELTA], [FOOTPRINT].

## 68. Using several timeframes — https://atas.net/ru/blog/ispolzovanie-neskolkih-tajmfrejmov-v-trejdinge/
- True timeframes = minutes/seconds; Range/Renko/Reversal are price-based. Multiplier rule: ratio about 3–6 between working TFs. Elder Triple Screen: screen 1 W/D trend (only longs in uptrend etc.; flat → range edges or stand aside); screen 2 D/H4 or H4/H1 counter-trend correction; screen 3 H1/M15/M5 trigger (local level break, footprint pattern, Smart DOM/Tape aggression). Stop from screen 3, target from screen 2.
- Gold 2025 example: 4H uptrend with higher lows, wait at support trendline; 30-min footprint: strong negative delta spike on wide bear candle then sharp flip to positive delta (selling climax then buying), close near high above volume bulges $3,136 / $3,131; 5-min: delta flips to market-buy surge ~$3,131 + bullish engulfing-like → buy on signal candle close; stop below reversal formation (candles 1–2); target ≥ 3x stop or run to key resistance.
- Style combos: scalping H1 → M5–M10 → M1; intraday H4 → M30 → M5; swing D/W → H4/H6 → H1. External Chart overlay. COT on higher TFs.
- Claim: MTF trades have "statistically higher probability" (no data).
- Data: [OHLCV], [DELTA], [FOOTPRINT], [DOM], [TAPE].

## 69. Order Block and Breaker Block — https://atas.net/ru/blog/order-block-i-breaker-block-v-trejdinge/
- Bullish OB = last bearish candle before a bullish displacement (zone upper edge at its open in the example; some use the high); bearish OB = last bullish candle before bearish displacement. Reversal OBs (turning points) vs continuation OBs (pullbacks).
- Bullish OB trade: price retests the zone and shows bullish confirmation (e.g. a confirmation candle fully above the zone); stop below the zone beyond the relevant low (buffer depends on instrument/volatility/TF — not specified); target prior swing high / liquidity / resistance; invalidation = decisive break below zone. Bearish = mirror.
- Breaker block: OB that fails (candles close fully on the other side) flips role — failed bullish OB becomes resistance (QQQ example). Check higher TF (D/4H) first.
- Confirmation: vertical volume, delta spikes, profile bulges (resting limits), footprint (short covering / absorption); combine with displacement, structure, liquidity, FVG, MSS. Conclusion: OB = zone of interest, not a standalone signal.
- No statistics.
- Data: [OHLCV]; [DELTA], [FOOTPRINT].

## 70. Liquidity zones and liquidity sweep — https://atas.net/ru/blog/zony-likvidnosti-i-liquidity-sweep/
- Liquidity = resting orders: sell limits + buy stops above price, buy limits + sell stops below. Zones beyond visible swing highs/lows, round numbers (BTC $100,000), high-volume profile levels, trendlines. BSL/SSL.
- Sweep: price trades through the level and is rejected (deeper/longer than a grab; distinction subjective). A sweep alone is not a reversal signal.
- Buyside sweep → return below swept high supports bearish idea; sellside mirror. Entry after confirmation (rejection, MSS, footprint/delta) on retest of OB or FVG; stop beyond sweep extreme; target nearest significant liquidity / opposite pool; invalidation = price holds beyond swept level and continues. HTF for structure, LTF (e.g. 1-min) for entry. No numeric thresholds.
- Tools: footprint, delta/cumulative delta (does opposing aggression fail?), Speed of Tape + Reversal chart (fast candles near liquidity), DOM (shows limits only; cannot see stops), profile.
- No statistics.
- Data: [OHLCV]; [DELTA], [FOOTPRINT], [TAPE]; [DOM] limited.

## 71. Smart Money Concept and ICT — https://atas.net/ru/blog/chto-takoe-smart-money-concept-i-kak-rabotaet-strategiya-ict/
- SMC (ICT, Michael Huddleston): institutions need liquidity (BSL above highs, SSL below lows). Power of Three / AMD: accumulation → manipulation (false move grabbing liquidity) → distribution. Structure HH/HL, LH/LL; BOS continuation; CHoCH possible reversal. Zones: OB, Breaker, Mitigation block, supply/demand, FVG, BPR (two opposing FVGs overlapping). Premium/discount split at 50% (equilibrium) of swing range: buy in discount in uptrend, sell in premium in downtrend. Inducement precedes sweeps. Kill zones = Asian, London, New York sessions.
- Setups: PO3 intraday (Asia = accumulation, early London false break = manipulation, London/NY = distribution); Breaker (close below prior bullish OB low in downtrend → short on retest from below); FVG retest with trend; BPR trend-aligned retest; Mitigation block (former support as resistance after lower high and break of intermediate low; ES short); OTE: after displacement, enter on pullback to 62–79% Fib retracement, 70.5% the "most precise"; Asian range: mark Asia high/low, watch London breaks, enter after structure + volume confirmation (e.g. at FVG); NY Volume Profile: previous NY session POC used to anticipate next-day extreme, 15-min chart then lower TF entry. Stop just beyond invalidating OB/breaker/liquidity level; risk about 1% per trade. Example model: Liquidity Sweep + MSS + FVG.
- Tools: DOM / DOM Levels heatmap, Big Trades, Delta, Cumulative Delta, profile (POC), footprint.
- Claim: some rule-based SMC backtests (e.g. on DXY) showed 50–65% win rate and profit factor > 1.5 (source unnamed, varies by market/TF, no guarantee).
- Data: [OHLCV] for structure/FVG/OB/sessions/Fib; [DELTA], [FOOTPRINT], [DOM] for confirmation.

## 72. Market structure and its shift (MSS) — https://atas.net/ru/blog/struktura-rynka-i-ee-sdvig-v-koncepcii-smart-money/
- MSS = break of a key swing high/low against the prevailing trend; one break alone does not confirm reversal. Sequence: liquidity sweep → CHoCH/MSS → displacement → new structure → BOS.
- Identification: define structure → mark swings (ZigZag Pro / line chart Shift+L / Fractals) → watch break against trend → judge strength (displacement) → confirm with volume, delta, order flow, liquidity context.
- Bullish MSS: price takes sell-stop liquidity below prior lows, then strong move breaks recent highs → look for FVG long. Bearish mirror. Entry at FVG or market-profile bulge; stop/target not specified. Examples: ES liquidity below 5872.50 (Jan 2025, Reversal chart), LTC ~$40, GC, GBP futures; volumes >200k contracts.
- Volume note (Weis Waves link): volume pattern with/against trend used to judge real shift.
- No statistics.
- Data: [OHLCV]; [DELTA], [FOOTPRINT].

## 73. Fair Value Gap (FVG) — https://atas.net/ru/blog/indikator-fvg-kak-torgovat-fair-value-gap/
- 3-candle formation, middle candle widest. Bullish FVG: gap between candle-1 high and candle-3 low with no overlap. Bearish FVG: between candle-1 low and candle-3 high. Inverse FVG (IFVG): broken FVG flips role (BTC 15-min failed bullish FVG near $61,000 became resistance).
- Trade: pullback into FVG in direction of the impulse; entry by limit inside zone or after confirmation (delta, footprint, reversal patterns on Renko/Range); stop just outside the zone; target near significant S/R, "several times the risk" (discretionary). MTF example: FVG on 30-min, reversal signals inside it on 3-min footprint.
- Confirm the impulse: delta spike (who dominated), narrow volume profile inside the impulse (few trades = imbalance), Stacked Imbalance, Speed of Tape; on retest read absorption/trapped traders.
- ATAS FVG indicator auto-detects zones; settings not described in article (refers to help page).
- Warnings: many false signals; zones can be too frequent, narrow or wide. No statistics despite "profitably" in the title.
- Data: [OHLCV] for detection; [DELTA], [FOOTPRINT], [TAPE] for confirmation.

---

## Cross-article takeaways (for VOLTEX/CSI)
- Almost no article gives an ATAS-own tested win rate. Hard numbers present are either (a) third-party pattern statistics on daily US stocks (Bulkowski, CandleScanner, TradingWolf, Liberated Stock Trader, Osler), or (b) single worked trades. Treat all as hypotheses to test, not edges.
- Recurring mechanical (OHLCV-testable) rules: Williams fractals (2 bars each side); NR7; inside/outside bars; key reversal / exhaustion bar; three-bar pullback; two/three-bar reversal; harami / engulfing / piercing (close > 50% of prior body, open below prior low) / hanging man (lower shadow ≥ 2x body) / hammer (lower shadow > 3x body in Bulkowski framing); H&S / double / triple top-bottom with neckline-close entries and measured-move targets; rectangle / pennant / wedge breakouts with height projection; 50% pullback; OTE 62–79% (70.5%); premium/discount 50%; FVG 3-candle gap; OB = last opposite candle before displacement; CHoCH/BOS/MSS swing breaks (close, not wick); liquidity grab = pierce prior extreme then close back; ICWR (Fib 0.25/0.382/0.618/0.75 on waves ≥40 pts M5 / ≥150 pts H4, daily RSI(14) 50 filter, 50-pt stop); round numbers (00/50).
- Recurring order-flow confirmations (need [DELTA]/[FOOTPRINT]): delta spike against the move with no price follow-through (absorption / trapped traders), delta flip at extreme, stacked imbalance (300–400%), max-volume cluster position vs level, unfinished auction, Cluster Search presets (min 50 with delta ±80 on opposite-colour candle; min 300 negative delta in lower wick), Weis/ZigZag per-wave volume and delta decreasing (exhaustion), profile bulges / thin areas / POC shifts.
- Only a few articles use [OI] (round numbers, combining timeframes, create-your-strategy Si example) and [DOM] (megaphone, hammer, spreads, playbook, supply/demand, SMC). None use funding.
