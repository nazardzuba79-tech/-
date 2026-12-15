# ATAS KB — group g4: classic & technical indicators, part 3 (Price Momentum Oscillator .. ZigZag pro + RU-only)

Source: help.atas.net, ru-RU versions. Read 2026-12-02 through the in-app browser (WebFetch did not render the settings tables, which load by script).
Notes are paraphrased in my own words. Most ATAS help articles here are short "reference cards": 1-3 sentences on what the indicator is, then the settings table. Settings tables give names only; **default values are almost never shown** (they are in the platform). Unless a note says so, an article gives **no trading rule, no numbers, no combination and no profitability claim**.

Common settings that repeat in almost every article and are not repeated below: "Show description" (show indicator name), "Panel" (main chart or separate panel), line/visual style, "Source" (which candle price or another indicator feeds the calculation).

Data legend: OHLCV = candles only; DELTA = needs bid/ask (aggressive buy/sell) volume; CLUSTER = tick-level volume at each price inside a bar (footprint); DOM = order book.

---

## 1. Price Momentum Oscillator (PMO)
URL: https://help.atas.net/ru-RU/support/solutions/articles/72000602449
- By Carl Swenlin. Rate-of-change oscillator double-smoothed with EMAs; oscillates around zero. Direction shows if price momentum is building or fading; steepness of the slope reflects strength.
- Settings: Signal period (EMA of the signal line), Period 1, Period 2 (the two smoothing lengths). Draws PMO line + EMA signal line. Source selectable.
- No explicit signals/numbers. Data: OHLCV.

## 2. Price Volume Trend (PVT)
URL: https://help.atas.net/ru-RU/support/solutions/articles/72000602450
- Momentum/money-flow tool: cumulative volume weighted by % price change. Said to confirm trends and give signals through divergences (no exact rule).
- Formula given only as an image (standard PVT: PVT += Volume * (Close - Close[-1]) / Close[-1]).
- Settings: only visuals (PVT line, zero line).
- Data: OHLCV.

## 3. Properties
URL: https://help.atas.net/ru-RU/support/solutions/articles/72000639654
- Not a market indicator. A demo for the ATAS API showing every kind of custom property (font, pen, brush, heatmap colour scale, filters, selectors, collections, ranges, hotkey, time span, date, time zone, password, IP, e-mail, file, directory, expandable/custom class). Does no calculation.
- Data: none. Irrelevant for trading research.

## 4. Q Stick
URL: https://help.atas.net/ru-RU/support/solutions/articles/72000602451
- Moving average of (Close - Open) over N bars. Positive = buying strength, negative = selling pressure.
- Settings: Period; zero line.
- Implied reading: above zero bullish, below zero bearish; no entry/exit rule. Data: OHLCV.

## 5. Qualitative Quantitative Estimation (QQE)
URL: https://help.atas.net/ru-RU/support/solutions/articles/72000602629
- Smoothed RSI plus two volatility lines built from fast and slow moving averages of ATR-style range (of RSI).
- Settings: RSI period, Delay (EMA smoothing period); alerts (on/off, WAV sound). Lines drawn: RsiMa (smoothed RSI), LevelSlow (EMA-based trailing level), TargetLevel line.
- Alert condition not described precisely. Data: OHLCV.

## 6. Rahul Mohindar Oscillator (RMO)
URL: https://help.atas.net/ru-RU/support/solutions/articles/72000602452
- Trend-reversal oscillator built from a chain of moving averages; it plots buy and sell signal markers.
- Settings: SMA period, High-Low period, EMA period, Signal period; visuals for base line, Buy signal, Sell signal, EMA 1, EMA 2. Source selectable.
- Exact signal condition not given (in the classic RMO, buy when ST oscillator crosses above its EMA signal; not stated here). Data: OHLCV.

## 7. Random Walk Indicator (RWI)
URL: https://help.atas.net/ru-RU/support/solutions/articles/72000602453
- Tells whether price swings are random or part of a larger trend. Two lines: red = downward strength (RWI low), green = upward strength (RWI high).
- Settings: Period. No thresholds given (the classic rule "RWI > 1 = trend" is not stated). Data: OHLCV.

## 8. Rate of Change (ROC)
URL: https://help.atas.net/ru-RU/support/solutions/articles/72000602454
- % change of price vs. N periods ago; momentum oscillator used for overbought/oversold.
- Settings: Calculation type (Percent / Number of ticks), Period, Multiplier, Source.
- No OB/OS levels given. Data: OHLCV.

## 9. Ratio
URL: https://help.atas.net/ru-RU/support/solutions/articles/72000602282
- Footprint-based. Prints a ratio A:B above bearish candles and below bullish candles. For a bearish candle it compares the two highest price levels (the ask/offer volumes at the top two ticks), for a bullish candle the two lowest levels (bid volumes at the bottom two ticks). Colour: low (between Low ratio and Neutral ratio = black/neutral), above Neutral ratio = blue (high).
- Settings: Minimum ratio (low bound), Neutral ratio (upper bound), Number of days to calculate, colours, background, font size. Default values not given.
- Interpretation (implied, standard "exhaustion ratio"): a low ratio at the bar extreme means volume dried up at the high/low (auction ended); high ratio means strong volume at extreme. Article gives no trading rule.
- Data: CLUSTER (bid/ask volume per price level).

## 10. Relative Momentum Index (RMI)
URL: https://help.atas.net/ru-RU/support/solutions/articles/72000602456
- RSI variant that compares close with the close N bars back (momentum distance) instead of 1 bar back. Larger period = smoother.
- Settings: Period, MA period (SMMA). Source. Data: OHLCV.

## 11. Relative Vigor Index (RVI)
URL: https://help.atas.net/ru-RU/support/solutions/articles/72000619101
- Built like a stochastic, but compares Close to Open (not to Low), normalised by the bar range; measures the vigor of the move.
- Settings: Signal period, SMA period. Lines: RVI and Signal. No rule given. Data: OHLCV.

## 12. Relative Volume
URL: https://help.atas.net/ru-RU/support/solutions/articles/72000602457
- Ratio of current bar volume to the average volume at the same time of day (over previous days).
- Settings: Lookback period (number of days/bars to average); visuals for Volume bars and AveragePoints; colours Positive/Negative/Neutral; "Delta colour" option = colour bars by their delta sign.
- No threshold given. Data: OHLCV (intraday, time-of-day aligned); DELTA only for optional colouring.

## 13. Repulse
URL: https://help.atas.net/ru-RU/support/solutions/articles/72000602283
- Measures bullish vs bearish pressure inside each candle as a curve; uses all four candle prices (source cannot be changed). One parameter: period.
- **Rule given:** cross of the zero line upward = buy signal; cross downward = sell signal. No stop/exit/timeframe.
- Data: OHLCV.

## 14. Rollover Dates (Даты переноса срока исполнения) — RU-only article
URL: https://help.atas.net/ru-RU/support/solutions/articles/72000659581
- Draws vertical lines at futures contract rollover dates, so you see where continuous price history switches from one contract to the next.
- Settings: Rollover type (no description), line display mode, labels (at finished lines, font, X/Y offset).
- Utility; Data: contract calendar (futures metadata), no signals.

## 15. Round Numbers
URL: https://help.atas.net/ru-RU/support/solutions/articles/72000602459
- Draws horizontal levels every N ticks (round numbers) as visual support/resistance references.
- Settings: Step (in ticks), Line style. No rule. Data: price only.

## 16. RSI
URL: https://help.atas.net/ru-RU/support/solutions/articles/72000602531
- Compares sum of gains vs sum of losses over a period; 0-100%. Used for trend strength and possible reversal points.
- Settings: Period; alerts Up/Down (sound file) when a signal up/down is detected; lines "Down" (lower limit, below which an upward move is expected) and "Up" (upper limit, above which decline is expected). Level values not given in the article (platform default is typically 30/70 but not stated).
- Implied rule: below lower level -> expect rise; above upper level -> expect fall. Data: OHLCV.

## 17. RVI V1
URL: https://help.atas.net/ru-RU/support/solutions/articles/72000602461
- Variant of Relative Vigor Index: ratio of (Close - Open) to (High - Low), weighted over a fixed 4-bar window (last four candles). Lines: RVI V1 + Signal. No settings except visuals. Data: OHLCV.

## 18. RVI V2
URL: https://help.atas.net/ru-RU/support/solutions/articles/72000602642
- Same as V1 but uses smoothed values of the base indicator. Settings: Period. Lines: RVI + Signal. Data: OHLCV.

## 19. Schaff Trend Cycle (STC)
URL: https://help.atas.net/ru-RU/support/solutions/articles/72000602464
- Oscillator for trend direction and buy/sell signals; premise: trends speed up and slow down in cycles on any timeframe (article mentions currencies).
- Settings: Period (cycle/stochastic length), Short period MA, Long period MA; boundary lines Up (above it a decline is expected) and Down (below it a rise is expected), on/off. Level values not given.
- Implied: overbought/oversold boundary reversal; no exact rule. Data: OHLCV.

## 20. Session Color
URL: https://help.atas.net/ru-RU/support/solutions/articles/72000602465
- Shades the chart background for a time window every trading day. Several copies can mark major exchange sessions, their open/close and overlaps.
- Reasoning given: open and close of the day often show higher activity and volatility, which matters intraday.
- Settings: draw above chart; Sessions list (times). Data: time only.

## 21. Simple Moving Average - Skip Zeros
URL: https://help.atas.net/ru-RU/support/solutions/articles/72000602237
- SMA that drops zero values from the average (useful on series like volume/delta subsets that have empty bars). Settings: Period, Source. Data: OHLCV (or any series).

## 22. Simple Percentage Volume Oscillator
URL: https://help.atas.net/ru-RU/support/solutions/articles/72000602263
- % difference between a short and a long moving average of volume. Settings: Short period, Long period; zero (base) line. No rule. Data: OHLCV (volume).

## 23. Sine-Wave Weighted Moving Average
URL: https://help.atas.net/ru-RU/support/solutions/articles/72000602467
- MA with weights following a sine function. Settings: Source only (no period exposed in article). Data: OHLCV.

## 24. SMA
URL: https://help.atas.net/ru-RU/support/solutions/articles/72000602468
- Sum of closes over N periods / N (example timeframes 15M, 1H, Daily mentioned only as examples of bar period).
- Settings: Period; colour by direction (bull/bear colours); "approach alert": on/off, repeat within bar, distance to price in ticks to trigger, WAV sound, text/background colour. Source.
- No trading rule. Data: OHLCV.

## 25. SMMA
URL: https://help.atas.net/ru-RU/support/solutions/articles/72000602532
- Smoothed MA: keeps all past prices with decaying low weight; less noise, follows the dominant trend. Settings: Period, Source. Data: OHLCV.

## 26. Squeeze Momentum
URL: https://help.atas.net/ru-RU/support/solutions/articles/72000602637
- Bollinger Bands inside Keltner Channel squeeze + momentum histogram (LazyBear-style). Used to anticipate a sharp price "shot" and find entries.
- **Reading rules given (no numbers):**
  - Black dots = volatility contracting, market preparing for a sharp move (squeeze on).
  - Grey dots after black = squeeze ended, impulse expected soon (squeeze fired).
  - Histogram colours: light green = price going up; dark green = transition to bearish (start of decline); light red = price going down; dark red = transition to bullish (start of rise).
- Implied setup: after black -> grey dot transition, trade in the direction of the histogram colour. Entry/stop/exit not specified.
- Settings: BB period, BB multiplier, KC period, KC multiplier, Use TrueRange for KC (else High-Low). Colours: Upper (positive & rising), Up (positive), Low (negative), Lower (negative & falling), Dots True/False/Null. Defaults not given.
- Combination: BB + Keltner + momentum (built in). Data: OHLCV.

## 27. Stacked Imbalance
URL: https://help.atas.net/ru-RU/support/solutions/articles/72000602474
- Footprint tool: finds several adjacent price levels inside a candle where buyers or sellers dominate (diagonal ask vs bid imbalance), i.e. a sustained imbalance rather than a single one; marks zones of interest and extends lines from them.
- Settings: Ignore zero values; Imbalance ratio (minimum ratio); Imbalance range (minimum number of consecutive levels); Imbalance volume (minimum volume filter); Number of days; line until touched (extend until price touches); Ask/Bid colour (bullish), Bid/Ask colour (bearish); line width; draw line X bars; alerts: on new signal, on price approaching a level; sound.
- Implied usage: stacked ask imbalance zone = support / demand area; stacked bid imbalance = resistance / supply. No numbers (ratio value, levels count) given in the article.
- Data: CLUSTER (bid/ask volume per price level).

## 28. Standard Deviation (StdDev)
URL: https://help.atas.net/ru-RU/support/solutions/articles/72000602477
- Volatility: dispersion of price around its MA. High value = volatile market; low value = quiet market with prices near the MA. Settings: Period, Source. Data: OHLCV.

## 29. Standard Deviation Bands
URL: https://help.atas.net/ru-RU/support/solutions/articles/72000602614
- Two SMAs (of High and of Low) plus channel: upper = SMA(High) + StdDev, lower = SMA(Low) - StdDev.
- Settings: Period (StdDev), Channel width (labelled as SMA period); approach alerts separately for upper band, upper SMA, lower SMA, lower band (repeat, distance in ticks, sound, colours). Source. Data: OHLCV.

## 30. Standard Error Bands
URL: https://help.atas.net/ru-RU/support/solutions/articles/72000602232
- Standard error bands around a linear-regression line; shows dispersion of price around the regression. Settings: Period, Standard deviation (band multiplier). Data: OHLCV.

## 31. Starc Bands
URL: https://help.atas.net/ru-RU/support/solutions/articles/72000602475
- Alternative to Bollinger: MA +/- multiplier x ATR, not std-dev of closes. Narrows in calm markets, widens with volatility.
- **Number given:** recommended ATR period for the calculation = 10.
- Settings: Period (MA), ATR period, Multiplier. Data: OHLCV.

## 32. Stochastic
URL: https://help.atas.net/ru-RU/support/solutions/articles/72000602478
- Position of current price within the range of the last N bars, in %.
- Settings: Period, Smoothing (1st SMA), Smoothing period (2nd SMA = %D); boundary lines Up (above: decline expected) and Down (below: rise expected). Level values not given.
- Data: OHLCV.

## 33. Stochastic - Percentile
URL: https://help.atas.net/ru-RU/support/solutions/articles/72000602479
- Sorts last N values ascending, takes the rank of the newest bar divided by the period (percentile rank), then smooths with SMA.
- Settings: Period, SMA period, Source. Data: OHLCV.

## 34. Stochastic Momentum (SMI)
URL: https://help.atas.net/ru-RU/support/solutions/articles/72000602480
- Close relative to the midpoint of the high-low range over a period; used for overbought/oversold. Settings: %K period, %D period, EMA period; zero line. No levels given. Data: OHLCV.

## 35. Stochastic RSI
URL: https://help.atas.net/ru-RU/support/solutions/articles/72000602481
- Stochastic formula applied to RSI values (max/min of RSI over a period); 0..1 scale; overbought/oversold zones. Settings: RSI period, StochRSI period, Source. Thresholds not given. Data: OHLCV.

## 36. Study Angle
URL: https://help.atas.net/ru-RU/support/solutions/articles/72000602533
- Drawing-type tool measuring the angle of a trend line to judge speed of price change and trend strength. Settings only visual (line, font, text, label background, behind chart). No numbers. Data: price only.

## 37. Super trend
URL: https://help.atas.net/ru-RU/support/solutions/articles/72000602482
- Trend-direction line from ATR (article also mentions CCI as an input). **Formula given:** Upper = (High+Low)/2 + Multiplier x ATR(Period); Lower = (High+Low)/2 - Multiplier x ATR(Period). Line is coloured bullish/bearish.
- Settings: Period, Multiplier; alerts (sound, once per bar). Defaults not given.
- Implied rule: colour flip = trend change. No entry/stop/exit stated. Data: OHLCV.

## 38. Swing High and Low
URL: https://help.atas.net/ru-RU/support/solutions/articles/72000602483
- Marks expected turning points: red line = sell swing points (swing highs), green = buy swing points (swing lows).
- Settings: Period (bars each side), Consider equal Highs/Lows; approach alert. No rule. Data: OHLCV.

## 39. Synthetic VIX
URL: https://help.atas.net/ru-RU/support/solutions/articles/72000602484
- Larry Williams' "Fix the VIX" synthetic volatility for any market. **Formula given:** VIX(t) = 100 x (Highest(Close, n) - Low(t)) / Highest(Close, n).
- Background text: CBOE VIX (from 1993) reflects expected 30-day volatility / fear; high values go with high volatility and market lows, low values with low volatility and market tops. So high SynthVIX ~ potential bottoms, low ~ potential tops (interpretation, no thresholds).
- Settings: Period (n; default not given). Data: OHLCV.

## 40. T3 (Tillson)
URL: https://help.atas.net/ru-RU/support/solutions/articles/72000606641
- Tim Tillson (1998); six-fold EMA smoothing to reduce noise and lag (formula only as image).
- **Rule given:** price crosses a RISING T3 line from below = buy; price crosses a FALLING T3 line from above = sell. No stop/exit/timeframe.
- Settings: Period, Multiplier (volume factor); approach alerts. Data: OHLCV.

## 41. Tape patterns
URL: https://help.atas.net/ru-RU/support/solutions/articles/72000602248
- Filters the raw trade stream (time & sales) to detect algorithmic accumulation/distribution ("loading/unloading" of positions) and plots found prints on the chart. **Only the current session** is shown (server-load limit).
- Filters: min/max tick (single print) volume; min/max number of trades in the chain; min/max cumulative chain volume; time in ms between prints ("search prints inside time filter" = gap between trades must not exceed it); ticks in range (max price levels the chain spans); side: Any / Bid / Ask / Inside spread / Buy or sell / Bid-Ask; aggregated trades mode; optional time-of-day filter (start/end).
- Visual: shape (oval, triangle, rectangle, rhombus, price only), size fixed or scaled min/max, transparency; colours for buys, sells, inside-spread trades; alerts.
- No numbers or trading rule. Data: tick-by-tick trades with aggressor side (DELTA at tick level, millisecond timestamps).

## 42. TD Sequential
URL: https://help.atas.net/ru-RU/support/solutions/articles/72000619193
- Counts bars whose close is compared with the close **4 bars earlier**. **Claims:** when count reaches 9, a trend reversal is highly probable; probability rises further if the count reaches 13. (Qualitative probability claim, no statistics.)
- Settings: show signal numbers, support/resistance levels (TDST), highlight signal bars, text size; colours for buy/sell and "excess" buy/sell 1-3.
- Direction: a completed up-count (closes above close[4]) -> potential top/sell; down-count -> potential bottom/buy (standard; article just says reversal). Entry/stop/exit not specified. Data: OHLCV.

## 43. Trade Volume Index (TVI)
URL: https://help.atas.net/ru-RU/support/solutions/articles/72000602296
- Relates price change and volume tick by tick: cumulative volume added when tick price moves up, subtracted when down (classic TVI with a minimum tick value); gauges momentum. No settings except source/visuals. Data: tick trades (or OHLCV approximation).

## 44. Trades on chart
URL: https://help.atas.net/ru-RU/support/solutions/articles/72000633119
- Draws the user's own trades on the chart as open->close lines; labels hide/short (direction + result)/full (with prices); colours buy/sell, profit/loss. Utility, no market data analysis.

## 45. Trading Panel
URL: https://help.atas.net/ru-RU/support/solutions/articles/72000642455
- On-chart order buttons: market orders, "Chase" orders (limit order that follows the best price at an offset), "Pullback" orders (limit offset back from price), close position (market/chase/pullback). Offsets in ticks, percent or price. Execution tool, not an indicator; no analytics.

## 46. Triangular Moving Average (TMA)
URL: https://help.atas.net/ru-RU/support/solutions/articles/72000602233
- Double-smoothed SMA; most weight on the middle of the window; SMA lengths depend on whether the period is even/odd. Settings: Period, Source. Data: OHLCV.

## 47. Triple Exponential Moving Average (TEMA)
URL: https://help.atas.net/ru-RU/support/solutions/articles/72000602492
- **Formula given:** TEMA = 3·EMA - 3·EMA(EMA) + EMA(EMA(EMA)). Reduced lag; used for trend and buy/sell signals (signal rule not specified).
- Settings: Period; approach alerts. Data: OHLCV.

## 48. TRIX
URL: https://help.atas.net/ru-RU/support/solutions/articles/72000602493
- Oscillator = % change (rate of change) of a triple-EMA-smoothed close. Formula as image only. Settings: Period, Source. No rule. Data: OHLCV.

## 49. True Range
URL: https://help.atas.net/ru-RU/support/solutions/articles/72000602234
- Volatility per bar. **Formula given:** max(High-Low, |High - prevClose|, |Low - prevClose|). No settings. Data: OHLCV.

## 50. True Strength Index (TSI)
URL: https://help.atas.net/ru-RU/support/solutions/articles/72000602631
- Double-smoothed price change, oscillating around zero; used for trend direction, overbought/oversold, and warning of trend weakening via divergence (rule not specified).
- Settings: EMA 1 period, EMA 2 period, Smoothing (signal EMA). Formula as image. Data: OHLCV.

## 51. Ultimate Oscillator
URL: https://help.atas.net/ru-RU/support/solutions/articles/72000602494
- Larry Williams 1976; momentum as a weighted average over three periods, giving less volatility and fewer signals than single-period oscillators.
- Settings: Period 1, 2, 3 (defaults not given). No levels/rules. Data: OHLCV.

## 52. Unfinished Auction
URL: https://help.atas.net/ru-RU/support/solutions/articles/72000602495
- Auction-theory concept: a bar extreme (high, low or both) that has BOTH buying and selling volume traded at it = "unfinished business"; price is expected to come back (implied). The indicator finds and marks such levels.
- **Exact conditions given:** for a low-level mark: bid volume at the low price > Bid filter AND ask volume at that low > 0. For a high-level mark: ask volume at the high price > Ask filter AND bid volume at that high > 0.
- Settings: Bid filter, Ask filter (default values not given), Number of days, line width, colours for low/high levels and the highlighted cluster cells; alerts.
- Trading use not specified (no entry/target/stop). Data: CLUSTER (bid/ask volume at the extreme prices).

## 53. Up/Down Volume Ratio
URL: https://help.atas.net/ru-RU/support/solutions/articles/72000619242
- Average ratio of upward to downward volume. Mode A "Up/Down volume" = volume of bullish vs bearish bars (OHLCV). Mode B "Bid/Ask volume" = aggressive buys vs sells (DELTA).
- Settings: Calculation type, Period, MA type (EMA, Linear regression, WMA, MA, Wilder MA, SMA skip zeros, SMMA). No thresholds.

## 54. Vertical Grid (Вертикальная сетка) — RU-only article
URL: https://help.atas.net/ru-RU/support/solutions/articles/72000659582
- Vertical time-based lines splitting the chart into intervals (seconds/minutes/hours/days, period N). Visual utility only.

## 55. Vertical Horizontal Filter (VHF)
URL: https://help.atas.net/ru-RU/support/solutions/articles/72000619282
- Trend vs consolidation: (highest - lowest) over N / sum of absolute bar-to-bar changes over N. Source type: Volume, Ticks, Ask, Bid, Open, High, Low, Close, OHLC avg, HLC avg, HL avg.
- No thresholds (high VHF = trending, low = ranging is implied). Data: OHLCV (DELTA if Ask/Bid source chosen).

## 56. Volatility - Chaikins
URL: https://help.atas.net/ru-RU/support/solutions/articles/72000602497
- Measures the spread between high and low over a time window (Chaikin volatility = % change of EMA of High-Low). Settings: Period. Data: OHLCV.

## 57. Volatility - Historical
URL: https://help.atas.net/ru-RU/support/solutions/articles/72000602266
- Historical volatility computed as standard deviation over a period. Settings: Period, Source. Data: OHLCV.

## 58. Volatility Trend
URL: https://help.atas.net/ru-RU/support/solutions/articles/72000602267
- Uses highest prices over a period plus ATR to estimate short-term trend. Settings: Period, Max dynamic period, Source. No rule. Data: OHLCV.

## 59. Volume Index Average (Volumatic VIDYA)
URL: https://help.atas.net/ru-RU/support/solutions/articles/72000659583
- Adaptive VIDYA moving average with upper/lower bands; shows buyer/seller pressure at each stage of the trend (volume-split text labels implied by "text colour").
- Settings: VIDYA length, VIDYA momentum length, Distance factor (band width); up/down colours; text colour; background fill; Source. Defaults not given.
- No explicit rule (colour = trend direction). Data: OHLCV (volume split may use bar direction; buy/sell volume source not stated).

## 60. Volume Zone Oscillator (VZO)
URL: https://help.atas.net/ru-RU/support/solutions/articles/72000602268
- Ratio of EMA of volume on up-moves to EMA of total volume (signed by price direction), normalised to a % scale; overbought/oversold reading.
- Settings: Period; six level lines: Overbought 1/2/3 and Oversold 1/2/3 (above OB: decline expected; below OS: rise expected). **Level values not given** in the article. Data: OHLCV.

## 61. Volume-based Support & Resistance Zones
URL: https://help.atas.net/ru-RU/support/solutions/articles/72000619397
- Uses volume and wick length at fractal highs/lows to mark significant price levels/zones that may act as reversal or continuation levels. Up to **4 timeframes at once** (each chosen from M1, M5, M10, M15, M30, 1H, 2H, 4H, 6H, Daily, Weekly, Monthly), each with display Zone / Line / Off, its own MA period (volume average used to qualify "high volume"), support/resistance colours, transparency.
- General: extend previous zone to next, extend last zone, timeframe label (left/right), High-Low lines and Open/Close lines (style/width); alerts.
- Exact qualification thresholds (how much above MA volume, wick size) not specified; no entry rule. Data: OHLCV (multi-timeframe).

## 62. Vortex
URL: https://help.atas.net/ru-RU/support/solutions/articles/72000619446
- VI+ and VI- lines from current vs previous High/Low/Close (true-range normalised). Settings: Period. Crossing rule not stated. Data: OHLCV.

## 63. Voss predictive filter
URL: https://help.atas.net/ru-RU/support/solutions/articles/72000602500
- John Ehlers; signals cyclical turning points with negative group delay (gives earlier signals than other indicators, although it cannot actually see the future). Lines: Voss (predictor) and Filt (band-pass filter); zero line.
- Settings: Period (cycle), Delay/Predict (approx. bars to predict ahead), Bandwidth. Implied: Voss crossing Filt = turning point (not stated explicitly). Data: OHLCV.

## 64. VSA - WSD Histogram
URL: https://help.atas.net/ru-RU/support/solutions/articles/72000602501
- Finds divergence between volume and price using tick volume; colour histogram per bar showing High-Low range (white), upper and lower wicks, average volume line, and Buy/Sell/Neutral dots. Can also derive S/R levels from supply/demand values and bar range.
- Settings: Period. Exact dot conditions not given. Data: OHLCV (tick volume).

## 65. VSA Better Volume
URL: https://help.atas.net/ru-RU/support/solutions/articles/72000602502
- Compares current tick volume and bar spread (range) with previous values (Period, Lookback for highest/lowest) and colours volume bars. **Signal colours as described:**
  - Red: high volume + wide-spread bullish bar; appears at the start and end of up-trends and in pullbacks of a bear market.
  - White: high volume + wide-spread bearish bar; at start and end of down-trends and pullbacks in a bull market.
  - Green: high volume + narrow spread ("churn"); usually at the end of a trend when the market maker unloads to retail before a reversal; also on profit-taking mid-trend.
  - Magenta: a group of high-volume bars with both wide and narrow spreads; rare, usually in a pullback.
  - Yellow: low tick volume bars; often at trend end and in corrections.
  - Blue: standard, no signal.
- Thresholds (what is "large" volume / spread) not specified beyond comparison with the lookback. Entry/stop/exit not specified. Data: OHLCV (tick volume = number of trades).

## 66. Watermark
URL: https://help.atas.net/ru-RU/support/solutions/articles/72000602668
- Sample indicator: shows a watermark (instrument, period, custom text) on the chart. Visual only.

## 67. Wavetrend
URL: https://help.atas.net/ru-RU/support/solutions/articles/72000602505
- Oscillator of price changes showing overbought/oversold zones and possible reversal points; BuyDots / SellDots markers, BullLine and BearLine.
- Settings: Smoothing period (channel length), Wave length (average length); level lines SellUp, SellDown, BuyUp, BuyDown. **Level values not given**. Dot condition (line cross) implied, not stated. Data: OHLCV.

## 68. Weighted Average Oscillator
URL: https://help.atas.net/ru-RU/support/solutions/articles/72000602506
- Difference of a short and a long WMA. Settings: Short period, Long period, Source. Data: OHLCV.

## 69. Weis Wave
URL: https://help.atas.net/ru-RU/support/solutions/articles/72000602507
- Sums volume of consecutive candles moving in the same direction to show total volume of each wave before direction changes. Settings: Filter (max filter value; waves under it get the "filter" colour); Up / Down / Filter colours.
- No rule given (classic Wyckoff use: compare wave volumes, effort vs result). Data: OHLCV.

## 70. Welles Wilder Moving Average
URL: https://help.atas.net/ru-RU/support/solutions/articles/72000602508
- Wilder smoothing (previous average adjusted by current price / period); article calls it more effective than traditional approaches (no evidence). Settings: Period, Source. Data: OHLCV.

## 71. Williams %R
URL: https://help.atas.net/ru-RU/support/solutions/articles/72000602308
- **Formula given:** %R = (HighestHigh(n) - Close) / (HighestHigh(n) - LowestLow(n)) (x100). Overbought/oversold and possible reversals; option to show inverted values.
- Settings: Period, Invert. Levels not stated here. Data: OHLCV.

## 72. WMA
URL: https://help.atas.net/ru-RU/support/solutions/articles/72000602622
- Linear weighted MA (more weight to fresh data). Settings: Source, Period; approach alerts. Data: OHLCV.

## 73. Woodies CCI
URL: https://help.atas.net/ru-RU/support/solutions/articles/72000602565
- Modified CCI: **two CCIs with periods 6 (fast, entry CCI) and 14 (slow, trend CCI)**; the fast one is used to anticipate the slow one. Histogram on slow CCI coloured by state (trend up / trend down / no trend / "time bar" where a new trend starts), plus LSMA (positive/negative colour).
- **Levels given:** key levels +-100, +-200 and zero (lines also at +-300). High value = overbought, low = oversold; no hard bounds.
- Settings: LSMA period, Trend period, Trend CCI period, Entry CCI period; lines 300/200/100/-100/-200/-300.
- Woodies patterns (ZLR, trend-line break, etc.) are NOT described. Entry/stop/exit not specified. Data: OHLCV.

## 74. WPR (Williams Percent Range)
URL: https://help.atas.net/ru-RU/support/solutions/articles/72000602249
- Larry Williams; close position within the period high/low range, 0% to -100%.
- **Levels given (as line names):** -20 (upper; above it a decline is expected) and -80 (lower; below it a rise is expected). Settings: Period. Data: OHLCV.

## 75. Z-Score
URL: https://help.atas.net/ru-RU/support/solutions/articles/72000602269
- How many standard deviations price is from its mean: (Source - SMA) / StdDev. Settings: SMA period, StdDev period, Source. No thresholds. Data: OHLCV.

## 76. Zero Lag Exponential Moving Average (ZLEMA)
URL: https://help.atas.net/ru-RU/support/solutions/articles/72000602640
- By John Ehlers and Ric Way; like DEMA/TEMA aims to remove trend-indicator lag. Settings: Period, Source. Data: OHLCV.

## 77. ZigZag pro
URL: https://help.atas.net/ru-RU/support/solutions/articles/72000602632
- Connects swing points where price reverses by at least a required change; for each leg it can print **volume, delta, ticks, number of bars and time** (none / days / exact).
- Settings: Number of days; Calculation type: % relative / absolute price / ticks; Ignore wicks (use open-close body instead of high-low); Required change (threshold, default not given); text size/colour, vertical offset.
- No trading rule; useful to compare effort (volume/delta per leg) between swings. Data: OHLCV for the legs; DELTA (bid/ask volume) for the delta label.

---

## Group summary (g4)
- 77/77 pages read (browser text extraction). None failed.
- Almost all articles are short reference cards; these pages **do not give default parameter values** and almost never give trading rules.
- Explicit rules / numbers found in this group:
  - Repulse: zero-line cross up = buy, down = sell.
  - T3: price crosses rising T3 from below = buy; crosses falling T3 from above = sell.
  - TD Sequential: close compared with close 4 bars earlier; count 9 = high probability of reversal; 13 = higher probability (qualitative, no stats).
  - Squeeze Momentum: black dots = compression, grey after black = release imminent; histogram colour shades give direction/transition.
  - VSA Better Volume: six colour states with described market meaning (red/white/green/magenta/yellow/blue).
  - Unfinished Auction: exact detection condition (extreme price has volume on both sides: one side above the filter, the other > 0).
  - Woodies CCI: CCI 6 and 14; levels +-100, +-200, 0 (lines +-300).
  - WPR: levels -20 / -80.
  - Starc Bands: recommended ATR period 10.
  - Super Trend formula: HL2 +- Multiplier x ATR(Period).
  - Synthetic VIX formula: 100 x (HighestClose(n) - Low) / HighestClose(n).
  - True Range, TEMA, Williams %R formulas.
- Combinations recommended: only built-in ones (Squeeze = Bollinger inside Keltner + momentum; QQE = RSI + ATR-of-RSI bands; Stochastic RSI; Woodies = two CCIs + LSMA; Starc = MA + ATR; Standard Deviation Bands = SMA(H/L) + StdDev). No cross-indicator strategy is recommended.
- Profitability / win-rate claims: **none** with numbers. Only qualitative: TD Sequential "high probability" at 9/13; Voss gives earlier signals than other indicators; Welles Wilder MA "considered more effective"; Relative Volume called a powerful tool.
- Order-flow (footprint) items in this group: Ratio, Stacked Imbalance, Unfinished Auction (need bid/ask volume per price level); Tape patterns (tick trades with aggressor side and ms timestamps); ZigZag pro delta labels, Up/Down Volume Ratio bid/ask mode, Relative Volume delta colouring (need bar delta). Everything else is OHLCV.
- Non-analytic utilities: Properties, Watermark, Trades on chart, Trading Panel, Session Color, Vertical Grid, Rollover Dates, Round Numbers, Study Angle.
