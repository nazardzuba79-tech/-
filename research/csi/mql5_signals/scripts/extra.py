import sys, re, html, os
for sid in sys.argv[2:]:
    t = open(os.path.join(sys.argv[1], sid + '.html'), encoding='utf-8', errors='replace').read()
    body = re.sub(r'(?is)<(script|style)[^>]*>.*?</\1>', ' ', t)
    L = [l.strip() for l in html.unescape(re.sub(r'(?s)<[^>]+>', '\n', body)).split('\n') if l.strip()]
    g = lambda lab: next((L[i + 1] for i, l in enumerate(L) if l == lab), '')
    split = re.search(r'splitIndex:(\d+)', t); trades = g('Trades:')
    i = next((k for k, l in enumerate(L) if l == 'Description'), None)
    j = next((k for k, l in enumerate(L) if l == 'No data' or l.startswith('The average slippage')), None)
    desc = ' '.join(L[j + 1:j + 14])[:420] if j else ''
    revs = [l for l in L if re.fullmatch(r'\d{4}\.\d{2}\.\d{2} \d{2}:\d{2}', l)]
    print(f"{sid} | started {g('Started:')[:10]} | trades {trades} | pre-monitoring trades {split.group(1) if split else '?'} | long {g('Long Trades:')} | short {g('Short Trades:')} | avg hold {g('Avg holding time:')} | trades/week {g('Trades per week:')}")
    print('   DESC:', desc)
