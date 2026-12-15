import sys, re, os, glob, pandas as pd
D = pd.read_csv(sys.argv[2]).set_index('id'); rows = []
for f in glob.glob(os.path.join(sys.argv[1], '*.html')):
    t = open(f, encoding='utf-8', errors='replace').read(); sid = int(os.path.basename(f)[:-5])
    sp = re.search(r'splitIndex:(\d+)', t); rows.append((sid, int(sp.group(1)) if sp else None))
P = pd.DataFrame(rows, columns=['id', 'pre']).set_index('id'); D = D.join(P)
D['pre_share'] = D.pre / D.trades; D['started'] = pd.to_datetime(D.started.str.replace('.', '-', regex=False), errors='coerce')
D['live_weeks'] = (pd.Timestamp('2026-12-15') - D.started).dt.days / 7
print('candidates', len(D))
print('monitored live >= 104 weeks:', int((D.live_weeks >= 104).sum()), '| 52-104:', int(((D.live_weeks >= 52) & (D.live_weeks < 104)).sum()), '| < 52 weeks:', int((D.live_weeks < 52).sum()))
print('more than half of trades made BEFORE monitoring:', int((D.pre_share > 0.5).sum()))
print('passed all & monitored live >= 104 weeks:', D[(D.passed) & (D.live_weeks >= 104)].index.tolist())
D.to_csv(sys.argv[2].replace('stage2', 'stage2_live'))
L = D[D.live_weeks >= 104]
print('among live>=104w: n', len(L), '| fail counts:', {c: int((~L[c]).sum()) for c in L.columns if c[:2] in ('A_', 'B_', 'C_', 'D_', 'E_', 'F_')})
print('among live>=104w: median monthly growth', L.monthly_growth.median(), '| median equity DD', L.dd_equity.median(), '| last-12-month sum median', L.last12_sum.median(), '| share with last12 <= 0:', round((L.last12_sum <= 0).mean() * 100, 1))
