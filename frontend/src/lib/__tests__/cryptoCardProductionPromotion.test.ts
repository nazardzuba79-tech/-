import { createHash } from 'crypto';
import { restoreCopyCheckContext, restoreCopyCheckPage } from '../../../test-utils/copyDepositUx';
import { existsSync, readFileSync, readdirSync } from 'fs';
import { resolve } from 'path';
import { routeElement } from '../../../test-utils/sourceContracts';
import { cardBalanceYieldCopy } from '../../pages/crypto-card-final/data/cardBalanceYield';
import { readAllLocales } from '../../../test-utils/i18nSource';

const repository = resolve(__dirname, '../../../..');
const digest = (value: string | Buffer) => createHash('sha256').update(value).digest('hex');
const source = (file: string) => readFileSync(resolve(repository, file), 'utf8').replace(/\r\n/g, '\n');

// Original source 0a9c9022; owner-requested visual consistency updates only
// HomeCardSection/HomeCryptoCard/VoltexCard/CardScene/CinematicCardScene fingerprints.
// Application state, existing masters and unchanged sources retain their
// original hashes. The later released balance-yield section is checked below
// by its explicit translated copy and currency bindings.
// Owner-requested /card hero polish advances only its scoped RU copy, hook,
// hero markup/composition and CSS. Shared/Homepage output is frozen separately
// by cryptoCardVisualConsistency; no product data or other sections change.
// Owner-requested fee clarification advances only FeesSection, its seven
// dictionaries and the existing FAQ answer binding. All eligibility,
// application, hero markup and unrelated-source fingerprints remain frozen.
// Dec 12 /card layout: only Hero, its text, styling and the supplied watch/globe scene change.
const approvedCardSources: Record<string, string> = {
  "frontend/src/pages/crypto-card-final/data/heroFeatures.ts": "43d207573f3569b4c3a19e56a48ff69fcf531bad0f9381cba7961622b194171b",
  "frontend/src/pages/crypto-card-final/CardApplication.tsx": "3e7e7df0b2d344e05813f97c7f473fa127d833ed1c59e7cabebb9b72373e85f7",
  "frontend/src/pages/crypto-card-final/cardApplicationState.ts": "526e909eb7b161ee41bffdf474e1412082ce991d20a6b43e9cb54c8ed1913042",
  "frontend/src/pages/crypto-card-final/crypto-card.css": "37bce01ded08d6f9e683eb14afde065f25ffc932871c4bc35268ce313614c1d4",
  "frontend/src/pages/crypto-card-final/useCardCopy.ts": "15c6a83116b08528e6bbd471d655017fa91551bb6a47291269911050f612f015",
  "frontend/src/pages/crypto-card-final/components/AtmSection.tsx": "f8a4b6fc7fa72c11d483954e4aae81499467e14bcfd992e0ae97685241952fd6",
  "frontend/src/pages/crypto-card-final/components/BrandMarks.tsx": "42c92d5892b537de7dd079a0ce857fd73362954e0b3e2d16bc2239b6f9849478",
  "frontend/src/pages/crypto-card-final/components/CardChoiceSection.tsx": "50e8c8a385bf676ddd47a114364c386a0b2ceb4c643f92f9efa7473b13fb0751",
  "frontend/src/pages/crypto-card-final/components/CardScene.tsx": "969b6529631e9f1447509f40b164093ee8972be353bcb713cef543cca2495455",
  "frontend/src/pages/crypto-card-final/components/CinematicCardScene.tsx": "ab3ad04cd59d51f99fa49e07386a137e9bbd344f4973abcff70ca82ae21d4e5c",
  "frontend/src/pages/crypto-card-final/components/ControlSecuritySection.tsx": "08973402bfa700cccf851a4406fd3d42da81843fb7189fd1b3319c4ca0245203",
  "frontend/src/pages/crypto-card-final/components/CurrencyMarks.tsx": "da410cf0811f2671e394a997546fc27889f3f5ae0cce7cc2e9101114debc0e38",
  "frontend/src/pages/crypto-card-final/components/FaqSection.tsx": "cf38dd5e7db1820e9cce6a66f71ae2c264f6737a25f12f97f1e42a0a82cda1e1",
  "frontend/src/pages/crypto-card-final/components/FeesSection.tsx": "b9f82e00e44847a36fed6c007ddccf2db8c6ba0f09afe0cc120d6cfd7450bf37",
  "frontend/src/pages/crypto-card-final/components/FinalCtaFooter.tsx": "64682b2e76f1251aae617614cb434979fbf501036f5765c8eb5826a575b22b12",
  "frontend/src/pages/crypto-card-final/components/GlobalUseSection.tsx": "4c525768116bd5300e2897665d70833625e4b050df2668d76f500888f83a18a6",
  "frontend/src/pages/crypto-card-final/components/Header.tsx": "6e3337f6e583b561937637baa54b0ee8b83134d5759a70e5ea0e3abec66eb2b0",
  "frontend/src/pages/crypto-card-final/components/Hero.tsx": "c2f9feb8ffbb1a011866839ceaab4e4f6279d9eb76f97ec6e768a18eab57e761",
  "frontend/src/pages/crypto-card-final/components/HowItWorksSection.tsx": "6fb8bd0b9fc6af6f40487987f485d0201afca1836daa44565918b2bd2963d11f",
  "frontend/src/pages/crypto-card-final/components/PaymentSection.tsx": "30c9fe4f0895c27a4770c520c3edf60d0f552562d05a6ea5dde29283758901d8",
  "frontend/src/pages/crypto-card-final/components/ServiceChip.tsx": "85a7c7c55734cced6406ff4e61c42ab6c78b5402f7e9618a5f9fe1f8095884ee",
  "frontend/src/pages/crypto-card-final/components/SubscriptionsSection.tsx": "5037f35ab7aea8087b23706cc99ac9fbe356011ef872a395f2dc3f120a0d917d",
  "frontend/src/pages/crypto-card-final/components/VoltexCard.tsx": "9ad5f670186e370e1a5d0bf2c0ff21650017a59387d5e746e89361933367b19f",
  // Preserve concurrent production f183f77: Russia and all-ATM wording only.
  "frontend/src/pages/crypto-card-final/data/cardCopy.ru.ts": "166495c5c9c652bef47ba90ce3c11915744707f4008e0bd118ae69dff66a347e",
  "frontend/src/pages/crypto-card-final/data/cardCopy.ts": "10a568929e79f3819824c60b90edc7ca864d9897a2c64fe59c8e09570ee6a4fc",
  // Owner-requested 2026-10-10: remove external-provider caveat from Card marketing; keep VOLTEX 0% fees.
  // Preserve owner copy cleanup already on starting main bd41a81.
  "frontend/src/pages/crypto-card-final/data/cardCopyTranslations.ts": "f160d3e49ba3d85d620ecbe9248ebbae3e13152d102efe28604c26465b2a1734",
  "frontend/src/pages/crypto-card-final/data/currencies.ts": "bdaa4ad2d7dfb2343c6c9d8bfb0f3ec717c9dc929febba27f93d1948b12ceba7",
  "frontend/src/pages/crypto-card-final/data/faq.ts": "4e3ad7d15ffc829c3d98015fde68f4d491a8ca65584e2db35264c500736776d9",
  "frontend/src/pages/crypto-card-final/data/products.ts": "f60770553a97b8fc0784247d0380919327fa998661e62cffe88681d92bf45c29",
  "frontend/src/pages/crypto-card-final/data/services.ts": "05e4d374f148d62bd4e24f6e757077eb1245b45f77bc246718356239795e1862",
  "frontend/src/pages/CardPage.tsx": "a6fb72e68a9edc6860edc2f49de4d374efc32f917b0e5ad43059b9e8853cf285",
  "frontend/tailwind.crypto-card.config.js": "d2021c8b7de7d4be48d0a42f5902cfef95d3cbd03fa70bc5f457c99946953c53"
};
// Keep byte locks for unchanged collateral sources. Whole App/Nav/Home/Copy
// freezes from the original Card promotion predate the accepted route splitting,
// market snapshots, terminal navigation and Copy performance releases. Their
// current behavior is tested in dedicated suites; Card ownership is asserted
// below rather than treating every later product change as a Card regression.
const preservedMainSources: Record<string, string> = {
  "frontend/src/components/Footer.tsx": "298af18d0b6bd6cfa722be2c70723d191527a1a8def1e7e468457304d8d7ad58",
  "frontend/src/pages/home/home.css": "ac7dc7590edc32493816c7abb1b9de908a4c123213d45c2633e30e7b86459154",
  "frontend/src/pages/home/HomeCardSection.tsx": "0a0d3a39815049ec05c48d8f7a1ec091bf6534fb31039ac8c2fc892b85dcae92",
  "frontend/src/pages/home/HomeCryptoCard.tsx": "221491b3828c82825beacf0373564047fd88733eaad39d5b5ed61154bacf6da3",
  "frontend/src/pages/home/HomeFaq.tsx": "8b16cfc5f4eaae8336485e3c91b61a5e554d8c139066fa6e06270498da05b676",
  "frontend/src/pages/home/HomeFooter.tsx": "c8c6058ce73c64e25ce799abfaa2e856142973acf3d346949f9a2e11f8493730",
  "frontend/src/pages/home/HomeTicker.tsx": "07c91f993f4428f1ad5d79096b392071690726cbc5f5e9f9148f2775938c1d4d",
  "frontend/src/pages/home/PhonePreview.tsx": "919ebb21bbdae8eaf2588ba510ad36cc9d8cd75c66f6c2c802d73ec0771327d6",
  "frontend/src/pages/home/Reveal.tsx": "a5f24c251d116ee8b12de0887853a8d019ba53dc3a75e9523b527bc295888317",
  "frontend/src/pages/copy-trading-bolt/CopyEligibilityContext.tsx": "1bfbc017c8009081addcc710f72dcc49a86347e05ccc5e04b857c9465db15240",
  "frontend/src/pages/copy-trading-bolt/demoPerformance.ts": "1339781ee31f193dcd7f7fe4a5d8a9257383cf4e0c8a29ffca69101d7cb6bead",
  "frontend/src/pages/copy-trading-bolt/FeaturedAvatarContext.tsx": "08d27c9108d4b5e0d0cd972cc1d7739ccba71c545bdb85bcc3ffebe5ddc633bd",
  "frontend/src/pages/copy-trading-bolt/KseniaReview.css": "fd12204a82592875691f06aa00400fa98ee3a75ea9257bd30dc825a435218134",
  "frontend/src/pages/copy-trading-bolt/TraderAvatarArt.tsx": "6fa00d21147656ac4ec0a56ee908bb1f1a05f777cbaf2044a7866c2bd11f51d7",
  // Owner-approved PR #536: four initial avatars gain vector emblems and
  // locked aliases gain stable mark/palette identities. Art-only baseline
  // a94b5479; every other collateral/financial fingerprint stays unchanged.
  "frontend/src/pages/copy-trading-bolt/traderVisuals.ts": "4a266d99fbd5a9367777489cf437cab264138b410abfc4ace641f4ad1e9ba1c4",
  "frontend/src/pages/copy-trading-bolt/useCopyLists.ts": "322cc598e49f4d64a3d058d0d8f232ddce43e5ce3e604bfd88de7cd9cac10480",
  "frontend/src/lib/dailyReturnChart.ts": "6f6e1c0394cc3c581dac03b6b2e7e2ffb4dd49fa85454135bf667c7dc82f6407",
  "frontend/src/lib/copyTradingMoney.ts": "1d29908f9517ed1f9de08965fc84cda4d39c29577dbba5dce62b50488d7da539"
};
const approvedAssets: Record<string, string> = {
  "voltex-sub-cinema.gif": "cb48faf216aa953d80717842f65d0c0f86a32575ebc8e5d7a2bcc1e6cf0af5f9",
  "voltex-sub-cinema.webp": "1d2937dc69acaffb2e945d3435f5fe6309ac2f7b751480b8d27d6c7933d5f424",
  "voltex-sub-desk.webp": "ba12055f2166959489d075d6fd8c319a775c51ed343035719c48eac16c3a9a30",
  "voltex-sub-editor.gif": "42b20634f15ad99cefc703db8f8b02a38fdd16b5c32ae7d31dcaa937119d443c",
  "voltex-sub-editor.webp": "b74c0388c4aef36c3e0edb1aabaed1b1676467cfeb1b4bfb97228433713aab7a",
  "voltex-sub-markets.gif": "cf7fc04e8451ac7bbd993a4387570fafc512c1f393d30e2a3208b92c9af7a0a9",
  "voltex-sub-markets.webp": "caa80264e4438ef91fef5b41be2c2df480e600a4b8703aa6679a7b5e1052784a",
  "voltex-atm-withdrawal.webp": "142928bed3059699d5b3ebbe889b949415c28dcb99298167951c50b67b12245b",
  "voltex-payment-terminal.webp": "df03c8cec4d36d2dca5fb9282fd30dde9e0b6d9cab38999fc0d218e34edc394b",
  "voltex-watch-globe.png": "8f987a8234d0be6b29c868733f5b9f8796bea065c50b5b49a6738fc8413ef605",
  "voltex-watch-wrist-original.png": "e853ff967008a4d1661ca029fbacb8b0a2531bc9fc4657b18922e760fea3f16b",
  "voltex-watch-wrist-ruby.png": "e4814c093ff27b9ad8d2f0a5a44ba7ea6fab5b1c67ddd539bbc373bac4a1b22e",
  "voltex-watch-wrist-final.png": "ac18b001ae9bb5f370efae95953c7d6deda508679882b4220b7b687e41b39013",
  "apple-pay-mark.svg": "66baf110b86c1f1ae01a0e28985970d3827465e6aba6be54d5142a6d1eaa803c",
  "voltex-smartwatch-scene.png": "da2478a366d97498fb698cdb5b3f2f3663c7d4691e9accbd42553eb9fd14427e",
  "5165f22b-08e6-4b9b-83eb-d4b778cc9aad.jpg": "d67bb871ba92b31d5da246599d8521933b29e1d7b5aa78a8e2e9fcd98c1e5d45",
  "a71588d4-cbfc-4255-88c2-66a8977c28fe.jpg": "dcee9a1931938098794285596629337731ce7b1aee44bb0e09ac123c2a457c6c",
  "beb1109b-fa4d-4739-804c-6e1cb6d5d170.jpg": "d284af848b57b39e253c8690221ea2bccd2098c270efcebb7fc65f61f881c5f1",
  "cef11d73-5081-4f82-879c-1d5ef1391f70.jpg": "43a16892ef7ec21042602b1ba2be36aabd65ae6d60b6a4dd04327a7baa531905",
  "e02dd952-015e-4a66-851e-4561ff0cc446.jpg": "0680c82ef237c561c28d1b8888a700641e5dc3a4767da8a578c9c76ad172a4d7",
  "f944ce76-d7cd-444f-bc2a-3e651c76b609.jpg": "1e5342a4cf670b59c1c972044fc75d5cb2162c5c80f8a22f38b580d8ce6cbf5a",
  "financial-times.svg": "19160f4ccb49eacfff409322bdb03cee1549cbca5d550866219cd079c67b494d",
  "fraunces-500.ttf": "0c2fad18ed36cc400041f1e281ee79954a329b345caffc38dfaa3bb8bcef57de",
  "Fraunces-OFL.txt": "bdf4c22802eaf804f998195871c6b8938aac2ac14b2d78a8bd66a6f1eced833b",
  "voltex-black-signature-final.png": "494de1377e5fb5ae1108398a1788cd6b98981215b6315edc4aea0cc54f4a3ad1",
  "voltex-black-signature-final.webp": "a898845c6893403c920348008e2e5513f8707e7fcefe92cfa03438099eabfa16",
  "voltex-cards-phone-hero.webp": "fbf933426bcdcab2862cd243d7aa934f37549ffa536112d1a99ab11e3d0ec6d1",
  "voltex-cards-phone-register.webp": "9cccc9c8a524e8dfa31982f43d6569b820dbd15ea945194c0eacfd84e29d2ab5",
  "voltex-titanium-final.png": "b4d69e2b18dd4459127ecedcd21876a569275bc83e9878a54466dfc6737195f8",
  "voltex-titanium-final.webp": "de32c9f131bbd9b0ff867882012b258699f21526f624af708658f6b87683a2d5"
};

test('selective Card promotion preserves the exact approved page, composition, copy and state machine', () => {
  for (const [file, expected] of Object.entries(approvedCardSources)) {
    expect({ file, sha256: digest(source(file)) }).toEqual({ file, sha256: expected });
  }
});

test('all approved masters and the product presentation assets are byte-exact and no superseded source compositions are published', () => {
  const directory = resolve(repository, 'frontend/public/cards/crypto-card-final');
  expect(readdirSync(directory).sort()).toEqual(Object.keys(approvedAssets).sort());
  for (const [file, expected] of Object.entries(approvedAssets)) {
    expect({ file, sha256: digest(readFileSync(resolve(directory, file))) }).toEqual({ file, sha256: expected });
  }
  expect(Object.keys(approvedAssets)).toHaveLength(30);
  expect(existsSync(resolve(directory, 'voltex-cards-phone-hero-source.png'))).toBe(false);
  expect(existsSync(resolve(directory, 'voltex-cards-phone-register-source.png'))).toBe(false);
});

test('unchanged collateral sources remain exact and the removed prelaunch wrapper stays absent', () => {
  for (const [file, expected] of Object.entries(preservedMainSources)) {
    let text = source(file);
    if (file === 'frontend/src/pages/copy-trading-bolt/useCopyLists.ts') {
      // #644: reverse only the exact approved comment-only wording;
      // the original whole-file SHA remains the release integrity check.
      const current = "// Local browser-only favourites and watchlist. The historical \"following\"\n// storage key is retained so existing entries remain visible.\n// This is NOT an account-bound copy subscription and NEVER mirrors trades\n// or allocates capital. Server-authorized copy execution is separate.\n\n";
      const old = "// The two per-user lists the marketplace tabs are built on: traders the\n// user starred, and traders the user is actually copying. Both live in\n// localStorage so they survive a reload and a navigation away from the\n// page — the same approach the trade pages already use for favourite\n// pairs (see lib/pairList.ts).\n//\n// Following is deliberately NOT a synonym for \"starred\": starring is a\n// bookmark anyone can use, while following means capital is being copied,\n// which is why only an eligible account can add to it (see CopyButton).\n\n";
      const sync = "// Keep two open tabs in agreement — adding to the watchlist in one\n  // should appear in the other's watchlist tab\n  // the next time either one writes.";
      const oldSync = "// Keep two open tabs in agreement — copying a trader in one should show\n  // up in the other's Following tab rather than being silently overwritten\n  // the next time either one writes.";
      expect(text.split(current)).toHaveLength(2);
      text = text.replace(current, old);
      expect(text.split(sync)).toHaveLength(2);
      text = text.replace(sync, oldSync);
    }
    if (file === 'frontend/src/pages/copy-trading-bolt/CopyEligibilityContext.tsx') text = restoreCopyCheckContext(text);
    if (file === 'frontend/src/pages/home/HomeCardSection.tsx') {
      // The existing homepage framing opt-in is the only normalized change here.
      expect(text.split('<WatchCardVisual framing="homepage" />')).toHaveLength(2);
      text = text.replace('<WatchCardVisual framing="homepage" />', '<WatchCardVisual />');
    }
    if (file === 'frontend/src/pages/home/HomeTicker.tsx') {
      // The reviewed idle integration changes only the lifecycle source. Keep
      // the original complete quote/rendering digest after these four exact,
      // required substitutions; no new fingerprint or broad rewrite is accepted.
      const lifecycleChanges = [
        ["import { isBrowserInactive, addBrowserActivityListener, removeBrowserActivityListener } from '../../lib/browserActivity';\n", ''],
        ['const visible = () => node.dataset.hidden = String(isBrowserInactive());', 'const visible = () => node.dataset.hidden = String(document.hidden);'],
        ['addBrowserActivityListener(visible);', "document.addEventListener('visibilitychange', visible);"],
        ['removeBrowserActivityListener(visible);', "document.removeEventListener('visibilitychange', visible);"],
      ];
      for (const [current, original] of lifecycleChanges) {
        expect(text.split(current)).toHaveLength(2);
        text = text.replace(current, original);
      }
    }
    if (file === 'frontend/src/pages/home/HomeFooter.tsx') {
      // Authenticated-only Support removes the public contact entry. Restore only
      // that markup for the historical card-design fingerprint comparison.
      text = text.replace("import { Logo } from '../../components/Logo';\n\n", "import { Logo } from '../../components/Logo';\nimport { openSupportWidget } from '../../lib/supportWidget';\n");
      const closedLinks = '              </ul>';
      expect(text.split(closedLinks)).toHaveLength(2);
      text = text.replace(closedLinks, "                {/* Contact isn't a route — it opens the support chat that is\n                    already mounted on every page, for signed-out visitors\n                    too. A link would have had nowhere honest to point. */}\n                {col.titleKey === 'home.footer.support' && (\n                  <li>\n                    <button\n                      type=\"button\"\n                      onClick={openSupportWidget}\n                      className=\"text-left text-[12px] text-home-muted transition-colors duration-150 hover:text-white\"\n                    >\n                      {t('home.footer.contact')}\n                    </button>\n                  </li>\n                )}\n" + closedLinks);
      // Arbitrage moved under OTC. Restore the former product-link line only
      // for this historical card-design fingerprint comparison.
      const current = "      { labelKey: 'nav.copyTrading', to: '/copy-trading' },\n      { labelKey: 'nav.card', to: '/card' },";
      const original = "      { labelKey: 'nav.copyTrading', to: '/copy-trading' },\n      { labelKey: 'nav.arbitrage', to: '/arbitrage' },\n      { labelKey: 'nav.card', to: '/card' },";
      expect(text.split(current)).toHaveLength(2);
      text = text.replace(current, original);
    }
    if (file === 'frontend/src/components/Footer.tsx' || file === 'frontend/src/pages/home/HomeFooter.tsx') {
      // The new legal destination is the sole regulatory-page addition.
      const licenceLink = file === 'frontend/src/components/Footer.tsx'
        ? "          <Link to=\"/legal/licenses\" style={styles.link}>{t('licenses.title')}</Link>\n"
        : "      { labelKey: 'licenses.title', to: '/legal/licenses' },\n";
      expect(text.split(licenceLink)).toHaveLength(2);
      text = text.replace(licenceLink, '');
      // The knowledge hub adds footer links. Only these exact additions are
      // undone here so the older card-design digest remains comparable; every
      // other byte keeps the original digest.
      const helpLinks: [string, string][] = file === 'frontend/src/components/Footer.tsx'
        ? [["          <Link to=\"/academy\" style={styles.link}>\n            {t('nav.academy')}\n          </Link>\n          <Link to=\"/academy/faq\" style={styles.link}>\n            {t('help.tab.faq')}\n          </Link>\n", ''],
          // 2026-11-04: the class that lets index.css keep the footer clear of
          // the phone tab bar; the markup is otherwise the pinned one.
          ['    <footer className="site-footer" style={styles.footer}>\n', '    <footer style={styles.footer}>\n']]
        : [["    links: [\n      { labelKey: 'home.footer.helpCenter', to: '/academy/faq' },\n      { labelKey: 'nav.academy', to: '/academy' },\n    ],", "    links: [{ labelKey: 'home.footer.helpCenter', to: '/legal/support' }],"]];
      for (const [current, original] of helpLinks) {
        expect(text.split(current)).toHaveLength(2);
        text = text.replace(current, original);
      }
    }
    expect({ file, sha256: digest(text) }).toEqual({ file, sha256: expected });
  }
  expect(source('frontend/src/App.tsx')).not.toMatch(/PrelaunchApplication|PrelaunchNotice|CopyTradingNotice/);
  expect(existsSync(resolve(repository, 'frontend/src/components/PrelaunchNotice.tsx'))).toBe(false);
  expect(existsSync(resolve(repository, 'frontend/src/components/prelaunchNotice.css'))).toBe(false);
});

test('CopyTradingPage preserves the approved base except the exact display-only demo provider wiring', () => {
  // PR #536 authorizes exactly this import and wrapper around the existing
  // avatar/content tree. Normalize those three required lines only, then
  // compare all remaining bytes with fresh base 2e7acf15. This protects
  // marketplace data, financial adapters, routing and eligibility unchanged.
  let text = restoreCopyCheckPage(source('frontend/src/pages/CopyTradingPage.tsx'));
  const additions = [
    "import { StrategySocialProvider } from './copy-trading-bolt/StrategySocials';\n",
    '            <StrategySocialProvider identities={identities}>\n',
    '            </StrategySocialProvider>\n',
    "import { DemoRoiProvider } from './copy-trading-bolt/DemoRoiContext';\n",
    '            <DemoRoiProvider nazar={synthetic} ksenia={ksenia}>\n',
    '            </DemoRoiProvider>\n',
  ];
  for (const addition of additions) {
    expect(text.split(addition)).toHaveLength(2);
    text = text.replace(addition, '');
  }
  expect(digest(text)).toBe('920963c23a9da98710f0c4805455ddb7ba97eb9e4cababc6043d5b350d45f112');
});

test('eligibility normalization refuses unrelated state changes and preserves the deposit threshold', () => {
  const context = source('frontend/src/pages/copy-trading-bolt/CopyEligibilityContext.tsx');
  const page = source('frontend/src/pages/CopyTradingPage.tsx');
  // #644 removed the provider from this nonfinancial page. Mutate a live
  // normalization anchor instead of replacing text that is no longer present.
  const selection = 'useState<Trader>(nazarTrader)';
  expect(page).toContain(selection);
  expect(() => restoreCopyCheckPage(page.replace(selection, 'useState<Trader>(otherAccount)'))).toThrow();
  expect(digest(restoreCopyCheckPage(page.replace("setView('profile')", "setView('marketplace')"))))
    .not.toBe(digest(restoreCopyCheckPage(page)));
  expect(() => restoreCopyCheckContext(context.replace('eligible: known &&', 'eligible: true ||'))).toThrow();
  expect(digest(restoreCopyCheckContext(context.replace('= 10_000;', '= 9_000;'))))
    .not.toBe(preservedMainSources['frontend/src/pages/copy-trading-bolt/CopyEligibilityContext.tsx']);
});

test('the released currency section uses its translated balance-yield copy and unchanged currency assets', () => {
  const text = source('frontend/src/pages/crypto-card-final/components/CurrencySection.tsx');
  expect(text).toContain("import { cardBalanceYieldCopy } from '../data/cardBalanceYield'");
  expect(text).toContain('const yieldCopy = cardBalanceYieldCopy[lang]');
  expect(text).toContain('{yieldCopy.title}');
  expect(text).toContain('{yieldCopy.text}');
  expect(text).toMatch(/>12% <span[^>]*>USDT<\/span>/);
  expect(text).toMatch(/>9% <span[^>]*>EUR<\/span>/);
  expect(text).toContain("buildArc(fiatCurrencies, 'left')");
  expect(text).toContain("buildArc(cryptoCurrencies, 'right')");
  expect(text).toContain('<VoltexCard />');
  expect(Object.keys(cardBalanceYieldCopy).sort()).toEqual(['en', 'es', 'hi', 'ja', 'ko', 'ru', 'zh']);
  for (const copy of Object.values(cardBalanceYieldCopy)) {
    expect(copy.title.trim().length).toBeGreaterThan(0);
    for (const value of ['12%', '9%', 'USDT', 'EUR']) expect(copy.text).toContain(value);
  }
});

test('shared homepage and navigation entry points still lead to Card', () => {
  expect(source('frontend/src/components/Nav.tsx').match(/<Link to="\/card"/g)).toHaveLength(2);
  expect(source('frontend/src/pages/home/HomeHeader.tsx')).toContain("{ to: '/card', labelKey: 'nav.card' }");
  expect(source('frontend/src/pages/home/HomeCardSection.tsx').match(/to="\/card"/g)).toHaveLength(2);
});

test('Card remains an authenticated standalone route, independent of Spot terminal changes', () => {
  const cardRoute = routeElement(source('frontend/src/App.tsx'), '/card').replace(/\s+/g, '');
  expect(cardRoute).toBe('<RequireAuth><CardPage/></RequireAuth>');
  expect(source('frontend/src/pages/CardPage.tsx')).toContain('<FinalCtaFooter reviewOnly={reviewOnly} />');
  expect(source('frontend/src/pages/crypto-card-final/components/FinalCtaFooter.tsx')).toContain('<CardApplication reviewOnly={reviewOnly} />');
  const trade = source('frontend/src/pages/TradePage.tsx');
  expect(trade).not.toMatch(/import[^\n]+(?:CardApplication|CardPage|crypto-card-final)/);
  expect(trade).not.toMatch(/(?:getCardApplication|submitCardApplication)\s*\(/);
});

test('Card product branding stays unchanged while only seven navigation labels are shortened', () => {
  // The seven dictionaries in language order, exactly as they appeared in
  // the single file before the split. The 189 Card entries stay in that order;
  // only the approved short navigation labels are normalized below so the
  // unchanged digest still protects every other Card-related string.
  const text = readAllLocales();
  expect(text).not.toMatch(/^\s*'card\./m);
  // Snapshot only the reviewed Card/Home/Auth/support entry points, across all
  // seven dictionaries. The complete Card product dictionaries remain byte-exact
  // in approvedCardSources above. An unrelated Trade error label must not force
  // replacement of a whole-file i18n hash or invalidate these Card guarantees.
  // The separately approved aircraft auth design changes authShell.lead.
  // Exclude those seven hero paragraphs, while protecting every Card string.
  // This digest is computed from the same filtered entries of trusted main
  // c08127baa837b5288bd0febc1ce2dc20212044aa, before the auth redesign.
  const entries = text.split('\n').filter(line => /^\s*'(?:nav\.card|authShell\.(?:benefit\.)?card\.[^']+|home\.(?:card\.[^']+|cta\.getCard|faq\.[qa]6)|support\.subject\.CARD)':/.test(line)).map(line => line.trim());
  expect(entries).toHaveLength(189);
  const shortLabels = Array(7).fill("'nav.card': 'Card',");
  expect(entries.filter(line => line.startsWith("'nav.card':"))).toEqual(shortLabels);
  // Restore only the exact owner-approved navigation wording for the old digest;
  // all product, Home, Auth and support strings remain fully covered.
  const restored = entries.map(line => shortLabels.includes(line) ? "'nav.card': 'Crypto Card'," : line);
  expect(digest(restored.join('\n'))).toBe('b6548330beff12ac62e78ca35c4742f55e2872ad9c3bde3b0ed9e5880f17a6a4');
});

test('Card application shows server-backed eligibility progress without changing eligibility decisions', () => {
  const application = source('frontend/src/pages/crypto-card-final/CardApplication.tsx');
  expect(application).toContain('const action = ready ? cardApplicationAction(ready.data) : null;');
  expect(application).toContain('eligibility.verificationApproved');
  expect(application).toContain('eligibility.depositEligible');
  expect(application).toContain('eligibility.tradingVolumeEligible');
  expect(application).toContain('eligibility.qualifyingDepositUsd, 5000');
  expect(application).toContain('eligibility.qualifyingTradingVolumeUsd, 50000');
  expect(application).toContain('eligibility.depositValuationComplete');
  expect(application).toContain('eligibility.tradingVolumeValuationComplete');
  expect(application).toContain('const pct = done ? 100');
  expect(application).toContain("done ? \`≥ \${usd(Math.max(0, current))}\` : '—'");
  expect(application).toContain('// explain the server result to the customer; they never unlock the CTA.');
});

test('Card API uses normal authenticated backend requests without review or client eligibility branches', () => {
  const api = source('frontend/src/lib/api.ts');
  expect(api).toContain("getCardApplication: () => request<CardApplicationSnapshot>('/card/application/me')");
  expect(api).toContain("submitCardApplication: (product: CardProduct)");
  expect(api).toContain("method: 'POST', body: JSON.stringify({ product })");
  expect(api).not.toMatch(/getCardWaitlist|joinCardWaitlist|reviewReadPath|REVIEW_UNAVAILABLE|SpotPeriodReferences|getKseniaReview/);
  expect(api).toContain("getNazarCopyTrading:");
  expect(api).toContain("getKseniaCopyTrading:");
  expect(api).toContain("getCopyStrategyIdentities:");
});

test('only approved Card dependencies are added and the production build workflow remains unchanged', () => {
  const manifest = JSON.parse(source('frontend/package.json'));
  expect(manifest.scripts).toEqual({ dev: 'vite', build: 'tsc -b && vite build', preview: 'vite preview' });
  expect(manifest.dependencies['@icons-pack/react-simple-icons']).toBe('12.9.0');
  expect(manifest.dependencies['country-flag-icons']).toBe('1.6.20');
  expect(manifest.dependencies['framer-motion']).toBe('11.5.4');
  expect(existsSync(resolve(repository, 'frontend/src/lib/spotPeriodReturns.ts'))).toBe(false);
  expect(existsSync(resolve(repository, 'frontend/src/review/main.tsx'))).toBe(false);
});
