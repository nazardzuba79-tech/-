import { useEffect, useState } from 'react';
import latin from '@fontsource-variable/manrope/files/manrope-latin-wght-normal.woff2?url';
import cyrillic from '@fontsource-variable/manrope/files/manrope-cyrillic-wght-normal.woff2?url';
import { api, getToken, onSessionChange } from './api';
import { assetMetadataStore } from './assetMetadataStore';
import { browserFetch } from './browserActivity';
import { cardAssetMarks, cardBase } from './privateCardArtwork';
import { managedListingLogo } from './testMarkets';
import type { CardExtras } from './privateResultCard';

function dataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

let fonts: Promise<CardExtras['fonts']> | undefined;
function cardFonts() {
  if (!fonts) {
    fonts = Promise.all([latin, cyrillic].map(async url => {
      const file = await browserFetch(url, { signal: AbortSignal.timeout(4000) });
      if (!file.ok) throw new Error('Card font unavailable');
      return dataUrl(new Blob([await file.arrayBuffer()], { type: 'font/woff2' }));
    })).then(([latin, cyrillic]) => ({ latin, cyrillic })).catch(() => {
      fonts = undefined;
      return undefined;
    });
  }
  return fonts;
}

// The headline instruments use the exchange's bundled vector originals.
// Other instruments use their assigned listing or registry logo. Rasterise
// these to a small, self-contained PNG so export never depends on remote SVG.
async function catalogueIcon(base: string, signal: AbortSignal): Promise<string | null> {
  if (Object.prototype.hasOwnProperty.call(cardAssetMarks, base) || !/^[A-Z0-9]{1,32}$/.test(base)) return null;
  const assigned = managedListingLogo(base);
  const url = assigned !== undefined ? assigned :
    (assetMetadataStore.get(base) ?? (await api.getAssetIcons([base])).assets[base])?.logoUrl;
  if (!url || signal.aborted) return null;
  const src = new URL(url, location.origin);
  if (src.origin !== location.origin && src.protocol !== 'https:' && !/^data:image\/(png|jpeg|webp);base64,/i.test(url)) return null;
  const response = await browserFetch(src, { credentials: 'omit', referrerPolicy: 'no-referrer', signal });
  if (!response.ok) return null;
  const blob = await response.blob();
  if (!blob.type.startsWith('image/') || blob.size > 2_000_000) return null;
  // Image mode also supports registry SVGs, without executing their scripts.
  const objectUrl = URL.createObjectURL(blob);
  const image = new Image();
  try {
    image.src = objectUrl;
    await image.decode();
    if (signal.aborted) return null;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 120;
    const context = canvas.getContext('2d');
    if (!context) return null;
    context.drawImage(image, 0, 0, 120, 120);
    return canvas.toDataURL('image/png');
  } finally { URL.revokeObjectURL(objectUrl); }
}

let referral: {owner:string; until:number; code:Promise<string>} | undefined;
function cardReferral(owner:string) {
  if (referral?.owner === owner && Date.now() < referral.until) return referral.code;
  // Keep only the code, never the rest of the referral account response.
  const code = api.getReferralMe().then(data => data.referralCode);
  referral = {owner,until:Date.now()+30_000,code};
  void code.catch(() => { if (referral?.code === code) referral = undefined; });
  return code;
}

export function useResultCardExtras(symbol: string) {
  const [owner] = useState(getToken);
  const [revoked, setRevoked] = useState(false);
  const [resources, setResources] = useState<{ symbol: string; value: CardExtras } | null>(null);
  useEffect(() => {
    const check = () => { if (getToken() !== owner) { if (referral?.owner === owner) referral = undefined; setRevoked(true); } };
    const unsubscribe = onSessionChange(check);
    check();
    return unsubscribe;
  }, [owner]);
  useEffect(() => {
    if (!symbol || !owner || revoked) return;
    let current = true;
    const controller = new AbortController();
    const value: CardExtras = {};
    const publish = () => {
      if (current && getToken() === owner) setResources({ symbol, value: { ...value } });
    };
    // Slow optional metadata must not hold the download indefinitely. A late
    // referral response still refreshes this same owner's preview.
    const timeout = setTimeout(() => { controller.abort(); publish(); }, 4000);
    Promise.allSettled([
      cardReferral(owner).then(code => { value.referralCode = code; }),
      cardFonts().then(font => { value.fonts = font; }),
      catalogueIcon(cardBase(symbol), controller.signal).then(icon => { value.assetImage = icon; }),
    ]).then(() => { clearTimeout(timeout); publish(); });
    return () => { current = false; clearTimeout(timeout); controller.abort(); };
  }, [owner, revoked, symbol]);
  return { owner, revoked, extras: resources?.symbol === symbol ? resources.value : undefined };
}
