# Compares the reference study (cycle_study.js -> results_cycle_study.json) with the independent
# re-calculation (cycle_study_check.py -> results_cycle_study_check.json). Prints every difference.
# Usage: python3 cycle_study_compare.py <results_cycle_study.json> <results_cycle_study_check.json>
import json, sys
a = json.load(open(sys.argv[1])); b = json.load(open(sys.argv[2]))
diffs = []; n = [0]
def eq(x, y, path):
    n[0] += 1
    if isinstance(x, (int, float)) and isinstance(y, (int, float)) and not isinstance(x, bool) and not isinstance(y, bool):
        if abs(x - y) > 0.0101: diffs.append((path, x, y))
    elif x != y: diffs.append((path, x, y))
# extremes
assert len(a['extremes']) == len(b['extremes']), 'extreme count'
for k, (x, y) in enumerate(zip(a['extremes'], b['extremes'])):
    for f in ['type', 'date', 'close', 'confirmed_on']: eq(x[f], y[f], f'extremes[{k}].{f}')
    for t in x['tools']: eq(x['tools'][t], y['tools'][t], f'extremes[{k}].tools.{t}')
for f in ['date', 'close']: eq(a['last_day'][f], b['last_day'][f], f'last_day.{f}')
for t in a['last_day']['tools']: eq(a['last_day']['tools'][t], b['last_day']['tools'][t], f'last_day.tools.{t}')
# closed marks
eq(sorted(a['closed_marks']), sorted(b['closed_marks']), 'closed_marks.columns')
for c, m in a['closed_marks'].items():
    y = b['closed_marks'][c]
    eq(m['onsets'], y['onsets'], f'{c}.onsets'); eq(m['near_top'], y['near_top'], f'{c}.near_top'); eq(m['near_bottom'], y['near_bottom'], f'{c}.near_bottom'); eq(m['far_from_any_extreme'], y['far'], f'{c}.far')
    for k, (e, g) in enumerate(zip(m['events'], y['events'])):
        for f in ['date', 'close', 'nearest', 'nearest_date', 'days', 'price_vs_extreme_pct', 'after_90d_pct', 'after_365d_pct']: eq(e[f], g[f], f'{c}.events[{k}].{f}')
eq({k: v['onsets'] for k, v in a['closed_marks_not_rare'].items()}, b['closed_marks_not_rare'], 'not_rare')
for k, (x, y) in enumerate(zip(a['closed_coverage'], b['closed_coverage'])):
    eq(x['date'], y['date'], f'coverage[{k}].date')
    eq([(m['col'], m['days'], m['price_vs_extreme_pct']) for m in x['marks_within_45d']], [(m['col'], m['days'], m['price_vs_extreme_pct']) for m in y['marks']], f'coverage[{k}] {x["date"]}')
names = {v: k for k, v in {'Opportunity c9': 'c9', 'Opportunity c13': 'c13', 'ALTS upper c108': 'c108', 'ALTS lower c110': 'c110', 'Trader 01 c117': 'c117', 'Trader 01 c118': 'c118', 'Trader 01 c119': 'c119', 'Trader 01 c120': 'c120', 'Trader 01 c121': 'c121', 'bottomline c122': 'c122', 'bottomline c123': 'c123', 'bottomline c124': 'c124', 'Trap line c125': 'c125'}.items()}
for c, arr in b['closed_lines'].items():
    x = [r['close_to_line'] for r in a['closed_lines'][names[c]]['at_extremes']]
    for k, (p, q) in enumerate(zip(x, arr)): eq(p, q, f'lines.{c}[{k}]')
for name, eps in b['open_episodes'].items():
    x = a['open_episodes'][name]['episodes']; eq(len(x), len(eps), f'episodes.{name}.count')
    for k, (e, g) in enumerate(zip(x, eps)):
        for f in ['from', 'to', 'calendar_days', 'close_at_start', 'nearest', 'start_days_from_extreme', 'start_price_vs_extreme_pct', 'extreme_inside_episode']: eq(e[f], g[f], f'episodes.{name}[{k}].{f}')
for k, (x, y) in enumerate(zip(a['open_coverage'], b['open_coverage'])):
    for cn, cv in x['conditions'].items():
        g = y['conditions'][cn]; eq(cv['has_value'], g['has_value'], f'open_cov[{k}].{cn}.has_value')
        if cv['has_value']:
            for f in ['on_the_day', 'within_45d', 'first_true_day_in_window', 'first_true_days_from_extreme', 'first_true_price_vs_extreme_pct']: eq(cv[f], g[f], f'open_cov[{k}].{cn}.{f}')
for k, (x, y) in enumerate(zip(a['runup'], b['runup'])):
    for t in ['mayer', 'pi_ratio', 'to_2y', 'to_200w', 'pi_bottom']:
        if x[t] is None or y[t] is None: eq(x[t], y[t], f'runup[{k}].{t}'); continue
        for f in ['value', 'date', 'days_before_extreme', 'price_vs_extreme_pct', 'reading_on_extreme_day']: eq(x[t][f], y[t][f], f'runup[{k}].{t}.{f}')
print('values compared:', n[0]); print('differences:', len(diffs))
for d in diffs: print('  ', d)
