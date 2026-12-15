#!/usr/bin/env node
// Watches the public Tenderly gateway's daily egress counter (response headers of a tiny eth_blockNumber call) while
// analysis/whale_accum/fetch_logs.js runs. When less than --min-mb remains, it stops the fetch process (state is saved
// after every request; the next run truncates partial tails), so the fetch can be restarted without Tenderly.
// Public keyless endpoint, information only. Usage: node tenderly_watch.js [--min-mb=40] [--every-s=60]
'use strict';
const { execSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const arg = (k, d) => { const a = process.argv.find((x) => x.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3) : d; };
const MIN = +arg('min-mb', 40) * 1e6, EVERY = +arg('every-s', 60) * 1000;
const LOG = path.resolve(__dirname, '..', '..', 'exports', 'big', 'whale_accum2', 'tenderly_watch.log');
const log = (s) => { const l = `${new Date().toISOString()} ${s}`; console.log(l); fs.appendFileSync(LOG, l + '\n'); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
function fetchPids() {
  const out = execSync('powershell -NoProfile -Command "Get-CimInstance Win32_Process -Filter \\"Name=\'node.exe\'\\" | Where-Object { $_.CommandLine -like \'*fetch_logs.js*\' } | ForEach-Object { $_.ProcessId }"').toString();
  return out.split(/\s+/).filter(Boolean).map(Number);
}
(async () => {
  for (;;) {
    let rem = null;
    try {
      const r = await fetch('https://gateway.tenderly.co/public/mainnet', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"jsonrpc":"2.0","id":1,"method":"eth_blockNumber","params":[]}', signal: AbortSignal.timeout(20000) });
      await r.text(); rem = r.headers.get('x-tdly-egress-remaining'); rem = rem == null ? null : +rem;
    } catch (e) { log('probe error ' + e.message); }
    const pids = fetchPids();
    log(`egress remaining ${rem == null ? '?' : (rem / 1e6).toFixed(0) + ' MB'}; fetch pids ${pids.join(',') || 'none'}`);
    if (!pids.length) { log('no fetch process, exiting'); return; }
    if (rem != null && rem < MIN) {
      for (const p of pids) { try { process.kill(p); log('stopped fetch pid ' + p); } catch (e) { log('kill failed ' + p + ' ' + e.message); } }
      return;
    }
    await sleep(EVERY);
  }
})();
