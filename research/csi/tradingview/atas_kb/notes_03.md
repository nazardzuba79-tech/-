# ATAS KB — group g3: Help, classic & technical indicators, part 2 (Double EMA .. Preferred Stochastic)

Source: help.atas.net (ru-RU), read 2026-12-02 via rendered browser (the "Settings" block of each article loads by JavaScript;
a plain HTTP fetch shows only "Loading...", so every page was rendered before reading).
Notes are my own paraphrase. Common boilerplate that every article repeats is omitted:
"Panel" (main chart or separate pane), "Visualization" (line style), "Show description", "Source" (which price/indicator feeds it).

General observation for this whole group: these are reference pages. They describe what the indicator computes and
list its settings. Almost none give trading rules, thresholds, entry/stop/exit, timeframes, combinations or performance claims.
Default numeric values of settings are NOT shown in the articles (only setting names/meanings).

---

## Double Exponential Moving Average (DEMA) — https://help.atas.net/ru-RU/support/solutions/articles/72000602543
- Formula given: DEMA = 2*EMA(x) - EMA(EMA(x)). A less-lagging moving average.
- Settings: Period (bars); Source.
- Signals/rules: none. Data: OHLCV (any price source).

## Double Stochastic — https://help.atas.net/ru-RU/support/solutions/articles/72000602610
- Stochastic computed on top of an already-computed Stochastic. Article claims this removes "many false signals" (no numbers).
- Settings: Period; "EMA period" (the text says it sets an SMA period — wording inconsistent in source).
- Signals/rules: none. Data: OHLCV.

## Double Stochastic - Bressert — https://help.atas.net/ru-RU/support/solutions/articles/72000602377
- Variant of Double Stochastic: an EMA of Double Stochastic values. Said to be used to spot potential trend reversals and
  generate buy/sell signals, but no rule (levels, crossings) is given.
- Settings: Period; MA period; Smoothing (EMA period).
- Data: OHLCV.

## DT Oscillator — https://help.atas.net/ru-RU/support/solutions/articles/72000602379
- Stochastic applied to RSI instead of price (a Stochastic RSI), then two SMA smoothings (two lines: MA and smoothed MA).
- Settings: RSI period; Stochastic period; SMA period 1; SMA period 2; Source.
- Signals: none. Data: OHLCV.

## DX indicator (Directional Movement Index) — https://help.atas.net/ru-RU/support/solutions/articles/72000606735
- Measures trend strength by comparing positive vs negative directional movement. Plots DX, DI+ and DI-.
- Settings: Period.
- Signals: none given. Data: OHLC.

## Dynamic Momentum Index (DMI, Chande) — https://help.atas.net/ru-RU/support/solutions/articles/72000602261
- RSI whose period changes dynamically with volatility; volatility estimated with standard deviation and an SMA.
- Settings: RSI Period, Minimum period, Maximum period; StdDev period; SMA period; Source.
- Signals: none. Data: OHLC.

## Elder Ray — https://help.atas.net/ru-RU/support/solutions/articles/72000602580
- By Alexander Elder. Bull power = High minus the average (moving average) price, Bear power = Low minus the average.
  Described as a combination of a trend-following MA and two oscillators.
- Settings: Period; colours for bull and bear histograms.
- Signals: none given (no divergence rule etc. in the article). Data: OHLC.

## EMA — https://help.atas.net/ru-RU/support/solutions/articles/72000602641
- Exponential MA, reacts faster than other MAs. Used to judge trend direction/dynamics; "often used as dynamic support/resistance".
- Settings: Period; colour by direction (bull/bear colours); approach alert: enable, repeat within bar, distance in ticks
  from price to the line for the alert, sound (WAV), alert colours; Source.
- Signals: only a proximity alert (price within N ticks of the EMA). No trading rule. Data: OHLC.

## Ergodic — https://help.atas.net/ru-RU/support/solutions/articles/72000602382
- Price changes and their absolute values are double-smoothed with short and long EMAs -> True Strength Index (TSI);
  a signal MA is built; Ergodic = TSI - signal line. Said to help find trend change points.
- Settings: Short period; Long period; Signal period; Source.
- Signals: none specified. Data: OHLC.

## External Chart — https://help.atas.net/ru-RU/support/solutions/articles/72000602383
- Overlays higher-timeframe candles (bars of M1, M5, M10, M15, M30, H1, H2, H4, H6, D, W, Month) on the current chart.
- Settings: number of days; grid on/off and colour; draw as candles; bull/bear colours and fills; border width/style;
  fill; draw above chart; external period.
- Tool for multi-timeframe view; no rules. Data: OHLC.

## Fair Value Gap — https://help.atas.net/ru-RU/support/solutions/articles/72000618795
- Finds FVGs on current and one higher timeframe. Definition: 3-bar window; bullish gap when the high of the leftmost bar
  is below the low of the rightmost bar; bearish when the low of the leftmost bar is above the high of the rightmost bar.
- Settings: higher timeframe (M1..Monthly); show mid-line ("midpoint touch"); hide old gaps; transparency;
  separate show/colours for current and higher TF; mid-line width/colour; label size/colour/offsets.
- No entry/exit rule is given (no "trade the retest" instructions). Data: OHLC.

## Fisher Transform — https://help.atas.net/ru-RU/support/solutions/articles/72000602385
- Converts prices into a Gaussian-like distribution so extremes stand out; said to help find reversal points,
  show trend and isolate price waves. Two lines: Fisher and Trigger (signal).
- Settings: Period. No thresholds/crossing rules given. Data: OHLC (typically H/L).

## Force Index — https://help.atas.net/ru-RU/support/solutions/articles/72000602387
- (Close - previous Close) * current bar volume, smoothed by EMA. Measures pressure of buyers vs sellers.
- Settings: EMA period. Data: OHLCV.

## Fractals — https://help.atas.net/ru-RU/support/solutions/articles/72000602388
- Local extremes on a 5-candle model: up fractal = centre bar has the highest high with lower highs on both sides;
  down fractal = centre bar has the lowest low with higher lows on both sides.
- Settings: Period = number of bars on each side of the centre bar (5-bar model = 2 per side); "count equal High/Low";
  lines on/off with high/low line style; display mode (High / Low / Any / None).
- No trading rule. Data: OHLC.

## Full Contract Value — https://help.atas.net/ru-RU/support/solutions/articles/72000602389
- Shows the full monetary value of the contract (price times tick value), with optional custom tick size in instrument currency.
- Settings: tick size; custom tick size. Utility only. Data: price + contract spec.

## Gaps — https://help.atas.net/ru-RU/support/solutions/articles/72000618858
- Marks price gaps between neighbouring bars.
- Settings: partial close of gap (yes/no); minimum deviation from the average candle size to count as a gap;
  limit/maximum length of the gap box; hide gaps; colours; border; transparency; label; alerts (sound).
- No numeric defaults or trading rule. Data: OHLC.

## Greatest Swing Value — https://help.atas.net/ru-RU/support/solutions/articles/72000602635
- Based on Larry Williams' GSV concept ("Long-Term Secrets to Short-Term Trading") but computed differently, using a bar's extremes.
  Produces a channel (buy line above, sell line below) inside which price may move.
- Settings: Period; Multiplier.
- No entry rule given (in Williams' original, entries are open +/- GSV, but the article does not say so). Data: OHLC.

## Guppy Multiple Moving Average (GMMA) — https://help.atas.net/ru-RU/support/solutions/articles/72000602390
- 6 short and 6 long EMAs to judge trend strength and duration.
- Settings: 12 EMA periods (6 short, 6 long), colours for short and long groups. Period values not shown.
- No rules. Data: OHLC.

## Heiken Ashi — https://help.atas.net/ru-RU/support/solutions/articles/72000602391
- Candle representation based on averaged prices of the previous period.
- Settings: number of days to compute. Data: OHLC.

## Heikin-Ashi Smoothed — https://help.atas.net/ru-RU/support/solutions/articles/72000602392
- Heiken Ashi values additionally smoothed: WMA(SMMA(x)).
- Settings: SMMA period; WMA period; show bars. Data: OHLC.

## Herrick Payoff Index — https://help.atas.net/ru-RU/support/solutions/articles/72000602286
- By John Herrick. Measures money flow in/out of a futures market from price change, OPEN INTEREST and volume.
- Settings: Divider (scales the value); Smoothing (multiplier); colours for positive/negative.
- No rules. Data: OHLCV + open interest.

## Highest — https://help.atas.net/ru-RU/support/solutions/articles/72000602627
- Highest value of the source over N bars. Settings: Source; Period. Data: OHLC.

## Highest High/Lowest Low Over N Bars — https://help.atas.net/ru-RU/support/solutions/articles/72000602244
- Plots max high and min low of last N bars (Donchian-like). Settings: Period. Data: OHLC.

## Historical Volatility Ratio (HVR) — https://help.atas.net/ru-RU/support/solutions/articles/72000602393
- Ratio of short-term to long-term volatility of log returns of Close (std dev). Rising ratio = short-term vol rising vs long-term,
  "may indicate a possible change in trend dynamics" (no threshold).
- Settings: Short period; Long period. Data: OHLC.

## HRanges — https://help.atas.net/ru-RU/support/solutions/articles/72000602573
- Builds price ranges from 5-candle local extremes. On formation a range is "flat"; after a breakout it becomes bullish or bearish
  depending on the breakout direction. Filters: maximum-volume filter (ranges whose max volume exceeds the value are ignored /
  hidden) and a bar-count filter. Also marks the max-volume element.
- Settings: days to compute; volume filter value + hide; bar-count filter + hide; colours (breakout up, breakout down, flat, max volume); width.
- No trade rule (no entry on breakout specified). Data: OHLCV (volume filter); "max volume" may refer to per-bar volume.

## Hull Moving Average (HMA) — https://help.atas.net/ru-RU/support/solutions/articles/72000602550
- Alan Hull, 2005; built from weighted MAs to cut lag and noise.
- Settings: Period; colour by direction. Data: OHLC.

## Hurst Exponent — https://help.atas.net/ru-RU/support/solutions/articles/72000602551
- Estimates long memory of a series (autocorrelation decay): tendency to mean-revert vs persist in a direction.
- Settings: Period as power of 2 — options 32, 64, 128; Source.
- No thresholds (e.g. >0.5 trending) given in article. Data: OHLC.

## Ichimoku Kinko Hyo — https://help.atas.net/ru-RU/support/solutions/articles/72000602553
- Classic Ichimoku: support/resistance, trend, momentum and "trading signals" — but the article gives no signal rules.
- Settings: days to compute; Tenkan-sen period; Kijun-sen period; Senkou Span B period; Displacement (shift in bars);
  lines Conversion, Base, Lagging Span, Lead1, Lead2; up/down cloud fill. Defaults not stated. Data: OHLC.

## Inertia — https://help.atas.net/ru-RU/support/solutions/articles/72000602555
- MA alternative estimating expected price move from buyer/seller balance; built from Linear Regression of Relative Vigor Index.
- Settings: RVI period; Linear regression period. Data: OHLC.

## Inertia V2 — https://help.atas.net/ru-RU/support/solutions/articles/72000602405
- As Inertia but adds Standard Deviation into the calculation.
- Settings: RVI period; Linear regression period; StdDev period. Data: OHLC.

## Initial Balance — https://help.atas.net/ru-RU/support/solutions/articles/72000602294
- Takes the high-low range of the first part of the session (period in minutes or bars, default or custom session start/end)
  and draws IBH, IBL, IBM (mid), session Mid, plus extension levels IBH x1/x2/x3 and IBL x1/x2/x3 (multipliers 1, 2, 3 of the IB range;
  multiplier values configurable, defaults not shown) with coloured background zones between them.
- Claim (qualitative, no numbers): if IB is NARROW compared with the previous day, expect a breakout of the zone;
  if IB is WIDE, price will likely rotate inside it.
- Settings: days; show opening range, border/fill; custom session on/off, start/end time; period; period type (minutes/bars);
  multiplier 1/2/3; text labels; zone colours.
- Setup derived: "narrow IB vs previous day -> breakout expected" — direction, entry, stop, exit, how narrow: not specified.
- Data: OHLC (intraday).

## Inside Bar — https://help.atas.net/ru-RU/support/solutions/articles/72000602245
- Highlights series of bars whose bodies stay within the high-low of the first (mother) bar of the series.
- Tolerance group: mode (ticks / absolute price / percent), value; candle zone used for the mother bar (High-Low or body).
- No trading rule (breakout direction etc. not specified). Data: OHLC.

## Inverse Fisher Transform — https://help.atas.net/ru-RU/support/solutions/articles/72000602407
- Inverse of Fisher Transform; output bounded -1..+1, suitable as oscillator.
- Settings: High-Low period; WMA period; SMA period (signal); Source. No thresholds. Data: OHLC.

## Inverse Fisher Transform with RSI — https://help.atas.net/ru-RU/support/solutions/articles/72000602408
- Inverse Fisher applied to RSI values.
- Settings: RSI period; WMA period; Source. Data: OHLC.

## Kaufman Adaptive Moving Average (KAMA) — https://help.atas.net/ru-RU/support/solutions/articles/72000602525
- EMA whose smoothing constant adapts with market efficiency/volatility.
- Settings: Efficiency ratio period; short (fast) period; long (slow) period. Data: OHLC.

## KD - Fast — https://help.atas.net/ru-RU/support/solutions/articles/72000602411
- Fast Stochastic (George Lane): close position within N-bar high-low range; lines %K and %D.
- Settings: %K period; %D period. No overbought/oversold levels given. Data: OHLC.

## KD - Slow — https://help.atas.net/ru-RU/support/solutions/articles/72000602412
- Slow Stochastic: %K = %D of KD-Fast; %D = smoothed %K.
- Settings: KD-Fast %K and %D periods; KD-Slow %D period. Data: OHLC.

## KDJ — https://help.atas.net/ru-RU/support/solutions/articles/72000602287
- 3 lines (fast, medium, slow) derived from KD-Slow. One of the few explicit signal rules in this group:
  BUY when lines are ordered red > blue > green after crossing; SELL when red < blue < green.
  "The further apart the lines, the stronger the signal." (Line identities: red/blue/green = presumably J/K/D, article only names colours.)
- Settings: %K, %D (fast); %D (slow).
- Entry = at the crossing/ordering; stop, exit, timeframe, threshold: not specified. Data: OHLC.

## Keltner Channel — https://help.atas.net/ru-RU/support/solutions/articles/72000602574
- Chester Keltner, 1960 (MetaTrader variant). Middle = 10-day SMA of typical price (H+L+C)/3 (as described in the article's
  classic definition); bands = middle +/- moving average of the range (H-L); settings mention a multiplier applied to ATR.
- Settings: SMA period; deviation coefficient (ATR multiplier); days; proximity alerts for upper/middle/lower line (ticks distance, sound).
- No trading rule. Data: OHLC.

## Kurtosis — https://help.atas.net/ru-RU/support/solutions/articles/72000602556
- Presented as market-sentiment indicator: Kurtosis, Fast Kurtosis, Fast/Slow Kurtosis; two curves; positive = peaked distribution,
  negative = flat. Settings: Period; Source. No rules. Data: OHLC.

## Linear Regression — https://help.atas.net/ru-RU/support/solutions/articles/72000602415
- Least-squares line through last N prices -> direction and strength of trend; helps with reversal points.
- Article explicitly says it should be used together with other tools (no specific combination named).
- Settings: Source; Period. Data: OHLC.

## Linear Regression Channel — https://help.atas.net/ru-RU/support/solutions/articles/72000618910
- Channel around the regression line with width = chosen deviation; trend direction/strength.
- Settings: price type (O, H, L, C, HL/2, HLC/3, OHLC/4, HLCC/4); Period; Deviation; extend lines; show Fibonacci lines;
  show broken channel (and its colour); colours; widths; text.
- No rule (but has a "broken channel" display — a break of the channel is visualised; no trade rule attached). Data: OHLC.

## Linear Regression Slope — https://help.atas.net/ru-RU/support/solutions/articles/72000602416
- Slope component of the regression line = speed of price change per bar. Settings: Period; Source. Data: OHLC.

## Long/Short Ratio (Соотношение лонг/шорт) — https://help.atas.net/ru-RU/support/solutions/articles/72000660312
- Crypto only: share of accounts/positions that are long vs short (exchange-provided metric).
- Plots Long Account %, Short Account %, and Ratio (>1 longs dominate, <1 shorts dominate). Period/timeframe of aggregation.
- Interpretation (qualitative): many more longs -> market may be crowded with longs; shorts dominating -> higher risk of
  a short squeeze or stronger bearish sentiment.
- Explicit combination advice: do NOT use alone; combine with price action, volume, liquidations and Open Interest.
- No numeric thresholds, no entry/stop. Data: exchange long/short account ratio (a derivatives-positioning feed, like OI/funding; category "other").

## Lowest — https://help.atas.net/ru-RU/support/solutions/articles/72000602417
- Minimum of the source over N bars. Settings: Source; Period. Data: OHLC.

## MACD — https://help.atas.net/ru-RU/support/solutions/articles/72000602418
- Both oscillator and composite MA (difference of two MAs). Two analysis modes: line MACD (trend) and histogram MACD (oscillator).
  ATAS implementation plots MACD line, signal and the difference histogram.
- Settings: long period; short period; signal period; Source. Defaults not given. No signals. Data: OHLC.

## MACD - Volume Weighted (VW-MACD) — https://help.atas.net/ru-RU/support/solutions/articles/72000602231
- Buff Dormeier ("Investing with Volume Analysis"). MACD where both EMAs are replaced by volume-weighted MAs; signal line stays EMA.
  Claim: using volume makes it "more sensitive and reliable" than classic MACD (no figures).
- Settings: Period (signal); short; long; Source. Data: OHLCV.

## MACD Bollinger Bands - Standard — https://help.atas.net/ru-RU/support/solutions/articles/72000602295
- MACD plus Bollinger Bands computed on the MACD values (upper/lower band around MACD). Built-in combination MACD + BB.
- Settings: Period (BB/signal); short; long; StdDev; Source. No rule (e.g. MACD leaving band) given. Data: OHLC.

## MACD Bollinger Bands - Improved — https://help.atas.net/ru-RU/support/solutions/articles/72000602628
- Same idea, Bollinger values with less lag than the Standard version. Same settings. Data: OHLC.

## MACD Leader — https://help.atas.net/ru-RU/support/solutions/articles/72000602419
- Standard MACD plus a "Leader" line built with the zero-lag trick (add back the price-minus-MA difference into the MA),
  giving a leading signal for MACD. Settings: Period; short; long; Source. No rule. Data: OHLC.

## Margin Zones — https://help.atas.net/ru-RU/support/solutions/articles/72000602421
- Futures "margin zones": distance in ticks = exchange margin / tick value. Worked example from the article: 6E (Euro FX futures),
  margin 2300 USD, tick value 6.25 USD -> 368 ticks from the start price; zone height = 10% of that distance (about 36 ticks).
- Settings: margin; tick value; zone length (days); custom start price (else automatic); direction up/down;
  zones at 25%, 50%, 75%, 100%, 150%, 200% and base level (each toggle + colour).
- No trade rule attached (no "fade at 100% zone" instruction). Data: OHLC + contract spec (margin, tick value).

## Market Facilitation Index (Bill Williams MFI) — https://help.atas.net/ru-RU/support/solutions/articles/72000602423
- (High - Low) / Volume: price response per unit of volume. Settings: Multiplier. No rules (colour quadrants not described). Data: OHLCV.

## MBO Dom — https://help.atas.net/ru-RU/support/solutions/articles/72000633231
- Market-By-Order book: each individual limit order in the queue at every price (bid/ask), its size, time, id, priority.
  Only via Rithmic connection (dxFeed promised later); aggregated quotes must be OFF. Adaptive: compressed = density book,
  expanded = per-order detail. Queue priority right-to-left (orders nearest the price scale fill first). Per price: total volume
  and total order count. Ctrl+hover shows per-order Price/Volume/Time/Id/Priority.
- Settings: bid/ask/text colours; colour filter (highlight orders above size); volume filter (hide orders below size);
  show total volume / order count; highlight thresholds for total count and total volume.
- No trading rule. Data: order book with MBO (order-level) feed - not available for typical crypto feeds.

## McClellan Oscillator — https://help.atas.net/ru-RU/support/solutions/articles/72000602558
- Market-breadth oscillator (advancing vs declining issues), difference of short and long MAs. In ATAS it takes a Source series.
- Settings: short; long; Source. No rules. Data: breadth data (or whatever series is chosen as source).

## McClellan Summation Index — https://help.atas.net/ru-RU/support/solutions/articles/72000602427
- Cumulative sum of the McClellan Oscillator.
- Rule given: move ABOVE zero = bullish signal; move BELOW zero = bearish signal. No entry/stop/exit/timeframe.
- Settings: Source only. Data: breadth series / source series.

## Mean Deviation — https://help.atas.net/ru-RU/support/solutions/articles/72000602428
- Average deviation of price from its SMA over N bars. Settings: Period; Source. Data: OHLC.

## Momentum — https://help.atas.net/ru-RU/support/solutions/articles/72000602429
- Speed of price change; for strength of move and potential reversals.
- Settings: Source; Period; optional SMA of momentum + its period. No rules. Data: OHLC.

## Momentum Trend — https://help.atas.net/ru-RU/support/solutions/articles/72000602636
- Colours whether Momentum rose or fell vs previous bar (up/down). Settings: Period; Source. Data: OHLC.

## Money Flow Index — https://help.atas.net/ru-RU/support/solutions/articles/72000602430
- Volume-based: compares positive vs negative money flow to show intensity of money in/out.
- Settings: Period; colours for strong positive, weak negative, "fake" (weak positive), strong negative series;
  overbought line (above it a decline is expected) and oversold line (below it a rise is expected) - level VALUES not given.
- Rule: above overbought -> expect fall; below oversold -> expect rise. Levels, entry, stop: not specified. Data: OHLCV.

## Moving Average — https://help.atas.net/ru-RU/support/solutions/articles/72000618959
- One indicator with selectable MA type: Bill Williams MA, DEMA, EMA, MA, SMMA, SMA skip-zeros, TEMA, 3-point MA, WMA,
  Wilder MA, ZLEMA. Settings: Period; type; direction colouring; proximity alerts (ticks). Data: OHLC.

## Moving Average Difference — https://help.atas.net/ru-RU/support/solutions/articles/72000602289
- dSMA = SMA1 - SMA2 (two periods), coloured positive/negative. Settings: SMA1, SMA2 periods; Source. Data: OHLC.

## Moving Average Envelope — https://help.atas.net/ru-RU/support/solutions/articles/72000602431
- MA with bands shifted above/below by a fixed value or percent. Usage given: trend-following tool; and, when no trend,
  bands mark overbought / oversold.
- Settings: Period; mode (fixed / percent); value; Source. No numbers. Data: OHLC.

## Moving Average of Oscillator (OsMA) — https://help.atas.net/ru-RU/support/solutions/articles/72000602432
- MACD line minus its signal line, as histogram. Described as leading (signals earlier), used to confirm reversals/corrections;
  histogram shows overbought/oversold.
- Combination stated: being of the same nature as MACD, using it TOGETHER with MACD is said to give a stronger effect.
- Settings: short; long; signal; Source. No numeric rule. Data: OHLC.

## Moving Median — https://help.atas.net/ru-RU/support/solutions/articles/72000602433
- Like SMA but the median of the window. Settings: Period; Source. Data: OHLC.

## Murrey Math — https://help.atas.net/ru-RU/support/solutions/articles/72000602435
- T.H. Murrey, based on Gann: levels 0/8..8/8 (plus -3/8..-1/8 and +1/8..+3/8). Some levels act as support/resistance, others attract price
  (article does not say which).
- Settings: days; ignore wicks (use open-close instead of high-low); block size 4/8/16/32/64/128/256/512; block multiplier 1.0/1.5/2.0.
- No trading rule. Data: OHLC.

## Mutual Fund Bars — https://help.atas.net/ru-RU/support/solutions/articles/72000619006
- Candle format built from the previous close and the current close (for OHLC and direction). Data: close prices.

## OBV — https://help.atas.net/ru-RU/support/solutions/articles/72000602436
- On Balance Volume: add bar volume if close > previous close, subtract if lower; cumulative.
- Settings: show abbreviated values; optional Period. No rules. Data: OHLCV.

## OHLC Plus — https://help.atas.net/ru-RU/support/solutions/articles/72000661101
- Reference levels for Current/Previous Day, Current/Previous Week, Current/Previous Month and Contract:
  Open, High, Low, Close, Equilibrium (mid of H-L), POC, VWAP, VAH, VAL.
- Uses ATAS profile data for the predefined period (Previous Day = profile of previous day, not the visible chart range).
- Per-level settings: enabled (default off except Current Day Open and Previous Day POC, ON by default), colour,
  show price (on), line None/Till Bar/Full Width (default Till Bar), width (1; 2 for POC and VWAP), style, label None/Bar/Left/Right (default Bar).
  Hotkey Q toggles all levels.
- Purpose: compare current price with key historical levels. No trade rule. Data: OHLC for O/H/L/C; POC/VAH/VAL need per-price volume profile; VWAP needs volume.

## Open Line — https://help.atas.net/ru-RU/support/solutions/articles/72000602440
- Line at the session open price. Settings: days; custom session start; label text/size/offset; line style; extend until touched;
  extend last. Data: OHLC (intraday).

## Order Block — https://help.atas.net/ru-RU/support/solutions/articles/72000641186
- Zones around reversal candles: bullish block bounded by the LAST DOWN candle, bearish block by the LAST UP candle;
  the reversal candle may have the extreme high/low of the period or the candle before it may.
- Settings: Period (lookback for the extreme); ignore wicks (body only); transparency; number of last bullish/bearish blocks shown;
  colours incl. separate colour for "broken" blocks; optional POC level inside the block (colour, width, style).
- No entry/stop rule given. Data: OHLC; the optional POC line needs per-price volume (cluster data).

## Outside Bar — https://help.atas.net/ru-RU/support/solutions/articles/72000602280
- Bar whose high > previous high AND low < previous low; said to indicate a potential trend change or significant move.
- Settings: count equal High/Low. No direction/entry rule. Recommends reading Inside Bar. Data: OHLC.

## Parabolic SAR — https://help.atas.net/ru-RU/support/solutions/articles/72000602442
- Stop-and-reverse dots: below price in uptrend, above in downtrend, accelerating by AF.
- Settings: initial acceleration, acceleration step, max acceleration (values not given). No explicit rule. Data: OHLC.

## Percentage Price Oscillator (PPO) — https://help.atas.net/ru-RU/support/solutions/articles/72000602445
- (FastEMA - SlowEMA)/SlowEMA. Claimed vs MACD: shows price/oscillator divergences and extremes more precisely,
  more dynamic. No numeric rule. Settings: short; long; Source. Data: OHLC.

## Pivots — https://help.atas.net/ru-RU/support/solutions/articles/72000602446
- Pivot point PP, S1-S3, R1-R3 and mid-points M1-M4 from previous period H/L/C.
- Settings: third-level formula (PP +/- 2(H-L) or H/L + 2(PP - L/H)); number of periods shown; pivot range (M1..Monthly);
  custom session (start/end; note: indicator can load volume data for at most 5 days); labels.
- No trading rule. Data: OHLC.

## Polarized Fractal Efficiency (PFE) — https://help.atas.net/ru-RU/support/solutions/articles/72000602281
- Efficiency of price movement, range -100..+100. >0 = uptrend, <0 = downtrend.
- Rule given (contrarian): open LONG when PFE < -50; open SHORT when PFE > +50. Stop, exit, timeframe: not specified.
- Settings: Period; Smoothing (EMA period); Source. Data: OHLC.

## Positive/Negative Volume Index (PVI/NVI) — https://help.atas.net/ru-RU/support/solutions/articles/72000602304
- Accumulate price changes only on bars where volume rose (PVI) or fell (NVI) vs previous bar.
- Settings: type (positive/negative); custom start price; Source. No rules. Data: OHLCV.

## Preferred Stochastic - DiNapoli — https://help.atas.net/ru-RU/support/solutions/articles/72000602575
- Stochastic with EMA-based smoothing (DiNapoli). Fast and slow lines.
- Settings: %K and %D (fast), %D (slow). Default values NOT stated. No rules. Data: OHLC.

---

## Summary for group g3
- Pages read: 77 of 77 (all rendered; none failed).
- Explicit trading rules in this group (only these):
  1. KDJ: buy when red > blue > green after crossing; sell when reversed; wider separation = stronger.
  2. Polarized Fractal Efficiency: long when < -50, short when > +50 (contrarian).
  3. McClellan Summation Index: move above 0 bullish, below 0 bearish.
  4. Money Flow Index: above overbought line -> expect decline; below oversold -> expect rise (levels not given).
  5. Initial Balance: narrow IB vs previous day -> expect breakout; wide IB -> expect rotation inside.
  6. Moving Average Envelope: bands = overbought/oversold when no trend.
- Combinations recommended: OsMA together with MACD; Long/Short Ratio with price action + volume + liquidations + Open Interest;
  Linear Regression "with other tools" (unnamed). Built-in combos: MACD + Bollinger Bands, DT Oscillator (Stoch of RSI),
  Inverse Fisher of RSI, Inertia (LinReg of RVI), Elder Ray (MA + bull/bear power).
- Profitability / win-rate claims: none with numbers. Qualitative only: Double Stochastic "removes many false signals";
  VW-MACD "more sensitive and reliable" than MACD; PPO more precise on extremes/divergences than MACD; OsMA "leading".
- Non-OHLCV data needs: Herrick Payoff Index (open interest); Long/Short Ratio (exchange long/short account data, crypto);
  MBO Dom (order-level order book, Rithmic only); OHLC Plus POC/VAH/VAL and Order Block POC (per-price volume profile).

