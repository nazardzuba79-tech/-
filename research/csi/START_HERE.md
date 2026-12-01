# CSI: start here (for Claude, Codex or any later session)

Written 2026-12-01 by Claude at the owner's request: "make a copy so that Codex or you can continue later". This file is the map. Details are in the files it points to. The owner reads Ukrainian only and is not a programmer; everything written for him is in plain Ukrainian (`*_UA.md`).

## Where everything is

| What | Where |
|---|---|
| Repository | `nazardzuba79-tech/-`, branch `claude/intelligent-mendel-mlpslf` (no pull request by the owner's rule). Local clone: `C:\Users\nazar\VOLTEX-CSI` |
| All CSI indicator work | `research/csi/tradingview/` |
| Owner's manual (what exists, how to use it) | `research/csi/tradingview/MANUAL_UA.md` |
| Index of files and reports | `research/csi/tradingview/README_UA.md` |
| Chronological log of every task | `docs/AI_HANDOFF.md` (append an entry after each task) |
| Machine-readable state | `research/csi/RUN_STATE.json` (block `product_v1`) |
| Research programme (what comes next and why) | `research/csi/RESEARCH_PROGRAM_UA.md` |
| Independent validation reports | `research/csi/tradingview/validation/` |
| One page with today's state of every rule and paper account | `research/csi/tradingview/today/TODAY_UA.md` (rebuilt daily 10:45) |
| Every hypothesis ever tested (68 so far) | `research/csi/v1/experiments/experiments.jsonl` |
| Backup | Git tag `csi-backup-20261201` on GitHub; zip archive and git bundle on the laptop in `C:\Users\nazar\Downloads\CSI TradingView — зібрані дані\` |

## What exists in the owner's accounts and on his laptop

- **TradingView** (Premium, his account): scripts "CSI Сигнал", "CSI Портфель", "CSI Система", "CSI Тренд", "CSI Трейдер", "CSI Режим ринку", "CSI Шкала циклу", "CSI Зони циклу", "CSI Дно", "CSI Вершина". Sources: `tradingview/pine/*.pine` (the saved scripts equal these files). Layout "CSI Індикатори" (`/chart/BHFTzPbV/`). 17 alerts on BITSTAMP:BTCUSD. Script ids are in `RUN_STATE.json`.
- **ATAS X**: tab "CSI BTC" (4H, 1H, 15m charts of BTCUSDT@Bybit), script indicator "CSI Сигнал" (source `tradingview/atas/CSI_Signal.atas.pine`), script "CSI Плечо" (also saved in TradingView as "CSI Плечо", `tradingview/pine/CSI_Plecho.pine`, on chart 2 of the layout with four alerts; leverage version of the signal: per-step entry, liquidation price, exit level; source `tradingview/atas/CSI_Plecho.atas.pine`, tab "CSI Плече", report `tradingview/RESULTS_LEVERAGE_UA.md`; the owner trades with x5 and x10), script "CSI Зведений (ATAS)" (state gauge built from the scan of all built-in indicators, source `tradingview/atas/CSI_Composite.cs`; no trade labels because the strategy failed, see `tradingview/RESULTS_ATAS_SCAN_UA.md`), script "CSI Сканер індикаторів" (research tool, `tradingview/atas/CSI_IndicatorScan.cs`), chart templates "CSI Сигнал 4H", "CSI Зведений 1H", "CSI Потік 1H", "CSI Потік 15m". ATAS is driven through its own local MCP server; see `docs/AI_HANDOFF.md` entry "ATAS X connected".
- **Windows scheduled tasks** (all headless, all paper, no real money): "CSI Paper Trading Update" 10:00, "CSI Paper Swing Update" 10:20, "CSI Paper Signal Update" 10:25, "CSI Paper Hedge Update" 10:30, "CSI Portfolio Scan" 10:35, "CSI Today Page" 10:45, "CSI Bot" every 15 minutes.
- **Bot**: `tradingview/bot/` (`README_UA.md` there). Runs in paper mode. Exchange modes exist but were never run: there are no keys here.

## What is established (short)

- BTC: the combined signal "CSI Сигнал" (share of three trend rules in market) gives about the return of buy-and-hold with half the drawdown on 2016–2026 history; a candidate, forward paper record in `tradingview/paper_signal/`.
- Altcoins: holding a coin only while its daily Donchian 20/10 is in the market ("CSI Портфель") turned a losing basket into a positive one on 2018–2026 history with delisted coins included, but it is negative since 2022; forward paper record in `tradingview/portfolio/`.
- Not a price forecast: spot always held plus a signal-sized short on the perpetual (the short earns funding) beat the same signal with idle cash on BTC and ETH and failed on SOL; pure funding carry was positive every year on BTC since 2020; forward paper record in `tradingview/paper_hedge/`.
- Failed and reported as failed: funding carry across many coins, breadth filters, time-of-day rule, a walk-forward model on flow features, fixed-weight combinations of the passed parts, volatility sizing, shorts, every intraday rule on 15m/1h (30 rules), order-flow additions from ATAS, a composite of the eight best built-in ATAS indicators on 1H and on 4H (scan of 225 classes), the same indicators as slow trend rules (263 rules) and a five-rule momentum family added to E3 (`tradingview/RESULTS_ATAS_TREND_UA.md`), top detection, the 200-day regime on altcoins.

## Rules of the project (the owner's, still in force)

1. Answer in plain Ukrainian. No profit promises. Failed attempts are shown next to successful ones.
2. Every test: plan committed before data and calculation (`PREREGISTRATION_*.md`), cost 0.15% per trade, benchmarks buy-and-hold and the 200-day rule, no parameter fitting, halves of the period checked separately.
3. New scripts are created as new, named "CSI …". The owner's own saved scripts, layouts, ATAS tabs and alerts are never deleted or edited. Nothing is published. Nothing is bought.
4. Since 2026-12-01 every result that passes gets an independent validator: a separate agent that writes its own code from the plan without seeing the author's numbers and tries to break the result (the owner asked for less template work and passed on this practice).
4a. Since 2026-12-01 the owner does not want to be asked about routine project steps: decide, do, report.
5. Never: enter keys or passwords, place orders, switch the bot to real money. Those are the owner's own actions.
6. Do not touch `src/`, `frontend/`, `prisma/` of the main product. Frozen paper rules (`paper/`, `paper_da/`, `paper_swing/frozen_rule.json`, `paper_signal/frozen_rule.json`, `paper_hedge/frozen_rule.json`, `portfolio/frozen_rule.json`) are never changed.

## How to continue

1. `git pull --rebase --autostash` on the branch; read the last entries of `docs/AI_HANDOFF.md`.
2. Node.js 24 is installed on the laptop; Python is not. All analysis is plain Node without packages.
3. To re-run a check, the commands are in the header comment of each file in `tradingview/analysis/`.
4. Large data files are not in git: `tradingview/exports/big/` (re-download with `analysis/fetch_binance_perp.js` and `analysis/fetch_binance_spot_all_1d.js`; checksums in `tradingview/exports/README.md`). A copy is inside the laptop archive.
5. To restore the repository from the laptop backup without GitHub: `git clone "<path to>\CSI git bundle 2026-12-01.bundle" -b claude/intelligent-mendel-mlpslf`.
