'use strict';
// Auditor step 2: profile every confirmed accumulator wallet of every deduplicated P event from the raw transfers
// collected by whale_scan.js, classify by simple fixed rules, pick the 20 largest events (sum of NQ in USD at the
// close of the underlying day) and a seeded random 20 of the rest. Local files only.
// Usage: node analysis/whale_accum2/audit/whale_classify.js <tmpdir>
const L = require('./alib.js'); const { fs, path } = L;
const TMP = process.argv[2]; const OUT = __dirname;
const { events, accTokens } = L.readJson(path.join(TMP, 'p_events_nodes.json'));
const { raw, cross, hubDays } = L.readJson(path.join(TMP, 'scan_merged.json'));
const LB = L.labels(); const toks = L.tokens(); const tokBy = new Map(toks.map((t) => [t.base, t])); const PT = new Map();
const pt = (b) => { if (!PT.has(b)) PT.set(b, L.perToken(tokBy.get(b))); return PT.get(b); };
const titles = L.readJson(path.join(L.WA2, 'labels', 'etherscan_title_cache.json'));
const sinkTags = L.readJson(path.join(L.WA2, 'labels', 'candidate_sink_tags.json'));
const nameOf = (y) => { const k = LB.KN.get(y); if (k) return k.label; const s = sinkTags[y]; if (s && s.tag) return s.tag + ' (Etherscan tag, cached)'; const t = titles[y]; if (t && t.title && !/^Address:/.test(t.title)) return t.title.split(' | ')[0]; return null; };
function cls(base, y, hubFlag) {
  const tok = tokBy.get(base); const P = pt(base);
  if (y === L.ZERO || y === tok.contract) return 'mint';
  const k = LB.KN.get(y); const kind = LB.code.get(y);
  if (k && k.category === 'exchange') return 'cex_known';
  if (k && k.category === 'dex') return 'dex_known';
  if (LB.POOL.has(y)) return 'dex_pool';
  if (k && k.category === 'market maker') return 'mm_known';
  if (LB.SINK.has(y)) return 'cex_sink';
  if (P.FWD.has(y)) return 'cex_deposit_fwd';
  if (hubFlag) return kind === 'contract' ? 'hub_contract' : 'hub_eoa';
  if (k) return 'known_' + k.category.replace(/[^a-z]+/g, '_');
  if (P.MINTR.has(y)) return 'mint_recipient';
  return kind === 'contract' ? 'other_contract' : kind ? 'other_eoa' : 'other_unknown_code';
}
const EXC = new Set(['cex_known', 'cex_sink', 'cex_deposit_fwd']);
const profiles = [];
for (const ev of events) {
  const d = ev.d_und, c = ev.c, W = ev.W, d0 = d - W + 1; const complete90 = c + 90 <= L.DAYN;
  for (const n of ev.nodes) {
    const rows = raw[ev.base + '|' + n.a] || []; const NQ = Number(n.NQ);
    let F = 0n; let Fbefore = 0n, Fd = 0n, Fc = 0n, Fc90 = 0n; let first = null;
    const inW = new Map(), inWbySender = new Map(), inWdays = new Map(); let inWtot = 0; let outHoldExc = 0, out90Exc = 0, out90All = 0, out90Dex = 0, outAfterAll = 0, in90 = 0; const outAfterDest = new Map(); let lastOut = null; let rowsToC = 0; let outAfterExc = 0;
    for (const [day, dir, y, a, hf] of rows) {
      const A = Number(a); if (first === null) first = day;
      if (day <= d - W) Fbefore += BigInt(a) * BigInt(dir); if (day <= d) Fd += BigInt(a) * BigInt(dir); if (day <= c) { Fc += BigInt(a) * BigInt(dir); rowsToC++; } if (day <= c + 90) Fc90 += BigInt(a) * BigInt(dir); F += BigInt(a) * BigInt(dir);
      const k = cls(ev.base, y, hf);
      if (dir > 0 && day >= d0 && day <= d) { inW.set(k, (inW.get(k) || 0) + A); inWbySender.set(y, (inWbySender.get(y) || 0) + A); inWtot += A; if (!inWdays.has(y)) inWdays.set(y, new Set()); inWdays.get(y).add(day); }
      if (dir < 0 && day > d && day <= c && EXC.has(k)) outHoldExc += A;
      if (dir < 0 && day > d && EXC.has(k)) outAfterExc += A;
      if (dir < 0 && day > c) { outAfterAll += A; lastOut = day; const kk = k + ' ' + y; outAfterDest.set(kk, (outAfterDest.get(kk) || 0) + A); if (day <= c + 90) { out90All += A; if (EXC.has(k)) out90Exc += A; if (k === 'dex_pool' || k === 'dex_known') out90Dex += A; } }
      if (dir > 0 && day > c && day <= c + 90) in90 += A;
    }
    const sh = (keys) => inWtot ? keys.reduce((s, k) => s + (inW.get(k) || 0), 0) / inWtot : 0;
    const src = { cex: sh(['cex_known', 'cex_sink']), cex_deposit: sh(['cex_deposit_fwd']), dex: sh(['dex_pool', 'dex_known']), hub_contract: sh(['hub_contract']), hub_eoa: sh(['hub_eoa']), mm: sh(['mm_known']), mint_team: sh(['mint', 'mint_recipient']), other: sh(['other_contract', 'other_eoa', 'other_unknown_code', 'known_bridge', 'known_project_treasury', 'known_fund', 'known_burn', 'known_public_figure_politically_connected']) };
    const plan42_dexsrc = src.dex + src.hub_contract, plan42_cexsrc = src.cex + src.cex_deposit + src.hub_eoa + src.mm;
    const top = [...inWbySender.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([y, v]) => ({ a: y, share: +(v / inWtot).toFixed(3), cls: cls(ev.base, y, (hubDays[ev.base][y] !== undefined && hubDays[ev.base][y] <= d - 1) ? 1 : 0), name: nameOf(y), code: LB.code.get(y) || null }));
    let srcType = 'mixed_or_other';
    if (src.cex >= 0.9) srcType = 'cex_withdrawal'; else if (src.dex >= 0.5) srcType = 'dex_buy'; else if (src.hub_contract >= 0.5) srcType = 'hub_contract(not a pool: staking/vesting/bridge/custody?)'; else if (src.mm >= 0.5) srcType = 'market_maker_known'; else if (src.hub_eoa >= 0.5) srcType = 'hub_eoa(unlabelled busy wallet)'; else if (src.mint_team >= 0.5) srcType = 'mint_or_team'; else if (src.cex + src.cex_deposit + src.hub_eoa + src.mm >= 0.9) srcType = 'cex_like_mixed';
    const gain = (x) => Number(x - Fbefore) / NQ;
    const kept_c = gain(Fc), kept_c90 = gain(Fc90), kept_end = gain(F);
    let fate;
    if (out90Exc >= 0.8 * NQ) fate = 'returned_to_exchange_90d_after_entry';
    else if (kept_c90 < 0.2) fate = out90Dex >= 0.5 * NQ ? 'sold_on_dex_90d' : (out90Exc >= 0.4 * NQ ? 'left_mostly_to_exchange_90d' : 'moved_to_other_wallets_90d');
    else if (kept_c90 < 0.8) fate = 'partly_out_90d';
    else fate = kept_end >= 0.8 ? 'held_to_end_of_data' : 'held_90d_then_reduced';
    if (!complete90) fate += '(window<90d)';
    const topOut = [...outAfterDest.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k, v]) => { const [kc, y] = k.split(' '); return { a: y, cls: kc, share_of_NQ: +(v / NQ).toFixed(3), name: nameOf(y) }; });
    const cr = cross[n.a] || {}; const ctoks = Object.keys(cr); let gt = 0; const cps = new Set(); let tokInExc = 0; let cpsCapped = false; let nonExCp = 0; const exNames = new Set();
    for (const b of ctoks) { gt += cr[b].rin + cr[b].rout; if (cr[b].cps.length >= 150) cpsCapped = true; for (const y of cr[b].cps) { cps.add(y); const kk = LB.KN.get(y); const isEx = (kk && kk.category === 'exchange') || LB.SINK.has(y); if (!isEx) nonExCp++; else exNames.add(((nameOf(y) || 'unnamed sink').split(' ')[0]).replace(/[:(]/g, '')); } if (cr[b].inExc > 0) tokInExc++; }
    const onlyExchangeCps = !cpsCapped && nonExCp === 0 && cps.size > 0;
    const hd = hubDays[ev.base][n.a];
    profiles.push({ base: ev.base, c: ev.c, a: n.a, fam42: n.fam, NQ_usd: n.NQ_usd, NQ_pct: n.NQ_pct, L_pct: n.L_pct, w: NQ, first_in_token: first === null ? null : L.iso(first), fresh_in_window: first !== null && first >= d0, rows_in_token_to_c: rowsToC, rows_in_token_total: rows.length, src, plan42_dexsrc, plan42_cexsrc, srcType, top_senders: top, out_exc_hold_share: outHoldExc / NQ, out90_exc_share: out90Exc / NQ, out90_all_share: out90All / NQ, in90_share: in90 / NQ, kept_c, kept_c90, kept_end, fate, complete90, top_out_after_entry: topOut, last_out: lastOut === null ? null : L.iso(lastOut), later_hub_in_token: hd === undefined ? null : L.iso(hd), tokens_with_rows: ctoks.length, tokens_with_inflow_from_exchange: tokInExc, rows_all_tokens: gt, counterparties_all_tokens_min: cps.size, acc_tokens: accTokens[n.a] || [], known: nameOf(n.a), code: LB.code.get(n.a) || null, top1: top.length ? top[0].a : null, top1_cls: top.length ? top[0].cls : null, top1_days: top.length ? [...inWdays.get(top[0].a)] : [], owner: n.owner, only_exchange_counterparties: onlyExchangeCps, exchange_names: [...exNames].sort(), out_after_exc_share: outAfterExc / NQ });
  }
}
// "who" category per wallet record (fixed precedence; rules are stated in the output note)
const RPCF = path.join(OUT, 'whale_rpc_all.json'); const rpcAll = fs.existsSync(RPCF) ? new Map(L.readJson(RPCF).wallets.map((w) => [w.contract + '|' + w.a, w])) : new Map();
for (const p of profiles) {
  const r = rpcAll.get(tokBy.get(p.base).contract + '|' + p.a); p.nonce_now = r ? r.nonce_now : null; p.eth_now = r ? r.eth_balance_now : null; p.code_now = r ? r.code_kind_now : null; p.token_balance_now_over_NQ = r ? Number(r.token_balance_raw_now) / p.w : null;
  let who;
  if (p.only_exchange_counterparties) who = 'A_exchange_only_loop(' + (p.exchange_names.join('+') || '?') + ')';
  else if (p.later_hub_in_token || p.rows_all_tokens > 1000 || p.counterparties_all_tokens_min > 100) who = 'C_later_busy_wallet(hub/bot/MM/exchange)';
  else if (p.src.cex >= 0.9 && p.out_after_exc_share >= 0.8) who = 'B_exchange_to_exchange_transit';
  else if (p.src.dex >= 0.5) who = 'D_true_dex_buyer';
  else if (p.src.hub_contract >= 0.5) who = 'E_from_big_contract(staking/vesting/bridge/aggregator)';
  else if (p.kept_end >= 0.8) who = 'F_still_holding_at_end(possible real holder)';
  else who = 'G_other(moved to private wallets / mixed)';
  delete p.top1_days_tmp; p.who = who; p.who_short = who.split('(')[0];
}
// event-level aggregation (weights NQ)
const byEv = new Map(); for (const p of profiles) { const k = p.base + '|' + p.c; if (!byEv.has(k)) byEv.set(k, []); byEv.get(k).push(p); }
const evOut = events.map((ev) => {
  const ps = byEv.get(ev.base + '|' + ev.c) || []; const tot = ps.reduce((s, p) => s + p.w, 0);
  const share = (f) => tot ? ps.reduce((s, p) => s + (f(p) ? p.w : 0), 0) / tot : 0;
  const maj = (obj) => { let b = null; for (const [k, v] of Object.entries(obj)) if (b === null || v > obj[b]) b = k; return b; };
  const fates = {}, srcs = {}, whos = {}; for (const p of ps) { const f = p.fate.replace('(window<90d)', ''); fates[f] = (fates[f] || 0) + p.w / tot; srcs[p.srcType] = (srcs[p.srcType] || 0) + p.w / tot; whos[p.who_short] = (whos[p.who_short] || 0) + p.w / tot; }
  let sharedTop = 0, sharedTopDay = 0, sharedTopName = null; for (let i = 0; i < ps.length; i++) for (let j = i + 1; j < ps.length; j++) { const a = ps[i], b = ps[j]; if (a.owner === b.owner || !a.top1 || a.top1 !== b.top1 || !['cex_known', 'cex_sink', 'hub_eoa', 'mm_known', 'cex_deposit_fwd'].includes(a.top1_cls)) continue; sharedTop = 1; sharedTopName = nameOf(a.top1) || a.top1; const sb = new Set(b.top1_days); if (a.top1_days.some((x) => sb.has(x))) sharedTopDay = 1; }
  const coinbaseShare = share((p) => p.only_exchange_counterparties && p.exchange_names.length === 1 && p.exchange_names[0] === 'Coinbase'); const nonce = ps.map((p) => p.nonce_now).filter((x) => x !== null);
  return { base: ev.base, date_c: ev.date_c, c: ev.c, e: ev.e, d_und: ev.d_und, variant: ev.variant, n_variants: ev.variants.length, W: ev.W, tier: ev.tier, NO: ev.NO, wallets: ev.wallets, oldnew: ev.oldnew, period: ev.period, sumNQ_usd: ev.sumNQ_usd, sumNQ_pct: ev.sumNQ_pct, contract: ev.contract, complete90: ev.c + 90 <= L.DAYN,
    sh_returned90_afterEntry: share((p) => p.out90_exc_share >= 0.8), sh_fromEx90: share((p) => p.src.cex >= 0.9), sh_dex_true: share((p) => p.src.dex >= 0.5), sh_plan42_dex: share((p) => p.fam42 === 'DEX'), sh_hub_contract_src: share((p) => p.src.hub_contract >= 0.5), sh_gone90: share((p) => p.kept_c90 < 0.2), sh_held90: share((p) => p.kept_c90 >= 0.8), sh_held_end: share((p) => p.kept_end >= 0.8),
    fate_majority: maj(fates), src_majority: maj(srcs), who_majority: maj(whos), who_majority_share: whos[maj(whos)], shared_top_exchange_sender_any_class: sharedTop, shared_top_exchange_sender_common_day: sharedTopDay, shared_top_sender_name: sharedTopName, sh_exchange_only_loop: whos.A_exchange_only_loop || 0, sh_coinbase_only_loop: coinbaseShare, sh_nonce_le2: share((p) => p.nonce_now !== null && p.nonce_now <= 2), fates, srcs, whos };
});
const E678 = evOut.filter((e) => e.e <= 20698);
const cnt = (arr, f) => arr.filter(f).length;
const summary = {
  events_dedup: evOut.length, events_entry_le_20698: E678.length, wallets_records: profiles.length, distinct_wallets: new Set(profiles.map((p) => p.a)).size,
  recomputed_gate: { returned90_afterEntry_majority: cnt(E678, (e) => e.sh_returned90_afterEntry >= 0.5), share: cnt(E678, (e) => e.sh_returned90_afterEntry >= 0.5) / E678.length },
  recomputed_fromEx90_majority: cnt(E678, (e) => e.sh_fromEx90 >= 0.5), recomputed_dex_true_majority: cnt(E678, (e) => e.sh_dex_true >= 0.5), plan42_dex_family_majority: cnt(E678, (e) => e.sh_plan42_dex >= 0.5), hub_contract_source_majority: cnt(E678, (e) => e.sh_hub_contract_src >= 0.5),
  gone_within_90d_after_entry_majority: cnt(E678, (e) => e.sh_gone90 >= 0.5), held_90d_majority: cnt(E678, (e) => e.sh_held90 >= 0.5), held_to_end_of_data_majority: cnt(E678, (e) => e.sh_held_end >= 0.5),
  fate_majority_counts: {}, src_majority_counts: {}, wallet_fate_counts: {}, wallet_src_counts: {}, wallet_fam42_by_src: {},
};
summary.who_majority_counts = {}; summary.wallet_who_counts = {}; summary.wallet_who_distinct = {};
for (const e of E678) summary.who_majority_counts[e.who_majority] = (summary.who_majority_counts[e.who_majority] || 0) + 1;
{ const dist = new Map(); for (const p of profiles) { summary.wallet_who_counts[p.who] = (summary.wallet_who_counts[p.who] || 0) + 1; dist.set(p.a + p.base, p.who_short); } for (const w of dist.values()) summary.wallet_who_distinct[w] = (summary.wallet_who_distinct[w] || 0) + 1; }
summary.events_two_owners_same_top_exchange_sender = cnt(E678, (e) => e.shared_top_exchange_sender_any_class === 1); summary.events_two_owners_same_top_exchange_sender_common_day = cnt(E678, (e) => e.shared_top_exchange_sender_common_day === 1); { const m = {}; for (const e of E678) if (e.shared_top_exchange_sender_common_day) m[e.shared_top_sender_name] = (m[e.shared_top_sender_name] || 0) + 1; summary.shared_top_sender_names = Object.fromEntries(Object.entries(m).sort((a, b) => b[1] - a[1]).slice(0, 8)); }
summary.events_exchange_only_loop_majority = cnt(E678, (e) => e.sh_exchange_only_loop >= 0.5); summary.events_exchange_only_loop_all_wallets = cnt(E678, (e) => e.sh_exchange_only_loop >= 0.999999); summary.events_coinbase_only_loop_majority = cnt(E678, (e) => e.sh_coinbase_only_loop >= 0.5); summary.events_nonce_le2_majority = cnt(E678, (e) => e.sh_nonce_le2 >= 0.5);
{ const d = new Map(); for (const p of profiles) d.set(p.a, p.nonce_now); const v = [...d.values()].filter((x) => x !== null); summary.distinct_wallet_nonce_now = { n: v.length, nonce_0: v.filter((x) => x === 0).length, nonce_1_2: v.filter((x) => x >= 1 && x <= 2).length, nonce_3_20: v.filter((x) => x >= 3 && x <= 20).length, nonce_21_200: v.filter((x) => x > 20 && x <= 200).length, nonce_gt200: v.filter((x) => x > 200).length }; }
summary.who_rules = 'A: every counterparty the wallet ever had in all 255 tokens (2022-01-01..2026-11-30) is a known exchange or candidate-exchange-sink address; C: >=1000 rows in the token later, or >1000 rows / >100 counterparties over all tokens by the end; B: >=90% of window inflow from exchange/sink and >=80% of NQ later sent to exchange-class addresses (incl. deposit forwarders); D: >=50% of window inflow from DEX pools/routers; E: >=50% from a hub contract that is not a pool/router; F: still holds >=80% of the gain on 2026-11-30; G: the rest. First matching rule wins.';
for (const e of E678) { summary.fate_majority_counts[e.fate_majority] = (summary.fate_majority_counts[e.fate_majority] || 0) + 1; summary.src_majority_counts[e.src_majority] = (summary.src_majority_counts[e.src_majority] || 0) + 1; }
for (const p of profiles) { const f = p.fate.replace('(window<90d)', ''); summary.wallet_fate_counts[f] = (summary.wallet_fate_counts[f] || 0) + 1; summary.wallet_src_counts[p.srcType] = (summary.wallet_src_counts[p.srcType] || 0) + 1; const k = p.fam42 + ' <- ' + p.srcType; summary.wallet_fam42_by_src[k] = (summary.wallet_fam42_by_src[k] || 0) + 1; }
// who are the "hub contract" senders that plan 2.4 counts as DEX sources
const hubSend = new Map(); for (const p of profiles) for (const t of p.top_senders) if (t.cls === 'hub_contract') { const k = p.base + ' ' + t.a; const o = hubSend.get(k) || { base: p.base, sender: t.a, name: t.name, wallets: 0, usd: 0 }; o.wallets++; o.usd += (p.NQ_usd || 0) * t.share; hubSend.set(k, o); }
summary.top_hub_contract_senders = [...hubSend.values()].sort((a, b) => b.wallets - a.wallets).slice(0, 40);
const topSend = new Map(); for (const p of profiles) { const t = p.top_senders[0]; if (!t) continue; const k = t.a; const o = topSend.get(k) || { sender: t.a, name: t.name, cls: t.cls, code: t.code, wallets: 0, tokens: new Set() }; o.wallets++; o.tokens.add(p.base); topSend.set(k, o); }
summary.top_first_senders = [...topSend.values()].sort((a, b) => b.wallets - a.wallets).slice(0, 40).map((o) => ({ ...o, tokens: o.tokens.size }));
// selection: 20 largest by sum NQ USD, then seeded random 20 of the rest (mulberry32(20261211) Fisher-Yates over the remaining events in (c, base) order)
function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
summary.top20 = {}; summary.random20 = {};
const sorted = E678.slice().sort((a, b) => b.sumNQ_usd - a.sumNQ_usd); const top20 = sorted.slice(0, 20); const rest = E678.filter((e) => !top20.includes(e));
const rng = mulberry32(20261211); const sh = rest.slice(); for (let k = sh.length - 1; k >= 1; k--) { const j = Math.floor(rng() * (k + 1)); const t = sh[k]; sh[k] = sh[j]; sh[j] = t; }
const rand20 = sh.slice(0, 20).sort((a, b) => (a.c - b.c) || L.cmpStr(a.base, b.base));
const withW = (e, set) => ({ set, ...e, wallets_detail: (byEv.get(e.base + '|' + e.c) || []).map((p) => ({ ...p, etherscan: `https://etherscan.io/token/${e.contract}?a=${p.a}` })) });
for (const [nm, arr] of [['top20', top20], ['random20', rand20]]) { const o = { who_majority_counts: {}, exchange_only_loop_majority: cnt(arr, (e) => e.sh_exchange_only_loop >= 0.5), coinbase_only_loop_majority: cnt(arr, (e) => e.sh_coinbase_only_loop >= 0.5), returned90_afterEntry_majority: cnt(arr, (e) => e.sh_returned90_afterEntry >= 0.5), held_to_end_majority: cnt(arr, (e) => e.sh_held_end >= 0.5), true_dex_majority: cnt(arr, (e) => e.sh_dex_true >= 0.5), wallets: 0, wallet_who: {} }; for (const e of arr) { o.who_majority_counts[e.who_majority] = (o.who_majority_counts[e.who_majority] || 0) + 1; for (const p of byEv.get(e.base + '|' + e.c)) { o.wallets++; o.wallet_who[p.who_short] = (o.wallet_who[p.who_short] || 0) + 1; } } summary[nm] = o; }
fs.writeFileSync(path.join(OUT, 'whale_events_all.json'), JSON.stringify({ note: 'all deduplicated P events (lowest variant per (base,c)); shares are NQ-weighted over the confirmed accumulator wallets', summary, events: evOut }, null, 1));
fs.writeFileSync(path.join(OUT, 'whale_inspect_40.json'), JSON.stringify({ note: 'top20 = 20 largest events by sum of NQ in USD at the close of the underlying day; random20 = mulberry32(20261211) shuffle of the remaining events with entry <= 2026-09-02', top20: top20.map((e) => withW(e, 'top20')), random20: rand20.map((e) => withW(e, 'random20')) }, null, 1));
fs.writeFileSync(path.join(TMP, 'profiles_all.json'), JSON.stringify(profiles));
const { top_hub_contract_senders, top_first_senders, ...short } = summary; console.log(JSON.stringify(short, null, 1));
