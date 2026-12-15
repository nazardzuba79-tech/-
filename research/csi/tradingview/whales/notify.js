#!/usr/bin/env node
// Delivery of whale alerts. Information only.
//   a) Windows notification on this laptop (always tried): Windows PowerShell 5.1 shows a toast through
//      Windows.UI.Notifications under the Windows PowerShell app id. The text is never put into the command: it is
//      XML-escaped, written to a temporary UTF-8 file, and a fixed script (passed as -EncodedCommand) reads that file
//      from an environment variable. A failed toast is logged and the run continues.
//   b) Telegram (optional): only if telegram.json next to this file has {"token": "...", "chat_id": "..."}.
//      telegram.json is git-ignored. The token is never printed or logged; any error text has it masked.
// send(messages, { log }) -> { toast: { sent, failed, error }, telegram: { configured, sent, failed, error } }
'use strict';
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawnSync } = require('node:child_process');

const TELEGRAM_FILE = path.join(__dirname, 'telegram.json');
// Own app id "CSI Кити", registered per user under HKCU\Software\Classes\AppUserModelId on every send (no admin rights),
// so the notifications carry their own name and get their own line in the Windows notification settings.
const APP_ID = 'CSI.Whales';
const APP_NAME_B64 = Buffer.from('CSI Кити', 'utf8').toString('base64');
const TOAST_PS = [
  "$ErrorActionPreference = 'Stop'",
  `$k = 'HKCU:\\Software\\Classes\\AppUserModelId\\${APP_ID}'`,
  'if (-not (Test-Path $k)) { New-Item -Path $k -Force | Out-Null }',
  `Set-ItemProperty -Path $k -Name DisplayName -Value ([System.Text.Encoding]::UTF8.GetString([Convert]::FromBase64String('${APP_NAME_B64}')))`,
  '$xmlText = [System.IO.File]::ReadAllText($env:CSI_TOAST_FILE, [System.Text.Encoding]::UTF8)',
  '[Windows.UI.Notifications.ToastNotificationManager, Windows.UI.Notifications, ContentType = WindowsRuntime] | Out-Null',
  '[Windows.Data.Xml.Dom.XmlDocument, Windows.Data.Xml.Dom.XmlDocument, ContentType = WindowsRuntime] | Out-Null',
  '$doc = New-Object Windows.Data.Xml.Dom.XmlDocument',
  '$doc.LoadXml($xmlText)',
  '$toast = New-Object Windows.UI.Notifications.ToastNotification $doc',
  `[Windows.UI.Notifications.ToastNotificationManager]::CreateToastNotifier('${APP_ID}').Show($toast)`,
].join('\n');

function xmlEscape(s) { return String(s).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;'); }

function toast(title, body) {
  if (process.platform !== 'win32') return { ok: false, error: 'not Windows' };
  // "reminder" stays on screen until the owner closes it (an ordinary toast disappears after ~5 s unnoticed);
  // the reminder scenario needs at least one button
  const xml = `<toast scenario="reminder"><visual><binding template="ToastGeneric"><text>${xmlEscape(title)}</text><text>${xmlEscape(body)}</text></binding></visual><actions><action content="Закрити" arguments="dismiss" activationType="system"/></actions><audio src="ms-winsoundevent:Notification.Reminder"/></toast>`;
  const file = path.join(os.tmpdir(), `csi_toast_${process.pid}_${crypto.randomBytes(4).toString('hex')}.xml`);
  try {
    fs.writeFileSync(file, xml, 'utf8');
    const r = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', Buffer.from(TOAST_PS, 'utf16le').toString('base64')],
      { env: { ...process.env, CSI_TOAST_FILE: file }, encoding: 'utf8', timeout: 30000, windowsHide: true });
    if (r.error) return { ok: false, error: r.error.message };
    if (r.status !== 0) return { ok: false, error: ((r.stderr || '') + (r.stdout || '')).trim().slice(0, 300) || 'exit ' + r.status };
    return { ok: true };
  } catch (e) { return { ok: false, error: e.message }; } finally { try { fs.unlinkSync(file); } catch (e) { /* already gone */ } }
}

// Own corner window (popup.ps1): shown even when Windows hides toasts ("Do not disturb", full-screen apps).
// Started detached so the hourly run does not wait for the owner to close it; popup.ps1 deletes the text file.
function popup(title, body, slot) {
  if (process.platform !== 'win32') return { ok: false, error: 'not Windows' };
  const file = path.join(os.tmpdir(), `csi_popup_${process.pid}_${crypto.randomBytes(4).toString('hex')}.txt`);
  try {
    fs.writeFileSync(file, String(title).replace(/[\r\n]+/g, ' ') + '\n' + String(body), 'utf8');
    const { spawn } = require('node:child_process');
    const ch = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-STA', '-ExecutionPolicy', 'Bypass', '-WindowStyle', 'Hidden', '-File', path.join(__dirname, 'popup.ps1')],
      { env: { ...process.env, CSI_POPUP_FILE: file, CSI_POPUP_SLOT: String(slot || 0) }, detached: true, stdio: 'ignore', windowsHide: true });
    ch.on('error', () => {});
    ch.unref();
    return { ok: true };
  } catch (e) { try { fs.unlinkSync(file); } catch (e2) { /* gone */ } return { ok: false, error: e.message }; }
}

function telegramConfig() {
  if (!fs.existsSync(TELEGRAM_FILE)) return null;
  let j; try { j = JSON.parse(fs.readFileSync(TELEGRAM_FILE, 'utf8')); } catch (e) { return { error: 'telegram.json зіпсований (не JSON)' }; }
  const token = String(j.token || '').trim(); const chat = String(j.chat_id || '').trim();
  if (!token && !chat) return null; // the empty example copy: not configured
  if (!/^\d{5,}:[A-Za-z0-9_-]{30,}$/.test(token)) return { error: 'у telegram.json неправильний токен' };
  if (!/^-?\d{3,}$/.test(chat)) return { error: 'у telegram.json немає chat_id (запустіть telegram_setup.js)' };
  return { token, chat };
}
const mask = (text, token) => (token ? String(text).split(token).join('***') : String(text));

async function telegramCall(token, method, body) {
  try {
    const r = await fetch(`https://api.telegram.org/bot${token}/${method}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body || {}), signal: AbortSignal.timeout(20000) });
    const j = await r.json().catch(() => null);
    if (!j || !j.ok) return { ok: false, error: mask(`HTTP ${r.status} ${j && j.description ? j.description : ''}`.trim(), token), result: null };
    return { ok: true, result: j.result };
  } catch (e) { return { ok: false, error: mask(e.message + (e.cause ? ' ' + e.cause.message : ''), token), result: null }; }
}

async function send(messages, opts = {}) {
  const log = opts.log || (() => {});
  const res = { toast: { sent: 0, failed: 0, error: null }, telegram: { configured: false, sent: 0, failed: 0, error: null } };
  res.popup = { sent: 0, failed: 0, error: null };
  messages.forEach((m, i) => {
    const t = toast(m.title, m.body);
    if (t.ok) res.toast.sent++; else { res.toast.failed++; res.toast.error = t.error; log('сповіщення на ноутбук не вдалося: ' + t.error); }
    const p = popup(m.title, m.body, i);
    if (p.ok) res.popup.sent++; else { res.popup.failed++; res.popup.error = p.error; log('віконце на ноутбуці не вдалося: ' + p.error); }
  });
  const cfg = telegramConfig();
  if (cfg && cfg.error) { res.telegram.error = cfg.error; log('Telegram: ' + cfg.error); }
  else if (cfg) {
    res.telegram.configured = true;
    for (const m of messages) {
      const r = await telegramCall(cfg.token, 'sendMessage', { chat_id: cfg.chat, text: m.body, disable_web_page_preview: true });
      if (r.ok) res.telegram.sent++; else { res.telegram.failed++; res.telegram.error = r.error; log('Telegram не вдалося: ' + r.error); }
    }
  }
  log(`надіслано: на ноутбук ${res.toast.sent}/${messages.length}, віконце ${res.popup.sent}/${messages.length}, Telegram ${res.telegram.configured ? res.telegram.sent + '/' + messages.length : 'не підключено'}`);
  return res;
}

module.exports = { send, toast, popup, telegramConfig, telegramCall, mask, TELEGRAM_FILE, xmlEscape };
