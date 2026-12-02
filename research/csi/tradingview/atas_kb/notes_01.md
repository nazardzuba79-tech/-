# ATAS knowledge base — group g1: order-flow & volume indicators, options indicators (help), options course (learn)

Notes written in own words (English). Source language of pages: Russian.

Method note: the help.atas.net indicator articles are Freshdesk pages whose actual description and
settings tables are injected by JavaScript from `https://docs.atas.net/indicators/ru/descriptions/<Id>.html`
and `https://docs.atas.net/indicators/ru/<Id>.html`. A plain fetch shows only "Loading...", so the
injected fragments were fetched too and read. learn.atas.net lessons are server-rendered and were read directly.

Generic settings that repeat on almost every indicator page (colour, line style, panel, "show description",
draw-over-chart, alerts with a WAV file from the ATAS Sounds folder, visualization type Line/Histogram/Dots/...)
are not repeated below unless they matter.

Data codes used below: OHLCV = bars only; DELTA = OHLCV + aggressive buy/sell (ask/bid) volume per bar;
FOOTPRINT = tick-level volume at each price inside a bar (cluster data); DOM = order book / market depth;
OI = open interest; OPT = options chain data (strike OI / greeks / options flow feed, ATAS Options Analytics).

---

## 1. Absorption
URL: https://help.atas.net/ru-RU/support/solutions/articles/72000641183
- What: looks for absorption levels using an imbalance method over stop-order data; big order volumes are
  treated as likely support/resistance zones. Lines coloured bullish/bearish.
- Settings: Days count (history depth); Ratio (minimum imbalance coefficient); Grouped levels (number of
  consecutive price levels found); Minimum volume filter; Last bar (calculate on unfinished bar or not);
  alerts incl. "approach" alert when price nears a level.
- No numeric defaults, no trading rule. Data: FOOTPRINT (imbalance is a per-price bid/ask comparison).

## 2. Adaptive Big Trades
URL: https://help.atas.net/ru-RU/support/solutions/articles/72000606745
- What: marks the top-10 largest trades in the visible part of the chart; updates in real time, adapts to
  the current zoom, rebuilds markers when older history loads.
- Settings: object size, buy colour, sell colour, alerts. Related: Big Trades.
- No rule. Data: tick trades with aggressor side (DELTA/tick level).

## 3. Ask/Bid Volume Difference Bars
URL: https://help.atas.net/ru-RU/support/solutions/articles/72000602527
- What: draws intra-bar delta as a candle: high = maximum delta reached during the bar, low = minimum delta,
  close = final delta (ask minus bid volume) of the bar.
- Settings: panel, candles/bars mode, colours. No rule. Data: DELTA (needs intrabar tick sequence for max/min).

## 4. Balance of Power (BOP)
URL: https://help.atas.net/ru-RU/support/solutions/articles/72000602623
- What: buyer vs seller strength, computed from the close relative to the high-low range of a period, then
  smoothed with an SMA. (Article wording: ratio of close to (high - low).)
- Settings: Period. No default given, no rule. Data: OHLCV.

## 5. Bar's Volume Filter
URL: https://help.atas.net/ru-RU/support/solutions/articles/72000602326
- What: recolours candles whose chosen volume measure lies between Min and Max; optional time-of-day filter.
- Settings: Type = Volume / Ticks count / Delta / Bid / Ask; Minimum; Maximum; Colour; time filter
  (enabled, start, end).
- No rule. Data: OHLCV (volume, ticks) or DELTA (delta/bid/ask modes).

## 6. Bars Pattern
URL: https://help.atas.net/ru-RU/support/solutions/articles/72000602328
- What: highlights candles that satisfy ALL chosen filters (a user-defined bar pattern screener).
- Filters: min/max volume; volume greater than total volume of last N bars; volume above SMA(N) of volume;
  min/max bid, min/max ask, min/max delta; min/max number of trades; bar direction (off/bull/bear/neutral);
  location of the max-volume price inside the candle (off / upper wick / lower wick / body); min/max candle
  height, body height, wick height; alerts.
- No preset numbers or trading rule. Data: FOOTPRINT (max-volume location needs per-price volume) + DELTA.

## 7. Bid Ask
URL: https://help.atas.net/ru-RU/support/solutions/articles/72000602329
- What: histogram of ask-traded volume (market buys) above zero and bid-traded volume (market sells) below zero
  per bar. Data: DELTA.

## 8. Cumulative Daily Volume
URL: https://help.atas.net/ru-RU/support/solutions/articles/72000618670
- What: volume accumulated over the day. Settings: colour only. Data: OHLCV.

## 9. CVD — Cumulative Volume Delta
URL: https://help.atas.net/ru-RU/support/solutions/articles/72000602360
- What: cumulative balance of market buys minus market sells. The article lists uses: who dominates over time,
  divergences between price and cumulative delta, change of pressure during the session (no exact rule).
- Settings: display mode candles/bars/line; session delta mode (none / default session / custom session with
  start time) — i.e. reset at session start; scale relative to zero; alert at a manually set change level.
- Data: DELTA.

## 10. CVD pro / Market Power
URL: https://help.atas.net/ru-RU/support/solutions/articles/72000602424
- What: cumulative session delta computed only from trades that pass a size filter (min/max volume), with
  optional aggregated-trades mode; computed only for the current session (server load).
- Settings: SMA period of the line; aggregated trades; min volume; max volume; show SMA; show High/Low line;
  cumulative display. Data: tick trades with side (DELTA at trade level, trade size filter).

## 11. CVD pro(multi) / Multi Market Powers
URL: https://help.atas.net/ru-RU/support/solutions/articles/72000602434
- What: up to 5 Market Power lines in one panel, each with its own trade-size filter (min/max volume), e.g. to
  compare small-lot vs big-lot cumulative delta. Aggregated trades option. Data: tick trades with side.

## 12. Delta Strength
URL: https://help.atas.net/ru-RU/support/solutions/articles/72000602363
- What: flags bars whose final delta is within a band expressed as a percent of the bar's intrabar extreme
  delta (for positive delta: % of the bar's max delta; for negative delta: % of the bar's min delta). Page
  intro words it as open-close vs max price difference, but the settings define it via delta %.
- Settings: Maximum value %, Minimum value % (values outside are ignored); filter "Positive delta" candle
  direction = bull / bear / any; "Negative delta" candle direction = bull / bear / any. No defaults given.
- Implied use: strong bar = close-delta near its intrabar extreme (little give-back). No trade rule.
- Data: DELTA with intrabar max/min delta (tick sequence).

## 13. Delta Turnaround  (explicit pattern)
URL: https://help.atas.net/ru-RU/support/solutions/articles/72000602364
- Up signal: two bearish candles in a row, then a bullish third candle whose delta is positive and whose low
  is <= the previous candle's low.
- Down signal: two bullish candles in a row, then a bearish third candle whose delta is negative and whose
  high is >= the previous candle's "low" (literal page wording; probably a typo for high).
- Marked as a potential reversal point. No entry/stop/exit, no timeframe, no stats. Data: DELTA.

## 14. Depth Of Market (indicator on chart)
URL: https://help.atas.net/ru-RU/support/solutions/articles/72000602367
- What: live order book drawn next to the price axis: per-level bid/ask volumes, cumulative mode, or both;
  highlight filter for levels with volume above a threshold; totals ratio of bids vs asks; Pulling/Stacking
  display (accumulated cancellations/additions of limit orders per level; modes Net / Stacked only / Pulled
  only / Both; minimum absolute change filter).
- No trading rule. Data: DOM (live, no history).

## 15. Divergence  (explicit, numeric definition)
URL: https://help.atas.net/ru-RU/support/solutions/articles/72000663412
- What: finds divergences between price peaks and peaks of a source: CVD (default), Open Interest, or RSI.
  Article stresses that a divergence is not a trade signal by itself.
- Peak definition: a bar is a swing high/low if it is higher/lower than neighbours; Quality = bars around the
  peak used to confirm (2..100, default 3; at 3 the bar must exceed 2 bars on each side per the page).
  Pivot is confirmed only after right-side bars close, so the arrow appears several bars late.
- Pairing: two peaks of the same kind (two highs or two lows); price pair and indicator pair must sit on
  the same bars within Tolerance (default 2 bars) and point in opposite directions. Arrow on the second price peak.
- Types (CVD/OI naming / RSI naming):
  - Bearish Exhaustion / Bearish Regular: price high > previous high, indicator high NOT above previous.
  - Bullish Exhaustion / Bullish Regular: price low < previous low, indicator low NOT below previous.
  - Bearish Absorption / Bearish Hidden: price high NOT above previous, indicator high above previous.
  - Bullish Absorption / Bullish Hidden: price low NOT below previous, indicator low below previous.
  - Equal values count as "not above" / "not below".
- Defaults: Source CVD; Divergence Type Any; Quality 3; Range 0 (whole chart); Max distance between peaks 500
  bars; Minimum Threshold 500 (CVD, volume units), 500 (OI), 5 (RSI points) = minimum change of the source
  between the two peaks; Min difference between price peaks 2 ticks; Min distance between peaks 5 bars;
  Tolerance 2 bars. CVD session delta mode default None (continuous, no reset), Custom session start 00:00:00.
  RSI period 14, OB 70 / OS 30, option "Overbought/Oversold zones only" (second RSI peak above 70 for highs /
  below 30 for lows) default off.
- Alerts only for new real-time divergences. Tuning advice: too many signals -> raise threshold, Quality or
  min tick difference, or restrict type; too few -> lower threshold, load more history.
- Distinct from the "Delta Divergence" widget (real-time price vs delta over short windows).
- Data: OHLCV + DELTA (CVD) or OI or OHLCV (RSI).

## 16. DOM Power
URL: https://help.atas.net/ru-RU/support/solutions/articles/72000602374
- What: per candle, total resting bid (demand) and ask (supply) in the order book, plus the range (max/min)
  during the bar of DOM delta = sum(bids) - sum(asks). Setting: number of DOM levels included.
- No rule. Data: DOM (recorded during the bar; exists only for bars built live).

## 17. DOM Strength
URL: https://help.atas.net/ru-RU/support/solutions/articles/72000602375
- What: ratio of executed trade volume over a period to current DOM volume. Markers above: buys vs resting
  demand; markers below: sells vs resting supply. Colour buckets at 80/50/20/-20/-50/-80 %.
- Settings: DOM levels, Period, Percent (starting ratio from which divergence is flagged). No rule.
- Data: DELTA + DOM.

## 18. Dynamic Levels
URL: https://help.atas.net/ru-RU/support/solutions/articles/72000602380
- What: developing POC, VAH, VAL computed from loaded chart data only (load 5 days, ask a month -> 5 days used).
- Settings: days count; source Bid / Ask / Delta / Volume / Ticks / TPO; period Hourly / 4h / Daily / Weekly /
  Monthly / Whole period; minimum filter; volume display at start or accumulated; alerts on approach (N ticks),
  on POC change, on touch of POC / VAL / VAH.
- No rule here; page links to blog articles on intraday trading with Dynamic Levels and level trading.
- Data: FOOTPRINT (volume at price) for VA/POC.

## 19. Dynamic Levels Channel
URL: https://help.atas.net/ru-RU/support/solutions/articles/72000602381
- What: rolling POC + VAH/VAL channel over a user period (N candles); emits buy/sell signals of rising buying
  or selling pressure based on price movement relative to these levels. Exact signal condition NOT specified.
- Settings: calc type Volume / Positive delta / Negative delta / Delta; Period (bars); Days count; alerts as above.
- Data: FOOTPRINT (+ delta per price for delta modes).

## 20. Exhaustion
URL: https://help.atas.net/ru-RU/support/solutions/articles/72000641184
- What: detects fading activity: volume progressively decreasing toward the extreme of a move (shrinking ask
  volumes at the top of the candle on a rise, bid volumes at the bottom on a fall, and total volume). Marks
  resistance (top) or support (bottom) price inside clusters.
- Settings: calc type Bid / Ask / Bid-Ask / Volume; number of price levels used; shape; alert on bar close or
  instant. No numeric defaults, no trade rule.
- Data: FOOTPRINT.

## 21. Imbalance Ratio
URL: https://help.atas.net/ru-RU/support/solutions/articles/72000602404
- What: counts bid/ask imbalances inside a bar that meet a ratio and shows counts above/below the bar
  (top block = buy imbalances, bottom block = sell imbalances).
- Settings: imbalance ratio (minimum coefficient), volume filter, minimum difference, ignore zeros. No defaults.
- Data: FOOTPRINT.

## 22. Maximum Levels
URL: https://help.atas.net/ru-RU/support/solutions/articles/72000602426
- What: draws the price with maximum volume (or bid, ask, positive delta, negative delta, ticks) for a
  period: current/previous day, current/previous week, current/previous month, contract; session choice.
- Alerts available. No rule. Data: FOOTPRINT.

## 23. OI Analyzer
URL: https://help.atas.net/ru-RU/support/solutions/articles/72000602437
- What: joins Bid/Ask with Open Interest: shows volume of positions opened/closed separately for buyers and
  sellers in a price range. Works only where real-time OI per trade exists: Russian futures, Binance, Bybit
  (page statement). Data only within the trading day (server load).
- Calc modes: Aggregated trades (OI change attributed only to market trades from the tape, direction from OI
  up/down) vs Separate trades (real OI change counted separately for ask-side and bid-side trades, incl. limit
  counterpart). Mode Buys / Sells; cumulative mode; cluster display mode; custom range limit; grid step.
- A webinar "practical techniques for OI Analyzer" is embedded (video, not read). No written rule.
- Data: OI (tick-level OI change per trade) + DELTA.

## 24. On Balance Open Interest
URL: https://help.atas.net/ru-RU/support/solutions/articles/72000602438
- What: OBV-style running total of open interest over a bar length, signed by price movement. Rising = buyers'
  influence growing; falling = sellers' influence growing. Setting: Period. Data: OHLCV + OI.

## 25. Order Book Alerts
URL: https://help.atas.net/ru-RU/support/solutions/articles/72000619055
- What: scans N order-book levels and alerts when a level's resting size exceeds a filter; optional time filter
  (seconds a level must persist to be valid), price offset in percent or ticks, cooldown between alerts,
  draw levels on chart. No rule. Data: DOM.

## 26. Order Flow Indicator
URL: https://help.atas.net/ru-RU/support/solutions/articles/72000602441
- What: prints each trade (aggregated or separate) as a chain of circles/rectangles next to price; marker size
  = trade size; spacing = tempo (closer = faster). Size filter (small trades hidden or merged by price),
  values in money option, tape-speed filter in ms, alert when a trade exceeds a set size.
- No rule. Data: tick trades with aggressor side.

## 27. Order Flow Rhythm
URL: https://help.atas.net/ru-RU/support/solutions/articles/72000610718
- What: heatmap of the speed of trade flow (mode Volume or Bid&Ask) over a period; custom session; can load at
  most 5 days of volume data; heatmap colour schemes, upper cutoff % (e.g. 5% = top 5% values get max colour).
- No rule. Data: tick trades (DELTA for bid&ask mode).

## 28. RTIndicator
URL: https://help.atas.net/ru-RU/support/solutions/articles/72000602460
- What: closed-source, author-licensed indicator said to be based on a self-learning neural network combining
  range (size) and trend direction to find reversal areas. Dots = signals; arrows = signals passing an extra filter.
- Recommended chart types: RangeX and RangeZ (range charts) and "various Range chart parameters".
- Settings: Filter, Autofilter, Source (price or other indicator). Algorithm not disclosed -> rule not specified.
- Data: OHLCV (range bars).

## 29. Speed Of Tape
URL: https://help.atas.net/ru-RU/support/solutions/articles/72000602472
- What: histogram of number of trades (or volume / buys / sells / delta) within a time window in seconds;
  count / time = speed. Highlights bars where speed exceeds a Trades Filter; AutoFilter with averaging period
  (recommended for beginners). Visualization draws a ray from the bar middle when price moves fast, green if bar
  delta positive, red if negative (works only on second timeframes and non-time charts).
- Usage advice: default settings do not fit all instruments, tune them; use on tick or volume charts and small
  timeframes, otherwise speed is smeared (a short fast burst colours the whole bar); autofilter can be switched
  off for clarity. No numbers, no trade rule.
- Data: tick trades (count, side).

## 30. Spread Volumes Indicator
URL: https://help.atas.net/ru-RU/support/solutions/articles/72000602630
- What: coloured rectangles showing volume traded at bid and ask prices at different price levels over time.
  Settings: colours, interval, offset, width. Data: tick trades with side at price.

## 31. Trades Track
URL: https://help.atas.net/ru-RU/support/solutions/articles/72000614819
- What: real-time buy/sell marks that appear and fade at the current price; fade period in ms; draw inside last
  bar option. Data: tick trades with side.

## 32. Volume Bar Range Ratio
URL: https://help.atas.net/ru-RU/support/solutions/articles/72000602499
- What: VBRR(t) = Volume(t) / (High(t) - Low(t)), volume per unit of bar range (effort vs result).
  Source selectable. No rule. Data: OHLCV.

## 33. Volume On The Chart
URL: https://help.atas.net/ru-RU/support/solutions/articles/72000619334
- What: same as Volume indicator but drawn at the bottom of the price chart instead of a separate panel.
- Settings: height; type Volume / Ticks / Ask / Bid; values in money (volume x bar VWAP, in chosen currency);
  filter (bars below filter get another colour, alert); fixed threshold lines (minor/major level);
  "reverse notification" = alert on bar where candle direction and delta sign disagree (up candle with
  negative delta or vice versa); delta colouring of bars.
- Data: OHLCV (DELTA for delta colour / reverse alert).

## 34. Volume Per Trade
URL: https://help.atas.net/ru-RU/support/solutions/articles/72000619357
- What: average trade size per bar (volume / number of trades). Data: OHLCV + trade count (tick data).

## 35. VWAP/TWAP
URL: https://help.atas.net/ru-RU/support/solutions/articles/72000602503
- What: intraday fair-value context. VWAP = volume-weighted average price over a period; TWAP = time-weighted
  average; up to 3 standard-deviation bands (each band has its own multiplier setting), fills between bands,
  previous period upper/lower values; deviation of price from the averages.
- Settings: Period M15 / M30 / Hourly / H4 / Daily / Weekly / Monthly / All / Custom (session start/end; at most
  5 days of volume data); Mode VWAP/TWAP; Volume type Total / Bid / Ask; show first partial period; VWAP only;
  colour by direction.
- Caveat: VWAP values depend on selected timeframe; on range charts it can be inaccurate (time-based vs price-based bars).
- No rule. Data: OHLCV (Bid/Ask volume type needs DELTA).

## 36. Delta (indicator)
URL: https://help.atas.net/ru-RU/support/solutions/articles/72000602362
- What: per-candle difference of market buys and sells. Uses listed: strengthening/weakening pressure inside a
  move; disagreement between bar direction and delta; absorption and change of initiative.
- Display: candles (intrabar delta OHLC) / High-Low / histogram / bars; collapsed mode (all above zero).
- Filters: bar direction (any/bull/bear), delta type (any/positive/negative), min delta filter.
- Divergence dots/bars: shown when bar direction and delta sign are opposite (bullish bar with negative delta,
  bearish bar with positive delta).
- Absorption dots: "minimum distance between close and delta extremes" to count absorption (i.e. final delta far
  from the intrabar delta extreme). No default value given.
- Alerts up/down. Related blog article: how to trade Delta indicator patterns (not in this group).
- Data: DELTA (intrabar max/min delta needs tick sequence).

## 37. Volume (indicator)
URL: https://help.atas.net/ru-RU/support/solutions/articles/72000602498
- What: volume histogram per candle. Type Volume / Ticks / Ask / Bid; money values; filter with alert;
  Maximum volume line over N bars; fixed threshold lines (minor/major); value labels; reverse notification on
  candle-vs-delta disagreement; delta colouring.
- No rule. Data: OHLCV (+ DELTA for delta colour/reverse alert).

## 38. MBO indicators: Icebergs Tracker, Stops Tracker, Sweeps Tracker
URL: https://help.atas.net/ru-RU/support/solutions/articles/72000660331
- Package of three detectors built on Market-By-Order (order-ID level) data + trades. Requires MBO with order
  IDs: currently Rithmic and Plus500; dxFeed, CQG and crypto connections do NOT provide it. Local history only
  (recorded while ATAS runs; in Heatmap 1 day default, max 30 days; no server history). Also available in the
  Heatmap module (v8.0.15+). Alerts only for new live events.
- Icebergs Tracker: large limit orders whose visible part fills and hidden part keeps refilling. Shows lifetime
  line, side (bid iceberg = hidden buying, ask iceberg = hidden selling), filled volume. Confidence: Absolute
  (native priority refresh at same price seen) vs Medium (indirect evidence). Filters: Min Hidden Volume, Min
  Total Volume, Min Duration (sec). Alert when filled volume >= threshold (example text uses 500).
- Stops Tracker: trades triggered by stop orders (classified via MBO), grouped by time and price into "stop
  runs". Buy stop run usually pushes price up, sell stop run down. Said to help separate a real breakout from a
  stop hunt (no exact rule). Filters: Min Volume, Max Window (ms), Min Range (ticks), Min/Max Stops Count.
- Sweeps Tracker: aggressive flow that takes liquidity through several book levels at once (market, IOC/FOK or
  marketable limit). Buy sweep usually = aggressive buying and upward move; sell sweep the reverse. Filters: Min
  Volume, Max Window (ms), Min Range (ticks), Min/Max Aggressors Count; Include Stops off by default.
- Activity panel accumulation modes: Total Sum, Exponential Half-Life, Reset Every Interval, Sliding Window,
  Same Side Sum.
- Caveats stated: a stop run does not tell whether the stop was an entry or exit; a sweep without context is not a
  standalone trade signal. No numeric defaults for filters, no trade rule, no stats.
- Data: order-level book (MBO with order IDs) + trades = beyond plain DOM; classify as DOM/other.

## 39. How to use options analytics indicators in ATAS (overview)
URL: https://help.atas.net/ru-RU/support/solutions/articles/72000661129
- Indicators put options-market context on the underlying chart; no need to trade options. Needs an options
  data provider (e.g. Interactive Brokers or Rithmic depending on setup). They subscribe to strikes around
  spot for one expiry; receive bid/ask/last/OI/day volume per contract; ATAS computes IV and Greeks itself.
- Common Data settings: Expiration (Auto nearest, switches after expiry, or a date); Aggregate nearest series
  (weekly+monthly combined); Strikes per side; Wide range (sparse strikes when quote budget is shared).
  Status chip shows expiry, DTE, number of contracts, warming-up state.
- Options OI Profile: OI (or Day Volume, or Net OI call-put) per strike as mirrored profile. Big put OI below
  price = possible protection/support zone; big call OI above = possible resistance. Day Volume mode suggested
  for 0DTE/intraday. Put/call ratio >1 = puts dominate. OI updates less often than price.
- Options Key Levels: MAX PAIN (strike where total payout to option holders at expiry is minimal), CALL WALL
  (strong call exposure above market, resistance candidate), PUT WALL (strong put exposure below, support or
  acceleration candidate), optional top day-volume strikes. Walls = option mass weighted by gamma and proximity
  to price (same definition as GEX Profile). Most relevant near expiry. Single expiry only (max pain not mixed).
- Options Expected Move: cone/corridor around price from live IV for remaining time to expiry; inner ~1 sigma,
  outer ~2 sigma (multipliers configurable); fallback from ATM straddle price; anchor current price or fixed.
  Use: is a target inside/outside the implied range; is a move already large vs expectations.
- Options GEX Profile: gamma exposure per strike (dollars per 1% move), split or net, source Day Volume or OI;
  Zero Gamma, walls, max pain, cumulative GEX, levels history, OI underlay, expected-move zones.
  Stated regime logic: positive gamma -> hedgers trade against the move -> damping; negative gamma -> hedgers
  trade with the move -> amplification. Above Zero Gamma range behaviour more likely; below it directional moves
  more likely; a break of Zero Gamma can change the session character. GEX is a model, not a trade signal.
- Data: OPT (options chain quotes + OI), plus underlying price.

## 40. Big Trades (Крупные сделки)
URL: https://help.atas.net/ru-RU/support/solutions/articles/72000602332
- What: marks large aggressive market buys/sells (single trades or aggregated groups of similar trades) with
  time, price, side (buy / sell / between bid and ask) and size; zones for the price area of the trade.
- Explicitly "not a trading signal"; read in context with price reaction, nearby levels, Smart Tape, clusters,
  DOM Levels, Heatmap, volume, delta. Suggested post-event reading: did price continue, stall, return, or
  later retest the big-trade level (stated as a description method, not a trading rule).
- vs Cluster Search: Big Trades finds individual/aggregated trades; Cluster Search finds large total volume inside
  a cluster cell (series of trades).
- Settings: Calculation mode Cumulative Trades (aggregated; Auto Filter available) / Separate Trades (no Auto
  Filter). Auto Filter Intensity Strong / Medium / Weak. Manual Min/Max Volume (Max 0 = no upper limit).
  Execution Price for aggregated trade: Last / Start / Weighted Average. Price Location filter: Any / At High /
  At Low / Body / Upper Wick / Lower Wick / At High or Low. Time filter (supports ranges across midnight).
  Zones: enable, Biggest Only (one zone per candle), Shadow Mode All / Shadow only / Body only, Body Mode (all /
  with candle direction / against candle direction), Number of Bars to extend (0 = to chart edge), Reset on New
  Session, Trigger on Shadow (zone only if the big trade happened in a wick; framed as useful for absorption near
  candle extremes). Marker size scaled by volume vs Min Volume unless Fixed Sizes.
- Historical big trades depend on data feed (some feeds only real-time). No numbers, no stats.
- Data: tick trades with aggressor side (DELTA at trade level) + OHLCV for location filters.

## 41. Options X-Ray: Big Trades
URL: https://help.atas.net/ru-RU/support/solutions/articles/72000662020
- What: largest intraday changes in options positioning shown as bubbles on the underlying chart: x = bar,
  y = option strike, size = repositioned exposure, colour = participant group (Retail, Pros, Firms, Brokers,
  Market makers), filled = exposure added, outline = exposure reduced. Values are delta exposure in
  ES-equivalent units (not contract counts). Built from per-minute positioning snapshots aggregated into bars.
- Net = signed exposure change in the bar; Repositioned = gross movement both ways (large repositioned with
  small net = two-way churn).
- Defaults described: shows top 2% of the session (threshold computed per session). Expirations e.g. 0DTE;
  Flow basis e.g. "Adjusted (spot repricing...)" (page marks the full description as to-be-confirmed).
  Market makers usually the other side of client flow; include only deliberately.
- Advice: do not treat a big bubble as a signal; check price reaction and options context; keep same
  expiry/participants/flow basis when comparing.
- Data: OPT (minute options-positioning feed by participant).

## 42. Open Interest (OI)
URL: https://help.atas.net/ru-RU/support/solutions/articles/72000602439
- What: total open long+short contracts. Real-time only for futures; US stock exchanges not all send OI online;
  Binance and Bybit provide OI roughly once a minute (futures only).
- Modes: per bar (change per bar) / session / cumulative; collapsed mode; values in money (contracts x bar close);
  filter with colour; alert on a set change. Display as candles/bars.
- No rule. Data: OI.

## 43. Cluster Search
URL: https://help.atas.net/ru-RU/support/solutions/articles/72000602240
- What: scans footprint cells inside each candle and highlights price levels matching filters.
- Calc modes: Bid, Ask, Delta (ask - bid), Volume, Ticks (trade count), POC Level (max-volume level of candle).
- Filters: Auto Filter; min/max value; min/max average trade size; min/max % of candle (or range) volume;
  Bid/Ask imbalance %; delta filter; candle direction (bull/bear/neutral/any); Bars Range (merge bars);
  Price Range (merge price levels); pips from High; pips from Low; Price Location (Any / At High / At Low /
  At High or Low / Body / Upper Wick / Lower Wick / Any Wick); candle height and body height min/max; time
  filter; Days look back; Use Previous Close (only on finished candles); Only One Selection per Bar (strongest).
- Listed uses: big volume clusters, strong bid/ask activity, +/- delta clusters, POC inside candles, clusters at
  candle highs/lows or wicks, session-specific activity. Only highlights; no defaults, no rule, no stats.
- Data: FOOTPRINT.

## 44. Volume Profile & TPO
URL: https://help.atas.net/ru-RU/support/solutions/articles/72000602305
- What: volume-by-price profile and time-at-price (TPO) profile per period: POC, Value Area (VAH/VAL), TPO POC,
  TPO VA, Single Prints, buying/selling tails, Initial Balance, peaks/valleys (HVN/LVN).
- Modes Profile / TPO / both / Profile over TPO; External Period M1, M5, M15, M30, H1, H2, H4, H6, Daily, Weekly,
  Monthly, Custom (begin/end time). Fixed/Anchored/Visible Range profile drawing objects for ad-hoc ranges.
- Profile type: Volume, Trades, Bid and Ask, Bid|Ask split, Delta, Delta coloured, Delta over volume, Delta
  proportional to volume, Delta to volume. Max Level (POC) can be by Volume, Trades, Delta, Positive Delta,
  Negative Delta, Bid, Ask. Value Area display None/Line/Area/Both (VA % not stated on page).
- Peaks & Valleys: Sensitivity 1-50, default 10 = number of price levels above and below compared; a level is a
  peak (HVN) if its volume is greater than every level in that range, valley (LVN) if smaller; optional
  include high/low edges; alert on touch of HVN/LVN lines.
- Single prints = TPO levels visited in only one sub-period (fast moves). Buying tail = run of single prints up
  from the profile low; selling tail = run down from the profile high; Minimum TPO rows setting; extend till touch.
- Initial Balance = range of first N sub-periods (start sub-period and range configurable; no default).
- Explicitly "not a standalone trade signal"; POC/VA are structure references. Tips: start with Profile + Daily;
  Shared scale to compare profiles; do not overload chart.
- Data: FOOTPRINT (volume at price; bid/ask per price for delta profiles); TPO needs only OHLCV of sub-periods.

## 45. Breakout and Retest Signals
URL: https://help.atas.net/ru-RU/support/solutions/articles/72000659579
- What: breakout signal when price breaks a key support/resistance level (pivot-based); retest signal when price
  comes back to the broken level and reacts from it (level holding as new support/resistance).
- Settings: Period (bars for pivot extremes); Confirmation multiplier (divides Period to give pivot confirmation
  length); Swing memory (how many recent swing points kept); ATR period and ATR multiplier (level tolerance =
  ATR x multiplier); show volume / show delta at signals. No default values on the page.
- Exact breakout/retest conditions, entry, stop, exit: not specified. Page says signals are not standalone
  recommendations; combine with context, volume, trend direction, risk management.
- Data: OHLCV (volume/delta labels need DELTA).

## 46. Cluster Statistics
URL: https://help.atas.net/ru-RU/support/solutions/articles/72000602624
- What: table under the chart, one column per candle; rows: Ask, Bid, Delta, Delta/Volume %, Session Delta,
  Session Delta/Volume %, Max Delta, Min Delta (intrabar), Delta Change (vs previous candle), Volume,
  Volume/sec, Session Volume, Trades, Height (H-L), Time, Duration (s). Default rows: Delta, Session Delta, Volume.
- Session modes: None (from start of loaded history), Default session, Custom session start. Cell colour
  intensity scaled by visible part or whole history. Alerts when a metric reaches/exceeds a filter value.
- Suggested reading (no thresholds): Volume and Volume/sec for unusually active candles; Delta for who dominated;
  Session Delta/Volume for cumulative pressure; Delta Change for abrupt aggression shifts; Trades for execution
  activity; Height vs Volume and Delta for move vs activity. States it gives no trade signals.
- Data: DELTA (+ intrabar max/min delta, trade counts).

## 47. DOM Levels (Уровни DOM)
URL: https://help.atas.net/ru-RU/support/solutions/articles/72000602241
- What: heatmap of order-book resting liquidity on the chart history (where volume sits in the book and how
  orders change), best bid/ask lines, min-volume filter, max-volume highlight, extend levels, show inactive
  levels, history saving (days, bar limit), bid/ask size alerts; Ctrl-hover shows DOM at candle close.
- No rule. Data: DOM (recorded live).

## 48. Options X-Ray: Hedge Pressure
URL: https://help.atas.net/ru-RU/support/solutions/articles/72000662645
- What: line in a panel under ES / MES / SPY / US 500 showing how much market makers' delta in SPX options has
  changed since session start (resets to 0 each session), in ES contracts (1 SPX option delta unit = 2 ES) or
  notional USD. Data: OptionsDepth minute analytics on SPX options (exchange-tagged data); about 04:00-16:00 New
  York; same on any timeframe. Other instruments (NQ, oil, gold, stocks, crypto) not supported.
- Reading table: line above zero and rising = MM delta shifted long -> they sell futures (selling pressure);
  below zero and falling = MM delta short -> they buy futures (buying pressure).
  Line moves WITH price -> hedging works against the move -> expect slower day, moves fade.
  Line moves AGAINST price -> hedging goes with the move -> moves may accelerate.
  Line crossing its moving average (default 15 bars, range 2-100, resets per session) -> intraday pressure
  changed direction.
- Two parts: price re-marking component vs client trades + time component (sum = main line). Example session
  (9 Oct 2026): price rose all day, line reached about +20,000 ES, roughly 2/3 from price part, 1/3 trades;
  near close trades pushed delta below zero and main line lost three quarters of its gain in 40 minutes.
- Defaults: Expirations 0DTE; units ES contracts; two parts off; MA on, period 15.
- Explicit: the line is a consequence, not a forecast; confirm entries with tape, clusters and delta.
  Recommended combination: Options X-Ray Key Levels or GEX Heatmap to see where hedging is strongest.
- Data: OPT (SPX options positioning feed).

### Common facts for all "Options X-Ray" indicators (pages 48-64)
- Work only on ES, MES, SPY, US 500 charts; data = OptionsDepth minute analytics on SPX options built from
  exchange-tagged trades; update once per minute; units are ES-contract equivalents (1 SPX delta unit = 2 ES);
  separate paid package; other markets show an explanatory chip. All pages say: not a trade signal, confirm
  entries with tape, clusters and delta. Data class: OPT.

## 49. Options X-Ray: Strike Heatmap
URL: https://help.atas.net/ru-RU/support/solutions/articles/72000662227
- What: each strike = horizontal track behind candles over the session; brightness = size of chosen exposure,
  colour = sign. Shows when a level appeared, strengthened, faded.
- Exposure choices: Gamma GEX-MM (default; damping vs amplifying), Delta DEX-MM (ES futures MMs hold per strike),
  Vanna VEX-MM (hedging if volatility changes), Charm CEX-MM (hedging due to passage of time; red = selling
  pressure), Participant group position (retail, pros, firms, brokers, all clients excl. MMs).
- Expirations: 0DTE (default), Next, E+2/E+3/E+4, OPEX monthly, End of month, This week to Friday, Rest of week
  (E+1..Fri). Tip: compare 0DTE vs Rest of week to separate today-only levels from persistent ones.
- Not open interest: shows risk per strike; far strikes with large OI may look weak.
- Workflow: find brightest tracks near price, check when they appeared, see how price behaved at them earlier in
  the day, switch to participant groups, use Strike Profile for exact values. 3rd-Friday 0DTE switch noted.

## 50. Options X-Ray: Key Levels
URL: https://help.atas.net/ru-RU/support/solutions/articles/72000662643
- What: labelled lines of the current most important levels from MM positions recalculated every minute (unlike
  Options Chain: Key Levels which uses daily OI):
  - CALL WALL: strongest zone above price where MM hedging goes against the move -> price usually slows, stops or
    pulls back (zone + line at strongest point).
  - PUT WALL: same below price -> price usually slows and finds support.
  - SLIPPERY: nearest zone where MM hedging goes with the move -> price may pass faster than usual.
  - FLIP: regime boundary; above it MM trades usually damp moves, below they amplify; crossing may change the
    day's character (calm range <-> sharp moves).
  - PIN (0DTE): strongest strike near price where today-expiring options hold price; may attract price on
    expiry days (off by default). Pin differs from Max Pain by design.
  - Wall zone width = real width of braking area; a wall is not a single reversal price. Up to 3 walls per side.
- Level strength unit: ES contracts MMs may need to trade per 1 point of move (example card: call wall
  ~ +298 ES per 1 pt, "expect compression, fades, range").
- Defaults: walls, slippery, flip on; pin off; Walls per side 1 (1-3); Max level distance 200 points; zone
  opacity 26. Outside trading hours shows an "outlook" for the next open.
- Usage list: nearest walls bound today's likely slowdown area; above FLIP expect calmer market and pullbacks,
  below FLIP faster continuation moves; do not expect price to linger in SLIPPERY; on expiry days enable Pin and
  watch if price holds at it in the second half of the day; confirm with tape/clusters/delta.
  Combination: GEX Heatmap or Surface Profile for where levels come from.
- No entry/stop/exit numbers, no stats.

## 51. Options X-Ray: Big Trades (second article, SPX version)
URL: https://help.atas.net/ru-RU/support/solutions/articles/72000662220
- What: bubbles for largest position changes in SPX options per participant group on ES/MES/SPY/US500;
  x = candle, y = strike mapped to chart price, size = repositioned (gross two-way change), colour = group
  (Retail, Pros, Firms, Brokers, Market makers), filled = group increased exposure by bar end, outline = reduced.
  Shows the change, not total position (use Strike Profile for position). A reduction may be closing or flipping.
- Net vs repositioned: net ~ bar delta, repositioned ~ bar volume; net close to repositioned = decisive one-way
  action (example "Pros cut 150 ES ... 150 repositioned"); net << repositioned = churn (example 9 net vs 184
  repositioned). Same-minute open/close is invisible (real activity >= shown).
- Groups: Retail; Pros (active traders/small funds, often opposite retail); Firms (funds, prop, institutions;
  blocks, portfolio hedges, event positions); Brokers (non-MM dealers); Market makers (other side; hidden by
  default, their net ~ minus everyone else's).
- Defaults: Expirations 0DTE; Flow basis Adjusted; Largest only top 2% (range 0.01%-20%) per session; MM hidden.
- Questions it helps with: who is behind activity at a level; at a level, is someone building exposure for a
  breakout or are sellers defending it; decisive vs back-and-forth; near round levels / events. Build a
  hypothesis, confirm with tape, clusters, delta, price reaction. Not a signal (motive unknown: hedge, directional,
  multi-leg).
- Recommended combination (general -> specific): Options X-Ray Flow (how much repositioned and by whom) ->
  Flow Delta (direction of position shift) -> Big Trades (who, which strike, how much).
- Workflow: biggest bubbles near price; colour/fill; compare net vs repositioned; other groups on same strike;
  how price reacted afterwards. Third-Friday monthly expiry switch noted.

## 52. Options Key Levels (options-chain version, Ключевые уровни опционов)
URL: https://help.atas.net/ru-RU/support/solutions/articles/72000661534
- What: horizontal lines from the options chain of the selected underlying (any provider with options data,
  e.g. Interactive Brokers or Rithmic): MAX PAIN (strike minimizing total intrinsic payout to holders at expiry,
  from OI; not shown if OI missing), CALL WALL (strike with largest positive net gamma exposure in the subscribed
  range where calls dominate; usually above price but not forced), PUT WALL (largest negative gamma exposure, puts
  dominate; usually below), optional top day-volume strikes.
- Walls computed from gamma-weighted OPEN INTEREST (never day volume, on purpose); call and put exposure merged into
  one net value per strike; distance from current price does NOT affect ranking (note: overview page 39 says
  "weighted by gamma and proximity to price" — the two pages disagree). Same definition as GEX Profile.
- Single expiry only. Practical advice: use max pain as a reference near expiry, not a guaranteed target; compare
  walls with visible S/R; near expiry watch whether price reacts near walls or breaks them on strong volume; larger
  label value = stronger level. No numbers/stats.
- Data: OPT (chain quotes + OI).

## 53. Options Expected Move (options-chain version)
URL: https://help.atas.net/ru-RU/support/solutions/articles/72000661535
- Same indicator as in overview #39, more detail: inner band ~1 standard deviation (~68% of outcomes), outer ~2
  SD (~95%). Example label "EM +-42.50 / 0.74%" = market prices ~42.5 points either way by the chosen expiry.
  A move beyond 1 SD = stronger than the market's usual expected range; beyond 2 SD = statistically extreme.
- Computed from live IV around spot over remaining time to expiry (fallback ATM straddle). Cone (widens to expiry)
  or Corridor (flat full range); anchor Current Price or Attachment Price; sigma multiples configurable.
- Use: compare idea/target/recent move to the implied range; for 0DTE watch range shrink during the session;
  external daily EM figures may be wider (full day vs remaining time). No entry/stop/exit.
- Data: OPT (option quotes -> IV).

## 54. Options X-Ray: Flow
URL: https://help.atas.net/ru-RU/support/solutions/articles/72000662223
- What: histogram under ES/MES/SPY/US500: per bar, total options exposure repositioned (turnover, both
  directions, ES-equivalent units), split into coloured segments by Retail, Pros, Firms, Brokers ("volume for the
  options market, by participant"). MMs hidden by default (they would double count).
- Spike = bar with much more repositioning than usual (no numeric threshold given); colour shows which group.
- No direction: use Flow Delta for direction. Tooltip per group: net (like delta) and repositioned (like volume),
  with a sideways mini-candle of intrabar extremes.
- Defaults: 0DTE; Flow basis Adjusted; four groups on; MM off. Note: retail often dominates 0DTE activity; hide
  Retail to see others.
- Workflow / combination: Flow -> Flow Delta -> Big Trades; look for spikes, identify group, compare net vs
  repositioned, check Flow Delta direction and Big Trades strike, then price reaction. Not a signal.
- Data: OPT.

## 55. Options X-Ray: Strike Profile (GEX/DEX/VEX/CEX)
URL: https://help.atas.net/ru-RU/support/solutions/articles/72000662228
- What: per-strike bar profile next to ES/MES/SPY/US500 showing risk per strike (ES-equivalent) and who holds it;
  updated each minute (~390 profiles per regular session); can be viewed for any historical bar (under cursor /
  last bar / pinned bar via Ctrl+click), multi-session layouts (2-5 sessions, default 3; past sessions = snapshot
  at their close).
- Positioning: Gamma GEX-MM (default), Delta DEX-MM, Vanna VEX-MM, Charm CEX-MM, Participant group position.
  Expirations incl. 0DTE (default), next, E+2..E+4, this week, rest of week, OPEX monthly, end of month, within 7
  days, all. Style Calls|Puts butterfly, Net two-sided (default), Net one-sided. Show walls off by default; walls
  per side 3; show today's flow on; green long / red short.
- Tooltip: Standing (accumulated position incl. prior days) vs Today (change this session); they may disagree
  (e.g. retail still holds puts bought earlier while selling them today) — contrast flagged as useful.
- Not OI (far strikes with many contracts may look small). Not a signal; confirm with tape, clusters, delta.
- Workflow: largest levels near price on last bar; scroll back through the morning; pin a bar before a sharp move
  and compare with now; Standing vs Today on a big strike; switch to participant groups; multi-session view.
  Pairs with Strike Heatmap (snapshot+numbers vs session history). 3rd-Friday monthly expiry after 09:15 switch.
- Data: OPT.

## 56. Options X-Ray: Market State  (explicit numeric rules)
URL: https://help.atas.net/ru-RU/support/solutions/articles/72000662226
- What: one panel summarising X-Ray outputs as separate verdicts (deliberately no combined score):
  - BACKDROP (like GEX Heatmap): DAMPING (moves damped both above and below price; price can get sticky),
    AMPLIFYING (both sides amplified; continuation more likely), MIXED (one side each). Number = ES contracts per
    point MMs may trade. Anti-flicker: new state must persist 3 consecutive minutes and >= 5 minutes since the last
    state change.
  - IMPULSE: direction all client groups (retail, pros, firms, brokers; all strikes and expiries) shifted exposure
    over the last 15 minutes: CLIENTS LEAN LONG / CLIENTS LEAN SHORT / TWO-WAY. Rules: imbalance < 50 ES contracts
    in 15 min is not directional; the last 5 minutes must agree with the 15-minute direction; just-reversed flow
    stays TWO-WAY. Push vs cushion card: push larger than cushion (may break through the damping zone ahead), push
    smaller (may stall), "no cushion in its path" (amplifying backdrop in push direction = most trend-friendly).
  - DECAY (like Charm Heatmap): ES contracts MMs may buy/sell over the next 30 minutes from time passage, tested in
    3 scenarios (flat, slow up, slow down): DECAY BUYS (all three buy; range e.g. +12..+40 ES), DECAY SELLS,
    PATH-SENSITIVE, EXPIRY-SENSITIVE (< 45 minutes to expiry: no values). Always labelled CONDITIONAL.
  - ROOM: e.g. "IN ZONE 7798-7808 / EM +-29 / flip up 0.9 EM30": inside a damping zone or nearest edge of nearest
    damping zone; expected move; distance to backdrop flip in units of typical 30-minute moves. Only zones reachable
    before the close are shown; "No zones" is itself a verdict.
  - PRICE (no options data; chart candles only): over the last 30 minutes compare net displacement to total path
    travelled: DIRECTIONAL if net > 55% of path, ROTATIONAL if < 45%, unchanged (hysteresis) between 45-55%.
  - Matrix BACKDROP + PRICE: AMPLIFYING+DIRECTIONAL = picture agrees, move is real; DAMPING+ROTATIONAL = normal
    choppy day; DAMPING+DIRECTIONAL = pressure breaking through a damping backdrop; AMPLIFYING+ROTATIONAL = conditions
    for a sharp move exist but nobody started it yet.
  - Confidence labels: OBSERVED (green, real trades/price), DERIVED (grey, from current positions), CONDITIONAL
    (amber, forecast if positions and vol unchanged).
  - History strips per minute: GAMMA (mint damping / purple amplifying / amber mixed), FLOW (mint up / coral down /
    grey none); segment blank if > 10 min of stale data.
- Workflow: check freshness; read BACKDROP; compare PRICE with BACKDROP; IMPULSE and whether push can pass the
  cushion; ROOM; DECAY; then open GEX Heatmap, Charm Heatmap, Flow Delta, Big Trades. Not a signal; entries via
  tape, clusters, delta.
- IMPULSE vs Flow Delta difference: IMPULSE = all participants and all expiries, 15 min with 5-min agreement;
  Flow Delta default = Retail + Pros and 0DTE.
- Data: OPT; PRICE component = OHLCV only (efficiency ratio of last 30 minutes).

## 57. Options X-Ray: Flow Delta
URL: https://help.atas.net/ru-RU/support/solutions/articles/72000662224
- What: per bar, net direction in which selected participant groups shifted SPX options exposure (above zero =
  toward bullish exposure, below = bearish), with shadows for intrabar extremes (long shadow + short body = big
  intrabar swing, no clear winner). Mode Per bar (default) or Cumulative (session running sum, step line).
- Default groups: Retail + Pros combined (often opposite sides: retail buys protection/cheap lotteries, pros sell;
  combined balance = direction of demand). Firms, Brokers, MMs off by default.
- Split expiration modes: 0DTE + next; 0DTE + rest of week; week by day (colour = expiry). Today's line moving with
  others flat = activity on today's options; today flat but later dates moving = positioning ahead for mid-week.
- Workflow / combination: Cumulative to see where pressure moved since open; find reversal point; Per bar around
  it; isolate one group; Big Trades for the strike; then price reaction. Flow -> Flow Delta -> Big Trades chain.
- Not a signal; confirm with futures tape, clusters, delta. Data: OPT.

## 58. Options X-Ray: Expected Move
URL: https://help.atas.net/ru-RU/support/solutions/articles/72000662222
- What: corridor on ES/MES/SPY/US500 of how far price may move before the selected options expire; recomputed every
  minute with history. Expiry points: 16:00 NY (weekly/daily), 09:15 (AM-settled monthly), 13:00 (half days).
- 1 sigma (default band width 1.0): price expected to finish inside ~68% of the time; leaving it = strong day.
  2 sigma (second band default 0 = off): ~95%; leaving it is rare/extreme and "often followed by pullbacks"
  (claim without numbers). Percentages are the options market's estimate, not guarantees.
- Uses stated: what the market considered a normal day; band edges often act as move targets / profit-taking
  areas; how unusual the day is; corridor widens before major news and shrinks after.
- Explicit: price near the edge is NOT overbought/oversold; do not automatically fade at the edge; edge is context,
  not reversal signal. If price exits the 1-sigma band, treat the day as unusual and adjust targets and position size.
- 0DTE corridor narrows non-linearly into the close (slower in morning, faster near close). Horizon setting (minutes)
  for expected move N minutes ahead (default 0 = to expiry). Series 0DTE (default) or Next expiry.
- vs Options Chain: Expected Move: chain version uses your own option quotes (IB/Rithmic), works on ES, NQ, CL, GC and
  other CME futures, no history (single corridor from current candle).
- Data: OPT.

## 59. Options X-Ray: Surface Profile
URL: https://help.atas.net/ru-RU/support/solutions/articles/72000662229
- What: numeric bar profile at the chart edge = slice of GEX / Charm heatmaps (and vanna) at a chosen moment, per
  price level (not per strike), all expiries combined (no expiry selector), forecastable forward in time (bars
  right of the last candle are "FORECAST not observed").
- Surfaces: Gamma GEX-MM (default; label "about N ES per point"), Vanna VEX-MM, Charm CEX-MM (label sell/buy N ES),
  Gamma hedge response to a move: hedging that accumulates if price moves the Response window (default 10 points,
  min 4 because levels are on a 2.5-point grid) up vs down; upper half = response to up-move, lower half = down.
  Long damping upper half + short lower half -> price may be sticky going up and freer going down (answers "which
  direction is easier today").
- Workflow: longest damping/amplifying bars near price on last bar; hedge-response halves for asymmetry; cursor right
  of last candle to see the projection into the close; Charm if time matters; confirm with tape/clusters/delta.
  Combinations: GEX Heatmap (whole day) + Surface Profile (exact values); Strike Profile in a neighbouring panel.
- Data: OPT.

## 60. Options X-Ray: Charm Heatmap
URL: https://help.atas.net/ru-RU/support/solutions/articles/72000662221
- What: time x price map under candles of ES futures MMs may need to buy (green) or sell (red) purely because time
  passes (charm); brightness = size; pressure zones (strongest levels, with a line at the peak); rightmost column =
  next trading day profile. History part uses each minute's own positions (no look-ahead back-fill); area right of
  the last candle is a forecast to the session end (after close: outlook for the next open). All options combined.
- Mechanism: as expiry nears, OTM options lose chance to pay, the existing hedge becomes too big/small, MMs adjust
  even without price change. Direction depends on positioning (e.g. traders buying puts for protection -> time decay
  may push MMs to buy; heavier call buying -> opposite).
- Strongest usually toward the close (much S&P options volume is same-day expiry); weak in the morning. Example use:
  explains slow drift in quiet sessions, e.g. Friday afternoon. News or a large participant can override it.
- Colours differ from GEX Heatmap (here = direction of MM flow; there = damping vs amplifying).
- Settings: colour scheme red-dark-green; brightness; contrast; show zones (on); Peak sensitivity %; Zone width % of
  peak; zone opacity. No numeric defaults for sensitivity/width given.
- Workflow: which colour zone price is in; look at forecast area to the close at current and neighbouring levels;
  hover for ES contract amounts; time of day (stronger after midday); decide with tape, clusters, delta, price
  reaction. Combination: GEX Heatmap (where moves slow/accelerate), Charm Heatmap (direction time pushes), Surface
  Profile (exact values).
- Data: OPT.

## 61. Options X-Ray: GEX Heatmap
URL: https://help.atas.net/ru-RU/support/solutions/articles/72000662225
- What: time x price map behind candles: damping (green; MMs sell rises and buy dips -> moves absorbed, price sticky
  near big levels) vs amplifying (red; MMs buy rises and sell dips -> moves accelerate). Brightness = ES contracts per
  1 point. All expiries combined; updates each minute (contrasted with many services that build such maps once a
  day from yesterday's data). History uses each minute's own positions; right side = forecast to session end.
- Regime boundary: dashed yellow line (crossing may change behaviour; moves during the day). Walls: zone with a line;
  solid line = hedging tends to hold price, dashed = tends to let price through. Watch where walls drift in forecast.
- Questions: damping or amplifying regime now; nearest sticky level; where behaviour changes; is a breakout more likely
  false or to continue (no explicit rule for this).
- Does not give direction: use tape, clusters, delta, Flow Delta, Charm Heatmap for direction.
- Workflow: which side of regime boundary; nearest walls above/below and their drift; near a damping wall expect
  stickiness and use Big Trades to check if someone builds a position for a breakout; entering amplifying regime ->
  prepare for sharper move; entering damping -> stickier market; confirm entries with tape/clusters/delta.
  Combination set: GEX Heatmap + Charm Heatmap + Surface Profile + Expected Move.
- Settings: colour scheme, brightness, contrast, regime boundary on, walls on, Wall sensitivity %, Wall zone % of peak,
  zone opacity. No numeric defaults for sensitivity.
- Data: OPT.

## 62. Options GEX Profile (options-chain version)
URL: https://help.atas.net/ru-RU/support/solutions/articles/72000661536
- What: gamma exposure per strike from your own options feed (IB/Rithmic): positive vs negative side, Zero Gamma,
  walls, Max Pain, Expected Move zones, cumulative GEX line, levels history, OI underlay; bars in dollars per 1% move.
  Strike contribution from gamma, position size, contract multiplier, underlying price; standard sign convention.
- Regime statements same as #39: positive gamma damps, negative gamma amplifies; above Zero Gamma range behaviour
  more likely, below it directional moves more active; breaking Zero Gamma may change session character.
- Walls always from open interest (switching Source Day Volume/OI changes bars only, not walls/Zero Gamma).
  Wide range (sparse) = subscribe every second strike (~double coverage, approximate per-strike OI).
- Advice: OI source for structural exposure, Day Volume for today's activity; Zero Gamma as regime reference not a
  standalone signal; match walls with Options Key Levels under same settings; GEX is a model, not anyone's real book.
- Data: OPT.

## 63. Options OI Profile (options-chain version)
URL: https://help.atas.net/ru-RU/support/solutions/articles/72000661533
- What: options open interest (or day volume, or net OI call-put) per strike as a profile on the underlying chart,
  mirrored call/put or one-sided. Large put OI below price = possible protection/support zone; large call OI above =
  possible resistance area.
- Advice: OI for structural positions, Day Volume for 0DTE/intraday; compare call and put areas around price rather
  than reading one big bar in isolation; OI updates less often than price; widen strikes per side for broader view.
- Data: OPT (chain OI / volume).

## 64. Options Chain vs Options X-Ray: which to use
URL: https://help.atas.net/ru-RU/support/solutions/articles/72000662644
- Options Chain: quotes + OI from your own feed (IB, Rithmic), OI updates once a day, so who bought/sold must be
  guessed; works on ES, NQ, CL, GC and other CME futures. Options X-Ray: OptionsDepth SPX analytics from
  exchange-tagged trades (participant group, side, size of each trade), recalculated each minute, MM position is
  computed not assumed; only ES, MES, SPY, US 500.
- Mapping: Chain Key Levels -> X-Ray Key Levels (+ Slippery zone, needs the sign of MM position); Max Pain -> Pin;
  OI by strike -> Strike Profile in DEX mode by participant group; GEX Profile -> Strike Profile GEX mode + GEX
  Heatmap; Chain Expected Move -> X-Ray Expected Move (history). Other markets -> stay with Options Chain.
- Chain GEX Profile assumes clients behave typically (MM gamma inferred from daily OI); X-Ray has no such assumption.
- Why only S&P 500: minute participant-level positioning exists only for SPX options; effect is strong only where
  options volume is huge relative to the underlying (elsewhere it is drowned out). The S&P regime (calm vs fast) may
  still serve as general context for NQ and single stocks, but point levels apply to ES.
- Start with X-Ray Key Levels if unsure.
- Data: OPT.


---
# Part B. learn.atas.net course "Options basics: minute feed" (lessons 0-17)
The course states it does not teach trading ("not where to click buy"); it explains market mechanics and what the
Options X-Ray indicators show. Each lesson ends with a self-check quiz.

## 65. Lesson 0 — Why this course
URL: https://learn.atas.net/ru/volume-basics/options-basics-minute-feed/0-why-this-course-exist
- Thesis in three acts: (1) options move the underlying mechanically because the market maker on the other side must
  hedge with futures (an obligation, not an opinion); whoever sees where this obligation accumulates sees future flows
  in the underlying; (2) daily OI is too slow: 0DTE now ~half of S&P 500 options volume and lives between two daily
  reports; (3) new minute positioning feed by participant type powers Options X-Ray.
- Course map: I foundation (1-4), II era 1 data/indicators (5-6), III break: 0DTE (7-8), IV era 2 minute feed and
  indicators (9-14), V limits and summary (15-17). Lesson 4 (market maker) is essential.

## 66. Lesson 1 — What an option is
URL: https://learn.atas.net/ru/volume-basics/options-basics-minute-feed/01-what-is-an-option
- Option = right, not obligation: underlying, strike, expiration, premium (insurance analogy). Call = right to buy,
  put = right to sell. Four base positions (long/short call/put) and payoff diagrams; buyer's loss capped at premium,
  seller's loss unlimited, seller's gain capped at premium.
- Three drivers: insurance (hedgers: pension funds, insurers, asset managers buy puts), leverage (speculators),
  income (premium sellers, insurance-company business model; fails in a crash).
- Key claim: on S&P 500 the link runs backwards — options positions move the underlying via market-maker hedging.
  SPX contract = $100 per index point; millions of contracts on active days; trillions of notional daily.
- Quiz example: long 90 put for 3, underlying at 70 at expiry -> +17.
- No trading rules. Data: OPT (conceptual).

## 67. Lesson 2 — Option price mechanics
URL: https://learn.atas.net/ru/volume-basics/options-basics-minute-feed/02-option-pricing-mechanics
- Premium = intrinsic value + time value; time value largest at the strike (max uncertainty); ITM / ATM / OTM.
  Time value decays daily even if price is flat.
- Implied volatility = width of the distribution backed out from real option prices; measures size, not direction;
  rises before news regardless of sentiment; VIX = 30-day implied width from SPX options.
- Option chain: strikes (5-point step on indices) x expiries x call/put = thousands of instruments. Volume (daily
  activity, resets) vs open interest (existing contracts). OI rises only if both sides open, falls if both close,
  unchanged if one opens and one closes; volume rises in all three cases; neither tells who is on which side.
- Calendar: monthly OPEX = third Friday; SPX monthly AM-settled (last trade Thursday, settlement from Friday opening
  prices; feed marks expiry 09:15 NY); SPXW weekly/daily PM-settled 16:00 (13:00 on half days). On the third Friday two
  series share the date. SPX options are European and cash-settled.
- SPX complex: SPX index (CBOE options, $100 multiplier), ES (CME futures, where the indicators live), SPY (ETF,
  ~1/10 notional), VIX; all tied by arbitrage, so SPX MM hedges hit ES directly.
- Quiz: 40,000 volume with OI +2,000 -> mostly hand-overs/mutual closes.
- No trading rules. Data: OPT.

## 68. Lesson 3 — The Greeks
URL: https://learn.atas.net/ru/volume-basics/options-basics-minute-feed/03-the-greeks-sensitivity
- Delta = premium change per 1-point underlying move (example deltas 0.10 deep OTM, 0.53 ATM, 0.92 deep ITM); also
  position equivalent (1,000 calls x 0.40 = 400 units: the MM hedging formula) and rough probability of finishing ITM.
  Calls 0..1, puts 0..-1.
- Gamma = change of delta per point; peaks ATM and explodes into expiry (last hours: delta jumps 0->1 within a couple
  of points) — the 0DTE world. Gift to option buyers, forced chasing for whoever must stay flat.
- Theta = daily decay, non-linear (accelerates near expiry). Vega = change per 1 vol point; IV crush after news can
  make a correct directional buyer lose.
- Second-order: vanna (delta change from vol), charm (delta change from time passage). No trading rules.

## 69. Lesson 4 — The market maker (core lesson)
URL: https://learn.atas.net/ru/volume-basics/options-basics-minute-feed/04-market-maker
- MM (Citadel Securities, Jane Street, IMC etc.) quotes both sides, earns spread, holds no view; book = mirror of client
  flow. Delta-hedge example: clients buy 1,000 calls delta 0.40 -> MM short 400 equivalent -> buys 400 futures; index
  +10, delta 0.55 -> buy 150 more; index back down -> sell 150.
- Two regimes: MM long gamma (clients net sold options to MM) -> required futures position falls as price rises -> MM
  sells rallies and buys dips -> damping, "pin" to large strikes. MM short gamma (clients bought options) -> MM buys
  rallies, sells drops -> amplification, self-feeding spirals; fastest crashes and sharp vertical rebounds occur here.
- Book can be decomposed by strike into a map (where MM must buy vs sell; flip price where the book's gamma sign changes)
  = what the GEX indicators measure. Caveat: the MM book is not published; it can only be estimated.
- Claims: hedging flow is one of the largest forces on the futures market, mechanical, computable, tied to price
  levels. Caveats: gamma sign gives no direction (short gamma amplifies either way; long gamma is a brake, not a
  promise of rally); news, big funds or macro can override it — "a map of terrain, not a route".
- Quiz: dealer sold 2,000 puts delta -0.30 -> book long 600 -> sells 600 futures.
- No entry/exit rules, no stats. Data: OPT.

## 70. Lesson 5 — Era one: levels from open interest
URL: https://learn.atas.net/ru/volume-basics/options-basics-minute-feed/05-open-interest-levels
- Inputs: daily OI per strike (as of yesterday's close) + live option quotes (IV, Greeks).
- OI profile: puts cluster below price (protection), calls above; OI clusters at round strikes. Why an OI node acts as
  a level: activity of holders/sellers near it, and mainly gamma concentration -> MM long-gamma hedging makes price
  stick at the strike.
- Classic levels: call wall = strike with largest call OI (classic resistance; example 6100); put wall = largest put OI
  (classic support; example 5800); max pain = strike where option buyers lose most at expiry (example ~6000); price is
  "suspiciously often" near it at expiry (pin mechanism). All three get stronger as expiry nears (gamma sharpens).
  Note: in the ATAS indicator pages walls are defined by gamma-weighted exposure, here in the lesson by largest OI.
- GEX profile = position x gamma summed per strike with sign; biggest damping node (GEX wall) acts as brake and magnet;
  negative nodes below = zones where hedging accelerates moves; zero gamma = price where book sign flips: above it calm
  long-gamma regime, below it nervous short-gamma regime. Breaking zero gamma downward = book switched from damping
  to amplifying.
- Built on an assumption: MMs are against clients and clients behave typically (buy puts for protection, sell calls
  against portfolios) — OI does not show sides; close to truth in calm markets.
- Expected move from IV: inner band ~2/3 probability (1 sigma), outer ~almost certain (2 sigma); exit of the corridor =
  market moving more than it expected.
- No trading rules or stats. Data: OPT (OI + quotes).

## 71. Lesson 6 — Options Chain: era one on the user's chart
URL: https://learn.atas.net/ru/volume-basics/options-basics-minute-feed/06-optionssuite-charts
- Four Options Chain indicators (OI Profile, Key Levels, Expected Move, GEX Profile) on CME futures (ES, NQ, CL, GC...).
  Options data only from Interactive Brokers or Rithmic, real-time, no history (day volume counted from subscription
  time); OI still daily.
- OI Profile modes OI / Day Volume / Net OI; status panel shows PCR (>1 puts more active, <1 calls).
- Key Levels strongest on expiry days and the day before (gamma).
- Expected Move reading: band edges = natural move targets and profit-taking zones; beyond +-1 sigma = strong day,
  beyond +-2 sigma = extreme, "often with a pullback" (no stats); Attachment Price anchor lets you set it in the morning
  and measure the day vs morning expectations; corridor shrinks through the day on short expiry (proportional to sqrt
  of remaining time, per quiz answer).
- GEX Profile status shows total book exposure e.g. "Sum +2.4B": plus = calm regime, minus = nervous. Multiplier note:
  ES multiplier 50; zero gamma line disabled when several expiries are aggregated (no single honest flip point).
- Data: OPT.

## 72. Lesson 7 — 0DTE
URL: https://learn.atas.net/ru/volume-basics/options-basics-minute-feed/07-0dte-market
- History: monthly only until 2005; weeklies (Fridays); 2016 Mon/Wed added; spring 2022 Tue/Thu -> daily expiries.
  0DTE share jumped after 2022 to about half of SPX options volume.
- Users: one-day event insurance, event bets (CPI 8:30, Fed 14:00), turbo theta selling, lottery calls (retail).
- Physics: ATM 0DTE gamma about doubles by midday vs morning and is several times higher in the last hour. Gamma
  "weather" now changes several times a day: a morning wave of 0DTE put buying can push MMs into short gamma by
  midday; afternoon profit-taking can return them. Pins became intraday: a level price sticks to from 14:00 may not have
  existed at 10:00.
- No trading rules. Data: OPT.

## 73. Lesson 8 — Photo of a market that no longer exists
URL: https://learn.atas.net/ru/volume-basics/options-basics-minute-feed/08-market-photo-legacy
- A position opened and closed on expiry day never appears in any daily OI report (not late — never). Only the
  overnight layer of the expiring series is visible. Walls from yesterday's OI describe yesterday's market.
- Side-assumption weakness of GEX worsens when books rebuild within hours.
- Requirements for new data: minute frequency, known trade sides, split by participant types.

## 74. Lesson 9 — The minute feed
URL: https://learn.atas.net/ru/volume-basics/options-basics-minute-feed/09-minute-level-feed-data
- Minute SPX options positioning analytics derived from CBOE market data (SPX options trade on one venue -> complete
  coverage); data and analytics by OptionsDepth.
- Every minute, per strike and series: net position of four cohorts: Retail, Pros (active traders/small funds; often
  opposite retail), Firms (broker proprietary books and institutions via them), Brokers (broker-dealers executing
  client flow). Units: delta exposure in ES-equivalent.
- MM position = minus the sum of the four cohorts per strike per minute -> MM book is computed, not assumed.
- Four exposure maps: GEX (gamma), DEX (delta: futures equivalent MMs hold per strike), VEX (vanna: reaction to vol
  shift), CEX (charm: flow from time passage).
- Limits: positions per minute, not tape (intra-minute round trips invisible; activity is a lower bound); facts not
  intentions; only SPX.
- Data: OPT (minute participant positioning).

## 75. Lesson 10 — Flow indicators: who moves risk and how
URL: https://learn.atas.net/ru/volume-basics/options-basics-minute-feed/10-flow-indicators-risk
- Units: delta exposure in ES-equivalent; 1 SPX option delta = 100 index "shares" and ES pays $50/pt, so 1 delta = 2 ES.
  "Retail added 115 ES" ~ MM will need to buy ~115 ES to re-hedge ("sold calls -> buy the underlying"); bubbles and
  bars are said to be precursors of real flow in the ES book.
- Flow indicators are built by differencing minute positions; per candle: net (signed sum = final shift, like delta)
  and repositioned (sum of absolute changes = all reshuffling, like volume; lower bound of activity). Example: legs
  calls +13, puts +28 (abs 41) but repositioned 151 — three quarters of work netted out.
  net ~ repositioned = one-sided conviction; net << repositioned = hot level, battle undecided.
- Flow basis Adjusted (spot repricing removed): subtracts gamma x index move per minute (price-driven drift = one third
  to two thirds of raw change on moving minutes); charm and vanna drift remain (can show delta nobody traded near the
  close or on IV shocks). Legacy raw dDEX for comparison.
- Indicators: Flow (how much and who; stacked repositioned, MM off to avoid double count); Flow Delta (where pressure
  goes; default Retail+Pros, per bar or cumulative; Split expiry modes; mint 0DTE steep with others flat = pure intraday
  speculation; 0DTE flat but E+2/E+3 rising = positions being built for mid-week; gap between total and 0DTE line = all
  non-0DTE activity); Big Trades (largest 2% of session by default, filter 0.01%-20%; bubble area = repositioned);
  Hedge Pressure (session change in MM net delta; up = selling pressure, down = buying pressure; two parts: price vs
  trades/time/vol; example session 9 Oct 2026 as in #48; line with price = sticky day, against price = hedging
  accelerates move; consequence, not forecast).
- Workflow chain: Flow ("unusually much is happening") -> Flow Delta ("this is where it pushes") -> Big Trades ("who and
  at which strike") -> Hedge Pressure ("what it did to the MM book").
- No entry/exit rules, no stats. Data: OPT.

## 76. Lesson 12 — Strike indicators: force maps on the chart
URL: https://learn.atas.net/ru/volume-basics/options-basics-minute-feed/12-strike-indicators-map
- ~390 profiles per session. Strike Profile = flip through them (scrub under cursor, pin with Ctrl+click, multi-session
  up to 5); Strike Heatmap = whole session unrolled in time; X-Ray Expected Move = expectations updated per minute.
- Units: cohort delta and MM delta in ES contracts; gamma = ES hedge per 1 index point at the strike; vanna = ES hedge per
  1 IV point; charm in vendor units (not converted).
- Expiry buckets: single series (0DTE default, next, E+2, E+3, E+4, OPEX monthly, End of month) vs ranges (This week to
  Friday; Rest of week E+1..Fri — empty on Friday; within 7 days; whole book). 0DTE vs rest-of-week = speculation vs
  positioning; 0DTE + rest of week = whole week exactly. OPEX Friday: 0DTE shows monthly AM series until 09:15 then
  switches to PM weekly (profile rebuilds; not a bug). Range buckets cannot compute single-series maths like expected move.
- Colours: gamma/vanna in GEX palette (green plus, purple minus); delta/charm/cohorts long/short colours; charm on heatmaps
  coloured by MM action (red = MM must sell = positive charm) — same strike can be green in profile and red on the map.
- Why no OI: profile shows directional risk per strike with sides known; numbers will not match public OI charts; max pain
  and OI walls are not derivable here; gamma exposure profile plays that role ("a wall is about gamma, not contract count").
- Strike Heatmap brightness normalised within session separately for positive and negative side (comparable within a
  day, not across days).
- X-Ray Expected Move uses sigma x sqrt(T) with the true remaining time (16:00 weeklies, 09:15 AM monthlies, 13:00 half
  days). Pre-market caveat: in Oct 2026 in many mornings only about a third of 0DTE minutes (or fewer) passed the IV
  quality check; such minutes drawn dashed, "low confidence"; after 09:30 always solid.
- No trading rules. Data: OPT.

## 77. Lesson 11 — Three forces: gamma, vanna, charm
URL: https://learn.atas.net/ru/volume-basics/options-basics-minute-feed/11-gamma-vanna-charm
- MM rule: keep book delta at zero; three things move it: price (gamma), volatility (vanna), time (charm).
- Typical book: clients long OTM puts, MM short puts -> MM book delta positive -> MM holds short futures hedge.
- Vanna: IV falls -> put deltas shrink -> MM short hedge too big -> MMs buy futures ("vanna rally"; explains rallies as fear
  subsides). Reverse (IV spike) -> MMs sell futures into a falling market.
- Charm: time passes -> OTM put deltas decay -> MMs buy back hedges -> "charm flow"; explains quiet Friday-afternoon upward
  drift before large expiries. Direction depends on the book: put-heavy client book -> upward drift; call-heavy -> downward.
  With 0DTE this repeats daily, building in the afternoon and peaking into the close.
- Reading: GEX = character (sticky vs slippery), no direction; VEX and CEX = conditional directional flows ("if IV falls,
  MMs buy X at these levels"; "if the day stays calm, MMs buy back X by evening"); charm's condition (time) always happens.
- No numeric trade rules or stats. Data: OPT.

## 78. Lesson 14 — Command center: Options X-Ray Market State (adds detail to #56)
URL: https://learn.atas.net/ru/volume-basics/options-basics-minute-feed/14-options-market-state
- BACKDROP computation: sum MM gamma on the gamma surface of the current minute in a window around price, separately above
  and below. Both positive -> DAMPING; both negative -> AMPLIFYING; different signs -> MIXED (e.g. "upside amplifying" = up is
  easier). Window = one quarter of the expected 30-minute move (EM30), but not narrower than two vendor price-grid steps (grid
  2.5 pts -> +-5 pts); if EM calibration fails that minute, fixed +-10 pts. Strength line like "~140 ES/pt, stable 12m".
  Hysteresis: new state must hold 3 consecutive minutes and >= 5 minutes since last change.
- IMPULSE: rolling 15-minute sum of client delta repositioning over all strikes, expiries and four cohorts (ES-equivalent),
  price-repricing removed. CLIENTS LEAN LONG / SHORT; MMs hedge in the same direction clients went. Threshold: |imbalance|
  < 50 ES in 15 min = no direction; 5-minute window must match the 15-minute sign; fresh reversal -> TWO-WAY. Line example
  "+180 ES equiv / 15m / 3/4 aligned" (how many of 4 cohorts push the same way).
  Push vs cushion: if positive gamma ahead, compare impulse size to MM hedge "cushion" along a path of half of EM30;
  ratio > 1 (example 2.3x) -> likely pushes through; < 1 -> likely stalls; negative gamma ahead -> "no cushion", hedging adds
  fuel = the most trending configuration.
- DECAY: walk the forecast part of the charm surface over the next 30 minutes under three price paths (flat, drift up, drift
  down); all buy -> DECAY BUYS (with range e.g. +12..+40 ES / 30 min), all sell -> DECAY SELLS, mixed -> PATH-SENSITIVE;
  forecast shorter than 30 min -> N/A; last 45 minutes before expiry -> EXPIRY-SENSITIVE (no numbers). Badge CONDITIONAL.
- ROOM: damping zones are ranges (positive-gamma ridges); number shown is the nearest edge; only zones within reach (~1.5
  expected moves to the close; 45 points if no reliable EM) are shown — no zones = "no cushions until close", typical of an
  amplifying day. Negative gamma clusters are not walls; role played by flip, shown in EM30 units if closer than 3 EM30.
- PRICE: uses SPX minute prices (same on M1 or H1): efficiency = net displacement / path over the last 30 minutes;
  > 55% DIRECTIONAL, < 45% ROTATIONAL, no change in between; N/A if < 10 minutes in window, < 80% minutes present, or feed
  lags > 3 minutes. Tail "above/below implied pace" compares the 30-min price range with EM30.
- BACKDROP x PRICE matrix as in #56 (AMPLIFYING+DIRECTIONAL = real trend; DAMPING+ROTATIONAL = classic chop; DAMPING+
  DIRECTIONAL = pressure pushing through cushion; AMPLIFYING+ROTATIONAL = fuel but no spark).
- Strips: brightness scaled per session (dim = typical quiet minute of that day, full = top decile); stale > 10 minutes not drawn.
- Not a signal: "a map of forces, the decision stays with the trader". No performance stats.
- Data: OPT; PRICE part computable from OHLCV (1-minute closes).

## 79. Lesson 13 — Surfaces: the MM has no levels
URL: https://learn.atas.net/ru/volume-basics/options-basics-minute-feed/13-dealer-surfaces
- MM book strength depends on where AND when price arrives -> exposure is a surface over price x time; a wall becomes a
  drifting ridge; zero gamma becomes a moving, winding regime boundary.
- History behind candles = observed (each minute from its own book, no back-filled forecast); right of the last candle =
  projection from the latest book, labelled "FORECAST ... not observed" / "OUTLOOK for the open".
- GEX Heatmap: candles ride over the relief (slow in dense damping zones, slip through gaps); regime boundary and wall
  ridges (solid = holds price, dashed = lets through) continue into the projection.
- Charm Heatmap: most directive (its condition, time, always happens); card "MM must SELL ~N ES contracts here every 5 min"
  (vendor charm is per 5-minute step); field brightens into the close, final hour brightest.
- Surface Profile: one column of the surface as measurable bars: gamma +-N ES/pt, charm sell/buy N ES/5m, vanna +-N ES/vol pt;
  hedge-response mode: integral over a window (default 10 pts, min 4 since vendor grid 2.5 pts); on a flat stretch the
  response is about 10x the point density; asymmetry of up vs down halves shows easier direction.
- X-Ray Key Levels = distillate of the surface (Call Wall, Put Wall = strongest damping zones above/below; Slippery =
  nearest acceleration pocket; Flip; optional Pin = strongest 0DTE magnet node).
- Three horizons: flow indicators (who does what now) -> strike maps (where forces stand now) -> surfaces (what price will
  run into next across scenarios). No trade rules. Data: OPT.

## 81. Lesson 15 — Boundaries: where it works and where not
URL: https://learn.atas.net/ru/volume-basics/options-basics-minute-feed/15-boundaries-limitations
- Only SPX: data exist only there and SPX options trade on a single venue (complete coverage); and only there the options
  market is large enough relative to the underlying for MM flows to matter. Applicability condition: options market
  comparable in scale to the underlying.
- Valid charts: ES, MES, US 500 CFD (examples on ES). SPY technically runs but levels are wrong (strikes not yet scaled /10),
  so view on ES for now (note: help pages list SPY as supported).
- Basis ES-SPX calibrated from data at the close (last chart bar before 16:00 NY vs exact SPX close; available by next
  pre-market); single anchor basis used for drawing; Big Trades card shows "ES today ... / was ..." when that day's basis
  differs by >= 0.25 pt.
- Not available: NQ (QQQ options trade on ~15 venues -> partial sample, untrustworthy), oil, gold (CME, no such feed), single
  stocks, crypto (no central options venue). For CME futures use Options Chain (IB/Rithmic quotes): ES, NQ, CL, GC.
- SPX regime still serves as "market weather" for NQ, high-beta stocks, risk overall; point levels only valid on ES.
- Data weaknesses summary: minute granularity (activity lower bound); derived units; positions without intentions; projection
  conditional on unchanged book; flow cleaned only of price repricing; pre-market IV unreliable; history can be recomputed
  if vendor back-fills; MM flow is one force among many (news, big funds override).
- Data: OPT.

## 80. Lesson 16 — Wrapping up: the whole road on one page
URL: https://learn.atas.net/ru/volume-basics/options-basics-minute-feed/16-wrapping-up-summary
- Course thesis in three steps: (1) options market drives the underlying because the MM must keep delta near zero and
  mechanically trades futures (gamma -> reacts to price, vanna -> to IV shift, charm -> to passage of time); (2) daily OI
  snapshots no longer keep up (SPX daily expiries since 2022, roughly half of volume lives less than a day); (3) the minute
  feed gives positions of four client cohorts with known sides, so the MM book = minus their sum (computed, not assumed).
- Summary table of two packages: Options Chain (epoch 1: OI Profile, Key Levels incl. max pain/call/put walls, Expected Move
  from IV, GEX Profile with zero gamma; any CME future via IB/Rithmic) vs Options X-Ray (epoch 2: Flow, Flow Delta, Big
  Trades, Hedge Pressure, Strike Profile GEX/DEX/VEX/CEX, Strike Heatmap, Expected Move, GEX Heatmap, Surface Profile,
  Key Levels, Charm Heatmap, Market State; S&P family ES/MES/US 500, SPY not yet).
- Selection rule: any CME future -> Chain; exact MM book and intraday dynamics -> X-Ray.
- Comparison with third-party level services: they mostly use daily OI and public tape (epoch-1 assumptions) and deliver
  lists; numbers across vendors legitimately differ (sources, timing, models).
- FAQ: "Are these trading signals?" -> explicitly NO, a map of forces; decision stays with the trader. Data from CBOE-derived
  SPX positioning by OptionsDepth. Accuracy limits: minute granularity (repositioned = lower bound of activity), positions
  without intentions, projection zone is conditional.
- Units: no contract counts; delta exposure in ES-equivalent (one SPX option delta = two ES contracts); greek maps in ES of
  hedge per point of price or vol (charm in vendor units).
- Glossary items worth keeping: OPEX = third Friday (monthly SPX settle at Friday open, data series expires 09:15; weekly
  SPXW at 16:00; monthly is a separate OPEX bucket); net = signed sum of minute changes in a candle; repositioned = sum of
  absolute minute changes (volume analogue); long gamma damps / short gamma amplifies; pin = sticking to big strike;
  zero gamma = price where MM book sign flips; walls = strikes with max positions/exposure; max pain = strike where option
  buyers lose most; cohorts Retail, Pros, Firms, Brokers.
- Quiz restates mechanisms: client put buying -> MM short puts -> MM sells futures -> must rebalance; Friday-afternoon drift up
  explained by charm flow when clients hold puts, drift down when clients overweight calls; gold has no minute feed and its
  options market is small vs futures.
- No numeric trade rules, no statistics. Data: OPT.

## 82. Lesson 17 — Chain vs X-Ray: what replaces what
URL: https://learn.atas.net/ru/volume-basics/options-basics-minute-feed/17-chain-vs-xray
- Core difference is raw data: Chain = daily OI plus assumptions about who bought/sold; X-Ray = minute SPX positioning with
  known sides, MM book computed every minute.
- Migration map:
  - Max Pain -> Pin in X-Ray Key Levels: strongest positive-gamma node of the 0DTE series, updated each minute. Max Pain is a
    proxy (contract counting); pin is the mechanism (MM hedging damps deviations near a big positive-gamma node). They need
    not coincide.
  - Open interest by strike -> delta exposure by participant in Strike Profile (GEX/DEX/VEX/CEX), in ES-equivalent, labelled
    Retail/Pros/Firms/Brokers/MM. Far strikes with large OI but tiny delta appear small (they barely move the hedge).
  - Chain Key Levels -> X-Ray Key Levels: intraday live walls (a wall absent in the morning can become main level by midday),
    zones with real width, wall strength in ES hedge contracts per point; new level Slippery = negative-gamma pocket where
    price passes faster (needs MM book sign, impossible from OI).
  - GEX Profile -> Strike Profile in GEX mode (with time scrub) and GEX Heatmap (price x time relief, wall drift, regime
    boundary, projection to the close).
  - Expected Move (Chain: one projection from the current bar, cone by default) -> X-Ray Expected Move: corridor drawn
    minute by minute across the session; corridor width itself becomes an indicator (widening before news, narrowing after).
- When Chain is still right: NQ, oil, gold and any other CME futures (broker options quotes), or when a daily picture is
  enough.
- Why X-Ray only on S&P: (1) data exist only for SPX, which trades on one venue (complete coverage); QQQ options trade on more
  than a dozen exchanges -> partial sample with unknown error, so not drawn; oil/gold options are on CME, outside the feed;
  (2) only on SPX is the options tail large enough to "wag the dog". ES/MES/US 500 are linked to SPX by arbitrage; basis is
  calibrated automatically from data; SPY not yet (10x smaller scale, strike conversion not done).
- SPX regime (viscous vs slippery day) is "weather" for NQ and high-beta stocks; point levels belong to the ES chart.
- Suggested starting point for migration: X-Ray Key Levels.
- No trade rules or statistics. Data: OPT.
