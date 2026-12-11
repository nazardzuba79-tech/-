#!/usr/bin/env node
// Comparator for whale_accum2: builder A vs builder B, against the "Reconciliation (A vs B)" list of
// PREREGISTRATION_WHALE_ACCUM_2.md section 13. Read-only on all builder outputs.
// Usage: node analysis/whale_accum2/compare_AB.js   (cwd = research/csi/tradingview)
'use strict';
const fs = require('fs');
const zlib = require('zlib');
const path = require('path');
const ROOT = path.resolve(__dirname, '..', '..');
const AN = path.join(ROOT, 'analysis', 'whale_accum2');
const OUT = path.join(ROOT, 'exports', 'big', 'whale_accum2', 'out');
const J = f => JSON.parse(fs.readFileSync(path.join(AN, f), 'utf8'));
const gz = f => zlib.gunzipSync(fs.readFileSync(path.join(OUT, f))).toString('utf8').split('\n').filter(l => l.length);

const sections = {};
let cur = null;
function section(name) { cur = sections[name] = { checks: 0, mismatches: 0, examples: [], notes: [] }; }
function bad(msg) { cur.mismatches++; if (cur.examples.length < 12) cur.examples.push(msg); }
function note(msg) { cur.notes.push(msg); }
function eq(p, a, b) { cur.checks++; const sa = JSON.stringify(a), sb = JSON.stringify(b); if (sa !== sb) bad(`${p}: A=${String(sa).slice(0, 200)} B=${String(sb).slice(0, 200)}`); }
function num(p, a, b, abs = 0, rel = 0) {
  cur.checks++;
  if (a === null || a === undefined || b === null || b === undefined) { if (!((a === null || a === undefined) && (b === null || b === undefined))) bad(`${p}: A=${a} B=${b}`); return; }
  if (typeof a !== 'number' || typeof b !== 'number') { if (a !== b) bad(`${p}: A=${a} B=${b}`); return; }
  const d = Math.abs(a - b);
  if (d > abs && d > rel * Math.max(Math.abs(a), Math.abs(b))) bad(`${p}: A=${a} B=${b} diff=${d}`);
}
const sortObj = o => { if (Array.isArray(o)) return o.map(sortObj); if (o && typeof o === 'object') { const r = {}; for (const k of Object.keys(o).sort()) r[k] = sortObj(o[k]); return r; } return o; };
const FAM_B = { P: 'P', D: 'D', C: 'C', E: 'E', M1: 'M1', LOOSE: 'LOOSE', NOHOLD: 'NOHOLD', STRICT: 'SM' };
const idB = id => id.replace(/^STRICT_/, 'SM_');
const idA = id => id.replace(/^SM_/, 'STRICT_');
const famA = f => (f === 'SM' ? 'STRICT' : f);
// Outputs are rounded to 8 decimals (t to 4). Two values that agree to 1e-12 print identically except when one
// sits on a rounding boundary, where the printed values differ by one unit of the last digit. So the tolerance
// on printed values is one unit of the last printed digit; every use of it is counted and reported.
const R8 = 1.0000001e-8, R4 = 1.0000001e-4;

// ---------- 1. stage U ----------
section('1 stage U: U2, HB, FUN (before 0b), lookahead');
const UA = J('U2_A.json'), UB = J('U2_B.json');
for (const k of ['U2', 'HB', 'FUN']) { eq(`${k}.count`, UA[k].count, UB[k].count); eq(`${k}.sha256`, UA[k].sha256, UB[k].sha256); }
eq('perToken', sortObj(UA.perToken), sortObj(UB.perToken));
eq('lookahead pairs', UA.lookahead.token_address_pairs_by_rule, UB.lookahead.byRule);
eq('lookahead distinct', UA.lookahead.distinct_addresses_by_lowest_rule, UB.lookahead.uniqueAddrByLowestRuleOverTokens);
for (const [fa, fb] of [['U2_A.txt', 'U2_B_U2.txt'], ['HB_A.txt', 'U2_B_HB.txt'], ['FUN_A.txt', 'U2_B_FUN.txt']]) {
  const a = fs.readFileSync(path.join(OUT, fa), 'utf8').split(/\r?\n/).filter(Boolean).sort();
  const b = fs.readFileSync(path.join(OUT, fb), 'utf8').split(/\r?\n/).filter(Boolean).sort();
  eq(`list file ${fa} vs ${fb} line count`, a.length, b.length);
  let diff = 0; const sb = new Set(b); for (const x of a) if (!sb.has(x)) diff++;
  eq(`list file ${fa} vs ${fb}: lines of A not in B`, diff, 0);
  note(`${fa} vs ${fb}: ${a.length} / ${b.length} lines, ${diff} lines of A not in B`);
}

// ---------- 2. integrity / meta ----------
section('2 integrity counts, self-issuers, SL>S days, input hashes, meta.lookahead');
const EA = J('events_A.json'), EB = J('events_B.json');
const ia = EA.meta.integrity, cb = EB.meta.integrity.checks, lb = EB.meta.integrity.logs, pb = EB.meta.integrity.prices;
const g = k => { const v = cb[k].got; if (typeof v === 'string' && /^[\[{]/.test(v)) return JSON.parse(v); return v; };
const pairs = [['log_files', 'files'], ['rows', 'rows'], ['rows_old', 'rowsOld'], ['rows_new', 'rowsNew'], ['rows_by_year', 'byYear'],
  ['order_violations', 'ascViol'], ['duplicate_block_logIndex', 'dup'], ['decreasing_ts', 'decTs'], ['rows_outside_window', 'outsideWindow'],
  ['non_integer_amounts', 'nonInt'], ['zero_amount_rows', 'zeroAmt'], ['self_transfers', 'self'], ['rows_zero_and_self', 'zeroAndSelf'],
  ['rows_used_amount_gt0_and_from_ne_to', 'rowsUsed'], ['summary_validRows_sum', 'rowsUsedEqSummaryValid'], ['born_tokens', 'born'],
  ['born_new', 'bornNew'], ['born_first_row_mint_from_zero', 'bornFirstRowMint'], ['born_first_row_not_mint', 'bornFirstRowNotMint'],
  ['self_issuers', 'selfIssuers'], ['prices_spot_and_perp', 'priceBoth'], ['prices_spot_only', 'spotOnly'], ['prices_perp_only', 'perpOnly'],
  ['prices_none', 'none'], ['perp_mult_not_1', 'perpMultNot1'], ['delisted', 'delisted'], ['delisted_new', 'delistedNew'],
  ['contract_more_than_30d_after_first_binance_bar', 'contractAfterBinance30d'], ['fewer_than_548_log_days', 'lt548'],
  ['migration_set_M_members', 'M_in_T2'], ['btc_last', 'BTClast'], ['liquidity_bases_present', 'liqBases'],
  ['born_token_addresses_with_m_negative', 'bornAddrMNeg']];
for (const [ka, kb] of pairs) eq(`integrity ${ka}`, sortObj(ia[ka]), sortObj(g(kb)));
eq('SL>S days after rule', Object.fromEntries(ia.supply_bad_days_after_rule), g('slGtSFinal'));
eq('SL>S days zero-only rule', Object.fromEntries(ia.supply_bad_days_zero_only_rule), Object.fromEntries(Object.entries(lb.failDaysZeroOnlyByToken).filter(e => e[1] > 0)));
eq('liq quartiles T2', ia.liquidity_quartiles_T2, [1, 2, 3, 4].map(q => g('liqT2')[q]));
eq('liq quartiles NEW', ia.liquidity_quartiles_NEW, [1, 2, 3, 4].map(q => g('liqNEW')[q]));
eq('funding NaN rows', ia.perp_funding_nan_rows_set_to_0, pb.fundingNaN);
const ina = EA.meta.inputs, inb = EB.meta.inputs;
const bByPath = {}; for (const k of Object.keys(inb)) if (inb[k].path) bByPath[inb[k].path] = inb[k];
const aIn = { ...ina.json_inputs, ...ina.other_inputs };
for (const [p, v] of Object.entries(aIn)) { eq(`input sha ${p}`, v.sha256, bByPath[p] && bByPath[p].sha256); eq(`input bytes ${p}`, v.bytes, bByPath[p] && bByPath[p].bytes); }
eq('inputs hashed by B but not A', Object.keys(bByPath).filter(p => !aIn[p]), []);
eq('logs combined sha', ina.logs_combined_sha256, inb.logs.combined_sha256);
eq('spot1d combined sha', ina.spot1d_combined_sha256_base_order, inb.spot1d.combined_sha256); eq('spot1d files', ina.spot1d_files, inb.spot1d.files);
eq('perp1d combined sha', ina.perp1d_combined_sha256_base_order, inb.perp1d.combined_sha256); eq('perp1d files', ina.perp1d_files, inb.perp1d.files);
eq('BTCUSDT sha', ina.btcusdt_sha256, inb.spot1d.BTCUSDT_sha256);
eq('meta.lookahead pairs', EA.meta.lookahead.token_address_pairs, EB.meta.lookahead.byRule);
eq('meta.lookahead distinct', EA.meta.lookahead.distinct_addresses, EB.meta.lookahead.uniqueAddrByLowestRuleOverTokens);
eq('stage U U2 seen by main', [EA.meta.stage_U.U2.count, EA.meta.stage_U.U2.sha256], [EB.meta.integrity.U2.count, EB.meta.integrity.U2.sha256]);
eq('universe order', EA.meta.universe.map(u => u.base), EB.meta.universe.T2);
eq('OLD', EA.meta.oldnew.OLD, EB.meta.universe.OLD); eq('NEW', EA.meta.oldnew.NEW, EB.meta.universe.NEW);
eq('K1', [...EA.meta.halves.K1].sort(), [...EB.meta.halves.K1].sort()); eq('K2', [...EA.meta.halves.K2].sort(), [...EB.meta.halves.K2].sort());
const instA = Object.fromEntries(EA.meta.instruments.map(x => [x.base, x]));
for (const u of EA.meta.universe) {
  const b = EB.meta.instruments[u.base]; if (!b) { bad(`instrument ${u.base} missing in B`); continue; }
  eq(`${u.base} a_Y`, u.a_Y, b.a_Y); eq(`${u.base} first`, u.first, b.first_log_day); eq(`${u.base} born`, u.born, b.born);
  eq(`${u.base} evaluable_days`, u.evaluable_days, b.evaluable_days); eq(`${u.base} oldnew`, u.oldnew, b.oldnew); eq(`${u.base} half`, u.half, b.half);
  eq(`${u.base} evaluableDays table`, u.evaluable_days, EB.meta.integrity.evaluableDays[u.base]);
  const ai = instA[u.base];
  for (const m of ['spot', 'perp']) {
    const x = ai[m], y = b[m];
    eq(`${u.base} ${m}`, x ? { s: x.sym, seg: x.segments.map(s => [s.first, s.last, s.rows, s.end]) } : null, y ? { s: y.symbol, seg: y.segments.map(s => [s.first, s.last, s.rows, s.end]) } : null);
  }
}
// base rates of 7 that are not per variant (descriptive)
section('2b base rates over all token-days and strict-rule removal counts (descriptive, plan 7)');
const brA = EA.meta.base_rates_all_token_days, brB = J('results_B.json').base_rates_all_token_days;
eq('evaluable_token_days', brA.evaluable_token_days, brB.evaluable_token_days);
eq('whale* per token-day median', brA.whale_star_per_token_day_median, brB.whale_star_per_token_day_median);
eq('whale* per token-day p90', brA.whale_star_per_token_day_p90, brB.whale_star_per_token_day_p90);
for (const k of Object.keys(brA.NO_P_share)) eq(`NO_P share ${k}`, [brA.NO_P_share[k].days, brA.NO_P_share[k].ge1, brA.NO_P_share[k].ge2, brA.NO_P_share[k].ge3], [brB.NO_P_shares[k].token_days, brB.NO_P_shares[k].NO_P_ge1, brB.NO_P_shares[k].NO_P_ge2, brB.NO_P_shares[k].NO_P_ge3]);
for (const r of EA.meta.strict_rule_removal_and_confirmation_counts) {
  const k = `W${r.W}_${r.tier}`;
  eq(`${k} LOOSE ACC records`, r.loose_acc_records, brB.LOOSE_ACC_records[k]); eq(`${k} ACC* records`, r.acc_star_records, brB.ACC_star_records[k]);
  eq(`${k} removed records by first failing rule`, r.removed_records_by_first_failing_rule, brB.removed_vs_LOOSE_records_first_failing_strict_rule[k]);
  eq(`${k} removed distinct addresses by rule`, r.removed_distinct_addresses_by_rule, (brB.removed_vs_LOOSE_distinct_addresses || {})[k]);
  eq(`${k} CONF records`, r.conf_records, brB.CONF_records[k]); eq(`${k} conf fail first condition`, r.conf_fail_first_condition, brB.not_confirmed_first_failing_condition[k]);
  eq(`${k} ACC* DEX/CEX`, { DEX: r.acc_star_dex_buyers, CEX: r.acc_star_cex_holders }, brB.ACC_star_by_source_family[k]);
  eq(`${k} strict-market ACC*`, r.strict_market_acc_star_records, brB.strict_market_ACC_records[k]); eq(`${k} strict-market CONF`, r.strict_market_conf_records, brB.strict_market_CONF_records[k]);
}

// ---------- 3. T* ----------
section('3 T* and quarterly counts');
eq('T_star', EA.meta.split.T_star, EB.meta.split.T_star);
eq('union events', EA.meta.split.union_events_entry_le_2026_09_02, EB.meta.split.union_events_entry_le_20698);
eq('quarterly', EA.meta.split.quarterly.map(q => [q.Q, q.before, q.share]), EB.meta.split.quarters.map(q => [q.Q, q.before, q.share]));

// ---------- 4. signals / acc byte-identical after sorting ----------
function sortedIdentical(name, fa, fb) {
  section(name);
  let a = gz(fa); const b = gz(fb);
  const nStrict = a.filter(l => l.startsWith('STRICT,STRICT_')).length;
  if (nStrict) { a = a.map(l => (l.startsWith('STRICT,STRICT_') ? 'SM,SM_' + l.slice(14) : l)); note(`label mapping: ${nStrict} strict-market rows are labelled STRICT by A and SM by B (the plan names no label); compared after mapping STRICT -> SM, everything else byte for byte`); }
  eq('header', a[0], b[0]); eq('rows', a.length, b.length);
  const sa = a.slice(1).sort(), sb = b.slice(1).sort();
  cur.checks += sa.length;
  let d = 0; const n = Math.min(sa.length, sb.length);
  for (let i = 0; i < n; i++) if (sa[i] !== sb[i]) { d++; if (d <= 5) bad(`sorted line ${i}: A=${sa[i]} | B=${sb[i]}`); else cur.mismatches++; }
  note(`rows A=${a.length - 1} B=${b.length - 1}; differing sorted lines=${d}`);
}
sortedIdentical('4a signals csv byte-identical after sorting', 'signals_A.csv.gz', 'signals_B.csv.gz');
sortedIdentical('4b acc csv byte-identical after sorting', 'acc_A.csv.gz', 'acc_B.csv.gz');

// ---------- 5. events ----------
section('5a event lists (events json) and per-variant base rates');
const evA = {}, evB = {}, cntA = {}, cntB = {};
for (const grp of [EA.families, EA.references]) for (const arr of Object.values(grp)) for (const v of arr) { evA[idB(v.id)] = v.events; cntA[idB(v.id)] = v.counts; }
for (const v of EB.variants) { evB[v.id] = v.events; cntB[v.id] = v.base_rates; }
eq('variant ids', Object.keys(evA).sort(), Object.keys(evB).sort());
const EVF = ['q', 'base', 'd_und', 'c', 'e', 'instrument', 'P0', 'NO', 'wallets', 'AGG', 'EXF', 'period', 'half', 'oldnew', 'price_context'];
let totalEvents = 0; const evBad = {}, brBad = {};
for (const id of Object.keys(evA)) {
  const a = evA[id], b = evB[id] || [];
  eq(`${id} event count`, a.length, b.length); totalEvents += a.length;
  for (let i = 0; i < Math.min(a.length, b.length); i++) { const before = cur.mismatches; eq(`${id} event ${i}`, EVF.map(k => a[i][k]), EVF.map(k => b[i][k])); if (cur.mismatches > before) { const df = EVF.filter(k => JSON.stringify(a[i][k]) !== JSON.stringify(b[i][k])).join('+'); evBad[df] = (evBad[df] || 0) + 1; } }
  const ca = cntA[id], cbb = cntB[id]; if (!cbb) continue;
  for (const k of ['sig_days', 'episodes', 'events', 'cooldown_skipped', 'unmatched_a', 'unmatched_b', 'events_by_period', 'events_by_oldnew', 'tokens_with_events', 'median_NO', 'median_AGG_pct', 'median_EXF_pct', 'median_whale_NQ_usd', 'median_whale_NQ_pct']) { const before = cur.mismatches; eq(`${id} base rate ${k}`, ca[k], cbb[k]); if (cur.mismatches > before) brBad[k + ' (' + id.split('_')[0] + ')'] = (brBad[k + ' (' + id.split('_')[0] + ')'] || 0) + 1; }
  eq(`${id} usable_b_by_subset`, ca.usable_b_by_subset, cbb.usable_b_by); eq(`${id} usable_a_by_subset`, ca.usable_a_by_subset, cbb.usable_a_by);
}
note(`variants compared=${Object.keys(evA).length}; events compared=${totalEvents}; differing event fields=${JSON.stringify(evBad)}; differing base rates=${JSON.stringify(brBad)}`);

function csvCompare(name, fa, fb, keyCols, numCols, renameA) {
  section(name);
  const a = gz(fa), b = gz(fb);
  let ha = a[0].split(','); const hb = b[0].split(',');
  if (a[0] !== b[0]) note(`header text differs: A=${a[0]} | B=${b[0]}`);
  if (renameA) ha = ha.map(h => renameA[h] || h);
  eq('columns after renaming', ha, hb);
  eq('rows', a.length, b.length);
  const famI = ha.indexOf('family'), idI = ha.indexOf('id');
  let roundedOnly = 0, maxd = 0;
  const grp = (rows, isA) => { const m = new Map(); for (let i = 1; i < rows.length; i++) { const x = rows[i].split(','); if (isA) { x[famI] = FAM_B[x[famI]] || x[famI]; x[idI] = idB(x[idI]); } const k = x[famI] + '|' + x[idI]; if (!m.has(k)) m.set(k, []); m.get(k).push(x); } return m; };
  const GA = grp(a, true), GB = grp(b, false);
  eq('variant groups', [...GA.keys()].sort(), [...GB.keys()].sort());
  if (JSON.stringify([...GA.keys()]) !== JSON.stringify([...GB.keys()])) note('variant blocks are written in a different order by A and B (the plan fixes no block order); rows compared block by block, in file order inside each block');
  const AX = [], BX = [];
  for (const [k, la] of GA) { const l2 = GB.get(k) || []; eq(`${k} rows`, la.length, l2.length); for (let i = 0; i < Math.min(la.length, l2.length); i++) { AX.push(la[i]); BX.push(l2[i]); } }
  const n = AX.length;
  for (let i = 0; i < n; i++) {
    const x = AX[i], y = BX[i];
    cur.checks++;
    const ka = keyCols.map(c => x[ha.indexOf(c)]).join('|'), kb = keyCols.map(c => y[hb.indexOf(c)]).join('|');
    if (ka !== kb) { bad(`row ${i} key: A=${ka} B=${kb}`); continue; }
    for (const c of numCols) {
      const sa = x[ha.indexOf(c)], sb = y[hb.indexOf(c)];
      if (sa === sb) continue;
      if (sa === '' || sb === '') { bad(`row ${i} ${ka} ${c}: A='${sa}' B='${sb}'`); continue; }
      const da = +sa, db = +sb, d = Math.abs(da - db);
      if (d > maxd) maxd = d;
      if (d > 0.50000001e-8 && d > 1e-9 * Math.max(Math.abs(da), Math.abs(db))) bad(`row ${i} ${ka} ${c}: A=${sa} B=${sb}`);
      else roundedOnly++;
    }
  }
  note(`rows A=${a.length - 1} B=${b.length - 1}, compared in file order; numeric cells that are equal only after rounding to 8 decimals=${roundedOnly}; max abs numeric diff=${maxd}`);
}
csvCompare('5b events csv: events and control picks (a) and (b), row by row', 'events_A.csv.gz', 'events_B.csv.gz',
  ['family', 'id', 'role', 'q', 'base', 'd', 'e', 'instrument', 'P0', 'hit2_180', 'death180', 'period', 'half', 'oldnew'],
  ['x30', 'x90', 'x180', 'net30', 'net90', 'net180', 'stressed90']);

// ---------- 6. results ----------
section('6a per variant n, G_tok, G_mon exact; m_b, m_a, rates; t; p; subsets; other outcomes');
const RA = J('results_A.json'), RB = J('results_B.json');
let lastDigit = 0, emptyOnlyA = 0;
const numR = (p, a, b, tol) => { if (typeof a === 'number' && typeof b === 'number' && a !== b && Math.abs(a - b) <= tol) lastDigit++; num(p, a, b, tol); };
function stat(p, a, b) {
  if (!a || !b) { cur.checks++; if (a || b) bad(`${p}: present only in ${a ? 'A' : 'B'}`); return; }
  eq(`${p} n`, a.n, b.n); eq(`${p} G_tok`, a.G_tok, b.G_tok); eq(`${p} G_mon`, a.G_mon, b.G_mon);
  numR(`${p} m`, a.m, b.m, R8); numR(`${p} t`, a.t, b.t, R4); numR(`${p} p`, a.p, b.p, 1e-6); eq(`${p} flagged`, a.flagged, b.flagged);
}
const DESC = { year_2022: ['byYear', '2022'], year_2023: ['byYear', '2023'], year_2024: ['byYear', '2024'], year_2025: ['byYear', '2025'], year_2026: ['byYear', '2026'],
  liqQ1: ['byLiqQuartile', '1'], liqQ2: ['byLiqQuartile', '2'], liqQ3: ['byLiqQuartile', '3'], liqQ4: ['byLiqQuartile', '4'], born: ['bornVsOlder', 'born'], older: ['bornVsOlder', 'older'],
  spot: ['instrument', 'spot'], perp: ['instrument', 'perp'], ctx_flat_down: ['priceContext', 'flat_down'], ctx_up: ['priceContext', 'up'], ctx_unknown: ['priceContext', 'unknown'],
  delisted_at_end: ['delistedAtEnd', 'delisted'], not_delisted: ['delistedAtEnd', 'not_delisted'], source_mix_dex_share_ge_0_5: ['sourceMix', 'dex_majority'], source_mix_dex_share_lt_0_5: ['sourceMix', 'cex_majority'] };
const resA = {}, resB = {};
for (const grp of [RA.families, RA.references]) for (const arr of Object.values(grp)) for (const v of arr) resA[v.family + ':' + v.id] = v;
for (const grp of [RB.families, RB.references]) for (const arr of Object.values(grp)) for (const v of arr) resB[famA(v.family) + ':' + idA(v.id)] = v;
eq('variant keys', Object.keys(resA).sort(), Object.keys(resB).sort());
for (const [k, a] of Object.entries(resA)) {
  const b = resB[k]; if (!b) continue;
  eq(`${k} v`, a.v, b.v);
  for (const f of ['n', 'G_tok', 'G_mon', 'n_a', 'flagged', 'bh']) eq(`${k} ${f}`, a[f], b[f]);
  numR(`${k} m_b`, a.m_b, b.m_b, R8); numR(`${k} m_a`, a.m_a, b.m_a, R8);
  numR(`${k} t`, a.t, b.t, R4); numR(`${k} t_a`, a.t_a, b.t_a, R4); numR(`${k} p`, a.p, b.p, 1e-6); numR(`${k} p_a`, a.p_a, b.p_a, 1e-6);
  if (!a.ci || !b.ci) eq(`${k} ci`, a.ci, b.ci); else { numR(`${k} ci0`, a.ci[0], b.ci[0], R8); numR(`${k} ci1`, a.ci[1], b.ci[1], R8); }
  for (const s of ['R', 'H', 'K1', 'K2', 'OLD', 'NEW']) { stat(`${k} subset ${s} b`, a.subsets_b[s], b.subsets[s] && b.subsets[s].b); stat(`${k} subset ${s} a`, a.subsets_a[s], b.subsets[s] && b.subsets[s].a); }
  const seenB = new Set();
  for (const [ka, [g1, g2]] of Object.entries(DESC)) { const y = b.descriptive_subsets[g1] && b.descriptive_subsets[g1][g2]; if (y) seenB.add(g1 + '/' + g2); const xa = a.subsets_descriptive_b[ka]; if (!xa && !y) continue; if (xa && xa.n === 0 && !y) { emptyOnlyA++; continue; } stat(`${k} descr ${ka}`, a.subsets_descriptive_b[ka], y && y.b); }
  for (const ka of Object.keys(a.subsets_descriptive_b)) if (!DESC[ka]) bad(`${k} descr key of A not mapped: ${ka}`);
  for (const g1 of Object.keys(b.descriptive_subsets)) for (const g2 of Object.keys(b.descriptive_subsets[g1])) if (!seenB.has(g1 + '/' + g2)) bad(`${k} descr key of B not in A: ${g1}/${g2}`);
  for (const r of ['hit2_180', 'death180']) {
    const x = a.rates[r], y = b.rates[r];
    eq(`${k} rate ${r} n_b`, x.n_b, y.b.n); numR(`${k} rate ${r} ev_b`, x.event_rate_usable_b, y.b.event_rate, R8); numR(`${k} rate ${r} ctl_b`, x.ctl_rate_b, y.b.control_rate, R8); numR(`${k} rate ${r} OR_b`, x.OR_b, y.b.OR, R8);
    eq(`${k} rate ${r} n_a`, x.n_a, y.a.n); numR(`${k} rate ${r} ev_a`, x.event_rate_usable_a, y.a.event_rate, R8); numR(`${k} rate ${r} ctl_a`, x.ctl_rate_a, y.a.control_rate, R8); numR(`${k} rate ${r} OR_a`, x.OR_a, y.a.OR, R8);
  }
  for (const o of Object.keys(b.other_outcomes)) { const x = a.other_outcomes[o]; if (!x) { bad(`${k} outcome ${o} missing in A`); continue; } stat(`${k} outcome ${o} b`, x.b, b.other_outcomes[o].b); stat(`${k} outcome ${o} a`, x.a, b.other_outcomes[o].a); }
  for (const o of Object.keys(a.other_outcomes)) if (!b.other_outcomes[o] && o !== 'x90') bad(`${k} outcome ${o} missing in B`);
}
note(`variants compared=${Object.keys(resA).length}; values equal only within one unit of the last printed digit=${lastDigit}; empty descriptive subsets (n=0) written by A and omitted by B=${emptyOnlyA}`);

section('6b BH k* and sets per family');
for (const f of ['P', 'D', 'C', 'E']) { eq(`${f} q`, RA.BH[f].q, RB.BH[f].q); eq(`${f} m`, RA.BH[f].m, RB.BH[f].m); eq(`${f} k*`, RA.BH[f].k_star, RB.BH[f].k_star); eq(`${f} set`, [...RA.BH[f].significant].map(x => x.id || x).sort(), [...RB.BH[f].set].map(x => x.id || x).sort()); }

section('6c PASS / NEW-confirmation / korysno / lenient / would-meet lists and failed conditions');
const ids = l => (l || []).map(x => (typeof x === 'string' ? x : x.id)).sort();
eq('PASS list', ids(RA.pass_list), ids(RB.pass)); eq('pass_not_confirmed_on_new', ids(RA.pass_not_confirmed_on_new), ids(RB.pass_not_confirmed_on_new));
eq('NEW-confirmation list', ids(RA.new_confirmation_list), ids(RB.new_confirmation)); eq('korysno list', ids(RA.korysno_list), ids(RB.korysno));
eq('lenient P', ids(RA.lenient_list), ids(RB.lenient.P));
for (const f of ['D', 'C', 'E']) { eq(`would-meet ${f}`, ids(RA.would_meet[f].would_meet_list), ids(RB.would_meet[f])); eq(`lenient ${f}`, ids(RA.would_meet[f].lenient_list), ids(RB.lenient[f])); }
const condSet = arr => [...new Set((arr || []).map(s => String(s).trim().match(/^(\d)/)).filter(Boolean).map(m => +m[1]))].sort();
const evalsA = [...RA.pass, ...RA.would_meet.D.evaluations, ...RA.would_meet.C.evaluations, ...RA.would_meet.E.evaluations];
const newFails = [];
// A reports 'm_b>0' and '>=15 usable events' as two reasons, B as one ('NEW m_b=.. n=..'): the plan states them as one condition
const newCat = s => { s = String(s); if (s.includes('p_null')) return 'p_null_new'; if (s.includes('EW_x')) return 'cagr_vs_EW_x'; if (s.includes('CAGR')) return 'cagr_vs_EW'; if (s.includes('m_b') || s.includes('usable')) return 'm_b>0 with >=15 usable'; if (s.includes('p<') || s.includes('p=')) return 'p<0.05'; return 'other:' + s; };
for (const a of evalsA) {
  const b = resB[a.family + ':' + a.id];
  eq(`${a.id} pass/would-meet flag`, a.pass, a.family === 'P' ? b.pass : b.would_meet_rule);
  eq(`${a.id} lenient flag`, a.lenient, b.lenient);
  eq(`${a.id} failed condition numbers`, condSet(a.fails), condSet(b.fail_reasons));
  if (a.family === 'P') {
    eq(`${a.id} NEW confirmed`, a.new_confirmation.confirmed, b.new_confirmation.confirmed);
    eq(`${a.id} NEW-confirmation failed conditions`, [...new Set(a.new_confirmation.fails.map(newCat))].sort(), [...new Set(b.new_confirmation.fail_reasons.map(newCat))].sort());
    newFails.push({ id: a.id, A: a.new_confirmation.fails, B: b.new_confirmation.fail_reasons });
  }
}
sections['6c PASS / NEW-confirmation / korysno / lenient / would-meet lists and failed conditions'].new_confirmation_fail_texts = newFails;
note(`evaluations compared=${evalsA.length}`);

// ---------- 7. null ----------
section('7 null: T_r, event counts, p_null identical');
const NA = J('null_A.json'), NB = J('null_B.json');
const nullA = {}; for (const f of ['P', 'D', 'C', 'E']) for (const v of NA[f]) nullA[v.id] = v;
const nullB = {}; for (const v of NB.variants) nullB[v.id] = v;
eq('null variant ids', Object.keys(nullA).sort(), Object.keys(nullB).sort());
let nullLast = 0, nReps = 0;
const numN = (p, a, b) => { if (typeof a === 'number' && typeof b === 'number' && a !== b && Math.abs(a - b) <= R8) nullLast++; num(p, a, b, R8); };
function nullCmp(p, a, b) {
  if (!a || !b) { cur.checks++; if (a || b) bad(`${p} present only in ${a ? 'A' : 'B'}`); return; }
  numN(`${p} T_real`, a.T_real, b.T_real); eq(`${p} n_real`, a.n_real, b.n_real); eq(`${p} p_null`, a.p_null, b.p_null);
  numN(`${p} min`, a.min, b.min); numN(`${p} median`, a.median, b.median); numN(`${p} p95`, a.p95, b.q95); numN(`${p} max`, a.max, b.max); numN(`${p} mean_events`, a.mean_events, b.mean_events);
  eq(`${p} reps n`, a.reps.length, b.replicates.length);
  for (let i = 0; i < Math.min(a.reps.length, b.replicates.length); i++) { const x = a.reps[i], y = b.replicates[i]; nReps++; eq(`${p} rep ${i} r`, x.r, y.r); numN(`${p} rep ${i} T`, x.T, y.T); eq(`${p} rep ${i} events`, x.events, y.events); eq(`${p} rep ${i} complete`, x.complete, y.complete); }
}
for (const id of Object.keys(nullA)) { nullCmp(id, nullA[id], nullB[id]); if (id.startsWith('P_')) nullCmp(id + ' NEW-only', nullA[id].new_only, nullB[id] && nullB[id].new_only); else eq(`${id} no NEW-only null`, !!nullA[id].new_only, !!(nullB[id] && nullB[id].new_only)); }
for (const [k, b] of Object.entries(resB)) if (b.null) { const a = nullA[k.split(':')[1]]; eq(`${k} p_null in results_B vs null_A`, a && a.p_null, b.null.p_null); if (b.new_confirmation) eq(`${k} p_null_new in results_B vs null_A`, a && a.new_only.p_null, b.new_confirmation.p_null_new); }
note(`replicates compared=${nReps}; values equal only within one unit of the last printed digit=${nullLast}`);

// ---------- 8. portfolio ----------
section('8a portfolio: CAGR (incl. EW_x), max DD, other metrics');
const PA = J('portfolio_A.json'), PB = J('portfolio_B.json');
let pfLast = 0;
const P8 = (p, a, b) => { if (typeof a === 'number' && typeof b === 'number' && a !== b && (Math.abs(a - b) <= R8 || Math.abs(a - b) <= 1e-9 * Math.max(Math.abs(a), Math.abs(b)))) pfLast++; num(p, a, b, R8, 1e-9); };
for (const c of ['R', 'H', 'K1', 'K2', 'NEW']) {
  const a = PA.bench[c], b = PB.cells[c];
  eq(`cell ${c} start/end`, [a.start, a.end], [b.start, b.end]);
  for (const k of ['EW', 'BTC']) { P8(`cell ${c} ${k} CAGR`, a[k].CAGR, b[k].cagr); P8(`cell ${c} ${k} maxDD`, a[k].maxDD, b[k].maxdd); P8(`cell ${c} ${k} final`, a[k].final_equity, b[k].end_equity); for (const y of Object.keys(a[k].calendar_years)) P8(`cell ${c} ${k} year ${y}`, a[k].calendar_years[y], b[k].years[y]); }
}
const pfB = {}; for (const v of PB.variants) pfB[idA(v.id)] = v;
eq('portfolio variant ids', Object.keys(PA.variants).sort(), Object.keys(pfB).sort());
for (const [id, a] of Object.entries(PA.variants)) {
  const b = pfB[id]; if (!b) continue;
  for (const c of ['R', 'H', 'K1', 'K2', 'NEW']) {
    const x = a[c], y = b.cells[c]; if (!x || !y) { cur.checks++; if (x || y) bad(`${id} ${c} present only in ${x ? 'A' : 'B'}`); continue; }
    for (const ka of ['main', 'stressed', 'EW_x']) {
      P8(`${id} ${c} ${ka} CAGR`, x[ka].CAGR, y[ka].cagr); P8(`${id} ${c} ${ka} maxDD`, x[ka].maxDD, y[ka].maxdd); P8(`${id} ${c} ${ka} final`, x[ka].final_equity, y[ka].end_equity);
      if (x[ka].calendar_years) for (const yr of Object.keys(x[ka].calendar_years)) P8(`${id} ${c} ${ka} year ${yr}`, x[ka].calendar_years[yr], y[ka].years[yr]);
    }
    const m = x.main;
    eq(`${id} ${c} positions`, m.positions, y.positions_opened);
    for (const [ka, kb] of [['mean_open_positions', 'mean_open_positions'], ['mean_invested_share', 'mean_invested_share'], ['pct_winning', 'pct_winning'], ['mean_ret', 'mean_ret'], ['median_ret', 'median_ret'], ['max_ret', 'max_ret'], ['top5_pnl_share', 'top5_share'], ['all_pnl_sum', 'total_pnl'], ['top5_pnl_sum', 'top5_pnl']]) P8(`${id} ${c} ${ka}`, m[ka], y[kb]);
    eq(`${id} ${c} exits`, sortObj(m.exits_by_reason), sortObj(y.exits_by_reason));
  }
}
note(`portfolio variants compared=${Object.keys(PA.variants).length}; values equal only within tolerance=${pfLast}`);
csvCompare('8b portfolio position lists, row by row', 'positions_A.csv.gz', 'positions_B.csv.gz',
  ['family', 'id', 'cell', 'base', 'entry_day', 'entry_px', 'exit_day', 'exit_px', 'reason'], ['qty', 'net_ret', 'pnl', 'pnl_stressed']);

// ---------- 9. purity ----------
section('9a purity per event');
const QA = J('purity_A.json'), QB = J('purity_B.json');
const PF = ['fromEx90', 'freshCex', 'returned90', 'returned90_afterEntry', 'dexBuyer', 'dexFamilyShare', 'laterHub', 'owners', 'wallets', 'walletsPerOwnerMax', 'walletsPerOwnerMean', 'maxLshare', 'sharedHotWallet'];
const qb = {}; for (const e of QB.events) (qb[e.id] = qb[e.id] || []).push(e);
eq('purity variant ids (events, non-empty)', Object.keys(QA.events).filter(k => QA.events[k].length).sort(), Object.keys(qb).sort());
const fieldBad = {}; let nPur = 0;
for (const [id, la] of Object.entries(QA.events)) {
  const l2 = qb[id] || []; eq(`${id} purity events`, la.length, l2.length);
  for (let i = 0; i < Math.min(la.length, l2.length); i++) {
    const x = la[i], y = l2[i]; nPur++;
    eq(`${id} ev ${i} key`, [x.q, x.base, x.c, x.e], [y.q, y.base, y.c, y.e]);
    for (const f of PF) { const before = cur.mismatches; num(`${id} ev ${i} (${x.base} c=${x.c}) ${f}`, x[f], y[f], R8); if (cur.mismatches > before) fieldBad[f] = (fieldBad[f] || 0) + 1; }
  }
}
note(`purity events compared=${nPur}; mismatching cells by field=${JSON.stringify(fieldBad)}`);

section('9b purity per variant / per family aggregates and validity gate');
const aggBad = {};
function agg(p, a, b) {
  if (!a || !b) { cur.checks++; if (a || b) bad(`${p} present only in ${a ? 'A' : 'B'}`); return; }
  eq(`${p} events`, a.events, b.events);
  const t = (f, q, x, y) => { const before = cur.mismatches; num(`${p} ${q} ${f}`, x, y, R8); if (cur.mismatches > before) aggBad[f] = (aggBad[f] || 0) + 1; };
  for (const f of Object.keys(a.mean)) { if (f === 'walletsPerOwnerMax') continue; if (f === 'sharedHotWallet') { t(f, 'mean', a.mean[f], b.sharedHotWallet_share); continue; } t(f, 'mean', a.mean[f], b.mean[f]); }
  for (const f of Object.keys(a.majority_share)) { if (f === 'sharedHotWallet') { t(f, 'share', a.majority_share[f], b.sharedHotWallet_share); t(f, 'count', a.majority_count[f], b.sharedHotWallet_count); continue; } t(f, 'majority_share', a.majority_share[f], b.majority_share[f]); t(f, 'majority_count', a.majority_count[f], b.majority_count[f]); }
}
eq('purity variant ids', Object.keys(QA.variants).sort(), Object.keys(QB.variants).sort());
for (const id of Object.keys(QA.variants)) agg(`variant ${id}`, QA.variants[id].all, QB.variants[id]);
eq('purity family ids', Object.keys(QA.families).sort(), Object.keys(QB.families).sort());
for (const f of Object.keys(QA.families)) { agg(`family ${f} dedup all`, QA.families[f].all, QB.families[f] && QB.families[f].dedup_by_base_c_lowest_variant); agg(`family ${f} dedup entry<=20698`, QA.families[f].entry_le_2026_09_02, QB.families[f] && QB.families[f].entries_le_20698); }
note(`aggregate mismatches by field=${JSON.stringify(aggBad)}`);
const ga = QA.validity_gate, gb = QB.validity_gate;
eq('gate events', ga.events, gb.events); num('gate returned90_afterEntry share', ga.returned90_afterEntry_majority_share, gb.returned90_afterEntry_majority_share, R8);
num('gate laterHub share', ga.laterHub_majority_share, gb.laterHub_majority_share, R8); eq('gate captures_holders', ga.captures_holders, gb.captures_holders);
eq('gate in results_A vs purity_A', RA.validity_gate.captures_holders, ga.captures_holders);
eq('v1 audit reference numbers', QA.meta.v1_audit_reference, QB.reference_v1_audit);

// ---------- 10. watchlist ----------
section('10 watchlists');
const WA = J('watch_A.json'), WB = J('watch_B.json');
eq('state date', WA.meta.state_at, WB.as_of); eq('passed list', WA.meta.pass_list, WB.passed_P_variants);
const wa = {}, wb = {};
for (const e of WA.confirmed) wa[`${e.base}|${e.variant}|confirmed`] = e;
for (const e of WA.pending_confirmation) wa[`${e.base}|${e.variant}|pending`] = e;
for (const t of WB.tokens) for (const v of t.variants) wb[`${t.base}|${v.id}|${v.status === 'confirmed' ? 'confirmed' : 'pending'}`] = { t, v };
eq('watch entries (token | variant | status)', Object.keys(wa).sort(), Object.keys(wb).sort());
const wBad = {};
const wn = (p, f, x, y, tol = R8, rel = 0) => { const before = cur.mismatches; if (typeof x === 'number' && typeof y === 'number') num(`${p} ${f}`, x, y, tol, rel); else eq(`${p} ${f}`, x, y); if (cur.mismatches > before) wBad[f] = (wBad[f] || 0) + 1; };
let nAddr = 0;
for (const [k, a] of Object.entries(wa)) {
  const B2 = wb[k]; if (!B2) continue; const { t, v } = B2;
  wn(k, 'contract', a.contract, t.contract); wn(k, 'family', a.family, famA(v.family)); wn(k, 'c_20261130', a.c_2026_11_30, t.c_20261130); wn(k, 'liquidity_pct', a.liquidity_pct, t.liquidity_pct);
  wn(k, 'AGG_pct', a.AGG_pct, v.AGG_pct); wn(k, 'EXF_pct', a.EXF_pct, v.EXF_pct);
  if (a.type === 'confirmed') { wn(k, 'episode_start', a.episode_start, v.episode_start); wn(k, 'last_sig_day', a.last_sig_day, v.last_sig_day); wn(k, 'sig_on_20261130', a.sig_on_2026_11_30, v.sig_on_20261130); wn(k, 'underlying_day', a.underlying_day, v.underlying_day); wn(k, 'NO', a.NO, v.NO); }
  else { wn(k, 'underlying_day(latest)', a.underlying_day, v.latest_und_day); wn(k, 'confirmation_day', a.confirmation_day, v.confirmation_day); wn(k, 'NO', a.NO, v.NO_so_far); }
  const xa = Object.fromEntries(a.whales.map(w => [w.address, w])), xb = Object.fromEntries(v.addresses.map(w => [w.address, w]));
  wn(k, 'address set', Object.keys(xa).sort(), Object.keys(xb).sort());
  for (const [ad, x] of Object.entries(xa)) {
    const y = xb[ad]; if (!y) continue; nAddr++; const p = `${k} ${ad}`;
    for (const f of ['family', 'owner', 'buy_days', 'GT', 'GC', 'PT_Y_fail', 'PT_all_fail', 'etherscan']) wn(p, f, x[f], y[f]);
    for (const f of ['NQ_pct', 'BM_pct', 'L_pct']) wn(p, f, x[f], y[f]);
    wn(p, 'NQ_tokens', x.NQ_tokens, y.NQ_tokens, 0, 1e-12); wn(p, 'NQ_usd', x.NQ_usd, y.NQ_usd, R8, 1e-9);
    wn(p, 'first_funder', x.first_funder ? x.first_funder.address : null, y.first_funder || null); wn(p, 'first_funder_day', x.first_funder ? x.first_funder.day : null, y.first_funder_day || null);
    if (a.type !== 'confirmed') wn(p, 'hold_ok_so_far', x.hold ? x.hold.ok : null, y.hold_ok_so_far === undefined ? null : y.hold_ok_so_far);
  }
}
note(`watch entries A=${Object.keys(wa).length} B=${Object.keys(wb).length}; addresses compared=${nAddr}; mismatching fields=${JSON.stringify(wBad)}`);
eq('watch tokens', Object.keys(WA.by_token).sort(), WB.tokens.map(t => t.base).sort());


// ---------- record of comparator round 1 (2026-12-11): what differed at first, which builder deviated from the plan, what was changed ----------
const ROUND1 = {
  first_comparison: 'Identical from the start: integrity counts, self-issuers, SL>S days, input hashes, lookahead, U2/HB/FUN, T* and quarterly counts, signals and acc (after sorting), event lists, control picks, n/G_tok/G_mon, m_b, m_a, t, p, rates, BH k* and sets, null T_r and p_null, portfolio positions, CAGR and max DD, purity per event except dexBuyer, validity gate, PASS / NEW-confirmation / korysno / lenient / would-meet lists (all empty). No pass-through (2.5) or share decision differs between A and B (acc files are byte-identical), so no floating-point-order case had to be traced.',
  fixes: [
    { builder: 'A', item: 'purity dexBuyer (plan 10, "v1 audit definition")', was: 'counted every per-token hub as a DEX source, including hubs that are known exchanges, market makers, SINK or FWD addresses (dexBuyer majority in 637 of 678 P events, impossible together with fromEx90 majority in 639)', now: 'source class in the precedence of the v1 audit script (mint, exchange, dex, market maker, SINK, FWD, hub, other); dexBuyer = dex + hub classes; P: 33 of 678', effect: 'purity_A.json dexBuyer fields only (7125 event cells and the aggregates); no event, statistic, gate or list changed' },
    { builder: 'A', item: 'watchlist, family E pending on 2026-11-30 (plan 12, tradability of day+1 relaxed)', was: 'the price condition of E was treated as unknown on the watch day, so the latest underlying day of YB E_W30_S_M2_X0 and E_W60_S_M2_X0 was 2026-11-29', now: 'the close of 2026-11-30 is used on the watch day; latest underlying day 2026-11-30 as in B', effect: '2 pending watch entries' },
    { builder: 'A', item: 'null summary when some replicates have no events (v1 section 8)', was: 'median over the replicates that have events and 95th from >= 95 values', now: 'median and 95th reported only for 100 values, else null (as B); T_r, p_null, min, max unchanged', effect: '3 family-C variants with 1-2 real events (5 summary cells)' },
    { builder: 'B', item: 'watchlist NQ in USD (v1 section 11: "USD at c", c = close on day 20787)', was: 'NQ times the close of the underlying day', now: 'NQ times the close of 2026-11-30 (as A)', effect: '142 watch address cells' },
    { builder: 'B', item: 'strict-market reference: nodes not kept', was: 'median per-whale NQ null and source mix "unknown" for the 16 strict-market variants', now: 'confirmed strict-market nodes kept with the strict-market DEX/CEX family (GD/GC without the hub term)', effect: 'base rates and descriptive source-mix subsets of the 16 strict-market reference variants' },
    { builder: 'B', item: 'price-context label', was: '"flat_down" in the event lists', now: '"flat/down" as written in v1 section 4.2', effect: 'label only (8758 event rows)' },
    { builder: 'B', item: 'events csv header', was: 'day column named c', now: 'named d as in v1 section 12', effect: 'header only' },
    { builder: 'B', item: 'addresses removed by each strict rule (plan 7)', was: 'only distinct (token, address) pairs', now: 'distinct addresses added next to it (field removed_vs_LOOSE_distinct_addresses), equal to A', effect: 'one added descriptive field' }
  ],
  reruns: 'Both main stages rerun in full on 2026-12-11 (A 4022 s, B 1147 s); stage U and stage 0b not rerun (their outputs do not depend on the changed lines; A recomputes U2 in main: 0 mismatches). Outputs of the first runs are kept in exports/big/whale_accum2/out_before_cmp1/. After the rerun the CSV files of A are byte-identical to its first run; of B only the events csv header changed. PASS lists, BH, statistics, null T_r / p_null, portfolio and the validity gate are unchanged by the fixes in both builders.',
  plan_ambiguities_recorded: [
    'Label of the strict-market reference is not named in the plan: A writes STRICT / STRICT_W.., B writes SM / SM_W..; compared after mapping the label.',
    'Order of the variant blocks inside events / positions csv is not fixed by the plan; compared block by block.',
    'Number precision of the csv files is not fixed (v1 section 12 speaks of JSON): A writes 8 decimals, B full precision; equal after rounding to 8 decimals.',
    'Empty descriptive subsets: A writes them with n = 0, B omits them.',
    'NEW-confirmation: A lists "m_b > 0" and ">= 15 usable events" as two reasons, B as one; same conditions.',
    'v1 section 8 does not say how to report the null median / 95th when a replicate has no events; both now report null.',
    'v1 section 11 "USD at c" for watch addresses: read as the close of 2026-11-30 (the c of the same field list), not the close of the underlying day.',
    'Plan 7 "counts of addresses removed ... by each strict rule": read as distinct addresses; B also keeps distinct (token, address) pairs.',
    'B reports integrity all_ok = false only because of bornAddrMNeg = 10 (EUL 1, ZETA 9), a v1 check with no expected value in the v2 plan; A reports the same count 10.',
    'meta.ambiguities of events_A.json still describes dexBuyer hubs as HUB(y, t-1) "as MKT"; the class precedence added in round 1 is documented in the code comment and here.'
  ],
  optional_cross_check: 'analysis/whale_accum2/cross_check_inputs.json (GT, GC of 40 sampled addresses and first funders of the watch addresses against inputs/)'
};

// ---------- report ----------
let total = 0;
for (const [name, s] of Object.entries(sections)) {
  total += s.mismatches;
  console.log(`${s.mismatches ? 'DIFF' : 'OK  '}  ${name}: checks=${s.checks} mismatches=${s.mismatches}`);
  for (const n of s.notes) console.log(`        note: ${n}`);
  for (const e of s.examples) console.log(`        - ${e}`);
}
console.log(`\nTOTAL mismatches: ${total}`);
fs.writeFileSync(path.join(AN, 'compare_AB.json'), JSON.stringify({ plan: 'PREREGISTRATION_WHALE_ACCUM_2.md', compared_at: new Date().toISOString(), total_mismatches: total, agree: total === 0, round1: ROUND1, sections }, null, 1));
