#!/usr/bin/env node
// Verifier: the toast XML built by notify.js survives hostile token names. Builds the same XML as notify.toast(),
// loads it with the same Windows XmlDocument class, and reads the text nodes back. It never calls Show(): no notification.
'use strict';
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const N = require('./notify.js');

const cases = [
  ['CSI: кит (W5)', `FAKE<script>alert(1)</script>"&'</text><text>X $(Remove-Item C:\\x) \`whoami\` ; & calc.exe %PATH% $env:USERNAME`],
  ['t"\'<>&', 'control \u0001\u0008\u000B chars and emoji 🐋 and ’ “ ”'],
  ['CSI', ']]><!-- <!DOCTYPE x [<!ENTITY a "b">]> &a; &amp;'],
];
const PS = [
  "$ErrorActionPreference = 'Stop'",
  '$xmlText = [System.IO.File]::ReadAllText($env:CSI_TOAST_FILE, [System.Text.Encoding]::UTF8)',
  '[Windows.Data.Xml.Dom.XmlDocument, Windows.Data.Xml.Dom.XmlDocument, ContentType = WindowsRuntime] | Out-Null',
  '$doc = New-Object Windows.Data.Xml.Dom.XmlDocument',
  '$doc.LoadXml($xmlText)',
  '$n = $doc.GetElementsByTagName("text")',
  '$o = @(); for ($i = 0; $i -lt $n.Length; $i++) { $o += $n.Item($i).InnerText }',
  '[Console]::OutputEncoding = [System.Text.Encoding]::UTF8',
  '[Console]::Out.Write((ConvertTo-Json -Compress -InputObject @($o)))',
].join('\n');
let bad = 0;
for (const [title, body] of cases) {
  const xml = `<toast><visual><binding template="ToastGeneric"><text>${N.xmlEscape(title)}</text><text>${N.xmlEscape(body)}</text></binding></visual></toast>`;
  const file = path.join(os.tmpdir(), `csi_verify_toast_${process.pid}.xml`);
  fs.writeFileSync(file, xml, 'utf8');
  const r = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', Buffer.from(PS, 'utf16le').toString('base64')], { env: { ...process.env, CSI_TOAST_FILE: file }, encoding: 'utf8', windowsHide: true });
  fs.unlinkSync(file);
  let got = null; try { got = JSON.parse(r.stdout.replace(/^\uFEFF/, '')); } catch (e) { /* below */ }
  const strip = (s) => s.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '');
  const ok = r.status === 0 && Array.isArray(got) && got.length === 2 && got[0] === strip(title) && got[1] === strip(body);
  if (!ok) bad++;
  console.log(`${ok ? 'OK ' : 'BAD'} exit ${r.status} nodes ${got ? got.length : '?'} ${ok ? '' : JSON.stringify({ got, err: r.stderr.slice(0, 300) })}`);
}
// token masking in error texts
const tok = '1234567:' + 'A'.repeat(35);
const m = N.mask(`Failed to parse URL from https://api.telegram.org/bot${tok}/sendMessage`, tok);
console.log(`mask ${m.includes(tok) ? 'LEAK' : 'OK'}: ${m}`);
process.exit(bad || m.includes(tok) ? 1 : 0);
