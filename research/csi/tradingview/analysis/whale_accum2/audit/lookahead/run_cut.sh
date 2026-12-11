#!/bin/bash
# usage: run_cut.sh <K|none> <name> <patch.js> [only-list|auto]
S="C:/Users/nazar/AppData/Local/Temp/claude/s/811915452331/scratchpad"
K="$1"; NAME="$2"; PATCH="$3"; ONLYARG="$4"
cd /c/Users/nazar/VOLTEX-CSI/research/csi/tradingview
if [ "$K" != "none" ]; then export LA_CUT="$K"; else unset LA_CUT; fi
export LA_MIRROR="$S/la/runs/$NAME/mirror" LA_PATCH="$PATCH"
ONLY=$(node -e "
const s=JSON.parse(require('fs').readFileSync('exports/big/whale_accum2/inputs/summary.json'));
const K='$K'==='none'?99999:Number('$K'); const sub='$ONLYARG'&&'$ONLYARG'!=='auto'?new Set('$ONLYARG'.split(',')):null;
console.log(s.tokens.filter(t=>t.firstDay<=K&&(!sub||sub.has(t.base))).map(t=>t.base).join(','))")
mkdir -p "$S/la/runs/$NAME"
node -r "$S/la/hook.js" --max-old-space-size=20000 analysis/whale_accum2/wb_B.js --stage=U --only="$ONLY" --test-out="$S/la/runs/$NAME/out" > "$S/la/runs/$NAME/stageU.txt" 2>&1 && \
node -r "$S/la/hook.js" --max-old-space-size=20000 analysis/whale_accum2/wb_B.js --stage=main --only="$ONLY" --test-out="$S/la/runs/$NAME/out" > "$S/la/runs/$NAME/main.txt" 2>&1
echo "exit $? $NAME" > "$S/la/runs/$NAME/done.txt"
