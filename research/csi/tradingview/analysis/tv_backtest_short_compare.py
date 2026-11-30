# Compares the reference short-timeframe test (results_short.json) with the independent re-implementation
# (results_short_check.json). Placebo p-values use different random numbers, so they are listed, not required to match.
# Usage: python3 tv_backtest_short_compare.py <results_short.json> <results_short_check.json>
import json, sys
a = json.load(open(sys.argv[1])); b = json.load(open(sys.argv[2]))
diffs = []; n = [0]; plac = []
TOL = {'total_pct': 0.011, 'annual_pct': 0.011, 'max_dd_pct': 0.011, 'half1_total_pct': 0.011, 'half2_total_pct': 0.011, 'ratio': 0.0011, 'entries': 0}
def cmp_m(x, y, path, keys):
    for k in keys:
        n[0] += 1; p, q = x.get(k), y.get(k)
        if p is None or q is None:
            if p != q: diffs.append((path + '.' + k, p, q))
        elif abs(p - q) > TOL[k]: diffs.append((path + '.' + k, p, q))
M = ['total_pct', 'annual_pct', 'max_dd_pct', 'ratio', 'entries']
for part in ('A', 'BC', 'B_extra'):
    for asset in ('BTC', 'ETH'):
        x, y = a[part][asset], b[part][asset]
        n[0] += 1
        if x['bars'] != y['bars']: diffs.append((f'{part}.{asset}.bars', x['bars'], y['bars']))
        for fee in ('0.15', '0.05'):
            for k in ('HOLD', 'TREND200'): cmp_m(x['benchmarks'][fee][k], y['benchmarks'][fee][k], f'{part}.{asset}.{fee}.{k}', M)
            assert sorted(x['rules'][fee]) == sorted(y['rules'][fee]), 'rule sets differ'
            for k, m in x['rules'][fee].items():
                cmp_m(m, y['rules'][fee][k], f'{part}.{asset}.{fee}.{k}', M + ['half1_total_pct', 'half2_total_pct'])
                if 'placebo_p' in m: plac.append((part, k, m['placebo_p'], y['rules'][fee][k].get('placebo_p')))
        if 'walk_forward' in x:
            wx, wy = x['walk_forward'], y['walk_forward']
            px = [(p['from'][:10], p['rule']) for p in wx['picks']]; py = [(p['from'][:10], p['rule']) for p in wy['picks']]
            n[0] += 1
            if px != py: diffs.append((f'{part}.{asset}.picks', px, py))
            for fee in ('0.15', '0.05'):
                cmp_m(wx['composite'][fee], wy['composite'][fee], f'{part}.{asset}.wf.{fee}.composite', M)
                for k in ('HOLD', 'TREND200'): cmp_m(wx['benchmarks'][fee][k], wy['benchmarks'][fee][k], f'{part}.{asset}.wf.{fee}.{k}', M)
print('values compared:', n[0]); print('differences:', len(diffs))
for d in diffs: print('  ', d)
print('placebo p (reference vs check; different random numbers):')
for p in plac: print('  ', p, 'same side of 0.05:', (p[2] is not None and p[2] <= 0.05) == (p[3] is not None and p[3] <= 0.05))
