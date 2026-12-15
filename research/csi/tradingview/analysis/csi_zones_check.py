#!/usr/bin/env python3
"""Independent re-calculation of the CSI cycle zones, written from CSI_ZONES_SPEC.md only.

Usage: python3 csi_zones_check.py <btc.csv> <coins.json.gz> <out.json>

Standard library only. Nothing here was derived from any other implementation.
"""
import csv
import gzip
import json
import math
import sys
from datetime import date

RANK_WINDOW = 1460
NEAR_DAYS = 45
MERGE_GAP_ROWS = 30
VARIANTS = ("FIX1", "FIX2", "AD1", "AD2", "ANY")
SIDES = ("acc", "dis")
TOOL_KEYS = ("mayer", "pi_top", "to_2y", "to_200w", "pi_bottom", "rank_mayer", "rank_2y")
COIN_ORDER = ("ETH", "BNB", "SOL", "XRP", "DOGE", "ADA", "LTC", "LINK", "AVAX", "TRX")


# ----------------------------------------------------------------- helpers

def parse_day(text):
    y, m, d = text.strip()[:10].split("-")
    return date(int(y), int(m), int(d))


def r2(x):
    """Round to 2 decimals for publication; None stays None; no negative zero."""
    if x is None:
        return None
    v = round(x, 2)
    if v == 0:
        v = 0.0
    return v


def pct(a, b):
    return (a / b - 1.0) * 100.0


def median(values):
    if not values:
        return None
    s = sorted(values)
    n = len(s)
    if n % 2 == 1:
        return s[n // 2]
    return (s[n // 2 - 1] + s[n // 2]) / 2.0


# ----------------------------------------------------------------- loading

def load_btc(path):
    rows = []
    with open(path, newline="") as fh:
        reader = csv.reader(fh)
        next(reader)  # header
        for rec in reader:
            if not rec or not rec[0].strip():
                continue
            rows.append((parse_day(rec[0]), float(rec[4])))
    return rows[:-1]  # drop the unclosed last day


def load_coins(path):
    with gzip.open(path, "rt") as fh:
        raw = json.load(fh)
    out = {}
    for key in raw:
        rows = [(parse_day(r[0]), float(r[4])) for r in raw[key]["rows"]]
        out[key] = rows[:-1]  # drop the unclosed last day
    return out


# ----------------------------------------------------------------- indicators

def sma_series(closes, n):
    out = [None] * len(closes)
    for i in range(n - 1, len(closes)):
        out[i] = math.fsum(closes[i - n + 1:i + 1]) / n
    return out


def ema_series(closes, n):
    out = [None] * len(closes)
    if len(closes) < n:
        return out
    k = 2.0 / (n + 1)
    prev = math.fsum(closes[:n]) / n
    out[n - 1] = prev
    for i in range(n, len(closes)):
        prev = closes[i] * k + prev * (1.0 - k)
        out[i] = prev
    return out


def ratio(num, den, factor=1.0):
    out = [None] * len(num)
    for i in range(len(num)):
        if num[i] is not None and den[i] is not None:
            out[i] = num[i] / (factor * den[i])
    return out


def rank_series(tool, window):
    n = len(tool)
    out = [None] * n
    # first index at which the tool is defined; it stays defined afterwards
    first_def = None
    for i in range(n):
        if tool[i] is not None:
            first_def = i
            break
    if first_def is None:
        return out
    for i in range(first_def + window, n):
        ok = True
        cnt = 0
        cur = tool[i]
        for j in range(1, window + 1):
            v = tool[i - j]
            if v is None:
                ok = False
                break
            if v <= cur:
                cnt += 1
        if ok and cur is not None:
            out[i] = 100.0 * cnt / window
    return out


def zigzag(closes):
    """Returns list of (type, row index) in time order."""
    found = []
    if not closes:
        return found
    direction = "up"
    cand = 0
    for i in range(1, len(closes)):
        c = closes[i]
        if direction == "up":
            if c > closes[cand]:
                cand = i
            elif c <= 0.5 * closes[cand]:
                found.append(("top", cand))
                direction = "down"
                cand = i
        else:
            if c < closes[cand]:
                cand = i
            elif c >= 2.0 * closes[cand]:
                found.append(("bottom", cand))
                direction = "up"
                cand = i
    return found


# ----------------------------------------------------------------- per asset

def analyse(rows):
    dates = [r[0] for r in rows]
    closes = [r[1] for r in rows]
    n = len(rows)

    sma200 = sma_series(closes, 200)
    sma111 = sma_series(closes, 111)
    sma350 = sma_series(closes, 350)
    sma730 = sma_series(closes, 730)
    sma1400 = sma_series(closes, 1400)
    sma471 = sma_series(closes, 471)
    ema150 = ema_series(closes, 150)

    tools = {
        "mayer": ratio(closes, sma200),
        "pi_top": ratio(sma111, sma350, 2.0),
        "to_2y": ratio(closes, sma730),
        "to_200w": ratio(closes, sma1400),
        "pi_bottom": ratio(ema150, sma471, 0.745),
    }
    tools["rank_mayer"] = rank_series(tools["mayer"], RANK_WINDOW)
    tools["rank_2y"] = rank_series(tools["to_2y"], RANK_WINDOW)

    def cond(key, i, test):
        v = tools[key][i]
        return v is not None and test(v)

    # condition counts per row and side
    n_fixed = {"acc": [0] * n, "dis": [0] * n}
    n_adapt = {"acc": [0] * n, "dis": [0] * n}
    for i in range(n):
        n_fixed["acc"][i] = (
            int(cond("to_2y", i, lambda v: v < 1.0))
            + int(cond("to_200w", i, lambda v: v < 1.0))
            + int(cond("mayer", i, lambda v: v < 0.8))
            + int(cond("pi_bottom", i, lambda v: v <= 1.0))
        )
        n_fixed["dis"][i] = (
            int(cond("mayer", i, lambda v: v >= 2.4))
            + int(cond("pi_top", i, lambda v: v >= 1.0))
            + int(cond("to_2y", i, lambda v: v >= 5.0))
        )
        n_adapt["acc"][i] = (
            int(cond("rank_mayer", i, lambda v: v <= 5.0))
            + int(cond("rank_2y", i, lambda v: v <= 5.0))
        )
        n_adapt["dis"][i] = (
            int(cond("rank_mayer", i, lambda v: v >= 95.0))
            + int(cond("rank_2y", i, lambda v: v >= 95.0))
        )

    # flags: True / False / None (undefined)
    flags = {}
    for side in SIDES:
        f1 = [None] * n
        f2 = [None] * n
        a1 = [None] * n
        a2 = [None] * n
        anyf = [None] * n
        for i in range(n):
            if tools["mayer"][i] is not None:
                f1[i] = n_fixed[side][i] >= 1
                f2[i] = n_fixed[side][i] >= 2
            if tools["rank_mayer"][i] is not None:
                a1[i] = n_adapt[side][i] >= 1
                a2[i] = n_adapt[side][i] >= 2
            if f2[i] is not None:
                anyf[i] = (f2[i] is True) or (a1[i] is True)
        flags[side] = {"FIX1": f1, "FIX2": f2, "AD1": a1, "AD2": a2, "ANY": anyf}

    def values_at(i):
        return {k: r2(tools[k][i]) for k in TOOL_KEYS}

    # ---- extremes
    zz = zigzag(closes)
    ext_by_type = {"top": [], "bottom": []}
    for typ, idx in zz:
        ext_by_type[typ].append(idx)

    extremes_out = []
    for typ, idx in zz:
        side = "dis" if typ == "top" else "acc"
        d0 = dates[idx]
        c0 = closes[idx]
        window_rows = [j for j in range(n) if abs((dates[j] - d0).days) <= NEAR_DAYS]
        coverage = {}
        for var in VARIANTS:
            fl = flags[side][var]
            if fl[idx] is None:
                coverage[var] = {"defined": False}
                continue
            first = None
            for j in window_rows:
                if fl[j] is True:
                    first = j
                    break
            coverage[var] = {
                "defined": True,
                "on_the_day": fl[idx] is True,
                "within_45d": first is not None,
                "first_days": None if first is None else (dates[first] - d0).days,
                "first_pct": None if first is None else r2(pct(closes[first], c0)),
            }
        extremes_out.append({
            "type": typ,
            "date": d0.isoformat(),
            "close": c0,
            "values": values_at(idx),
            "n_fixed": n_fixed[side][idx] if tools["mayer"][idx] is not None else None,
            "n_adaptive": n_adapt[side][idx] if tools["rank_mayer"][idx] is not None else None,
            "coverage": coverage,
        })

    # ---- forward lookups
    def first_row_at_least(i, days):
        """First row index whose date is >= dates[i] + days calendar days, or None."""
        lo, hi = i, n
        while lo < hi:  # dates are strictly increasing (checked on load)
            mid = (lo + hi) // 2
            if (dates[mid] - dates[i]).days >= days:
                hi = mid
            else:
                lo = mid + 1
        return lo if lo < n else None

    # ---- episodes
    episodes_out = {}
    share_out = {}
    for side in SIDES:
        match_type = "bottom" if side == "acc" else "top"
        match_idx = ext_by_type[match_type]
        for var in VARIANTS:
            fl = flags[side][var]
            runs = []
            i = 0
            while i < n:
                if fl[i] is True:
                    j = i
                    while j + 1 < n and fl[j + 1] is True:
                        j += 1
                    runs.append([i, j])
                    i = j + 1
                else:
                    i += 1
            merged = []
            for a, b in runs:
                if merged and a - merged[-1][1] <= MERGE_GAP_ROWS:
                    merged[-1][1] = b
                else:
                    merged.append([a, b])

            eps = []
            for a, b in merged:
                da, db = dates[a], dates[b]
                ca = closes[a]
                # nearest extreme of the matching type, measured from the first day
                best = None
                for e in match_idx:  # time order, so strict < keeps the earlier on a tie
                    dist = abs((da - dates[e]).days)
                    if best is None or dist < best[0]:
                        best = (dist, e)
                if best is None:
                    near_date = None
                    near_days = None
                    near_pct = None
                else:
                    e = best[1]
                    near_date = dates[e].isoformat()
                    near_days = (da - dates[e]).days
                    near_pct = r2(pct(ca, closes[e]))
                hit = any(
                    -NEAR_DAYS <= (dates[e] - da).days and (dates[e] - db).days <= NEAR_DAYS
                    for e in match_idx
                )
                i180 = first_row_at_least(a, 180)
                i365 = first_row_at_least(a, 365)
                span = [closes[j] for j in range(a, n) if (dates[j] - da).days <= 365]
                extreme_close = min(span) if side == "acc" else max(span)
                eps.append({
                    "from": da.isoformat(),
                    "to": db.isoformat(),
                    "calendar_days": (db - da).days + 1,
                    "close_at_start": ca,
                    "nearest": near_date,
                    "start_days_from_extreme": near_days,
                    "start_price_vs_extreme_pct": near_pct,
                    "hit": hit,
                    "after_180d_pct": None if i180 is None else r2(pct(closes[i180], ca)),
                    "after_365d_pct": None if i365 is None else r2(pct(closes[i365], ca)),
                    "worst_move_365d_pct": r2(pct(extreme_close, ca)),
                })
            key = side + "_" + var
            episodes_out[key] = eps
            n_def = sum(1 for v in fl if v is not None)
            n_true = sum(1 for v in fl if v is True)
            share_out[key] = r2(100.0 * n_true / n_def) if n_def else None

    # ---- all-days reference
    year_moves = []
    for i in range(n):
        j = first_row_at_least(i, 365)
        if j is not None:
            year_moves.append(pct(closes[j], closes[i]))
    all_days_median = r2(median(year_moves))

    last = n - 1
    return {
        "days": n,
        "first": dates[0].isoformat(),
        "last": dates[last].isoformat(),
        "extremes": extremes_out,
        "episodes": episodes_out,
        "days_share_pct": share_out,
        "all_days_median_after_365d_pct": all_days_median,
        "last_day": {
            "date": dates[last].isoformat(),
            "close": closes[last],
            "values": values_at(last),
            "n_acc_fixed": n_fixed["acc"][last],
            "n_dis_fixed": n_fixed["dis"][last],
            "n_acc_adaptive": n_adapt["acc"][last],
            "n_dis_adaptive": n_adapt["dis"][last],
        },
    }


def data_notes(name, rows):
    """Plain observations about the input, printed to stderr; no effect on results."""
    notes = []
    gaps = []
    for i in range(1, len(rows)):
        step = (rows[i][0] - rows[i - 1][0]).days
        if step <= 0:
            raise SystemExit("%s: dates not strictly increasing at %s" % (name, rows[i][0]))
        if step > 1:
            gaps.append((rows[i - 1][0].isoformat(), rows[i][0].isoformat(), step - 1))
    if gaps:
        notes.append("%d gap(s), %d missing day(s): %s" % (
            len(gaps), sum(g[2] for g in gaps), gaps[:12]))
    bad = [r[0].isoformat() for r in rows if not (r[1] > 0) or math.isnan(r[1]) or math.isinf(r[1])]
    if bad:
        notes.append("non-positive / non-finite closes on: %s" % bad[:12])
    return notes


def main(argv):
    if len(argv) != 4:
        sys.stderr.write("usage: python3 csi_zones_check.py <btc.csv> <coins.json.gz> <out.json>\n")
        return 2
    btc_path, coins_path, out_path = argv[1], argv[2], argv[3]
    series = {"BTC": load_btc(btc_path)}
    coins = load_coins(coins_path)
    for key in COIN_ORDER:
        if key in coins:
            series[key] = coins[key]
    for key in coins:
        if key not in series:
            series[key] = coins[key]

    result = {"assets": {}}
    for name, rows in series.items():
        for note in data_notes(name, rows):
            sys.stderr.write("[data] %s: %s\n" % (name, note))
        res = analyse(rows)
        result["assets"][name] = res
        tops = sum(1 for e in res["extremes"] if e["type"] == "top")
        bottoms = sum(1 for e in res["extremes"] if e["type"] == "bottom")
        sys.stderr.write("%s: %d rows %s..%s, tops %d, bottoms %d\n" % (
            name, res["days"], res["first"], res["last"], tops, bottoms))

    with open(out_path, "w") as fh:
        json.dump(result, fh, indent=1, allow_nan=False)
        fh.write("\n")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
