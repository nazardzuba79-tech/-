#!/usr/bin/env node
// History check (plan 9.2 step 1): runs the engine in self-check mode on the Wyckoff history only (no network) and
// compares its trades with the 4,825 S_T7R3_X4 rows of analysis/wyckoff/trades_A_top.csv.gz. Exit code 0 = identical.
'use strict';
const { spawnSync } = require('node:child_process');
const path = require('node:path');
const r = spawnSync(process.execPath, [path.join(__dirname, 'forward_confluence.js'), '--selfcheck'], { stdio: 'inherit', windowsHide: true });
process.exit(r.status === null ? 1 : r.status);
