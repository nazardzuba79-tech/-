# ATAS KB — group 7: Footprint / cluster / delta / imbalance / big players + order-flow strategies & case studies (blog)

Notes are written in own words (English), from atas.net/ru/blog pages read on 2026-12-02. No article text copied.
Data codes: OHLCV = bars only; DELTA = OHLCV + aggressive buy/sell (taker) volume; FP = tick-level footprint (volume at each price inside bar, bid/ask split); DOM = order book; OI = open interest.

---

## 1. Imbalance: how to earn in any conditions
URL: https://atas.net/ru/blog/imbalans-kak-zarabatyvat-v-lyubyh-usloviyah/ (2018-03-12)
- Tool: footprint, Bid x Ask Imbalance mode; "stacked imbalances" = several consecutive diagonal imbalances same side = who holds initiative. No ratio or stack length given.
- Setup A (short, ES 30-min, range): price returns to a zone of stacked sell imbalances (~2735-2732.50) after buyers fail a second time to push above it -> sell. Trigger/stop/target not specified.
- Setup B (long, 6B British pound fut, 15-min, uptrend): after strong up-impulse do not chase; find stacked buy imbalances at bottom of the impulse bar, wait for pullback into that zone, buy. Stop/target not specified.
- No indicators combined ("no-indicator" approach). No win-rate claims. Data: FP.

## 2. Imbalances: why size matters
URL: https://atas.net/ru/blog/imbalances-pochemu-razmer-imeet-znachenie/ (2018-02-22)
- Imbalance = large difference between buying and selling aggressors at adjacent prices; stacked imbalances = strong directional aggression of big players. Color them in settings.
- Rule: trade in the direction of the stack; if the stack points against your position, expect to be run over. Threshold ratio, stack count, entry/stop/exit not specified.
- Example: 6E euro futures 15-min, bright green stacked imbalances in the last two bars (1.23950-1.24065) = repeated long opportunities. No stats. Data: FP.

## 3. Footprint: how to stop chasing price
URL: https://atas.net/ru/blog/futprint-kak-perestat-presledovat-cenu/ (2018-02-08)
- Promotional. Lagging tools (SMA, trend lines) vs order flow (footprint, time & sales, DOM, cluster analysis, volume profile).
- Only numeric claim: retail reacts ~6-10 ticks later than institutions (unsupported). No setups. Data: FP/DOM.

## 4. Footprint strategy on E-mini S&P 500
URL: https://atas.net/ru/blog/footprint-strategiya-e-mini-sp-500-es-futures/ (2018-02-01)
- Chart types: delta bars (new bar when bar delta reaches +/-5,000 contracts on ES), volume bars (10,000 contracts), 5-min time bars for comparison. Footprint cells colored by aggression; darker = more one-sided.
- Trend-strength rule: in an uptrend most cells dark green, darkest at the bar high and/or low (mirror for downtrend). Lighter cells at extremes = impulse fading.
- Pullback continuation: after pullback + consolidation, trend resumes with dark cells returning.
- Zones of heavy aggressive buying/selling act as S/R on retest (prior day selling zone capped a pullback).
- Break below VAL with delta bars forming quickly = committed sellers. No numeric entry/stop/target. Data: FP + DELTA (delta bars need tick taker data).

## 5. Footprint: catching big players red-handed
URL: https://atas.net/ru/blog/futprint-lovim-krupnyh-igrokov/ (2017-12-11)
- Tools: footprint Bid x Ask, Bid x Ask Imbalance + Cluster Statistic, Delta, Volume, POC (market profile), COT report for heavy-volume zones.
- Ideas only: big positions (thousands of contracts) form zones price later retests; heaviest-volume area = battle "epicenter"; footprint used for earlier entry, exit when aggressive flow turns against you, trailing stop. No numbers. ES. Data: FP.

## 6. Anatomy of the cluster chart (footprint)
URL: https://atas.net/ru/blog/anatomya-klasternyj-grafik-futprint/ (2016-09-01)
- Definition: each bar split into price cells with volume, delta (ask-aggressor minus bid-aggressor), trade count; cell color by delta or volume, intensity = size of imbalance; red = sellers aggressive, green = buyers; max-volume cell in bar outlined (bar POC); left strip shows bar body/direction.
- Benefits claimed (no data): exit bad trades faster, enter earlier, skip ambiguous setups. No rules. Data: FP.

## 7. Cluster analysis basics: Graduated Volume
URL: https://atas.net/ru/blog/osnovu-klasternoho-analyza/ (2021-06-23)
- Tools: vertical Volume; Delta; cluster chart in Graduated Volume mode (more volume -> more intense shading). Tip: disable auto candle->cluster conversion.
- Setup "extreme cluster" (zone S/R): (1) bar with very high volume / brightest cluster; (2) delta check — big delta with no follow-through in its direction = passive limit participant absorbing; (3) do not enter at once — wait for a reaction and ideally a retest; (4) treat cluster as a zone; (5) enter on bounce from the zone with a limit order, tight stop beyond the extreme cluster.
- Examples (1-hour): CL crude — extreme cluster with large negative delta, price stops falling -> long on second bounce, "minimal" stop; 6E — extreme cluster with positive delta, no further rise -> limit short, stop beyond cluster; ES — large negative delta but price rose -> level later held.
- Filter: trade in the direction of the higher-timeframe trend (catch end of correction). No numeric thresholds, no TP, no stats. Data: FP + DELTA.

## 8. How to detect a large player (and its intent)
URL: https://atas.net/ru/blog/kak-obnaruzhit-krupnogo-igroka/ (2021-05-27)
- Core Wyckoff rule: unusually high volume with weak price progress vs previous bars = large player absorbing (effort vs result).
- Tools: vertical volume; ATR(1) to judge candle width (narrow vs wide); cluster/footprint; custom profile on high-volume bars; Speed of Tape (separate for market-sell speed and market-buy speed).
- Cases: NYT50 1931 daily (huge volume, tiny new high, small gain = distribution start); BTCUSD 5-min Bitfinex: narrow high-volume candle at lows = limit buyer -> rebound; narrow high-volume candle after a progress bar at resistance = limit seller -> price ~$750 lower an hour later; Brent MOEX 1h: high-vol strong bull bar then high-vol doji, buy clusters at breakout high turn to red sell cluster, P-shaped profile above ~69.50, retest of the high-volume zone -> big sell-off (short near the cluster called "reasonable", no stop/target); NQ 3-min: wide bear bar then narrow pin bar with long lower wick on max volume, sell tape speed drops — bounce failed within ~2h because it was against higher-TF downtrend.
- Combination: volume + candle width (ATR1) + footprint confirmation + Speed of Tape + key S/R + higher-TF trend. No stats. Data: FP + DELTA (tape speed needs ticks).

## 9. Delta indicator: interpretation and patterns
URL: https://atas.net/ru/blog/indikatora-delta/ (2021-04-13)
- Delta = market buys minus market sells per bar (vertical) or per price (horizontal). Positive delta != traders net long. "Significant" delta = buyers exceed sellers by more than 20-30% (of bar volume).
- Tools: Delta, session cumulative delta, Cluster Search (find clusters with given delta), delta bars, footprint in delta mode, Cluster Statistic, custom delta filters, Bar Volume Filter, Open Interest (only rising bars shown).
- Ex.1 absorption (6E, levels on 30-min, analysis on 10-min footprint): negative delta near support while price stalls on falling volume = limit buyers hold; volume spike with only ~3.3% positive delta (< 20-30%) = contested level; session CD stays negative while price does not fall and a bar closes back above level = absorption of market sells (bullish). No entry/stop.
- Ex.2 (ES 30-min) custom panels: bearish candle with positive delta = limit sellers absorb buyers -> its big levels act as resistance; bullish candle with negative delta = limit buyers absorb sellers -> support. Three bars with very large negative delta that still rose = trap for sellers -> short covering rally. Use higher TF (e.g. 1h) for volatile instruments like crypto.
- Ex.3 trend confirmation (Si USD/RUB MOEX): Bar Volume Filter delta < -15,000 blue / > +15,000 yellow; rising delta + rising price + rising OI = healthy uptrend -> avoid shorts, prefer longs; one big negative-delta bar at a local high with flat OI = long profit-taking (not new shorts).
- Data: DELTA + FP; Ex.3 needs OI. No stats.

## 10. How to find an entry point and where to put the stop (Range charts)
URL: https://atas.net/ru/blog/kak-nayti-tochku-vhoda-v-ryinok/ (2021-03-02)
- Range chart: new bar after price travels N ticks (example Range 8); fewer bars in quiet markets; range value should scale with volatility (no formula).
- Breakout short on euro futures: on 5-min the breakout bar was a hammer -> wait one more trend candle that closes beyond level -> entry 1.20505; Range 8 gave the same breakout earlier at 1.2061 (better price).
- Stop: beyond the extreme of the breakout candle (smaller on Range chart). TP not specified. No stats. Data: OHLCV (range bars need tick prices, not volume split).

## 11. Delta and Graduated Volume: trend-trading ideas (delta bars)
URL: https://atas.net/ru/blog/graduated-volume/ (2021-03-04)
- Chart: Delta bars — bar closes when delta since open reaches +/-1000 (gold fut MOEX), 500 (NQ), 100 (Sberbank fut, with Scale=10). Clusters in Graduated Volume; Scale merges price rows. Trend filter = SMA(17) + Hull MA(50): both down = downtrend, both up = uptrend. Flat markets produce few bars.
- Setup 1 (short, gold): both MAs down; prior-session support 1770 broken at the open -> mirror resistance; bar with positive delta tests 1770, next bar positive delta but narrow (absorption by limit seller); trigger = next bar negative delta closing near its low -> short at its close (or earlier). Target: hold as long as possible (reached ~1720). Stop: personal.
- Setup 2 (short): seller at session open (red delta + bright cluster) above 1805; red bars break prior uptrend, MAs turn down; green-delta rally to 1805, next bar narrow; next bar closes lower with lower high-volume level -> short.
- Setup 3 (long, NQ delta 500): MAs up; high-volume delta bar with tail at 12900 = buyers won -> support; rejection at round 13000; pullback bar negative delta closes at low; trigger = delta flips red->green with tail at 12900 -> long, "short" stop.
- Setup 4 (long, Sberbank): wide bar with delta tail closing at high; support from largest-volume cluster; "train" of minimal-height bars = rapid big buying -> 2nd support; on pullback test of those levels a bar with delta tail closing near high -> buy-limit after delta flip.
- General plan: identify impulse -> wait pullback (Fibonacci optional) -> enter on signs pullback ended. Delta/Scale values experimental. No stats. Data: DELTA + FP.

## 12. Trading strategy on delta and vertical volume (with numbers)
URL: https://atas.net/ru/blog/strategiya-torgovli/ (2020-10-27)
- Instrument 6E (CME Euro FX), hourly bars; window ~07:00-16:00 GMT (text garbled).
- Signal bar (on close of hourly bar): delta < -900 OR delta > +1,250 AND volume > 23,000 contracts (Bar's Volume filter, orange). Thresholds picked visually from history.
- Pullback variant: limit order at 50% of the signal candle (allowed fill zone 50-65% retracement), direction = direction of the impulse (shorts on down impulse, longs on up); stop beyond the signal-candle extreme (above high for short); TP minimum 25 points, no fixed target; the hourly candle of entry must close in profit (below entry for short), else exit at market or tighten to min 10-point stop.
- Breakout variant: positive-delta signal -> buy-stop above signal candle; negative -> sell-stop below; SL 11 ticks, TP 25 ticks; must be >= +10 ticks within 5 min and hit TP within 30 min, otherwise close at market.
- No win rate / backtest. Cons: thresholds must be re-fit per market by history. Data: DELTA (OHLCV + taker volume).

## 13. Price, time, volume: combining three market dimensions
URL: https://atas.net/ru/blog/tsena-vremya-obyom/ (2020-10-06)
- Overview essay: price tools (candles, chart patterns, CCI/RSI/MACD/Fibo — lagging), time (monthly..M1; non-time charts tick/Volume/Delta/Range), volume (VSA after Tom Williams: spread + volume + close; volume profile levels as S/R; clusters for intraday reversals; DOM; tape; delta).
- Claim: cited research gives candlestick patterns ~50% prediction rate -> pair candles with cluster analysis / Smart Tape. No setups. Data: mixed.

## 14. Who runs your stop-losses, why and how
URL: https://atas.net/ru/blog/kto-sryvaet-vashy-stop-lossy-zachem-y-kak/ (2020-08-06)
- Thesis: big players need liquidity; stops sit beyond obvious multi-day swing highs/lows, unbroken daily extremes and round numbers; the longer the level stands the more stops; price travels from one stop pool to the next.
- 7 detection signs of a stop run: (1) break of important/round level; (2) quick return back through the level (false break); (3) breakout candle on M1 has the session's largest volume spike; (4) large negative delta on a downside break (buyer stops = market sells) / large positive on upside; (5) Cluster Search & Big Trades fire, often on the wick; (6) footprint: large market sells after a breakdown with no follow-through, price back above level; (7) "zeros" in cluster chart (sell volume with zero bid side or reverse) — visible on 5-10 second charts, not on 5-min.
- Setup: map stop levels pre-session -> break + return -> confirm with volume spike + extreme delta/clusters + Cluster Search/Big Trades -> trade reversal away from broken level; stop beyond the stop-run candle; entry/TP not specified.
- Illustrative odds only (~55/45, assumed, not measured). Data: FP + DELTA (zeros need tick FP).

## 15. Technical-analysis traps: does footprint help?
URL: https://atas.net/ru/blog/tekhnicheskiy-analiz/ (2019-10-08)
- MACD(12,26) cross rules; Stochastic 80/20 exit-from-zone rules; both described as lagging / many false signals.
- Volume/delta rule: candles with volume AND |delta| above their averages; bearish high-volume candle whose low is not revisited -> support along its base (held after small false break); bullish high-volume candle -> resistance at its top (one example broke -> stops triggered). No entry/stop/TP numbers.
- Tools listed: Cluster Search, Big Trades, Market Profile, Stacked Imbalance, Open Interest. Examples USD/RUB MOEX, EUR/USD futures. Data: DELTA (+FP).

## 16. Top-5 simple volume strategies, part 1 (flat strategies)
URL: https://atas.net/ru/blog/top-5-prostykh-strategiy/ (2019-07-09)
- Five classes: range, false breakout, breakout, pullback, counter-trend.
- Range: buy near range low / sell near high, target opposite edge. Reversal signs: selling climax at low; down-wave with lowest volume of recent down-waves (seller exhaustion); "b"-shaped profile at bottom / "P"-shaped at top; trigger = delta colour change or reaction to large cluster. Tools: Zig Zag Pro waves, Market Profile/POC, cluster chart, imbalances, alerts.
  - Ex: Gazprom 1h long near 150, stop ~140.40, target ~165, RR ~4.5. Euro fut short 1.14575, stop 1.14710, target 1.1425, RR 2.5 (hit).
- False breakout: stops beyond prior highs/lows/round numbers; volume spike on break bar + deep pullback; green delta on failed upside break = short stops run (red for downside); imbalance flip + profile shape confirm.
  - Gold 500-tick: break above prior-day high; wave-3 volume ~11.3k vs wave-5 ~5.8k (about half = no demand) -> short on wave 6, stop above wave-3 peak, target new day low ~1334, RR 2.5.
  - USD/RUB 2-min cluster: prior-day low 63708 pierced; wave 3 ~66k mostly sells but only 23 ticks vs 88 prior wave (effort no result); wave 7 volume ~23.9k tests POC -> long 63720, stop 63660 (60 ticks), TP 63860 (140), RR 2.3 (hit).
- Rule: RR >= 2:1 so ~50% hit rate still profitable (math, not backtest). Data: DELTA + FP (+profile).

## 17. Simple method of reading stock quotes with clusters
URL: https://atas.net/ru/blog/prostoy-metod-chteniya-kotirovok-akciy/ (2019-04-11)
- Cluster Search (bursts of aggressive buy/sell = intraday S/R), Cumulative Delta (day net pressure), DOM Levels (large resting limits; can be pulled).
- SBER 5-min: heavy red selling clusters, next day CD rises -> trapped sellers; their clusters later support (touched several times then up).
- Gazprom 5-sec: large limit sell in DOM Levels; price fails to break it -> decline. No rules/numbers. Data: FP + DELTA + DOM.

## 18. Learning to trade imbalance, part 2
URL: https://atas.net/ru/blog/kak-nayti-i-torgovat-imbalans-chast-2/ (2019-02-26)
- Reversal charts (bar size / reversal ticks: 1/7, 1/10, 10/5). Cluster Search thresholds: >200 contracts bid red / ask green (Brent MOEX), >=700 (RTS). Daily High/Low. Stacked Imbalance: 4-5 consecutive stacked imbalance levels = "initial imbalance zone" acting as S/R. OI Analyzer (MOEX only: OI change split by buyers/sellers).
- Rules: trend start = enter at market as a multiple imbalance forms inside the bar (aggressive, can vanish before close); reversal = wait for reversal bar close + multiple imbalance + same-colour delta, limit order at the multiple-imbalance level; range = at range edges wait for imbalances that fail to break, tight stop; imbalance at bar extreme = rejection (often trend slowing); follow the most recent multiple imbalance; if price never reaches your limit, skip.
- RTS RIZ9 trade: range 11:18-11:48, short at range high, stop 2 ticks above range; negative delta + multiple sell imbalance -> hold while delta negative, price pulls off bar highs, no multiple buy imbalance; TP at prior multiple buy imbalance (closed earlier at market).
- Brent BRH9 comparison: Weis Waves entry ~62.40 vs imbalance/Cluster Search entry ~62.25 (large buy cluster + multiple buy imbalance + strong positive delta at session low) — ~0.15/bbl better.
- No ratio for "multiple imbalance", no stats ("10% successful traders" claim unsupported). Data: FP (+OI for MOEX).

## 19. Footprint strategy: DAX example (breakouts)
URL: https://atas.net/ru/blog/strategiya-ispolzovaniya-futprinta-na-primere-dax/ (2018-07-30)
- FDAX; volatility peaks at EU open and US open. Focus = breakouts from continuation patterns (triangles, flags, pennants, wedges, rectangles), S/R and trendline breaks.
- Rule: breakout valid only on high volume; low volume = likely false. Review at least the current day's structure (trend vs range) first.
- Ex: volume bars 1,000 contracts — every bar of the pre-breakout rectangle had positive delta (Cluster Statistic) -> hints breakout direction up (early entry possible but may fail); tick bars 377 — breakout above 12330.5 on high volume with mostly positive delta = genuine; delta bars 150 — positive delta % of volume on each bar of the up move = buyer initiative.
- No entry/stop/TP. Data: DELTA + FP.

## 20. Footprint strategy: currency futures (6E)
URL: https://atas.net/ru/blog/strategiya-ispolzovaniya-futprinta-na-primere-currency-futures/ (2018-08-06)
- Tools: footprint, profile footprint (in-bar volume histogram), bar POC (compare with previous bar POC, its colour), bar delta; delta chart 300.
- Rule: an up move should be confirmed by green bar delta, a down move by red; unconfirmed moves are doubtful short-term. Checklist questions: volume rising with price? POC stepping up/down? volume at range high/low? profile shape?
- 6E daily break 16:00-17:00 Chicago. No entry/stop/TP. Data: FP + DELTA.

## 21. How not to miss a trend reversal
URL: https://atas.net/ru/blog/kak-ne-promorgat-razvorot-trenda/ (2018-06-14)
- Downtrend exhaustion: in the bar's lower wick, contracts traded at Bid shrink rapidly over the last prices (example: only 37 contracts at Bid at the low) -> sellers fading, possible up reversal; mirror for uptrend (thin Ask in upper wick).
- Action: close positions on the sign; reversal trade with protective stop (level not given); full reversal formation can give a second entry. ES 15-min. No thresholds. Data: FP.

## 22. Imbalance: trade on the side of superior force
URL: https://atas.net/ru/blog/imbalans-torgujte-na-storone-prevoskhodyashchej-sily/ (2018-05-03)
- Bid x Ask Imbalance: default threshold 300% (buy imbalance when Ask volume at price P > 3x Bid volume one tick lower — diagonal comparison; e.g. Ask 135 vs Bid 30); configurable per instrument.
- Single imbalance not significant; stacked = 2,3+ consecutive levels -> zone of control, S/R on retest. Example ES 5-min: stack of 4 buy imbalances after an earlier 3-stack = buyers in control.
- Entry rule: wait for a second stack in trade direction, confirmed by a prior stack on that side and a retest of that level. If bar closes with small buyer/seller difference — wait. Stops/targets not specified. Data: FP.

## 23. How to track smart money
URL: https://atas.net/ru/blog/smart-money/ (2023-06-29)
- Ideas: smart money accumulates during panic after bad news, distributes into hype. Use Market Profile POC/high-volume nodes + delta direction; COT; Big Trades + DOM heatmap + tape; ATR spikes for volatility.
- Cases (retrospective): BTC 2021 >$60k on Coinbase listing news, POC just above, then negative delta spike and drop (sell into hype); ES March 2023 accumulation near 3900 HVN, delta negative->positive; crude near $70 delta turns positive; 6B near 1.05 channel bottom: limit buying in panic then market buying; COT red line peaks ~ market lows (wheat); LTCUSD 5-min Big Trades sell spike into large limit bid -> reversal up; gold 5-min big limit bids 1908-1912, Big Trades at lows -> bullish candles.
- No rules/numbers/stats. Data: DELTA + FP + DOM (+COT).

## 24. The duality of volume analysis
URL: https://atas.net/ru/blog/volume-analysis-duality/ (2023-05-16)
- Warning: one large print is ambiguous (buy/sell, pro/retail, opening/closing). Judge in context (trend cycle: pros early, retail late at peak).
- Observations: false bearish break before uptrend with delta closing near zero = demand beating supply; distribution after break of morning high as retail buys; V-reversal with narrowing spreads on high volume = stop hunting/buying; S&P daily pullbacks holding ~50%, drop below VAL then recovery to POC. Names VSA patterns only (no rules). No setups/stats. Data: FP + DELTA.

## 25. VZO patterns on Delta charts (divergence)
URL: https://atas.net/ru/blog/poisk-razvorotov-s-delta-i-vzo/ (2022-11-22)
- Volume Zone Oscillator (Khalil & Steckler, TASC 2011): ratio of volume-weighted EMAs (signed volume by price direction / total volume), in %. Period = 10 in all examples. Near 0 = flat; >0 bullish, <0 bearish; above green lines = overbought, below red = oversold (line values not given). Cross down through green = sell; cross up through red = buy.
- Delta chart 500 (bar closes when delta reaches 500) on 6E/6B/NQ/Bitcoin (Bybit). Idea: divergence between price on delta chart and VZO = initiative strength fading -> reversal/correction.
- Cases: 6E news day long before news, exit/short when momentum faded; 6B above round 1.2 with VZO divergence = bull trap -> short; 6E downtrend three divergences, entry timing via lower delta chart + Dynamic Levels Channel, trigger = break of lower channel line; NQ momentum fading near 11,700 -> decline.
- Explicitly not a complete strategy; no stop/TP/stats. Data: DELTA (VZO itself OHLCV).

## 26. Exhaustion of selling/buying pressure
URL: https://atas.net/ru/blog/istoschenie-objemov/ (2022-07-26)
- Exhaustion/drying up = steady decline of activity of one side as price becomes less favourable.
- Cases: 6B 15-min falling volume on bear candles near 1.1830-1.1840 then rising volume on bull candles = confirmation; 6E hourly seller initiative fades approaching parity 1.000 (volume, delta, day profiles); NQ tick chart around Fed: price falls but delta less negative -> rise; gold: Guppy MAs show bear trend, bullish candles into 1730 (prior day support turned resistance) on declining volume = no buyers -> drop; right shoulder of H&S on volume; BTC Binance ZigZag Pro swings: declining selling pressure before bullish breakout.
- Guidance: long on seller exhaustion near support inside higher-TF uptrend with bullish pattern; act when initiative side appears after the exhaustion. No numbers. Data: DELTA (volume part OHLCV).

## 27. False-breakout strategy with Market Profile
URL: https://atas.net/ru/blog/strategiya-torgovli-lozhnih-proboiev/ (2022-06-14)
- Context: balanced range defined by profile Value Area: sell near VAH, buy near VAL.
- Trigger: breakout beyond range fails and price returns inside; failed up-break -> short, failed down-break -> long. Entry on first pullback after the return impulse, ideally confirmed on lower TF (tape speed indicator). Stop beyond the false-break extreme (tight). Reward:risk >= 2:1.
- Examples (daily): unnamed (likely index) short ~14520 near VAH; BTC May 2022 range VAL ~29,000 / VAH ~30,500, buy ~28,500 after dip below VAL, stop ~28,000, target >= 31,000; EUR 1.052-1.06; gold 1965-1985 failed up-break -> short.
- No stats ("no holy grail"). Data: OHLCV + volume profile (FP for exact profile; tape speed needs ticks).

## 28. Divergences combined with cluster charts
URL: https://atas.net/ru/blog/divergentsii-v-treydinge/ (2022-02-10)
- Types: regular bearish (price HH, indicator LH), hidden bearish (price LH, ind HH -> continuation down), regular bullish (price LL, ind HL), hidden bullish (price HL, ind LL -> continuation up). Oscillators: RSI, CCI, Stoch, StochRSI, MACD, Momentum; volume-based: OBV, MFI, Cumulative Delta.
- ES 10-min RSI triple bullish divergence: entries at close of bullish candle after 2nd/3rd higher indicator low, stop below prior local low — both stopped out (shows divergence alone is weak); suggestion: use it to cover/reduce shorts rather than go long.
- ES 5-min price LL while Cumulative Delta HL -> selling pressure fading -> long with more confidence. S&P daily OBV breaks out before price. Gold daily: higher price high, lower OBV high + green buy clusters at top where price reacted down (~1830, stops/weak buying) -> fell below ~1770.
- Conclusion: divergence not self-sufficient; combine with clusters and volume/CVD. No stats. Data: DELTA + FP.

## 29. Ways to determine the end of a correction
URL: https://atas.net/ru/blog/kak-opredelit-okonchanie-korrektsii/ (2022-05-26)
- Structure: A->B impulse, B->C correction, C->D continuation. Fibonacci: corrections rarely end exactly at 50%; strong impulse -> shallow correction, weak -> deep.
- Tools: Big Trades, Delta, Smart Tape (historical, filter trades < 9 contracts), Range XV chart (reversal candle), volume profile bulge (consolidation), clusters (sell climax).
- Long setup: prior up impulse -> correction -> local sell climax (spike of market sells after which price rises; on S&P example ~19:45 buyers appeared 5-10 s later) -> red delta bars shrinking. Entry: market after signal candle closes, OR limit at the middle of the signal candle body, OR bullish candle after a down-wave, OR on a large buy-volume spike. BTC: 50% Fibo + Range XV reversal candle.
- Exit options: trailing stop; partial/full at S/R; fixed RR example stop 100 / target 250 (2.5:1). Stop placement not given. DAX 30-min: Big Trades sells below 13,500 without follow-through, bottom just below 50% Fibo. Data: DELTA + FP + tape.

## 30. How to identify an entry point
URL: https://atas.net/ru/blog/tochku-vkhoda-na-birzhe/ (2019-08-08)
- Four entry types: with trend, counter-trend, level breakout, level bounce.
- Channel: with-trend entries at channel boundary; preferred = false break of channel line and return inside (6E hourly short, stop above the high, target pre-set level).
- Unfinished Auction indicator: counter-trend levels; in a downtrend shorts at unfinished-auction levels only in upper half of channel; 6E daily long at lower channel boundary with unfinished auction above as target, stop ~1/3 of expected profit (RR ~3); ignore stock gap auctions; UA lines as TP.
- Delta + OI for first-test levels: RTS resistance 136970 with OI spike (sellers building) + strong negative delta -> short on first bounce, tight stop above level. OI only real-time on MOEX. CL: positive delta spike marks support at lower edge of candle body.
- Breakout of option-linked level (RTS 130000) -> enter after break in trend direction, stop beyond broken level.
- Stop sizing by daily ATR: intraday 10% of ATR; swing 50% or 100% ATR.
- Exits: Big Trades buying with no progress = trapped buyer -> exit; Margin Zones partial/full TP; abnormal delta = exhaustion -> exit; opposite channel line for trend trades. No stats. Data: OHLCV (ATR, channels) + DELTA + OI.

## 31. Footprint analysis practice: patterns in ATAS
URL: https://atas.net/ru/blog/practika-analiza-footprinta/ (2018-12-19)
- Bid-Ask footprint (left col market sells red, right col market buys green), 5-min 6E.
- Bull-trap bearish reversal: buyers in control early in the bar, large red sell clusters appear, push higher fails, bar closes under seller control (wide bearish reversal bar, buyers trapped at its high ~1.1455). Follow-through: watch each next bar — trapped buyers exiting (green clusters) then aggressive sellers -> break of prior low. No entry/stop/TP. Data: FP.

## 32. Absorption of demand and supply on footprint
URL: https://atas.net/ru/blog/pogloshchenie-sprosa-i-predlozheniya-na-grafike-futprint/ (2018-05-17)
- Absorption = unusually heavy volume near a bar's high/low with almost no price progress beyond it; strongest at S/R. Sell absorption = market sells into passive limit bids (price cannot fall); buy absorption = mirror.
- 2-3 dark red cells with large market-sell volume at the Bid near support = passive buyer (no number given).
- ES 5-min: (1) fast drop to range bottom, "b"-shaped candle with volume in lower third/lower wick, dark red cells -> bullish absorption; (2) rally to prior high, "p"-shaped candle with volume in upper third/upper wick -> passive seller.
- Management: if the absorption level holds -> bounce expected; if it breaks -> continuation, broken level flips (support->resistance), retest with Ask volume showing defending sellers. Tools: Bid x Ask Volume Profile, Bid x Ask Imbalance, Cumulative Delta, Cluster Statistic. No entries/stops/numbers. Data: FP.

## 33. Traps on the Cumulative Delta chart
URL: https://atas.net/ru/blog/cumulative-delta/ (2021-05-06)
- Cumulative Trades chart: shows only prints passing a filter (example: clusters > 20 contracts) = where large players traded. Cumulative Delta histogram.
- Buyer trap: large buy prints + CD rising, limit seller absorbs, price falls; trapped buyers exit via stops/market sells (consolidated sell cluster) — then reversal and CD turns. Seller trap = mirror.
- Rule of thumb: when price moves against the large prints, a trap is likely -> trade against the trapped side; take profit when large prints reappear (trapped traders exiting). CD direction change at large clusters = possible trend change. No instruments/stops/stats. Data: DELTA + tick prints (trade-size filter).

## 34. 4 ideas for trading breakouts (Weis/Wyckoff)
URL: https://atas.net/ru/blog/4-idei-kak-torgovat-proboi/ (2019-11-19)
- Springs/upthrusts = false breaks; breakouts/breakdowns/retests = genuine. A default channel-breakout tester run shows ~50:50 odds before costs (lower after slippage/commission).
- Idea 1 volume: approach to support on falling volume = no supply (break unlikely); to resistance on falling volume = no demand. Push into support on rising volume + red delta + volume at candle bottom = genuine bearish break (mirror bullish). Brent MOEX 15-min (confirm 5-min), levels ~61.80 and 63.
- Idea 2 profile: the longer in range, the higher breakout odds (Steidlmayer balance/imbalance); "b" profile with bag holding = support. EUR/USD MOEX: wave 1 = 63 ticks on 117k (delta ~-1.4k), wave 2 = 40 ticks on 201k (delta ~-6k) — more effort, less result -> then growing green delta = genuine upside break.
- Idea 3 false break signs: delta shift with cluster spike, bounce off round number, bearish context. Bitfinex crypto: up-break with green delta spike near 9600 and close at lows = trap, then sell cluster -> drop.
- Idea 4: small traps before real move (dip before rally / upthrust before drop) reveal true direction; sell spike at breakdown below 1500 after bull traps above 1495/1490 = continuation. Data: DELTA + FP.

## 35. Price or volume — which comes first
URL: https://atas.net/ru/blog/cena-ili-obem/ (2014-08-19)
- Essay: both equal. Example: strong up move, small pullback, another strong up bar on low volume = no sellers/no resistance -> don't short until resistance & selling visibly rise. No rules/numbers. Data: OHLCV.

## 36. Signs of weakness: who pushes price and why
URL: https://atas.net/ru/blog/kak-uvidet-priznaki-slabosti-uchastnikov-ryinka-kto-tolkaet-tsenu-i-zachem/ (2020-12-23)
- Tools: freeform volume profile (max-volume level gets retested), Delta & Volume per bar, OI (MOEX accumulation in triangles).
- ES 5-min case: max-volume level ~2850; triangle break; bounce ~100 ticks to 2875. Short: limit sell at max-volume level 2872; confirmation: extreme buying delta at 2872 with no follow-through (buying climax); target >= 2x stop (example target 80 pts, stop 40 pts); exit fully/partly at 2850 retest. ES tick 0.25 = $12.50.
- Rules: don't enter a breakout right at the level — wait for pullback; don't chase a mostly-finished impulse; don't enter if an untested high-volume level lies ahead; expect bounces from max-volume levels; winner = direction price leaves the max-volume level; repeated tests raise break odds; mirror levels; max 2% deposit drawdown (corporate policy example); session effects.
- RTS: support 110700 false break, return next session (move into balance zone). No stats. Data: FP (profile) + DELTA (+OI).

## 37. Trading everything that moves: 3 examples explaining price behaviour
URL: https://atas.net/ru/blog/torhuem-vse-chto-dvyzhetsia/ (2020-07-14)
- Trend = rising highs & lows (HG copper 30-min). Probability framing only.
- Ex1 WTI 5-min: Volume + Daily Lines (prior-day levels) + Big Trades auto-filter (green squares large buys, red large sells, size ~ contracts). Large market sells that fail to push price lower = passive limit buyers absorbing; then market buys + rising volume -> up.
- Ex2 NVTK 1-min: Smart DOM (executed + resting); price hovered above a large limit near day low, then broke and fell (break of prior-day low triggers stop cascades); long lower wick after a sharp break does not mean selling is over (liquidity void bounce then another drop).
- Ex3 soybeans TPO (POC extended, single prints extended): 3 overlapping value areas = balance; double-distribution day with sellers' single print. Next-session scenarios: (a) open below prior VA -> short at single print if price can't hold above it, else short ~870 (centre of low-volume node), target prior day low, stop at/just above single print; (b) open inside VA and fails to hold above POC -> short, stop above VA top; (c) open inside VA and holds above POC -> long, target prior highs, stop below POC. Outcome: (a) played. No stats. Data: OHLCV + TPO; FP/DOM for ex1-2.

## 38. Volume trading: dancing to the market's rhythm
URL: https://atas.net/ru/blog/torgovlya-po-obemam-tanec-v-ritme-rynka/ (2018-02-15)
- Metaphor piece: rising volume = institutional interest/momentum, falling volume = slowdown/consolidation. Tools: Market Profile (TPO, 1-day) + Volume histogram on 6E 30-min. No rules/numbers. Data: OHLCV.

## 39. Up-Thrust pattern for aggressive trading
URL: https://atas.net/ru/blog/pattern-up-thrust/ (2019-01-08)
- Up-Thrust (as described here): wide bullish candle on very high volume, then decline; often around news (NFP); can be a trap for buyers and a shakeout for shorts.
- Tools: Cumulative Delta (session, Bars mode); Cumulative Trades chart filtered "from 20 to 0" (only trades >= 20 contracts); cluster mode with delta.
- 6EM8 case 11 Apr 2018: after the UT, CD shows more selling but no climax, price holds a narrow range above UT level (seller trap); 10:07-10:17 MSK series of aggressive sells >20 contracts; ~2h later price rises into earlier aggressive-buyer zone, short stops triggered, CD falls during stop execution = UT climax / big player filled. Five stages: UT, high-volume confirmation, first large aggressive sells, position built from crowd stops, profit-taking.
- Advice: wait for the climax before trading. No entry/stop/TP. Data: DELTA + tick prints by size.

## 40. Imbalance: what it is, how to find and trade it (part 1)
URL: https://atas.net/ru/blog/kak-nayti-i-torgovat-imbalans/ (2019-02-19)
- Calculation: diagonal — Bid at price P vs Ask at P+1 (sell imbalance, red, left), Ask at P vs Bid at P-1 (buy imbalance, green, right). Ratio = larger/smaller (e.g. 116 vs 26 = 446%). Example threshold 300%; ATAS default 150%; optimum depends on instrument/TF.
- Charts: Reversal 1/10, 10-min, Delta 500, Tick 500.
- Setup 1 reversal at significant level (day high/low, S/R, VA edges, POC) — lowest risk: opposite imbalance at the level (sell imbalance at day high / buy imbalance at day low); multiple or >= 3 consecutive levels stronger; no more same-colour imbalances after trend move; delta with long wick (contest); bar POC moving against the trend; equal POCs on adjacent bars = future S/R; high volume without imbalance = standoff.
- Setup 2 range: range forms when price repeatedly fails at a level; breakout usually in prior-trend direction; multiple negative imbalance at lower edge = likely break down.
- Setup 3 trend confirmation: no opposite imbalances during move; 4-5 bars closing at new extremes; thin bars (fast move); multiple imbalances; POC migrating with trend; thin imbalance zones later S/R on pullbacks.
- Setup 4 trapped traders: green imbalances at bar highs = trapped longs -> resistance; red at lows = trapped shorts -> support.
- RTS RIH9 reversal 1/10 examples. No entry/stop/TP/stats. Data: FP.

## 41. Footprint strategy: WTI crude
URL: https://atas.net/ru/blog/strategiya-ispolzovaniya-futprinta-na-primere-light-sweet-crude-wti/ (2018-06-07)
- CL tick $0.01; delta bars 300 contracts.
- Ex1: price fell 66 cents, bounced at $32.10, tested twice with heavy sells without breaking (absorption), after consolidation the 2nd attempt broke $32.10 (absorber gave up).
- Ex2: fast rally with little supply; at 18:03:09 wider bar where supply overwhelmed demand closing negative delta; later aggressive buy blocks (18:45-18:46) covered only a few prices = supply absorbing demand in narrow range -> failed breakout at highs; trapped large buyers fuel a decline. No rules. Data: FP + DELTA.

## 42. Analysis of a large trade on MOEX index futures
URL: https://atas.net/ru/blog/analiz-krupnoy-sdelki-na-rts/ (2019-12-05)
- Tools: OI (MOEX legal entities = smart money vs individuals; not reliable alone), daily close-only bars, Volume + MA (above MA = high volume), Delta, VSA (spread/volume/close), tape filter >= 200 contracts, Stacked Imbalance (standard settings).
- Daily VSA long setup: consolidation after a large purchase; (1) high-volume down-bars closing off their lows = hidden limit buying; (2) lower-volume down-bar tests point-1 lows, following bars lower volume, price above range low; (3) down-bar with lowest volume at range upper boundary; (4) trigger = bar closes above the consolidation and above bar-1 high -> long. Stop not given (stop under lows = too wide; cautious = wait retest of the large-trade level).
- Largest print at 272800, OI +376 (188 new longs/188 new shorts), buyer used market orders. Stacked imbalance + OI interpretation (sell imbalance with positive delta and rising OI = limit sellers capping). Don't mechanically sell red / buy green imbalances. Lowest volume in a month = no supply -> second sell-imbalance zone acts as support. Data: OHLCV + DELTA + FP + OI.

## 43. Open Drive: trading the open
URL: https://atas.net/ru/blog/opendrive-kak-torgovat-na-otkrytii/ (2020-05-05)
- Opening types vs previous day's value area (Dalton): Open Drive (opens outside VA, one-way move without meaningful pullbacks -> trend day; trend days < 10% of days; don't fight it); Open Test Drive; Open Rejection Reverse (opens outside VA, falls back in, range extends one way); Open Auction In Range; Open Auction Out of Range. Initial Balance = first hour.
- Crabel 5-min patterns: EE1 = first 5-min bar opens near one extreme, closes near the other; range widens, consolidation, then directional move (weakened if sharp high-volume wide reversal against bar 1). EE2 = same but first-bar volume significantly above same-time bar average of prior 15-20 days (example used 10 days) -> needs consolidation then trend day. Failed early open = reversal on bars 2-3 with rising volume -> counter trade (risky). Upthrust-like open = first bar opens outside prior VA and closes inside -> price likely stays in that VA.
- Si (USD/RUB) 5-min EE2: huge first bar open-low close-high, consolidation on falling volume holding above first bar midpoint -> buy at first-bar high after consolidation, add on pullbacks (pullbacks with flat/falling OI = profit taking). Sberbank fut 5-min failed open with Smart Tape filter >100 contracts; Sberbank gap open, bar 2 engulfs bar 1 and closes below its low -> short, stop a few ticks above VAH. Targets not specified.
- Advice: know average volume over prior month, mark levels pre-open, watch one instrument. Data: OHLCV (+ volume by time-of-day) + DELTA + OI.

## 44. Trading in high volatility: a real story
URL: https://atas.net/ru/blog/treyding-v-usloviyakh-povyshennoy-volat/ (2020-04-11)
- Risk essay (2014 RUB crisis lost deposit; 2020 crash). Rules: leverage max 1:2; never trade against trend; tighten risk in high volatility; no leverage until volatility normalises; stop trading if RR can't be maintained; avoid overnight (gaps); RR >= 1:4 normally (widening stops degrades to 1:2 / 1:1); 4-5 leveraged losers can wreck an account. No setups. Data: n/a.

## 45. How a big player accumulates a large position
URL: https://atas.net/ru/blog/krupnyi-yhrok-nakaplyvaet-bolshuiu-pozytsyiu/ (2020-07-21)
- Cycle: trend end -> accumulation range -> new trend. Daily EUR futures.
- Healthy downtrend: lower lows/highs, closes near lows, daily POC below previous POCs. Ending signs: non-trending candles, false breaks of extremes with long wicks, POC stalls -> protect stop, stop new trend entries.
- Reversal: POC moves above prior days' max-volume levels; new high without new low; close near high.
- Accumulation: POC alternates in a narrow band, many inside bars with long wicks, intraday false breaks -> trade range edges intraday to the opposite side, short targets; daily trend systems do poorly.
- Breakout: single-direction trend candle closing near its extreme; POC moves below prior POCs and range low (for down); cumulative delta confirms -> enter in breakout direction, no fixed TP, trail stop behind daily extremes.
- Claim (illustrative): ~60% directional accuracy + risk/capital management can be consistent. Data: FP (daily POC) + DELTA.

## 46. Golden Cross: classic vs cluster charts
URL: https://atas.net/ru/blog/golden-cross/ (2021-12-09)
- Rule: SMA50 crosses above SMA200 = buy (Death Cross = reverse). No stop/TP. ES daily cross < 1/year; example near 3145 under resistance -> wait pullback with RSI near oversold. BTC daily May 2020 cross -> triangle breakout with close above upper line + rising volume. BTC Sep 2021 cross: entry near 42,000 timed with footprint + Speed of Tape in Delta mode (shift negative->positive, selling speed falls, large green clusters).
- Forum ideas (untested): anticipate the cross; longer SMA50 below SMA200 before the cross -> more potential.
- Claims: S&P ~6.9%/yr 21st century (market return); "confirmed by statistics" on S&P (no numbers); author estimates intraday forex SMA50/200 edge ~0, negative after commissions (opinion). Data: OHLCV (+DELTA/FP for timing).

## 47. Shooting star pattern traded with footprint
URL: https://atas.net/ru/blog/torgovlya-po-patternu-padayushaya-zvezda/ (2024-08-15)
- Definition: after uptrend, small body near the low, upper wick >= ~2x body. Confirmation: next candle closes below the star's body; higher volume strengthens. Entry: short after confirming candle closes. Stop: above star high, risk <= 2% of capital. TP: prior lows / Fibo or 2x stop; partials, trailing.
- Footprint refinements: Cluster Search marks large buy clusters in the upper wick (trapped buyers) — threshold not given; delta spike that fades; DOM Levels; VSA No Demand (low-volume up candle).
- Examples: YM daily 15 May 2024 after break of ~40,000 (trapped buyers/stops above); CL daily April 2024 (test of support ~84.60, No Demand); ES intraday 15 Jul 2024 spike above prior-day high closing near lows -> large green cluster = resistance, short next candle; LTC with DOM Levels ~69.30; 6E daily star at HVN 1.089 + 3-min footprint (zero market sells/buys, negative delta close, news); BNB/USDT at $600 with fading delta spike + trapped green clusters.
- Stats cited: Bulkowski bearish reversal 59%; star after wide white candle in uptrend continued up 61%; CandleScanner (S&P500 stocks daily 1995-2015) false signals 18.7%, large profit probability 27.4-36.4%; frequency 2.7% of candles. Daily TF described as best. Data: OHLCV (+FP/DELTA/DOM refinements).

## 48. Inside bar traded with footprint
URL: https://atas.net/ru/blog/chto-takoe-insajd-bar-i-kak-ego-torgovat/ (2024-08-15)
- Definition: prev Low < current Low AND current High < prev High. Variants: double inside bar (two consecutive inside the mother bar), triple (rare; flat or too small TF).
- Breakout: buy above IB high / sell below IB low; stop at opposite side of IB (costly if IB wide); TP 2x stop or nearest S/R or trailing. Confirmation: strong green clusters on approach to resistance; test of previous candle's POC as lower-risk early entry. BTC/USD 4h IB + 15-min footprint (~53,200); NQ short on break of IB low with profile bulge + red clusters; CL 1h breakout then retest entry where green clusters show buyers; S&P 1-min triple IB with fading buyers and delta sign change.
- False breakouts: NQ 10-min breakdown of IB in context of a stop-hunt spike through 18400 that closed back above -> lower priority / trade the false break.
- Backtest (done with ChatGPT): BTC/USDT Binance Futures 10-min, 100 days, 1916 inside bars; buy-stop above high & sell-stop below low; if both hit = loss; else exit at close of next candle -> avg ~ +$27.67/trade on 1 BTC BEFORE costs, ~50% win; article concludes mechanical IB trading unlikely profitable after costs. Data: OHLCV (backtest); FP + DELTA for discretionary filters.

## 49. How to trade profitably with footprint charts
URL: https://atas.net/ru/blog/footprint/ (2020-05-27)
- 25 cluster variants (bid/ask volume, trades, time at price). Imbalance diagonal, default 150% (examples 400% on ED EUR/USD MOEX, 300% on Walmart). Delta, OI (MOEX intraday only), TPO profiles (prev/current day), VWAP ("fair value"), Smart DOM/DOM Levels for resting limits.
- Extreme-signals (trade at extremes for small risk): (a) "single print"/very small volume at a high or low (~1-9 contracts, instrument-dependent) = weakness/exhaustion; (b) large volume at the extreme where price stalls = limit absorption (size found empirically); (c) imbalances at the extreme = trapped traders. Reference extremes: prior-day H/L, prior VA edges, multi-TF S/R, session H/L, Fibo.
- ED 5-min: short at bar 3 — imbalance at top + 279 contracts bought at top level vs 2 below, risk "a few ticks"; long bars 4-5 — sellers trapped at session low, positive delta, level with 1,378 contracts bought holds, risk 5-10 ticks to day low; bar 6 exit longs — 4 contracts at top vs 228 one level below + imbalance + negative delta.
- Walmart: local high = buyer imbalances + single print + big volume at top across two falling bars; 9:40 low = seller imbalances on 3 consecutive levels then higher low 10:30-11:05; 15:10 day high blocked + lower high + growing negative delta. No stats/TP. Data: FP (+OI, DOM).

## 50. Range charts: analysing delta and footprint
URL: https://atas.net/ru/blog/kak-analizirovat-range-grafiki/ (2019-01-03)
- Range charts (Nicolellis, 1990s): bar after a fixed price move, opens beyond prior bar extreme, closes at its high or low; "Range US 2/6" on RTS (Ri), footprint in delta mode.
- Qualitative: good reversal bar dominated by aggressive sellers (plus failed buying attempts); bright green buy clusters that fail to lift price and bar closes below them = bull trap -> continuation down; large delta clusters from volatility spikes = short-term intraday S/R; in narrow balance, trend models fail — wait for range exit; trend models work in imbalance. No numbers. Data: FP + DELTA.

## 51. Trading imbalance levels (Narrow Profile Test)
URL: https://atas.net/ru/blog/kak-torhovat-po-urovniam-dysbalansa/ (2020-09-10)
- Two balance areas (bell profiles) separated by a thin low-volume zone left by a fast move; price returns to the thin zone and is rejected -> trade the rejection (examples shorts after bearish breakout; limit sell orders in the zone, 2 orders). Tools: TPO/volume profile, footprint for imbalance at the test, ultra-fast order-flow chart for timing; mirror levels.
- GAZP hourly (3-day balance, breakdown 20 Aug, 3 later entries), Bitcoin, Si/EUR MOEX. Stop/TP not specified; exit when strong buyers appear. Demo-test advice. Data: OHLCV volume profile (+FP for timing).

## 52. Cluster analysis for beginners
URL: https://atas.net/ru/blog/cluster-analysis/ (2023-10-31)
- Cluster modes: Volume, Trades, Bid/Ask, Delta; >440 combinations; Clusters values divider (crypto); Scale tool; Big Trades; Cluster Search (default highlights largest cluster per candle); Cluster Statistic; Delta.
- Principles: effort vs result; stacked volume = S/R zone; trapped buyers/sellers = future resistance/support; round numbers, stop clusters; mirror levels.
- Examples: ES 5-min buyers defended level with 692 contracts, failed -> lower, short targeting just before that level, resistance ~4143; ES 4h block of 2 clusters >12,000 contracts bought, close well above -> long on return to block (2 retests held); ES daily high-volume zones resistance; PEPE 10-min trapped buyers at round support 0.00115 -> resistance; 6E 4h heavy trading ~1.0555 retest bounce; 6E 10-min large clusters at 1.056 + delta showing weakening sells -> long on bounce, resistance 1.057 Big Sell. Plan on higher TF, enter on lower TF. No stops/stats. Data: FP + DELTA.

## 53. Cluster analysis & VSA: accumulation and distribution
URL: https://atas.net/ru/blog/vsa-akkumulyacii-i-distribucii/ (2019-05-28)
- Accumulation (range at lows): selling climax, springs, supply tests on declining volume (volume ~2-3x lower than the climax bar), asset stronger than its index; "b"-shaped profile. Distribution (range at highs): buying climax / End of Rising Market, weakening up-waves, upthrust, then declines on rising volume and weak No Demand rallies; "P"-shaped profile; shorting early in distribution unprofitable, better near range end.
- Tools: cluster charts, Cluster Search, Zig Zag Pro wave stats, Delta Colored Trades Histogram, imbalance, Market Profile/POC tests.
- Cases: FAZ daily 2010; XBTUSD 15-min (break below 5600); BTC weekly accumulation ~$4,000 -> $5,000; FB from March 2018 ($155/$160); EURUSD weekly 1.23-1.25; JPY 15-min (low-volume test near POC -> short priority; ~15,000 contracts / 24,000 over 19 bars); gold GDM9 MOEX 750-trade bars, round 1300. No numeric entries. Data: FP + DELTA.

## 54. VSA patterns Shakeout and Upthrust
URL: https://atas.net/ru/blog/vsa-patterny-sheykaut-i-aptrast/ (2019-04-23)
- Upthrust: price spikes up and closes at/near bar low ("telegraph pole"), wide/avg spread, high volume = professional selling (low volume = lack of interest); valid after prior weakness (end of distribution, test of resistance); "hidden" UT at resistance without new high.
  - CL range chart 9 Apr 2019: two-bar UT above 64.75 high -> short after 2nd bar close at 64.67, stop 64.84 (17 pts), target = breakout level minus range height = 64.35-0.40 = 63.95 (72 pts), RR ~1:4, hit ~4h later. GBP fut: range 1.3160-1.3090 (70), UT + imbalance, breakdown, target 1.3020 (measured move).
- Shakeout: sharp accelerating drop inside uptrend shaking weak holders; ending signs = declining volume on down bars, fewer new lows, buy clusters below the low. Gold daily 1310->1290 (Monday volume ~2x average, green clusters below 1290, 7 Mar no supply, 8 Mar rising volume, false break of 1300). BTC 4h Apr 2019: false break below 5000 -> long 5050, stop 5000, target = shakeout high + range = 5200+200 = 5400, RR stated 1:3, hit 20 Apr.
- Tools: Stacked Imbalance lines, Volume with delta colouring, tick chart 10,000 trades (ETH BitMEX), range chart, Cluster Search. Data: OHLCV (pattern) + FP/DELTA (confirmation).

## 55. mini-POC test: volume-profile pullback strategy
URL: https://atas.net/ru/blog/torgovaya-strategiya-na-osnove-profilya-obema/ (2024-08-14)
- Steps: (1) volume profile over the move shows transition from balance A to balance B; (2) find a "mini-POC" (small, narrow, clear volume bulge) on the A->B path; (3) wait for price to retest it (alerts); (4) confirm on lower TF with Delta (or range chart, e.g. bearish engulfing Range XV bar + negative delta spike); (5) enter in direction A->B; SL/TP personal.
- Management: if price exceeds the prior extreme in trend direction -> take half, hold rest; if price slices through mini-POC with small bounce that can't move stop to breakeven -> stop out.
- Examples: BTC daily balance A ~$52k -> B ~$62k (7 Feb-3 Mar 2024), mini-POCs ~$57.0k and ~$59.2k, >$10k rise after tests; gold ~$2353; ES daily cluster Scale=10 (late May tests); AAPL $186.60 (23 May 2024 -> $190/$200+); FDAX short mini-POC just below 18750 (3 Jun 2024). No stats; clean setups infrequent. Data: OHLCV volume profile + DELTA.

## 56. Three types of Market Profile signals for reversal strategies
URL: https://atas.net/ru/blog/tipy-signalov-dlya-razvorotnyh-strategij/ (2024-08-02)
- Market Profile indicator: volume/trades/delta/bid-ask profiles, TPO option, auto POC & VA, extend until touched, Scale grouping, freehand profile.
- Signal 1 POC bounce: mark prior session/day POCs; wait test; lower-TF confirmation; enter for bounce; stop beyond the level; target > risk. NQ 15-min Euro-session balance 17150-17190, US-session POC test ~17170 -> long; CL 30-min prior-day POC (missed by 1 tick).
- Signal 2 "step" bounce: edge where wide profile rows turn abruptly narrow; NQ 15-min steps 17441.50 / 17551.50 (bounced repeatedly); FDAX 15-min lower step of higher balance B 16636 = with-trend entry.
- Signal 3 thin-profile imbalance level: area of very fast move (no opposing side); BTC Binance 4h 40427.5 (SEC ETF) bounced twice; 6E 5-min 1.09345 resistance next day -> shorts.
- First test stronger than repeated tests. Confirm with clusters, Cluster Search, Big Trades, Speed of Tape. Profile period: 15-min/1h short-term, D/W longer. No stats. Data: OHLCV volume profile (+FP/DELTA confirmation).

## 57. How footprint charts work (modes & patterns)
URL: https://atas.net/ru/blog/kak-rabotayut-grafiki-futprint-rezhimy/ (2024-03-15)
- Modes: Volume (6 variants), Trades, Bid x Ask, Delta. Largest cluster per candle highlighted by default.
- Patterns: Buying/Selling Exhaustion (footprint thins toward the trend extreme: fewer trades at the highest prices in an uptrend) -> flat or counter move; Balanced footprint (bell-shaped volume, heaviest mid) -> sideways; P- and b-shaped (context dependent; CL daily b-profile ~72.50 = early bullish reversal confirmed by selling exhaustion 2 days later; gold daily P); Buying/Selling Pressure (narrow thin profile with strong delta; ES breakout above 5212 with ~863 market buys triggering Stacked Imbalances); Reversal footprint (delta colour/aggression flips; NQ 10-min; index 5-min seller near 5247; BTC Binance 10-min below $70k, rally from ~69,500).
- No rules/stats. Data: FP.

## 58. How to find an entry with footprint
URL: https://atas.net/ru/blog/kak-ispolzovat-futprint/ (date not shown)
- Footprint TRADES display coloured by DELTA. Gold, ultra-short TF.
- Sell spike at 1227 a few ticks below prior low without follow-through = buyer stops + small sellers absorbed by large limit bids -> long (price may never return). Then buying burst through resistance (prior local high + VAH) = break; broken resistance becomes support. No trigger/stop/TP. Data: FP.

## 59. Regular chart or footprint?
URL: https://atas.net/ru/blog/futprint/ (2014-08-01)
- Intro: footprint shows bid/ask volume per price, largest accumulations, which side wins at each level; 5-min comparison. No rules. Data: FP.

## 60. Market inertia: identify activity and trade the trend
URL: https://atas.net/ru/blog/inertsionnost-ryinka/ (2021-03-11)
- Big players can't enter/exit at once -> impulses persist. Dow three trends; TF sets H4/M30/M5 or D/H4/H1; trend by any classic tool (e.g. MA, settings not given); trade only when all three agree.
- Speed of Tape: colours bar where the tape accelerates; modes ticks/volume/sell/buy/delta; tune per instrument (example "Volume"; values not given).
- Long (6E, M10, early EU session): entry after close of first Speed-of-Tape-highlighted candle in the direction of all three trends; stop below that candle low (or technical stop/beyond nearby level); trail under new candle lows or under footprint volume nodes; no TP. Short mirror: first impulse after EU open, trail above highs. No stats. Data: OHLCV (+tick rate; FP nodes for trailing).

## 61. Footprint strategy: E-mini Russell 2000
URL: https://atas.net/ru/blog/footprint-e-mini-russell-2000/ (2018-05-08)
- Charts suggested for RTY: tick 377 (main), tick 233, volume 1000, delta 250; Delta + Cluster Statistic panels; prior-day VAH.
- General volume rules: important highs/lows form after relatively high volume; retest of an extreme on LOW volume -> level likely holds; retest on HIGH volume -> likely breaks; volume rises with trend, falls on counter-trend moves; close location within bar matters.
- Setup (long): falling "b"-shaped bar makes a false break of prior-day VAH (dips below), heavy volume at base of the next rising bar (sellers active), bar closes back above VAH (sellers trapped), followed by series of positive delta bars -> long; take partial/full profit after a sharp rise. No stop/entry price. Data: FP + DELTA.

## 62. Footprint strategy: gold
URL: https://atas.net/ru/blog/strategiya-ispolzovaniya-futprinta-na-primere-zolota/ (2018-06-18)
- GC COMEX; volume peaks around London open. Delta bars 200 / 100. Daily value area (reliable only after first 1-2 hours of session).
- Consolidation breakout bias: count delta sign of bars inside range (red bars even small ~60 -> expect downside break); sign matters more than size (big traders accumulate in the range).
- Long from VAL support in trending market; short from VAH resistance when upmove stalls and aggressive sellers push back -> target VAL. No triggers/stops. Data: FP + DELTA + volume profile.

## 63. Volume trading: add acceleration
URL: https://atas.net/ru/blog/torgovlya-po-obemam-dobavte-uskoreniya/ (2018-01-18)
- Market Profile (TPO, 1 day) + Volume on ES M30 (August). POC = strong acceptance, price returns to it.
- Observations: 2 days of consolidation before moves; moves began when price returned to prior day's POC/high-volume range; volume exhaustion: falling 30-min bar ~333,809 contracts, next falling bar ~25,072; new lows on 18 Aug (~280,722) and 21 Aug (~167,704) on lower volume -> reversal 22 Aug. Don't chase if price runs past your limit. No rules. Data: OHLCV + profile.

## 64. How to build a crude oil futures strategy
URL: https://atas.net/ru/blog/torgovlya-fyuchersami-na-syruyu-neft/ (2024-05-16)
- Specs: CL 1,000 bbl, $10/tick (overnight margin ~$6,600, intraday ~$1,625); MCL 1/10, $1/tick (intraday ~$165). Tools: Market Profile & TPO, Magnifier (M), Range XV, DOM Levels, Smart DOM/Tape.
- Short (MCL 5-min): day-1 high-volume zone $79.10-79.20; day 3 rally back above $79; Magnifier shows ~61 contracts bought but price fell -> short $79.05, stop $79.40 (35 ticks), target $78.50 (55 ticks), hit.
- Long (MCL 5-min): day-1 HV zone $82.80-83.00, day-3 pullback to ~$83, large sell cluster 52 then ~half that, price rose after each -> long ~$83, TP option prior-day POC ~$83.90.
- Sizing: on $500 account short = +11% potential / 7% risk ("extremely aggressive"; guideline 2-3% risk). Data: FP + profile.

## 65. Top-5 tips for reading order flow
URL: https://atas.net/ru/blog/kak-chitat-potok-orderov/ (2019)
- Tools: Smart DOM (limits — often misleading), Smart Tape (with Up/Down tick column), Spread Tape, footprint, delta & CVD (works better on less volatile markets than oil), ZigZag Pro (15-tick reversal), OI, volume profile, round/extension markers.
- Patterns: absorption; exhaustion at highs (only 22 market buys at the top vs 614/932/786 during the rally) + delta divergence (new price high, delta not; 48 buys at the high); liquidity vacuum (bounce after sharp move through emptied book is not a real counter-trend).
- CVD reversal: aggressive = enter on CVD reversal (ZigZag 15 ticks); cautious = wait for (a) highest up-wave volume since session start (buyers appear), (b) lowest pullback-wave volume since session start (sellers gone), (c) delta rising (~+6,000 contracts between points) -> enter on pullback. ES range 4 / 2000-tick.
- MXU9 DOM/tape short: OI up + delta +~100 at one level + buying prints on downticks -> longs trapped (280925 -> 280450; delta 263 -> 148, 18:02-18:43).
- Profile breakout: trade initiative breakouts from balance when profile step changes sharply; narrow balances break faster. No stops/stats. Data: FP + DELTA + DOM + OI.

## 66. Footprint basics: how to read and trade clusters
URL: https://atas.net/ru/blog/kak-torgovat-footprint/ (2024-02-21)
- Settings: Content (10), Mode (7), Color scheme (9) = 630 variants; Additional Footprint layer; Magnifier; Scale (e.g. 200 for BTC) and value divider (/100).
- Concepts: effort vs result (strong buying that doesn't extend a rally = end of uptrend); failed breakout closing back in range traps late traders, level flips (ES ~4968/4970); absorption at key levels; imbalance zones become future S/R (Stacked Imbalances); failed breakouts -> range, new imbalance needed for trend. BTC Binance 60-min (~42,500, 629 BTC cluster). No rules. Data: FP.

## 67. Learn to read footprint from scratch
URL: https://atas.net/ru/blog/uchimsya-chitat-futprint/ (2017-07-18)
- BidXAsk footprint + Cluster Statistic (range, volume, delta per bar).
- Three pattern families: (1) intrabar — darker shades = imbalanced flow, runs of same-colour cells = directional, near-equal bid/ask = balance, extreme inequality = possible demand/supply peak; (2) end-of-bar volume nodes — where volume sits (near open/close/bell), low-volume nodes matter, non-zero volume at bar extremes -> retest likely, ignore nodes on very low-volume bars; (3) multi-bar — failed auction (little activity at the extreme, volume collapses), POC migration bar to bar = trend, delta divergence (price moves, cumulative delta doesn't).
- Example: strong buy cell 768 sells / 1,822 buys then only a one-tick advance with sharply lower volume, buying turns into selling below = failed auction — valid entry only at a significant level (prior-day extreme, multi-day range edge, VA top). "Where" = profile/levels, "when" = footprint. Data: FP.

## 68. Cumulative Volume Delta (CVD) — full guide (CVD Pro)
URL: https://atas.net/ru/blog/cvd-pro/ (2023-07-28)
- Delta per bar = ask volume - bid volume (1,200-900=+300); CVD = running sum (300 then -500 -> -200).
- CVD Pro (ex Market Power): min/max trade-size filter (max 0 = no limit), default 1-day window; CVD Pro Multi with 5 filtered lines (e.g. 1-2 / 3-15 / 16+ contracts on NQ; 0-10/10-100/100-500/500-1000/1000+; ETH excludes < 1 ETH; LTCUSDT min 2,000).
- Signals: rising price + rising CVD = buyer initiative; uptrend price HH without CVD HH = exhaustion; CVD HH without price HH = absorption by limit sellers (mirror in downtrend). Bullish divergence (price LL, CVD HL); bearish (price HH, CVD not); hidden divergence (price HL & CVD LL, or price LH & CVD HH) = continuation; flat CVD at start of decline falling at its end = climax.
- NQ range chart Tesla Q2 (20 Jul 2023): small traders bought the dip, large traders followed trend; GC large-volume line dropped sharply at daily low. Context only, no entries/stats. Crypto OK if feed classifies aggressor; spot FX has no tape. Data: DELTA + trade-size (tick prints).

## 69. Automated trading strategies (bots)
URL: https://atas.net/ru/blog/automated-trading-strategies/ (date not shown)
- ES breakout bot example: buy 1 contract when price breaks previous session high AND cumulative delta rising; TP +8 ticks or exit if delta turns negative while price stalls; hard stop 6 ticks; risk <= 0.5% of account/trade; stop bot after 3 losing trades in a day. TF not given.
- Families: trend following (MA cross + delta/volume confirmation), mean reversion (price far above Value Area while participation falls -> fade), momentum breakout (volume surge through level, footprint+delta filter), arbitrage, market making (heatmap/DOM), scalping (Smart DOM/tape speed). No stats; many bots unprofitable. Data: DELTA (+profile, DOM).

## 70. NQ futures order-flow guide
URL: https://atas.net/ru/blog/nq-futures-order-flow-guide/ (2026-10-02)
- NQ $20/pt, tick 0.25 = $5; MNQ $2/pt. Tools: Bid x Ask footprint, DOM/Smart DOM (filled/pulled/reposted), cumulative delta (divergence alone not a reversal), VWAP (anchor in advance; one touch not an entry), volume profile, Market Replay, journal.
- Absorption long: heavy selling at support with little further decline -> entry when price recovers and breaks local high formed after the test; stop below held low; target just before nearest resistance.
- Exhaustion short: return to prior high, buying fails to lift price -> entry after turn down and break of local support; stop above high; target near next demand zone (a pause is not exhaustion).
- Breakout long: break of resistance, pullback holds above -> entry when buying resumes; stop below pullback low; target before next resistance.
- Rejection short: failed close above prior high, quick return below -> entry after failed retest from below with sellers resuming; stop above retest high; target support inside prior range.
- Pre-session plan: events (CPI, NFP, FOMC, earnings), zones (prior-day H/L, overnight range, profile zones), context vs range & VWAP, confirmation, verify RR. Risk: size by stop; example $20k, 0.5% = $100, 12-pt stop -> NQ $240 too big, 3 MNQ = $72; min target 2R (24 pts); session loss limit. NQ vs ES ($12.50/tick, $50/pt, deeper book). No stats. Data: FP + DELTA + DOM.

## 71. Break-and-retest with order-flow confirmation
URL: https://atas.net/ru/blog/break-and-retest-strategy/ (date ~2025)
- Steps: (1) level tested several times; (2) anticipate break (delta spike / No Demand); (3) confirm break: candle closes beyond level + 1-2 more candles hold, or delta spike / thin profile with accelerating price; (4) wait retest (classically on declining volume; may not come — don't chase); (5) retest confirmation (pin bar/engulfing/hammer, effort vs result, lower TF, heatmap); (6) entry on lower-TF confirmation or footprint sentiment flip (bright buy clusters that fail to lift price replaced by bright sell clusters).
- Stop: beyond lower-TF reversal formation or beyond footprint zone where sentiment flipped. TP: >= breakout impulse size, RR 1:2-1:3, or trailing.
- Examples: ES failed break/retest (range-projection target already met); GC hourly ~$3,500 distribution, 3,470 flip, Balance_1->Balance_2; BTC Binance hourly ~112k signals A (short) and B (long; stopped then rallied). ATAS "Breakout and Retest Signals" indicator finds candidates only. No win rate. Data: OHLCV (+FP/DELTA/DOM heatmap).

## 72. ES order-flow trading: footprint setups
URL: https://atas.net/ru/blog/es-order-flow-trading/ (2026-09-18)
- ES $50/pt, tick $12.50; MES $5/pt; cross-trading ES->MES. Footprint imbalance diagonal (examples 5.3x, 5.9x, 4.1x; no fixed threshold). Value Area 70%. Delta example 800-500=+300. MBO Bundle (Rithmic): Iceberg Tracker, Sweeps Tracker, Stop Runs Tracker. Options tools (OI, GEX).
- Setup 1 absorption long: 5-min support 7645-7648.50; M1 footprint: aggressive sells fail to make new low on retest; next candle closes up with positive delta -> buy stop 7651.00 (1 tick above that candle high), stop 7646.00 (1 tick below retest low), target 7658.00 (HVN of prior down-move) — RR ~1.4.
- Setup 2 delta divergence short (M1): price higher high while CVD below earlier peak; wait for M1 close below the trough between highs (7727-7728) -> limit sell on return 7727.00, stop 7735.75 above 2nd high, target 7715.00 before support — RR ~1.37.
- Setup 3 failed auction / false breakdown long: 5-min support 7680-7683 broken then reclaimed; zone holds on second return, positive delta on recovery, pullback stays inside zone despite selling -> buy 7683.75 (1 tick above pullback high), stop 7681.50 (1 tick below pullback low), target 7695.00 — RR 5.
- Reading process: zone on 5-min + profile -> absorption -> imbalances at test -> fading pressure (lower volume, delta near 0); invalid if sellers push below and recovery fails. No stats. Data: FP + DELTA + DOM (+MBO).

## 73. E-mini Dow (YM/MYM) guide
URL: https://atas.net/ru/blog/e-mini-dow-futures/ (2026-09-04)
- YM $5/pt (tick = 1 pt), MYM $0.50/pt; Globex hours; active window 9:30-11:00 ET. Size from stop distance and dollar risk.
- Example (TF not given): breakout above resistance ~53,400 on high volume + strong positive delta; POC 53,386 -> limit buy on POC retest (or alert + footprint confirmation: market sells absorbed at POC, test candle closes above the high-volume zone); stop below swing low 53,205; target prior swing high 53,778. No stats. Data: FP + DELTA + profile.

## 74. Sell-side liquidity sweep: CVD divergence, OI and footprint
URL: https://atas.net/ru/blog/sell-side-liquidity-sweep/ (2026-11-02, guest)
- BTCUSD@Bybit inverse perp, H1. Settings: Cumulative Delta (no session reset, line), OI (cumulative, candles), Cluster Statistic (delta, session delta, volume), footprint Delta Profile / Bid x Ask full row, Scale 100 ticks (= $10 rows).
- Procedure: define the reference low first; sweep bar = low below reference; recovery only if the bar CLOSES above reference; confirmation window = next 2 completed H1 bars close on the same side (author's example choice, not universal); compare price vs CVD at the same timestamps (divergence before/after recovery); split OI into approach / break / recovery phases; check where selling printed in footprint relative to the level.
- Oct case (recovery): ref low 80,534.2; sweep bar 8 Oct 19:00 low 80,303.0, close 80,650.6, vol ~30M, delta ~-15M; next 2 bars closed above; at 21:00 price higher but CVD lower (bullish divergence); OI fell ~18:00-22:00 (positions closing) then rose; one row ~7M bid vs 138K ask = absorption. Wider chart later shows price going back below.
- Sept counter-example (acceptance): ref 85,040.1; break bar low 83,801.8, close 84,461.2, vol ~156M, delta ~-44M; next 2 bars closed below with new low 83,449.1; CVD and OI declining; a later price-CVD divergence but price stayed below -> no reversal.
- No entry/stop/TP; no single tool confirms. Data: DELTA + OI + FP.

## 75. Volume Profile + order-flow reversal strategy on NQ
URL: https://atas.net/ru/blog/volume-profile-strategy-nq-futures/ (2026, guest)
- Context: compare last RTH session profiles (VAH/POC/VAL); value migrating lower (each POC below the previous) = short bias; zone from previous session HVN/LVN/volume ledge (Zone A 30,079-30,109); weekly profile/TPO single prints as context.
- Settings: ATAS Absorption (Ratio 350, Stacked Levels 1, Min Volume 50, Days Look Back 90); Speed of Tape (Ticks, 3 s, Autofilter on period 10, Trades filter 150, Length 5); Big Trades (1-min Autofilter Medium; on 1,000-volume chart min 50); Cluster Statistics; CVD; Fixed Range Volume Profile from NY open to the decision.
- Short: price reaches Zone A (~12:42), Absorption flags, footprint 254 bid / 122 ask, total 2,827, delta +39 with no up-move; waited 17 min; confirmation = sell volume expands, clearly negative delta (next minute vol 1,011, delta -155), break of short-term structure below the zone -> entry 30,058.25, stop 30,102.25 (44 pts, inside zone), TP 29,957.75 = POC of NY-open-to-entry fixed range; RR ~2.28. CVD made a higher 2nd high while price made a lower 2nd high.
- Invalidation: no expansion / neutral delta; close and hold above 30,109; false breakdown closing back above 30,079 with positive delta. No stats. Data: FP + DELTA + profile.

## 76. Auction Market Theory in practice: top-down VP to footprint execution
URL: https://atas.net/ru/blog/auction-market-theory-trading-example/ (2026-11-16, guest)
- Process: what the HTF settled (HVN = acceptance, LVN = imbalance), what is open, if-then scenarios, execution on LTF order flow.
- Settings: rolling session profiles 20 and 5 sessions (18:00-17:00 ET, 2 ticks/row, 70% VA); monthly profile 12 months (4 ticks/row); market-generated levels (PDH/PDL RTH and Globex, prior week/month H/L/mid, opens, Initial Balance H/L/mid, opening-range extensions e.g. OR -0.5x); EMA ribbon slope; footprint in volume-profile mode with heatmap; per-bar delta; 150-contract volume bars on gold for execution.
- Gold GCZ6 25 Sep 2026: N1 node 4,320-4,331 near 5-session VAL 4,323.6. Scenario A (rebid): return to N1, sellers fail to extend -> conditional long, reduce near premarket high ~4,352; stop 4,326.9 behind the last large sell-delta cell (~4,327) — stopped out. Scenario B (failed recovery): N1 lost and not reclaimed -> short on pullback after failed retest 4,316-4,319, stop 4,319.9 behind buyers marked at delta +83; invalidation = sustained bids back above the node; TP not specified. Scenario C: no reaction -> no trade.
- Principle: stops behind the most recent offside participants' orders, not generic swings. No stats (author: AMT is a method to look for an edge, not an edge). Data: FP + DELTA + profile.

## 77. VWAP strategy confirmed by footprint, delta and Big Trades
URL: https://atas.net/ru/blog/vwap-trading-strategy/ (2026-11-24)
- Settings: VWAP/TWAP (Daily in step 1, Weekly for 24h BTC; volume Total; source HLC3; bands hidden); footprint Bid x Ask volume-profile with candle POC outlined; Imbalance Rate 150 (300 stricter); stacked = 3+ consecutive; extra footprint Delta profile; Candle Statistics delta; Big Trades cumulative-trades mode with autofilter.
- Setup 1 absorption on VWAP retest (long): sell pressure into VWAP with (stacked) sell imbalances; next candle fails to break and hold below VWAP; buy imbalances appear; candle closes bullish above its POC -> long; stop below the absorption zone at VWAP; example RR ~2:1 (BTC perp 5-min).
- Setup 2 failed bullish retest (short): after a breakout (delta +831) the retest candle is bearish (delta -196); repeated failures to close above VWAP; short on sell-controlled negative-delta candles; stop above the failed attempts' highs; close and hold above VWAP weakens the idea.
- Setup 3 Big Trades: big buy print (ES 361 contracts) on the VWAP breakout absorbed, candle closes back below VWAP -> short after the close; big print far from VWAP ignored. Long: VWAP holds, bounce, big buy 259 on next candle -> long, stop below VWAP (tighter under big-trade candle), second entry if a pullback to the 259 level holds.
- Rules: opposing big print -> wait one candle, act only if absorbed; conflicting signals -> stay out. Skip: chop around VWAP, around CPI/FOMC/NFP, illiquid/holiday sessions. Stop at invalidation; check nearest target and RR. No stats. Data: FP + DELTA + tick prints.

---

# Synthesis (group 7)

Recurring building blocks across the 77 articles:
1. Absorption = effort without result: heavy aggressive volume / large delta at a level with no price progress -> passive limit player on the other side; trade the bounce after a retest and confirmation (7, 8, 9, 11, 32, 41, 49, 52, 58, 64, 70, 72, 73, 75, 77).
2. Stacked imbalances (diagonal bid-vs-ask ratio 150% / 300% / 400%, 2-5 consecutive levels) = zone of initiative; retest = S/R; imbalances at bar extremes = trapped traders (1, 2, 18, 22, 40, 49, 77).
3. Trapped traders / failed auction / false breakout: aggressive prints at an extreme, price returns back through the level -> trade against the trapped side (14, 16, 27, 31, 33, 34, 50, 67, 72, 74).
4. Exhaustion: shrinking aggressive volume toward the extreme (thin footprint, tiny bid at the low / ask at the high, lower-volume waves, CVD divergence) (16, 21, 25, 26, 28, 57, 65, 68).
5. Delta confirmation: a move should be confirmed by same-sign delta; delta sign inside a range hints at breakout direction (19, 20, 34, 45, 62).
6. Volume-profile levels: POC/HVN retests, VAH/VAL range edges, thin/LVN zones, mini-POC, profile "steps", P/b shapes (27, 37, 45, 51, 55, 56, 61, 62, 75, 76).
7. Only rule sets with complete numbers: #12 (6E hourly delta/volume thresholds), #69 bot example, #72 ES three setups, #75 NQ trade, #16/#54 RR examples, #48 inside-bar backtest (made with ChatGPT; ~zero edge after costs), #47 shooting-star statistics (Bulkowski / CandleScanner), #34 channel-breakout tester ~50:50 before costs.
8. No article gives a verified win rate for any order-flow method; every strategy page carries a "not investment advice" disclaimer.
