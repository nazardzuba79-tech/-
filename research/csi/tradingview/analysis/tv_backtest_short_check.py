#!/usr/bin/env python3
"""Independent re-calculation of PREREGISTRATION_TV_SHORT.md.

Written only from the protocol and SHORT_TEST_NOTES.md; it does not import or
read the reference calculation.

Usage:
  python3 tv_backtest_short_check.py <csi.db> <btc_1h.csv.gz> <eth_1h.csv.gz>
                                     <btc_bitstamp_1d.csv> <coins_1d.json.gz> <out.json>

Rule logic and accounting are plain Python. numpy is used only inside
placebo_p() to speed up the 1000 circular shifts.
"""
import bisect
import csv
import gzip
import json
import random
import sqlite3
import sys
from datetime import date, datetime, timedelta

FEES = [("0.15", 0.0015), ("0.05", 0.0005)]
VERDICT_FEE = 0.0015
RANK_N = 180
RANK_MAX_AGE = 270
PLACEBO_SHIFTS = 1000
PLACEBO_SEED = 20261130

A_RULES = ["A1", "A2", "A3", "A4", "A5", "A6", "A7", "A8", "A9"]
B_RULES = ["B1", "B2", "B3", "B4", "B5"]
BC_RULES = B_RULES + ["C1", "C2"]


def od(s):
    return date.fromisoformat(s).toordinal()


def ds(o):
    return date.fromordinal(o).isoformat()


# ----------------------------------------------------------------- loading

def load_series(db, source, metric, asset, zero_is_missing=False):
    """dict: day ordinal -> value. NULL rows are absent."""
    out = {}
    cur = db.execute(
        "SELECT date, value FROM series WHERE source=? AND metric=? AND asset=?"
        " AND value IS NOT NULL ORDER BY date",
        (source, metric, asset),
    )
    for d, v in cur:
        if zero_is_missing and v == 0:
            continue
        out[od(d)] = float(v)
    return out


def load_hourly(path):
    """Bars as parallel lists; the last (unclosed) row is dropped."""
    with gzip.open(path, "rt", newline="") as fh:
        rows = list(csv.reader(fh))
    head = rows[0]
    assert head[:6] == ["time", "open", "high", "low", "close", "volume"], head[:6]
    rows = rows[1:-1]
    bars = {"time": [], "open": [], "high": [], "low": [], "close": [], "volume": []}
    for r in rows:
        bars["time"].append(r[0])
        bars["open"].append(float(r[1]))
        bars["high"].append(float(r[2]))
        bars["low"].append(float(r[3]))
        bars["close"].append(float(r[4]))
        bars["volume"].append(float(r[5]))
    # every bar must follow the previous one by exactly one hour
    prev = None
    for s in bars["time"]:
        cur = datetime.strptime(s, "%Y-%m-%dT%H:%MZ")
        if prev is not None and cur - prev != timedelta(hours=1):
            raise SystemExit("hourly gap before %s in %s" % (s, path))
        prev = cur
    return bars


def load_bitstamp_daily(path):
    with open(path, "rt", newline="") as fh:
        rows = list(csv.reader(fh))
    rows = rows[1:-1]
    return [(od(r[0]), float(r[4])) for r in rows]


def load_coin_daily(path, sym):
    with gzip.open(path, "rt") as fh:
        j = json.load(fh)
    rows = j[sym]["rows"][:-1]
    return [(od(r[0]), float(r[4])) for r in rows]


# ----------------------------------------------------------------- helpers

def regime_from_rows(rows):
    """rows: [(day, close)] as they are. dict day -> True (close > mean of the
    last 200 rows ending at that row) / False. Absent before 200 rows exist."""
    out = {}
    closes = [c for _, c in rows]
    for i in range(199, len(rows)):
        avg = sum(closes[i - 199:i + 1]) / 200.0
        out[rows[i][0]] = closes[i] > avg
    return out


class Ranked:
    """A daily series with the protocol's rank R(x, D)."""

    def __init__(self, xmap):
        self.xmap = xmap
        self.days = sorted(xmap)
        self.vals = [xmap[d] for d in self.days]

    def count(self, D):
        """Number of the 180 most recent earlier values that are <= x(D);
        None when R is undefined. R = count / 180."""
        if D not in self.xmap:
            return None
        i = bisect.bisect_left(self.days, D)  # values strictly before D: [0, i)
        if i < RANK_N:
            return None
        if D - self.days[i - RANK_N] > RANK_MAX_AGE:
            return None
        x = self.xmap[D]
        c = 0
        for v in self.vals[i - RANK_N:i]:
            if v <= x:
                c += 1
        return c


def three_day(xmap, mean):
    out = {}
    for D in xmap:
        if (D - 1) in xmap and (D - 2) in xmap:
            s = xmap[D - 2] + xmap[D - 1] + xmap[D]
            out[D] = s / 3.0 if mean else s
    return out


# R >= 0.90 <=> count >= 162 ; R <= 0.10 <=> count <= 18 ; R <= 0.20 <=> count <= 36
HI_CNT = 162
LO_CNT = 18
A9_CNT = 36


def extreme_target(ranked, D, hi_pos, lo_pos):
    c = ranked.count(D)
    if c is None:
        return 0
    if c >= HI_CNT:
        return hi_pos
    if c <= LO_CNT:
        return lo_pos
    return 0


# -------------------------------------------------------------- accounting

def account(pos, ret, fund, fee, bars_per_day):
    """Bar factor = (1 - fee*|pos - prev|) * (1 + pos*(r - funding))."""
    n = len(pos)
    eq = 1.0
    peak = 1.0
    mdd = 0.0
    prev = 0
    entries = 0
    for i in range(n):
        p = pos[i]
        eq *= (1.0 - fee * abs(p - prev)) * (1.0 + p * (ret[i] - fund[i]))
        if eq > peak:
            peak = eq
        dd = eq / peak - 1.0
        if dd < mdd:
            mdd = dd
        if p != 0 and (prev == 0 or (p > 0) != (prev > 0)):
            entries += 1
        prev = p
    total = eq - 1.0
    days = n / float(bars_per_day)
    annual = (1.0 + total) ** (365.0 / days) - 1.0
    ratio = annual / abs(mdd) if mdd != 0 else None
    return {"total": total, "annual": annual, "mdd": mdd, "ratio": ratio, "entries": entries}


def pct(x):
    return round(x * 100.0, 2) + 0.0


def fmt(m):
    return {
        "total_pct": pct(m["total"]),
        "annual_pct": pct(m["annual"]),
        "max_dd_pct": pct(m["mdd"]),
        "ratio": None if m["ratio"] is None else round(m["ratio"], 3) + 0.0,
        "entries": m["entries"],
    }


def placebo_p(pos, ret, fund, fee, bars_per_day, actual_ratio, rng):
    """1000 circular shifts of the held-position array (numpy for speed only)."""
    if actual_ratio is None:
        return None
    import numpy as np
    n = len(pos)
    lo = -(-n // 10)          # ceil(0.1 n)
    hi = (9 * n) // 10        # floor(0.9 n)
    p0 = np.array(pos, dtype=float)
    net = np.array(ret, dtype=float) - np.array(fund, dtype=float)
    days = n / float(bars_per_day)
    ge = 0
    for _ in range(PLACEBO_SHIFTS):
        k = rng.randint(lo, hi)
        p = np.roll(p0, k)
        prev = np.empty(n)
        prev[0] = 0.0
        prev[1:] = p[:-1]
        eq = np.cumprod((1.0 - fee * np.abs(p - prev)) * (1.0 + p * net))
        peak = np.maximum(np.maximum.accumulate(eq), 1.0)
        mdd = float(np.min(eq / peak - 1.0))
        if mdd >= 0.0:
            continue  # ratio undefined
        annual = float(eq[-1]) ** (365.0 / days) - 1.0
        if annual / abs(mdd) >= actual_ratio:
            ge += 1
    return round((1 + ge) / float(PLACEBO_SHIFTS + 1), 4)


def evaluate(names, P, ret, fund, bench, bars_per_day, placebo):
    n = len(ret)
    zero = [0.0] * n
    h = n // 2
    out = {"bars": n, "benchmarks": {}, "rules": {}}
    rng = random.Random(PLACEBO_SEED)
    for key, fee in FEES:
        out["benchmarks"][key] = {
            b: fmt(account(bench[b], ret, zero, fee, bars_per_day)) for b in ("HOLD", "TREND200")
        }
        d = {}
        for nm in names:
            m = account(P[nm], ret, fund, fee, bars_per_day)
            f = fmt(m)
            f["half1_total_pct"] = pct(account(P[nm][:h], ret[:h], fund[:h], fee, bars_per_day)["total"])
            f["half2_total_pct"] = pct(account(P[nm][h:], ret[h:], fund[h:], fee, bars_per_day)["total"])
            if placebo and key == "0.15":
                f["placebo_p"] = placebo_p(P[nm], ret, fund, fee, bars_per_day, m["ratio"], rng)
            d[nm] = f
        out["rules"][key] = d
    return out


def walk_forward(names, P, ret, fund, bench, bars_per_day, starts, start_labels):
    """starts: held-bar indices where selection periods begin (ascending)."""
    n = len(ret)
    zero = [0.0] * n
    comp = [0] * n
    picks = []
    for j, s in enumerate(starts):
        e = starts[j + 1] if j + 1 < len(starts) else n
        best = None
        best_ratio = None
        for nm in names:
            m = account(P[nm][:s], ret[:s], fund[:s], VERDICT_FEE, bars_per_day)
            if m["entries"] < 5 or m["ratio"] is None or not (m["ratio"] > 0):
                continue
            if best is None or m["ratio"] > best_ratio:
                best = nm
                best_ratio = m["ratio"]
        picks.append({"from": start_labels[j], "rule": best})
        if best is not None:
            for i in range(s, e):
                comp[i] = P[best][i]
    s0 = starts[0]
    res = {"picks": picks, "composite": {}, "benchmarks": {}}
    for key, fee in FEES:
        res["composite"][key] = fmt(account(comp[s0:], ret[s0:], fund[s0:], fee, bars_per_day))
        res["benchmarks"][key] = {
            b: fmt(account(bench[b][s0:], ret[s0:], zero[s0:], fee, bars_per_day))
            for b in ("HOLD", "TREND200")
        }
    return res, comp


# ----------------------------------------------------------- daily (part A)

class Daily:
    """Daily series of one market and the targets of rules A1..A9.

    target(rule, D) is the decision taken from data of day D; it is HELD on D+1.
    """

    def __init__(self, db, pair, dvol_asset):
        g = lambda metric, **kw: load_series(db, "binance_vision", metric, pair, **kw)
        self.F = g("funding_rate_daily")
        self.OI = g("open_interest", zero_is_missing=True)
        self.BAS = g("perp_spot_basis")
        self.LSR = g("long_short_ratio")
        self.TOP = g("toptrader_ls_position_ratio")
        self.TAK = g("taker_buy_sell_ratio")
        self.O = g("spot_open")
        self.C = g("spot_close")
        self.DV = load_series(db, "deribit", "dvol_close", dvol_asset)
        self.rA1 = Ranked(three_day(self.F, mean=False))
        self.rA2 = Ranked(three_day(self.BAS, mean=True))
        self.rA3 = Ranked(self.LSR)
        self.rA4 = Ranked(self.TOP)
        self.rA5 = Ranked(three_day(self.TAK, mean=True))
        self.rDV = Ranked(self.DV)
        self.spot_rows = sorted(self.C.items())
        self.regime = regime_from_rows(self.spot_rows)

    def a6_trigger(self, D):
        OI, C = self.OI, self.C
        if D in OI and (D - 1) in OI and D in C and (D - 1) in C:
            return (OI[D] / OI[D - 1] - 1.0 <= -0.05) and (C[D] < C[D - 1])
        return False

    def a8_trigger(self, D):
        DV = self.DV
        if D in DV and (D - 1) in DV:
            return DV[D] / DV[D - 1] - 1.0 >= 0.10
        return False

    def target(self, rule, D):
        if rule == "A1":
            return extreme_target(self.rA1, D, -1, +1)
        if rule == "A2":
            return extreme_target(self.rA2, D, -1, +1)
        if rule == "A3":
            return extreme_target(self.rA3, D, -1, +1)
        if rule == "A4":
            return extreme_target(self.rA4, D, +1, -1)
        if rule == "A5":
            return extreme_target(self.rA5, D, +1, -1)
        if rule == "A6":
            return 1 if (self.a6_trigger(D) or self.a6_trigger(D - 1) or self.a6_trigger(D - 2)) else 0
        if rule == "A7":
            OI, C = self.OI, self.C
            if D in OI and (D - 7) in OI and D in C and (D - 7) in C:
                if OI[D] / OI[D - 7] - 1.0 >= 0.10:
                    if C[D] > C[D - 7]:
                        return 1
                    if C[D] < C[D - 7]:
                        return -1
            return 0
        if rule == "A8":
            return 1 if (self.a8_trigger(D) or self.a8_trigger(D - 1) or self.a8_trigger(D - 2)) else 0
        if rule == "A9":
            c = self.rDV.count(D)
            C = self.C
            if c is not None and c <= A9_CNT and D in C and (D - 20) in C:
                if C[D] > C[D - 20]:
                    return 1
                if C[D] < C[D - 20]:
                    return -1
            return 0
        raise ValueError(rule)


def part_A(dly, start, end, wf_start, placebo):
    held = list(range(od(start), od(end) + 1))
    for E in held:
        if E not in dly.O or (E + 1) not in dly.O:
            raise SystemExit("spot_open missing around " + ds(E))
    ret = [dly.O[E + 1] / dly.O[E] - 1.0 for E in held]
    fund = [dly.F.get(E, 0.0) for E in held]
    P = {r: [dly.target(r, E - 1) for E in held] for r in A_RULES}
    bench = {
        "HOLD": [1] * len(held),
        "TREND200": [1 if dly.regime.get(E - 1) is True else 0 for E in held],
    }
    out = evaluate(A_RULES, P, ret, fund, bench, 1, placebo)
    w0 = od(wf_start)
    starts = []
    labels = []
    for i, E in enumerate(held):
        dd = date.fromordinal(E)
        if E >= w0 and dd.day == 1 and dd.month in (1, 7):
            starts.append(i)
            labels.append(ds(E))
    out["walk_forward"], _ = walk_forward(A_RULES, P, ret, fund, bench, 1, starts, labels)
    return out


# ----------------------------------------------------- hourly (parts B, C)

def rolling_max(x, n):
    out = [None] * len(x)
    for t in range(n, len(x)):
        out[t] = max(x[t - n:t])
    return out


def rolling_min(x, n):
    out = [None] * len(x)
    for t in range(n, len(x)):
        out[t] = min(x[t - n:t])
    return out


def ema(close, n):
    out = [None] * len(close)
    if len(close) < n:
        return out
    k = 2.0 / (n + 1)
    e = sum(close[:n]) / float(n)
    out[n - 1] = e
    for t in range(n, len(close)):
        e = close[t] * k + e * (1.0 - k)
        out[t] = e
    return out


def state_machine(n, long_sig, short_sig, exit_long, exit_short, limit, reset_same):
    """Decision after each close; dec[t] is held on bar t+1."""
    dec = [0] * n
    state = 0
    age = 0
    for t in range(n):
        L = long_sig[t]
        S = short_sig[t]
        if state == 0:
            if L:
                state, age = 1, 0
            elif S:
                state, age = -1, 0
        elif state == 1:
            age += 1
            if S:
                state, age = -1, 0
            elif reset_same and L:
                age = 0
            elif (exit_long is not None and exit_long[t]) or age >= limit:
                state = 0
        else:
            age += 1
            if L:
                state, age = 1, 0
            elif reset_same and S:
                age = 0
            elif (exit_short is not None and exit_short[t]) or age >= limit:
                state = 0
        dec[t] = state
    return dec


def hourly_decisions(bars, regime, dly):
    """Decisions of B1..B5, C1, C2 and of the 200-day benchmark for every bar
    of the file. dec[t] is taken at the close of bar t and held on bar t+1."""
    T = bars["time"]
    O, H, L, C, V = bars["open"], bars["high"], bars["low"], bars["close"], bars["volume"]
    n = len(T)

    # UTC day of bar t+1 (the bar on which decision t is held); daily values
    # used by decision t are those of the day before it.
    dprev = []
    for t in range(n):
        nxt = datetime.strptime(T[t], "%Y-%m-%dT%H:%MZ") + timedelta(hours=1)
        dprev.append(nxt.date().toordinal() - 1)

    HH12, HH24, HH48 = rolling_max(H, 12), rolling_max(H, 24), rolling_max(H, 48)
    LL12, LL24, LL48 = rolling_min(L, 12), rolling_min(L, 24), rolling_min(L, 48)
    VA = [None] * n
    for t in range(168, n):
        VA[t] = sum(V[t - 168:t]) / 168.0
    E50, E200 = ema(C, 50), ema(C, 200)

    gt = lambda a, b: (b is not None) and a > b
    lt = lambda a, b: (b is not None) and a < b

    # ---- B1
    vol2 = [VA[t] is not None and V[t] >= 2.0 * VA[t] for t in range(n)]
    b1_long = [vol2[t] and gt(C[t], HH24[t]) for t in range(n)]
    b1_short = [vol2[t] and lt(C[t], LL24[t]) for t in range(n)]
    b1_xl = [lt(C[t], LL12[t]) for t in range(n)]
    b1_xs = [gt(C[t], HH12[t]) for t in range(n)]
    B1 = state_machine(n, b1_long, b1_short, b1_xl, b1_xs, 48, False)

    # ---- B2
    TR = [None] * n
    for t in range(1, n):
        TR[t] = max(H[t] - L[t], abs(H[t] - C[t - 1]), abs(L[t] - C[t - 1]))
    v = [None] * n
    for t in range(24, n):
        v[t] = (sum(TR[t - 23:t + 1]) / 24.0) / C[t]
    qcnt = [None] * n                      # q[t] = qcnt[t] / 720
    for t in range(24 + 720, n):
        vt = v[t]
        c = 0
        for x in v[t - 720:t]:
            if x <= vt:
                c += 1
        qcnt[t] = c
    squeeze = [False] * n
    for t in range(1, n):
        squeeze[t] = qcnt[t - 1] is not None and qcnt[t - 1] * 5 <= 720   # q <= 0.20
    b2_long = [squeeze[t] and gt(C[t], HH48[t]) for t in range(n)]
    b2_short = [squeeze[t] and lt(C[t], LL48[t]) for t in range(n)]
    b2_xl = [lt(C[t], LL24[t]) for t in range(n)]
    b2_xs = [gt(C[t], HH24[t]) for t in range(n)]
    B2 = state_machine(n, b2_long, b2_short, b2_xl, b2_xs, 72, False)

    # ---- B3
    b3_long = [False] * n
    b3_short = [False] * n
    for t in range(168, n):
        if V[t] >= 4.0 * VA[t]:
            chg = C[t] / C[t - 24] - 1.0
            if chg <= -0.03 and C[t] < O[t]:
                b3_long[t] = True
            if chg >= 0.03 and C[t] > O[t]:
                b3_short[t] = True
    B3 = state_machine(n, b3_long, b3_short, None, None, 24, True)

    # ---- B4, B5, 200-day benchmark
    B4 = [0] * n
    B5 = [0] * n
    TREND = [0] * n
    for t in range(n):
        reg = regime.get(dprev[t])          # True above / False below / None undefined
        if reg is True:
            TREND[t] = 1
        if E200[t] is None:
            continue
        if E50[t] > E200[t] and reg is True:
            B4[t] = 1
        elif E50[t] < E200[t] and reg is False:
            B4[t] = -1
            B5[t] = -1

    # ---- C1, C2 (A1 of the day before the held bar's day)
    rank_cache = {}

    def a1_count(D):
        if D not in rank_cache:
            rank_cache[D] = dly.rA1.count(D)
        return rank_cache[D]

    c1_long = [False] * n
    c1_short = [False] * n
    C2 = [0] * n
    for t in range(n):
        c = a1_count(dprev[t])
        if c is None:
            continue
        if b1_long[t] and c < HI_CNT:       # rank < 0.90
            c1_long[t] = True
        if b1_short[t] and c > LO_CNT:      # rank > 0.10
            c1_short[t] = True
        if c >= HI_CNT:                     # A1 says short for the held day
            if lt(C[t], E50[t]):
                C2[t] = -1
        elif c <= LO_CNT:                   # A1 says long
            if gt(C[t], E50[t]):
                C2[t] = 1
    C1 = state_machine(n, c1_long, c1_short, b1_xl, b1_xs, 48, False)

    return {"B1": B1, "B2": B2, "B3": B3, "B4": B4, "B5": B5, "C1": C1, "C2": C2,
            "TREND200": TREND}


def hourly_window(bars, dec, t_from, t_to, names, fund_map):
    """Held bars with open time in [t_from, t_to]."""
    T, O, C = bars["time"], bars["open"], bars["close"]
    idx = [u for u in range(len(T)) if t_from <= T[u] <= t_to]
    assert idx and idx[0] >= 1 and idx == list(range(idx[0], idx[-1] + 1))
    last = idx[-1]
    ret = []
    fund = []
    for u in idx:
        if u == last:
            ret.append(C[u] / O[u] - 1.0)
        else:
            ret.append(O[u + 1] / O[u] - 1.0)
        if fund_map is None:
            fund.append(0.0)
        else:
            fund.append(fund_map.get(od(T[u][:10]), 0.0) / 24.0)
    P = {nm: [dec[nm][u - 1] for u in idx] for nm in names}
    bench = {"HOLD": [1] * len(idx), "TREND200": [dec["TREND200"][u - 1] for u in idx]}
    return idx, ret, fund, P, bench


def part_BC(bars, dec, dly, placebo):
    idx, ret, fund, P, bench = hourly_window(
        bars, dec, "2024-02-01T00:00Z", "2026-08-31T23:00Z", BC_RULES, dly.F)
    out = evaluate(BC_RULES, P, ret, fund, bench, 24, placebo)
    starts = []
    labels = []
    for i, u in enumerate(idx):
        s = bars["time"][u]
        if s >= "2024-07-01T00:00Z" and s[8:10] == "01" and s[11:] == "00:00Z" and s[5:7] in ("01", "04", "07", "10"):
            starts.append(i)
            labels.append(s[:10])
    out["walk_forward"], _ = walk_forward(BC_RULES, P, ret, fund, bench, 24, starts, labels)
    return out


def part_B_extra(bars, dec):
    idx, ret, fund, P, bench = hourly_window(
        bars, dec, "2026-09-01T00:00Z", "2026-11-25T23:00Z", B_RULES, None)
    return evaluate(B_RULES, P, ret, fund, bench, 24, False)


# -------------------------------------------------------------------- main

def build(db_path, btc_1h, eth_1h, btc_1d, coins_1d):
    db = sqlite3.connect("file:" + db_path + "?mode=ro", uri=True)
    d_btc = Daily(db, "btcusdt", "btc")
    d_eth = Daily(db, "ethusdt", "eth")
    db.close()
    bars_btc = load_hourly(btc_1h)
    bars_eth = load_hourly(eth_1h)
    reg_btc = regime_from_rows(load_bitstamp_daily(btc_1d))
    reg_eth = regime_from_rows(load_coin_daily(coins_1d, "ETH"))
    dec_btc = hourly_decisions(bars_btc, reg_btc, d_btc)
    dec_eth = hourly_decisions(bars_eth, reg_eth, d_eth)
    ctx = {"d_btc": d_btc, "d_eth": d_eth, "bars_btc": bars_btc, "bars_eth": bars_eth,
           "reg_btc": reg_btc, "reg_eth": reg_eth, "dec_btc": dec_btc, "dec_eth": dec_eth}
    return ctx


def main(argv):
    if len(argv) != 7:
        raise SystemExit(__doc__)
    ctx = build(*argv[1:6])
    res = {
        "A": {
            "BTC": part_A(ctx["d_btc"], "2021-10-01", "2026-08-31", "2023-01-01", True),
            "ETH": part_A(ctx["d_eth"], "2022-07-01", "2026-08-31", "2023-07-01", False),
        },
        "BC": {
            "BTC": part_BC(ctx["bars_btc"], ctx["dec_btc"], ctx["d_btc"], True),
            "ETH": part_BC(ctx["bars_eth"], ctx["dec_eth"], ctx["d_eth"], False),
        },
        "B_extra": {
            "BTC": part_B_extra(ctx["bars_btc"], ctx["dec_btc"]),
            "ETH": part_B_extra(ctx["bars_eth"], ctx["dec_eth"]),
        },
    }
    with open(argv[6], "w") as fh:
        json.dump(res, fh, indent=1, sort_keys=True)
        fh.write("\n")


if __name__ == "__main__":
    main(sys.argv)
