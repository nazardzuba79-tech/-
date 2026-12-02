#!/usr/bin/env node
// One-time Telegram setup for whale alerts. Steps for the owner are in README_UA.md, section «Сповіщення».
// Before running: telegram.json holds {"token": "<token from @BotFather>", "chat_id": ""} and the owner has written
// /start to his bot in Telegram. This script calls getUpdates, takes the chat id of the newest private chat with
// that bot, saves it into telegram.json and sends a test message. It prints only "готово" or a plain Ukrainian error.
// The token is never printed; error texts have it masked.
'use strict';
const fs = require('node:fs');
const N = require('./notify.js');

function fail(msg) { console.log('Помилка: ' + msg); process.exit(1); }
(async () => {
  if (!fs.existsSync(N.TELEGRAM_FILE)) fail('немає файлу telegram.json. Скопіюйте telegram.example.json, назвіть копію telegram.json і вставте в неї токен від @BotFather.');
  let j; try { j = JSON.parse(fs.readFileSync(N.TELEGRAM_FILE, 'utf8')); } catch (e) { fail('telegram.json зіпсований. Відкрийте його в Блокноті: має бути {"token": "…", "chat_id": ""}.'); }
  const token = String(j.token || '').trim();
  if (!/^\d{5,}:[A-Za-z0-9_-]{30,}$/.test(token)) fail('у telegram.json немає правильного токена. Скопіюйте токен від @BotFather повністю, разом із двокрапкою.');
  const me = await N.telegramCall(token, 'getMe', {});
  if (!me.ok) fail(/401|Unauthorized/i.test(me.error) ? 'Telegram не прийняв токен. Перевірте, що скопіювали його повністю.' : 'Telegram не відповідає. Перевірте інтернет і спробуйте ще раз.');
  const up = await N.telegramCall(token, 'getUpdates', { limit: 100, allowed_updates: ['message'] });
  if (!up.ok) fail('не вдалося прочитати повідомлення бота. Спробуйте ще раз за хвилину.');
  const chats = (up.result || []).map((u) => u.message).filter((m) => m && m.chat && m.chat.type === 'private');
  const pick = chats.filter((m) => /^\/start/.test(m.text || '')).pop() || chats.pop();
  if (!pick) fail('бот ще не отримав від вас повідомлення. Відкрийте свого бота в Telegram, напишіть /start і запустіть цю програму ще раз.');
  j.chat_id = String(pick.chat.id);
  fs.writeFileSync(N.TELEGRAM_FILE, JSON.stringify({ token, chat_id: j.chat_id }, null, 2) + '\n', 'utf8');
  const sent = await N.telegramCall(token, 'sendMessage', { chat_id: j.chat_id, text: 'CSI: перевірка сповіщень про китів. Якщо ви це бачите, сповіщення працюють.', disable_web_page_preview: true });
  if (!sent.ok) fail('номер чату збережено, але тестове повідомлення не надійшло. Запустіть ще раз за хвилину.');
  console.log('готово');
})().catch(() => fail('щось пішло не так. Спробуйте ще раз.'));
