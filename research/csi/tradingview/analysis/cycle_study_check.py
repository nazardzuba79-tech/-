#!/usr/bin/env python3
"""Independent re-calculation of the cycle study, written only from CYCLE_STUDY_SPEC.md.

Usage: python3 cycle_study_check.py <csv> <out.json>
Standard library only.
"""
import csv
import json
import math
import sys
from datetime import date

NEAR_DAYS = 45
MERGE_GAP_ROWS = 30
RARE_MAX = 30

MARK_PREFIXES = ("Opportunity", "Pi Pi", "div", "GLOBAL", "Pifagor_ALTS",
                 "Trader 01", "bottomline", "Trap line")
MARK_SUFFIXES = ("[shapes]", "[alertcondition]", "[bg_colorer]")
LINE_COLUMNS = [9, 13, 108, 110, 117, 118, 119, 120, 121, 122, 123, 124, 125]
TOOLS = ["mayer", "pi_ratio", "to_2y", "to_200w", "pi_bottom"]

# name, tool, predicate, extreme type
CONDITIONS = [
    ("mayer_ge_2_4", "mayer", lambda v: v >= 2.4, "top"),
    ("pi_top_crossed", "pi_ratio", lambda v: v >= 1, "top"),
    ("to_2y_ge_5", "to_2y", lambda v: v >= 5, "top"),
    ("below_2y", "to_2y", lambda v: v < 1, "bottom"),
    ("below_200w", "to_200w", lambda v: v < 1, "bottom"),
    ("mayer_lt_0_8", "mayer", lambda v: v < 0.8, "bottom"),
    ("pi_bottom_crossed", "pi_bottom", lambda v: v <= 1, "bottom"),
]


def r2(x):
    return None if x is None else round(x, 2)


def pct(a, b):
    return (a / b - 1.0) * 100.0


def parse_date(s):
    y, m, d = s.split("-")
    return date(int(y), int(m), int(d))


def load(path):
    with open(path, newline="", encoding="utf-8") as f:
        rows = list(csv.reader(f))
    header = rows[0]
    data = [r for r in rows[1:] if r]
    data = data[:-1]  # drop the unclosed last bar
    return header, data


def sma(closes, n):
    out = [None] * len(closes)
    for i in range(n - 1, len(closes)):
        out[i] = math.fsum(closes[i - n + 1:i + 1]) / n
    return out


def ema(closes, n):
    out = [None] * len(closes)
    if len(closes) < n:
        return out
    k = 2.0 / (n + 1)
    e = math.fsum(closes[:n]) / n
    out[n - 1] = e
    for i in range(n, len(closes)):
        e = closes[i] * k + e * (1 - k)
        out[i] = e
    return out


def zigzag(closes):
    ext = []
    direction = "up"
    cand = 0
    for i in range(1, len(closes)):
        c = closes[i]
        if direction == "up":
            if c > closes[cand]:
                cand = i
            elif c <= 0.5 * closes[cand]:
                ext.append({"type": "top", "row": cand, "confirmed_row": i})
                direction = "down"
                cand = i
        else:
            if c < closes[cand]:
                cand = i
            elif c >= 2 * closes[cand]:
                ext.append({"type": "bottom", "row": cand, "confirmed_row": i})
                direction = "up"
                cand = i
    return ext


def nearest_extreme(d, extremes, dates):
    """Smallest |calendar distance|; on a tie the earlier extreme. Returns (extreme, distance)."""
    best = None
    best_dist = None
    for e in extremes:  # time order, strict '<' keeps the earlier one on ties
        dist = (d - dates[e["row"]]).days
        if best is None or abs(dist) < abs(best_dist):
            best, best_dist = e, dist
    return best, best_dist


def main():
    csv_path, out_path = sys.argv[1], sys.argv[2]
    header, data = load(csv_path)
    n = len(data)
    dstr = [r[0] for r in data]
    dates = [parse_date(s) for s in dstr]
    closes = [float(r[4]) for r in data]

    # ---- open tools
    s200, s111, s350 = sma(closes, 200), sma(closes, 111), sma(closes, 350)
    s730, s1400, s471 = sma(closes, 730), sma(closes, 1400), sma(closes, 471)
    e150 = ema(closes, 150)
    tools = {t: [None] * n for t in TOOLS}
    for i in range(n):
        if s200[i] is not None:
            tools["mayer"][i] = closes[i] / s200[i]
        if s111[i] is not None and s350[i] is not None:
            tools["pi_ratio"][i] = s111[i] / (2 * s350[i])
        if s730[i] is not None:
            tools["to_2y"][i] = closes[i] / s730[i]
        if s1400[i] is not None:
            tools["to_200w"][i] = closes[i] / s1400[i]
        if e150[i] is not None and s471[i] is not None:
            tools["pi_bottom"][i] = e150[i] / (0.745 * s471[i])

    def tools_at(i):
        return {t: r2(tools[t][i]) for t in TOOLS}

    # ---- extremes
    extremes = zigzag(closes)
    out = {}
    out["extremes"] = [{
        "type": e["type"], "date": dstr[e["row"]], "close": closes[e["row"]],
        "confirmed_on": dstr[e["confirmed_row"]], "tools": tools_at(e["row"]),
    } for e in extremes]
    out["last_day"] = {"date": dstr[-1], "close": closes[-1], "tools": tools_at(n - 1)}

    # ---- closed marks
    def first_row_at_least(i, days):
        for j in range(i + 1, n):
            if (dates[j] - dates[i]).days >= days:
                return j
        return None

    closed_marks = {}
    not_rare = {}
    rare_onsets = {}  # col -> list of onset rows
    for j, name in enumerate(header):
        if j < 6:
            continue
        if not (name.startswith(MARK_PREFIXES) and name.endswith(MARK_SUFFIXES)):
            continue
        cells = [(r[j] if j < len(r) else "") for r in data]
        nonempty = [c for c in cells if c != ""]
        all_zero_bg = (name.endswith("[bg_colorer]") and len(nonempty) > 0
                       and all(float(c) == 0 for c in nonempty))
        if all_zero_bg:
            on = [c != "" for c in cells]
        else:
            on = [(c != "" and float(c) != 0) for c in cells]
        onsets = [i for i in range(n) if on[i] and (i == 0 or not on[i - 1])]
        if not onsets:
            continue
        key = "c%d" % j
        if len(onsets) > RARE_MAX:
            not_rare[key] = len(onsets)
            continue
        rare_onsets[j] = onsets
        events = []
        near_top = near_bottom = far = 0
        for i in onsets:
            e, dist = nearest_extreme(dates[i], extremes, dates)
            ev = {"date": dstr[i], "close": closes[i]}
            if e is None:
                ev.update({"nearest": None, "nearest_date": None, "days": None,
                           "price_vs_extreme_pct": None})
                far += 1
            else:
                ev.update({"nearest": e["type"], "nearest_date": dstr[e["row"]], "days": dist,
                           "price_vs_extreme_pct": r2(pct(closes[i], closes[e["row"]]))})
                if abs(dist) <= NEAR_DAYS:
                    if e["type"] == "top":
                        near_top += 1
                    else:
                        near_bottom += 1
                else:
                    far += 1
            a90 = first_row_at_least(i, 90)
            a365 = first_row_at_least(i, 365)
            ev["after_90d_pct"] = None if a90 is None else r2(pct(closes[a90], closes[i]))
            ev["after_365d_pct"] = None if a365 is None else r2(pct(closes[a365], closes[i]))
            events.append(ev)
        closed_marks[key] = {"onsets": len(onsets), "near_top": near_top,
                             "near_bottom": near_bottom, "far": far, "events": events}
    out["closed_marks"] = closed_marks
    out["closed_marks_not_rare"] = not_rare

    # ---- closed coverage
    coverage = []
    for e in extremes:
        marks = []
        for j in sorted(rare_onsets):
            best = None
            for i in rare_onsets[j]:  # time order; strict '<' keeps the earliest onset on a tie
                dist = (dates[i] - dates[e["row"]]).days
                if abs(dist) <= NEAR_DAYS and (best is None or abs(dist) < abs(best[1])):
                    best = (i, dist)
            if best is not None:
                marks.append((abs(best[1]), j, {
                    "col": "c%d" % j, "days": best[1],
                    "price_vs_extreme_pct": r2(pct(closes[best[0]], closes[e["row"]]))}))
        marks.sort(key=lambda m: (m[0], m[1]))
        coverage.append({"type": e["type"], "date": dstr[e["row"]], "marks": [m[2] for m in marks]})
    out["closed_coverage"] = coverage

    # ---- closed lines
    lines = {}
    for j in LINE_COLUMNS:
        vals = []
        for e in extremes:
            row = data[e["row"]]
            cell = row[j] if j < len(row) else ""
            if cell == "" or float(cell) == 0:
                vals.append(None)
            else:
                vals.append(r2(closes[e["row"]] / float(cell)))
        lines["c%d" % j] = vals
    out["closed_lines"] = lines

    # ---- open conditions
    cond_true = {}
    cond_defined = {}
    for name, tool, pred, _typ in CONDITIONS:
        vals = tools[tool]
        cond_defined[name] = [v is not None for v in vals]
        cond_true[name] = [(v is not None and pred(v)) for v in vals]

    episodes_out = {}
    for name, tool, pred, typ in CONDITIONS:
        t = cond_true[name]
        runs = []
        i = 0
        while i < n:
            if t[i]:
                a = i
                while i + 1 < n and t[i + 1]:
                    i += 1
                runs.append([a, i])
            i += 1
        eps = []
        for run in runs:
            if eps and run[0] - eps[-1][1] <= MERGE_GAP_ROWS:
                eps[-1][1] = run[1]
            else:
                eps.append(list(run))
        same = [e for e in extremes if e["type"] == typ]
        lst = []
        for a, b in eps:
            e, dist = nearest_extreme(dates[a], same, dates)
            item = {"from": dstr[a], "to": dstr[b],
                    "calendar_days": (dates[b] - dates[a]).days + 1,
                    "close_at_start": closes[a]}
            if e is None:
                item.update({"nearest": None, "start_days_from_extreme": None,
                             "start_price_vs_extreme_pct": None, "extreme_inside_episode": False})
            else:
                item.update({"nearest": dstr[e["row"]], "start_days_from_extreme": dist,
                             "start_price_vs_extreme_pct": r2(pct(closes[a], closes[e["row"]])),
                             "extreme_inside_episode": a <= e["row"] <= b})
            lst.append(item)
        episodes_out[name] = lst
    out["open_episodes"] = episodes_out

    # ---- open coverage
    open_cov = []
    for e in extremes:
        er = e["row"]
        conds = {}
        for name, tool, pred, typ in CONDITIONS:
            if typ != e["type"]:
                continue
            if not cond_defined[name][er]:
                conds[name] = {"has_value": False}
                continue
            first = None
            for i in range(n):
                dist = (dates[i] - dates[er]).days
                if dist < -NEAR_DAYS:
                    continue
                if dist > NEAR_DAYS:
                    break
                if cond_true[name][i]:
                    first = i
                    break
            conds[name] = {
                "has_value": True,
                "on_the_day": cond_true[name][er],
                "within_45d": first is not None,
                "first_true_day_in_window": None if first is None else dstr[first],
                "first_true_days_from_extreme": None if first is None else (dates[first] - dates[er]).days,
                "first_true_price_vs_extreme_pct": None if first is None else r2(pct(closes[first], closes[er])),
            }
        open_cov.append({"type": e["type"], "date": dstr[er], "conditions": conds})
    out["open_coverage"] = open_cov

    # ---- run-up readings
    runup = []
    for k, e in enumerate(extremes):
        a = 0 if k == 0 else extremes[k - 1]["row"]
        b = e["row"]
        item = {"type": e["type"], "date": dstr[b]}
        for t in TOOLS:
            best = None
            for i in range(a, b + 1):
                v = tools[t][i]
                if v is None:
                    continue
                if best is None or (v > tools[t][best] if e["type"] == "top" else v < tools[t][best]):
                    best = i
            if best is None:
                item[t] = None
            else:
                item[t] = {"value": r2(tools[t][best]), "date": dstr[best],
                           "days_before_extreme": (dates[b] - dates[best]).days,
                           "price_vs_extreme_pct": r2(pct(closes[best], closes[b])),
                           "reading_on_extreme_day": r2(tools[t][b])}
        runup.append(item)
    out["runup"] = runup

    with open(out_path, "w", encoding="utf-8") as f:
        json.dump(out, f, indent=1, ensure_ascii=False, allow_nan=False)
        f.write("\n")


if __name__ == "__main__":
    main()
