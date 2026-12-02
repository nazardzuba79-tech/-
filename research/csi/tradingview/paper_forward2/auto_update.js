#!/usr/bin/env node
// Unattended daily run for Windows Task Scheduler (no window, no pause).
// 1. Runs paper_forward2.js, which recomputes the paper records F1, F2 (public Binance data) and F3 (public Bybit data)
//    and appends newly seen contracts to the registry seen_contracts.json.
// 2. If that succeeded and something changed, saves STATUS_UA.md, status.json and seen_contracts.json to git in one commit and pushes.
//    Never forces, never rewrites history. The frozen rule file, the plan, the rename list and the program are never touched.
// 3. Appends everything to auto_update.log next to this file (not tracked by git).
// Exit code: 0 = fine; 1 = the update failed (nothing saved); 2 = update fine, git step failed.
'use strict';
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const DIR = __dirname;
const LOG = path.join(DIR, 'auto_update.log');
const BRANCH = 'claude/intelligent-mendel-mlpslf';
// seen_contracts.json is committed on purpose: it is the memory of the record (contracts the exchange later removes,
// every perpetual seen for the relaunch exclusion, and a copy of each event's exchange data). Without it in git a lost
// or reset working copy would silently drop events from the record.
const SAVED = ['STATUS_UA.md', 'status.json', 'seen_contracts.json'];
const REQUIRED = ['frozen_rule.json', 'paper_forward2.js', 'renames.json', path.join('..', 'PREREGISTRATION_FORWARD_2.md')];
const stamp = () => new Date().toISOString().replace(/\.\d+Z$/, 'Z');
function log(text) { try { if (fs.existsSync(LOG) && fs.statSync(LOG).size > 2 * 1024 * 1024) fs.renameSync(LOG, LOG + '.old'); fs.appendFileSync(LOG, text.endsWith('\n') ? text : text + '\n', 'utf8'); } catch (e) { /* logging must never break the run */ } }
function exec(cmd, args, timeoutMs) {
  const r = spawnSync(cmd, args, { cwd: DIR, encoding: 'utf8', timeout: timeoutMs, windowsHide: true, env: { ...process.env, GIT_TERMINAL_PROMPT: '0', GCM_INTERACTIVE: 'never', GIT_ASKPASS: 'echo' } });
  const out = ((r.stdout || '') + (r.stderr || '')).trim();
  return { code: r.error ? -1 : r.status, out: r.error ? `${out}\n${r.error.message}`.trim() : out };
}
const git = (args, timeoutMs = 60000) => exec('git', args, timeoutMs);

function saveToGit() {
  const inside = git(['rev-parse', '--is-inside-work-tree']);
  if (inside.code !== 0 || inside.out.trim() !== 'true') return 'Ця папка не є копією репозиторію git. Стан оновлено, але в git не збережено.';
  const br = git(['rev-parse', '--abbrev-ref', 'HEAD']);
  if (br.code !== 0 || br.out.trim() !== BRANCH) return `Відкрита не та гілка (${br.out.trim()}), потрібна ${BRANCH}. Стан оновлено, але в git не збережено.`;
  // the plan, the frozen rule, the rename list and the program must already be in the last commit
  for (const f of REQUIRED) { const r = git(['ls-files', '--error-unmatch', f]); if (r.code !== 0) return `Файл ${f} ще не в git. Стан оновлено, але не збережено.`; const d = git(['status', '--porcelain', '--', f]); if (d.out.trim()) return `Файл ${f} змінено і не збережено в git. Стан оновлено, але не опубліковано.`; }
  // the registry is new on the first run, so it may be untracked: add it before asking for changes
  const ch = git(['status', '--porcelain', '--untracked-files=all', '--', ...SAVED]);
  if (ch.code !== 0) return 'Git не відповів на запит про зміни: ' + ch.out;
  if (!ch.out.trim()) return null; // nothing changed
  let hour = 'unknown'; try { hour = JSON.parse(fs.readFileSync(path.join(DIR, 'status.json'), 'utf8')).last_closed_hour; } catch (e) { /* keep unknown */ }
  const present = SAVED.filter((f) => fs.existsSync(path.join(DIR, f)));
  const add = git(['add', '--', ...present]); if (add.code !== 0) return 'Не вдалося підготувати файли: ' + add.out;
  const commit = git(['commit', '-m', `Paper forward 2 (F1, F2, F3): automatic status update (last closed hour ${hour})`, '--', ...present]); if (commit.code !== 0) return 'Не вдалося зберегти зміни: ' + commit.out;
  const pull = git(['pull', '--rebase', '--autostash', 'origin', BRANCH], 120000); if (pull.code !== 0) { git(['rebase', '--abort']); return 'Не вдалося отримати чужі зміни з GitHub (збережено лише на комп\'ютері): ' + pull.out; }
  const push = git(['push', 'origin', BRANCH], 120000); if (push.code !== 0) return 'Не вдалося надіслати на GitHub (збережено лише на комп\'ютері): ' + push.out;
  return null;
}

log(`\n=== ${stamp()} початок ===`);
const run = exec(process.execPath, [path.join(DIR, 'paper_forward2.js')], 10 * 60 * 1000);
if (run.code !== 0) { log(`Оновлення не вдалося (код ${run.code}): ${run.out.slice(-1500)}`); log(`=== ${stamp()} кінець, код 1 ===`); process.exit(1); }
let summary = ''; try { const s = JSON.parse(fs.readFileSync(path.join(DIR, 'status.json'), 'utf8')); summary = 'остання закрита година ' + s.last_closed_hour + ', днів від старту ' + s.days_since_start + ', F1 ' + s.F1.result_pct + '% (' + s.F1.positions_closed + ' позицій), F2 ' + s.F2.result_pct + '% (' + s.F2.events_closed + ' подій)' + (s.F3 ? ', F3 ' + s.F3.result_pct + '% (' + s.F3.events_closed + ' подій)' : ''); } catch (e) { summary = 'стан прочитати не вдалося'; }
log(`Оновлено: ${summary}.`);
const problem = saveToGit();
if (problem) { log(problem); log(`=== ${stamp()} кінець, код 2 ===`); process.exit(2); }
log('Збережено в git.');
log(`=== ${stamp()} кінець, код 0 ===`);
process.exit(0);
