#!/usr/bin/env node
// Unattended run for Windows Task Scheduler (no window, no pause).
// 1. Runs watch.js, which reads the watched wallets' public transfers for the last 24 hours (information only, never trades).
// 2. If that succeeded and the report changed, saves WATCH_UA.md and watch_state.json to git in one commit and pushes,
//    together with the hourly whale alerts output (ALERTS_UA.md, alerts_last.json) and the usual level they compare with
//    (baseline.json, history_daily.json) - the alerts files only once alerts.js, baseline.js and notify.js are themselves
//    committed and unchanged. alerts_state.json, alerts.lock and telegram.json stay local (git-ignored).
//    Never forces, never rewrites history. The wallet list and the program are never touched.
// 3. Appends everything to auto_update.log next to this file (not tracked by git).
// Exit code: 0 = fine; 1 = the update failed (nothing saved); 2 = update fine, git step failed.
'use strict';
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const DIR = __dirname;
const LOG = path.join(DIR, 'auto_update.log');
const BRANCH = 'claude/intelligent-mendel-mlpslf';
const WATCH_FILES = ['WATCH_UA.md', 'watch_state.json'];
const ALERT_FILES = ['ALERTS_UA.md', 'alerts_last.json', 'baseline.json', 'history_daily.json'].filter((f) => fs.existsSync(path.join(DIR, f))); // may not exist yet
const REQUIRED = ['wallets.json', 'watch.js'];
// the alerts output is published only when the programs that write it are committed and unchanged
const ALERT_REQUIRED = ['alerts.js', 'baseline.js', 'notify.js'];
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
  if (inside.code !== 0 || inside.out.trim() !== 'true') return 'Ця папка не є копією репозиторію git. Звіт оновлено, але в git не збережено.';
  const br = git(['rev-parse', '--abbrev-ref', 'HEAD']);
  if (br.code !== 0 || br.out.trim() !== BRANCH) return `Відкрита не та гілка (${br.out.trim()}), потрібна ${BRANCH}. Звіт оновлено, але в git не збережено.`;
  // the wallet list and the program must already be in the last commit
  for (const f of REQUIRED) { const r = git(['ls-files', '--error-unmatch', f]); if (r.code !== 0) return `Файл ${f} ще не в git. Звіт оновлено, але не збережено.`; const d = git(['status', '--porcelain', '--', f]); if (d.out.trim()) return `Файл ${f} змінено і не збережено в git. Звіт оновлено, але не опубліковано.`; }
  const alertsReady = ALERT_REQUIRED.every((f) => git(['ls-files', '--error-unmatch', f]).code === 0 && !git(['status', '--porcelain', '--', f]).out.trim());
  const SAVED = alertsReady ? [...WATCH_FILES, ...ALERT_FILES] : WATCH_FILES;
  if (!alertsReady) log('Програми сповіщень (alerts.js, baseline.js, notify.js) ще не збережені в git, тому їхні файли цього разу не публікуються.');
  const ch = git(['status', '--porcelain', '--', ...SAVED]);
  if (ch.code !== 0) return 'Git не відповів на запит про зміни: ' + ch.out;
  if (!ch.out.trim()) return null; // nothing changed
  let when = 'unknown'; try { when = JSON.parse(fs.readFileSync(path.join(DIR, 'watch_state.json'), 'utf8')).generated_at; } catch (e) { /* keep unknown */ }
  const add = git(['add', '--', ...SAVED]); if (add.code !== 0) return 'Не вдалося підготувати файли: ' + add.out;
  const commit = git(['commit', '-m', `Whale watch: automatic report update (${when})`, '--', ...SAVED]); if (commit.code !== 0) return 'Не вдалося зберегти зміни: ' + commit.out;
  const pull = git(['pull', '--rebase', '--autostash', 'origin', BRANCH], 120000); if (pull.code !== 0) { git(['rebase', '--abort']); return 'Не вдалося отримати чужі зміни з GitHub (збережено лише на комп\'ютері): ' + pull.out; }
  const push = git(['push', 'origin', BRANCH], 120000); if (push.code !== 0) return 'Не вдалося надіслати на GitHub (збережено лише на комп\'ютері): ' + push.out;
  return null;
}

log(`\n=== ${stamp()} початок ===`);
// public endpoints are slow (Base alone needs ~900 small requests per day of data); the task "CSI Whale Watch" stops
// after 15 minutes, so watch.js gets 13 (a normal run takes about 3)
const run = exec(process.execPath, [path.join(DIR, 'watch.js'), '--quiet'], 13 * 60 * 1000);
if (run.code !== 0) { log(`Оновлення не вдалося (код ${run.code}): ${run.out.slice(-1500)}`); log(`=== ${stamp()} кінець, код 1 ===`); process.exit(1); }
let summary = ''; try { const s = JSON.parse(fs.readFileSync(path.join(DIR, 'watch_state.json'), 'utf8')); summary = 'звіт від ' + s.generated_at + ', гаманців з даними ' + s.summary.wallets_with_data + ' з ' + s.summary.wallets_total + ', з великими переказами ' + s.summary.wallets_with_counted_transfers + ', токенів, які набирають кілька організацій: ' + s.summary.accumulation_tokens; } catch (e) { summary = 'стан прочитати не вдалося'; }
log(`Оновлено: ${summary}.`);
const problem = saveToGit();
if (problem) { log(problem); log(`=== ${stamp()} кінець, код 2 ===`); process.exit(2); }
log('Збережено в git.');
log(`=== ${stamp()} кінець, код 0 ===`);
process.exit(0);
