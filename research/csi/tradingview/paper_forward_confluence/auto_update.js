#!/usr/bin/env node
// Unattended daily run for Windows Task Scheduler (no window, no pause) — plan PREREGISTRATION_FORWARD_CONFLUENCE.md 9.3.
// 1. Runs forward_confluence.js (public Binance data only; paper, no orders), which recomputes the whole record.
// 2. If that succeeded and something changed, commits ONLY STATUS_UA.md, status.json and trades_forward.csv with an ASCII
//    message, then pull --rebase --autostash and push. Never forces, never rewrites history.
//    Refuses to commit if the plan, frozen_rule.json or forward_confluence.js are not committed or have uncommitted changes,
//    or if the branch is not the one the files were committed on.
// 3. Appends everything to auto_update.log next to this file (not tracked by git).
// Exit code: 0 = fine; 1 = the run failed (nothing saved); 2 = run fine, git step failed.
'use strict';
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const DIR = __dirname;
const LOG = path.join(DIR, 'auto_update.log');
const BRANCH = 'claude/intelligent-mendel-mlpslf';
const SAVED = ['STATUS_UA.md', 'status.json', 'trades_forward.csv'];
const REQUIRED = ['frozen_rule.json', 'forward_confluence.js', path.join('..', 'PREREGISTRATION_FORWARD_CONFLUENCE.md')];
const stamp = () => new Date().toISOString().replace(/\.\d+Z$/, 'Z');
function log(text) { try { if (fs.existsSync(LOG) && fs.statSync(LOG).size > 2 * 1024 * 1024) fs.renameSync(LOG, LOG + '.old'); fs.appendFileSync(LOG, text.endsWith('\n') ? text : text + '\n', 'utf8'); } catch (e) { /* logging must never break the run */ } }
function exec(cmd, args, timeoutMs) {
  const r = spawnSync(cmd, args, { cwd: DIR, encoding: 'utf8', timeout: timeoutMs, windowsHide: true, maxBuffer: 64 * 1024 * 1024, env: { ...process.env, GIT_TERMINAL_PROMPT: '0', GCM_INTERACTIVE: 'never', GIT_ASKPASS: 'echo' } });
  const out = ((r.stdout || '') + (r.stderr || '')).trim();
  return { code: r.error ? -1 : r.status, out: r.error ? `${out}\n${r.error.message}`.trim() : out };
}
const git = (args, timeoutMs = 60000) => exec('git', args, timeoutMs);

function saveToGit() {
  const inside = git(['rev-parse', '--is-inside-work-tree']);
  if (inside.code !== 0 || inside.out.trim() !== 'true') return 'Ця папка не є копією репозиторію git. Стан оновлено, але в git не збережено.';
  const br = git(['rev-parse', '--abbrev-ref', 'HEAD']);
  if (br.code !== 0 || br.out.trim() !== BRANCH) return `Відкрита не та гілка (${br.out.trim()}), потрібна ${BRANCH}. Стан оновлено, але в git не збережено.`;
  // the plan, the frozen rule and the program must already be committed, without local changes
  for (const f of REQUIRED) {
    const r = git(['ls-files', '--error-unmatch', f]); if (r.code !== 0) return `Файл ${f} ще не в git. Стан оновлено, але не збережено.`;
    const d = git(['status', '--porcelain', '--', f]); if (d.out.trim()) return `Файл ${f} змінено і не збережено в git. Стан оновлено, але не опубліковано.`;
  }
  const ch = git(['status', '--porcelain', '--untracked-files=all', '--', ...SAVED]);
  if (ch.code !== 0) return 'Git не відповів на запит про зміни: ' + ch.out;
  if (!ch.out.trim()) return null; // nothing changed
  let hour = 'unknown'; try { hour = JSON.parse(fs.readFileSync(path.join(DIR, 'status.json'), 'utf8')).last_closed_hour; } catch (e) { /* keep unknown */ }
  const present = SAVED.filter((f) => fs.existsSync(path.join(DIR, f)));
  const add = git(['add', '--', ...present]); if (add.code !== 0) return 'Не вдалося підготувати файли: ' + add.out;
  const commit = git(['commit', '-m', `Paper forward confluence S_T7R3_X4: automatic status update (last closed hour ${hour})`, '--', ...present]); if (commit.code !== 0) return 'Не вдалося зберегти зміни: ' + commit.out;
  const pull = git(['pull', '--rebase', '--autostash', 'origin', BRANCH], 120000); if (pull.code !== 0) { git(['rebase', '--abort']); return 'Не вдалося отримати чужі зміни з GitHub (збережено лише на комп\'ютері): ' + pull.out; }
  const push = git(['push', 'origin', BRANCH], 120000); if (push.code !== 0) return 'Не вдалося надіслати на GitHub (збережено лише на комп\'ютері): ' + push.out;
  return null;
}

log(`\n=== ${stamp()} початок ===`);
const run = exec(process.execPath, [path.join(DIR, 'forward_confluence.js')], 60 * 60 * 1000);
if (run.code !== 0) { log(`Оновлення не вдалося (код ${run.code}): ${run.out.slice(-1500)}`); log(`=== ${stamp()} кінець, код 1 ===`); process.exit(1); }
let summary = '';
try { const s = JSON.parse(fs.readFileSync(path.join(DIR, 'status.json'), 'utf8')); summary = `остання закрита година ${s.last_closed_hour}, дані повні для ${s.data.settled_through_last_hour} з ${s.data.live_universe_symbols} монет, угод на нових днях ${s.interim.forward_trades_total} (дораховано ${s.interim.n}), вердикт: ${s.verdict}, час роботи ${s.runtime_sec} с`; } catch (e) { summary = 'стан прочитати не вдалося'; }
log(`Оновлено: ${summary}.`);
const problem = saveToGit();
if (problem) { log(problem); log(`=== ${stamp()} кінець, код 2 ===`); process.exit(2); }
log('Збережено в git.');
log(`=== ${stamp()} кінець, код 0 ===`);
process.exit(0);
