#!/usr/bin/env node
// Connects Claude Code to the ATAS "Connect AI agent" server on this computer.
// The owner copies the prompt text in ATAS (it contains the current key) and then runs this file.
// The key is read from the clipboard, handed to "claude mcp add" and checked against ATAS.
// It is never printed and never written anywhere except Claude's own settings file.
'use strict';
const { spawnSync } = require('node:child_process');
const URL_MCP = 'http://127.0.0.1:4823/mcp';
const say = (s) => console.log(s);
const run = (cmd, args) => spawnSync(cmd, args, { encoding: 'utf8', windowsHide: true });

(async () => {
  const clip = run('powershell', ['-NoProfile', '-Command', 'Get-Clipboard -Raw']);
  const text = (clip.stdout || '').toString();
  const m = text.match(/Bearer\s+([A-Za-z0-9_\-.]{20,})/);
  if (!m) { say('У буфері обміну немає тексту з ATAS. Спершу скопіюйте текст у вікні ATAS «Запуск MCP-сервера», потім запустіть це ще раз.'); process.exit(1); }
  const key = m[1];
  // 1. does ATAS accept this key right now?
  let ok = false, status = 0;
  try {
    const r = await fetch(URL_MCP, { method: 'POST', headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-03-26', capabilities: {}, clientInfo: { name: 'csi-connect-check', version: '1' } } }) });
    status = r.status; ok = r.status >= 200 && r.status < 300;
  } catch (e) { say('ATAS не відповідає. Перевірте, що ATAS X відкритий і вікно «Запуск MCP-сервера» не закрите.'); process.exit(1); }
  if (!ok) { say(`ATAS не прийняв цей ключ (відповідь ${status}). Скопіюйте текст у вікні ATAS ще раз і запустіть знову. Після копіювання нічого у вікні ATAS не натискайте.`); process.exit(1); }
  // 2. store it in Claude's settings (replacing the old entry)
  run('claude', ['mcp', 'remove', 'atas', '--scope', 'user']);
  const add = run('claude', ['mcp', 'add', '--transport', 'http', '--scope', 'user', 'atas', URL_MCP, '--header', 'Authorization: Bearer ' + key]);
  if (add.status !== 0) { say('Не вдалося записати підключення в налаштування Claude: ' + ((add.stdout || '') + (add.stderr || '')).replace(key, '[ключ]').trim().slice(0, 300)); process.exit(1); }
  say('Готово: ATAS прийняв ключ, підключення записано в налаштування Claude.');
  say('Тепер перезапустіть застосунок Claude і напишіть у розмові «перезапустив».');
  say('У вікні ATAS до того нічого не натискайте.');
})();
