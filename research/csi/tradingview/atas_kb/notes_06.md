# ATAS KB — Group g6: Volume analysis foundations

Notes in own words (English). One heading per page. "n/s" = not specified by the article.
Data tags: OHLCV / DELTA (aggressor buy/sell split) / FOOTPRINT (volume per price inside bar) / DOM (order book) / OI / FUNDING.

---

## 1. Market volume profile ("surfing" waves) — https://atas.net/ru/blog/obemnyy-profil-rynka/
- Idea: build a volume profile over each impulse wave (high→low or low→high) and compare successive waves.
- Tools: Market Profile histogram; Value Area (~70% of period volume); POC (max-volume price; drifts as wave develops). Data: FOOTPRINT.
- Read: trend strengthening = value areas near middle of wave, POC migrating in trend direction, volume and range per wave growing. Exhaustion = later waves have smaller volume and smaller range.
- Example: 6E; first wave ~5 h after European open, second wave 76 ticks in <1 h; advice: do not fade a strong wave, wait for fading interest.
- No entry/stop/exit rules, no numbers on profitability.

## 2. CME order matching algorithms, part 4 — https://atas.net/ru/blog/algoritmy-svedeniya-orderov-cme-chast-4/
- Threshold Pro-Rata with LMM: (1) top order priority (example min 25 / max 250 lots), (2) Lead Market Maker share (example 40%), (3) pro-rata of remainder (min allocation 1), (4) FIFO leftover.
- Example: 10y T-note option, 400-lot aggressive buy vs 300/15/160 resting at 24'21. Article's arithmetic does not reconcile (allocations sum to 340; LMM 60 vs 54).
- Market structure only; no indicators, no trades. Data: DOM/queue.

## 3. Order path from creation to execution — https://atas.net/ru/blog/put-ordera-ot-sozdaniya-do-ispolneniya/
- Order types on CME: market, limit, stop (activates into stop-limit or stop with protection).
- Time-in-force: GTC, GTD, Day. Immediacy: FOK, FAK. Quantity: Min Qty, MaxShow (iceberg; example 100 lots shown 10 at a time, refilled).
- Modify = cancel+replace. Partial fills remain in book. No trading rules.

## 4. 5 methods of exchange volume analysis — https://atas.net/ru/blog/5-metodov-analiza-birzhevyih-obemov/
- Volume basics: liquidity → tighter spread, less slippage; volume high in first/last hour, low before holidays; HFT >50% of US trades (claim).
- Volume types: tick volume (count of trades/price changes; for FX), vertical volume (per bar), horizontal volume (per price; Fixed TPO/Profile).
- Methods:
  1. Classic TA with volume: MA applied to volume (period n/s); OBV with divergence (price new high, OBV not) and trendlines on OBV. Examples 15m RTS and 15m ES. Rising volume with price = confirmation; price moving on falling volume = warning. Data: OHLCV.
  2. VSA: relation of bar spread, volume and close location; ATAS "VSA Better Volume" indicator; example 6E 5m. Thresholds n/s.
  3. Cluster (footprint) analysis: Maximum Levels indicator (max-volume level of previous week); Cluster Search flags levels with volume > 1,500 contracts (example threshold, RTS 15m). Big clusters in wicks = buyers defending; levels likely retested. Data: FOOTPRINT.
  4. Order flow: Smart DOM + tape; warning that limit orders can be spoofed, executed volume more reliable. Data: DOM + trades.
  5. Market profile (Steidlmayer): bell-shaped = balance; stretched = trend. RTS 15m example of two balances, failed break then acceleration. Rules n/s.
- Combinations: clusters to confirm VSA signals; market profile + classic TA.
- No profitability claims.

## 5. 5 ideas: determining a trend with volume — https://atas.net/ru/blog/5-idey-po-ispolzovaniyu-obemnogo-analiza/
- Daily footprint, 6E (CME). Five trend clues:
  1. Daily max-volume level (daily POC) shifts up day over day in uptrend (down in downtrend). Sharp shift above several prior days' maxima = possible trend start; second shift next day = confirmation.
  2. Vertical volume: trend legs run on low/medium volume; high volume after a big move often precedes trend end/reversal; resumption after correction can start on high volume.
  3. Delta keeps the same sign several trend days in a row; flip of sign = likely trend end. Example: rise on negative delta (absorption by limit buyers hypothesised), turned positive at the end.
  4. Trend candles: body larger than wicks; daily closes keep rising (uptrend)/falling; break of the close sequence = weakening.
  5. Extremes: HH/HL for uptrend, LH/LL for downtrend; a lower low in uptrend = weakening.
- Regime rules: flat → both sides, range systems, no trend-following; uptrend → longs only; downtrend → shorts (downtrends said to be more volatile).
- No entry/stop/exit; no measured win rate.

## 6. Volume analysis tools: detecting absence/fading of a trend (flat) — https://atas.net/ru/blog/instrumentyi-obyomnogo-analiza/
- Part 1 of 2 (flat market). Claims: price is flat 70-80% of the time (no source); illustrative 55% hit-rate can grow capital, target ~60% (illustrative, not measured).
- Six flat clues (daily data, 6E):
  1. Daily max-volume level jumps up and down erratically (no consistent migration). FOOTPRINT.
  2. Daily volume usually low; a volume spike may herald a state change. OHLCV.
  3. Delta small, slight dominance by one side; delta grows before breakout; summed delta of flat days may hint breakout direction. DELTA.
  4. Doji-like candles; closes alternate above/below prior close. OHLCV.
  5. Daily highs/lows appear randomly. OHLCV.
  6. Time/inertia: big players accumulate/distribute over long periods; markets tend to persist in current state.
- Use all six together. No trade rules.

## 7. Horizontal volume (market profile) — https://atas.net/ru/blog/gorizontalnyy-obyom/
- Concepts: vertical vs horizontal volume; Steidlmayer TPO (30-min letters); Value Area = 68% here (adjustable; other articles say 70%); VAH resistance, VAL support; POC; Initial Balance = first hour; 5 day types (note: Jones' research did not confirm day-type predicts next day).
- ATAS tools: Fixed Market Profile & TPO (modes Profile/TPO/both; profile type bid/ask, delta, trades; Value Area %); Market Profile & TPO indicator (daily default); Dynamic Levels Channel (POC/VAH/VAL path over time); Anchored profile; Dynamic POC drawing; footprint histogram mode.
- Setups (generic): rotation mid-VA→VAH, mid-VA→VAL, VAH→mid, VAL→mid; breakout long above VAH / short below VAL, or trade retest of broken level; stop just beyond VA boundary.
- Ex.1 ES: buy at VAL in Asia, target POC; later long on bounce from POC, targets VAH then Asian high (~5105). Stop n/s.
- Ex.2 6E 30m multi-day: close above POCs of days 1-2 = bullish; day-4 long from high-volume level from day 2/3 (POC pullback). Stop/target n/s.
- Ex.3 BTC futures (Binance) 5m: rising Dynamic POC line in consolidation; long when candles close above VAH; stop below POC; target n/s.
- Risk/reward claim: split VA into 8 octants → risk 1 octant vs reward 3 (stated, not measured).
- Combos: bid/ask + delta + speed of tape; footprints; Cluster Search, Big Trades, Stacked Imbalances; Smart Tape; DOM Levels; Dynamic Levels Channel.

## 8. Volume profile: 3 things to improve trading — https://atas.net/ru/blog/profil-obema-3-veshchi-sposobnye-uluchshit-trejding/
- VA ~70% of trades; ~15% above VAH and ~15% below VAL.
- Setup: price outside VA (above VAH / below VAL) → "high probability" of return to balance; trade back toward VA. Use footprint Bid x Ask to see initiative; close losing trade early if initiative flips and reverse. Example 6E 15m, repeated support at VAL on 26-27 June. Numbers n/s.
- Higher-TF (daily/weekly) VAH/VAL as key S/R; execute on lower TF.
- No win rate.

## 9. Tick charts in simple terms — https://atas.net/ru/blog/tikovye-grafiki-prostymi-slovami/
- FX tick volume (MT4) = count of price changes, broker-dependent, unreliable. Real volume = contracts traded.
- ATAS Volumes indicator modes: Volume, Tick (trades count), Ask (market buys), Bid (market sells).
- Non-time charts: Volume(1000) closes bar every 1,000 contracts; Tick(1000) every 1,000 trades (6E).
- Tips: volume spike = possible big-player interest; effort vs result (strong buying but no rise = bearish).
- No setups/claims.

## 10. Fundamental, technical and volume analysis — https://atas.net/ru/blog/market-analysis-types/
- Overview piece. Tools named: RSI, mirror levels (broken support → resistance), Delta indicator, footprint, Cluster Search, Big Trades, Speed of Tape, Smart DOM, DOM Levels, Smart Tape, Market Replay.
- Double top with delta (Nasdaq 1m): second push into resistance with weaker buying delta + long upper wicks → sellers take over (bearish). Numbers n/s.
- Volume-price: up on low volume = weak demand (bearish); up on rising volume = bullish; up on abnormally high volume = climax (bearish). Not quantified.
- Explicitly: no analysis guarantees profit.

## 11. Order types: pros and cons — https://atas.net/ru/blog/tipyi-orderov/
- Market (fill guaranteed, slippage: pulled liquidity, queued market orders, size > top-of-book), limit (price control, fill risk), stop (becomes market, hidden), OCO, iceberg.
- Mentions: breakout buy slightly above previous high; false breakout through local extreme to trigger stops then reverse — use limit order (levels n/s); maker/taker fees on crypto (Buy Bid / Sell Ask buttons).
- No indicators/claims.

## 12. How volume analysis works — https://atas.net/ru/blog/kak-rabotaet-analiz-obemov/
- Volume kinds: Volume, Ticks, Trades, Ask, Bid, Delta. Layouts: vertical, horizontal (profile), combined (footprint).
- Vertical (ES 30m): up+rising vol = strong demand; up+falling vol = exhausted demand; extreme vol at highs = buying climax; small progress on high vol = limit seller absorbing.
- Horizontal (daily ES profile): price reacts at POC (example cluster >10,000 contracts prior session); thin profile = one side dominated; "step" pattern (block of high-volume levels then block of thin levels) often precedes reversals.
- DOM Levels (NQ): resistance near 17020; repeated bounces = short reason, sharp rise after break = long reason. Stops/targets n/s.
- Caveats: not 100% reliable; volume can be faked.

## 13. Gold price analysis with volume — https://atas.net/ru/blog/analiz-ceny-na-zoloto/
- GC (GCJ9) 120-min chart, April 2019.
- Tools: Cluster Search ×2 (green: cluster delta > +1,000 contracts; red: delta < -1,000), Market Profile monthly max-volume levels (steady drift = trend, flat = range), Unfinished Auction (bar high/low where both bid and ask traded; filter bid/ask ≥ 100 contracts; expectation: price returns to "close" it; footprint only).
- Medium-term range 1280-1350, narrowed by unfinished auctions to 1290-1335; bounces from these levels = low-risk entries (entry/stop n/s).
- Short-term: ascending channel since March; big sell clusters at top of channel; unfinished auction 1335 as upside target (targets 1335 and 1330 cited).
- Seasonality claim: gold tends to rise in H2 from July (no figures).
- Combo: overlap of cluster search + unfinished auctions + monthly profile levels raises significance.

## 14. Value area: what is hidden — https://atas.net/ru/blog/zona-stoimosti-chto-hotyat-skryt/
- Value area = ~70% of trades over chosen period ("fair value"); POC inside it.
- Rules (qualitative): price well below VA and starting to rise → buy; well above and starting to fall → sell; inside VA → stay out; first confirm a trend has formed. Distances/stop/exit n/s. Example CL, no levels.
- No quantified claims.

## 15. CME order matching algorithms, part 3 — https://atas.net/ru/blog/algoritmy-svedeniya-orderov-cme-chast-3/
- Threshold Pro-Rata: top order priority (example: 100% allocation if 10-100 lots; <10 no priority; >100 capped at 100), pro-rata min allocation 1, FIFO leftovers.
- Example corn option, 200-lot buy vs 318 resting: MZO 124, LEM 73, OKK 3. Market structure only. Data: DOM/queue.

## 16. Determining trade direction (aggressor) — https://atas.net/ru/blog/opredeleniye-napravleniya-sdelki/
- Tick rule: uptick=buy, downtick=sell, zero-uptick=buy, zero-downtick=sell; can misclassify.
- Bid/Ask rule: trade ≥ best ask = market buy; ≤ best bid = market sell; needs synchronized tick + Level I; fails for in-spread/off-exchange trades.
- Feed-provided aggressor flag (exchange). ATAS uses feed flag if present, else bid/ask rule.
- Relevance for us: Binance/Bybit trade streams provide aggressor flag directly (is_buyer_maker), so DELTA is exact on crypto.

## 17. Order matching on the exchange (beginners) — https://atas.net/ru/blog/svedenie-orderov-na-birzhe/
- DOM: bids left, asks right (Smart DOM). Spread usually 1 tick on liquid markets.
- Distinguish Bid/Ask Size (resting limits, DOM) from Bid/Ask Volume (executed market sells/buys, footprint).
- Price moves one tick only when the whole best level is consumed; thin books gap; news → limits pulled → spread widens.
- Example 6E: bid 1.05140 ×12, ask 1.05145 ×27. No setups.

## 18. CME order matching algorithms (part 1) — https://atas.net/ru/blog/algoritmy-svedeniya-orderov/
- FIFO (default; ES, cocoa, Brent), Pro-Rata (FX calendar; rounding, FIFO leftovers), FIFO + LMM (example 40% LMM), Split FIFO/Pro-Rata (example corn 40/60, 1-lot leveling), Threshold Pro-Rata, Threshold Pro-Rata with LMM. Queue priority lost if size/price/account changed.
- Market structure only; no trade rules. Data: DOM/queue.

## 19. Volume profile: value area (VA) — https://atas.net/ru/blog/profil-obema-zona-stoimosti/
- VA = range with ~70% of the day's trades ("one standard deviation"). Prior day's VA used as reference for today; dynamic (developing) VA for current session.
- Inside VA = balance; trading and building value outside VA = imbalance.
- 5 opening variants (relative to prior-day VA):
  1. Open above VA and hold above VAH after several retests → strong bullish; buy pullbacks; if price trades back inside VA on rising volume, consider closing longs.
  2. Open above VA, re-enter VA for two consecutive periods → high probability to traverse whole VA to VAL (short-lean).
  3. Open below VA, re-enter for two consecutive periods → traverse to VAH (long-lean).
  4. Open below VA and hold below after retests → strong bearish; sell rallies; close shorts if price returns inside on rising volume.
  5. Open inside VA → balance; switch from initiative to responsive trading.
- Initiative vs responsive activity defined (responsive buying: open inside, probe below VA, pushed back; or open below and immediately bought, first target VAL).
- "Several", "period", "rising volume" not quantified. No stops/targets. Data: FOOTPRINT (+ OHLCV).

## 20. Value area: the 80% rule — https://atas.net/ru/blog/zona-stoimosti-pravilo-80-procentov/
- Source: Dalton Capital "Profile Reports" (1987-91).
- Rule: market opens outside prior VA, then trades back inside for two consecutive 30-minute bars (second bar may only need to open/trade inside; conservative traders wait for its close) → claimed 80% probability of traversing the entire VA to the opposite edge.
- Also applies when open inside, exit VA, then return for two 30m bars.
- Initiative: open outside and stay outside → favor that direction. Responsive (dynamic VA): sell near upper edge, buy near lower edge.
- Only quantitative claim: 80% (attributed, no sample/test). Entry/stop/exit n/s. Data: OHLCV 30m + FOOTPRINT (VA).

## 21. Point of Control (POC) — https://atas.net/ru/blog/tochka-kontrolya-poc/
- Previous-day POC as S/R across timeframes; confluence where a new day's POC coincides with prior VAH/VAL (or vice versa) = stronger zone; review ~15 days of profiles.
- POC that influences next day's value = more important (no threshold). Article mislabels VAL "overbought"/VAH "oversold".
- Timing via footprint (separate article). No entry/stop/exit; "stable account growth" claim unquantified. Data: FOOTPRINT.

## 22. How to recognize a trend day: 8 signs — https://atas.net/ru/blog/kak-raspoznat-trendovyy-den-8-prizna/
- Definition: trend day = price range > 3 × Initial Balance (first hour). Claimed frequency ~9.5% of days. Example FDAX 23 Jul 2019.
- Signs: (1) volume and candle range several times average (multiplier n/s); (2) delta accumulating in trend direction; (3) little overlap between adjacent bars; (4) directional move most of session; (5) shallow pullbacks — usually don't reach 50% of prior large candle; (6) absorption (negative-delta candles holding above support in uptrend); (7) initiative breakouts from bell-shaped balance zones on high volume (narrow balance → faster break); (8) many low-volume zones (LVN) in session profile, rarely retested.
- Trade: enter on pullbacks into low-volume zones; hold until price stops making new highs (longs)/lows (shorts). Stop/target n/s. Fading trend days = high risk.
- Combo: footprint + delta (absorption), Market Profile (balance/LVN), Stacked Imbalance. Data: OHLCV + DELTA + FOOTPRINT.

## 23. Wyckoff method in trading — https://atas.net/ru/blog/kak-ispolzovat-metod-vajkoffa-v-trejdinge/
- Phases: accumulation, mark-up, distribution, mark-down. Laws: supply/demand, cause/effect, effort/result. Composite Operator.
- Accumulation events (AAPL spring 2024): SC (selling climax, volume ideally 2-3× average), AR, ST/spring, TS (terminal shakeout 19 Apr), LPS ≈ 50% retracement of rise 19-29 Apr → long bias at LPS. Stop/exit n/s.
- Distribution (BTC autumn 2021): PSY, BC (~2× average volume), AR, UT, UTAD, LPSY; heavy profile volume near $63k.
- Mark-down (crude 4h, Apr 2024): distribution 85-87.60; declines on rising volume, weak rallies on falling volume, failed rally at high-volume levels.
- Hinge entry: enter when swings contract (converging triangle). Stock selection: strong vs index with accumulation behind (uptrend) / weak with distribution (downtrend); enter on index turn.
- P&F count for targets (no formula). No win rate; drawbacks listed (subjective). Data: OHLCV (+FOOTPRINT for profile).

## 24. Vertical volume analysis, Wyckoff, VSA — https://atas.net/ru/blog/analiz-vertikalnykh-obemov-vsa/
- Elder rules: (1) rising volume confirms direction; (2) volume > 2× normal may warn of trend change (WTI 30m bar 75,002 contracts ≈2.5× prior, marked the high); (3) rally on lower volume than previous peak = rally ending; decline on lower volume than previous trough = decline ending (WTI daily 27 May low on ~half average volume).
- Weiss two-bar combos (10 scenarios; e.g. key reversal: bar 2 undercuts prior low then closes above prior high; hinge: wide bar closing above mid then narrow bar). Rules qualitative.
- Spring = failed break below support then reversal up; upthrust = failed break above resistance. Maximum Levels indicator to draw S/R objectively. E7 daily examples.
- Absorption: buyer absorption near resistance (rising support line, rising volume at top, small failed upthrusts, often preceded by spring); seller absorption near support. WTI cluster sequence Oct 23-29: balance midpoint 66.73, downside bias after close below prior close and below peak-volume level with negative delta.
- Combo: cluster bars + delta + cumulative delta + horizontal volume for ambiguous cases. No win rates. Data: OHLCV; DELTA; FOOTPRINT.

## 25. VSA & clusters part 1: End of Rising Market, Bag Holding — https://atas.net/ru/blog/vsa-i-klasternyy-analiz-1/
- ERM (bearish warning, not sell signal alone): narrow spread; close > previous close; close mid-range; volume significantly above average; preceded by rise; next bar closes lower (confirmation); bullish news; sometimes at record high/round number.
- Bag Holding (bullish, mirror): narrow-spread down bar; close < previous close; close mid-range; volume significantly above average (Friston: ultra-high); after downtrend at new lows; next bar closes higher or flat on low volume; negative news.
- Examples: GAZP, RTS hourly (ERM then ~-12%), MSFT daily 2013, BTCUSD tick (delta red→green after spike), Si 3m (stop cluster then 56% buy share via Cluster Statistic).
- "Average" period n/s. Entry/stop/exit n/s. Combo: VSA bar + delta + cluster/Cluster Statistic + next-bar confirmation. Data: OHLCV + DELTA + FOOTPRINT.

## 26. VSA & clusters: No Demand / No Supply — https://atas.net/ru/blog/vsa-i-klasternyy-analiz-no-demand-i-no-supply/
- No Demand: up bar, narrow/medium spread, close mid or near, volume ≤ each of the last two bars (also a down bar whose high exceeds prior high). Confirmation: next bar down. Invalidation: next bar up on rising volume. Stronger near prior highs / in downtrend; weak in strong uptrend. Bearish.
- No Supply (Test): down attempt on low volume closing in the upper part of the bar (Williams: upper quarter). Confirmation: next up bar on rising (not extreme) volume. Stronger in uptrend. Bullish.
- Examples: BTC 2018 (rallies on ~half average volume then drops on rising volume), RTS 1h stop-run clusters, Gold MOEX 1h, SBER test 14 Jan 2019 (vol below prior 3 days), ADAUSD 6h.
- Friston stock process: fundamentals filter → index uptrend → accumulation zones → relative strength → test in rising market, not just below major resistance.
- Entry/stop/exit n/s; no claims. Data: OHLCV (+DELTA/FOOTPRINT for confirmation).

## 27. VSA & clusters: Buying and Selling Climax — https://atas.net/ru/blog/vsa-i-klasternyy-analiz-kulminacii/
- Selling climax: panic selling on high volume (> 2× average), new lows, fast drop; then secondary test holding at/above climax low on clearly lower volume = liquidation done. Break below climax low after rebound = liquidation unfinished.
- Buying climax: wide up bar, very high/extreme volume, close in middle; later weak low-volume pushes higher; confirm with down bar, then up bars on high volume closing mid-range. Wide up bars on high volume closing above prior high = still strength.
- Examples: GE 2018 low 6.66, ES 20m, gold after break of 1330, BTC Dec 2017, SBER 31 Jan 2019 (> 2× average turnover in first 2 h), Brent 63.
- No entry/stop/exit, no claims. Data: OHLCV + DELTA + FOOTPRINT.

## 28. Bid, Ask and spread — https://atas.net/ru/blog/bid-ask-i-spred/
- Two meanings: book (resting limits) vs executed (trades at bid = market sells, at ask = market buys). Spread widens at news/open/close.
- Tools: Bid/Ask histogram, Bid/Ask imbalance clusters, DOM, Smart DOM, DOM Levels (resting size over time), DOM Trader, Order Flow (big-trade circles; threshold n/s), Smart Tape.
- Observations: CL 5m bar 17:20 with 20,918 at ask vs 6,184 at bid → rally to 80.80; clusters of market buys at start of uptrends often become support later; large cumulative bid = support, large ask = resistance, break + retest = entry marker (numbers n/s); DOM Levels ask wall ~307.7 stopped a rise.
- No claims. Data: DELTA, FOOTPRINT, DOM.

## 29. CME matching algorithms, part 2 — https://atas.net/ru/blog/algoritmy-svedeniya-orderov-cme-chast-2/
- FIFO with LMM (Eurodollar pack butterfly: 30-lot buy, LMM 40% → 12 lots, 18 FIFO). Split FIFO/Pro-Rata (corn ZCZ6 40/60, rounding <1 → 0, 1-lot leveling). Market structure only. Data: DOM/queue.

## 30. Volume indicators in trading: how to use — https://atas.net/ru/blog/indikatory-obema-v-treidinge-kak-ispolzovat/
- Tools: Volume (real or tick), Volume Profile/TPO (can show delta split), Delta + Cumulative Delta (resets daily), CVD Pro (Multi), Footprint, VWAP/TWAP (+ std-dev bands), DOM, DOM Levels heatmap, MBO DOM, Speed of Tape, Order Flow, Cluster Search (example: tail cluster with market buys > 20 contracts), Big Trades, Tape Patterns, Cluster Statistics, Range XV chart, ZigZag Pro. OBV/CMF/Klinger said less useful intraday.
- Rules (qualitative): bullish bar = above-average volume, wide enough range, close near high; bearish = below-average volume on rally attempts / doji; excessive volume on bullish candles = FOMO, possible reversal. Break and hold above high-volume levels incl. POC = bullish (below = bearish).
- False breakout (NVDA 30m): open dips below prior-day low then closes back above = bullish.
- Pullback short (NQ Range XV + ZigZag Pro): volume falling on successive up waves (H&S), rising on down wave, rally to profile high-volume level on low volume → short, tight stop (level n/s); exit when volume fades on down waves.
- Breakout long (triangle): sellers fail after lower-boundary break, volume rises on upside break; alt entry on retest. Stops/targets n/s.
- No claims. Data: OHLCV, DELTA, FOOTPRINT, DOM.

## 31. Volume analysis pros and cons — https://atas.net/ru/blog/volume-analysis-pros-and-cons/
- Daily examples (ES Aug 2023; 6E): rise on below-average volume = weak demand; long upper wick on high volume = selling pressure; retry on low volume = no buyers; bearish gap and fall on rising volume. Excess volume on drop + long lower wick + next bullish candle = possible selling climax; rise on ~2× average volume = possible rally climax.
- Bull market: up on rising volume, down on falling volume (bear: reverse).
- Setups: (a) volume + footprint + delta + imbalance + profile; (b) DOM Levels + depth + tape speed.
- Claims: volume signals earlier than RSI/CCI/MA, non-repainting; explicitly "no holy grail". Caveats: FX volume unusable like CME; aggregated crypto volume hard to get.

## 32. Order flow in trading: full guide — https://atas.net/ru/blog/order-flow-v-treidinge/
- Tools: DOM (spoof/iceberg need confirmation by executions), Order Flow (big-trade filter), Speed of Tape, Volume, Bid Ask, Delta, CVD, Market Profile (volume or trade count, buy/sell split), Footprint, DOM Trader, DOM Levels heatmap, Smart Tape (trades outside spread highlighted as possible reversal sign), Stacked Imbalance.
- Setups (qualitative): breakout confirmed if executed volume and delta rise in break direction; weak reaction/quick pullback = false break; absorption reversal (aggression fails to move price) — wait for confirmation; mark TA level first, then confirm with footprint/delta/DOM.
- Example BTCUSDT Binance futures 3m: two high-volume profile levels as resistance after recovery from <60k; footprint at 62,400 buy exhaustion then seller activity. Green cluster on trendline breakout = bullish. No trade numbers. Data: DELTA, FOOTPRINT, DOM, tape.

## 33. [Learn] Why price moves — https://learn.atas.net/ru/volume-basics/volume-analysis/why-price-moves
- Aggressor (market order) moves price by consuming resting limits; passive limits give liquidity but don't move price. Every trade has equal buy and sell size; what matters is who initiates.
- Fruit-market analogy (15 kg through 3 levels). ES DOM example: ask 5525.00×45, bid 5524.75×60; ES spread usually 1 tick (0.25 = $12.50), 2-3 ticks overnight. Spread = cost of immediacy.
- No setups/claims. Data: DOM concept.

## 34. [Learn] Matching engine and absorption — https://learn.atas.net/ru/volume-basics/volume-analysis/matching-engine-and-absorption
- Market buy 10 ES vs 5@5525.00, 7@5525.25 → fills 5+5, price +1 tick; footprint records ask volume at each level.
- Absorption example: ~119 contracts of market sells in ~5 seconds at bid 7478.50, price unchanged (passive buyer refilling) → large passive interest. Direction/entry n/s.
- Market makers pull quotes before NFP/CPI/FOMC → thin book, market orders sweep 5-10 levels.
- Footprint, delta, CVD, profile = same aggression/passivity balance from different angles.

## 35. [Learn] Order types — https://learn.atas.net/ru/volume-basics/volume-analysis/order-types
- Immediacy vs price control. Tick values: ES 0.25 = $12.50; NQ 0.25 = $5; CL 0.01 = $10. Rollover days: liquidity split, orderflow less reliable.
- Market (slippage 5-10 ticks in thin markets), limit, stop (becomes market, can cascade), stop-limit. Stop-loss usually market; take-profit usually limit.
- Stop cascade example: ES range 5520-5525, long stops below 5520 → break → 3-4 tick drop in a second, heavy bid volume in footprint (move comes from stops, not new sellers).

## 36. [Learn] From candle to footprint — https://learn.atas.net/ru/volume-basics/volume-analysis/ot-svechi-k-footprint
- Candle hides aggression. ES green candle +3 ticks, 12,000 contracts, three footprints: (1) ask 11,000 / bid 1,000, delta +10,000 = genuinely bullish; (2) 5,900/6,100, delta -200 = noise; (3) 3,000/9,000, delta -6,000 = red flag (price up while sellers aggressive).
- Myths corrected: high ask volume ≠ more buyers; volume = intensity not direction; MMs earn spread; volume analysis doesn't replace risk management.
- Combine with price action ("third dimension"). No setups/claims. Data: DELTA + FOOTPRINT.

## 37. [Learn] From concept to data (ICT/SMC → orderflow) — https://learn.atas.net/ru/volume-basics/volume-analysis/from-concept-to-data
- Mapping: Order block = absorption zone (POC, high volume, delta without price result); FVG = LVN in volume profile; liquidity sweep = stop cascade in footprint + absorption in big-trade tape; stop hunt = triggered stops' market orders hitting limits; Break of Structure valid = imbalances + delta ≥ 10% + empty heatmap (no liquidity) behind the level.
- Double bottom (ES 4500): real support distinguished by absorption at the level, not touch count.
- BTCUSDT illustration: sweep impulse (stop cascade, strong negative delta), absorption at low over two candles, bullish FVG candle, retest of imbalance zone, rise. No numbers for entry/stop. Data: DELTA + FOOTPRINT + DOM heatmap + tape.

## 38. [Learn] Third dimension — https://learn.atas.net/ru/volume-basics/volume-analysis/third-dimension
- TA gives structure, orderflow gives substance; same pattern shape may be volume-backed or empty.
- Initiative trend: sustained aggression, imbalances in each candle, big prints. Inertial trend: momentum fading, volume falling, CVD turning against trend. No numbers.

## 39. [Learn] Where orderflow works and how to start — https://learn.atas.net/ru/volume-basics/volume-analysis/where-it-works
- Data quality ranking: CME futures (ES, NQ, CL, GC, ZB) excellent; crypto futures (Binance Futures, Bybit) good with caveat of fragmentation across exchanges; stocks medium (dark pools hide 30-40%); ETFs medium (SPY shows ~60-70% of volume); FX and binaries poor (tick volume only).
- Tip: analyze 6E/6J/6B futures to trade FX pairs; prefer ES to SPY.
- Crypto specifics: no Initial Balance on 24/7 BTC; funding every 8 h (00:00/08:00/16:00 UTC on most exchanges) as activity-clustering times; US open 9:30 ET often sets direction for crypto. Profile built the same way.
- Example: 2,400 contracts bought at 4500, 1,800 absorbed by limit seller. No setups/claims.

## 40. [Learn] Myths vs data — https://learn.atas.net/ru/volume-basics/volume-analysis/myths-vs-data
- Stop-hunting of retail is implausible (ES 1.5-2M contracts/day; 5 lots ≈ 0.0003%); instead stops cluster at obvious levels and large players use them as liquidity via limits.
- Textbook pattern success rates (65/70/80%) cited without source; shape alone doesn't tell outcome; double top with absorption vs without.
- RSI < 30 / RSI divergence: price-only, lags, can't separate aggression from drift; use with volume data.
- No single correct indicator: footprint w/o profile = numbers; profile w/o footprint = static map; CVD w/o candle linkage = arbitrary. Strength is combination.

## 41. [Learn] X-ray of a candle — https://learn.atas.net/ru/volume-basics/volume-analysis/xray-of-candle
- Footprint = record of matched trades: bid column (market sells), ask column (market buys) per price.
- Example: candle O 5525.00 H 5525.75 L 5524.75 C 5524.75 (bearish, long upper wick) yet ask 27 / bid 8, delta +19 → buyers aggressive at top got absorbed and trapped near highs.
- Previewed: POC, diagonal imbalances, zero-volume edges. No setups.

## 42. [Learn] Reading footprint and bar delta — https://learn.atas.net/ru/volume-basics/volume-analysis/reading-footprint-delta
- ES 5m green bar +3 ticks, 1,549 contracts. Bar POC 5525.50 (110 bid + 295 ask = 405).
- Side distribution: top 392 ask vs 18 bid; bottom 395 bid vs 24 ask.
- Edge rule: zero bid at the high (or zero ask at the low) = auction finished at that extreme; non-zero at extreme = unfinished auction.
- Bar delta = ask − bid (786 − 763 = +23). Delta% = delta / volume × 100 (≈1.5%).
- Thresholds: |delta%| < 5% balanced; 5-10% grey zone (check direction agreement and imbalances); ≥ 10% initiative (often starts/continues a move).
- CVD = session running sum of bar deltas; CVD/price divergence previewed as strong signal. Data: DELTA (+FOOTPRINT for POC/edges).

## 43. [Learn] Imbalances — https://learn.atas.net/ru/volume-basics/volume-analysis/imbalances
- Diagonal comparison: ask volume at price P vs bid volume at P − 1 tick (buy imbalance); bid at P vs ask at P + 1 tick (sell imbalance).
- Thresholds: ratio ≥ 2× (200%) = imbalance; ≥ 4× (400%) = strong imbalance ("suppression"). Adjustable per instrument/TF (no alternatives given).
- Worked example: sellers dominate lower levels (3.5×, 4.1×), buyers upper levels (3.1×, 2.9×), middle balanced (0.8×). No trade rules. Data: FOOTPRINT.

## 44. [Learn] Footprint patterns — https://learn.atas.net/ru/volume-basics/volume-analysis/footprint-patterns
- Stacked imbalances: ≥ 3 consecutive same-side imbalances on adjacent prices (example 4 sell imbalances 5522.50→5521.75); more in a row = higher continuation likelihood (no figures). Single imbalance often noise.
- Finished vs unfinished auction: extreme with zero on one side (bid 0 at high / ask 0 at low) = finished; both sides non-zero at extreme = unfinished → price likely returns to retest ("magnet").
- Absorption: abnormally large volume at one level (example ES 5m at 5520.00 ≈1,400 contracts ≈15× neighbors), price doesn't move; outcome either reversal (absorber defends) or breakout (absorber exhausted). "Fact, not forecast". Note: page numbers inconsistent (ask 1,285/bid 115 vs quiz 720/680).
- No entry/stop/exit. Data: FOOTPRINT.

## 45. [Learn] Footprint types, benchmarks, limits — https://learn.atas.net/ru/volume-basics/volume-analysis/types-benchmarks-limits
- Views: Bid/Ask, Delta (loses scale), Volume, Volume-Profile footprint; can be combined.
- Benchmarks: average 5m RTH candle volume ES 8,000-15,000; NQ 4,000-8,000; Binance BTC futures n/s. Imbalance 200%/400%; initiative delta% ≥ 10%; abnormal level volume ≥ 3× neighbors. Calibrate: review ~10 ordinary sessions, anything ≥ 3× typical = anomaly.
- Confirm an imbalance with: several in a row, location at key profile level, CVD.
- Limits: footprint describes the past; big delta may be absorbed; edge = "more often right", not always.

## 46. [Learn] CVD: pressure beneath the surface — https://learn.atas.net/ru/volume-basics/volume-analysis/cvd-pressure-beneath-surface
- CVD = running sum of bar deltas. CVD candles (OHLC of CVD inside bar): wicks show intrabar contest.
- ES 5m example: 5 green bars, deltas +80, +65, +45, +30, +20 (CVD 80→240) while price +2 ticks in ~25 min → flattening CVD slope = buying fading/absorbed.
- Divergence (price new high, CVD down/flat) = check footprint, not standalone entry. CVD can't show where aggression happened.

## 47. [Learn] Three CVD divergence types — https://learn.atas.net/ru/volume-basics/volume-analysis/three-divergence-types
- Decision tree at a new extreme:
  1. CVD breaks its extreme, price does not → absorption (bearish at highs: CVD HH + price equal/LH; bullish at lows: CVD LL + price equal/HL). Example: high 5525.00 / CVD +400; second push 5524.75 / CVD +520.
  2. Price breaks, CVD does not → lack of participation (breakout on inertia); confirm with breakout-candle delta% < 5% (example −3% vs −14% earlier push; 60 contracts at break level vs 400 earlier; no sell imbalances).
  3. Both break → check footprint for abnormal passive volume at breakout level → stop run (example 5499.75: ~400 contracts vs 15-50 neighbors, 350 on bid) else genuine initiative move.
- Delta% > 10% = real conviction; 5-10% not addressed here.
- Entry only after absorption ends and an initiative candle appears in the opposite direction; stop/target n/s. "Divergence is a red flag, not an entry signal."
- Data: OHLCV + DELTA + FOOTPRINT.

## 48. [Learn] Divergence scale and workflow — https://learn.atas.net/ru/volume-basics/volume-analysis/divergence-scale-and-workflow
- Session-scale trap: trend day with CVD falling all session while price rises (ES 5500→5530) = passive institutional buying (e.g. TWAP), not reversal. "Result beats effort."
- CVD anchoring: RTH session, reset daily (weekly discouraged).
- Open workflow (ES 09:30 ET, 1m chart): wait 3-5 candles; compare price and CVD slopes (both same = convergence; price down/CVD flat-up = divergence → watch reaction; burst of buy aggression pushing CVD above its high while price barely moves = buyer trap; mirror = seller trap); delta% of diverging candle: < 5% balance/no participation, > 10% with stalled price = absorption, 5-10% grey → footprint decides; check footprint POC position (top/mid/bottom) and imbalances.
- Focus on first 30-60 min, new swing starts, approaches to key levels; don't hunt divergences deep into session.
- No entry/stop/exit levels.

## 49. [Learn] CVD + footprint: verify and apply — https://learn.atas.net/ru/volume-basics/volume-analysis/cvd-plus-footprint
- Same positive delta, opposite meaning: buying at bottom with buy imbalances and close in upper part = bullish; buying concentrated at top (ask 267/260 vs bid 254/169), close at POC inside buyers' cluster = absorbed (bearish).
- Bearish absorption task: ES pushes 5520 → 5525 → 5523 (LH) while CVD +400 → +650 → +820 (HH); verify abnormal volume with small delta in 5523-5525, bid ≈ ask at high, no buy imbalances.
- Weak breakout: price and CVD new highs but breakout bar delta% = 3% → exhaustion risk; check no buy imbalances, low volume, POC not at high.
- Session divergence → go to 1m for short-term divergences inside the trend.
- Entry: only after absorption ends and initiative bar in opposite direction with delta% > 10% and imbalances present. Stop/target/sizing n/s. Absorption can last dozens of bars.

## 50. [Video EN] Understanding true drivers behind price shifts — https://learn.atas.net/video-courses/volume-analysis-from-scratch/price-shift-drivers
- Video (82 min); text summary only. Contracts bought = sold; price moves from aggression imbalance. Passive limits = barriers; aggressive orders consume liquidity; slippage.
- Three core tools: DOM (liquidity walls), Smart Tape (filtered/aggregated prints for unusual activity), Footprint. Template download offered (not downloaded). No settings/rules.

## 51. [Video EN] Footprints of big players: Bid/Ask — https://learn.atas.net/video-courses/volume-analysis-from-scratch/bid-ask-footprints
- Video (74 min); text summary only. Footprint bid/ask per tick; delta per cluster (bright green/red = strong aggression; no numbers).
- Concepts: absorption (heavy aggression into passive wall, price stalls); positive delta with falling price = trapped buyers/absorption; "shift of control" (red clusters → bright green or reverse) as early warning. Used for continuation and reversals. No rules/numbers.

## 52. [Video EN] Finding entry points using order flow — https://learn.atas.net/video-courses/volume-analysis-from-scratch/order-flow-entries
- Video (76 min); text summary only. Imbalance typically set at 300% ratio; stacked imbalance example = 3 in a row, can act as real-time S/R.
- "P" pattern: heavy volume at top of candle failing to push higher = strong passive seller (bearish); mirror "b" pattern (conditions n/s). Combine for reversal/continuation confirmation. Entry/stop/exit n/s.

## 53. [Video EN] Areas of interest for big players — https://learn.atas.net/video-courses/volume-analysis-from-scratch/volume-interest-areas
- Video (84 min); text summary only. Volume Profile: POC (major S/R), VA = 70% (VAH/VAL), HVN (consolidation accumulation), LVN/vacuum (price tends to return to "fill").
- Scenarios: entries near daily POC; VAH/VAL breakout or bounce; time entries with footprint at heavy-volume zones. Rules n/s.

## 54. [Video EN] Vertical volume & cluster chart — https://learn.atas.net/video-courses/volume-analysis-from-scratch/volume-cluster-chart
- Video (84 min); text summary only. Volume climax / stopping volume = spike often 2-3× average at trend extreme, usually with long wick → trend exhaustion; confirm with footprint ("3D picture": vertical volume = when/what, footprint = how/where/who). Average period, entry/stop n/s.

## 55. [Video RU] Overview and classification of trading strategies — https://learn.atas.net/ru/video-courses/analiz-obyema-vvedenie-praktika-atas/obzor-torgovyh-strategiy
- Video (70 min); text summary only. Strategy = context (where to trade) + level (where to decide) + trigger (entry pattern).
- Claims: trading ≈ 80% psychology / 20% system (unsupported); aggressive scalping on second-level charts in crypto often loses to commissions vs classic futures (math not on page).

## 56. [Video EN] Risk management — https://learn.atas.net/video-courses/volume-analysis-from-scratch/trading-risk-management
- Video (84 min); text summary only. Psychotypes: scalper/intraday/swing/positional with own limits and auto-breaks.
- Break-even math stated: R:R 1:3 → 26% win rate break-even (formula gives 25%); 1:2 → 34 wins of 100 (formula 33.3%).
- Rules: single loss not larger than average win; daily max loss ≤ 1/3 of weekly max loss; mandatory pause after N consecutive losses (N n/s). Risk % per trade n/s.

## 57. [Video EN] Trading system based on volume analysis — https://learn.atas.net/video-courses/volume-analysis-from-scratch/volume-trading-system
- Video (88 min); text summary only. Top-down: (1) bias from daily/weekly Volume Profile and where prior day/week closed relative to it; (2) key HVN zones on 30-min chart; (3) confirm direction with vertical volume/cluster chart; (4) time entries on 5-min footprint via absorption/imbalances.
- Behavioral: pre-market routine, macro calendar, journal, weekly review, "A+ setup" cheat sheet. Entry/stop/target n/s.

## 58. [Video RU] Order matching principles and algorithms — https://learn.atas.net/ru/video-courses/analiz-obyema-vvedenie-praktika-atas/algoritmy-svedeniya-orderov
- Video (64 min); text summary only. Market vs limit, matching at bid/ask, slippage, triggered crowd stops = liquidity for big limit players. No rules.

## 59. [Video RU] Market analysis by price action — https://learn.atas.net/ru/video-courses/analiz-obyema-vvedenie-praktika-atas/analiz-rynka-price-action
- Video (61 min); text summary only. Structure (HH/HL, LH/LL), impulses, pullbacks, momentum angle. Claim: market ≈ 70% in range, 30% trending; trend strategies fail in ranges.
- BoS, CHoCH, order blocks as anchors for placing a volume profile and entering at the start of a new trend. Rules n/s.

## 60. [Video RU] Volume profile: strong levels — https://learn.atas.net/ru/video-courses/analiz-obyema-vvedenie-praktika-atas/profil-obyema-urovni
- Video (61 min); text summary only. POC, VAH/VAL (70%), HVN, LVN. Profile overlaid on impulse waves found via price action; trade tests of VAH/VAL/POC with cluster-pattern confirmation. Rules n/s.

## 61. [Video RU] Entry logic: footprint confirmation signals — https://learn.atas.net/ru/video-courses/analiz-obyema-vvedenie-praktika-atas/signaly-vhoda-footprint
- Video (61 min); text summary only. Weak buyer/seller: max volume trapped in a long wick and candle closes opposite → crowd trapped (reversal). Strong buyer/seller: volume concentration pushes price on. Low-volume "ones" at candle edges = nobody wants to push further → likely reversal. Thresholds/entries n/s.

## 62. [Video RU] Math of survival: risk-management rules — https://learn.atas.net/ru/video-courses/analiz-obyema-vvedenie-praktika-atas/pravila-risk-menedzhmenta
- Video (61 min); text summary only. Hard risk ≤ 1% of deposit per trade. Approaches: classic high R:R (example 1:5) vs alternative lower R:R (0.8:1) with different win rate (table ambiguous). Debunks need for > 65% win rate. Commissions kill second-TF scalping.

## 63. [Core L1.1] Volume as GPS — https://learn.atas.net/ru/volume-basics/atas-volume-core/l1-1-volume-as-gps
- Candle = result, not process; RSI/MACD/MA derived from same price. Volume = how much; Profile = where traded actively vs passed quickly; Footprint = who pressed inside bar; Cumulative delta = did pressure build over session.
- Learn bottom-up, apply top-down (session context → bar cluster). Teaser claim: ICT zones (OB, FVG) work "50/50" (unsupported). No rules.

## 64. [Core L1.2] ICT/SMC and the volume filter — https://learn.atas.net/ru/volume-basics/atas-volume-core/l1-2-ict-volume-filter
- OB = last opposite candle before reversal; FVG = 3-candle gap; liquidity sweep = brief move beyond obvious level.
- Filter: take HTF order block as zone; on entry into zone check footprint: aggression absorbed → zone live, work the plan; volume passes through without resistance → zone empty, skip. No thresholds/stops. Don't stack more price-derived oscillators. "Tilts probability, not a grail".

## 65. [Core L1.3] How price is born, roadmap — https://learn.atas.net/ru/volume-basics/atas-volume-core/l1-3-price-formation-roadmap
- Passive vs aggressive; candle anatomy with absorption at top → long upper wick. Tools: footprint, profile, delta, DOM, Time & Sales. Course roadmap. No rules/claims.

## 66. [Core L2.1] Delta and cluster anatomy — https://learn.atas.net/ru/volume-basics/atas-volume-core/l2-1-delta-cluster
- Delta = ask (market buys) − bid (market sells). Footprint row: bid left, ask right.
- Imbalance (ATAS highlight): one side ≈ 3-5× the other at a level; stacked = several consecutive → strong aggressive move.
- Absorption: big one-sided volume while price stays. Big positive delta with stalled price ≠ buy (may be seller absorption). Small body + large volume = warning.
- Confirmation rule: next 2-3 bars continue in setup direction = alive; bars close against with volume = broken; no confirmation = treat as not happened. Entry/stop n/s.

## 67. [Core L2.2] Footprint in ATAS (setup) — https://learn.atas.net/ru/volume-basics/atas-volume-core/l2-2-footprint-atas
- 5-min TF suggested for learning. Modes Bid Ask / Delta / Volume. Merge price levels (scale) so each candle has ~5-20 price rows (BTCUSDT, GC, NQ need bigger scale).
- Imbalance highlight: diagonal bid vs ask; working threshold ~300% (sensible range 150-400%). Stacked Imbalance indicator groups consecutive levels. Single imbalance = noise, stack = zone of interest.
- Absorption has no auto-highlight: use max-volume-row outline + Filter "Relative Volume, % of max vol" ~70% to show only heavy rows; absorber often sits at max row.

## 68. [Core L2.3] Volume profile: auction logic and key zones — https://learn.atas.net/ru/volume-basics/atas-volume-core/l2-3-volume-profile-logic
- Volume Profile vs TPO (author uses volume profile because 24h markets make time-based IB less meaningful). VA = 68% here.
- Balance: wide body, POC centered, rejection at edges; POC→edge move ≠ trend; trend = leaving entire range with volume.
- Imbalance: thin elongated profile beyond old range; return inside after break = likely false breakout; holding outside and forming new balance next to it = trend underway.
- VAH/VAL mirror: after VAH/VAL broken, first retest from other side has "very high" bounce probability (intraday scalps). No numbers.
- Anchored profile on last directional move (base→current). Trend continuation: first test of the volume blocks the trend leaves from = good entry; more completed imbalances = less remaining potential. Bell-shaped profile with 2 clear edges = trend probably over. Claim: market in range up to 80% of time.

## 69. [Core L2.4] Volume profile in ATAS — https://learn.atas.net/ru/volume-basics/atas-volume-core/l2-4-volume-profile-atas
- Use Volume Profile drawing object (Mode Profile, type Volume; Maximum levels = POC; Value areas = VAH/VAL; Filter for big volumes). Anchored VWAP ("MA on steroids"; pullback level in trend). Dynamic POC (POC path inside profile).
- Crossing POC ≠ confirmed reversal.
- First bridge: draw profile over last clear directional move → at the zone (POC) switch to footprint: absorption at zone = signal (zone holds, enter after signal); one-directional volume dump through zone = broken, don't enter. Stop/target n/s.
- Quiz hints VA 68% default and suggested 30-40% to focus on nearby balance.

## 70. [Core L3.1] Profile: true value and first reversal sign — https://learn.atas.net/ru/volume-basics/atas-volume-core/l3-1-profile-true-value
- Value area set to 40% for the whole module (68% blurs edges on trend days).
- Horizons: intraday — free profile + daily profile filter, M1-M15 or Range 3-6 ticks; short positional (≤ ~7 days) — weekly + free profile on swings, M30-H1; medium (7 days-1 month) — contract or free profile, H4+.
- Reversal sign = one side fails to hold its value zone: price exits the whole seller VA upward (bullish) or buyer VA downward (bearish). Crossing POC inside range is not a reversal.
- MTF filter rules: daily value zone on the path → stall risk; weekly VA below price with H1 sellers failing → upside continuation likelier; compare zone groups across TFs; ranges on HTF weaken reversal rules. Trade with HTF trend.
- Value zones often hold on first test; each extra test raises breakout odds; after weakness sign price often retests broken volume.

## 71. [Core L3.2] Two-profile reversal setup (CL) — https://learn.atas.net/ru/volume-basics/atas-volume-core/l3-2-two-profiles-reversal
- Senior: M30 free profile (VA 40%) over uptrend leg (core on top, support below). Junior: M1 profiles on breakout wave, correction, down wave.
- Short setup: support zone (not just core) broken with sustained closes below — fast break = 1-2 volatile candles staying beyond; slow = 5-10 calmer candles closing beyond. On M1, reversal requires breaking the most recent volume that produced the up-impulse; new opposite volume block must be ≥ the prior impulse-producing block (visual by core width; ignore "Lots" number; two consecutive same-direction blocks may be summed). If unclear, wait.
- Entry: sell on retest of fresh supply (red) zone (or market on the impulse, worse price). Stop: wide, beyond last impulse volume, preferably beyond the extreme; reduce size to keep money risk constant. Target n/s. Pin-bar wick through zone + close back below = false breakout, possible re-entry.
- Counter-HTF local longs explicitly skipped. Data: FOOTPRINT (volume at price) + OHLCV.

## 72. [Core L3.3] Trend scenario: profile + clusters (CL, M5) — https://learn.atas.net/ru/volume-basics/atas-volume-core/l3-3-trend-profile-clusters
- Profile from trend low to first high on M5 (VA 40%), rebuilt at each new high. Support zone = POC (top) + VAL + last pullback low. Footprint Bid Ask with max-level outline; imbalance highlight deliberately off on CL.
- Stopping volume: candle with cluster beneath it and close above it (sign, not reversal). Stopping-volume level strongest on first test; mirrors after break/reclaim. Sign = reaction; confirmation = breaking the volume that drove the impulse.
- Long continuation: in support zone, signal candle closes above the impulse cluster of the seller (red) zone → long; stop short behind low of signal candle / stopping cluster. Target n/s. If support zone breaks → re-evaluate.
- Single example measured 1:3 and 1:5 after the fact; warns 1:5 is useless if hit rate too low.

## 73. [Core L3.4] Reversal scenario: profile + clusters (M5) — https://learn.atas.net/ru/volume-basics/atas-volume-core/l3-4-reversal-profile-clusters
- Trend broken only when whole support zone (pullback extreme to VAL) breaks, not POC. Then counter-profile high→now gives fresh seller zone = short zone.
- Short signal candle: closes below a large seller cluster and below the POC where buyers fought. Entry at its close or limits in the two red zones (prefer upper edge). Stop behind pattern/cluster (wider behind volume = fewer stop-outs). Partial at 1:1 without immediate breakeven. Late market entry rejected (stop too big, nearest cluster limits potential).
- Anecdotal: trend moves with small stops gave ~1:10-1:20. 3-6 losing patterns in a row on a low TF → TF too small (M1 → M5). HTF sequence of opposing setups = flat → pause.

## 74. [Core L3.5] Three factors: HTF zone + LTF setup + cluster pattern (CL) — https://learn.atas.net/ru/volume-basics/atas-volume-core/l3-5-three-factors
- Factor 1 (M30): long zone where correction low, POC and VAL (VA 40%) intersect, in direction of HTF uptrend (note trend maturity: count impulses).
- Factor 2 (M1): correction breaks support (not a short); seller zones in correction become exhausted (down impulses barely move price); resistance (red) zone broken with close above it after a failed first test.
- Factor 3 (M1 footprint Bid Ask): red zone redefined by last significant seller cluster (74.09/74.11/74.01). Rejected first pattern (POC in tail, pin-bar close) because red zone 74.10-74.12 unbroken. Entry pattern: strong bullish bar with buyer-dominated middle clusters (6 vs 29, 4 vs 25) breaking the 74.01 cluster; follow-through Ask 66 vs Bid 26.
- Conservative alternative stop below 73.40 (too large). Chosen-entry stop and target n/s. Claim: young HTF trend → 1:10+, sometimes 1:40 (conditional, no win rate).

## 75. [Core L3.6] Footprint: two reversal setups — https://learn.atas.net/ru/volume-basics/atas-volume-core/l3-6-footprint-two-reversal-setups
- Footprint Bid Ask only (no profile). Candle POC as reference.
- Setup 1 "stop, then attack" (short; long mirror): candle 1 extends in trend with long wick, clusters/POC in the wick, closes beyond (below for short) the cluster zone; candle 2 pushes wick back into the POC/cluster area (often new extreme, stop sweep) and closes again beyond the POC. Entry after candle 2 close (market, or LTF pattern). Stop beyond the extreme + a couple of ticks.
- Setup 2 "attack, then hold": candle 1 strong in reversal direction closing beyond its cluster/POC; candle 2 counter-attempt fails to break back beyond candle 1's POC/cluster (may poke a few ticks, wick into zone). Continuation expected.
- TF: M15 in examples (ESU6); M5/M1 during US session when M15 bars too wide. Example: sellers with 25-40% more aggressive volume in 4 clusters yet held by limit buyers. Claim: R:R "minimum 3:1" when move continues. Target n/s.

## 76. [Core L3.7] Setup 1 cases on lower TF (ES) — https://learn.atas.net/ru/volume-basics/atas-volume-core/l3-7-footprint-setup-1-cases
- M15 setup 1 completes on candle 2 close → go to M1. Entry: identical M1 pattern, or a candle that breaks and closes beyond the cluster that gave a counter impulse (convincing: volatile/far-reaching, volume at top, trend candle through volume, or tail volume); otherwise wait 2nd-3rd bar.
- Stops: M15 version ~20-30 ticks ES (~$250-400/contract); M1 signals ~8, 10-12, 12-15, 10-12 ticks; a few ticks beyond tail.
- Exit: partial ~1:1 on first impulse, hold rest; watch M15 for opposite setups/broken levels.
- Example 1: 4 M1 signals → ~breakeven, ~breakeven, 1 loss, 1 win ~1:4 (entry ~7597 → ~7610, 50+ ticks vs ~15-tick stop). Example 2 clean.
- Claim: with 1:3-1:5 you can be wrong ~half the time, even 6-7 of 10 with good R:R; up to 1:10. Illustrative, no stats.

## 77. [Core L3.8] Setup 2 cases (ES) — https://learn.atas.net/ru/volume-basics/atas-volume-core/l3-8-footprint-setup-2-cases
- Long case: M15 bearish probe fails to close below POC; buyer zone never closed below; M1 entry right after signal candle close, stop < 10 ticks behind signal candle; first entry stopped, second (setup-1-style) ~1:3.
- Short case: weak first signals ("50/50"); pause shorts once an M15 candle closes breaking the zone (2 of 3 failure signs). Five M1 patterns: 4 losses, 1 false breakout; 6th pattern (break through 3-level cluster, entry on retest) ~1:6-1:7 (~1:10 from the prior high).
- Advice: after 4 straight losses consider skipping 4th/5th pattern; check HTF first.

## 78. [Core L4.1] Risk and capital — https://learn.atas.net/ru/volume-basics/atas-volume-core/l4-1risk-and-capital
- Order: money risk per attempt → stop → size. More attempts per setup → lower risk per attempt.
- Break-even win rate: 1:1 → 50%, 1:2 → 33%, 1:3 → 25%, 1:5 → 17%. 20% drawdown = review the approach. At 5% risk, 3-4 stops ≈ 15-20%.
- After a stop: classify squeeze vs reversal; if basis holds, next same-direction pattern is a new attempt.
- Per-setup table: L3.2 two profiles — risk 2-3% (max 5%), R:R 1:1-1:3, no partial before 1:2, rare. L3.3 profile+clusters trend — 0.5-1%, 1:3-1:5 (to 1:10), close 1/3-1/2 at 1:1, ~half of signals reach 1:1 (observation), trend-stage filter: after 2 full impulses with climax volume reduce risk; stop example 10 ticks. L3.4 reversal — 1% (up to 1.5-2%), 1:3+, partial mandatory if risk raised, 1-2/day, don't fight HTF trend, avoid entries right on strong support. L3.5 three factors — 1-1.5%, min 1:3-1:5, 2-3 good HTF tests/week. L3.7-3.8 footprint — ≤ 1%, 1:3-1:6 (1:10 optimistic), 1-2 (max 3) setups/day (M15 1-3, M30 2-3, H1 1-2); if first trade of day wins, stop trading that instrument (unless clean trend continuation with volume test).
- All R:R "from my practice"; no win rates.

## 79. [Core L4.2] Position sizing for futures and crypto — https://learn.atas.net/ru/volume-basics/atas-volume-core/l4-2-position-sizing
- Futures: contracts = money risk / (stop ticks × tick value), whole contracts. Crypto: coins = money risk / (entry−stop distance per coin).
- Examples ($5,000, 10-tick stop): ES ($12.50) 0 contracts at 1%/2%; 6E ($6.25) 0 at 1%, 1 at 2% (actual 1.25%); MES ($1.25) 4 / 8. BTC: $50 risk / $200 stop = 0.25 BTC. Cross-Trading: analyze ES, execute MES.
- Fees: Binance USDT-M standard ~0.02% maker / ~0.05% taker per side; all-taker round trip ~0.1% of notional. 1-5m targets ~0.2% are fee-eaten; prefer 15-30m with ~0.6-1% targets. Recommends backtesting to measure fee impact.

## 80. [Core L4.3] Market Replay — https://learn.atas.net/ru/volume-basics/atas-volume-core/l4-3market-replay
- Replay of stored ticks + Level II. Modes: ticks + real book; ticks + generated book (recommended for cluster/profile tasks); generated ticks and book. PLUS tier required. Replay Account demo.
- Practice algorithm: read task (e.g. POC retest confirmed by footprint) → run at 1× without peeking → record decision → open trade with SL/TP → fast-forward and conclude; journal; accumulate win rate / R:R / PnL statistics. No numbers.

## 81. [Core L4.4] Homework review — https://learn.atas.net/ru/volume-basics/atas-volume-core/l4-4-homework-review
- Five Replay cases: (1) 6E M30 profile Jun 16-25 → reversal, M5 entry Jun 26; (2) GC M5 scale 3, 13 Jul 2026, downtrend continuation via footprint; (3) 6E M5 scale 1, 13 Jul 2026, mark all setups, reversal entry; (4) 6E M5 26 Jun, entries with LTF development; (5) GC M30 scale 5 + M5 scale 3, 22 Jul 2026, M30 candle setups then M5 entries.
- Final task: pick setup → zones and control signs via profile + footprint → entry/stop by case rules → size from money risk → log several trades. No numbers/claims.

---

# Synthesis for VOLTEX/CSI (what is testable and with which data)

Quantified rules found in this group (the only places with hard numbers):
- Bar delta% = (ask − bid)/volume: < 5% balance, 5-10% grey, ≥ 10% initiative (learn L42, L47-49). Needs DELTA per bar (crypto: aggressor flag in trade stream → exact).
- Footprint imbalance: diagonal ask(P) vs bid(P−1) ≥ 2× (200%) / ≥ 4× strong (L43); ATAS working value 300% (150-400%) (L67, video 52); course L2.1 says 3-5×. Stacked = ≥ 3 consecutive (L44). Needs FOOTPRINT.
- Abnormal level volume ≥ 3× neighbors; calibrate on ~10 sessions (L45); absorption example ≈15× neighbors.
- Finished/unfinished auction at bar extreme: zero vs non-zero opposite-side volume at high/low (L42, L44; blog 13 uses ≥ 100 contracts filter on gold).
- CVD divergence decision tree (absorption / lack of participation / stop run) with delta% gates (L47-49); session-anchored CVD; first 3-5 1m candles after open.
- Value area 70% (blog) / 68% (course L2.3) / 40% (course module 3). 80% rule: two consecutive 30m bars back inside prior VA → 80% traverse (attributed to Dalton; no test).
- Trend day = range > 3× Initial Balance, ~9.5% of days (blog 22).
- VSA: No Demand volume ≤ last two bars; climax volume > 2× average (blog 27, 31; video 54 says 2-3×); Elder: > 2× normal volume warns of trend change; Wyckoff SC 2-3× average, BC ~2×.
- Two-candle footprint reversal Setup 1/Setup 2 (L75) with stop beyond extreme + few ticks, partial at 1:1 (L76).
- Risk: ≤ 1% per trade (video 62), per-setup 0.5-3% table (L78); break-even WR table; daily loss ≤ 1/3 weekly (video 56).
- Fees: Binance taker round trip ~0.1% → avoid targets < ~0.6% (L79) — consistent with our prior finding that short-horizon signals die after costs.

No article in this group reports a measured backtest, win rate or profit factor; every R:R (1:3 … 1:40) is anecdotal/illustrative, and the only probabilities (80% rule, 9.5% trend days, 70-80% time in range, 65-80% textbook pattern rates) are attributed/uncited.

