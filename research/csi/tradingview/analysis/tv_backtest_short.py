# Short-timeframe test on derivatives, volume and volatility data.
# Protocol: ../PREREGISTRATION_TV_SHORT.md (committed before this file was written). Nothing here may change a rule.
# Usage: python3 tv_backtest_short.py <csi.db> <btc_1h.csv.gz> <eth_1h.csv.gz> <btc_bitstamp_1d.csv> <coins_1d.json.gz> <out.json>
#
# Reading of the protocol where its text leaves a choice (all fixed before the first run, see RESULTS_TV_SHORT_UA.md):
#  * a window names the bars on which a position is HELD; the decision is taken at the close of the bar before;
#  * a decision taken at the close of hour t uses the daily values of (UTC day of bar t+1) - 1, all known at that moment;
#  * bar factor = (1 - fee * |pos - prev_pos|) * (1 + pos * (r - funding)), equity is the running product;
#  * "days in the window" = number of held bars / 24 (hourly) or number of held days (daily);
#  * halves: first floor(N/2) bars and the rest, each run from a flat start;
#  * walk-forward: a rule's past is the window from its start to the period start, run from a flat start.
import sys, gzip, csv, json, sqlite3, datetime as dt
import numpy as np

DB, H_BTC, H_ETH, D_BTC, D_COINS, OUT = sys.argv[1:7]
FEES = [0.0015, 0.0005]
VERDICT_FEE = 0.0015
D = dt.date.fromisoformat
ONE = dt.timedelta(days=1)

# ---------------------------------------------------------------- data
con = sqlite3.connect(DB)
def series(source, metric, asset):
    return {D(d): v for d, v in con.execute('SELECT date, value FROM series WHERE source=? AND metric=? AND asset=? AND value IS NOT NULL', (source, metric, asset))}

def load_hourly(path):
    with gzip.open(path, 'rt') as f:
        rows = list(csv.reader(f))[1:-1]  # drop header and the unclosed last bar
    t = [dt.datetime.strptime(r[0], '%Y-%m-%dT%H:%MZ') for r in rows]
    a = np.array([[float(x) for x in r[1:6]] for r in rows])
    return {'t': t, 'day': [x.date() for x in t], 'o': a[:, 0], 'h': a[:, 1], 'l': a[:, 2], 'c': a[:, 3], 'v': a[:, 4]}

def daily_closes_btc(path):
    with open(path) as f:
        rows = f.read().strip().split('\n')[1:-1]
    return {D(r.split(',')[0][:10]): float(r.split(',')[4]) for r in rows}

def daily_closes_coin(path, key):
    rows = json.load(gzip.open(path))[key]['rows'][:-1]
    return {D(r[0]): float(r[4]) for r in rows}

def day_up_map(closes):
    """day E -> True/False/None: was the close of the last row before E above its 200-row average (rows as they are)."""
    ds = sorted(closes); out = {}; s = 0.0; flag = {}
    for i, d in enumerate(ds):
        s += closes[d]
        if i >= 200: s -= closes[ds[i - 200]]
        flag[d] = (closes[d] > s / 200) if i >= 199 else None
    return flag  # keyed by the day whose close is used; the caller looks up E-1

# ---------------------------------------------------------------- accounting
def run(pos, r, f, fee):
    """pos, r, f: arrays over held bars. Returns equity array."""
    prev = np.concatenate(([0.0], pos[:-1]))
    fac = (1 - fee * np.abs(pos - prev)) * (1 + pos * (r - f))
    return np.cumprod(fac)

def entries(pos):
    prev = np.concatenate(([0.0], pos[:-1]))
    return int(np.sum((pos != 0) & ((prev == 0) | (np.sign(prev) != np.sign(pos)))))

def metrics(pos, r, f, fee, days):
    if len(pos) == 0: return None
    eq = run(pos, r, f, fee)
    peak = np.maximum.accumulate(np.concatenate(([1.0], eq)))[1:]
    mdd = float(np.min(eq / peak - 1))
    tot = float(eq[-1] - 1)
    ann = (1 + tot) ** (365.0 / days) - 1 if days > 0 and tot > -1 else -1.0
    prev = np.concatenate(([0.0], pos[:-1]))
    return {'total_pct': round(tot * 100, 2), 'annual_pct': round(ann * 100, 2), 'max_dd_pct': round(mdd * 100, 2),
            'ratio': round(ann / abs(mdd), 3) if mdd < 0 else None, 'entries': entries(pos), 'sides': round(float(np.sum(np.abs(pos - prev))), 1),
            'time_in_market_pct': round(100 * float(np.mean(pos != 0)), 1), 'time_short_pct': round(100 * float(np.mean(pos < 0)), 1)}

def ratio_raw(pos, r, f, fee, days):
    eq = run(pos, r, f, fee)
    peak = np.maximum.accumulate(np.concatenate(([1.0], eq)))[1:]
    mdd = float(np.min(eq / peak - 1)); tot = float(eq[-1] - 1)
    if mdd >= 0 or tot <= -1: return None
    return ((1 + tot) ** (365.0 / days) - 1) / abs(mdd)

def placebo(pos, r, f, fee, days, seed):
    actual = ratio_raw(pos, r, f, fee, days)
    if actual is None: return None
    rng = np.random.default_rng(seed); n = len(pos); ge = 0
    for k in rng.integers(int(0.1 * n), int(0.9 * n) + 1, size=1000):
        x = ratio_raw(np.roll(pos, int(k)), r, f, fee, days)
        if x is not None and x >= actual: ge += 1
    return round((1 + ge) / 1001, 4)

def evaluate(rules, bench, r, f, zero, bars_per_day, with_placebo, seed0):
    """rules/bench: name -> pos array over held bars."""
    n = len(r); days = n / bars_per_day; half = n // 2
    out = {'bars': n, 'days': round(days, 2), 'benchmarks': {}, 'rules': {}}
    for fee in FEES:
        key = f'{fee * 100:.2f}'
        out['benchmarks'][key] = {k: metrics(p, r, zero, fee, days) for k, p in bench.items()}  # benchmarks carry no funding
        out['rules'][key] = {}
        for i, (k, p) in enumerate(rules.items()):
            m = metrics(p, r, f, fee, days)
            m['half1_total_pct'] = metrics(p[:half], r[:half], f[:half], fee, half / bars_per_day)['total_pct']
            m['half2_total_pct'] = metrics(p[half:], r[half:], f[half:], fee, (n - half) / bars_per_day)['total_pct']
            if with_placebo and fee == VERDICT_FEE: m['placebo_p'] = placebo(p, r, f, fee, days, seed0 + i)
            out['rules'][key][k] = m
    return out

def walk_forward(rules, bench, r, f, zero, bars_per_day, period_starts, first_idx):
    """period_starts: sorted bar indices where periods begin; selection starts with the period that begins at first_idx."""
    n = len(r); comp = np.zeros(n); picks = []
    starts = [s for s in period_starts if s >= first_idx]
    for j, s in enumerate(starts):
        e = starts[j + 1] if j + 1 < len(starts) else n
        best, best_ratio = None, 0.0
        for k, p in rules.items():
            if entries(p[:s]) < 5: continue
            x = ratio_raw(p[:s], r[:s], f[:s], VERDICT_FEE, s / bars_per_day)
            if x is not None and x > best_ratio: best, best_ratio = k, x
        if best is not None: comp[s:e] = rules[best][s:e]
        picks.append({'from_bar': int(s), 'rule': best, 'past_ratio': round(best_ratio, 3) if best else None})
    a = first_idx; days = (n - a) / bars_per_day
    res = {'picks': picks, 'bars': n - a, 'days': round(days, 2), 'composite': {}, 'benchmarks': {}}
    for fee in FEES:
        key = f'{fee * 100:.2f}'
        res['composite'][key] = metrics(comp[a:], r[a:], f[a:], fee, days)
        res['benchmarks'][key] = {k: metrics(p[a:], r[a:], zero[a:], fee, days) for k, p in bench.items()}
    return res

# ---------------------------------------------------------------- part A: daily signals
def rank180(x):
    """x: dict day -> value. Returns dict day -> share of the previous 180 available values that are <= x(day)."""
    ds = sorted(x); out = {}
    for i, d in enumerate(ds):
        if i < 180: continue
        if (d - ds[i - 180]).days > 270: continue
        prev = [x[ds[j]] for j in range(i - 180, i)]
        out[d] = sum(1 for v in prev if v <= x[d]) / 180.0
    return out

def roll3(x, how):
    out = {}
    for d in x:
        a, b = d - ONE, d - 2 * ONE
        if a in x and b in x: out[d] = (x[d] + x[a] + x[b]) if how == 'sum' else (x[d] + x[a] + x[b]) / 3.0
    return out

def a1_rank(pair):
    return rank180(roll3(series('binance_vision', 'funding_rate_daily', pair), 'sum'))

def part_a_targets(pair, dv):
    """Returns dict rule -> dict decision day D -> target for day D+1."""
    F = series('binance_vision', 'funding_rate_daily', pair); B = series('binance_vision', 'perp_spot_basis', pair)
    LS = series('binance_vision', 'long_short_ratio', pair); TT = series('binance_vision', 'toptrader_ls_position_ratio', pair)
    TK = series('binance_vision', 'taker_buy_sell_ratio', pair)
    # Open interest of exactly 0 (3 BTC days, 1 ETH day) is a data fault, not a market state: treated as missing.
    # Decided when the first run stopped on a division by zero, before any result existed.
    OI = {d: v for d, v in series('binance_vision', 'open_interest', pair).items() if v > 0}
    C = series('binance_vision', 'spot_close', pair); DV = series('deribit', 'dvol_close', dv)
    def by_rank(rk, hi, lo):
        return {d: (hi if v >= 0.90 else lo if v <= 0.10 else 0) for d, v in rk.items()}
    T = {}
    T['A1'] = by_rank(rank180(roll3(F, 'sum')), -1, +1)
    T['A2'] = by_rank(rank180(roll3(B, 'mean')), -1, +1)
    T['A3'] = by_rank(rank180(LS), -1, +1)
    T['A4'] = by_rank(rank180(TT), +1, -1)
    T['A5'] = by_rank(rank180(roll3(TK, 'mean')), +1, -1)
    trig6 = {d for d in OI if d - ONE in OI and d in C and d - ONE in C and OI[d] / OI[d - ONE] - 1 <= -0.05 and C[d] < C[d - ONE]}
    T['A6'] = {d: 1 for t in trig6 for d in (t, t + ONE, t + 2 * ONE)}
    T['A7'] = {}
    for d in OI:
        w = d - 7 * ONE
        if w in OI and d in C and w in C and OI[d] / OI[w] - 1 >= 0.10:
            T['A7'][d] = 1 if C[d] > C[w] else -1 if C[d] < C[w] else 0
    trig8 = {d for d in DV if d - ONE in DV and DV[d] / DV[d - ONE] - 1 >= 0.10}
    T['A8'] = {d: 1 for t in trig8 for d in (t, t + ONE, t + 2 * ONE)}
    T['A9'] = {}
    for d, v in rank180(DV).items():
        w = d - 20 * ONE
        if v <= 0.20 and d in C and w in C: T['A9'][d] = 1 if C[d] > C[w] else -1 if C[d] < C[w] else 0
    return T

def part_a(pair, dv, start, end, wf_first):
    O = series('binance_vision', 'spot_open', pair); C = series('binance_vision', 'spot_close', pair); F = series('binance_vision', 'funding_rate_daily', pair)
    days = []; d = D(start)
    while d <= D(end): days.append(d); d += ONE
    assert all(e in O and e + ONE in O for e in days), 'missing spot open'
    r = np.array([O[e + ONE] / O[e] - 1 for e in days]); f = np.array([F.get(e, 0.0) for e in days]); zero = np.zeros(len(days))
    T = part_a_targets(pair, dv)
    rules = {k: np.array([float(t.get(e - ONE, 0)) for e in days]) for k, t in T.items()}
    up = day_up_map(C)
    bench = {'HOLD': np.ones(len(days)), 'TREND200': np.array([1.0 if up.get(e - ONE) else 0.0 for e in days])}
    res = evaluate(rules, bench, r, f, zero, 1, pair == 'btcusdt', 1000)
    res['window'] = [start, end]; res['funding_days_missing'] = int(sum(1 for e in days if e not in F))
    ps = [i for i, e in enumerate(days) if e.day == 1 and e.month in (1, 7)]
    res['walk_forward'] = walk_forward(rules, bench, r, f, zero, 1, ps, days.index(D(wf_first)))
    for p in res['walk_forward']['picks']: p['from'] = days[p['from_bar']].isoformat()
    return res

# ---------------------------------------------------------------- parts B and C: hourly
def ema(c, n):
    o = np.full(len(c), np.nan); k = 2.0 / (n + 1); e = float(np.mean(c[:n])); o[n - 1] = e
    for i in range(n, len(c)): e = c[i] * k + e * (1 - k); o[i] = e
    return o

def prev_max(a, n):  # max of a[t-n..t-1]
    o = np.full(len(a), np.nan)
    for t in range(n, len(a)): o[t] = a[t - n:t].max()
    return o
def prev_min(a, n):
    o = np.full(len(a), np.nan)
    for t in range(n, len(a)): o[t] = a[t - n:t].min()
    return o
def prev_mean(a, n):
    o = np.full(len(a), np.nan); cs = np.concatenate(([0.0], np.cumsum(a)))
    for t in range(n, len(a)): o[t] = (cs[t] - cs[t - n]) / n
    return o

def breakout_machine(L, S, exitL, exitS, max_age, reset_on_same=False):
    """Generic state machine. Returns target after each close."""
    n = len(L); p = np.zeros(n); pos = 0; age = 0
    for t in range(n):
        if pos == 0:
            if L[t]: pos, age = 1, 0
            elif S[t]: pos, age = -1, 0
        elif pos == 1:
            age += 1
            if S[t]: pos, age = -1, 0
            elif reset_on_same and L[t]: age = 0
            elif exitL[t] or age >= max_age: pos = 0
        else:
            age += 1
            if L[t]: pos, age = 1, 0
            elif reset_on_same and S[t]: age = 0
            elif exitS[t] or age >= max_age: pos = 0
        p[t] = pos
    return p

def hourly_targets(h, up, a1r):
    """Targets decided at each close t (for bar t+1). up: day -> regime flag by the day whose close is used; a1r: day -> A1 rank."""
    o, hi, lo, c, v = h['o'], h['h'], h['l'], h['c'], h['v']; n = len(c)
    nxt_day = h['day'][1:] + [h['day'][-1] + (ONE if h['t'][-1].hour == 23 else 0 * ONE)]  # UTC day of bar t+1
    feat_day = [d - ONE for d in nxt_day]
    day_up = np.array([up.get(d) is True for d in feat_day]); day_dn = np.array([up.get(d) is False for d in feat_day])
    rk = np.array([a1r.get(d, np.nan) for d in feat_day])
    false = np.zeros(n, bool)
    with np.errstate(invalid='ignore'):
        VA = prev_mean(v, 168); big2 = v >= 2 * VA; big4 = v >= 4 * VA
        HH24, LL24, HH12, LL12, HH48, LL48 = prev_max(hi, 24), prev_min(lo, 24), prev_max(hi, 12), prev_min(lo, 12), prev_max(hi, 48), prev_min(lo, 48)
        T = {}
        # B1
        L1 = (c > HH24) & big2; S1 = (c < LL24) & big2
        T['B1'] = breakout_machine(L1, S1, c < LL12, c > HH12, 48)
        # B2
        pc = np.concatenate(([np.nan], c[:-1])); tr = np.maximum(hi - lo, np.maximum(np.abs(hi - pc), np.abs(lo - pc)))
        atr = np.full(n, np.nan); cs = np.concatenate(([0.0], np.cumsum(np.nan_to_num(tr))))
        for t in range(24, n): atr[t] = (cs[t + 1] - cs[t - 23]) / 24  # bars t-23..t, the first usable bar is 24 (bar 0 has no previous close)
        vv = atr / c; q = np.full(n, np.nan)
        for t in range(24 + 720, n): q[t] = np.mean(vv[t - 720:t] <= vv[t])
        sq = np.concatenate(([False], q[:-1] <= 0.20))
        T['B2'] = breakout_machine(sq & (c > HH48), sq & (c < LL48), c < LL24, c > HH24, 72)
        # B3
        ch = np.full(n, np.nan); ch[24:] = c[24:] / c[:-24] - 1
        T['B3'] = breakout_machine(big4 & (ch <= -0.03) & (c < o), big4 & (ch >= 0.03) & (c > o), false, false, 24, reset_on_same=True)
        # B4, B5
        e50, e200 = ema(c, 50), ema(c, 200)
        T['B4'] = np.where((e50 > e200) & day_up, 1.0, np.where((e50 < e200) & day_dn, -1.0, 0.0))
        T['B5'] = np.where((e50 < e200) & day_dn, -1.0, 0.0)
        # C1: B1 with the funding gate
        T['C1'] = breakout_machine(L1 & (rk < 0.90), S1 & (rk > 0.10), c < LL12, c > HH12, 48)
        # C2: A1 with hourly confirmation
        a1 = np.where(rk >= 0.90, -1, np.where(rk <= 0.10, 1, 0))
        T['C2'] = np.where((a1 == -1) & (c < e50), -1.0, np.where((a1 == 1) & (c > e50), 1.0, 0.0))
    reg = np.where(day_up, 1.0, 0.0)  # TREND200 target decided at close t for bar t+1
    return T, reg

def part_bc(h, up, a1r, F, start, end, with_funding, wf_first, with_placebo, names):
    T, reg = hourly_targets(h, up, a1r)
    t = h['t']; a = t.index(dt.datetime.fromisoformat(start)); b = t.index(dt.datetime.fromisoformat(end))  # held bars a..b
    o, c = h['o'], h['c']
    r = np.array([(o[u + 1] / o[u] - 1) if u < b else (c[u] / o[u] - 1) for u in range(a, b + 1)])
    f = np.array([F.get(h['day'][u], 0.0) / 24 if with_funding else 0.0 for u in range(a, b + 1)]); zero = np.zeros(len(r))
    rules = {k: T[k][a - 1:b] for k in names}  # decision at close u-1 is held on bar u
    bench = {'HOLD': np.ones(len(r)), 'TREND200': reg[a - 1:b]}
    res = evaluate(rules, bench, r, f, zero, 24, with_placebo, 2000)
    res['window'] = [start, end]
    if wf_first:
        ps = [i for i, u in enumerate(range(a, b + 1)) if t[u].hour == 0 and t[u].day == 1 and t[u].month in (1, 4, 7, 10)]
        res['walk_forward'] = walk_forward(rules, bench, r, f, zero, 24, ps, t.index(dt.datetime.fromisoformat(wf_first)) - a)
        for p in res['walk_forward']['picks']: p['from'] = t[a + p['from_bar']].isoformat()
    return res

# ---------------------------------------------------------------- run
out = {'protocol': 'PREREGISTRATION_TV_SHORT.md', 'verdict_fee_pct': 0.15, 'fees_pct': [0.15, 0.05]}
out['A'] = {'BTC': part_a('btcusdt', 'btc', '2021-10-01', '2026-08-31', '2023-01-01'), 'ETH': part_a('ethusdt', 'eth', '2022-07-01', '2026-08-31', '2023-07-01')}
hb, he = load_hourly(H_BTC), load_hourly(H_ETH)
up_b, up_e = day_up_map(daily_closes_btc(D_BTC)), day_up_map(daily_closes_coin(D_COINS, 'ETH'))
Fb, Fe = series('binance_vision', 'funding_rate_daily', 'btcusdt'), series('binance_vision', 'funding_rate_daily', 'ethusdt')
ALL = ['B1', 'B2', 'B3', 'B4', 'B5', 'C1', 'C2']
out['BC'] = {'BTC': part_bc(hb, up_b, a1_rank('btcusdt'), Fb, '2024-02-01T00:00', '2026-08-31T23:00', True, '2024-07-01T00:00', True, ALL),
             'ETH': part_bc(he, up_e, a1_rank('ethusdt'), Fe, '2024-02-01T00:00', '2026-08-31T23:00', True, '2024-07-01T00:00', False, ALL)}
out['B_extra'] = {'BTC': part_bc(hb, up_b, {}, {}, '2026-09-01T00:00', '2026-11-25T23:00', False, None, False, ALL[:5]),
                  'ETH': part_bc(he, up_e, {}, {}, '2026-09-01T00:00', '2026-11-25T23:00', False, None, False, ALL[:5])}

# ---------------------------------------------------------------- verdicts (criteria 1-7 of the protocol)
def verdict(part, fee_key):
    b, e = out[part]['BTC'], out[part]['ETH']; res = {}
    hb_, tb_, he_ = b['benchmarks'][fee_key]['HOLD'], b['benchmarks'][fee_key]['TREND200'], e['benchmarks'][fee_key]['HOLD']
    gt = lambda x, y: x is not None and (y is None or x > y)
    for k, m in b['rules'][fee_key].items():
        me = e['rules'][fee_key][k]; pl = b['rules']['0.15'][k].get('placebo_p')
        c = {'1_net_positive': m['total_pct'] > 0, '2_ratio_beats_hold_and_trend200': gt(m['ratio'], hb_['ratio']) and gt(m['ratio'], tb_['ratio']),
             '3_drawdown_smaller_than_hold': abs(m['max_dd_pct']) < abs(hb_['max_dd_pct']), '4_both_halves_positive': m['half1_total_pct'] > 0 and m['half2_total_pct'] > 0,
             '5_eth_positive_and_beats_eth_hold': me['total_pct'] > 0 and gt(me['ratio'], he_['ratio']), '6_at_least_20_entries': m['entries'] >= 20}
        if fee_key == '0.15': c['7_placebo_p_le_0.05'] = pl is not None and pl <= 0.05
        res[k] = {'criteria': c, 'candidate': all(c.values()), 'failed': [x for x, y in c.items() if not y]}
    return res
def wf_verdict(part, fee_key):
    res = {}
    for a in ('BTC', 'ETH'):
        w = out[part][a]['walk_forward']; m = w['composite'][fee_key]; h, t = w['benchmarks'][fee_key]['HOLD'], w['benchmarks'][fee_key]['TREND200']
        gt = lambda x, y: x is not None and (y is None or x > y)
        res[a] = {'1_net_positive': m['total_pct'] > 0, '2_ratio_beats_hold_and_trend200': gt(m['ratio'], h['ratio']) and gt(m['ratio'], t['ratio']), '3_drawdown_smaller_than_hold': abs(m['max_dd_pct']) < abs(h['max_dd_pct']), 'ratio_beats_hold': gt(m['ratio'], h['ratio'])}
    res['edge_found'] = bool(res['BTC']['1_net_positive'] and res['BTC']['2_ratio_beats_hold_and_trend200'] and res['BTC']['3_drawdown_smaller_than_hold'] and res['ETH']['1_net_positive'] and res['ETH']['ratio_beats_hold'])
    return res
out['verdict'] = {p: {'rules_at_0.15': verdict(p, '0.15'), 'rules_at_0.05_without_placebo': verdict(p, '0.05'), 'walk_forward_at_0.15': wf_verdict(p, '0.15'), 'walk_forward_at_0.05': wf_verdict(p, '0.05')} for p in ('A', 'BC')}
json.dump(out, open(OUT, 'w'), indent=1, default=lambda x: bool(x) if isinstance(x, np.bool_) else float(x))

# ---------------------------------------------------------------- console
def line(k, m): return f"  {k:9s} total {m['total_pct']:8.2f}%  yr {m['annual_pct']:7.2f}%  dd {m['max_dd_pct']:7.2f}%  ratio {str(m['ratio']):>7s}  entries {m['entries']:4d}  in-mkt {m['time_in_market_pct']:5.1f}%  short {m['time_short_pct']:5.1f}%" + (f"  h1 {m['half1_total_pct']:7.2f} h2 {m['half2_total_pct']:7.2f}" if 'half1_total_pct' in m else '') + (f"  placebo {m['placebo_p']}" if 'placebo_p' in m else '')
for part in ('A', 'BC', 'B_extra'):
    for a in ('BTC', 'ETH'):
        x = out[part][a]
        for fee in ('0.15', '0.05'):
            print(f"\n=== part {part} {a} {x['window']} fee {fee}%")
            for k, m in x['benchmarks'][fee].items(): print(line(k, m))
            for k, m in x['rules'][fee].items(): print(line(k, m))
        if 'walk_forward' in x:
            w = x['walk_forward']; print('  walk-forward picks:', ' '.join(f"{p['from'][:10]}:{p['rule']}" for p in w['picks']))
            for fee in ('0.15', '0.05'):
                print(f'  walk-forward fee {fee}%'); print(' ' + line('composite', w['composite'][fee]))
                for k, m in w['benchmarks'][fee].items(): print(' ' + line(k, m))
for p in ('A', 'BC'):
    v = out['verdict'][p]
    print(f'\nVERDICT part {p} at 0.15%:', {k: ('CANDIDATE' if x['candidate'] else 'fail ' + ','.join(s.split('_')[0] for s in x['failed'])) for k, x in v['rules_at_0.15'].items()})
    print(f'        part {p} at 0.05% (no placebo):', {k: ('pass' if x['candidate'] else 'fail ' + ','.join(s.split('_')[0] for s in x['failed'])) for k, x in v['rules_at_0.05_without_placebo'].items()})
    print('        walk-forward 0.15%:', v['walk_forward_at_0.15']); print('        walk-forward 0.05%:', v['walk_forward_at_0.05'])
