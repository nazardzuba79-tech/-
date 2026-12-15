'use strict';
// print the 40 inspected events compactly (for the manual read-through). Usage: node whale_print.js [top20|random20]
const fs = require('fs'), path = require('path');
const J = JSON.parse(fs.readFileSync(path.join(__dirname, 'whale_inspect_40.json'))); const R = JSON.parse(fs.readFileSync(path.join(__dirname, 'whale_rpc_now.json')));
const rpc = new Map(R.wallets.map((w) => [w.contract + '|' + w.a, w]));
const pc = (x) => (x === null || x === undefined ? 'na' : (100 * x).toFixed(0) + '%');
const sets = process.argv[2] ? [process.argv[2]] : ['top20', 'random20'];
for (const s of sets) { console.log('==== ' + s); J[s].forEach((ev, i) => {
  console.log(`\n#${i + 1} ${ev.base} c=${ev.date_c} ${ev.variant}(+${ev.n_variants - 1}) owners=${ev.NO} wallets=${ev.wallets} sumNQ=$${Math.round(ev.sumNQ_usd / 1000)}k (${ev.sumNQ_pct.toFixed(2)}% supply) ${ev.oldnew} | ret90=${pc(ev.sh_returned90_afterEntry)} gone90=${pc(ev.sh_gone90)} heldEnd=${pc(ev.sh_held_end)}`);
  for (const w of ev.wallets_detail) { const r = rpc.get(ev.contract + '|' + w.a) || {}; const dec = ev.wallets_detail.length; const balNowPct = r.token_balance_raw_now !== undefined ? (Number(r.token_balance_raw_now) / w.w) : null;
    console.log(`  ${w.a} ${w.fam42} NQ=$${Math.round((w.NQ_usd || 0) / 1000)}k ${w.NQ_pct.toFixed(2)}% L=${w.L_pct.toFixed(2)}% first=${w.first_in_token}${w.fresh_in_window ? '(fresh)' : ''} rows=${w.rows_in_token_to_c}/${w.rows_in_token_total} toks=${w.tokens_with_rows}(exIn ${w.tokens_with_inflow_from_exchange}) rowsAll=${w.rows_all_tokens} cps>=${w.counterparties_all_tokens_min} laterHub=${w.later_hub_in_token || '-'}`);
    console.log(`     src: ${w.srcType} | top: ${w.top_senders.map((t) => `${t.a.slice(0, 10)} ${t.name || t.cls}${t.code === 'contract' ? '[contract]' : ''} ${pc(t.share)}`).join('; ')}`);
    console.log(`     fate: ${w.fate} keptC=${pc(w.kept_c)} keptC90=${pc(w.kept_c90)} keptEnd=${pc(w.kept_end)} out90exc=${pc(w.out90_exc_share)} out90all=${pc(w.out90_all_share)} lastOut=${w.last_out || '-'} | out to: ${w.top_out_after_entry.map((t) => `${t.a.slice(0, 10)} ${t.name || t.cls} ${pc(t.share_of_NQ)}`).join('; ') || '-'}`);
    console.log(`     now: ${r.code_kind_now} nonce=${r.nonce_now} eth=${r.eth_balance_now !== undefined ? r.eth_balance_now.toFixed(3) : 'na'} tokenBalNow/NQ=${pc(balNowPct)}`);
  } }); }
