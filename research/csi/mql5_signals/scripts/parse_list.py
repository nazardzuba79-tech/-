"""Parse crawled list pages into one CSV (stdlib only)."""
import sys, re, html, csv, glob, os
def num(s):
    s = html.unescape(re.sub(r'<[^>]+>', ' ', s)).replace('\xa0', ' ').strip()
    m = re.search(r'-?[\d ]+(?:\.\d+)?\s*([KM])?', s)
    if not m or not re.search(r'\d', m.group(0)): return None
    v = float(re.sub(r'[ KM]', '', m.group(0)))
    return v * {'K': 1e3, 'M': 1e6}.get(m.group(1) or '', 1)
rows = {}
for f in sorted(glob.glob(os.path.join(sys.argv[1], '*.html'))):
    mt = os.path.basename(f).split('_')[0]
    t = open(f, encoding='utf-8', errors='replace').read()
    for blk in t.split('<div class="row signal">')[1:]:
        m = re.search(r'/signals/(\d+)"[^>]*title="([^"]*)"', blk)
        if not m: continue
        sid = m.group(1); title = html.unescape(m.group(2))
        name, _, author = title.partition("' by "); name = name.strip("'")
        col = lambda c: (re.search(r'<div class="col-%s[^"]*"[^>]*>(.*?)</div>' % c, blk, re.S) or [None, ''])[1]
        pm = re.search(r'Profit/Month:\s*(-?[\d.]+)%', blk)
        price = re.search(r'class="price-value">([^<]*)<', blk)
        rows[sid] = dict(id=sid, mt=mt, name=name, author=author, real=('Real Account' in blk), price=(price.group(1).strip() if price else 'free'),
                         growth=num(col('growth')), profit_month=float(pm.group(1)) if pm else None, subscribers=num(col('subscribers')), funds=num(col('facilities')),
                         balance=num(col('balance')), weeks=num(col('weeks')), ea_pct=num(col('experts')), trades=num(col('trades')), win=num(col('plus')),
                         activity=num(col('activity')), pf=num(col('pf')), ep=num(col('ep')), dd=num(col('drawdown')), leverage=(html.unescape(re.sub(r'<[^>]+>', '', col('leverage'))).strip()))
with open(sys.argv[2], 'w', newline='', encoding='utf-8') as fh:
    w = csv.DictWriter(fh, fieldnames=list(next(iter(rows.values())).keys())); w.writeheader(); w.writerows(rows.values())
print(len(rows), 'signals')
