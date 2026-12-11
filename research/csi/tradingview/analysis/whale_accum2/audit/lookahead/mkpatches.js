const fs = require('fs'); const base = fs.readFileSync(__dirname + '/patch_B_base.js', 'utf8');
const leaks = {
  hub: { name: 'LEAK per-token hub status uses the whole window', find: "if (hubFrom[x] <= d) { sc[dd] = SEC.HUB; continue; }", replace: "if (hubFrom[x] < INF) { sc[dd] = SEC.HUB; continue; }" },
  ghub: { name: 'LEAK cross-token GHUB status uses the whole window', find: "if (gh[gid] <= d) { sc[dd] = SEC.GHUB; continue; }", replace: "if (gh[gid] < INF) { sc[dd] = SEC.GHUB; continue; }" },
  pt: { name: 'LEAK pass-through uses final exchange outflow', find: "if (IN > 0n && 2n * OXa[i] >= IN) { sc[dd] = SEC.PTY; continue; }", replace: "if (IN > 0n && 2n * OXa[OXa.length - 1] >= IN) { sc[dd] = SEC.PTY; continue; }" },
  hold: { name: 'LEAK hold confirmation looks 45 days ahead, signal still at d+30', find: "const cEnd = Math.min(cc, DAYN); const ix = idxOf[k];", replace: "const cEnd = Math.min(cc + 15, DAYN); const ix = idxOf[k];" },
  link: { name: 'LEAK owner links (L1/L2) use links that appear after c', find: "let e = link12Day(g[Uk[ka]], g[Uk[kb]]) <= cLink;", replace: "let e = link12Day(g[Uk[ka]], g[Uk[kb]]) < INF;" },
};
for (const [k, p] of Object.entries(leaks)) fs.writeFileSync(__dirname + `/patch_B_leak_${k}.js`, base.replace('module.exports = [', 'module.exports = [\n  ' + JSON.stringify({ file: 'wb_B.js', ...p }) + ','));
