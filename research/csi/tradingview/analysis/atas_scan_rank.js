// Reads the raw scanner output (atas_scan_raw_4h.txt / atas_scan_raw_1h.txt) and prints the ranking of series.
// Usage: node atas_scan_rank.js 4h|1h [json]
const fs = require('fs');
const path = require('path');
const tf = process.argv[2] || '4h';
const lines = fs.readFileSync(path.join(__dirname, `atas_scan_raw_${tf}.txt`), 'utf8').split(/\r?\n/);
const rows = []; const noSeries = []; const errors = [];
for (const ln of lines) {
  if (!ln || ln.startsWith('#')) continue;
  if (ln.startsWith('NOSERIES ')) { noSeries.push(...ln.slice(9).trim().split(/\s+/)); continue; }
  if (ln.startsWith('ERROR ')) { errors.push(ln.slice(6)); continue; }
  let s = ln; let look = false;
  if (s.startsWith('LOOKAHEAD ')) { look = true; s = s.slice(10); }
  const p = s.trim().split(/\s+/);
  if (p.length !== 4) continue;
  const h = p.slice(1).map((x) => { const m = x.match(/^(-?[\d.]+)\/([+-]{4})\/(-?[\d.]+)(\*?)$/); return { ic: +m[1], q: m[2], ho: +m[3], ok: m[4] === '*' }; });
  rows.push({ name: p[0], cls: p[0].split('.')[0], look, h });
}
const classes = new Set(rows.map((r) => r.cls));
const out = { tf, series: rows.length, classesWithSeries: classes.size, noSeries: [...new Set(noSeries)], errors, horizons: [] };
for (let k = 0; k < 3; k++) {
  const real = rows.filter((r) => !r.look && !(r.h[k].ic === 0 && r.h[k].ho === 0));
  const inf = real.filter((r) => r.h[k].ok).sort((a, b) => Math.abs(b.h[k].ic) - Math.abs(a.h[k].ic));
  const keep = inf.filter((r) => Math.sign(r.h[k].ho) === Math.sign(r.h[k].ic) && Math.abs(r.h[k].ho) >= 0.02);
  out.horizons.push({
    k, informative: inf.length, informativeClasses: new Set(inf.map((r) => r.cls)).size,
    negative: inf.filter((r) => r.h[k].ic < 0).length, holdSignAnd002: keep.length,
    list: inf.map((r) => `${r.name} ${r.h[k].ic.toFixed(3)} (${r.h[k].ho.toFixed(3)})`),
  });
}
if (process.argv[3] === 'json') console.log(JSON.stringify(out, null, 1));
else {
  console.log(`${tf}: series ${out.series}, classes with series ${out.classesWithSeries}, no series ${out.noSeries.length}`);
  for (const h of out.horizons) console.log(`H#${h.k}: informative ${h.informative} series in ${h.informativeClasses} classes, negative sign ${h.negative}, hold sign and |IC|>=0.02 on holdout: ${h.holdSignAnd002}\n  ${h.list.join('; ')}`);
}
