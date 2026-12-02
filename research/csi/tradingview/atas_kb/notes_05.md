# ATAS KB — group g5: Platform (chart types, footprint settings, DOM / Smart Tape / Heatmap / modules)

Notes paraphrased (no copying). Source pages are atas.net/ru blog, product pages and help.atas.net/ru-RU.
Data legend: OHLCV | DELTA (aggressor buy/sell volume) | OI | FUNDING | FOOTPRINT (volume per price in a bar) | DOM (order book).

---

## 1. COT indicators — https://atas.net/ru/blog/cot/
- 3 COT indicators (ATAS 5.7.22.2): Net Positions (Commercials / Large Speculators / Small Traders, Legacy report), Open Interest (COT), COT Index. Only display settings (colour, line type, panel). CFTC data: positions as of Tuesday, published Friday 15:30 ET; ~3-day lag; intraday = flat lines; crypto = zeros.
- RSI can be applied to a COT series (source = Indicator / COT Net Positions / Small Traders).
- Examples (qualitative, no entry/stop/exit): Commercials extremes contrarian (wheat 2019; nat gas); Large Speculators net-long making lower peaks while price rises = trend fading (6E); Small Traders extremes = contrarian (Live Cattle; gold with RSI on Small Traders).
- Two-layer method (6C / USD-CAD May 2021): weekly Commercials extreme -> short bias; daily cluster chart for timing: test of round 0.83 with heavy volume but close below = bearish; next day retest with weak volume = sell. Stop/exit not specified.
- OI rule of thumb ("common opinion"): price up + OI up = bullish; price down + OI down = bullish; price down + OI up = bearish; price up + OI down = bearish.
- No win-rate claims; explicitly says no guarantee.
- Data: COT weekly (external CFTC), OHLCV daily/weekly, FOOTPRINT for entries.

## 2. Bid/Ask Tape (spread tape) — https://atas.net/ru/blog/spredovaya-lenta/
- Module showing every print split into volume at bid / inside spread / at ask, with time (sec), bid price, ask price, delta change, freeze button. No filters (unlike Smart Tape which filters large volume, shows OI, average volume, number of levels eaten).
- Situation 1: at support retest, ask volume above average and above bid volume -> defenders -> long bounce. Entry/stop/exit not specified.
- Situation 2: big ~equal bid and ask volume at key level, price chopping -> fight; false breaks common; stay out or reduce size. Example RTS: level held in downtrend (market-maker defence).
- Setup: price tests SMA(50) and ask volume rises while bid volume ordinary -> trade with majority ("probably" profitable; no numbers).
- Level defence may be active (market orders) or passive (limit/mini-iceberg absorption).
- Combine with: delta, OI (MOEX) to see opening/closing of positions, SMA(50), S/R levels. Good for scalping.
- Data: tick prints with aggressor + bid/ask quote at trade time (DELTA); OI optional.

## 3. All Prices module — https://atas.net/ru/blog/kak-lehko-postroyt-vazhnye-urovny-s-pomoshchiu-modulia-all-prices/
- Table per price for a period (current/previous day, week, month, contract, custom). Price Scale groups N levels (example 4). Columns: Price, Volume, Trades, Bid (market sells), Ask (market buys), Delta=Ask-Bid; max Volume and max Trades highlighted; sortable.
- Method 1 (ES): find level with most negative delta of the week (~-9432) -> project onto next week (3365): bounces, then break, then flip S->R. Wait for return to level and find entry on lower TF. Entry/stop/exit not specified.
- Method 2 (MOEX gold): max positive delta +3878 (>2x the 2nd row) near $2060 marked the top (passive sell limits absorbing) -> extreme delta imbalance can flag extremes.
- Daily routine (6E): yesterday All Prices -> sort by delta -> project largest + and - delta levels to today -> extend strongest -> watch reaction, confirm on lower TF.
- Alternative: Volume Profile in Delta mode. No profitability claims.
- Data: FOOTPRINT-type (per-price bid/ask volume, trade count).

## 4. Speed of Tape — https://atas.net/ru/blog/alternativnyiy-analiz-lentyi-printov-s-indikatorom-speed-of-tape-v-atas/
- Measures quantity per time (seconds): trades, volume, delta, buy trades, sell trades. Highlights bars over threshold + histogram with moving average. Default yellow. Several instances on a chart allowed.
- Autofilter (default on, by trade count, adjustable averaging period) or manual thresholds. Examples (TSLA 5 min): red = sells >3000 shares within 15 s; green = buys >3000 within 15 s; delta mode = delta change >2000 within 15 s.
- Best on tick/small TF (the whole bar is painted).
- Patterns (qualitative): breakout of resistance with rising volume + accelerating buys = long; after breakout buy speed collapses and sell speed spikes = failed-breakout warning; speed slows at level = level holds; in a range speed back to average, opportunity when speed+volume accelerate; negative-delta speed bar at level but price doesn't fall = absorption by limit buyers; positive-delta bar, speed fades, price stalls = exhaustion; close back above key level on rising volume/buy speed = buyers hold; slow tape + mixed = indecision. Levels from highs/lows of high-volume bars.
- Combine: SoT(buys)+SoT(sells); SoT+Volume; SoT delta mode + levels. No profitability claims.
- Data: tick tape with aggressor (DELTA), OHLCV.

## 5. Japanese candles and Range XV — https://atas.net/ru/blog/yaponskie-svechi-i-grafik-range-xv/
- Range XV: candles built on price movement of N points from previous open/close (exact algorithm proprietary). Example Range XV 20 vs 5-min: a 5+ hour flat became one candle. Same-colour run = unopposed move; opposite-colour candles = resistance.
- Combination: Delta (buyer interest growing in a downtrend) + Open Interest (both sides closing) -> downtrend may be exhausting (hypothesis).
- Setup (RIH0, Range XV 20 + SMA, SMA period not stated): after prolonged intraday downtrend, first sustained break and hold above SMA -> long bias; buy pullbacks at midpoint of a prior candle; stop below low of that candle; exit not specified. On time chart the same SMA gave a false break.
- No profitability claims. Data: tick price for construction, OHLCV, DELTA, OI.

## 6. Top-7 DOM setups — https://atas.net/ru/blog/top-7-setapov-v-birzhevom-stakane/
- Tools: Smart DOM, footprint on small TF, Range charts, Bid/Ask tape with delta, volume profile POC and "profile step" (difference in contracts between adjacent levels), correlated markets, OI.
- Common: intraday; R:R must be > 1:3; described for longs, mirror for shorts; stops "a few ticks".
  1. Pullback to range: trend, breakout of range (daily/narrow) with stop-run, pullback to upper edge, new buying -> long. Stop a few ticks inside range; target above previous high; invalid if price returns into range without stop-run.
  2. Pullback to iceberg: breakout, small pullback, heavy volume on 1-3 consecutive levels, sellers hit but price doesn't fall (absorption, confirmed by spread tape delta and rising OI) -> long. Stop few ticks below iceberg; target above previous high; exit if can't exceed it. Works well on ES.
  3. Pullback with vanishing pressure: sell orders shrink at each level during pullback, buyers return -> long when price turns up; stop a few ticks; target above previous high (silver example).
  4. Correlated markets: trade slower market when faster one resumes (1 tick ES ~ 4-5 ticks NQ per article). Invalid if leader reverses below previous low.
  5. Range trading: low volatility (summer, pre-holiday/news); range wide enough for 1:3; buy near lower edge / sell near upper edge where profile step changes significantly; volume and speed falling near edges, rising near POC; stop a few ticks outside; target full range, realistically 1/2-3/4; invalid on breakout.
  6. False breakout: slow market, extreme tested several times; sharp cascading breakout triggers stops, then volume/iceberg stops it and price returns -> fade back to opposite range edge; stop a few ticks beyond absorption point.
  7. Pure momentum: news-driven impulse with no resistance/volume nodes, moves 2-5%; add along the move; never fade; stop not specified; invalid when range forms.
- Profitability: R:R >1:3 makes <50% win rate profitable; tables: 20% WR at 1:4 ~ breakeven; 60% WR with 2:1 loss/win = net loss. No backtests.
- Data: DOM, DELTA, FOOTPRINT, OI, OHLCV, correlated instrument.

## 7. Spoofing in the DOM — https://atas.net/ru/blog/spufing-v-birzhevom-stakane/
- Explains spoofing (place and quickly cancel large limit orders). Example (Brent ~115.90): spoof sells were ~87% of all asks within 5 ticks; profit ~$340 in 350 ms for 2 ticks.
- Tool: Smart DOM with a spoofing template (6E@CME): left column = net change of bid limits (placed minus cancelled), middle = prices where changes happen most often (algo activity), right = changes of ask limits; green/red flashes; reset columns before key levels.
- No trading setup, no claims. Data: DOM (order-level add/cancel, ms timing).

## 8. Renko — https://atas.net/ru/blog/kak-torgovat-grafiki-renko/
- Continuation brick = move of 1 box in same direction; reversal needs 2 boxes (e.g. 4-tick box -> 8 ticks). Cluster view of Renko possible.
- Box size: (a) ATR(14) of 5-min: RIH9 ATR 130 / tick 13.63 ~ 9.5 -> period 10; (b) 0.25%-1% of price (0.25% -> period 20); (c) risk-based: min stop = reversal size (brick 4/6/8/10/20 -> reversal 8/12/16/20/40 ticks ~ 109/164/218/273/545 RUB per contract).
- Classic TA works: double top sell at neckline (coinciding with max-volume level), target = head-to-neckline; H&S same; double bottom valid at day low.
- Setups: trend-following on 12-brick Brent — buy each confirmed new high (S/R line one brick above new high); article counts 11 trades, 3 losers (anecdotal); avoid end of session; scale in, trail stop with protective strategies (stop rules not specified). Consolidation breakout in direction of prior move, confirmed by brick close above max-volume level (Dynamic Levels) with positive delta. Reversal bricks reliable at day high/low or max-volume level. WTI 4-brick trend channel: buy at channel points, exit at channel break.
- Indicators: ATR(14), Dynamic Levels, Daily HighLow, Delta, volume profile, Bid/Ask clusters, Volume.
- Data: OHLCV/tick, DELTA, FOOTPRINT.

## 9. Frame types, part 2 — https://atas.net/ru/blog/tipy-frejmov-v-platforme-atas-i-ih-primenenie-2/
- Volume chart: new bar after N contracts (example 3000 on 6E); bar formation speed = liquidity; set N per instrument liquidity.
- Range X / XV / US / Z: price-move bars (example 12); algorithms not disclosed.
- Renko: brick size (example 10); bricks at 45 degrees; reversal needs 2x brick; filters noise, removes some candle patterns.
- Order Flow chart: graphic tape of volume per price, no time; min-volume filter (example 70 contracts).
- BTK: noise-filtering range type (example 7), formula not disclosed.
- Cumulative Trades: chart version of Smart Tape (prints as clusters).
- No setups, no claims ("no frame is better").
- Data: price/tick (range types), volume, FOOTPRINT/tick prints (Order Flow, Cumulative Trades).

## 10. Frame types, part 1 — https://atas.net/ru/blog/tipy-frejmov-v-platforme-atas-i-ih-primenenie-1/
- "Frame" = any bar-building rule: time; volume-based (Volume, Delta, Order Flow, Cumulative Trades); volatility-based (Tick, Reversal, Range, BTK, Renko).
- Delta chart: bar closes when cumulative (ask-bid) delta reaches threshold (example 200 on 6E).
- Tick chart: N trades per bar; common N = 89, 144, 233, 377, 610, 1000 (example 1000). Combine with volume indicators.
- Reversal chart: Probe (min bar height, example 10) and Value (pullback that closes bar, example 5) -> 10/5 on 6E; look where the volume node sits inside the bar; pair with cluster view.
- Range chart (Nicolellis 1995): N ticks (example 12); bars close at high/low so candle patterns don't work well.
- No setups; no claims ("not a holy grail").
- Data: OHLCV, DELTA (delta chart), FOOTPRINT (cluster view), trade count.

## 11. Why use range bars — https://atas.net/ru/blog/zachem-ispolzovat-rendzh-bary-v-trejdinge/
- Range bar = fixed tick span, time ignored, closes at high or low. Examples 8 ticks 6E vs 5-min, 12 ticks 6B vs 15-min. Idea: a trader targeting 8 ticks per trade can use an 8-tick range chart.
- Only qualitative claims (faster, less lag, "very accurate" signals) — no numbers, no setup.
- Data: tick price.

## 12. Reversals with Smart Tape (triangle pattern) — https://atas.net/ru/blog/kak-nahodit-razvoroty-s-pomoshyu-smart-tape/
- Smart Tape columns: Time, Price, +/- (uptick/downtick vs previous print), Avg (average print size); print aggregation; Minimum Volume filter examples: ES 10, FDAX 3-6, 6E 6, GC 5. History mode: select chart area -> tape shows its prints; prints not at best bid/ask shown in blue.
- Pattern: (1) a "triangle" shape in the +/- column (climax of previous move) at an important level, then (2) confirming prints in opposite direction (consecutive same-sign prints, rising average size). Examples: ES bearish ~5015, bullish ~4990; DAX bullish ~16970, bearish 17100; 6E bullish 1.07850, bearish 1.08000; GC failed bullish at 2040.
- Procedure: mark S/R -> wait approach -> triangle -> enter on confirmation -> stop beyond where triangle ended -> target by math or context. Size of triangle, number of confirm prints, TF: not specified.
- Combine with S/R, round numbers, footprint, DOM Levels, Big Trades, Volume Profile, Market Replay.
- Cons: not all patterns work; live looks different than history; Binance futures need different settings; scalpers/intraday only. No claims.
- Data: tick prints with tick direction / aggressor (DELTA-level tick data).

## 13. Smart DOM update — https://atas.net/ru/blog/smart-dom-update-overview/
- Columns: Orders/PnL, Today profile, Price, Change Bid, Bid, Sells, Buys, Ask, Change Ask, Liquidity Map (short heatmap), notes.
- New: Price Digits; Show Last Trade; PnL by level; draggable order marker with queue position; profile clear (X) / restore (R); hover highlight; auto-centering every 60 s and when price moves 10 ticks from center, C button (double-click centers all); Depth Changes column with flash and histogram; Show Unavailable Rows; Depth Count.
- No setups (scalping mention; practice in Market Replay with Level II near large-volume levels). Combine with footprint, Big Trades, DOM Levels, Market Profiles, Cluster Search, Speed of Tape. No claims.
- Data: DOM, tick prints.

## 14. Depth of Market pros and cons — https://atas.net/ru/blog/depth-of-market/
- DOM indicator (default on every chart; colours, scale, cumulative depth toggle); DOM Levels (book heatmap on chart); DOM Trader; Smart DOM (session profile, bid/ask columns, one-click trading); Market Replay with Level II.
- Example LTC Binance 1-min: last 65.26 with 425 offered and 100 bid at 65.25; bullish candle, widening spread, price at high -> buyers lifting; must eat 425 to go higher. Entry/stop/exit not specified.
- Example short at 64.68 = level of heavy prior trading (profile) + concentrated resting sells -> small pullback expected. Stop/target not specified.
- Warnings: thin markets unreliable, icebergs hide size, large orders may be spoofs. DOM critical for scalpers, little value for position traders. No claims.
- Data: DOM (Level II), prints, profile.

## 15. Time & sales / Smart Tape configuration — https://atas.net/ru/blog/lentyi-printov/
- Smart Tape columns: time, price, tick change, volume, bid, ask, bid/ask size after trade, average print size, OI (Russian futures only), OI delta column (MOEX). Print grouping (one market order shown as one print). Volume filter (no value). Freeze, pin, templates, alerts, history mode. Opened 3 ways.
- Qualitative patterns: tape accelerates on breakout of significant level (prior-day extreme, max-volume level, ATH/ATL) -> continuation; consecutive higher (lower) bids/asks confirm trend; tape slows on pullback -> continuation; large prints at S/R may hold or break; large sells in uptrend -> pullback/reversal or just profit-taking at resistance. Mark levels in advance. Nothing numeric.
- Combine tape + TA + cluster analysis; + Smart DOM; + OI delta. No claims.
- Data: tick prints (DELTA), OI (optional), DOM (Smart DOM).

## 16. Trades on RangeUS — https://atas.net/ru/blog/kak-iskat-sdelki-na-grafike-rangeus/
- RangeUS: trend bars and reversal bars; parameters Tick Trend, Tick Reversal, Open Offset; example 10/5 on 6E. Long-forming bars = no pressure or strong defence.
- Patterns: repeated reversal bars form S/R zone; heavy volume in one cluster = accumulation -> trade retest; delta strongly one way while bar goes opposite = fading initiative (thresholds not specified).
- Example SiH9 (Tick Trend 75 / Reversal 50 + Delta + OI): bar A delta -14,730, OI +53,600, vol 132k (seller opening shorts); bar B delta +36,000, OI +66,000, vol 266k but price stayed in range; then breakdown -> short on retest of resistance with tight stop; ~500 points next session. Target not specified.
- Parameter rule: V = ATR volatility (example SiH9 H1 ~154 over 10 bars); Tick Trend = V/2; Tick Reversal = Tick Trend x 0.75. Untested starting point.
- Combine RangeUS + cluster mode + Delta + OI + ATR. No numeric claims.
- Data: tick price, DELTA, OI, FOOTPRINT.

## 17. ATAS charts overview — https://atas.net/ru/blog/preimuschestv-grafikov/
- Product walkthrough (part 2 of intro series). Continuous contracts roll when next contract total volume exceeds current (effective next day). Default view = candles + DOM indicator. Periods: time, delta, volume, range, Renko, Range XV, custom.
- Tools: drawing tools incl. custom profile (Market Profile/TPO for any area), fixed volume profile, risk/reward tools; magnifier (M) shows clusters; 400+ indicators; global crosshair; templates vs snapshots; price Scale (BTC Binance tick 0.1 -> Scale 10 = $1 rows; Auto mode; higher scale = cleaner footprint on volatile instruments); linked Smart Tape/Bid-Ask tape with historical mode and min/max size filters; CSV export; Chart Strategies; "Auto transform candles to clusters".
- No setups, no claims. Data: OHLCV, tick trades, FOOTPRINT, DOM.

## 18. Trading with the DOM (Smart DOM lifehacks) — https://atas.net/ru/blog/kak-torgovat-s-pomoshhyu-birzhevogo-stakana/
- Smart DOM: traded volume per level split bid/ask, profiles (today, previous day, contract), limit-change columns, notes, one-click trading. Initial Balance indicator midpoint used as support. Smart Tape filter 10 contracts. MOEX real-time OI (up = new positions; down = closing).
- Thin markets (NQ, DAX, oil: elongated profile) harder; thick markets (ZN, ZB: compact profile) easier for DOM trading.
- Setups (qualitative): (1) impulse following — sharp multi-tick move on above-usual volume with large market orders, go with it (forced closures add fuel, esp. at day high/low); (2) level breakout (day/prior-day high-low, HVN, tails) — faster return to broken level after pullback = likely failure; more volume = more likely breakout; (3) repeated touches of level with ever-shallower pullbacks -> breakout probability rises; (4) fade: after rally, large offers appear at top and buying stalls -> pullback (counter-trend; downward bounces easier); (5) "bait": very large volume but price does not move -> smart money may move the other way.
- Risk rules: max loss 2-4 ticks; target ~3-6 ticks; exit at once if against; take profit when impulse fades; stop trading when volume dries up / long range; one instrument, few hours a day.
- MXM9 14 May 2019 example: range 13:30-15:30, breakout ~15:00 with falling OI, later rising OI at second level with inferred iceberg absorption, then impulse (Gazprom ~13% of index).
- Anecdote: trader on 10Y T-note futures, 08:30-11:30, 6-20 trades/day, unprofitable year 1, inconsistent year 2, then consistent (no numbers). Executed volume matters more than limits.
- Data: DOM, tick prints (DELTA), profiles (FOOTPRINT), OI (MOEX).

## 19. Tape Patterns indicator — https://atas.net/ru/blog/poluchayem-preimushchestvo-s-pomoshchyu-indikatora-tape-patterns/
- Reads the tape and marks price levels (coloured squares) where prints match criteria: min single-print volume, min total volume of a chain, time gap between prints, relative chain size; detects very fast print chains (algos) and block prints. Thresholds found empirically per instrument; time window filter (e.g. 10:00-11:00); current session only.
- Example GMKN 15m: large sell print at prior-day low but no breakdown -> limit buyers defend -> long, target prior-day VWAP. Entry/stop not specified.
- Example RIU0 15m (10:00-11:00, small/medium filter): tape accelerates on break above local high but OI falls -> move from stops, not new positions -> false breakout (stop run); target next local high.
- Example RIU0 5m small prints: volume confirming volatile bars -> follow, do not fade; wait for confirmation; in flat, appearing volume may signal reversal; large volume near close = intraday closing.
- Combine with OI Analyzer, prior-day VWAP/POC. No claims.
- Data: tick prints (DELTA), OI.

## 20. Reversal charts — https://atas.net/ru/blog/hrafyky-reversal/
- Reversal chart: min bar height (ticks from open) + reversal size; presets 7/4, 10/5; example 150/100. Bars may have no wicks; gaps possible; tune per instrument.
- Cluster Search in 6E 10/5 example: bullish = ask volume >100 contracts on the lower wick of a bullish candle (blue squares); bearish = bid volume >100 on the upper wick of a bearish candle (lilac).
- Rule idea: bullish reversal = large ask cluster on lower wick of bullish candle, rising volume, close above prior candle; confirm by next candle closing higher (bearish mirror). Trend filter: rising lows favour longs, falling highs favour shorts. Entry/stop/exit not specified.
- TSLA 5m vs reversal: second test of support (low risk); break of prior high on elevated volume; stalls at prior high.
- Formations: V (high-volume down bar fully covered by up bar), W (double/triple, H&S), U (rounded). No claims.
- Data: tick price, OHLCV, FOOTPRINT (bid/ask per price).

## 21. Cluster chart capabilities — https://atas.net/ru/blog/vozmozhnosti-klasternyih-grafikov/
- Open footprint: Mode > Clusters, stretch time axis, mouse wheel, Shift+K, auto-transform. Scale (e.g. 100) merges levels.
- DOM indicator: red bars resting sells, green resting buys.
- Footprint modes: Volume (gradient, delta-coloured, histogram with max level outlined, digital histogram, Volume Trade with avg size per trade); Trades (gradient, delta, histograms); Bid x Ask (standard, delta-coloured, Ladder, histogram, Volume Profile, Delta Profile); Delta (Delta, Volume x Delta, Delta Profile).
- Settings: Content, Mode, Border, Color Scheme (heatmap), Additional Footprint, Outer Border, Text, Maximum Level, Proportion (Custom value, cut-off), Value Area, Bid/Ask Imbalance highlighting, Filters.
- Qualitative: imbalances at levels influence short-term price; strong buy delta while price falls = failed buyer attempt; aggressive orders sweeping several levels = large execution. No rules, no claims (says footprint more informative than candle patterns/MAs/oscillators).
- Data: FOOTPRINT, DOM, OHLCV.

## 22. Best heatmap software 2026 (vendor comparison) — https://atas.net/ru/blog/best-heatmap-trading-software-2026/
- ATAS Heatmap (Beta, GPU, claims ~650+ FPS, 3D mode with walls and trade bubbles); footprint 400+ configs; Order Flow chart; 240+ indicators (Big Trades, Speed of Tape, CVD, CVD Pro); Smart DOM, DOM Trader, Smart Tape, MBO DOM; Icebergs/Stop Runs/Sweeps trackers (inconsistently listed as roadmap/launched).
- Competitors: Bookmap, Quantower (DOM Surface), TradingLite, NinjaTrader Order Flow+, DeepDOM, Sierra Chart, Jigsaw, Tiger.com — prices/features as marketing claims.
- Combination: heatmap flags a level -> footprint + volume filters confirm; heatmap/footprint/Smart DOM on one synced price scale. No setups, no trading-result claims.
- Data: DOM (L2), MBO for icebergs, tick prints.

## 23. Heatmap in trading — https://atas.net/ru/blog/heatmap-atas/
- Heatmap = history of resting limit orders (price x time, brightness = relative density). 20+ palettes, 3D. Bubbles = executed trades (size = volume, colour = aggressor). DOM overlay. Volume indicator coloured by delta (sources: total, ask, bid, ticks). CVD. Related: DOM Trader, DOM Levels, footprint heatmap colouring, Smart Tape, Aggregated Liquidations and Coinglass OI (crypto), TTW Iceberg Detector (3rd party).
- Patterns (context only, no entry/stop numbers):
  1. Absorption: bright zone holds on approach + large bubbles at level in one direction + delta diverges from price -> long (sellers hit bids, price holds) / short mirror; invalid if level breaks. All three together = strong context; one alone = just watch.
  2. Exhaustion: no opposing wall, bubbles shrink bar by bar, no new highs in thin zone.
  3. Iceberg: level refills as executed, traded volume > visible size; confirm with footprint, Smart Tape repeated equal prints, iceberg detector.
  4. Liquidity sweep: brief break of known level through bright zone with bubbles, then sharp reversal (often futures open / macro news); wait for return through the level.
  - Fake liquidity (spoof): zone fades just before touch, price passes without bubbles, delta does not confirm.
- Workflow: heatmap zone -> on contact footprint M5-M30 (per-level delta, imbalances, absorption) -> monitor after entry -> stop/target fixed before contact; invalid if level breaks. CL M30 example illustrative.
- Mistakes: trading every bright zone; no HTF/profile/POC context; confusing liquidation maps (Coinglass/Hyblock, not native) with order-book maps; ignoring delta; too fine scale. No claims.
- Data: DOM (L2), tick prints with aggressor (DELTA), FOOTPRINT, OI + liquidations (crypto).

## 24. Platform overview — https://atas.net/ru/blog/obzor-vozmozhnostey-i-funktsionala-platformyi/
- Intro part 1. Modules: Connections, Smart DOM, Smart Tape (+/- column counts consecutive up/down ticks: +, ++ ...; red market sells, green buys, blue extended hours; speed and buy/sell strength), Bid/Ask Tape, All Prices, Economic Calendar, Alerts (Telegram), Market Replay, Chart (Ctrl+S settings), Cluster modes (Volume, Trades, Bid Ask, Delta; POC/VA), Indicators (Ctrl+I, 240+): Bid/Ask/Delta/Volume, cumulative delta, Cluster Search, volume profile, dynamic/max levels, cluster statistics, Big Trades, DOM Levels, Market Power, Speed of Tape, Tape Patterns, Order Flow Indicator, External Chart, RSI, MACD, CCI, margin zones, MOEX OI. Chart Trader (Ctrl+T) with protective strategies (SL/TP, trailing by step). Statistics module (profit factor, avg win/loss, drawdown). Common settings: value area %, DOM level limit.
- No setups; explicitly not a "profit button".
- Data: tick, FOOTPRINT, DOM, OI (MOEX).

## 25. How the order book works (BitMEX example) — https://atas.net/ru/blog/kak-rabotaet-birzhevoy-stakan/
- Tools: Time & Sales (kept columns time/price/volume; min volume filter 100,000 contracts on XBTUSD; several tapes with different thresholds), DOM histogram on chart (green bids below, red asks above), DOM Levels indicator (lines at large resting orders; filter >1,400,000 contracts; stricter filter = stronger levels), snapshot template.
- Level types: long-lived (large orders not pulled) vs short-lived (appear after breakouts/trends, temporary S/R). Large sell limits placed well before price arrives = possible reversal zones.
- Rules (qualitative): break of a red (ask) DOM level = buyers in control (mirror for green); new bid level after upside break that holds price = more buyers may join; aggressive buys absorbed without price rise = passive sellers defending -> reversal soon (large bid below = "fictitious support" for a large player exiting); stream of aggressive sells at a large ask level, tape turns red, then down impulse = sellers took control; repeated bounces off large bids during advance = bullish character; no reaction of price to large aggressive orders = other side holding with limits. Entry/stop/exit not specified. No claims.
- Data: tick prints with aggressor (DELTA), DOM.

## 26. Footprint + tape + DOM Levels — https://atas.net/ru/blog/analiz-futprinta-i-lenty-printov/
- Footprint 15-min (balance between detail and spread), tape on Cumulative Trades period, DOM Levels as S/R.
- Setup (BTC BitMEX, long): after a fresh down impulse with many red sell cells (weak longs stopped out), price reaches DOM Level ~6900; sell volume hitting it is fully absorbed; price returns above the level; footprint shows buyers and few large sells -> entry in 2 parts: market buy after the bounce + buy limit below in case of retest; sell stop below the DOM support (distance not specified); within ~1 hour "exhaustion of selling", then up impulse. Target not specified. Author: not a rule to buy every DOM-level test. No claims.
- Data: FOOTPRINT, tick prints, DOM.

## 27. Cluster, tape and DOM level analysis examples — https://atas.net/ru/blog/primer-analiza-klasterov/
- Workspace: 2 Smart Tapes (large-only filter + full), Cluster Search on 1-min and RangeUS charts (Bitfinex feed), Market Depth histogram, DOM Levels. No thresholds.
- Scenario A: burst of aggressive buying (Cluster Search green) that fails to break up -> bearish (trap).
- Scenario B: large sell limit above (DOM Level) holds first test, breaks on second (speculative: used to shake out retail / take profit).
- Scenario C: large buy limit (support) hit by aggressive selling (red circles) -> support breaks, sell depth accelerates, tape floods with sells (stops/margin calls) -> possible bounce from liquidation zone. Entry/stop/exit not specified. No claims.
- Data: tick aggressor (DELTA), FOOTPRINT, DOM.

## 28. Order book trading — https://atas.net/ru/blog/order-book-trading-kak-torgovat-po-knige-orderov/
- Tools: DOM indicator (Ctrl+I; colours, cumulative, Scale), DOM Levels (book history from ATAS servers, not all markets), Heatmap, Delta, Volume, Cumulative order book indicator (red asks area up, green bids down, totals), footprint, Market Replay (needs Level II data), Chart Trader/DOM Trader/Smart DOM, Range XV.
- Setups:
  1. Trade off large player orders: long at bright large-bid levels, stop slightly below, expect short move; short mirror at large asks (3-min BNBUSDT Binance Futures). Distances not specified.
  2. Breakout: long on momentum break of large-ask resistance (mirror for short; broken support -> resistance; narrow stops); or wait for breakout test (retest) entry, e.g. NQ 19400. 3-min charts.
  3. False breakout: price breaks a level with large bids, then recovers and holds above -> long (mirror short). NQ 3-min: 19400 broken at US open, reclaimed, became support; later rejection 19500-19520 with negative delta + bearish engulfing = possible short. Numbers for entry/stop/target not specified.
  4. Spoofing awareness: repeated cancellations, orders retreating as price approaches, sudden imbalance shifts = warning; icebergs differ (refill); confirm with executed flow, delta, footprint, price reaction.
- Combination: DOM + executed flow + delta + footprint + volume + DOM Levels + heatmap, price reaction last. Practice in Replay. No claims ("no strategy is best").
- Data: DOM (L2 + history), tick (DELTA), FOOTPRINT, OHLCV.

## 29. Volume analysis (product page) — https://atas.net/ru/volume-analysis/
- Marketing hub: footprint (600+ display configurations, 14 timeframe types), Order Flow (executed trades + limit queue changes), Heatmap, Smart DOM, Smart Tape, profiles, deltas, liquidity maps, options tools. No setups, no claims.
- Data: FOOTPRINT, tick, DOM.

## 30. Footprint charts (product page) — https://atas.net/ru/volume-analysis/footprint-charts/
- Four base types: Volume, Trades, Bid x Ask, Delta (+ Heatmap by Volume/Trades/Delta; Additional Footprint overlay). Full list of modes (Volume Histogram, Bid x Ask Ladder highlights the delta-dominant column, Delta Profile, Delta x Volume, etc.).
- Cluster Statistics: table of 15+ per-bar metrics (Volume, Bid, Ask, Delta, Trades, Max/Min Delta ...). Footprint column and Rolling Footprint column (last N seconds) in Smart DOM. Magnifier. C# API access to ticks.
- Pattern indicators (thresholds not stated on page): Cluster Search (volume, delta, imbalance, cluster position, merged levels/bars), Initial Balance (high/low of first period), Stacked Imbalance (several adjacent imbalanced levels), Absorption (aggressive volume but price barely moves), Exhaustion (price moves while volume declines).
- Paid timeframes: Renko, Reversal, Range X/XV/Z/US. Paid indicators: Big Trades, Adaptive Big Trades, CVD Pro, CVD Pro Multi, Tape Patterns, OI Analyzer. Replay, ATAS Sim, Crypto Sim. No claims.
- Data: FOOTPRINT (tick with aggressor), DOM for Smart DOM.

## 31. Order Flow (product page) — https://atas.net/ru/volume-analysis/order-flow/
- Patterns (no numbers): Absorption (market orders hit dense passive liquidity, volume up, price stalls/pulls back -> reversal or strong range edge); Exhaustion (aggressive volume fades bar by bar in trend -> reversal/deep pullback); Imbalance (one side aggressive volume many times opposing liquidity, price moves through levels fast -> momentum); Tape Patterns (repeated sizes / regular intervals = algos).
- Indicators: Footprint (600+), Cluster Statistics (15+ metrics), CVD / CVD Pro (filter delta by trade size) / CVD Pro Multi (up to 5 size filters) — price up while CVD down = buying initiative lost; Big Trades / Adaptive Big Trades (reconstruct split large executions; adaptive threshold from historical volatility); Market Pressure (buy/sell pressure with exponential decay; VP volume-weighted / POT trade-count modes); Price Change (-100..+100 normalised to volatility); Order Flow chart (new bar on every best bid/ask change, bar height = spread); Order Flow indicator (marker per trade); Speed of Tape; Heatmap; Smart DOM; DOM Trader (Liquidity Map, Orderflow Eclipses, Orderflow Blocks, Only DOM); DOM Pressure (weighted book balance 0-100% per side, closer orders weigh more); MBO DOM (order IDs, queue position; CME via Rithmic).
- Combos: absorption = footprint + heatmap + Smart DOM; exhaustion = footprint + Speed of Tape + CVD Pro; imbalance = footprint imbalance + heatmap + Big Trades; Smart DOM beginner = book + Bid x Ask + Delta columns. Advice: one instrument, one setup. No claims.
- Data: tick (DELTA), FOOTPRINT, DOM, MBO.

## 32. Charts module (product page) — https://atas.net/ru/modules/charts/
- Chart types: line, candle, footprint (600+ configs: Volume/Delta/BidxAsk/Trades, imbalance highlight, bid x ask filter, numbers/histograms). 14 timeframe types: seconds/minutes/hours/custom, Range X/XV/Z/US, Renko, Reversal, Volume, Tick, Delta, Cumulative Trades, OrderFlow.
- Tools: Volume Profile for any period, Big Trades, Cluster Search, Delta, CVD, CVD Pro. No setups, no claims.
- Data: OHLCV, FOOTPRINT, DOM.

## 33. Smart DOM (product page) — https://atas.net/ru/modules/smart-dom/
- Columns: base price/orders, Trades (executed market orders), Depth Changes (limit queue changes), Liquidity Map, Footprint (mini-footprint inside DOM; TF/mode/colour), built-in volume profile with POC, Rolling Footprint, Pooling & Stacking modes (to judge whether level is defended or broken; not explained). Hotkeys, one-click order changes. No setups, no claims.
- Data: DOM, tick prints, FOOTPRINT.

## 34. Smart Tape (product page) — https://atas.net/ru/modules/smart-tape/
- Reassembles exchange-fragmented fills into original order size (e.g. 1000-lot buy split into 1-2 lot fills), ms timestamps, cumulative volume, size filter, colour/sound highlighting, speed and aggression (ask vs bid dominance). No setups, no claims.
- Data: tick prints with aggressor (DELTA).

## 35. Heatmap (product page) — https://atas.net/ru/heatmap/
- Standalone liquidity map from order-book depth: 600+ FPS claim, GPU, microstructure zoom, 3D with trade bubbles, 20+ palettes, synced with Footprint/Smart DOM, indicator overlays. Free on Start plan (crypto L2 from exchange; futures via Rithmic/CQG). Replay on Plus/Pro/Ultra. Free 3-lesson course. No setups, no trading claims (only software-speed claim: ATAS X 2.5x faster, internal tests).
- Data: DOM (L2), tick prints.

## 36. Trading indicators (product page) — https://atas.net/ru/trading-indicators/
- Order Flow indicator (trade circles/diamonds sized by volume; hide small, merge nearby). Cluster Search (filters bid, ask, volume, delta, trades, time; candle direction, distance from extremes; time filter by session). Cluster Statistics (16 metrics: Volume, Session Volume, Volume/sec, Bid, Ask, Trades, Delta, Max/Min Delta, Delta Change, Session Delta, Delta/Volume, Session Delta/Volume, Time, Duration, Height). Big Trades (reassembles split orders; Adaptive mode by volatility and time of day; auto-filter vs average volume with sensitivity; Zones mode draws S/R from large trades). DOM indicator. Volume (Volume mode / Tick mode). Delta, CVD (from session start), CVD Pro (by trade size). Tape Patterns. Speed of Tape.
- MBO bundle (Rithmic only): Iceberg Tracker (order IDs + refill volume -> hidden size), Stop Runs Tracker (cascade of stops turning into market orders; total forced volume), Sweeps Tracker (aggressor IDs regroup fills into one aggressive order).
- Levels: Volume Profile & TPO (POC, VAH, VAL; Width %), Stacked Imbalance (aggressive side exceeds opposite by Imbalance Ratio on N consecutive levels -> S/R zones), VWAP (day/week/month/year + std bands), DOM Levels, Fair Value Gaps (bull/bear impulse gaps, midpoint line, hide filled), Margin Zones (collateral / tick value; levels 25/50/100/200%), Maximum Levels (max volume/delta/trades per day/week/contract), Dynamic Levels (POC/VAH/VAL migration with alerts).
- Qualitative: delta/price divergence; stops beyond dense liquidity; sweep levels often become S/R on return; tape acceleration often precedes impulses. Combos: VP (value) + Stacked Imbalance + Delta; Delta + DOM Levels + VWAP intraday; volume + order flow + classic TA = "triple confirmation". No numeric claims.
- Data: DELTA, FOOTPRINT, DOM, MBO, OHLCV, contract specs.

## 37. Options analysis (hub) — https://atas.net/ru/options-analysis/
- Thesis: 0DTE SPX options (~half of SPX option volume per page) drive ES via market-maker hedging; large OI strikes may stall or accelerate price; positive GEX dampens, negative GEX amplifies; OPEX 3rd Friday resets hedges; Charm hedging intensifies near session end. No rules.
- Tools: Options Board & Strategy Analyzer (Pro/Ultra), Options Chain Suite (daily: OI Profile, Key Levels incl. Max Pain, Expected Move, GEX Profile; Rithmic/IB), X-Ray Suite (Ultra, minute SPX via OptionsDepth, 12 indicators). Greeks explained. No claims.
- Data: options chain (OI, greeks, IV), minute options flow, futures price.

## 38. Options X-Ray Suite — https://atas.net/ru/options-analysis/x-ray/
- Recalc every 60 s; participants Retail, Pros, Firms, Brokers, Market Makers; values in ES-equivalent.
- 12 indicators: Key Levels (Call Wall, Put Wall, Slippery = negative-gamma pocket, Flip = zero gamma, Pin for 0DTE); Flow (options volume by participant, Net, Repositioned); Hedge Pressure (MM delta change since session start, resets daily; rising = MMs selling futures; ~04:00-16:00 NY); Flow Delta (Retail+Pros default; by expiry 0DTE..E+4); Strike Profile (GEX/DEX/VEX/CEX by strike); Big Trades (bubbles, filter 0.01%-20%, default top 2%); Strike Heatmap; Expected Move (to close, updates every minute); GEX Heatmap (DAMPING/AMPLIFYING zones, zero-gamma lines, projection); Charm Heatmap (SELL/BUY PRESSURE AHEAD, strongest last hour); Surface Profile (Density / Hedge Response, e.g. 10-point window); Market State (BACKDROP, IMPULSE over 15 min, DECAY 30 min ahead, ROOM, PRICE directional/rotational).
- Interpretive rules: Hedge Pressure moving with price = damping, against price = amplification; positive gamma above price acts like resistance; price above Flip damped, below Flip amplified; use Charm for end-of-day flows. No entries/stops; no claims.
- Data: minute SPX options flow with open/close & buy/sell tags (OptionsDepth), greeks, IV, OI, ES price.

## 39. Options Chain Suite — https://atas.net/ru/options-analysis/chain-suite/
- Daily OI snapshot (after close) + real-time prices/IV. OI Profile (modes: Open Interest, Day Volume, Net OI call-put); Key Levels (Max Pain, Call Wall = resistance, Put Wall = support, daily volume peaks; "expiration magnets"); Expected Move (implied range to expiry; breakout strength, volatility overbought/oversold); GEX Profile (dealer gamma by strike, damping zones, Flip Levels). No formulas, no rules, no claims.
- Data: options OI, IV, prices, futures feed (Rithmic/IB).

## 40. Options Board & Strategy Analyzer — https://atas.net/ru/options-analysis/options-board-strategy-analyzer/
- Board: all strikes/expiries with bid/ask/last, IV, Delta/Gamma/Theta/Vega, volume, OI, ITM/OTM colours, series filters. Analyzer: simulate single and multi-leg positions, what-if on price/IV/time, futures hedge, breakevens, theta. No trading. No setups, no claims.
- Data: options chain (Rithmic/IB), futures price.

---
# Help-center articles (help.atas.net/ru-RU) — mostly UI/settings reference, no trading setups unless stated

## 41. Chart window — https://help.atas.net/ru-RU/support/solutions/articles/72000602255
- Toolbar: instrument, Overlay, timeframe, display mode (Bars, Candles, Transparent Candles, Line, Clusters, Mountain, Hidden), trade volume selector, crosshair modes, zoom mode, drawing tools (incl. market profile plain/fixed/anchored, VWAP, Dynamic POC, CVD correlation, Fibonacci, long/short position, Elliott), indicators, templates, Scale, Go to Date, linked windows (Smart Tape / Bid-Ask tape, real-time or historical mode), trading panel. No setups. Rule: check trade volume before ordering.

## 42. Charting — https://help.atas.net/ru-RU/support/solutions/articles/72000602256
- Open chart via Instruments Manager; load more history: turn off Auto, set Days or date range. Continuous contract rolls when next contract daily volume exceeds current; if platform stays open, restart needed to roll. No setups.

## 43. Chart periods and types — https://help.atas.net/ru-RU/support/solutions/articles/72000602350
- Configure periods (Timeframe, Label, Default loaded days). Types: Minute (e.g. 3), Seconds (e.g. 45), Tick (e.g. 144 trades), Volume (e.g. 500 contracts; larger for liquid), Delta (bar closes when ask-bid difference reaches value), Range (RangeX/XV/US/Z, algorithms undisclosed), Renko (ATAS shows wicks), Reversal (Probe = min move, Value = pullback), Order Flow (volume distribution in bar range; min volume filter), Cumulative Trades (min/max volume filter to isolate participant groups). No setups.

## 44. Chart display modes — https://help.atas.net/ru-RU/support/solutions/articles/72000602349
- Bars, Candles (default), Transparent Candles, Line (close), Area, Hidden, Footprint (sub-modes Volume, Delta Profile, Bid x Ask, Volume & Delta). Auto-transform footprint to candles on zoom-out (on by default; Visual Settings > Other). No setups.

## 45. Crosshair types / navigation — https://help.atas.net/ru-RU/support/solutions/articles/72000602265
- Pointer, Crosshair, Global Crosshair, Sync Crosshair; wheel modes Zoom, Scroll, ZoomXY; scale dragging, history scrolling, return to last bar, reset scaling. UI only.

## 46. Working with templates — https://help.atas.net/ru-RU/support/solutions/articles/72000602515
- Save / Edit / Set as default / Export / Select chart templates. UI only.

## 47. Recommended templates gallery — https://help.atas.net/ru-RU/support/solutions/articles/72000602455
- Learn tab gallery of built-in templates for Chart, Smart DOM, Smart Tape, Positions. UI only.

## 48. Scale function — https://help.atas.net/ru-RU/support/solutions/articles/72000602462
- Merges N adjacent price levels into one (affects footprint and DOM compression); Scale, Scale by Lower Level, Auto. No values. UI only.

## 49. Chart visual settings — https://help.atas.net/ru-RU/support/solutions/articles/72000602496
- Groups: Main (incl. Candles Direction Mode), Current Price, Crosshair (snap to price), Grid, Axis, Candles, Bars, Line, Session Time (custom session start/end), Volume Visualization (minimize values, decimals, volumes in USDT), Drawing Objects (magnet), Other (auto footprint conversion with size threshold, offsets, wheel), Update Intervals (FPS). UI only.

## 50. Footprint settings — https://help.atas.net/ru-RU/support/solutions/articles/72000606631
- Content: Volume, Trades, Volume and Trades, Volume and Delta, Delta, Centered Delta, Bid x Ask, Centered Bid x Ask, Bid/Ask, None. Mode: Full Row, Bid/Ask Profile, Volume Profile, Trades Profile, Delta Profile, Bid/Ask Ladder, Positive/Negative Delta Profile. Color scheme: Delta, Solid, Volume/Trades/BidAsk proportion, Heatmap by Volume/Trades/Delta. Upper Cut-Off % (e.g. 5% = top 5% get max colour), Contrast. Additional Footprint. Outer border (Body/Candle/None). Text, divider, width to show text. Maximum level type: Volume, Trades, Bid, Ask, Negative Delta, Positive Delta. Value Area colour. Proportion mode: Bars / Visible Area / Whole Chart / Custom value.
- **Bid/Ask Imbalance (exact rule):** compare bid volume at price P with ask volume at price P+1 tick (diagonal). If lower bid exceeds upper ask by Imbalance Rate -> highlight bid (sell imbalance); if upper ask exceeds lower bid by the rate -> highlight ask (buy imbalance). Default Imbalance Rate 150%. Example: ask 30, rate 350% -> bid must exceed 105. Extra filters: Volume Filter (min volume), Minimum Difference (absolute), Ignore Zero Values.
- Filters: Bid, Ask, Volume, Trades, Relative Volume (% of max), Relative Trades; e.g. Relative Volume 90% highlights cells >90% of max.
- No trading rules. Data: FOOTPRINT.

## 51. Quick lines, drawing toolbar, drag instruments — https://help.atas.net/ru-RU/support/solutions/articles/72000660402
- Right-click price/time scale for quick lines/rays; drawing toolbar sizes; per-timeframe visibility of objects; draw across charts; drag instrument between modules; Rithmic data-source badge. UI only.

## 52. Overlay (another instrument on chart) — https://help.atas.net/ru-RU/support/solutions/articles/72000662600
- ATAS 8.0.15+. Overlay a second instrument (e.g. NQ on ES) for visual comparison only (no trading, indicators not computed on it). Uses chart timeframe (not on Order Flow / Cumulative Trades), up to 30 days. Display Line (default, Close) / Candles / Area; Width 1-10 (1); Opacity 10-100% (80%); Scale 0.01-100 (1); price-scale modes: Synced with chart (default, % change x Scale), % of visible range, Separate axis, Main price scale. Uses: who breaks a level first, confirmation/lag between related instruments. No rules. Data: OHLCV of second instrument.

## 53. Drawing object: Anchored VWAP — https://help.atas.net/ru-RU/support/solutions/articles/72000629129
- (WebFetch saw empty body; read fully via browser.) VWAP from a chosen anchor bar with up to 3 upper and 3 lower standard-deviation lines (Deviation 1/2/3 values configurable, fills). Source: Open, High, Low, Close, HL2, HLC3, OHLC4, HLCC4. Volume type: Total, Bid, Ask. No setups. Data: OHLCV (bid/ask volume optional = DELTA).

## 54. Drawing object: Market Profile and TPO — https://help.atas.net/ru-RU/support/solutions/articles/72000629130
- (Read via browser.) Profile peaks/valleys: Sensitivity = window in price levels; a level is a peak if its volume exceeds every level within N above and N below (valley if lower); e.g. 10 = compare with 10 up and 10 down; include High/Low; extend; alert on touch.
- Modes: Profile, TPO, Volume Profile & TPO, Profile over TPO. Profile type: Volume, Trades, Delta, Delta one-direction, Delta over volume, Delta proportional to volume, Delta to volume, Bid-Ask, Bid|Ask split. Display: bars, solid, border, heatmap (upper cut-off %). Max level type: Volume, Trades, Delta, +Delta, -Delta, Bid, Ask; extend until touch. Value area lines/area (VAH/VAL). Dynamic POC.
- TPO: letters, price merge (ticks per row), colouring, letters/blocks, Open/Close markers, sub-period minutes, split sub-periods; TPO POC; TPO value area; single prints; buyer tail (lower boundary single prints) and seller tail (upper boundary single prints) with minimum number of TPO rows; Initial Balance (start sub-period, length in sub-periods). Filter min/max. Alerts: POC change, price touching POC, VAL, VAH, price approaching line within N ticks.
- No trading rules. Data: OHLCV + FOOTPRINT (volume/bid/ask per price) + time.

## 55. Drawing object: Dynamic POC — https://help.atas.net/ru-RU/support/solutions/articles/72000629131
- (Read via browser.) Shows the evolving POC (max-volume price) of a selected chart area, updating in real time; settings: line, background, per-bar volume, text colour. Data: FOOTPRINT (volume per price).

## 56. Drawing object: CVD correlation — https://help.atas.net/ru-RU/support/solutions/articles/72000629132
- (Read via browser.) Shows change of cumulative delta over a selected time span; only line style settings. Data: DELTA.

## 57. ZigZag TPO and Profile — https://help.atas.net/ru-RU/support/solutions/articles/72000656762
- Manual ZigZag (min 2 points) with per-segment metrics: Size (ticks, %), Volume, Delta, Speed = ticks / minutes, Density = volume / ticks, plus volume profile and/or TPO (POC, VA), TPO sub-period default 30 min, Initial Balance, single prints.
- Interpretation: strong move = high speed + delta in move direction + significant volume + relatively low density; weak move = low speed + delta against move + small volume + high density. Low density = impulse; high density = accumulation/distribution. Segment POCs = reference levels (often later S/R); POC migration shows activity shift. Points: 3-7 short-term, 7-15 medium, 15+ long. TF: 5-15 min intraday, 30-60 min daily structure, 1h+ long-term; <5 min noisy. Explicitly not a signal; no claims.
- Data: OHLCV, DELTA, FOOTPRINT.

## 58. Navigating indicators on chart — https://help.atas.net/ru-RU/support/solutions/articles/72000637164
- Indicator list panel top-left: settings, show/hide, delete, collapse panel. UI only.

## 59. Indicator settings window — https://help.atas.net/ru-RU/support/solutions/articles/72000602613
- Ctrl+I; search, Add to Chart, favourites; tabs Data / Visualization / Alerts; parameter search. UI only.

## 60. ATAS Script (own indicators) — https://help.atas.net/ru-RU/support/solutions/articles/72000663320
- Script Editor (needs Script Lab subscription; desktop ATAS / ATAS X). ATAS Script is Pine-compatible (v4-6) except request.* (no other TF/instrument), no strategies backtest (compile as indicators), no import/export/library. Order-flow functions beyond Pine: bar delta, ask volume, bid volume, trades, cumulative delta, POC, VAH/VAL, max/min delta; per-price footprint volume/ask/bid/delta/trades, number of levels, buy/sell imbalances. C# indicators sandboxed (no files/network/reflection). Relevant for porting TradingView indicators.
- Data: OHLCV, DELTA, FOOTPRINT.

## 61. Smart DOM window overview — https://help.atas.net/ru-RU/support/solutions/articles/72000602621
- Controls: ticker, Scale, clone, layouts, grouping, settings, trading panel, Topmost, account, quick volume, Flatten, Lock trading, Center. UI only. Data: DOM.

## 62. Smart DOM columns — https://help.atas.net/ru-RU/support/solutions/articles/72000602469
- Core: Price, Bids/Asks (volume / number of orders / avg volume per order), Bid/Ask Ladder, My orders, Queue (emulated, approximate), PNL & Orders, Latest trade quantity, DOM trader. Analytical: Histogram profile, Trades (volume, trades, bid/ask trades, delta, OI, intraspread trades, trades above ask / below bid = slippage), Buy/Sell Current Trades (self-clearing 2.5 s), Depth changes, Notes, Liquidity map, Order Flow, Footprint, Rolling Footprint (last N seconds). UI only. Data: DOM, DELTA, OI, FOOTPRINT.

## 63. Smart DOM templates — https://help.atas.net/ru-RU/support/solutions/articles/72000602639
- Load / Reset / Default / Add / Save / Delete / Rename / Export / Import. UI only.

## 64. Smart DOM common settings — https://help.atas.net/ru-RU/support/solutions/articles/72000602544
- One-click mode, cancel pending orders on position close, stop-limit slippage, Stop as StopLimit, visuals, auto-center interval (up to 10 h) and speed, center line, update intervals. UI only.

## 65. Smart DOM trading panel — https://help.atas.net/ru-RU/support/solutions/articles/72000660364
- Account, Volume, currency/% volume mode, TIF, Route, Order Type, stop/limit prices, cross-trading instrument; hotkeys (Buy/Sell, cancel, close, Reverse, SL, TP, Breakeven). UI only.

## 66. Smart Tape description/settings — https://help.atas.net/ru-RU/support/solutions/articles/72000602608
- Columns: Time, Price, +/- (UpTick/DownTick; 100->101->101->102 = +, +, ++; then 101 = -), Volume, Bid, Ask, Sizes after trade, Avg Vol, Buy/Sell strength indicator. Visual: Between colour (inside spread), "Above Ask and Below Bid" highlight, Show Previous Level 1 data, Tape Speed Filter, Strength Filter (seconds). Filters: Show Cumulative Ticks (aggregation), Cumulative Trades min/max volume, Separated Prints filter (only when aggregation off), Level 1 filters (min size at best bid/ask). UI only. Data: tick prints + L1.

## 67. Alerts in Smart Tape — https://help.atas.net/ru-RU/support/solutions/articles/72000636828
- Filtration mode: Trades, Bids, Asks, Best Bid, Best Ask, Best Bid/Ask; Min/Max volume range triggers sound; row highlight; sound file from ATAS sounds folder. No setups.

## 68. Bid/Ask Tape — https://help.atas.net/ru-RU/support/solutions/articles/72000602331
- Columns: Time, Bid, Ask, Delta (cumulative over tape), Bid Trades Size (market sells), Between Trades Size, Ask Trades Size (market buys); CSV export; colours. Worked example of quote updates. No setups. Data: tick prints + L1 quotes.

## 69. All Prices — https://help.atas.net/ru-RU/support/solutions/articles/72000602578
- Per-price Volume, Trades, Bid, Ask, Delta for Period (day/prev day/week/month/contract/custom) and Price Scale; colouring: max volume/trades red; larger of bid/ask white; max +delta green, max -delta red; CSV export. Article claims such levels "usually" act as S/R (no evidence). Data: FOOTPRINT.

## 70. Forward Curve — https://help.atas.net/ru-RU/support/solutions/articles/72000640387
- Module showing prices across delivery dates (futures term structure). No settings or rules described. Data: futures prices for all expiries.

## 71. DOM Pressure widget — https://help.atas.net/ru-RU/support/solutions/articles/72000648682
- Weighted liquidity per side: sum(volume_level x exp(-level / WeightDecay)). Weight Decay 1-20 (default 3; at 3: level1 ~100%, L2 ~51%, L3 ~37%, L5 ~19%, L10 ~4%); low 1-3 = near-market pressure, 4-10 balanced, 11-20 full depth. Levels 5-50 (default 10). Training period 1-60 min (default 5; body text says 1) learns max bid/ask to normalise 0-100%, then sliding max. Threshold default 80% -> sound alert. Modes Horizontal/Vertical/Center. Uses (no rules): book imbalance, liquidity zones, aggressive side recognition. No claims. Data: DOM.

## 72. Market Pressure widget — https://help.atas.net/ru-RU/support/solutions/articles/72000648683
- Pressure(t) = sum(EventWeight x exp(-TimeDelta / HalfLife)) per side over all trades. Modes: VP (weight = volume) and POT (each trade = 1). Sensitivity: Short (10 s half-life, 5 min learning), Medium (30 s, 15 min), Long (1 min, 1 h). Threshold default 50% ("above usually strong pressure"). Imbalance alerts with ratio (value not specified). No rules, no claims. Data: tick prints with aggressor (DELTA).

## 73. Price Change widget — https://help.atas.net/ru-RU/support/solutions/articles/72000648684
- Volatility/intensity on -100..+100. Mode Standard Deviation or Rate of Change; Period 10 s-5 min; Training 5 min-1 h; Threshold 10-100. Value = current change over measurement window / max change in normalisation window (e.g. max 5% in 10 min, now 1% -> 20). Bands: 1-25 slight, 25-50 moderate, 50-75 high, 75-100 extreme. Uses: scalping, news, avoid dead markets, stop adjustment — no rules. Data: price ticks (OHLCV-level).

## 74. Delta Divergence widget — https://help.atas.net/ru-RU/support/solutions/articles/72000656761
- Per timeframe sliding tick window (e.g. 30 s): price change = last - first tick price (ticks); delta change = sum of delta. SYNC/OK (same sign, or flat) ; BEAR = price up + delta down (weak buyers, possible down reversal); BULL = price down + delta up (buyers stepping in). Timeframes 5s, 15s, 30s, 1m, 5m, 10m, 20m; sets: scalping 5s/15s/30s/1m, day 1m/5m/10m, swing 5m/10m/20m.
- Rules: BULL on short and longer TFs after a down correction -> prepare long, wait for chart reversal confirmation; BEAR across TFs during a rise -> prepare short; breakout with OK = genuine, breakout with BEAR = likely pullback; divergence on several TFs = strong. Duration: <30 s weak/noise, 30 s-2 min moderate, >2 min strong ("high probability of move", unquantified). Minimum tick/delta thresholds not specified. Data: tick prints with aggressor (DELTA).

## 75. Heatmap (help) — https://help.atas.net/ru-RU/support/solutions/articles/72000660059
- Same concepts as blog heatmap article: palettes, bubbles (size = volume, colour = aggressor), Stop bubbles (needs MBO + Stops Tracker), DOM overlay, Volume indicator coloured by delta (source total/ask/bid/ticks), CVD, Icebergs/Stops/Sweeps trackers (MBO; Display Mode "Chart and Panel"). Patterns: fake liquidity (zone fades before touch, no bubbles, no delta) ; absorption (zone holds + large bubbles + delta diverges; 1 sign = watch, 3 = stronger) ; exhaustion (bubbles shrink, no new highs/lows) ; iceberg (traded > visible, refills) ; liquidity sweep (fast break through bright zone with few bubbles, quick return; wait for return through the level). Workflow: heatmap zone -> footprint M5-M30 -> manage; stops/targets predefined (no numbers). Crypto: DOM heatmap + Aggregated Liquidations + Coinglass OI + CVD + Volume; no native liquidation heatmap. No claims. Data: DOM, DELTA, FOOTPRINT, MBO, OI/liquidations (crypto).

## 76. Option Board — https://help.atas.net/ru-RU/support/solutions/articles/72000661117
- Calls left / puts right by strike: bid, ask, last, expiry, Delta/Gamma/Theta/Vega; strike-count slider; ITM highlighting; series filters (daily/weekly/monthly); nearest N expiries. Needs Rithmic or IB with options data. No rules.

## 77. Options strategy analysis — https://help.atas.net/ru-RU/support/solutions/articles/72000661118
- Build legs by dragging from Option Board (Ask/Ask IV), add underlying futures; lock/unlock entry price; P&L chart (x = underlying price) with Expiration P&L and Current P&L; breakeven (long call ~ strike + premium); volatility override; analysis date shift; Scenario prices (default current, +10%, -10%) with greeks and P&L; Money/Points mode; plot a greek vs price. Not recommendations. Data: options prices, IV, expiries, underlying price.

---
## Fetch log
- All 77 pages read. WebFetch returned an empty body for 4 help drawing-object pages (72000629129, 72000629130, 72000629131, 72000629132); each was re-read successfully with the built-in browser (get_page_text). No page failed.
