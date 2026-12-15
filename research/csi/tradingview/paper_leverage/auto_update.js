#!/usr/bin/env node
// Unattended daily run for Windows Task Scheduler (no window, no pause).
// 1. Runs paper_leverage.js, which recomputes the paper status of the leverage accounts (X1, X5_M10, X10_M5) from public bars.
// 2. If that succeeded and the status changed, saves STATUS_UA.md and status.json to git in one commit and pushes.
//    Never forces, never rewrites history. The frozen rule file and the programs are never touched.
// 3. Appends everything to auto_update.log next to this file (not tracked by git).
// Exit code: 0 = fine; 1 = the update failed (nothing saved); 2 = update fine, git step failed.
'use strict';
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const DIR = __dirname;
const LOG = path.join(DIR, 'auto_update.log');
const BRANCH = 'claude/intelligent-mendel-mlpslf';
const SAVED = ['STATUS_UA.md', 'status.json'];
const REQUIRED = ['frozen_rule.json', 'paper_leverage.js', path.join('..', 'PREREGISTRATION_LEVERAGE.md')];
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
  // the plan, the frozen rule and the program must already be in the last commit
  for (const f of REQUIRED) { const r = git(['ls-files', '--error-unmatch', f]); if (r.code !== 0) return `Файл ${f} ще не в git. Стан оновлено, але не збережено.`; const d = git(['status', '--porcelain', '--', f]); if (d.out.trim()) return `Файл ${f} змінено і не збережено в git. Стан оновлено, але не опубліковано.`; }
  const ch = git(['status', '--porcelain', '--', ...SAVED]);
  if (ch.code !== 0) return 'Git не відповів на запит про зміни: ' + ch.out;
  if (!ch.out.trim()) return null; // nothing changed
  let day = 'unknown'; try { day = JSON.parse(fs.readFileSync(path.join(DIR, 'status.json'), 'utf8')).last_closed_4h_bar; } catch (e) { /* keep unknown */ }
  const add = git(['add', '--', ...SAVED]); if (add.code !== 0) return 'Не вдалося підготувати файли: ' + add.out;
  const commit = git(['commit', '-m', `Paper leverage: automatic status update (last closed 4h bar ${day})`, '--', ...SAVED]); if (commit.code !== 0) return 'Не вдалося зберегти зміни: ' + commit.out;
  const pull = git(['pull', '--rebase', '--autostash', 'origin', BRANCH], 120000); if (pull.code !== 0) { git(['rebase', '--abort']); return 'Не вдалося отримати чужі зміни з GitHub (збережено лише на комп\'ютері): ' + pull.out; }
  const push = git(['push', 'origin', BRANCH], 120000); if (push.code !== 0) return 'Не вдалося надіслати на GitHub (збережено лише на комп\'ютері): ' + push.out;
  return null;
}

log(`\n=== ${stamp()} початок ===`);
const run = exec(process.execPath, [path.join(DIR, 'paper_leverage.js')], 5 * 60 * 1000);
if (run.code !== 0) { log(`Оновлення не вдалося (код ${run.code}): ${run.out.slice(-1500)}`); log(`=== ${stamp()} кінець, код 1 ===`); process.exit(1); }
let summary = ''; try { const s = JSON.parse(fs.readFileSync(path.join(DIR, 'status.json'), 'utf8')); summary = 'останній закритий бар 4 годин ' + s.last_closed_4h_bar + ', днів від старту ' + s.days_since_start + ', Х5 ' + s.accounts.X5_M10.result_pct + '%, Х10 ' + s.accounts.X10_M5.result_pct + '%'; } catch (e) { summary = 'стан прочитати не вдалося'; }
log(`Оновлено: ${summary}.`);
const problem = saveToGit();
if (problem) { log(problem); log(`=== ${stamp()} кінець, код 2 ===`); process.exit(2); }
log('Збережено в git.');
log(`=== ${stamp()} кінець, код 0 ===`);
process.exit(0);
