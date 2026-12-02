# ATAS KB — group g2: Classic & technical indicators, part 1 (1 Divided by Price .. Donchian channel)

Source: help.atas.net knowledge base (ru-RU pages unless noted), read 2026-12-02 through the built-in browser.
Notes are paraphrased; no article text is copied. Most of these pages are short reference cards:
one-paragraph description + settings table. Nearly all of them share the same boilerplate
"Drawing" block (Panel = main chart or separate pane; series visual style: line / histogram / dots / arrows /
hidden; colour; width; line style; show current value; autoscale; draw above price; ignored by alerts) and
"Source" (which price or other indicator feeds the calculation). That boilerplate is NOT repeated below.

Legend for data needs: OHLCV = candles + total volume; DELTA = aggressive buy/sell (bid/ask) volume per bar;
OI = open interest; COT = CFTC Commitments of Traders weekly reports; LIQ = crypto liquidation feed.

General observation: in this group ATAS gives almost no trading rules, no entry/stop/exit, and no
profitability or win-rate numbers. The only rule-like content: A/D divergence, Demand Index six rules (Sibbet),
CCI +/-100 lines, COT Index 80%/20% lines, Bionic Candle's claims. Defaults are generally NOT printed
(settings tables list names + descriptions only).

---

## 1 Divided by Price — https://help.atas.net/ru-RU/support/solutions/articles/72000602309
- Inverse chart: each candle value = 1 / price. Settings: only show-description and candle visual settings.
- Use: view a quote inverted (e.g. EURUSD -> USDEUR). Data: OHLCV.

## AC DC Histogram — https://help.atas.net/ru-RU/support/solutions/articles/72000602293
- Oscillator built from the difference of two moving averages, further smoothed by extra MAs; detects changes of
  price momentum (Williams AO/AC-style). Four SMA periods (MA period 1..4), positive/negative colours.
- No signal rules, no defaults given. Data: OHLCV.

## Account Info Display — https://help.atas.net/ru-RU/support/solutions/articles/72000648751
- Description and settings are injected dynamically from docs.atas.net; both ru and en versions stayed at
  "Loading..." (the remote snippet returned an error). Only a screenshot is present. Content NOT available.
- By name: shows trading-account info on the chart (utility). Data: broker account connection.

## Accumulation / Distribution - Williams — https://help.atas.net/ru-RU/support/solutions/articles/72000602568
- Williams' A/D: cumulative sum of up- and down- price moves, meant to show accumulation vs distribution and
  help spot trends and possible reversal points. No parameters besides display. No rules. Data: OHLC (Williams
  version is price-only; article does not mention volume).

## Accumulation / Distribution Flow (ADF) — https://help.atas.net/ru-RU/support/solutions/articles/72000602569
- Extended A/D: real-time accumulation/distribution flow smoothed with an SMA; uses price + volume to judge whether
  the asset is accumulated (up) or distributed (down).
- Settings: SMA period; "use previous candle close" (whether the previous close enters the calc). Data: OHLCV.

## Accumulation/Distribution (A/D) — https://help.atas.net/ru-RU/support/solutions/articles/72000606733
- Cumulative volume-price tool. Each bar adds/subtracts a share of bar volume depending on where the close sits
  inside the range: close near high -> larger add, close near low -> larger subtract; close exactly mid -> no change.
- Formula given (Chaikin CLV form): AD(i) = ((C-L) - (H-C)) * V / (H-L) + AD(i-1).
- Rule stated: price rising while A/D falls = volume does not support the rise, price likely to fall
  (bearish divergence). Mirror case implied, not stated. No timeframe/thresholds. Data: OHLCV.

## AD indicator (EN) — https://help.atas.net/en/support/solutions/articles/72000659578
- Page body contains only a chart screenshot (price chart + red histogram pane at the bottom). No text at all,
  retried once in the browser. Nothing to extract.

## Adaptive Binary Wave (ABW MA) — https://help.atas.net/ru-RU/support/solutions/articles/72000602535
- Emits +1 / -1 / 0 using AMA (Kaufman adaptive MA) and StdDev: +1/-1 when current AMA exceeds its previous value
  by a given percent (up/down deviation), otherwise 0.
- Settings: Period, Short period (sensitivity to short swings), Long period, Percent threshold. No defaults. Data: OHLCV.

## Adaptive Moving Average (AMA) — https://help.atas.net/ru-RU/support/solutions/articles/72000602310
- Kaufman-style MA whose smoothing adapts to market activity. Settings: Period, fast smoothing constant, slow
  smoothing constant, source. No rules. Data: OHLCV (any price source).

## Adaptive RSI Moving Average — https://help.atas.net/ru-RU/support/solutions/articles/72000602311
- MA whose adaptivity is driven by RSI; optional smoothing of input and of RSI. Settings: RSI period, RSI smoothing,
  value smoothing, scale. Data: OHLCV.

## ADR (Average Daily Range) — https://help.atas.net/ru-RU/support/solutions/articles/72000602312
- Average high-low range of the last N days, projected onto the current day.
- Settings: Period (days), calculation mode: from session open / from session low / from session high (i.e. where the
  ADR band is anchored), font size, line style. No rules. Data: OHLCV (daily).

## ADX — https://help.atas.net/ru-RU/support/solutions/articles/72000602313
- Trend-strength index: DX smoothed by WMA (ATAS states WMA). Rising ADX = trend strengthening, falling = weakening.
  Also plots DI+ (upward pressure) and DI- (downward pressure).
- Settings: Period, smoothing. No threshold numbers (no "ADX>25" etc.). Data: OHLCV.

## ADXR — https://help.atas.net/ru-RU/support/solutions/articles/72000602314
- ADX averaged over a period to reduce short-term noise in trend-strength reading. Settings: Period, ADX period. Data: OHLCV.

## Aggregated Liquidations — https://help.atas.net/ru-RU/support/solutions/articles/72000660311
- Crypto-only. Histogram of liquidation volume, longs and shorts as separate series (longs green, shorts red and
  drawn in the opposite direction).
- Type: Local (current instrument/market), Symbol Global (this symbol aggregated across available data),
  Global (aggregate over the available data group). Filter: min / max liquidation size (max 0 = no cap).
- Use stated: find zones of forced position closing; useful for impulse moves, high-volatility zones, and possible
  price reactions after mass liquidations. No concrete rule. Non-crypto instruments show an "unsupported" message.
- Data: LIQ (liquidation feed) — "other".

## Alligator — https://help.atas.net/ru-RU/support/solutions/articles/72000602579
- Bill Williams: three smoothed MAs of the median price, periods 13 / 8 / 5 shifted forward by 8 / 5 / 3 bars
  (Jaw / Teeth / Lips). Settings: period + shift for each line, source.
- No trading rules in the article. Data: OHLCV.

## Arms Ease of Movement (EMV) — https://help.atas.net/ru-RU/support/solutions/articles/72000602315
- Relates price change to volume: how "easily" price moves. Settings: MA type (EMA, linear regression, WMA, SMA,
  smoothed MA), Period. No rules. Data: OHLCV.

## Aroon Indicator — https://help.atas.net/ru-RU/support/solutions/articles/72000602316
- Aroon Up / Down: % of the lookback elapsed since the last high / low. Value near 100 = stronger trend; Aroon Down
  can flag possible reversals or confirm trend strength. Setting: Period. No numeric crossover rule. Data: OHLCV.

## Aroon Oscillator — https://help.atas.net/ru-RU/support/solutions/articles/72000602317
- Aroon Up minus Aroon Down. >0 = uptrend, <0 = downtrend; closer to +100 / -100 = stronger. Setting: Period. Data: OHLCV.

## ATR — https://help.atas.net/ru-RU/support/solutions/articles/72000602536
- Average True Range: volatility over a period. Settings: Period, Multiplier (scales ATR to a "tolerance level").
  Data: OHLCV.

## ATR Normalized — https://help.atas.net/ru-RU/support/solutions/articles/72000602633
- ATR as % of current price, to compare volatility across assets/periods. Setting: Period. Data: OHLCV.

## Average Candle Range (ACR) — https://help.atas.net/ru-RU/support/solutions/articles/72000602323
- Average candle range from session start up to the current candle, shown as histogram of its change.
- Setting: ignore wicks (use open-close body instead of high-low). Data: OHLCV (session-aware).

## Average Delta — https://help.atas.net/ru-RU/support/solutions/articles/72000618456
- Smoothed bar delta via SMA or EMA of chosen period; positive/negative colours. Data: DELTA.

## Average Price for Bar — https://help.atas.net/ru-RU/support/solutions/articles/72000602324
- Per-bar average price; modes (H+L)/2, (H+L+C)/3, (O+H+L+C)/4, (H+L+2C)/4. Data: OHLCV.

## Awesome Oscillator — https://help.atas.net/ru-RU/support/solutions/articles/72000602325
- Bill Williams AO = SMA(34) minus SMA(5) as stated by ATAS (classic AO is 5 minus 34 of median price; article
  wording reverses it). Measures strength of market move; used to confirm trends or warn of reversals.
- Settings: long period, short period; colours positive/negative/neutral. No signal rules (no saucer/twin peaks).
  Data: OHLCV.

## Background Picture — https://help.atas.net/ru-RU/support/solutions/articles/72000602528
- Utility: shows an image file (bmp/gif/jpg/png/tiff) behind or over the chart; position, scale, transparency,
  x/y offsets. Not analytic.

## Bands/Envelope — https://help.atas.net/ru-RU/support/solutions/articles/72000602522
- Two-line channel around a middle MA, like Bollinger but with a manually set distance instead of StdDev.
- Mode: percent / price change / number of ticks; Range = offset size; source. No rules. Data: OHLCV.

## Bar Difference — https://help.atas.net/ru-RU/support/solutions/articles/72000602523
- Price difference (in ticks) between current value and the value N bars back (momentum in ticks). Setting: Period,
  source. Data: OHLCV.

## Bar Numbering — https://help.atas.net/ru-RU/support/solutions/articles/72000618457
- Utility: prints bar sequence numbers every N bars, optional reset on new session. Data: none beyond bars.

## Bar Range — https://help.atas.net/ru-RU/support/solutions/articles/72000618458
- Shows each bar's range (in price) and the maximum range over the last N bars (optional max line). Data: OHLCV.

## Bar Timer — https://help.atas.net/ru-RU/support/solutions/articles/72000602327
- Utility: countdown to candle close or current time; time zone; label position; alert on new candle and pre-alert
  N seconds before. Not analytic.

## Bid Ask Volume Ratio — https://help.atas.net/ru-RU/support/solutions/articles/72000602330
- Ratio of buy vs sell (ask vs bid) volume smoothed by an MA (EMA, linear regression, WMA, SMA, smoothed).
- Settings: MA type, Period, mode Ask/Bid or Bid/Ask (numerator order); four colours (rising positive, positive,
  negative, falling negative). Data: DELTA (aggressor-side volume).

## Bill Williams AC — https://help.atas.net/ru-RU/support/solutions/articles/72000602333
- Accelerator/Decelerator derived from AO: histogram around zero measuring acceleration of momentum; above zero =
  bullish impulse, below = bearish; used to spot potential reversals or continuation.
- Settings: long period, short period, signal period, colours. No numeric rules. Data: OHLCV.

## Bill Williams Moving Average — https://help.atas.net/ru-RU/support/solutions/articles/72000602334
- Recursive (Wilder/SMMA-type) MA: BWMA(t) = (1 - 1/N) * BWMA(t-1) + Close(t)/N. Setting: Period, source. Data: OHLCV.

## Bionic Candle — https://help.atas.net/ru-RU/support/solutions/articles/72000606744
- Third-party (developer supports it, not ATAS). Re-draws each candle ignoring the open and splitting it into the
  move to the extreme and the final pullback to the close, to highlight the last move before the close, which the
  author treats as decisive. Nine colour-coded movement types:
  - bull candle pullback (high -> close, default red); bear candle pullback (low -> close, default green);
  - bull move (low -> close, grey) and bear move (high -> close, grey);
  - strong bull = close at the high (yellow); strong bear = close at the low (blue);
  - "bull doji": distance high->close greater than close->low (dark green); "bear doji": low->close greater than
    close->high (dark red) — author's own definitions;
  - balanced doji (high->close equals close->low), drawn as upper/lower parts;
  - colourless doji (no movement inside the bar).
- Claims (unverified marketing): shows actual candle strength "seven times more accurately" than candlesticks;
  33% fewer movements to analyse; a balanced doji is "usually" followed by a stronger move. No backtest, no numbers.
- Narrative: large players' algorithms move markets, shift invisible price zones, pull limit orders at breakouts.
- Can overlay behind the chart; with zoom, volume or delta can look footprint-like. Scale auto-fits. Data: OHLC.

## Block Moving Average (BlockMA) — https://help.atas.net/ru-RU/support/solutions/articles/72000602335
- MA that produces a channel instead of a single line; uses ATR. Settings: ATR period, multiplier 1, multiplier 2
  (two channel borders). Data: OHLCV.

## Bollinger Bands — https://help.atas.net/ru-RU/support/solutions/articles/72000602339
- SMA middle + upper/lower bands at StdDev multiples; ATAS mentions volatility, overbought/oversold and potential
  reversals, but gives no rules.
- Settings: Period, band width (StdDev multiplier), shift; per-band alerts (approach within N ticks, repeat alert);
  channel fill colours for middle line rising / falling / flat. Data: OHLCV.

## Bollinger Bands: Bandwidth — https://help.atas.net/ru-RU/support/solutions/articles/72000602340
- Distance between upper and lower band in %. Falling = volatility contracting, rising = expanding.
  Settings: Period, width. Data: OHLCV.

## Bollinger Bands - Percentage — https://help.atas.net/ru-RU/support/solutions/articles/72000602336
- % distance of price from a Bollinger level; mode: relative to lower band or to middle line. Settings: period,
  width. Data: OHLCV.

## Bollinger Squeeze — https://help.atas.net/ru-RU/support/solutions/articles/72000602337
- Histogram of relative difference between Keltner Channel width and Bollinger width (BB inside KC = squeeze).
  Settings: BB period/width; KC period/deviation factor. Series "max ratio"/"min ratio". No rule text. Data: OHLCV.

## Bollinger Squeeze 2 — https://help.atas.net/ru-RU/support/solutions/articles/72000602634
- Variant combining BB, Keltner, Momentum and EMA (TTM-squeeze-like) for volatility + direction of expected move.
  Settings: BB period/width, KC period/factor, Momentum period, EMA period; 4 histogram colours (rising/falling
  positive/negative). No rules. Data: OHLCV.

## Bollinger Squeeze 3 — https://help.atas.net/ru-RU/support/solutions/articles/72000602338
- Variant using ATR and StdDev (with multipliers) instead of KC/BB. Settings: ATR period+mult, StdDev period+mult.
  Data: OHLCV.

## Camarilla Pivots — https://help.atas.net/ru-RU/support/solutions/articles/72000602341
- Nick Scott, 1989. Intraday support/resistance from previous session H, L, C. Daily Pivot = (H+L+C)/3;
  H1..H6 resistance (price may bounce down), L1..L6 support (price may bounce up). The article gives no multipliers
  and no breakout/fade rules. Data: OHLCV (previous session).

## Candle Statistics — https://help.atas.net/ru-RU/support/solutions/articles/72000618476
- Label per candle: volume, delta, number of trades, duration; above/below/direction of candle; optionally only in
  footprint (cluster) mode. Data: DELTA + trade count (tick data).

## CCI — https://help.atas.net/ru-RU/support/solutions/articles/72000602539
- Current price vs its average over a period; overbought/oversold, trend weakening/ending/turning.
- Lines: +100 (above it a decline is expected) and -100 (below it a rise is expected). Setting: Period.
  No entry/exit specifics beyond that. Data: OHLCV.

## Chaikin Money Flow (CMF) — https://help.atas.net/ru-RU/support/solutions/articles/72000602540
- Sums money-flow volume over a user period; popular periods 20 or 21 days; ranges -1..+1; measures buying vs
  selling pressure, may anticipate changes. Colours for positive (CMFHigh) / negative (CMFLow). Data: OHLCV.

## Chaikin Money Oscillator — https://help.atas.net/ru-RU/support/solutions/articles/72000602299
- Short EMA of A/D line minus long EMA of A/D line; momentum of ADL; momentum shifts often precede trend changes.
  Settings: long and short periods. Data: OHLCV.

## Chaikin Oscillator — https://help.atas.net/ru-RU/support/solutions/articles/72000602273
- EMA(3) minus EMA(10) of the accumulation line (stated defaults). Momentum of A/D to anticipate direction changes.
- Settings: long/short period, divisor (scaling), overbought and oversold lines (values not given). Data: OHLCV.

## Chande Forecast Oscillator (CFO) — https://help.atas.net/ru-RU/support/solutions/articles/72000602274
- % difference between linear-regression forecast (x-period) and actual price; >0 when forecast above price,
  <0 when below. Setting: Period, source. Data: OHLCV.

## Chande Momentum Oscillator — https://help.atas.net/ru-RU/support/solutions/articles/72000602279
- Sum of up-changes minus sum of down-changes over a period (normalised); strength and direction of trend.
  Setting: Period, source. Data: OHLCV.

## Clear Method Swing Line — https://help.atas.net/ru-RU/support/solutions/articles/72000602257
- Swing line built from highs, lows and momentum conditions (Clear Method); up and down segments. No parameters or
  rules described. Data: OHLCV.

## Color Bar HH/LL — https://help.atas.net/ru-RU/support/solutions/articles/72000618502
- Colours candles: higher high (and range moving up) / lower low; outside bar (lower low AND higher high) gets the
  middle colour. Data: OHLC.

## Color Bar Open/Close — https://help.atas.net/ru-RU/support/solutions/articles/72000618541
- Colours candles by direction (close vs open). Data: OHLC.

## Connie Brown Composite Index — https://help.atas.net/ru-RU/support/solutions/articles/72000602601
- Meant to fix RSI's divergence-failure problem: sum of RSI momentum and smoothed RSI; plots composite + two MAs.
  Settings: RSI MA periods 1-2, Momentum period, MA periods 1-3. No rules. Data: OHLCV.

## Coppock Curve — https://help.atas.net/ru-RU/support/solutions/articles/72000602602
- WMA of ROC(11) + ROC(14); for spotting long-term trend changes. Setting: Period (WMA). No buy rule given. Data: OHLCV.

## COT High/Low — https://help.atas.net/ru-RU/support/solutions/articles/72000602603
- Despite the name, NOT CFTC: cumulative delta that resets to zero each time price makes a new high (mode High) or
  new low (mode Low). Shows how much net aggression accumulated since the last extreme. Data: DELTA.

## COT Index — https://help.atas.net/ru-RU/support/solutions/articles/72000602604
- CFTC COT net positions run through a stochastic formula over a period; extremes = overbought/oversold, possible
  turn. Uses net positions of commercials / non-commercials / non-reportables and open interest.
- Modes: Commercial, Non-Commercial, Non-Reported, Producer, Swap Dealer, Managed, Asset Manager, Dealer Intermediary,
  Leveraged Funds, Other Reportables. Lines 80% (above -> decline expected), 20% (below -> rise expected).
  Weekly data, US futures. Data: COT (other).

## COT Net Positions — https://help.atas.net/ru-RU/support/solutions/articles/72000602605
- CFTC weekly net long-short for US futures (Chicago/New York exchanges): Commercial, Large Speculators, Small Traders
  lines + zero line. Data: COT.

## COT Open Interest — https://help.atas.net/ru-RU/support/solutions/articles/72000602275
- Line of total open positions from COT reports. Data: COT (weekly OI).

## COT Williams Index — https://help.atas.net/ru-RU/support/solutions/articles/72000602606
- COT Index variant using positions as % of total open interest instead of raw volumes. Same modes, 80%/20% lines.
  Data: COT.

## Crypto Open Interest — https://help.atas.net/ru-RU/support/solutions/articles/72000660310
- OI of a crypto instrument as OHLC per interval (open/high/low/close of OI), line or histogram. Rising OI = new
  positions / growing interest in the move; falling OI = closing, profit taking, lower participation. Use as context
  with price and volume. No concrete rule. Data: OI.

## Cumulative Adjusted Value — https://help.atas.net/ru-RU/support/solutions/articles/72000602359
- Running sum of (price - EMA(n)); zero line. Setting: Period. Data: OHLCV.

## Current Price — https://help.atas.net/ru-RU/support/solutions/articles/72000602361
- Utility label with current price and optional time. Not analytic.

## Custom View — https://help.atas.net/ru-RU/support/solutions/articles/72000639655
- Developer demo: custom XAML property editor; no calculations. Source in ATAS "Technical" GitHub repo. Not analytic.

## Daily Change — https://help.atas.net/ru-RU/support/solutions/articles/72000602542
- Change from current day open or previous day close, shown as %, ticks or price; up/down day background colours.
  Data: OHLCV (daily).

## Daily HighLow — https://help.atas.net/ru-RU/support/solutions/articles/72000602609
- Live day high, day low, today's median, yesterday's median; number of days setting. Data: OHLCV.

## Daily Lines — https://help.atas.net/ru-RU/support/solutions/articles/72000602284
- O/H/L/C levels of current/previous day, week, month or a custom session (volume data up to 5 days), plus
  "Half Gap" = midpoint between period open and previous period close. Data: OHLCV.

## Delta Colored Candles — https://help.atas.net/ru-RU/support/solutions/articles/72000618743
- Sums delta over N bars, compares to a set "maximum delta" cap and colours candles on a gradient scheme by how close
  the value is to that max (outliers above the cap ignored). Data: DELTA.

## Demand Index — https://help.atas.net/ru-RU/support/solutions/articles/72000602288
- James Sibbet; combines price and volume (buying vs selling power), often leading. Six interpretation rules given
  (paraphrased):
  1. Divergence between Demand Index and price -> upcoming reversal.
  2. Extremely high DI values often come before new price highs (leading).
  3. New price high with a lower DI peak -> usually an important top (coincident).
  4. DI crossing zero usually follows a trend reversal and confirms it.
  5. DI hovering around zero -> weak trend, won't last.
  6. Large long-lasting divergence -> major market top or bottom.
- Settings: period of volume MA for buy/sell power, smoothing of buy/sell power, indicator period; MA line; zero
  line. No numeric thresholds or stops. Data: OHLCV.

## DeMarker — https://help.atas.net/ru-RU/support/solutions/articles/72000602365
- DeMax/DeMin from successive highs/lows, SMA-smoothed; DeM = DeMax / (DeMax + DeMin). Higher = stronger upward
  momentum; overbought/oversold use (no levels given). Setting: Period. Data: OHLCV.

## Detrended Oscillator - DiNapoli — https://help.atas.net/ru-RU/support/solutions/articles/72000602369
- Price minus SMA(period); overbought/oversold zones (no levels). Data: OHLCV.

## DeTrended Price Oscillator (DPO) — https://help.atas.net/ru-RU/support/solutions/articles/72000602370
- Price minus SMA, user length; short-term cycles and deviations from trend. Data: OHLCV.

## DI+ — https://help.atas.net/ru-RU/support/solutions/articles/72000621049
- Positive directional index using WMA and ATR. Setting: Period. Data: OHLCV.

## DI- — https://help.atas.net/ru-RU/support/solutions/articles/72000621048
- Negative directional index using WMA and ATR. Setting: Period. Data: OHLCV.

## Directional Movement Index — https://help.atas.net/ru-RU/support/solutions/articles/72000602285
- +DI and -DI; whichever dominates gives up/down trend. Setting: Period. Data: OHLCV.

## Directional Movement Oscillator — https://help.atas.net/ru-RU/support/solutions/articles/72000602371
- (+DI) - (-DI); >0 bullish, <0 bearish. Setting: Period. Data: OHLCV.

## Dispersion — https://help.atas.net/ru-RU/support/solutions/articles/72000602626
- Spread (variance) of price around an SMA over the period; volatility measure. Data: OHLCV.

## Donchian channel — https://help.atas.net/ru-RU/support/solutions/articles/72000602376
- Highest high / lowest low of last n periods + optional middle line; narrow = stable price, wide = volatile.
  No breakout rule stated. Data: OHLCV.

---

## Summary for CSI research
- Pages read: 77/77 loaded. Two have no usable text: Account Info Display (dynamic content failed to load from
  ATAS's docs server, ru and en) and AD indicator (EN page is screenshot only).
- No profitability, win-rate or backtest numbers in any of the 77 pages. The only claims are Bionic Candle's
  marketing ("7x more accurate", "33% fewer movements", balanced doji -> stronger move).
- Rule-like content worth testing: A/D bearish divergence; Demand Index 6 rules; CCI +/-100; COT Index 80/20;
  Aroon/Aroon Osc and DMI/DMO sign as trend filters; Bollinger Bandwidth / Squeeze as volatility-contraction filter.
- Order-flow-relevant items in this group: Average Delta, Bid Ask Volume Ratio, Candle Statistics, COT High/Low
  (cumulative delta reset at new high/low), Delta Colored Candles; crypto-specific: Aggregated Liquidations,
  Crypto Open Interest.
