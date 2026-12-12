import { readFileSync, readdirSync } from 'fs';
import { resolve } from 'path';
import { createRequire } from 'module';
import { createHash } from 'crypto';
import ts from 'typescript';
import { cardCopy } from '../../pages/crypto-card-final/data/cardCopy';
import { heroFeatures } from '../../pages/crypto-card-final/data/heroFeatures';
import { cardHeroCopyRu } from '../../pages/crypto-card-final/data/cardCopy.ru';

const frontend = resolve(__dirname, '../../..');
const read = (path: string) => readFileSync(resolve(frontend, path), 'utf8');
const req = createRequire(resolve(frontend, 'package.json'));
const React = req('react');
const { renderToStaticMarkup } = req('react-dom/server');
function evaluate(file: string, overrides: Record<string, unknown> = {}) {
  const code = ts.transpileModule(read(file), { compilerOptions: {
    jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS,
  }}).outputText;
  const output: Record<string, any> = {};
  new Function('require', 'exports', code)((name: string) => overrides[name] ?? req(name), output);
  return output;
}
const master = evaluate('src/pages/crypto-card-final/components/VoltexCard.tsx');
const home = evaluate('src/pages/home/HomeCryptoCard.tsx', { '../crypto-card-final/components/VoltexCard': master });
const watch = evaluate('src/pages/crypto-card-final/components/WatchCardVisual.tsx');
const cinematic = evaluate('src/pages/crypto-card-final/components/CinematicCardScene.tsx', { './VoltexCard': master, './WatchCardVisual': watch });

test.each(Object.keys(cardCopy) as (keyof typeof cardCopy)[])('%s actual copy hook changes only the Russian product hero', lang => {
  const { useCardCopy } = evaluate('src/pages/crypto-card-final/useCardCopy.ts', {
    '../../lib/i18n': { useLanguage: () => ({ lang }) },
    './data/cardCopy': { cardCopy }, './data/cardCopy.ru': { cardHeroCopyRu },
  });
  expect(useCardCopy().c).toBe(cardCopy[lang]); // Homepage/default consumers unchanged.
  const hero = useCardCopy('hero').c;
  if (lang !== 'ru') expect(hero).toBe(cardCopy[lang]);
  else {
    expect(hero.heroTitle).toBe('Карта для повседневных покупок по всему миру');
    expect(hero.heroLead).toBe('Оплачивайте покупки, подписки и сервисы, снимайте наличные в банкоматах по всему миру и свободно используйте криптоактивы в реальной жизни.');
    const changed = Object.keys(hero).filter(key => hero[key] !== cardCopy.ru[key as keyof typeof cardCopy.ru]);
    expect(changed.sort()).toEqual(['heroLead', 'heroTitle']);
  }
  expect(read('src/pages/crypto-card-final/components/Hero.tsx')).toContain("useCardCopy('hero')");
});

test('hero-only framing leaves the approved Homepage SVG byte-exact', () => {
  const html = renderToStaticMarkup(React.createElement(watch.WatchCardVisual, { framing: 'homepage' }));
  // Captured from origin/main 78bc5f4 before this isolated /card change.
  expect(createHash('sha256').update(html).digest('hex'))
    .toBe('2c7ed7056649604f2ce09dd835e41202620ec2f8dab84058c2780eeb2efe8078');
  expect(html).not.toContain('data-watch-hero-');
});

test('product hero feathers only the backdrop and preserves skin/nail landmarks', () => {
  const html = renderToStaticMarkup(React.createElement(watch.WatchCardVisual, { framing: 'hero' }));
  expect(html).toContain('viewBox="440 0 1008 1086"');
  expect(440 + 1008).toBe(1448); // Full original right and bottom edge.
  expect(html.match(/<image /g)).toHaveLength(1);
  expect(html.match(/<circle[^>]*fill="url\(#[^)]+-badge-opacity\)"/g)).toHaveLength(10);
  const island = (name: string) => html.match(new RegExp(`<ellipse data-watch-${name}="true" cx="(\\d+)" cy="(\\d+)" rx="(\\d+)" ry="(\\d+)"`))!.slice(1).map(Number);
  const islands = ['hero-wrist', 'hero-fingers', 'left-wrist-opacity'].map(island);
  // Actual source-photo landmarks: upper arm, right fingers/nails and left wrist.
  for (const [x, y] of [[1410, 0], [1410, 90], [1447, 660], [1380, 720], [1420, 830], [1210, 975], [1330, 1030], [1310, 1085], [520, 650], [535, 755], [570, 880]]) {
    expect(Math.min(...islands.map(([cx, cy, rx, ry]) => Math.hypot((x - cx) / rx, (y - cy) / ry)))).toBeLessThan(.88);
  }
  const product = renderToStaticMarkup(React.createElement(watch.WatchCardVisual));
  const chf = (markup: string) => markup.match(/<g data-watch-badge="CHF"[\s\S]*?<\/g>/)![0];
  expect(chf(html)).toBe(chf(product));
  expect(html).not.toMatch(/filter=|feGaussianBlur|clipPath|transform=|preserveAspectRatio="none"/);
  const hero = read('src/pages/crypto-card-final/components/Hero.tsx');
  expect(hero).not.toMatch(/voltex-grid|fine-noise|vc-blur/);
  expect(hero).toContain('voltex-watch-globe.png');
  expect(hero).not.toContain('clamp(2.4rem,5.6vw,5.25rem)');
  const css = read('src/pages/crypto-card-final/crypto-card.css');
  const scoped = css.match(/\/\* \/card hero only[\s\S]*?(?=@media \(prefers-reduced-motion)/)![0];
  expect(scoped).toContain('.crypto-card-page .vc-card-hero');
  expect(scoped).toContain('object-fit: contain');
  expect(scoped).toContain('calc(15.5 * var(--u))');
  expect(scoped).toContain('calc(17 * var(--u))');
  expect(scoped).toContain('calc(13.25 * var(--u))');
  expect(scoped).toContain('calc(16 * var(--u))');
  expect(scoped).toContain('calc(56 * var(--u)) 0 calc(116 * var(--u))');
});

test.each([228, 320])('shared Homepage card at %spx renders the real approved master with automatic height', width => {
  const html = renderToStaticMarkup(React.createElement(home.HomeCryptoCard, { width }));
  expect(html).toContain(master.CARD_MASTER.black);
  expect(html).toContain('alt="VOLTEX Black Signature"');
  expect(html).toContain('width:100%;height:auto;object-fit:contain');
  expect(html).not.toMatch(/voltex-card-dark|voltex-cards-phone/);
});

test('hero uses the reference wrist artwork without distorting its watch or circular badges', () => {
  const html = renderToStaticMarkup(React.createElement(cinematic.CinematicCardScene, { kind: 'hero', label: 'VOLTEX Card' }));
  expect(html).toContain('data-card-cinematic="wrist-watch"');
  expect(html).toContain(watch.WATCH_CARD_IMAGE);
  expect(html).toContain('preserveAspectRatio="xMidYMid meet"');
  expect(html).not.toMatch(/clipPath|transform=|slice|preserveAspectRatio="none"|feGaussianBlur/);
  expect(html).toContain('data-watch-edge-mask="true"');
  expect(html).toContain('data-watch-badge="CHF"');
  expect(html).toContain('viewBox="440 0 1008 1086"');
  expect(html).toContain('width="1448" height="1086"');
  const png = readFileSync(resolve(frontend, `public${watch.WATCH_CARD_IMAGE}`));
  expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1448, 1086]);
  // Byte-exact owner original: no regenerated wrist, card or badge pixels.
  expect(createHash('sha256').update(png).digest('hex')).toBe('e853ff967008a4d1661ca029fbacb8b0a2531bc9fc4657b18922e760fea3f16b');
  expect(read('src/pages/crypto-card-final/crypto-card.css')).not.toContain('aspect-ratio: 800 / 1150');
  expect(renderToStaticMarkup(React.createElement(cinematic.CinematicCardScene, { kind: 'final', label: 'VOLTEX Card' })))
    .toContain(master.CARD_MASTER.black);
});

test.each(['pos', 'atm'])('%s presents the unchanged Black Signature master without stretching or hiding the ATM card face', kind => {
  const { CardScene } = evaluate('src/pages/crypto-card-final/components/CardScene.tsx', {
    './VoltexCard': master,
    '../useCardCopy': { useCardCopy: () => ({ c: { paymentAlt: 'POS', atmAlt: 'ATM' } }) },
  });
  const html = renderToStaticMarkup(React.createElement(CardScene, { kind }));
  expect(html).toContain(`data-payment-scene="${kind}"`);
  expect(html).toContain(`data-card-slot="black-signature-${kind}"`);
  expect(html.match(new RegExp(master.CARD_MASTER.black, 'g'))).toHaveLength(1);
  expect(html).toContain('maskUnits="userSpaceOnUse"');
  const cardGroup = html.match(new RegExp(`<g[^>]*data-card-slot="black-signature-${kind}"[^>]*>`))![0];
  if (kind === 'atm') expect(cardGroup).not.toContain('mask=');
  else expect(cardGroup).toContain('mask=');
  expect(html).toContain('viewBox="106 78 1369 834" preserveAspectRatio="xMidYMid meet"');
  const size = html.match(/<svg width="([\d.]+)" height="([\d.]+)" viewBox="106 78 1369 834"/);
  expect(size).not.toBeNull();
  expect(Number(size![1]) / Number(size![2])).toBeCloseTo(1369 / 834, 10);
  expect(html).not.toMatch(/preserveAspectRatio="none"|matrix\(|skew|voltex-card-dark/);
  // The source frame and the card share the same responsive coordinate system.
  expect(html).toContain('viewBox="0 0 1200 896" preserveAspectRatio="xMidYMid slice"');
});

test('all active frontend modules are free of the superseded card art and phone backgrounds', () => {
  const files = (dir: string): string[] => readdirSync(resolve(frontend, dir), { withFileTypes: true })
    .flatMap(entry => entry.isDirectory() ? files(dir + '/' + entry.name) : [dir + '/' + entry.name]);
  const active = files('src').filter(file => /\.(tsx|ts|css)$/.test(file) && !file.includes('__tests__'));
  expect(active.filter(file => /voltex-card-dark\.png|voltex-cards-phone-(hero|register)\.webp/.test(read(file)))).toEqual([]);
});

test('Homepage uses unchanged official payment branding and consistent product-specific artwork', () => {
  const icons = read('src/pages/home/CardBenefitIcon.tsx');
  const section = read('src/pages/home/HomeCardSection.tsx');
  expect(section).not.toMatch(/BrainCircuitIcon|FingerprintIcon|GlobeIcon|LandmarkIcon|function AppleMark/);
  expect(section).toContain('<CardBenefitIcon kind={key}');
  expect(icons).toContain('SiOpenai');
  expect(icons).toContain('/cards/crypto-card-final/apple-pay-mark.svg');
  expect(createHash('sha256').update(readFileSync(resolve(frontend, 'public/cards/crypto-card-final/apple-pay-mark.svg'))).digest('hex'))
    .toBe('66baf110b86c1f1ae01a0e28985970d3827465e6aba6be54d5142a6d1eaa803c');
});

test.each(Object.keys(cardCopy) as (keyof typeof cardCopy)[])('%s hero keeps localized artwork and isolates the Russian /card copy from Homepage', lang => {
  const c = cardCopy[lang];
  const heroCopy = lang === 'ru' ? { ...c, ...cardHeroCopyRu } : c;
  expect(cardCopy.ru.heroTitle).toBe('Трать крипту по всему миру');
  if (lang !== 'ru') expect(c.heroTitle).not.toMatch(/[А-Яа-я]/);
  const section = evaluate('src/pages/home/HomeCardSection.tsx', {
    '../crypto-card-final/components/WatchCardVisual': watch,
    './CardBenefitIcon': { CardBenefitIcon: () => null },
    '../../lib/i18n': { useLanguage: () => ({ t: (key: string) => key }) },
    '../crypto-card-final/useCardCopy': { useCardCopy: () => ({ c }) },
    'react-router-dom': { Link: ({ children }: any) => React.createElement('a', null, children) },
  });
  const hero = evaluate('src/pages/crypto-card-final/components/Hero.tsx', {
    '../data/heroFeatures': { heroFeatures },
    '../useCardCopy': { useCardCopy: (scope?: string) => ({ c: scope === 'hero' ? heroCopy : c, lang }) },
  });
  for (const [Component, copy] of [[section.HomeCardSection, c], [hero.Hero, heroCopy]] as const) {
    const html = renderToStaticMarkup(React.createElement(Component));
    const heading = html.match(/<h[12][^>]*>(.*?)<\/h[12]>/)![1];
    expect(heading.replace(/<\/?span>/g, '')).toBe(copy.heroTitle);
    if (Component === hero.Hero) {
      expect(heading).toContain('<span>' + heroFeatures[lang].highlight + '</span>');
      expect(html).toContain('/cards/crypto-card-final/voltex-watch-globe.png');
      expect(html.match(/<li>/g)).toHaveLength(4);
      expect(html).toContain(copy.heroLead);
      expect(html).toContain('ChatGPT');
      expect(html).not.toMatch(/Spotify|YouTube/);
      if (lang === 'ru') expect(html).toContain('Netflix, ChatGPT, App Store и другие сервисы.');
    } else {
      expect(html.match(/data-card-cinematic="wrist-watch"/g)).toHaveLength(1);
      expect(html).toContain(watch.WATCH_CARD_IMAGE);
    }
    expect(html).not.toMatch(/two-cards-phone|voltex-smartwatch-scene|Тратьте|как фиат|BNB|XRP/);
  }
  expect(read('src/pages/crypto-card-final/components/Hero.tsx')).not.toContain("['USD', 'EUR', 'GBP', 'BTC', 'ETH', 'USDT']");
  const src = read('src/pages/crypto-card-final/components/WatchCardVisual.tsx');
  expect(src).not.toMatch(/fetch\(|useEffect|useAuth|useBalance|axios/);
});

test('approved wrist and local layout polish preserve every other Homepage copy, benefit and CTA', () => {
  const restored = read('src/pages/home/HomeCardSection.tsx').replace(/\r\n/g, '\n')
    .replace('<WatchCardVisual framing="homepage" />', '<WatchCardVisual />')
    .replace("import { useCardCopy } from '../crypto-card-final/useCardCopy';\n", '')
    .replace('  const { c } = useCardCopy();\n', '')
    .replace('gap-8 p-5 sm:p-7', 'gap-8 p-7')
    .replace('lg:gap-7 lg:py-9 lg:pl-3 lg:pr-6', 'lg:gap-6 lg:p-9')
    .replace('<div className="vx-home-card-artwork">\n              <WatchCardVisual />\n            </div>', '<WatchCardVisual />')
    .replace('className="space-y-5"', 'className="space-y-4"')
    .replace('h-[42px] w-[42px]', 'h-[34px] w-[34px]')
    .replace('className="min-w-0 leading-snug"', 'className="leading-snug"')
    .replace('text-[15px] font-semibold text-white', 'text-[13px] font-semibold text-white')
    .replace('mt-1 text-[13px] leading-[1.5] text-[#a7b0bd]', 'mt-[3px] text-[11.5px] text-home-muted')
    .replace("import { WatchCardVisual } from '../crypto-card-final/components/WatchCardVisual';", "import { HomeCryptoCard } from './HomeCryptoCard';")
    .replace('{c.heroTitle}', "{t('home.card.titleTop')}\n              <span className=\"block\">{t('home.card.titleBottom')}</span>")
    .replace('lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.35fr)_minmax(0,0.75fr)]', 'lg:grid-cols-[minmax(0,320px)_minmax(0,1fr)_minmax(0,300px)]')
    .replace('The same owner-approved wrist artwork as the Crypto Card hero.', 'The only animated card presentation on the homepage.')
    .replace('<WatchCardVisual />', '<HomeCryptoCard width={320} animated sweepDelay={3.5} hover className="max-w-full" />');
  // Preserve concurrent production 41979fb: Russian all-ATM copy and language selection.
  expect(createHash('sha256').update(restored).digest('hex'))
    .toBe('15a7af89cc43f8b921282754c21e9482cef08627e737fc8e5c0fa86a9ac524ad');
});

test('Homepage framing reveals original right/bottom fingers without changing the product-page artwork', () => {
  const product = renderToStaticMarkup(React.createElement(watch.WatchCardVisual));
  // Exact rendered /card SVG from starting branch 73fa20f, including CHF.
  expect(createHash('sha256').update(product).digest('hex'))
    .toBe('9f71e78afe79853b6d126bc573e3021c54b23e49ee9977a288523299359465eb');
  const html = renderToStaticMarkup(React.createElement(watch.WatchCardVisual, { framing: 'homepage' }));
  const viewport = html.match(/viewBox="([\d ]+)"/)![1].split(' ').map(Number);
  expect(viewport).toEqual([516, 80, 932, 1006]);
  expect(viewport[0] + viewport[2]).toBe(1448);
  expect(viewport[1] + viewport[3]).toBe(1086);
  expect(928 / viewport[2]).toBeGreaterThan(.995); // <0.5% watch scale change.
  expect(html).toMatch(/<mask[^>]*x="516" y="80" width="932" height="1006"/);
  expect(html).toMatch(/<mask[^>]*x="390" y="20" width="1058" height="1066"/);
  expect(html.match(/<circle[^>]*fill="url\(#[^)]+-badge-opacity\)"/g)).toHaveLength(10);
  const protection = html.match(/<ellipse data-watch-hand-opacity="true" cx="(\d+)" cy="(\d+)" rx="(\d+)" ry="(\d+)"/)!
    .slice(1).map(Number);
  const [cx, cy, rx, ry] = protection;
  // Source-photo landmarks: upper wrist, right fingers, each visible nail,
  // lower finger and watch/card. All fall in the full-opacity (not fade) core.
  for (const [x, y] of [[1410, 90], [1447, 660], [1380, 720], [1420, 830], [1210, 975], [1330, 1030], [1310, 1085], [1170, 530]]) {
    expect(Math.hypot((x - cx) / rx, (y - cy) / ry)).toBeLessThan(.88);
  }
  expect(html).toContain('offset=".88" stop-color="white"');
  expect(html).toContain('offset="1" stop-color="white" stop-opacity="0"');
  expect(html).toContain('overflow:visible');
  const leftWrist = html.match(/<ellipse data-watch-left-wrist-opacity="true" cx="(\d+)" cy="(\d+)" rx="(\d+)" ry="(\d+)"/)!
    .slice(1).map(Number);
  const [lx, ly, lrx, lry] = leftWrist;
  for (const [x, y] of [[520, 650], [535, 755], [570, 880]]) {
    expect(Math.hypot((x - lx) / lrx, (y - ly) / lry)).toBeLessThan(.88);
  }
  // Upper-left baked-in slogan stays outside the new opacity island.
  expect(Math.hypot((510 - lx) / lrx, (522 - ly) / lry)).toBeGreaterThan(1);
  expect(html).not.toMatch(/clipPath|transform=|filter=|slice|preserveAspectRatio="none"/);
  expect(html.match(/<g data-watch-badge="CHF"[\s\S]*?<\/g>/)![0])
    .toBe(product.match(/<g data-watch-badge="CHF"[\s\S]*?<\/g>/)![0]);
});

test('Homepage reveals existing upper/left backdrop while keeping old photo lettering hidden', () => {
  const html = renderToStaticMarkup(React.createElement(watch.WatchCardVisual, { framing: 'homepage' }));
  const islands = ['top', 'left'].map(side => html.match(new RegExp(`<ellipse data-watch-${side}-background="true" cx="(\\d+)" cy="(\\d+)" rx="(\\d+)" ry="(\\d+)"`))!.slice(1).map(Number));
  expect(islands).toEqual([[930, 200, 415, 180], [650, 790, 260, 290]]);
  const radius = (x: number, y: number, [cx, cy, rx, ry]: number[]) => Math.hypot((x - cx) / rx, (y - cy) / ry);
  // Marked backdrop: above the USD/crypto orbit and beside the sleeve.
  for (const [x, y] of [[820, 65], [1010, 65], [445, 790], [450, 875]]) {
    expect(Math.min(...islands.map(island => radius(x, y, island)))).toBeLessThan(.88);
  }
  // Conservative bounding rectangles around the original external logo/slogan.
  for (const [x1, y1, x2, y2] of [[60, 270, 405, 320], [60, 390, 515, 532]]) {
    for (const [cx, cy, rx, ry] of islands) {
      const x = Math.max(x1, Math.min(cx, x2));
      const y = Math.max(y1, Math.min(cy, y2));
      expect(radius(x, y, [cx, cy, rx, ry])).toBeGreaterThan(1);
    }
  }
  const product = renderToStaticMarkup(React.createElement(watch.WatchCardVisual));
  expect(product).not.toMatch(/data-watch-(top|left)-background/);
  expect(html.match(/<image /g)).toHaveLength(1);
});

test('Homepage CHF backdrop joins the left contour without exposing old lettering or painting over the photo', () => {
  const html = renderToStaticMarkup(React.createElement(watch.WatchCardVisual, { framing: 'homepage' }));
  const [cx, cy, rx, ry] = html.match(/<ellipse data-watch-chf-background="true" cx="(\d+)" cy="(\d+)" rx="(\d+)" ry="(\d+)"/)!.slice(1).map(Number);
  expect(cx - rx).toBe(516); // Source slogan ends at x=515.
  expect(Math.hypot((535 - cx) / rx, (510 - cy) / ry)).toBeLessThan(.88);
  expect(html).toContain('gradientUnits="userSpaceOnUse" x1="473" y1="465" x2="539" y2="483"');
  expect(html).toContain('d="M594 150 C555 245 540 304 518 374 C485 474 447 588 418 690 L660 690 L700 150Z"');
  expect(html.indexOf('<path data-watch-left-contour')).toBeLessThan(html.indexOf('<image '));
  expect(html.match(/<image /g)).toHaveLength(1);
  const product = renderToStaticMarkup(React.createElement(watch.WatchCardVisual));
  expect(product).not.toMatch(/data-watch-chf-background|left-contour/);
});

test('edge opacity replaces the photo frame without changing any other Homepage CSS', () => {
  const html = renderToStaticMarkup(React.createElement(watch.WatchCardVisual));
  expect(html).not.toMatch(/border-radius|filter=|feGaussianBlur/);
  expect(html).toContain('offset=".16" stop-color="white"');
  expect(html).toContain('offset=".84" stop-color="white"');
  expect(html).toContain('offset=".88" stop-color="white"');
  expect(html.match(/data-watch-badge=/g)).toHaveLength(1);
  expect(html).toContain('fill="#ce263b"');
  expect(html).toContain('stop-color="#1B1D22"');
  expect(html).toContain('stop-color="#6F2634"');
  const css = read('src/pages/home/home.css').replace(/\r\n/g, '\n');
  const local = css.match(/\/\* Homepage Card promo only\.[\s\S]*?(?=\/\* --- ambient hero lighting ---)/)![0];
  expect(local).toContain('.vx-home .vx-home-card-artwork');
  expect(local).not.toContain('vx-home-card-artwork::after');
  expect(local).toContain('overflow: visible');
  expect(local).not.toMatch(/filter:|mask-image:|transform:|url\(/);
  expect(createHash('sha256').update(css.replace(local, '')).digest('hex'))
    .toBe('f2e53a7bd3f0d3e61d5f71d9d12d45ac3bde9149930747d1019b102b70a4f23b');
});

test.each(['world', 'apple', 'ai', 'atm', 'privacy'])('%s uses one consistent decorative icon frame without added visible text', kind => {
  const { CardBenefitIcon } = evaluate('src/pages/home/CardBenefitIcon.tsx');
  const html = renderToStaticMarkup(React.createElement(CardBenefitIcon, { kind }));
  expect(html).toContain('aria-hidden="true" class="vx-home-card-benefit-icon"');
  if (kind === 'apple') expect(html).toContain('/cards/crypto-card-final/apple-pay-mark.svg');
  else expect(html).toContain('<svg');
  if (['world', 'atm', 'privacy'].includes(kind)) expect(html).toContain('stroke-width="1.65"');
  // The official OpenAI SVG keeps its non-visible <title> within aria-hidden.
  expect(html.replace(/<title>.*?<\/title>/g, '').replace(/<[^>]+>/g, '')).toBe('');
});

test('retained registration card artwork still renders its intact masters and expense phone', () => {
  const registration = evaluate('src/pages/auth-shell/RegistrationCardVisual.tsx', {
    '../crypto-card-final/components/VoltexCard': master,
  });
  // The approved aircraft auth design no longer uses this composition. Keep
  // protecting the retained artwork itself instead of pinning auth to it.
  const html = renderToStaticMarkup(React.createElement(registration.RegistrationCardVisual));
  expect(html.match(/data-registration-card-composition="two-cards-phone"/g)).toHaveLength(1);
  expect(html.match(/data-product="smartphone"/g)).toHaveLength(1);
  for (const path of Object.values(master.CARD_MASTER) as string[]) expect(html.split(path)).toHaveLength(2);
  expect(html.match(/data-phone-expense=/g)).toHaveLength(3);
  expect(html).not.toContain('preserveAspectRatio="none"');
});

test('the approved aircraft auth shell hosts real route forms and shared support/legal controls', () => {
  const shell = evaluate('src/pages/auth-shell/AuthShell.tsx', {
    './auth-shell.css': {},
    './auth-form-premium.css': {},
    '../../components/Logo': { Logo: () => null, LogoMark: () => null },
    '../../components/LanguageSwitcher': { LanguageSwitcher: () => React.createElement('button', null, 'LANGUAGE') },
    '../../lib/i18n': { useLanguage: () => ({ t: (key: string) => key }) },
    '../../lib/supportWidget': { openSupportWidget: jest.fn() },
    'react-router-dom': { Link: ({ children, to, ...rest }: any) => React.createElement('a', { href: to, ...rest }, children) },
  });
  const html = renderToStaticMarkup(React.createElement(shell.AuthShell, { children: 'REAL_ROUTE_FORM' }));
  expect(html).toContain('src="/auth/business-class-1440.webp"');
  expect(html).toContain('alt=""');
  expect(html).toContain('width="1440" height="2160"');
  expect(html).toContain('REAL_ROUTE_FORM');
  expect(html).toContain('LANGUAGE');
  expect(html).toContain('href="/legal/privacy"');
  expect(html).toContain('href="/legal/terms"');
  expect(html).not.toContain('authShell.communityCount');
  expect(html).toContain('authShell.lead');
  expect(html).toContain('srcSet="/auth/business-class-mobile.webp"');
  expect(html).not.toContain('two-cards-phone');
  expect(html).not.toContain('authShell.benefit.');
  expect(read('src/pages/register/RegisterPage.tsx')).toContain('<RegisterPanel />');
  expect(read('src/pages/AuthPage.tsx')).toContain('<AuthShell>');
});
