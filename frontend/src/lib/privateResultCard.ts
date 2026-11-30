import { create as createQr } from 'qrcode';
import BigNumber from 'bignumber.js';
import { brandDefs, brandHeader, moneyBag, cardAssetMarks, cardBase } from './privateCardArtwork';
import { privateCardPnl, type PrivateResultCard } from './privateTradingApi';
import { cardPrice, cardSignedAmount, cardSignedPercent, cardLeverage } from './cardNumberFormat';
import { buildReferralLink, type ReferralRegion } from './referralLinks';

const WIDTH = 420, HEIGHT = 650, PIXEL_RATIO = 3;
export const PRIVATE_RESULT_CARD_WIDTH = WIDTH * PIXEL_RATIO;
export const PRIVATE_RESULT_CARD_HEIGHT = HEIGHT * PIXEL_RATIO;

type DisplayValues = Pick<PrivateResultCard, 'id' | 'symbol' | 'side' | 'leverage' | 'status' | 'roiPercent' | 'entryPrice' | 'valuationPrice' | 'quantity' | 'pnlHistory'>;
export type AccountResultCard = DisplayValues & { mode: 'ACCOUNT_POSITION'; pnl: string | null };
export type ResultCard = PrivateResultCard | AccountResultCard;

export interface CardExtras {
  referralLoading?: boolean;
  referralCode?: string | null;
  region?: ReferralRegion;
  assetImage?: string | null;
  fonts?: { latin: string; cyrillic: string };
}

const escapeXml = (value: string) => value.replace(/[&<>"']/g, c => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;',
}[c]!));

function fit(text: string, fontSize: number, available: number) {
  return text.length * fontSize * .64 > available ? ` textLength="${available}" lengthAdjust="spacingAndGlyphs"` : '';
}

function quantity(value: string | null | undefined, base: string) {
  if (!value || !/^(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(value.trim())) return '—';
  const n = new BigNumber(value);
  if (!n.isFinite() || n.isNegative() || Math.abs(n.e ?? 0) > 100) return '—';
  return `${n.toFormat(Math.max(3, n.decimalPlaces() ?? 0))} ${base}`;
}

function assetBadge(base: string, image?: string | null) {
  const local = Object.prototype.hasOwnProperty.call(cardAssetMarks, base) ? cardAssetMarks[base] : null;
  const glyph = local?.[0].replace('<svg ', '<svg x="9" y="9" width="26" height="26" ');
  const embedded = image && /^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(image);
  return `<g transform="translate(28 78)" aria-label="${escapeXml(base)}">
    <circle cx="22" cy="22" r="21" fill="${local?.[1] ?? '#383331'}" stroke="#eed7aa" stroke-opacity=".6"/>
    ${embedded ? `<image x="2" y="2" width="40" height="40" href="${image}"/>` : glyph ??
      `<text x="22" y="27" text-anchor="middle" fill="#fff1c9" font-weight="800" font-size="12">${escapeXml(base.slice(0, 4))}</text>`}
  </g>`;
}

function sparkline(history: PrivateResultCard['pnlHistory']) {
  const empty = '<text x="210" y="430" text-anchor="middle" fill="#b9ab8c" font-size="12">История PnL недоступна</text>';
  if (!history || history.length < 2) return empty;
  const values = history.map(point => Number(point.pnl));
  if (history.some((p,i) => !Number.isSafeInteger(p.time) || (i > 0 && p.time <= history[i-1].time) ||
      typeof p.pnl !== 'string' || !/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(p.pnl) || !Number.isFinite(values[i]))) return empty;
  const low = Math.min(...values), high = Math.max(...values);
  const start = history[0].time, duration = history[history.length - 1].time - start;
  const points = history.map((point, i) => ({
    x: (30 + 360 * (point.time - start) / duration).toFixed(2),
    y: (high === low ? 427 : 457 - 55 * (values[i] - low) / (high - low)).toFixed(2),
  }));
  const last = points[points.length - 1];
  // Settled PnL changes at bookings. Keep it constant between observed times.
  const path = `M${points[0].x} ${points[0].y}` + points.slice(1).map(p => `H${p.x}V${p.y}`).join('');
  return `<g aria-label="Реализованный PnL позиции">
    <text x="28" y="387" fill="#b9ab8c" font-size="11" font-weight="600">Реализованный PnL · USDT</text>
    <path d="${path} V466 H30 Z" fill="url(#chart-fill)"/>
    <path data-field="pnl-history" d="${path}" fill="none" stroke="#f3c56a" stroke-width="2" stroke-linejoin="round"/>
    <circle cx="${last.x}" cy="${last.y}" r="3.2" fill="#fff3d0"/></g>`;
}

function referralFooter(code: string | null | undefined, region: ReferralRegion = 'world', loading = false) {
  const url = buildReferralLink(code, region);
  if (!url || !code) return `<text x="28" y="606" fill="#3a2606" font-size="14">${loading ? 'Загрузка реферального кода…' : 'Реферальный код недоступен'}</text>`;
  const matrix = createQr(url, { errorCorrectionLevel: 'M' }).modules;
  const path: string[] = [];
  for (let y = 0; y < matrix.size; y++) {
    for (let x = 0; x < matrix.size; x++) {
      if (matrix.get(y, x)) path.push(`M${x} ${y}h1v1h-1z`);
    }
  }
  const full = `Реферальный код: ${code}`;
  const codeLine = code.length <= 12
    ? `<text x="28" y="615" font-size="18" font-weight="800"${fit(full,18,277)}>${escapeXml(full)}</text>`
    : `<text x="28" y="606" font-size="12">Реферальный код</text>
       <text x="28" y="627" font-size="17" font-weight="800"${fit(code,17,277)}>${escapeXml(code)}</text>`;
  return `<g fill="#1a1005"><text x="28" y="588" font-size="14" font-weight="600">Присоединяйтесь к VOLTEX</text>
    ${codeLine}<rect x="322" y="565" width="78" height="78" rx="9" fill="#fff"/>
    <svg x="325" y="568" width="72" height="72" viewBox="-4 -4 ${matrix.size+8} ${matrix.size+8}">
      <path d="${path.join('')}" fill="#120d06" shape-rendering="crispEdges"/>
    </svg></g>`;
}

function detail(x: number, field: string, label: string, value: string) {
  return `<text data-field="${field}-label" x="${x}" y="502" font-size="12" fill="#b9ab8c">${label}</text>
    <text data-field="${field === 'position' ? 'quantity' : field+'-price'}" x="${x}" y="525" font-size="16" font-weight="700"${fit(value,16,109)}>${escapeXml(value)}</text>`;
}

export function privateResultCardSvg(card: PrivateResultCard, extras: CardExtras = {}): string {
  if (!['DEMO_LIVE', 'HISTORICAL_REPLAY'].includes(card.mode) || !card.label?.trim() || !['LONG', 'SHORT'].includes(card.side)) {
    throw new Error('Недоступен подтверждённый снимок карточки');
  }
  const source = card.mode === 'HISTORICAL_REPLAY' ? 'Учебная · по истории' : 'Учебная · по рынку';
  return drawCard(card, privateCardPnl(card), source, extras);
}

function snapshotSvg(card: ResultCard, extras: CardExtras) {
  return card.mode === 'ACCOUNT_POSITION'
    ? drawCard(card, card.pnl, 'Позиция счёта', extras)
    : privateResultCardSvg(card, extras);
}

function drawCard(card: DisplayValues, amount: string | null, origin: string, extras: CardExtras) {
  const pnl = cardSignedAmount(amount), roi = cardSignedPercent(card.roiPercent);
  const roiText = roi === '—' ? roi : roi+'%';
  const roiSize = Math.max(28, Math.min(58, Math.floor(364 / (.57 * roiText.length))));
  const pnlSize = Math.max(16, Math.min(30, Math.floor(173 / (.58 * pnl.length))));
  const long = card.side === 'LONG', leverage = cardLeverage(card.leverage).replace(/x$/, '×');
  const base = cardBase(card.symbol);
  const fontStyle = extras.fonts ? `<style>
    @font-face{font-family:Manrope;src:url(${extras.fonts.latin}) format('woff2');font-weight:200 800}
    @font-face{font-family:Manrope;src:url(${extras.fonts.cyrillic}) format('woff2');font-weight:200 800;unicode-range:U+0400-045F,U+0490-0491,U+04B0-04B1,U+2116}
  </style>` : '';
  // Keep the approved 420×650 composition in SVG user units. The same document
  // is previewed directly and rasterised at 3× only after export authorization.
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${HEIGHT}" viewBox="0 0 420 650" role="img" aria-labelledby="card-title" font-family="Manrope,Arial,sans-serif" fill="#f3ead7">
  <title id="card-title">VOLTEX · ${escapeXml(card.symbol)} · ${origin}</title>
  <defs>${fontStyle}${brandDefs}
    <clipPath id="frame"><rect width="420" height="650" rx="28"/></clipPath>
    <radialGradient id="obsidian" gradientUnits="userSpaceOnUse" cx="0" cy="0" r="1" gradientTransform="translate(370 52) scale(504 520)">
      <stop stop-color="#4a3412"/><stop offset=".46" stop-color="#150f07"/><stop offset="1" stop-color="#070605"/></radialGradient>
    <linearGradient id="roi-gold" x1="0" x2="0" y1="0" y2="1"><stop offset=".1" stop-color="#fff6d8"/><stop offset=".55" stop-color="#f0c060"/><stop offset="1" stop-color="#b9822c"/></linearGradient>
    <linearGradient id="chart-fill" x1="0" x2="0" y1="0" y2="1"><stop stop-color="#e7b04a" stop-opacity=".45"/><stop offset="1" stop-color="#e7b04a" stop-opacity="0"/></linearGradient>
    <linearGradient id="footer-gold" x1="0" x2="1" y1="0" y2=".35"><stop stop-color="#ffe28f"/><stop offset=".5" stop-color="#f2b84c"/><stop offset="1" stop-color="#d9861a"/></linearGradient>
  </defs><g clip-path="url(#frame)">
  <rect width="420" height="650" rx="28" fill="url(#obsidian)"/>${brandHeader}
  <path d="M161 23v25" stroke="#a17c41" stroke-opacity=".6"/>
  <text x="174" y="33" font-size="13" fill="#dccfaf">Фьючерсы USDT-M</text>
  <text x="174" y="48" data-field="source" font-size="10.5" fill="#c8b997">${origin}</text>
  ${assetBadge(base,extras.assetImage)}
  <text data-field="symbol" x="84" y="92" font-size="24" font-weight="800"${fit(card.symbol,24,300)}>${escapeXml(card.symbol)}</text>
  <rect x="84" y="101" width="54" height="23" rx="7" fill="${long?'#123d27':'#5c1414'}"/>
  <text x="111" y="117" text-anchor="middle" data-field="side" font-size="13" font-weight="800" fill="${long?'#78f3b1':'#ff9a8e'}">${long?'Long':'Short'}</text>
  <rect x="144" y="101" width="${Math.max(37, leverage.length*9+12)}" height="23" rx="7" fill="#ffffff" fill-opacity=".09"/>
  <text x="152" y="117" data-field="leverage" font-size="13" font-weight="800">${leverage}</text>
  <text data-field="roi-label" x="28" y="162" font-size="13" fill="#b9ab8c">ROI</text>
  <text data-field="roi-line" x="27" y="220" font-weight="800" fill="url(#roi-gold)" letter-spacing="-1.6"${fit(roiText,roiSize,364)}><tspan data-field="roi-number" font-size="${roiSize}">${roi}</tspan>${roi === '—' ? '' : `<tspan data-field="roi-unit" font-size="${roiSize}" dy="0">%</tspan>`}</text>
  ${moneyBag}
  <text data-field="profit-label" x="28" y="315" font-size="13" fill="#b9ab8c">Профит</text>
  <text data-field="profit-line" x="28" y="349" font-weight="800"><tspan data-field="profit-number" font-size="${pnlSize}"${fit(pnl,pnlSize,169)}>${pnl}</tspan><tspan data-field="profit-unit" dx="6" font-size="13" font-weight="600" fill="#cdbf9f">USDT</tspan></text>
  ${sparkline(card.pnlHistory)}
  <path d="M28 478h364M28 540h364M150 478v62M271 478v62" fill="none" stroke="#e7b04a" stroke-opacity=".24"/>
  ${detail(28,'entry','Цена входа',cardPrice(card.entryPrice))}
  ${detail(159,'valuation',card.status==='OPEN'?'Рыночная цена':'Цена выхода',cardPrice(card.valuationPrice))}
  ${detail(280,'position','Позиция',quantity(card.quantity,base))}
  <path d="M0 557h420v93H0z" fill="url(#footer-gold)"/>${referralFooter(extras.referralCode,extras.region,extras.referralLoading)}
  </g><rect x=".5" y=".5" width="419" height="649" rx="27.5" fill="none" stroke="#e7b04a" stroke-opacity=".28"/></svg>`;
}

export function privateResultCardPreviewUrl(card: ResultCard, extras: CardExtras = {}): { url: string; revoke: () => void } {
  const svg = snapshotSvg(card, extras);
  const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }));
  return { url, revoke: () => URL.revokeObjectURL(url) };
}

export async function privateResultCardPng(card: ResultCard, extras: CardExtras = {}): Promise<Blob> {
  const svg = snapshotSvg(card, extras);
  const source = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }));
  try {
    const image = new Image();
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve();
      image.onerror = () => reject(new Error('Не удалось подготовить карточку'));
      image.src = source;
    });
    const canvas = document.createElement('canvas');
    canvas.width = PRIVATE_RESULT_CARD_WIDTH;
    canvas.height = PRIVATE_RESULT_CARD_HEIGHT;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Экспорт изображения недоступен');
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    return await new Promise<Blob>((resolve, reject) => canvas.toBlob(
      blob => blob ? resolve(blob) : reject(new Error('Не удалось сохранить PNG')), 'image/png',
    ));
  } finally {
    URL.revokeObjectURL(source);
  }
}

/** Same PNG bytes, including embedded browsers that cannot deliver blob URLs. */
export function privateResultCardDataUrl(png: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Не удалось подготовить PNG'));
    reader.onload = () => typeof reader.result === 'string' && reader.result.startsWith('data:image/png;base64,')
      ? resolve(reader.result) : reject(new Error('Не удалось подготовить PNG'));
    reader.readAsDataURL(png);
  });
}
