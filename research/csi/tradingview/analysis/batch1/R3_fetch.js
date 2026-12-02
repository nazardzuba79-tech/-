// R3 data: perpetual listing dates, 1h klines and funding around every candidate new-listing event.
// Public Binance endpoints only (fapi.binance.com, data.binance.vision); no keys. Resumable cache in exports/big/batch1/R3/.
// Usage (from research/csi/tradingview): node analysis/batch1/R3_fetch.js
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const ROOT = path.join(__dirname, '..', '..');
const OUT = path.join(ROOT, 'exports', 'big', 'batch1', 'R3'); const PERP = path.join(OUT, 'perp'); const ZIP = path.join(OUT, 'zip');
fs.mkdirSync(PERP, { recursive: true }); fs.mkdirSync(ZIP, { recursive: true });
const DAY = 864e5, H1 = 36e5;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const S3 = 'https://s3-ap-northeast-1.amazonaws.com/data.binance.vision';
const VIS = 'https://data.binance.vision';
const C = require('./R3_common.js');

async function getJson(url) { // null on 400 (unknown symbol)
  for (let a = 0; a < 8; a++) {
    try { const r = await fetch(url); if (r.status === 200) return await r.json(); if (r.status === 400) return null; if (r.status === 429 || r.status === 418) { await sleep(65000); continue; } } catch (e) { /* retry */ }
    await sleep(2000 * (a + 1));
  }
  throw new Error('no answer: ' + url);
}
async function getText(url) { for (let a = 0; a < 6; a++) { try { const r = await fetch(url); if (r.status === 200) return await r.text(); if (r.status === 404) return null; } catch (e) { /* retry */ } await sleep(2000 * (a + 1)); } throw new Error('no answer: ' + url); }
async function s3List(prefix, delimiter = '/') { // returns { prefixes, keys }
  const prefixes = [], keys = []; let marker = '';
  for (;;) {
    const x = await getText(`${S3}?delimiter=${encodeURIComponent(delimiter)}&prefix=${encodeURIComponent(prefix)}&marker=${encodeURIComponent(marker)}`);
    for (const m of x.matchAll(/<CommonPrefixes><Prefix>([^<]*)<\/Prefix><\/CommonPrefixes>/g)) prefixes.push(m[1]);
    for (const m of x.matchAll(/<Key>([^<]*)<\/Key>/g)) keys.push(m[1]);
    const t = /<IsTruncated>true<\/IsTruncated>/.test(x); if (!t) break;
    const nm = /<NextMarker>([^<]*)<\/NextMarker>/.exec(x); marker = nm ? nm[1] : (keys[keys.length - 1] || prefixes[prefixes.length - 1]);
    await sleep(150);
  }
  return { prefixes, keys };
}
async function getZipText(url) {
  const f = path.join(ZIP, url.split('/').pop()); let b;
  if (fs.existsSync(f)) b = fs.readFileSync(f); else {
    for (let a = 0; a < 5 && !b; a++) { try { const r = await fetch(url); if (r.status === 404) { b = Buffer.alloc(0); break; } if (r.status === 200) b = Buffer.from(await r.arrayBuffer()); } catch (e) { /* retry */ } if (!b) await sleep(1500 * (a + 1)); }
    if (!b) throw new Error('failed ' + url); fs.writeFileSync(f, b); await sleep(100);
  }
  return b.length ? C.unzipOne(b) : null;
}

(async () => {
  // 1) universe lists (all symbols ever with an archive, incl. delisted)
  const uniFile = path.join(OUT, 'universe_lists.json'); let U;
  if (fs.existsSync(uniFile)) U = JSON.parse(fs.readFileSync(uniFile, 'utf8')); else {
    U = {};
    for (const [k, p] of [['um_monthly', 'data/futures/um/monthly/klines/'], ['um_daily', 'data/futures/um/daily/klines/'], ['spot_monthly', 'data/spot/monthly/klines/'], ['spot_daily', 'data/spot/daily/klines/']]) {
      U[k] = (await s3List(p)).prefixes.map((x) => x.slice(p.length).replace(/\/$/, '')); console.log(k, U[k].length);
    }
    fs.writeFileSync(uniFile, JSON.stringify(U));
  }
  const info = JSON.parse(fs.readFileSync(path.join(OUT, 'fapi_exchangeInfo.json'), 'utf8'));
  const universe = C.perpUniverse(U, info);
  const spot = C.loadSpot(ROOT);
  const cands = C.candidateEvents(spot);
  console.log('candidate spot pairs', cands.length, 'perp universe', universe.size);
  // 2) first daily bar of every matching perpetual symbol
  const firstFile = path.join(OUT, 'perp_first_bar.json'); const first = fs.existsSync(firstFile) ? JSON.parse(fs.readFileSync(firstFile, 'utf8')) : {};
  const need = new Set(); for (const e of cands) for (const s of C.perpCandidates(e.base, universe)) need.add(s);
  for (const s of [...need].sort()) {
    if (first[s] !== undefined) continue;
    let t = null, src = null;
    const j = await getJson(`https://fapi.binance.com/fapi/v1/klines?symbol=${encodeURIComponent(s)}&interval=1d&startTime=0&limit=1`); await sleep(250);
    if (j && j.length) { t = j[0][0]; src = 'fapi'; }
    // the archive may know an earlier first bar (or the only one, for a removed symbol)
    const L = (await s3List(`data/futures/um/monthly/klines/${s}/1d/`)).keys.filter((k) => k.endsWith('.zip')).sort(); await sleep(150);
    let tv = null;
    if (L.length) { const txt = await getZipText(`${VIS}/${L[0]}`); if (txt) for (const line of txt.split('\n')) { const r = line.split(','); if (/^\d/.test(r[0])) { tv = +r[0]; break; } } }
    else { const Ld = (await s3List(`data/futures/um/daily/klines/${s}/1d/`)).keys.filter((k) => k.endsWith('.zip')).sort(); await sleep(150); if (Ld.length) { const txt = await getZipText(`${VIS}/${Ld[0]}`); if (txt) for (const line of txt.split('\n')) { const r = line.split(','); if (/^\d/.test(r[0])) { tv = +r[0]; break; } } } }
    first[s] = { fapi: t, vision: tv, src };
    fs.writeFileSync(firstFile, JSON.stringify(first, null, 1));
    console.log('first bar', s, t && new Date(t).toISOString().slice(0, 10), tv && new Date(tv).toISOString().slice(0, 10));
  }
  // 3) windows: 1h klines and funding for every event that has an entry (computed by the shared selection code)
  const events = C.buildEvents(spot, universe, first);
  for (const ev of events) {
    if (ev.skip) continue;
    const f = path.join(PERP, `${ev.perp}_${ev.entryDay}.json`); if (fs.existsSync(f)) continue;
    const D = Date.parse(ev.entryDay + 'T00:00:00Z'); const from = D, to = D + 9 * DAY; // entry day .. exit day + 1
    let h1 = await getJson(`https://fapi.binance.com/fapi/v1/klines?symbol=${encodeURIComponent(ev.perp)}&interval=1h&startTime=${from}&endTime=${to - 1}&limit=1500`); await sleep(250);
    let src = 'fapi';
    if (!h1 || !h1.length) { // archive fallback
      src = 'vision'; h1 = [];
      const months = new Set(); for (let t = from; t < to; t += DAY) months.add(new Date(t).toISOString().slice(0, 7));
      for (const m of months) { const txt = await getZipText(`${VIS}/data/futures/um/monthly/klines/${ev.perp}/1h/${ev.perp}-1h-${m}.zip`); if (txt) for (const line of txt.split('\n')) { const r = line.split(','); if (/^\d/.test(r[0]) && +r[0] >= from && +r[0] < to) h1.push(r); } }
      if (!h1.length) for (let t = from; t < to; t += DAY) { const d = new Date(t).toISOString().slice(0, 10); const txt = await getZipText(`${VIS}/data/futures/um/daily/klines/${ev.perp}/1h/${ev.perp}-1h-${d}.zip`); if (txt) for (const line of txt.split('\n')) { const r = line.split(','); if (/^\d/.test(r[0])) h1.push(r); } }
    }
    const kl = h1.map((k) => [+k[0], +k[1], +k[2], +k[3], +k[4], +k[7]]).sort((a, b) => a[0] - b[0]);
    let fr = await getJson(`https://fapi.binance.com/fapi/v1/fundingRate?symbol=${encodeURIComponent(ev.perp)}&startTime=${from}&endTime=${to}&limit=1000`); await sleep(700);
    let fsrc = 'fapi'; let funding = fr && fr.length ? fr.map((x) => [x.fundingTime, +x.fundingRate]) : null;
    if (!funding) {
      fsrc = 'vision'; funding = [];
      const months = new Set(); for (let t = from; t < to; t += DAY) months.add(new Date(t).toISOString().slice(0, 7));
      for (const m of months) { const txt = await getZipText(`${VIS}/data/futures/um/monthly/fundingRate/${ev.perp}/${ev.perp}-fundingRate-${m}.zip`); if (txt) for (const line of txt.split('\n')) { const r = line.split(','); if (/^\d/.test(r[0]) && +r[0] >= from && +r[0] <= to) funding.push([+r[0], +r[2]]); } }
    }
    fs.writeFileSync(f, JSON.stringify({ perp: ev.perp, entryDay: ev.entryDay, src, fsrc, kl, funding }));
    console.log('window', ev.perp, ev.entryDay, src, kl.length, 'bars', fsrc, funding.length, 'funding');
  }
  console.log('done');
})().catch((e) => { console.error(e); process.exit(1); });
