import sys, pandas as pd, numpy as np
d = pd.read_csv(sys.argv[1])
print('signals', len(d), '| mt5', (d.mt == 'mt5').sum(), 'mt4', (d.mt == 'mt4').sum(), '| real', int(d.real.sum()), '| paid', int((d.price != 'free').sum()))
print('age weeks quantiles', d.weeks.quantile([.25, .5, .75, .9]).round(0).to_dict())
for w in (26, 52, 104, 156, 260):
    print(f'older than {w} weeks: {(d.weeks >= w).sum()} ({(d.weeks >= w).mean()*100:.1f}%)')
print('win% median', d.win.median(), '| share with win% >= 90:', round((d.win >= 90).mean() * 100, 1), '%')
print('max DD median', d.dd.median(), '| leverage top', d.leverage.value_counts().head(4).to_dict())
print('growth<0 share', round((d.growth < 0).mean() * 100, 1), '% (alive signals only)')
steps = [('real account', d.real), ('age >= 104 weeks', d.weeks >= 104), ('trades >= 200', d.trades >= 200), ('max DD <= 35%', d.dd <= 35), ('growth > 0', d.growth > 0), ('profit factor >= 1.2', d.pf >= 1.2)]
m = pd.Series(True, index=d.index)
for name, cond in steps:
    m &= cond.fillna(False); print(f'after {name:22s}: {m.sum()}')
c = d[m].sort_values('weeks', ascending=False)
c.to_csv(sys.argv[2], index=False)
print(c[['id', 'mt', 'name', 'weeks', 'growth', 'profit_month', 'dd', 'win', 'pf', 'trades', 'balance', 'subscribers', 'price', 'leverage']].head(15).to_string())
