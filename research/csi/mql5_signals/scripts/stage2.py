import sys, json, subprocess, glob, os, pandas as pd
pages, listcsv, out = sys.argv[1], sys.argv[2], sys.argv[3]
L = pd.read_csv(listcsv).set_index('id')
rows = []
for f in sorted(glob.glob(os.path.join(pages, '*.html'))):
    sid = int(os.path.basename(f)[:-5])
    p = subprocess.run([sys.executable, '-I', os.path.join(os.path.dirname(__file__), 'analyze_signal.py'), f], capture_output=True, text=True)
    try:
        r = json.loads(p.stdout)
    except Exception:
        rows.append(dict(id=sid, parse_error=(p.stderr or p.stdout)[-200:])); continue
    r['id'] = sid; rows.append(r)
D = pd.DataFrame(rows).set_index('id').join(L[['mt', 'author', 'price', 'leverage', 'funds']], how='left')
def flag(r):
    f = {}
    f['A_loss_to_win<=3'] = pd.notna(r.get('loss_to_win')) and r['loss_to_win'] <= 3
    f['B_worst<=10xwin'] = pd.notna(r.get('worst_in_avg_wins')) and r['worst_in_avg_wins'] <= 10
    f['C_floating'] = pd.notna(r.get('worst_floating_pct')) and r['worst_floating_pct'] >= -20 and r['time_floating_below5_pct'] <= 10
    f['D_months'] = (r.get('months_n') or 0) >= 24 and (r.get('last12_sum') or -1) > 0 and (r.get('last12_neg') or 99) <= 5
    tf = r.get('text_flags') if isinstance(r.get('text_flags'), list) else []
    w = r.get('mql5_warnings') if isinstance(r.get('mql5_warnings'), list) else []
    f['E_no_grid_words_no_warning'] = not any(k in tf for k in ('martingale', 'grid', 'averaging', 'no stop')) and not any('Removed' not in x for x in w)
    f['F_balance>=1000'] = (r.get('balance') or 0) >= 1000
    return pd.Series(f)
F = D.apply(flag, axis=1)
D = D.join(F); D['passed'] = F.all(axis=1); D['n_failed'] = (~F).sum(axis=1)
D.to_csv(out)
print('analysed', len(D), '| parse errors', int(D.get('parse_error', pd.Series(dtype=object)).notna().sum()))
print('fail counts per criterion:'); print((~F).sum().to_string())
print('PASSED ALL:', int(D.passed.sum()))
