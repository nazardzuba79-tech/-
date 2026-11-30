# Compares csi_zones.js output with the independent re-calculation (csi_zones_check.py) and prints
# totals over the ten coins from BOTH files. Usage: python3 csi_zones_compare.py <results_csi_zones.json> <results_csi_zones_check.json>
import json, sys
a = json.load(open(sys.argv[1]))['assets']; b = json.load(open(sys.argv[2]))['assets']
diffs = []; n = [0]
def eq(x, y, path):
    n[0] += 1
    if isinstance(x, (int, float)) and isinstance(y, (int, float)) and not isinstance(x, bool) and not isinstance(y, bool):
        if abs(x - y) > 0.0101: diffs.append((path, x, y))
    elif x != y: diffs.append((path, x, y))
assert sorted(a) == sorted(b)
V = ['FIX1', 'FIX2', 'AD1', 'AD2', 'ANY']
for k in a:
    x, y = a[k], b[k]
    for f in ['days', 'first', 'last', 'all_days_median_after_365d_pct']: eq(x[f], y[f], f'{k}.{f}')
    eq(len(x['extremes']), len(y['extremes']), f'{k}.extremes.count')
    for i, (e, g) in enumerate(zip(x['extremes'], y['extremes'])):
        for f in ['type', 'date', 'close', 'n_fixed', 'n_adaptive']: eq(e[f], g[f], f'{k}.ext[{i}].{f}')
        for t in e['values']: eq(e['values'][t], g['values'][t], f'{k}.ext[{i}].values.{t}')
        for v in V:
            c, d = e['coverage'][v], g['coverage'][v]; eq(c['defined'], d['defined'], f'{k}.ext[{i}].{v}.defined')
            if c['defined']:
                for f in ['on_the_day', 'within_45d', 'first_days', 'first_pct']: eq(c[f], d[f], f'{k}.ext[{i}].{v}.{f}')
    for key in x['episodes']:
        eq(len(x['episodes'][key]), len(y['episodes'][key]), f'{k}.{key}.count')
        for i, (e, g) in enumerate(zip(x['episodes'][key], y['episodes'][key])):
            for f in ['from', 'to', 'calendar_days', 'close_at_start', 'nearest', 'start_days_from_extreme', 'start_price_vs_extreme_pct', 'hit', 'after_180d_pct', 'after_365d_pct', 'worst_move_365d_pct']: eq(e[f], g[f], f'{k}.{key}[{i}].{f}')
        eq(x['days_share_pct'][key], y['days_share_pct'][key], f'{k}.share.{key}')
    for f in ['date', 'close', 'n_acc_fixed', 'n_dis_fixed', 'n_acc_adaptive', 'n_dis_adaptive']: eq(x['last_day'][f], y['last_day'][f], f'{k}.last.{f}')
    for t in x['last_day']['values']: eq(x['last_day']['values'][t], y['last_day']['values'][t], f'{k}.last.values.{t}')
print('values compared:', n[0]); print('differences:', len(diffs))
for d in diffs: print('  ', d)
def med(z):
    z = sorted(z); m = len(z) // 2
    return None if not z else round(z[m] if len(z) % 2 else (z[m - 1] + z[m]) / 2, 2)
def totals(A):
    out = {}
    coins = [k for k in A if k != 'BTC']
    for v in V:
        for typ, side in [('top', 'dis'), ('bottom', 'acc')]:
            ex = [e for k in coins for e in A[k]['extremes'] if e['type'] == typ and e['coverage'][v]['defined']]
            ep = [e for k in coins for e in A[k]['episodes'][f'{side}_{v}']]
            a365 = [e['after_365d_pct'] for e in ep if e['after_365d_pct'] is not None]
            out[f'{typ}_{v}'] = dict(with_value=len(ex), on_the_day=sum(e['coverage'][v]['on_the_day'] for e in ex), within_45d=sum(e['coverage'][v]['within_45d'] for e in ex), episodes=len(ep), episodes_hit=sum(e['hit'] for e in ep), episodes_with_365d=len(a365), after_365d_positive=sum(x > 0 for x in a365), median_after_365d_pct=med(a365), median_worst_move_365d_pct=med([e['worst_move_365d_pct'] for e in ep]))
    return out
ta, tb = totals(a), totals(b)
print('ten-coin totals identical in both files:', ta == tb)
for k, v in ta.items(): print('  ', k, v)
