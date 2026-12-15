// Repaint check: compare two snapshots of the same indicators taken on different days.
// Only days closed in BOTH snapshots are compared. A value that changed on an old day means the
// indicator rewrites history (repaints); a mark that appeared or disappeared on an old day likewise.
// Usage: node snapshot_compare.js <older.csv> <newer.csv> <last common closed day YYYY-MM-DD> <out.json>
const fs = require('fs');
const [aPath, bPath, lastDay, outPath] = process.argv.slice(2);
const parseHeader = (l) => { const o = []; let c = '', q = false; for (const ch of l) { if (ch === '"') { q = !q; continue; } if (ch === ',' && !q) { o.push(c); c = ''; continue; } c += ch; } o.push(c); return o; };
function load(p) { const L = fs.readFileSync(p, 'utf8').trim().split('\n'); const H = parseHeader(L[0]); const rows = new Map(); for (const l of L.slice(1)) { const r = l.split(','); rows.set(r[0], r); } const seen = {}; const keys = H.map((h) => { seen[h] = (seen[h] || 0) + 1; return h + ' #' + seen[h]; }); return { H, keys, rows }; }
const A = load(aPath), B = load(bPath);
const days = [...A.rows.keys()].filter((d) => d <= lastDay && B.rows.has(d)).sort();
const out = { older: aPath, newer: bPath, last_common_closed_day: lastDay, days_compared: days.length, price_columns: {}, columns: [], only_in_older: [], only_in_newer: [] };
const bIdx = new Map(B.keys.map((k, j) => [k, j]));
const isMark = (h) => /\[(shapes|alertcondition|bg_colorer|colorer)\]$/.test(h);
A.keys.forEach((k, j) => {
  if (j === 0) return; const jb = bIdx.get(k); if (jb === undefined) { out.only_in_older.push(k); return; }
  let cmp = 0, diff = 0, appeared = 0, disappeared = 0, maxRel = 0; const examples = [];
  for (const d of days) {
    const x = A.rows.get(d)[j] ?? '', y = B.rows.get(d)[jb] ?? ''; if (x === '' && y === '') continue; cmp++;
    if (x === '' || y === '') { diff++; if (x === '') appeared++; else disappeared++; if (examples.length < 6) examples.push(`${d}: ${x === '' ? 'порожньо' : x} -> ${y === '' ? 'порожньо' : y}`); continue; }
    const nx = +x, ny = +y; if (nx === ny) continue; const rel = Math.abs(nx - ny) / Math.max(Math.abs(nx), Math.abs(ny), 1e-12);
    if (rel > 1e-9) { diff++; maxRel = Math.max(maxRel, rel); if (isMark(A.H[j])) { if (nx === 0 && ny !== 0) appeared++; if (nx !== 0 && ny === 0) disappeared++; } if (examples.length < 6) examples.push(`${d}: ${x} -> ${y}`); }
  }
  const rec = { column: k, cells_compared: cmp, cells_changed: diff, marks_appeared_on_old_days: appeared, marks_disappeared_on_old_days: disappeared, max_relative_change: +maxRel.toExponential(2), examples };
  if (j <= 5) out.price_columns[k] = rec; else out.columns.push(rec);
});
B.keys.forEach((k) => { if (!A.keys.includes(k)) out.only_in_newer.push(k); });
const byInd = {};
for (const c of out.columns) { const ind = c.column.split(' | ')[0]; const o = (byInd[ind] = byInd[ind] || { columns: 0, columns_changed: 0, cells_compared: 0, cells_changed: 0, appeared: 0, disappeared: 0 }); o.columns++; if (c.cells_changed) o.columns_changed++; o.cells_compared += c.cells_compared; o.cells_changed += c.cells_changed; o.appeared += c.marks_appeared_on_old_days; o.disappeared += c.marks_disappeared_on_old_days; }
out.by_indicator = byInd;
fs.writeFileSync(outPath, JSON.stringify(out, null, 1) + '\n');
console.log('days compared', days.length, days[0], '..', days[days.length - 1]);
console.log('price columns changed:', Object.values(out.price_columns).map((c) => c.column.split(' #')[0] + '=' + c.cells_changed).join(' '));
for (const [k, v] of Object.entries(byInd)) console.log(k.padEnd(28), 'columns', v.columns, 'changed', v.columns_changed, '| cells', v.cells_compared, 'changed', v.cells_changed, '| appeared', v.appeared, 'disappeared', v.disappeared);
for (const c of out.columns.filter((c) => c.cells_changed)) console.log('  CHANGED', c.column.slice(0, 60).padEnd(60), c.cells_changed, 'of', c.cells_compared, 'maxRel', c.max_relative_change, '|', c.examples.slice(0, 3).join(' ; '));
console.log('only in older:', out.only_in_older.length, '| only in newer:', out.only_in_newer.length);
