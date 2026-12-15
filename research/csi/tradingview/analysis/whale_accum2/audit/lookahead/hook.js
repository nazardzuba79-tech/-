'use strict';
// Look-ahead perturbation preload hook (auditor). Usage: node -r hook.js <builder> ...   with env:
//   LA_CUT    = last kept UTC day index K (log rows with day > K and price rows with day > K are removed). empty = no truncation
//   LA_MIRROR = directory that receives every write the builder makes under the repo (nothing is written to the repo)
//   LA_PATCH  = optional JSON file [{file:"wb_B.js", find:"...", replace:"...", count:1}] applied to the builder source in memory
// Static label files are left untouched (label look-ahead is accepted by the plan, sections 2.1 / 2.5).
const fs = require('fs'), path = require('path'), zlib = require('zlib'), Module = require('module');
const ROOT = 'C:\\Users\\nazar\\VOLTEX-CSI\\research\\csi\\tradingview';
const SCR = 'C:\\Users\\nazar\\AppData\\Local\\Temp\\claude\\s\\811915452331\\scratchpad';
const CUT = process.env.LA_CUT ? Number(process.env.LA_CUT) : null;
const MIRROR = path.resolve(process.env.LA_MIRROR || '');
if (!process.env.LA_MIRROR || !MIRROR.toLowerCase().startsWith(SCR.toLowerCase())) throw new Error('LA_MIRROR must be inside the scratchpad');
const PRE = CUT ? JSON.parse(fs.readFileSync(path.join(__dirname, 'precut.json'), 'utf8')) : null;
const norm = (p) => path.resolve(String(p));
const under = (p, root) => { const a = p.toLowerCase(), b = root.toLowerCase(); return a === b || a.startsWith(b + path.sep); };
const mapW = (p) => { const a = norm(p); if (under(a, SCR)) return a; if (under(a, ROOT)) return path.join(MIRROR, path.relative(ROOT, a)); throw new Error('hook: write outside repo/scratch refused: ' + a); };
const mapR = (p) => { if (typeof p !== 'string') return p; const a = norm(p); if (under(a, ROOT)) { const m = path.join(MIRROR, path.relative(ROOT, a)); if (o.existsSync(m)) return m; } return p; };
const o = { readFileSync: fs.readFileSync, writeFileSync: fs.writeFileSync, appendFileSync: fs.appendFileSync, createWriteStream: fs.createWriteStream, mkdirSync: fs.mkdirSync, existsSync: fs.existsSync, gunzipSync: zlib.gunzipSync };
const tag = new WeakMap(); const stats = { logs: 0, logBytesCut: 0, prices: 0, priceRowsCut: 0, priceKeptFirstRowOnly: 0, universePatched: 0, redirectedWrites: 0, mirrorReads: 0 };
const ensureDir = (f) => o.mkdirSync(path.dirname(f), { recursive: true });
fs.writeFileSync = function (p, ...r) { const m = mapW(p); if (m !== norm(p)) stats.redirectedWrites++; ensureDir(m); return o.writeFileSync.call(fs, m, ...r); };
fs.appendFileSync = function (p, ...r) { const m = mapW(p); ensureDir(m); return o.appendFileSync.call(fs, m, ...r); };
fs.createWriteStream = function (p, ...r) { const m = mapW(p); ensureDir(m); return o.createWriteStream.call(fs, m, ...r); };
fs.mkdirSync = function (p, ...r) { return o.mkdirSync.call(fs, mapW(p), ...r); };
for (const k of ['writeFile', 'appendFile', 'rmSync', 'unlinkSync', 'renameSync', 'copyFileSync', 'rm', 'unlink', 'rename', 'truncateSync']) { const f = fs[k]; fs[k] = function () { throw new Error('hook: fs.' + k + ' is blocked'); }; }
fs.readFileSync = function (p, opts) {
  if (typeof p !== 'string') return o.readFileSync.call(fs, p, opts);
  const q = mapR(p); if (q !== p) stats.mirrorReads++;
  const a = norm(p).toLowerCase().replace(/\\/g, '/');
  if (CUT && /\/whale_accum\/universe\.json$/.test(a)) {
    const j = JSON.parse(o.readFileSync.call(fs, q, 'utf8'));
    for (const t of j.tokens) { const pc = PRE.tokens[t.base]; if (!pc || pc.born || !t.chain_check) continue; const sum = pc.selfMode ? pc.self[CUT] : pc.zero[CUT]; t.chain_check.totalSupplyRaw = (BigInt(t.chain_check.totalSupplyRaw) - BigInt(sum)).toString(); stats.universePatched++; }
    const b = Buffer.from(JSON.stringify(j)); return typeof opts === 'string' || (opts && opts.encoding) ? b.toString(typeof opts === 'string' ? opts : opts.encoding) : b;
  }
  const r = o.readFileSync.call(fs, q, opts);
  if (CUT && Buffer.isBuffer(r)) { if (/\/whale_accum\/logs\/[^/]+\.csv\.gz$/.test(a)) tag.set(r, 'log'); else if (/\/alt_base\/(spot1d|perp1d)\/[^/]+\.csv\.gz$/.test(a)) tag.set(r, 'price'); }
  return r;
};
function cutLog(buf) { // rows ascending by ts (2nd field); keep rows with floor(ts/86400) <= CUT
  const lim = (CUT + 1) * 86400; const len = buf.length; const hdr = buf.indexOf(10) + 1;
  const tsAt = (p) => { const c1 = buf.indexOf(44, p), c2 = buf.indexOf(44, c1 + 1); let ts = 0; for (let i = c1 + 1; i < c2; i++) ts = ts * 10 + (buf[i] - 48); return ts; };
  const next = (p) => { const e = buf.indexOf(10, p); return e < 0 ? len : e + 1; };
  let lo = hdr, hi = len; // find first line start with ts >= lim
  while (lo < hi) { let mid = (lo + hi) >>> 1; let ls = mid <= hdr ? hdr : next(mid - 1); if (ls >= hi) { // no line start in [mid,hi): scan linearly from lo
      let p = lo; while (p < hi && tsAt(p) < lim) p = next(p); lo = hi = p; break; }
    if (tsAt(ls) < lim) lo = next(ls); else hi = ls; }
  stats.logs++; stats.logBytesCut += len - lo; return buf.subarray(0, lo);
}
function cutPrice(buf) {
  const lines = buf.toString('utf8').split('\n'); const h = lines[0].trim().split(','); const im = h.indexOf('ms'); if (im < 0) throw new Error('hook: price header');
  const lim = (CUT + 1) * 86400000; const out = [lines[0]]; let kept = 0, cutN = 0, firstData = null;
  for (let i = 1; i < lines.length; i++) { const l = lines[i]; if (!l.trim()) continue; if (firstData === null) firstData = l; if (Number(l.split(',')[im]) < lim) { out.push(l); kept++; } else cutN++; }
  if (!kept && firstData !== null) { out.push(firstData); stats.priceKeptFirstRowOnly++; } // builders drop the first raw row of every run, so this row is never used
  stats.prices++; stats.priceRowsCut += cutN; return Buffer.from(out.join('\n') + '\n');
}
zlib.gunzipSync = function (b, ...r) { const res = o.gunzipSync.call(zlib, b, ...r); const k = Buffer.isBuffer(b) ? tag.get(b) : undefined; if (k === 'log') return cutLog(res); if (k === 'price') return cutPrice(res); return res; };
if (process.env.LA_PATCH) {
  const patches = require(process.env.LA_PATCH);
  const comp = Module.prototype._compile;
  Module.prototype._compile = function (content, filename) {
    for (const P of patches) if (path.basename(filename) === P.file && under(norm(filename), ROOT)) { const parts = content.split(P.find); if (parts.length - 1 !== (P.count || 1)) throw new Error('hook: patch "' + P.find.slice(0, 60) + '" matched ' + (parts.length - 1) + ' times'); content = parts.join(P.replace); process.stderr.write('[hook] patched ' + P.file + ': ' + (P.name || P.find.slice(0, 50)) + '\n'); }
    return comp.call(this, content, filename);
  };
}
process.on('exit', () => { try { o.mkdirSync.call(fs, MIRROR, { recursive: true }); o.writeFileSync.call(fs, path.join(MIRROR, 'hook_stats_' + process.pid + '.json'), JSON.stringify({ CUT, argv: process.argv.slice(1), stats })); } catch (e) { /* ignore */ } });
