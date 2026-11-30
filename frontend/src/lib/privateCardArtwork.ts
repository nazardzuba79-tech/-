import bag from '../assets/futures/result-card-bag.svg?raw';
import brand from '../../public/favicon.svg?raw';
import btc from '../../public/images/home-v0/asset-icons/btc.svg?raw';
import eth from '../../public/images/home-v0/asset-icons/eth.svg?raw';
import sol from '../../public/images/home-v0/asset-icons/sol.svg?raw';
import xrp from '../../public/images/home-v0/asset-icons/xrp.svg?raw';
import ada from '../../public/images/home-v0/asset-icons/ada.svg?raw';
import bnb from '../../public/images/home-v0/asset-icons/bnb.svg?raw';
import doge from '../../public/images/home-v0/asset-icons/doge.svg?raw';
import trx from '../../public/images/home-v0/asset-icons/trx.svg?raw';

export const cardAssetMarks: Readonly<Record<string, readonly [string, string]>> = {
  BTC: [btc, '#ed921e'], ETH: [eth, '#5267a0'], SOL: [sol, '#203b38'], XRP: [xrp, '#24262b'],
  ADA: [ada, '#293e65'], BNB: [bnb, '#403310'], DOGE: [doge, '#70592c'], TRX: [trx, '#44202a'],
};

export function cardBase(symbol: string): string {
  return symbol.toUpperCase().replace(/\/?USDT$/, '');
}

// Use the exchange's own orbit, planet and diagonal cut as a luminance mask.
// This mark belongs only to the header.
const silhouette = brand.slice(brand.indexOf('>') + 1, brand.lastIndexOf('</svg>'))
  .replace(/#0a0c10/g, 'black').replace(/#f5f6f8/g, 'white');

export const brandDefs = `<mask id="planet" x="0" y="0" width="40" height="40" maskUnits="userSpaceOnUse">${silhouette}</mask>`;

export const brandHeader = `<g transform="translate(23 20) scale(.78)"><rect width="40" height="40" fill="#f3e3bd" mask="url(#planet)"/></g>
  <text x="59" y="43" font-size="17.5" font-weight="800" letter-spacing="1.4" fill="#f3e3bd">VO<tspan fill="#f0c419">L</tspan>TEX</text>`;

// Original 176 × 154 bag3d artwork from the approved card. Inline the SVG so
// the PNG and preview are self-contained even when opened offline.
export const moneyBag = bag.replace('<svg ', '<svg data-artwork="money-bag" x="230" y="229" width="176" height="154" ');
