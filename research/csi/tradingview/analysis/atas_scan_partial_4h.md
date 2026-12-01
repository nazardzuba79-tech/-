# ATAS indicator scan: partial raw results, 4H chart (interrupted)

Superseded on 2026-12-01 by the finished scan: `atas_scan_raw_4h.txt`, `atas_scan_raw_1h.txt` and the report `../RESULTS_ATAS_SCAN_UA.md`. Kept as the record of the first, interrupted run.

Plan: `PREREGISTRATION_ATAS_SCAN.md`. Chart: BTCUSDT@Bybit 4H, 8,996 closed bars. Research part 2022-12-13..2025-09-19, holdout ..2026-11-26. Horizons 1, 6, 30 bars. 237 of 297 built-in indicator classes are eligible (the rest are panels, order-book indicators or have no numeric series).

Status on 2026-12-01 19:15 Kyiv time: 4 of 12 portions measured (80 classes, 89 numeric series). The scan was interrupted: ATAS stopped responding with 55 GB of memory in use after several heavy and overlapping preview runs (my fault: three runs were started in parallel and timed-out runs kept computing inside ATAS). Nothing below is a final result.

Format of a line: `Class.series` (a trailing `~` means the series lies near price and was converted to the distance of price from it), rank IC on the research part / signs in its four quarters / rank IC on the holdout. `*` = informative by the registered rule (|IC| >= 0.03 and the same sign in all four quarters).

## Horizon 1 bar (4 hours)

Informative on the research part: AveragePriceBar.1~ -0.077/----/-0.057; BlockMA.1~ -0.065/----/-0.030; BlockMA.2~ -0.058/----/-0.023; Delta.2 -0.054/----/-0.020; BollingerBands.2~ -0.048/----/-0.011; BidAskVR.1 -0.048/----/-0.016; Delta.3 -0.048/----/-0.008; Delta.6 -0.048/----/-0.008; BollingerBands.1~ -0.045/----/-0.025; Donchian.1~ -0.045/----/-0.024; DeTrendedDi.1 -0.045/----/-0.025; DeTrended.1 -0.045/----/-0.023; BollingerBandsPercent.1 -0.044/----/-0.019; EMA.1~ -0.044/----/-0.032; AdaptiveRsiAverage.1~ -0.039/----/-0.030; DEMA.1~ -0.039/----/-0.017; BollingerBands.3~ -0.034/----/-0.033; BWMA.1~ -0.033/----/-0.028; BidAsk.1 -0.033/----/0.002; CCI.1 -0.033/----/-0.014; DtOscillator.1 -0.033/----/-0.006; AroonOscillator.1 -0.032/----/0.003; AMA.1~ -0.032/----/-0.030; ATRN.1 0.032/++++/-0.023; CBI.1 -0.032/----/-0.010; Demand.1 -0.032/----/-0.013; Angle.1 -0.031/----/0.014.

Reading: almost every informative series has a negative sign and is some form of "price is above its own average or channel" or "buyers dominated the bar". It is the same short-horizon mean reversion found earlier on Binance hourly data; on the holdout it is weaker (about -0.01 to -0.03) but mostly keeps its sign.

## Horizon 6 bars (1 day)

Informative on the research part: ATRN.1 0.066/++++/-0.058; ATR.1 0.054/++++/-0.063; BollingerBands.2~ -0.051/----/0.014; DeTrended.1 -0.045/----/0.003; BarRange.1 0.040/++++/-0.047; Delta.2 -0.039/----/0.018; Delta.4 -0.039/----/-0.021; BidAsk.1 -0.037/----/0.039; BidAsk.2 0.032/++++/-0.035.

Reading: of nine series only one keeps its sign on the holdout with |IC| >= 0.02 (Delta.4). The volatility series (ATR, bar range) flip sign: "high volatility, then growth" held in 2023-2025 and reversed in the 2025-2026 decline. That is a property of the market phase, not information.

## Horizon 30 bars (5 days)

Informative on the research part: Delta.4 -0.044/----/-0.011. Nothing else.

## One trial of the selection and strategy step (portion 3 only, not the registered final run)

Kept: DeTrended.1. Composite rank IC 0.045 on research, -0.003 on holdout. Long/short after 0.15% cost: -88.6% (research), -63.5% (holdout). Long-only: -25.0% and -49.0%. Buy and hold over the same parts: +580.4% and -48.2%.

## Portions not measured yet

Portions 4 to 11 (classes from FairValueGap to the end of the list, including the order-flow ones: MarketPower, OpenInterest, OIAnalyzer, SpeedOfTape, VWAP, Volume, ClusterStatistic, AggregatedLiquidations, BigTrades, Absorption). DynamicLevels and DynamicLevelsChannel were left out of portion 3 as too heavy. Portion 4 has a class that throws an error and one that is too slow. The 1H chart was not started.

## The scanner

The script is saved in the owner's ATAS as "CSI Сканер індикаторів". The copy in `atas/CSI_IndicatorScan.cs` is one revision behind the version that produced these numbers (the working version builds its child indicators in a property setter, not in OnInitialize); it will be synchronised when ATAS is running again.

## Lessons for the next run

One preview at a time, never in parallel. Portions of at most 8 classes. Check ATAS memory before each run and stop if it grows. Leave out classes that time out instead of retrying them.
