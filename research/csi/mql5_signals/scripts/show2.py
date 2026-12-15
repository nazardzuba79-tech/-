import sys, pandas as pd, ast
pd.set_option('display.width', 260); pd.set_option('display.max_colwidth', 46)
D = pd.read_csv(sys.argv[1]).set_index('id')
P = D[D.passed].copy()
P['yearly_d'] = P.yearly.apply(ast.literal_eval)
P['worst_year'] = P.yearly_d.apply(lambda y: min(list(y.values())[:-1] or list(y.values())))   # completed years only where possible
P['years_neg'] = P.yearly_d.apply(lambda y: sum(1 for v in y.values() if v < 0))
P = P.sort_values(['worst_year', 'dd_equity'], ascending=[False, True])
cols = ['name', 'mt', 'weeks', 'growth', 'monthly_growth', 'dd_equity', 'win_pct', 'loss_to_win', 'pf', 'sharpe', 'trades', 'balance', 'subscribers', 'price', 'leverage', 'last12_sum', 'last12_neg', 'months_negative', 'months_n', 'worst_month', 'worst_floating_pct', 'time_floating_below5_pct', 'worst_year', 'algo']
P['name'] = P.name.str.replace('Copy trades of the ', '').str.split(' trading signal').str[0]
print(P[cols].to_string())
print()
for i, r in P.iterrows():
    print(i, r['name'], '| yearly', r.yearly, '| symbols', r.top_symbols, '| deposits', r.deposits, 'withdrawals', r.withdrawals, 'init', r.init_deposit, r.currency, '| flags', r.text_flags, '| author', r.author)
