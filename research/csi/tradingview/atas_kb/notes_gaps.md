# ATAS KB — gaps found by the completeness check (notes_gaps)

Read 2026-12-02 with WebFetch. Notes are paraphrased in my own words; nothing is copied from the articles.
Legend for data: OHLCV = candles + volume; DELTA = aggressive buy/sell volume per bar or per tick;
OI = open interest; DOM = order-book depth (MBP); MBO = order-by-order book (Rithmic/dxFeed only).

## 0. What the check found

### 0.1 Coverage of the help-site indicator list
- The live help-center folder counts (2026-12-02) are: indicator management 3, order-flow/volume indicators 47,
  classic/technical 230, options 17, chart window 12, drawing objects 31, Smart DOM 5, Smart Tape 3,
  other modules 24, settings 10. These match index.json.
- Every help.atas.net article in groups g1-g5 has its article id in notes_01..09 (script check: 0 missing).
  Every blog and learn page in groups g5-g9 also has a note (0 missing).
- Cross-check against ATAS's own indicator source code (github.com/AtasPlatform/Indicators, branch Develop,
  282 .cs files that are not editors or samples). Most file names that don't match a note are name differences
  (e.g. ACBW = AC/DC histogram, WeissWave = Weis Wave, MurrayMath = Murrey Math, AskBidBars = Bid/Ask bars).
  Real gaps: the new **Heatmap-panel indicators** (CVD, Market Pressure, OHLC Plus, Price Change, VWAP/TWAP,
  profile) have no help article. They are noted in section 4 below. Also possibly uncovered: ActiveVolume,
  InsideEqualsBar, SWWMA (not read).
- The two pages that failed earlier are now **recovered** from the source code (section 5).

### 0.2 Sources the mapper missed
1. **start.atas.net**: the "ATAS Quick Start" GitBook manual, 42 EN pages (index at start.atas.net/llms.txt).
   Most pages are install and connection steps. The relevant pages are Step 6 (strategies: levels + cluster
   patterns), exit strategies, chart settings, workspace, and community indicators (read, section 1).
2. **marketplace.atas.net education items published by ATAS** (all free). These are three books, seven video
   "marathons" (programme outlines only, since the lessons are YouTube videos), and four ready-made
   templates (RAIN footprint, SMC & Footprint, VWAP, SMC marathon workspace). Section 2.
   The three books (Cluster Analysis: Complete Guide; Market & Volume Profile: Complete Guide;
   Reading Smart Tape: Complete Guide) need a **file download**, so they were NOT read (task rule: no downloads).
   Only their product-page outlines are noted.
3. **atas.net/features/indicators/** (EN product page "240+/300+ indicators"; not in index). Section 3.
4. **github.com/AtasPlatform/Indicators**: open C# source of the built-in indicators, with exact formulas and
   defaults. It isn't a KB article, but it's the authoritative fallback when a help page is empty.
   I used it only for the gaps.
5. Ungrouped blog articles with real method content (marked out of scope by the mapper, though they're
   about bar-by-bar reading, margin zones, DOM trading, the delta-flip strategy, order matching, etc.).
   Read 31 of them (section 6). A few more low-value ones were identified but not read (section 8).
6. Ungrouped help pages: Alerts, Instrument Studio, Risk Management, Replay, Elliott ABC drawing (section 7).
- Confirmed nothing else: help.atas.net has no other categories. learn.atas.net has only volume-basics,
  video-courses, ai and events. features-sitemap.xml is empty. The EN blog "Indicators" category (22 posts) is
  already fully in g8/g9/g7.

---

## 1. start.atas.net (ATAS Quick Start manual)

## Step 6 intro: levels + patterns — https://start.atas.net/step-6.-learn-trading-strategies.md
- The method splits each trade into a **level** (where a reversal or pullback is expected) and a **pattern** (the
  trigger that shows direction is changing). Risk management comes after that. No numbers.

## Volume Profile Levels — https://start.atas.net/step-6.-learn-trading-strategies/volume-profile-levels.md
- Market Profile & TPO indicator on a 1-minute chart. The example is AVAXUSDT with a 30-minute profile period.
  Levels: POC, VAH/VAL (value area = 70% of volume).
- Reasoning: high-volume zones are where large players built positions, so they tend to defend them and price
  reacts there. Price often doesn't react on the first touch, so it needs a trigger (cluster patterns).
- No entry/stop/target and no statistics.

## Cluster Patterns — https://start.atas.net/step-6.-learn-trading-strategies/cluster-patterns.md
- Cluster chart in Volume mode. Each candle is classified by where its max-volume price sits:
  - strong buyer: max volume in the body or lower wick, and close above it (buyers in profit);
  - strong seller: max volume in the body or upper wick, and close below it;
  - weak buyer: max volume in the upper wick, and close below it (buyers trapped);
  - weak seller: max volume in the lower wick, and close above it. Doji candles are not classified.
- **Reversal = two candles**: weak buyer then strong seller is bearish. Weak seller then strong buyer is bullish.
  The setup is stronger if the strong candle's wick tests the weak candle's max-volume price.
- Things that strengthen it: a volume level nearby, agreement with the higher timeframe, other cluster patterns,
  timeframe above H1, and a CVD confirmation.
- Entry: market order on detection, or a limit a few ticks beyond the second candle's close. Stop: not
  specified. Exit: the opposite pattern, a significant opposite level, or a fixed TP "1 to 3" (units undefined,
  probably R).
- No win rate.

## Exit strategies — https://start.atas.net/step-3.-start-trading-with-atas/exit-strategies.md
- In Chart Trader, "Edit Strategy" has two tabs. Simple: one TP and SL at a fixed distance, plus a trailing or
  breakeven option. Multi-level: scale out, e.g. 50% at TP1 and 50% at TP2. No numbers.

## Chart settings — https://start.atas.net/step-2.-explore-your-workspace/chart-settings.md
- Six chart types (candles, transparent candles, bars, clusters, line, area). Default timeframe is M5.
- The guide recommends range charts for beginners. Cluster scale: Auto for beginners. Use manual grouping on
  range charts and on H1+ (Auto doesn't compress enough there). Snapshots keep drawings and the timeframe;
  templates keep only colours and indicators. Global crosshair syncs all charts of the same instrument.

## Chart settings (2) — https://start.atas.net/step-2.-explore-your-workspace/chart-settings-1.md
- Set the time zone per exchange. DOM Levels Count = 0 shows every level the feed provides. Clear the cache regularly.

## Optimizing workspace — https://start.atas.net/step-2.-explore-your-workspace/optimizing-your-workspace.md
- Suggested layout: candle chart on the left, footprint clone on the right, global crosshair on. You read a
  candle on the left through its footprint on the right.

## Community indicators — https://start.atas.net/step-7.-leverage-community-achievements/indicators-and-bots-from-the-community.md
- Points to the **FootprintPatterns** community indicator (Indicators window, "Custom" category). It is meant
  for cluster-pattern and level strategies. No claims.

---

## 2. marketplace.atas.net: free ATAS education items (outlines only)

## Book: Cluster Analysis — The Complete Guide — https://marketplace.atas.net/product/cluster-analysis-atas-book
- Free download (NOT read). Contents: how footprints are built; reading Bid/Ask, Delta and Volume clusters
  and the profile; using bid/ask imbalances, **finished/unfinished auctions**, volume concentrations, and trend
  vs reversal; settings (proportional display, filters, candle max volume). EN/RU/DE/ES, published 2026-05-20.

## Book: Market & Volume Profile — Complete Guide — https://marketplace.atas.net/product/market-and-volume-profile-atas-book
- Free download (NOT read). Chapters: Auction Market Theory; balance/imbalance, initiative/responsive activity;
  Market Profile (TPO, VA, POC, typical profile shapes); Volume Profile; practice with Market Profile & TPO,
  Dynamic Levels and Maximum Levels.

## Book: Reading Smart Tape — Complete Guide — https://marketplace.atas.net/product/smart-tape-atas-book
- Free download (NOT read). How Smart Tape aggregates prints; tape-based indicators (Order Flow, Big Trades,
  Speed of Tape, CVD Pro); using the tape for market dynamics.

## Marathon: 7 Steps — order matching to a trading system — https://marketplace.atas.net/product/7-steps-from-basic-order-matching-to-an-effective-trading-system
- Steps: order mechanics; bid/ask and imbalances; vertical volume with the footprint; horizontal volume (profile);
  **entry areas from order flow, built on three patterns: Absorption, Imbalance, Trap orders**; risk; building
  and testing a system. Video, no rules on the page.

## Marathon: A Deep Dive into Trading — https://marketplace.atas.net/product/a-deep-dive-into-trading
- Eight sessions: strategies intro; market vs limit orders; entry point; price action + SMC; volume-profile
  context; risk; two Q&A sessions. EN/RU. No rules.

## Marathon: Advanced Volume & Order Flow Level 2 — https://marketplace.atas.net/product/advanced-volume-and-order-flow-level-2
- Market context and scenarios; liquidity traps / fake moves with cumulative delta; **VWAP + cluster analysis**;
  backtesting in Market Replay; building a framework (entries, stops, targets). No rules.

## Marathon: Mastering the Trend — 6 ATAS strategies — https://marketplace.atas.net/product/den-trend-meistern-sechs-praktische-atas-strategien
- The six: (1) Range/Renko charts + SMC (order blocks, BoS/ChoCh) to enter with the trend; (2) multi-timeframe
  Volume Profile (weekly + daily + intraday); (3) VWAP, four approaches (range vs continuation, over-extension
  zones); (4) TPO Market Profile (value areas, intraday trend as the profile develops); (5) Level 2: Heatmap +
  Smart DOM absorption, institutional vs retail; (6) footprint: delta, imbalance, cluster volume for
  exhaustion/reversal and absorption. No parameters.

## Marathon: Mastering the Smart Money Concept — https://marketplace.atas.net/product/mastering-the-smart-money-concept
- Liquidity (buy-side/sell-side, internal/external, static/dynamic, found with the footprint, traps);
  structure (BOS, ChoCh, major/minor, MTF, volume-weighted validation); FVG (3-candle, BISI/SIBI, displacement,
  footprint confirmation, consequent encroachment = 50% of the FVG); order/breaker blocks (a 7-factor checklist,
  delta confirmation, failure analysis); AMD / Power of Three, the "First Pullback" method with volume; PD arrays
  with Fibonacci premium/discount. Numbers aren't given beyond the counts.

## Marathon: Analysis Strategies & Risk Management — https://marketplace.atas.net/product/analysis-strategies-and-risk-management-with-atas
- Nine lessons: footprint mechanics, bid/ask logic, VWAP, Volume Profile, Market Profile, Level 2, framework, risk.

## Marathon: Order Flow — a structured approach — https://marketplace.atas.net/product/order-flow-enfoque-estructurado-al-trading-con-atas
- YouTube, EN/ES. Basics, chart setup, footprint + delta, volume profile, large-player clusters,
  **volatility-based position sizing**, psychology/traps.

## Template: RAIN footprint analysis — https://marketplace.atas.net/product/rain-footprint-analysis-template
- RAIN = **R**eturn (reversal), **A**bsorption, **I**mbalances, **N**on-belief (doubt about the move): four
  footprint reactions at S/R levels. ATAS says it was tested on ES, 6E, CL, OB(?), NQ, GC, RTY on M5 and M30.
  The page gives no thresholds (a video explains them). Uses: scalping, intraday, swing.

## Template: SMC & Footprint — https://marketplace.atas.net/product/smc-footprint-chart-template
- Footprint preset for liquidity grabs, FVG, order blocks, ChoCh/BOS. Tested on crypto and futures, M15/M5.
  No settings given.

## Template: VWAP — https://marketplace.atas.net/product/vwap-template
- VWAP with ±1 and ±2 deviation bands on; the 3rd deviation, POC and previous-period bands off; the zone
  between dev1 and dev2 is shaded. Meant for VWAP-only strategies (trend/range/reversal by position against
  the bands).

## Template: SMC marathon workspace — https://marketplace.atas.net/product/workspace-template-for-the-mastering-the-smc-marathon
- Four charts: footprint/delta presets, volume profiles/liquidity zones, delta filters, VWAP, optional OB/FVG
  indicators. ATAS advises practising OB/FVG by hand before adding them.
- Third-party marketplace content (144 indicators, paid courses) is out of scope and was not read.

---

## 3. Product page missing from the index

## Trading indicators (EN) — https://atas.net/features/indicators/
- Groups: Order Flow (Order Flow indicator, Cluster Search, Cluster Statistic, Big Trades, DOM, Volume,
  Delta/CVD/CVD Pro, Tape Patterns); **Premium MBO bundle** (Iceberg Tracker, Stop Runs Tracker, Sweeps Tracker;
  Rithmic only for now); S/R levels (Volume Profile & TPO, Stacked Imbalance, VWAP, DOM Levels, Fair Value Gaps,
  Margin Zones, Maximum/Dynamic Levels); API and custom indicators.
- Combination example: Volume Profile + Stacked Imbalance + Delta on one chart ("triple confirmation" = volume
  + order flow + classic TA). Marketing claims without evidence: speed anomalies often come before impulses;
  sweep and stop-run zones act as S/R on retest; "mirror zones" (resistance becomes support after a breakout).
  Indicator limit per chart: 3 on the free plan, unlimited on Ultra.

---

## 4. Heatmap-panel indicators (no help article; read from ATAS source code)

## Heatmap CVD — https://github.com/AtasPlatform/Indicators/blob/Develop/Technical/Heatmap/HeatmapCvdIndicator.cs
- Tick-level running sum: add the volume of buy-initiated trades, subtract sell-initiated. Reset modes: from
  data start (default), from visible start, per day, per week. Divided by lot size and rounded. One sub-panel line.

## Heatmap Market Pressure — https://github.com/AtasPlatform/Indicators/blob/Develop/Technical/Heatmap/HeatmapMarketPressureIndicator.cs
- Two exponentially decaying accumulators (buy and sell), weighted by volume ("Volume" mode) or by trade
  count ("Pace" mode). Each is normalised to 0-100 against a running max that seeds during training, jumps on a
  new peak, and shrinks 5% per update after a decay period without a new peak.
- Presets (decay time constant / max-decay / training): Short 10 s / 20 s / 5 min; Medium (default)
  30 s / 1 min / 15 min; Long 1 min / 2 min / 1 h. Optional threshold line. The 8.0.12 "Market Pressure" widget
  is the same idea.

## Heatmap Price Change — https://github.com/AtasPlatform/Indicators/blob/Develop/Technical/Heatmap/HeatmapPriceChangeIndicator.cs
- The mode "StandardDeviation" (default) is really price minus the tick-count-weighted mean price over the last
  Period (default 1 min). The other mode is RateOfChange (% change over Period). The value is normalised to
  -100..+100 against an adaptive max (it rises instantly and decays slowly when the value is below half the
  max). Training is 15 min by default, never shorter than the period bucket. The 8.0.12 "Price Change" widget.

## Heatmap OHLC Plus — https://github.com/AtasPlatform/Indicators/blob/Develop/Technical/Heatmap/HeatmapOhlcPlusIndicator.cs
- Horizontal lines per period from profile data: O, H, L, C, Equilibrium = (H+L)/2, POC, VWAP, VAH, VAL. Each
  level can be toggled and styled.

## Heatmap VWAP/TWAP — https://github.com/AtasPlatform/Indicators/blob/Develop/Technical/Heatmap/HeatmapVwapIndicator.cs
- VWAP (or TWAP) that resets per session/week/month/custom start. ±1/±2/±3 std-dev bands with fills,
  previous-period band markers, and optional direction colouring. History 0-30 days (0 means 30).

---

## 5. Retried pages (earlier failures) — now recovered from source code

## AD — https://help.atas.net/en/support/solutions/articles/72000659578 (source: Technical/AD.cs)
- The help page is still screenshot-only (checked again in RU and EN). From the source: classic Chaikin
  **Accumulation/Distribution line**. Per bar: CLV = ((C-L) - (H-C)) / (H-L), in the range -1..+1. Add CLV x
  Volume to the running total. If H = L, the value carries over. No parameters. Histogram in its own panel.
  Usual reading (generic, not ATAS's text): A/D-vs-price divergence. Data: OHLCV.

## Account Info Display — https://help.atas.net/ru-RU/support/solutions/articles/72000648751 (source: Technical/AccountInfoDisplay.cs)
- The help page still shows "Loading...". From the source: an on-chart box showing account, currency, balance,
  available, blocked margin (off by default), leverage (shown only if not 1x), open PnL, closed PnL, total PnL
  (off). PnL is coloured green/red/grey by sign. Default position bottom-left, 20 px offsets, font 11. It does
  no market calculation (utility). It was introduced in 8.0.12 (see section 6).

---

## 6. Ungrouped blog articles with method content

## Bar-by-bar analysis, part 1 — https://atas.net/ru/blog/pobarniy-analiz/
- An Al-Brooks-style price-action read, combined with footprint, delta and profile. Bars are classed as trend,
  non-trend or reversal bars.
- Signals (BTC examples): a climax bar that engulfs the prior rally on ~2x average volume ends the rally; rallies
  on falling volume and a flattening angle mean weak demand; thick clusters mean balance; a dip under support
  that closes near the high (stops triggered) is a false breakdown; a bigger prior move needs a longer
  consolidation (no ratio given); a breakout through a thin profile means the trend resumes.
- Entry only in principle: buy when new buyers appear and sellers are exhausted (and the mirror case).
  No stops, targets or statistics.

## Bar-by-bar analysis, part 2 — https://atas.net/ru/blog/pobarniy-analiz-2/
- A VSA-style read on weekly ES (2022) and daily gold. Rising volume on a decline = supply. A huge-volume bar
  with a long lower wick = buyers entering / selling climax, which leads to a range. Low-volume bars at the range
  top = indecision. A break with rising volume = control. A bearish high-volume bar followed by a bullish
  engulfing bar = panic absorbed. A rally on low volume after a news spike = upthrust/distribution.
- Works best on daily charts. Poor on range/Renko charts. No rules or numbers.

## Crypto crash May 2021, read with clusters — https://atas.net/ru/blog/padenii-ryinpadenii-ryinka-kriptovalyutka-kriptovalyut/
- A post-mortem of BTC's -53% in 35 days. False breakout above 60k (a 2-month level); balance at 63k and its
  POC breaks; volume up on drops and down on rallies; climax spikes at tops.
- Tools combined: footprint, Cumulative Delta, Stacked Imbalances, a custom-period Profile, Big Trades, Speed of
  Tape (delta mode), OI, Range X chart. Entry: short while sellers have the initiative, exit when buyers appear.
  No numbers.

## Liquidity in theory and practice — https://atas.net/ru/blog/chto-takoe-likvidnost/
- Liquidity = traded volume + spread + resting depth (a tight spread alone isn't enough). Rank instruments by
  volume per small timeframe. The Volume indicator shows the most active hour.
- High-volume price clusters attract price and hold it until the volume is "used up". Spoofing = large visible
  orders pulled on approach. An iceberg refills, and its cluster later acts as a magnet. Traded volume is more
  reliable than the visible book. No rules.

## DOM trading — trade like a prop firm — https://atas.net/ru/blog/dom-trading-torguyte-kak-prop-kompaniya/
- Smart DOM reading. **Absorption** = traded volume grows at a level while the limit size stays the same or
  falls (if it stays flat, likely an iceberg). Large prints are judged against the instrument's own profile.
  Profile "steps" (sharp volume change between adjacent prices) act as S/R. Impulse leaves empty cells. Spoofing
  is only provable by trading at the level.
- Tools: Smart DOM columns (bid/ask traded, limits, day/prev-day/week/contract profiles, queue, limit changes),
  the Depth of Market indicator on the chart, and DOM Levels (min/max size filter; builds only from when it's
  added). Auto-centre every 30 s. Scalpers aim for a few ticks around stop clusters (round numbers, day
  high/low). No stats.

## Protective strategies in ATAS — https://atas.net/ru/blog/5-zaschitnyih-strategiy-dlya-treydera/
- Chart Trader (T key) settings:
  - fixed SL/TP in %, ticks or money;
  - **breakeven**: trigger 5 ticks by default, offset 1 tick;
  - **trailing**: trigger distance plus step. Worked example: long 100, stop 93, trigger 10, step 5 means the stop
    moves to 98 at 110 and 103 at 120. ES example: initial stop 10 ticks, trigger 5, step 3;
  - **partial exits** (Advanced tab, e.g. 50/50 at TP1/TP2).
- The article says not to combine breakeven with trailing. Risk at most 2% per trade with R:R at least 1:2-1:3.
  SL/TP persist across restarts since 2024.

## Margin zones strategy — https://atas.net/ru/blog/marzhinalnost-rynka-primer-strategii/
- **Margin Zones indicator**: bands at 25%, 50% and 100% of the "margin distance" = initial margin / tick value
  in ticks. Example 6E: $2,000 margin / $6.25 per tick = 320 ticks. Inputs: margin, tick value, auto anchor
  (weekly high/low) or custom price, direction, zone width in days.
- Better anchor: the max-volume price of a "control candle" (above-average volume plus the strongest delta) in
  the move, found with Volume + Delta in one panel and then the cluster view (6S example anchor 1.0153).
- Trades: **short on a touch of the margin level**, target the 1/2 zone (160 ticks), stop = 1/3 of the target
  (~53 ticks). **Long after a close above a broken 1/2 level** (US-session close), buy limit at that level, stop
  ~53, target the next level (+163 in the example).
- R:R about 3:1. One illustrated trade only, no statistics.

## Forex strategies vs ATAS instruments — https://atas.net/ru/blog/foreks-protiv-instrumentov-atas/
- Baseline: Bollinger(20,2) on M5 6E (E7). Long when the bands slope up and price crosses the middle band up,
  SL at the lower band, TP at the upper band (mirror for shorts).
- **ATAS version**: 50-tick chart plus the previous day's Market Profile Value Area plus the Delta indicator.
  Long when bar delta turns positive at a local low; short when it turns negative at a local high; exit when
  delta changes sign; stop 1-2 ticks beyond the extreme. Bias: open below the prior VA means VAL is resistance
  (bearish); open above VA means VAH is support (bullish).
- Claimed potential profit per contract: about $2.50 vs $1.20 for Bollinger, and $1.20 vs $0.45 in an
  ADX/SAR/MA test, on 2 trades each. A tiny sample, no costs.

## Combining forex and futures analysis — https://atas.net/ru/blog/kombinirovanie-analiza-rynka-foreks/
- A comparison table: a spot-FX strategy gives 5 wins, 1 loss, 0.0075 total; 6E futures with clusters gives
  3 trades, 0.0090. No rules are given. General points: use clusters, trade on an exchange, hold longer, pyramid,
  move the stop to breakeven.

## Exchange order-matching algorithms — https://atas.net/ru/blog/algoritmy-birzhi-kak-vystavlyayutsya-ord/
- CME algorithms: FIFO (ES, CL; changing size, price or account loses queue priority); FIFO with LMM
  (e.g. 40% to the lead market maker); Pro-Rata (6J, 6N, 6C; minimum 2 lots for 6A, rounded down);
  Configurable (e.g. 40% FIFO / 60% pro-rata, corn); Threshold Pro-Rata with a Top Order cap (e.g. 100 of 150
  lots); Threshold PR + LMM (ZN options); Allocation.
- Practical points: on FIFO, don't modify a resting order; on pro-rata, bigger resting orders get more fills.
  The algorithm per product is in the CME Globex product reference sheet.

## Natural gas with imbalances — https://atas.net/ru/blog/dinamika-ceny-gaza/
- Daily NG chart, Stacked Imbalance + volume. Range 2.55-3.00. Buy imbalances plus rising volume broke it up.
  Climax on 13 Nov (+20% day). Seller imbalances the next day = panic. A wedge break gives the short; a retest
  of the imbalance zone near 3.90 is a second short; absorbed selling near 2.55 suggests a bounce.
  No stops or targets.

## WTI crude order-flow read — https://atas.net/ru/blog/analiz-rynka-fyuchersov-na-neft/
- CL on 2h: Cluster Delta (blue squares = high-volume clusters), cumulative delta waves, imbalance markers.
  Selling waves erased by one rally = hidden passive buyer. Absorption at a breakout plus green imbalances
  become support. Activity at the round 60 = resistance and a trap for late longs; a stop run below the low comes
  before the second attempt. No rules.

## Gold intraday idea — https://atas.net/ru/blog/ideya-dlya-torgovli-zolotom/
- GC on a 20-minute footprint + Delta. After an uptrend-line break, short on the retest of the line from below.
  Evidence: increasingly red delta bars, heavy selling in the cluster at 1236.5 = resistance, and green clusters
  at the local high read as late buyers / short stops (not real demand). MACD on the same bar said buy
  (comparison). No stop, target or statistics.

## Crypto futures strategies — https://atas.net/ru/blog/crypto-futures-trading-strategies/
- (1) Trend continuation: breakout plus rising volume plus rising OI, then enter on a pullback to POC/VA, stop
  behind the local low, 1:3 R:R; Volume Profile & TPO with alerts.
- (2) Range fade: breakout with a volume spike in the wick, strong positive delta and a close back inside means
  absorption, so short to mid-range or the opposite edge.
- (3) Hedge spot with a futures short.
- (4) Funding / basis arbitrage.
- (5) Scalp: aggressive buying at resistance without progress means a limit seller, so expect a local reversal.
- OI reading: price up with OI up = new money; price up with OI down = short covering. Aggregated Liquidations
  = trigger for spikes. Extreme positive funding = euphoria; negative = panic. Risk example 1% of 5,000 = 50 USDT;
  at 10x leverage a 10% move liquidates, at 50x about 2%.

## Silver weekly footprint read — https://atas.net/ru/blog/dinamika-ceny-serebra/
- Weekly SI. Round-number S/R (14, 14.9, 16, 17) with role reversal; late buyers trapped on volume spikes at
  tops; a rise on moderate volume = strength. Range forecast 14.9-16.0. No rules.

## Time stop — https://atas.net/ru/blog/taym-stop/
- Leave a trade that doesn't move (especially one stuck in a narrow range after entry); re-check a trade that
  swings between entry and stop; protect or take profit if price stalls before the target. No time numbers.

## Trailing stop — https://atas.net/ru/blog/kogda-sleduet-ispolzovat-trejling-stop/
- Scale out part of the position, then trail the rest. Set the distance by volatility. Activate only after the
  move has started. Hurts in flat markets. No numbers.

## Volatile futures — https://atas.net/ru/blog/volatilnye-fyuchersy-chto-yeto-takoe/
- Volatility = daily low-to-high %. About 1-2% is low; above 10% is high. ATR, Bollinger, VIX.
- Setup: after a long low-volatility flat, a false breakout confirmed by cluster delta, then trade the opposite
  way (6E long near 1.114 on positive delta plus rising volume; ES short near 2795 after a failed upside break
  with heavy selling). A tick chart signalled about 5 minutes earlier than M15. No stops or targets.

## COT reports — https://atas.net/ru/blog/chto-takoe-cot-otchety/
- CFTC groups (producers, swap dealers, managed money, other; and the financial-futures groups). Data is as of
  Tuesday, published Friday.
- **Briese COT Index**: buy signal above 90% (ideally above 95%), sell signal below 10%. In uptrends take only
  buys, in downtrends only sells. Producers vs funds divergence means a likely trend change in the producers'
  favour. **Movement index** = a COT Index change of ±40% over 6 weeks flags the end of a pullback.
- Williams: look for producers long while small speculators are short. Lookbacks: 3 years, later 26 weeks.
  ATAS has a COT indicator (see g2), not used here.

## Market makers — https://atas.net/ru/blog/market-meykery-pravda-i-mify/
- Obligations: two-sided quotes, maximum spread, presence for part of the session (e.g. 50%). Possible signs in
  the DOM: unusually large size (e.g. above 1,000 where other levels are under 500) mirrored on the other side.
  Tape prints can't be attributed. Advice: build on extreme-volume events (new highs/lows, breakouts, news).

## Consolidated US equity volume — https://atas.net/blog/analyze-consolidated-volumes-in-the-us-stock-market/
- With dxFeed, ATAS shows consolidated CTA (Tape A/B) and UTP (Tape C) trades, and builds a consolidated
  Level II from venue books (TotalView, Arca, EDGX). Footprint, DOM, Big Trades and Cluster Search then use
  whole-market data. No rules.

## dxFeed heatmap history in DOM Levels — https://atas.net/blog/atas-dxfeed-a-new-level-of-futures-analysis-with-heatmap-history-in-dom-levels/
- DOM Levels now loads historical book liquidity for ES, NQ, GC and FDAX (main dxFeed connection only; the
  15-minute delayed feed doesn't work). Bright bands = large resting orders = S/R. The ES M5 example: a support
  break confirmed by negative Delta. No thresholds.

## Release 8.0.12 — https://atas.net/ru/blog/latest-8-0-12/
- Cross-trading (analyse ES, execute MES). Auto SL/TP. Widgets: Market Pressure (exponentially decayed buy/sell
  aggression), Price Change (-100..+100), DOM Pressure (limit balance weighted by distance), **Delta Divergence**
  (price vs cumulative delta over 5 s-20 min).
- Market Profile delta modes: delta over volume, proportional, delta-to-volume.
- **ZigZag TPO and Profile** drawing: one profile per swing with three metrics: relative volume, speed = price
  range / duration, density = volume / range (a Weis-wave style comparison).
- Account Info Display. Trading Journal with Playbook tags (expectancy per setup).

## Release 8.0.14 — https://atas.net/ru/blog/latest-8-0-14/
- Market Profile renamed **Volume Profile & TPO**: TPO display modes, manual width, delta histogram built from
  the period start.
- **Big Trades**: auto-filter sensitivity Weak/Medium/Strong (relative to average trade size), a min-volume
  warning, and **Zones mode** (lines from big-trade clusters as S/R; filters: body or wick trades;
  all/trend/reversal candles; line length).
- Also: custom sessions in chart and DOM; ZQ (Fed funds, price = 100 - rate); unified templates; price-axis
  linking.

## Release 8.0.15 — https://atas.net/ru/blog/latest-8-0-15/
- MBO bundle in Heatmap (Iceberg, Sweeps, Stop Runs trackers; Rithmic; Ultra plan). Risk Manager (see 7.3).
  Replay modes (generated ticks+DOM / real ticks + generated DOM / real ticks + DOM). **Overlay** of several
  instruments (lead/lag, confirmation). Global objects shown in Smart DOM. Single-stock futures.
- Indicator duplication. Example: Big Trades 100-500 contracts in one copy and 1000+ in another.

## Grid trading — https://atas.net/ru/blog/chto-takoe-setochnaya-torgovlya/
- Grid inside a range (example $90-110 in $1 steps).
- Examples:
  - Std-Dev Bands grid on S&P: add on exits beyond the band, close everything at the opposite band, no stop;
  - ADX below a threshold as a range filter (gold; threshold not given);
  - breakout grid with stop orders;
  - Camarilla grid (short at resistance, long at support, exit at PP, no stops);
  - profile-bump grid.
- A crypto grid bot (281 followers) ended negative. Risk: a trend breaking out of the grid.

## Halloween strategy — https://atas.net/ru/blog/halloween/
- Long US stocks from 31 Oct to 30 Apr. Cited: higher Nov-Apr returns in 36 of 37 markets (an AER study);
  3 of the last 4 cycles profitable. Anomaly, cause unexplained.

## Anti-martingale — https://atas.net/ru/blog/stoit-li-ispolzovat-strategiyu-anti/
- Size up after wins, down after losses (by capital, volatility or system performance). Kelly-type formula
  ((W/L+1) x winrate - 1) / (W/L): 40% winrate with W/L 2.5 gives about 16% risk. Larry Williams' 11,000%
  contest return with large drawdowns. Martingale example: 11 losses at a $10 base lose $20,470.

## Pyramiding — https://atas.net/ru/blog/piramiding-v-trejdinge/
- Add only in a clear trend after a breakout-retest-hold, in equal sizes. Each add risks about 2% (100-pip stop
  for a 200-pip target, 1:2). Move all earlier stops to the newest stop. Example outcomes: worst/best -2%/+12%,
  then 0/+20%, then +6%/+24%. Do it at most about once a month.

## Averaging down — https://atas.net/ru/blog/usrednenie-v-treydinge/
- Add against the position at 2x size. One stop for the whole series, losing at most 1% of the deposit. Test
  for at least 1 year on history and 1 year on demo first. Experts only. Delta on daily S&P used as an example.

## Continuous futures — https://atas.net/ru/blog/continuous-kontrakt/
- ATAS stitches the contract with the most volume each day; the roll comes a few days before expiry; prices are
  not back-adjusted (gaps at the joins). Levels from old contracts may be offset. Profiles on a single new
  contract look thin. Orders go to the actual front contract.

---

## 7. Ungrouped help pages

## Alerts — https://help.atas.net/ru-RU/support/solutions/articles/72000602238
- Alerts can come from Smart Tape, indicators (Order Flow Indicator, Cluster Search, Dynamic Levels, Big Trades,
  RTIndicator, others) and horizontal lines (approach filter in ticks). Shown at Home > Alerts. Telegram only
  (email dropped). Alerts don't fire if ATAS is closed or the PC is asleep.

## Instrument Studio — https://help.atas.net/ru-RU/support/solutions/articles/72000663409
- Synthetic instruments: an **aggregated book** across contracts or venues (e.g. ES+MES, with volume multiplier
  0.1); **order-event views** (adds, cancels, fills per price; MBO); **spreads** = primary + Σ(multiplier x
  secondary) + offset.
- Filters: order/trade size, order age in ms, distance from best bid/ask (MBO only).
- Footprint and Big Trades work on synthetics. The DOM/Heatmap shows the filtered book. History starts at
  launch, up to 1M trades. MBO heatmap recording takes about 2-3 GB/day for ES. No trading on synthetics and
  not available in Replay.

## Risk Management — https://help.atas.net/ru-RU/support/solutions/articles/72000662218
- Daily limits per account: loss limit, profit target, trades per day, consecutive losses (plus a loss threshold
  so tiny losses don't count), optional commissions. Modes: Notify, or Stop trading (reduce-only).
- Lock rules: any time / password phrase / prohibited until reset. Open PnL is checked several times per second.
  It never closes positions itself. An event journal is kept.

## Replay (market simulator) — https://help.atas.net/ru-RU/support/solutions/articles/72000662219
- Replays completed sessions for Chart, SmartDOM, Heatmap and Tape in sync. Data: candles / ticks /
  ticks + DOM (needed for Heatmap/DOM). Fills are idealised (no slippage, queue or partial fills), so results
  don't prove an edge. dxFeed charts can't be replayed. Results go to the "Replay Account" in the Trading Journal.

## Elliott ABC correction drawing — https://help.atas.net/ru-RU/support/solutions/articles/72000660007
- Labels A-B-C after an impulse. No Fibonacci or validation rules in the text. The other Elliott objects
  (Triangle ABCDE, WXY, WXYXZ: 72000660008/9/10) were not read (same kind of page).

---

## 8. Identified but not read (low value or blocked)
- Downloads required (not allowed): the three ATAS books above.
- Blog, still ungrouped, low priority: kurs-bitkoina-2024, 9-strategiy-opcionov, chto-znachit-dominatsiya-bitkoina,
  atas-market-replay (blog), vysokochastotnyy-treyding-likvidnost, vliyanie-hft-na-treyding, analiz-akcii-apple,
  boost-atas-2, obnovlenie-atas (update list), Elliott drawing pages 72000660008-10, Trading statistics
  72000602476. Plus about 150 general, fundamental, crypto-news and psychology posts, correctly out of scope.
- Source code not read: ActiveVolume.cs, InsideEqualsBar.cs, SWWMA.cs, HeatmapProfileIndicators.cs.
