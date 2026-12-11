// Local review artifact from the same read path as a bot. No network resources.
const { open, candles, STRESS } = require('./long-term-replay.cjs');
const { chromium } = require(process.env.QA_PLAYWRIGHT_MODULE || 'playwright');

const bg = '#0c1520',
  card = '#132332',
  fg = '#edf4f7',
  dim = '#a1b6c7',
  grid = '#304453';
const gold = '#ffbe64',
  up = '#41d8b0',
  down = '#ff8490';
const escape = (v) =>
  String(v)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
const date = (s) => new Date(s * 1000).toISOString().slice(0, 10);
const num = (v) => new Intl.NumberFormat('uk-UA', { maximumSignificantDigits: 4 }).format(v);
const rect = (x, y, w, h, color, r = 0) =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${color}" rx="${r}"/>`;
const line = (x, y, X, Y, color, dash = '') =>
  `<line x1="${x}" y1="${y}" x2="${X}" y2="${Y}" stroke="${color}" stroke-dasharray="${dash}"/>`;
const label = (x, y, t, size = 14, color = fg, anchor = 'start', bold = false) =>
  `<text x="${x}" y="${y}" fill="${color}" font-size="${size}" text-anchor="${anchor}" font-weight="${bold ? 650 : 400}">${escape(t)}</text>`;

function panel(bars, episodes, a, b, top, height, title, log = false) {
  const x0 = 112,
    x1 = 1460,
    pt = top + 70,
    pb = top + height * 0.67,
    vt = pb + 24,
    vb = top + height - 36;
  const x = (t) => x0 + ((x1 - x0) * (t - a)) / (b - a);
  const transform = log ? Math.log : (v) => v,
    inverse = log ? Math.exp : (v) => v;
  const lo = transform(Math.min(...bars.map((r) => r.low))),
    hi = transform(Math.max(...bars.map((r) => r.high)));
  const padding = Math.max((hi - lo) * 0.06, 0.00001);
  const y = (v) => pb - ((pb - pt) * (transform(v) - lo + padding)) / (hi - lo + 2 * padding);
  let s = rect(42, top, 1452, height, card, 12) + label(66, top + 30, title, 19, fg, 'start', true);
  for (let i = 0; i < 5; i++) {
    const v = inverse(lo + ((hi - lo) * i) / 4);
    s += line(x0, y(v), x1, y(v), grid) + label(x0 - 8, y(v) + 4, num(v), 12, dim, 'end');
  }
  const vmax = Math.max(1, ...bars.map((r) => r.volume ?? 0));
  s += label(x0 - 8, vt + 10, 'Обсяг', 12, dim, 'end') + label(x0 - 8, vt + 27, num(vmax), 11, dim, 'end');
  const selected = episodes.filter((e) => e.start < b && e.start + e.length * 60 > a);
  for (const e of selected) {
    const pos = x(Math.max(a, e.start)),
      width = x(Math.min(b, e.start + e.length * 60)) - pos;
    s += rect(
      pos,
      top + 42,
      Math.max(0, width - 1),
      15,
      e.source === STRESS ? '#79572a' : e.id % 2 ? '#244d60' : '#2d4d47',
    );
    if (width > 23) s += label(pos + width / 2, top + 54, e.regime ?? 'S', 10, fg, 'middle');
    if (e.start > a) s += line(pos, pt, pos, vb, gold, '3 5');
  }
  for (const bar of bars) {
    const left = x(bar.first),
      right = x(bar.end),
      mid = (left + right) / 2,
      w = Math.max(0.7, (right - left) * 0.7);
    const c = bar.close >= bar.open ? up : down;
    s +=
      line(mid, y(bar.high), mid, y(bar.low), c) +
      rect(
        mid - w / 2,
        Math.min(y(bar.open), y(bar.close)),
        w,
        Math.max(1, Math.abs(y(bar.open) - y(bar.close))),
        c,
      );
    if (bar.volume !== null) {
      const h = (bar.volume / vmax) * (vb - vt);
      s += rect(mid - w / 2, vb - h, w, h, c);
    }
  }
  s += line(x0, vb, x1, vb, grid);
  for (let i = 0; i <= 5; i++) {
    const t = Math.floor(a + ((b - a) * i) / 5),
      d = new Date(t * 1000).toISOString();
    s += label(
      x(t),
      vb + 20,
      b - a <= 3 * 86400 ? d.slice(5, 10) + ' ' + d.slice(11, 16) : d.slice(0, 10),
      12,
      dim,
      i === 0 ? 'start' : i === 5 ? 'end' : 'middle',
    );
  }
  return s;
}
async function capture(file, days, out) {
  if (!Number.isInteger(days) || days < 1 || days > 365) throw Error('Screenshot horizon must be 1–365 days');
  const db = open(file);
  let content;
  try {
    db.exec('BEGIN');
    const asset = db.prepare('SELECT * FROM asset').get(),
      a = asset.start,
      b = a + days * 86400;
    const episodes = db.prepare('SELECT * FROM episodes WHERE start<? ORDER BY id').all(b);
    const frame = days > 180 ? '1d' : '12h',
      bars = [...candles(db, frame, a, b)];
    if (bars.at(-1)?.end !== b) throw Error('Training clock has not reached this horizon');
    const join = episodes.find((e) => e.id > 1 && episodes[e.id - 2].regime);
    if (!join) throw Error('Need at least one historical episode change');
    const z0 = Math.max(a, join.start - 86400),
      z1 = Math.min(b, join.start + 86400);
    const prev = episodes[join.id - 2];
    let svg =
      rect(0, 0, 1536, 1000, bg) +
      label(48, 41, 'VOLTEX  /  History20 v2', 20, fg, 'start', true) +
      label(1488, 41, 'ПРИВАТНЕ НАВЧАННЯ   ·   SIMUSDT', 14, gold, 'end', true);
    svg += label(46, 97, asset.symbol + ' / SIMUSDT   ·   ' + days + ' діб', 37, fg, 'start', true);
    svg += label(
      48,
      128,
      date(a) +
        ' — ' +
        date(b) +
        '  UTC   ·   ' +
        (days * 1440).toLocaleString('uk-UA') +
        ' закритих хвилин   ·   ' +
        episodes.filter((e) => e.regime).length +
        ' історичних епізодів',
      16,
      dim,
    );
    svg += panel(
      bars,
      episodes,
      a,
      b,
      151,
      475,
      'Ціна та відносний обсяг  ·  ' + frame + '  ·  логарифмічна шкала',
      true,
    );
    svg += panel(
      [...candles(db, '15m', z0, z1)],
      episodes,
      z0,
      z1,
      641,
      282,
      'Перехід ' +
        prev.regime +
        ' ' +
        prev.pair +
        ' → ' +
        join.regime +
        ' ' +
        join.pair +
        '   ·   15m   ·   ' +
        new Date(join.start * 1000).toISOString().slice(0, 16).replace('T', ' ') +
        ' UTC',
    );
    svg += label(
      48,
      952,
      asset.days
        ? 'S — модельний стрес: ' +
            asset.days +
            ' діб, задане зростання +' +
            num(asset.growth) +
            '%. Обсяг для цієї фази відсутній.'
        : 'Перші 10 080 хвилин — збережене продовження NRYIA з PR #748. Початкову фазу зростання пропущено.',
      15,
      fg,
    );
    svg += label(
      48,
      979,
      'R01–R20 — історичні епізоди Binance Vision Spot. Пунктир позначає зміну джерела. Обсяги в одиницях середнього хвилинного обсягу кожного епізоду.',
      14,
      dim,
    );
    content =
      '<style>*{margin:0}svg{display:block;font-family:Segoe UI,Arial,sans-serif}</style><svg xmlns="http://www.w3.org/2000/svg" width="1536" height="1000">' +
      svg +
      '</svg>';
    db.exec('COMMIT');
  } finally {
    db.close();
  }
  const browser = await chromium.launch({ channel: process.env.QA_BROWSER_CHANNEL || undefined });
  try {
    const page = await browser.newPage({
      viewport: { width: 1536, height: 1000 },
      deviceScaleFactor: 1.5,
      offline: true,
    });
    await page.setContent(content);
    await page.screenshot({ path: out });
  } finally {
    await browser.close();
  }
}
if (require.main === module)
  capture(process.argv[2], Number(process.argv[3]), process.argv[4]).catch((e) => {
    console.error(e.message);
    process.exitCode = 1;
  });
