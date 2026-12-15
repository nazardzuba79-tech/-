"""Analyse one downloaded signal page: headline stats, monthly table, equity series red flags. stdlib only.
Usage: analyze_signal.py page.html  -> prints one JSON line"""
import sys, re, html, json, datetime as dt, statistics as st
t = open(sys.argv[1], encoding='utf-8', errors='replace').read()
body = re.sub(r'(?is)<(script|style)[^>]*>.*?</\1>', ' ', t)
lines = [l.strip() for l in html.unescape(re.sub(r'(?s)<[^>]+>', '\n', body)).split('\n') if l.strip()]
def after(label, k=1, cast=True):
    for i, l in enumerate(lines):
        if l == label:
            v = lines[i + k] if i + k < len(lines) else ''
            if not cast: return v
            m = re.search(r'-?[\d\s]+(?:\.\d+)?', v.replace('\xa0', ' '))
            return float(re.sub(r'\s', '', m.group(0))) if m and re.search(r'\d', m.group(0)) else None
    return None
r = {}
r['name'] = (re.search(r'<title>(.*?)</title>', t, re.S) or [0, ''])[1][:90]
for key, label in (('trades', 'Trades:'), ('best', 'Best trade:'), ('worst', 'Worst trade:'), ('gross_profit', 'Gross Profit:'), ('gross_loss', 'Gross Loss:'), ('sharpe', 'Sharpe Ratio:'),
                   ('recovery', 'Recovery Factor:'), ('pf', 'Profit Factor:'), ('avg_win', 'Average Profit:'), ('avg_loss', 'Average Loss:'), ('monthly_growth', 'Monthly growth:'),
                   ('annual_forecast', 'Annual Forecast:'), ('algo', 'Algo trading:'), ('init_deposit', 'Initial Deposit:'), ('deposits', 'Deposits:'), ('withdrawals', 'Withdrawals:'),
                   ('balance', 'Balance:'), ('equity', 'Equity:'), ('profit', 'Profit:'), ('growth', 'Growth:'), ('subscribers', 'Subscribers:'), ('weeks', 'Weeks:'), ('max_load', 'Max deposit load:')):
    r[key] = after(label)
for i, l in enumerate(lines):
    if l == 'Profit Trades:': r['win_pct'] = float(re.search(r'\(([\d.]+)%\)', lines[i + 1]).group(1)) if re.search(r'\(([\d.]+)%\)', lines[i + 1]) else None
    if l == 'By Equity:': m = re.search(r'([\d.]+)%', lines[i + 1]); r['dd_equity'] = float(m.group(1)) if m else None
    if l == 'By Balance:': m = re.search(r'([\d.]+)%', lines[i + 1]); r['dd_balance'] = float(m.group(1)) if m else None
    if l == 'Started:': r['started'] = lines[i + 1][:10]
    if l == 'Maximum consecutive losses:': r['max_consec_losses'] = lines[i + 1][:12]
r['currency'] = (re.search(r'currency:"([A-Z]+)"', t) or [0, ''])[1]
# warnings shown by MQL5 itself
r['mql5_warnings'] = [l[:160] for l in lines if any(k in l for k in ('High leverage', 'large drawdown', 'may indicate', 'Martingale', 'martingale', 'low trading activity', 'not enough', 'Too high', 'A small number', 'too short', 'This is a newly opened')) and len(l) < 300][:6]
# monthly growth table
yrs = re.search(r'growthChart\(.*?table:\{years:\[(.*?)\],total', t, re.S)
months = []
if yrs:
    for y, body_ in re.findall(r'\{year:(\d+),yearly:[-\d.e]+,months:\{(.*?)\}\}', yrs.group(1), re.S):
        for mi, v in re.findall(r'"(\d+)":(-?[\d.e-]+)', body_):
            months.append((int(y), int(mi) + 1, float(v) * 100))
r['months_n'] = len(months)
if months:
    vals = [v for _, _, v in months]
    r['months_negative'] = sum(1 for v in vals if v < 0); r['worst_month'] = round(min(vals), 1); r['median_month'] = round(st.median(vals), 2)
    last12 = vals[-12:]; r['last12_sum'] = round(sum(last12), 1); r['last12_neg'] = sum(1 for v in last12 if v < 0)
    yearly = {}
    for y, _, v in months: yearly[y] = yearly.get(y, 1) * (1 + v / 100)
    r['yearly'] = {y: round((g - 1) * 100, 1) for y, g in yearly.items()}
# equity series
m = re.search(r'equityData\s*=\s*\[(.*?)\];', t, re.S)
if m:
    nums = [float(x) for x in re.findall(r'-?\d+(?:\.\d+)?(?:e-?\d+)?', m.group(1))]
    rows = [(int(nums[i]), nums[i + 1], nums[i + 2]) for i in range(0, len(nums) - 2, 3) if nums[i + 1] > 0]
    if len(rows) > 20:
        tot = rows[-1][0] - rows[0][0]
        fl = [(e - b) / b for _, b, e in rows]
        r['eq_points'] = len(rows); r['worst_floating_pct'] = round(min(fl) * 100, 1)
        r['time_floating_neg_pct'] = round(sum(rows[i + 1][0] - rows[i][0] for i in range(len(rows) - 1) if fl[i] < -0.001) / tot * 100, 1)
        r['time_floating_below5_pct'] = round(sum(rows[i + 1][0] - rows[i][0] for i in range(len(rows) - 1) if fl[i] < -0.05) / tot * 100, 1)
        peak = 0; mdd = 0
        for _, b, e in rows:
            peak = max(peak, e); mdd = min(mdd, e / peak - 1)
        r['eq_peak_dd_pct'] = round(mdd * 100, 1)   # includes withdrawals, so only indicative
        r['eq_first'] = str(dt.datetime.utcfromtimestamp(rows[0][0]).date()); r['eq_last'] = str(dt.datetime.utcfromtimestamp(rows[-1][0]).date())
        r['now_floating_pct'] = round(fl[-1] * 100, 1)
if r.get('avg_win') and r.get('avg_loss'):
    r['loss_to_win'] = round(abs(r['avg_loss']) / r['avg_win'], 2)
    r['breakeven_win_pct'] = round(abs(r['avg_loss']) / (abs(r['avg_loss']) + r['avg_win']) * 100, 1)
if r.get('worst') and r.get('avg_win'): r['worst_in_avg_wins'] = round(abs(r['worst']) / r['avg_win'], 1)
# description hints
desc = ' '.join(lines).lower()
r['text_flags'] = [k for k in ('martingale', 'grid', 'averaging', 'no stop', 'hedg', 'scalp', 'gold', 'xauusd', 'prop', 'cent') if k in desc]
# symbols traded (top)
i = next((k for k, l in enumerate(lines) if l == 'Symbol'), None)
sym = []
if i is not None:
    j = i + 4
    while j + 1 < len(lines) and re.fullmatch(r'[\d ]+', lines[j + 1]) and len(sym) < 6:
        sym.append(f'{lines[j]}:{lines[j + 1]}'); j += 2
r['top_symbols'] = sym
print(json.dumps(r, ensure_ascii=False))
