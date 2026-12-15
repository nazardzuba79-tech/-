// Shared helpers for the Wyckoff data fetchers: S3 listing of data.binance.vision, polite downloads with retries,
// one-file zip reader, SHA-256 check against the archive's .CHECKSUM file, simple worker pool.
// Plain Node (v24), no npm packages.
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const crypto = require('crypto');
const S3 = 'https://s3-ap-northeast-1.amazonaws.com/data.binance.vision';
const DL = 'https://data.binance.vision';
const BIG = path.join(__dirname, '..', '..', 'exports', 'big', 'wyckoff');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function fetchRetry(url, kind = 'buf', tries = 7) {
  let last;
  for (let a = 0; a < tries; a++) {
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(60000) });
      if (r.status === 404) return null;
      if (r.status === 200) return kind === 'text' ? await r.text() : Buffer.from(await r.arrayBuffer());
      last = new Error(`HTTP ${r.status} ${url}`);
      if (r.status === 429 || r.status === 418 || r.status === 403) await sleep(15000 * (a + 1));
    } catch (e) { last = e; }
    await sleep(1000 * 2 ** a);
  }
  throw last || new Error('failed ' + url);
}

// List all keys (with sizes) under a prefix; with delim, list common prefixes instead.
async function s3List(prefix, delim) {
  const keys = []; const prefixes = []; let marker = '';
  for (;;) {
    const url = `${S3}?prefix=${encodeURIComponent(prefix)}${delim ? '&delimiter=' + encodeURIComponent(delim) : ''}${marker ? '&marker=' + encodeURIComponent(marker) : ''}`;
    const x = await fetchRetry(url, 'text'); if (x === null) throw new Error('listing 404 ' + prefix);
    for (const m of x.matchAll(/<Key>([^<]*)<\/Key>[\s\S]*?<Size>(\d+)<\/Size>/g)) keys.push({ key: m[1], size: +m[2] });
    for (const m of x.matchAll(/<CommonPrefixes><Prefix>([^<]*)<\/Prefix><\/CommonPrefixes>/g)) prefixes.push(m[1]);
    if (!/<IsTruncated>true<\/IsTruncated>/.test(x)) break;
    const nm = x.match(/<NextMarker>([^<]*)<\/NextMarker>/);
    marker = nm ? nm[1] : (keys.length ? keys[keys.length - 1].key : prefixes[prefixes.length - 1]);
  }
  return { keys, prefixes };
}

// minimal reader of a zip with one file (local header + deflate; handles data-descriptor zips via central directory)
function unzipOne(buf) {
  if (buf.readUInt32LE(0) !== 0x04034b50) throw new Error('not a zip');
  const method = buf.readUInt16LE(8), nlen = buf.readUInt16LE(26), xlen = buf.readUInt16LE(28);
  let csize = buf.readUInt32LE(18); const start = 30 + nlen + xlen;
  if (csize === 0) { const cd = buf.lastIndexOf(Buffer.from([0x50, 0x4b, 0x01, 0x02])); csize = buf.readUInt32LE(cd + 20); }
  const data = buf.subarray(start, start + csize);
  return (method === 8 ? zlib.inflateRawSync(data) : data).toString('utf8');
}

// Download a zip and (if the archive has one) its .CHECKSUM; returns {buf, checked, mismatch}
async function getZipChecked(key, hasChecksum) {
  for (let a = 0; a < 3; a++) {
    const buf = await fetchRetry(`${DL}/${key}`);
    if (buf === null) return { buf: null, checked: false, mismatch: false };
    if (!hasChecksum) return { buf, checked: false, mismatch: false };
    const ck = await fetchRetry(`${DL}/${key}.CHECKSUM`, 'text');
    if (ck === null) return { buf, checked: false, mismatch: false };
    const want = ck.trim().split(/\s+/)[0].toLowerCase();
    const got = crypto.createHash('sha256').update(buf).digest('hex');
    if (want === got) return { buf, checked: true, mismatch: false };
    if (a === 2) return { buf, checked: true, mismatch: true };
    await sleep(2000);
  }
}

async function pool(items, conc, fn) {
  let i = 0; const out = new Array(items.length);
  await Promise.all(Array.from({ length: conc }, async () => { while (i < items.length) { const k = i++; out[k] = await fn(items[k], k); } }));
  return out;
}

module.exports = { S3, DL, BIG, sleep, fetchRetry, s3List, unzipOne, getZipChecked, pool };
