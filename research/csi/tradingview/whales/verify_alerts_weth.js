#!/usr/bin/env node
// Verifier: were the bootstrap native-ETH W1 alerts plain WETH wrap/unwrap? WETH9 emits Deposit/Withdrawal, not
// Transfer, so a wrap moves native ETH with no Transfer log. Reads native + WETH balances of the entity's Ethereum
// wallets at 00:00 UTC of the alert day and the next day (public RPC, read-only).
'use strict';
const W = require('./watch.js');
const WETH = '0xc02aaa39b223fe8d0a0e5c4f27ead9083c756cc2';
const cases = [['Galaxy Digital', '2026-11-04'], ['Jump Trading', '2026-11-21'], ['Jump Trading', '2026-11-24'], ['World Liberty Financial', '2026-11-27'], ['Ethereum Foundation', '2026-11-09']];
(async () => {
  const { wallets } = W.loadWallets(() => {});
  const chain = W.CHAINS.ethereum;
  const latest = parseInt(await W.rpc(chain, 'eth_blockNumber', []), 16) - chain.confirmations; const latestTs = await W.blockTs(chain, latest);
  for (const [ent, day] of cases) {
    const ws = wallets.filter((w) => w.entity === ent && w.chain === 'ethereum');
    const t0 = Date.parse(day + 'T00:00:00Z') / 1000; const b0 = await W.blockAtTime(chain, t0, latest, latestTs); const b1 = await W.blockAtTime(chain, t0 + 86400, latest, latestTs);
    let dn = 0, dw = 0;
    for (const w of ws) {
      const bal = async (b) => [BigInt(await W.rpc(chain, 'eth_getBalance', [w.address, W.hex(b - 1)])), BigInt(await W.rpc(chain, 'eth_call', [{ to: WETH, data: '0x70a08231' + w.address.slice(2).padStart(64, '0') }, W.hex(b - 1)]))];
      try { const [n0, w0] = await bal(b0); const [n1, w1] = await bal(b1); dn += W.formatUnits(n1 - n0, 18); dw += W.formatUnits(w1 - w0, 18); } catch (e) { console.log(`${ent} ${w.address}: read failed (${e.message.slice(0, 80)})`); }
    }
    console.log(`${day} ${ent.padEnd(24)} wallets ${ws.length}: native ETH change ${dn.toFixed(1)}, WETH change ${dw.toFixed(1)}, sum ${(dn + dw).toFixed(1)}`);
  }
})().catch((e) => { console.error(e.message); process.exit(1); });
