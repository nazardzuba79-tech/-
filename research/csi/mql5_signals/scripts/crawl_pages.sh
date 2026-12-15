#!/usr/bin/env bash
ids="$1"; out="$2"; UA="Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126 Safari/537.36"
while read -r id; do
  f="$out/$id.html"
  if [ ! -s "$f" ]; then
    code=$(curl -sS --max-time 45 -A "$UA" -o "$f" -w "%{http_code}" "https://www.mql5.com/en/signals/$id" || echo ERR)
    echo "$id $code $(stat -c %s "$f" 2>/dev/null)"
    sleep 1.5
  fi
done < "$ids"
echo PAGES_DONE
