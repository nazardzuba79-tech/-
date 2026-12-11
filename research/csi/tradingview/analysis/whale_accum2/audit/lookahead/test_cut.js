// verify hook truncation of a log file against a plain linear filter
process.env.LA_CUT = '20269'; process.env.LA_MIRROR = 'C:/Users/nazar/AppData/Local/Temp/claude/s/811915452331/scratchpad/la/mirror_test';
const zlib0 = require('zlib'); const g0 = zlib0.gunzipSync; const fs0 = require('fs'); const r0 = fs0.readFileSync;
require('./hook.js');
const fs = require('fs'), zlib = require('zlib');
for (const f of ['ACH__0xed04915c23f00a313a544955524eb7dbd823143d', 'A2Z__0x08dcb9b5989fb09ef80e85567ec1f49577a70d29']) {
  const p = 'C:/Users/nazar/VOLTEX-CSI/research/csi/tradingview/exports/big/whale_accum/logs/' + f + '.csv.gz';
  const cut = zlib.gunzipSync(fs.readFileSync(p)); const full = g0.call(zlib0, r0.call(fs0, p));
  const lines = full.toString('latin1').split('\n'); const keep = [lines[0]]; for (let i = 1; i < lines.length; i++) { if (!lines[i]) continue; if (Math.floor(Number(lines[i].split(',')[1]) / 86400) <= 20269) keep.push(lines[i]); }
  const ref = keep.join('\n') + '\n'; console.log(f.slice(0, 5), 'full', full.length, 'cut', cut.length, 'equal', cut.toString('latin1') === ref, 'lines', keep.length - 1);
}
const pp = 'C:/Users/nazar/VOLTEX-CSI/research/csi/tradingview/exports/big/alt_base/spot1d/ACHUSDT.csv.gz'; const c = zlib.gunzipSync(fs.readFileSync(pp)).toString().trim().split('\n'); console.log(c[0]); console.log(c.length, c[c.length - 1], new Date(Number(c[c.length - 1].split(',')[0])).toISOString());
const u = JSON.parse(fs.readFileSync('C:/Users/nazar/VOLTEX-CSI/research/csi/tradingview/exports/big/whale_accum/universe.json', 'utf8')); const u0 = JSON.parse(r0.call(fs0, 'C:/Users/nazar/VOLTEX-CSI/research/csi/tradingview/exports/big/whale_accum/universe.json', 'utf8'));
let ch = 0; for (let i = 0; i < u.tokens.length; i++) if (u.tokens[i].chain_check && u.tokens[i].chain_check.totalSupplyRaw !== u0.tokens[i].chain_check.totalSupplyRaw) ch++; console.log('universe supply changed', ch);
try { fs.writeFileSync('C:/Users/nazar/VOLTEX-CSI/research/csi/tradingview/analysis/whale_accum2/__hooktest.txt', 'x'); console.log('redirect ok', fs0.existsSync('C:/Users/nazar/VOLTEX-CSI/research/csi/tradingview/analysis/whale_accum2/__hooktest.txt')); } catch (e) { console.log('ERR', e.message); }
try { fs.writeFileSync('C:/Users/nazar/outside.txt', 'x'); console.log('BAD: wrote outside'); } catch (e) { console.log('outside write refused ok'); }
