#!/usr/bin/env bash
# polite crawl of the public signal list (1 request / 1.2 s)
out="$1"; UA="Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126 Safari/537.36"
for mt in mt5 mt4; do
  for p in $(seq 1 80); do
    f="$out/${mt}_p${p}.html"
    [ -s "$f" ] || curl -sS --max-time 40 -A "$UA" -o "$f" "https://www.mql5.com/en/signals/$mt/list/page$p?orderby=weeks" || true
    n=$(grep -c 'class="row signal"' "$f" 2>/dev/null || true)
    echo "$mt page $p rows $n"
    [ "${n%%[!0-9]*}" -lt 1 ] && break
    sleep 1.2
  done
done
echo CRAWL_DONE
