import { Link, useLocation } from 'react-router-dom';
import { useEffect, useId, useRef, useState } from 'react';
import { useLanguage } from '../lib/i18n';
import { TRADING_LINKS } from './HeaderDropdown';

/** Fixed mobile tab bar (v0-derived) — shown only below the same 860px
 * breakpoint the burger menu already uses (see .bottom-nav in index.css).
 * The burger menu still covers every route; this is a faster-access
 * shortcut for four sections; Trading opens the shared market choices. */
export function BottomNav() {
  const location = useLocation();
  const { t } = useLanguage();
  const [tradeOpen, setTradeOpen] = useState(false);
  const navRef = useRef<HTMLElement>(null);
  const tradeButton = useRef<HTMLButtonElement>(null);
  const panelId = useId();
  const surface = useSurfaceTone(navRef, location.pathname);
  useEffect(() => setTradeOpen(false), [location.pathname, location.search]);
  useEffect(() => {
    if (!tradeOpen) return;
    const closeOutside = (event: PointerEvent) => {
      if (!navRef.current?.contains(event.target as Node)) setTradeOpen(false);
    };
    document.addEventListener('pointerdown', closeOutside);
    return () => document.removeEventListener('pointerdown', closeOutside);
  }, [tradeOpen]);

  const ITEMS = [
    { to: '/wallet', label: t('nav.wallet'), icon: WalletIcon },
    { to: '/markets', label: t('nav.markets'), icon: MarketsIcon },
    { to: '/trade', label: t('nav.trade'), icon: TradeIcon },
    { to: '/settings', label: t('nav.profile'), icon: ProfileIcon },
  ];

  return (
    // gridTemplateColumns is derived from the list rather than written out:
    // it said repeat(5, 1fr) against four items, leaving a dead column on
    // the right. `display` is deliberately NOT set here — it belongs to the
    // media query in index.css, and an inline value would beat it (which is
    // exactly why this bar was showing on desktop).
    <nav
      ref={navRef}
      className="bottom-nav bottom-nav-liquid-glass"
      data-surface={surface}
      style={{ ...styles.nav, zIndex: tradeOpen ? 1001 : styles.nav.zIndex, gridTemplateColumns: `repeat(${ITEMS.length}, 1fr)` }}
      onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setTradeOpen(false); }}
      onKeyDown={event => {
        if (event.key === 'Escape' && tradeOpen) {
          event.preventDefault(); setTradeOpen(false); tradeButton.current?.focus();
        }
      }}
    >
      {tradeOpen && <div id={panelId} className="bottom-trading-panel" aria-label={t('nav.trade')}>
        <strong>{t('nav.trade')}</strong>
        {TRADING_LINKS.map(({ to, label, icon: Icon }) => {
          const active = to === '/trade?market=cfd'
            ? location.pathname === '/trade' && new URLSearchParams(location.search).get('market') === 'cfd'
            : to === '/trade'
              ? location.pathname === '/trade' && new URLSearchParams(location.search).get('market') !== 'cfd'
              : location.pathname === to || location.pathname.startsWith(to + '/');
          return <Link key={to} to={to} aria-current={active ? 'page' : undefined} onClick={() => setTradeOpen(false)}>
            <Icon size={20} aria-hidden="true"/><span>{t(label)}</span>
          </Link>;
        })}
      </div>}
      {ITEMS.map(({ to, label, icon: Icon }) => {
        const active = to === '/trade'
          ? ['/trade', '/futures', '/stocks'].some(path => location.pathname === path || location.pathname.startsWith(path + '/'))
          : location.pathname === to;
        if (to === '/trade') return <button key={to} ref={tradeButton} type="button"
          className="bottom-trading-trigger" aria-expanded={tradeOpen} aria-controls={panelId}
          style={{ ...styles.item, color: active ? 'var(--accent)' : 'var(--text-tertiary)' }}
          onClick={() => setTradeOpen(open => !open)}>
          <Icon active={active}/><span style={styles.label}>{label}</span>
        </button>;
        return (
          <Link key={to} to={to} style={{ ...styles.item, color: active ? 'var(--accent)' : 'var(--text-tertiary)' }}>
            <Icon active={active} />
            <span style={styles.label}>{label}</span>
          </Link>
        );
      })}
    </nav>
  );
}

type Tone = 'light' | 'dark';

const COLOUR = /(?:rgba?|hsla?|hwb|oklch|oklab|lch|lab|color)\([^()]*\)|#[0-9a-f]{3,8}\b/i;
const seen = new Map<string, [number, number, number, number] | null>();
let probe: CanvasRenderingContext2D | null | undefined;

/** First colour of a CSS background as [r, g, b, alpha]; null when there is
 * none. The browser does the conversion (a 1px canvas), so every notation a
 * page may use — rgb, oklch, color() — is read the same way. */
function firstColour(value: string): [number, number, number, number] | null {
  const found = COLOUR.exec(value)?.[0];
  if (!found) return null;
  if (seen.has(found)) return seen.get(found)!;
  if (probe === undefined) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 1;
    probe = canvas.getContext('2d', { willReadFrequently: true });
  }
  let colour: [number, number, number, number] | null = null;
  if (probe) {
    probe.clearRect(0, 0, 1, 1);
    probe.fillStyle = '#000';
    probe.fillStyle = found;
    probe.fillRect(0, 0, 1, 1);
    const [r, g, b, alpha] = probe.getImageData(0, 0, 1, 1).data;
    // The pixel holds the colour already multiplied by nothing (canvas stores
    // straight alpha), so a fully clear pixel simply means «no colour».
    colour = alpha ? [r, g, b, alpha / 255] : [0, 0, 0, 0];
  }
  seen.set(found, colour);
  return colour;
}

/** Everything painted at a point, top first, looking inside shadow roots too
 * (the bots page lives in one). */
function paintedAt(x: number, y: number, root: Document | ShadowRoot = document): Element[] {
  const out: Element[] = [];
  for (const el of root.elementsFromPoint(x, y)) {
    if (el.getRootNode() !== root) continue;
    if (el.shadowRoot) out.push(...paintedAt(x, y, el.shadowRoot));
    out.push(el);
  }
  return out;
}

/** Whether the page behind the bar is light or dark at one point. The bar is
 * frosted glass, so what is under it decides whether its icons can be read:
 * it was drawn for the dark pages only and went grey-on-grey on the light
 * ones (owner, 12 Dec 2026). Colours are blended top-down until the stack is
 * opaque; nothing painted means the site's dark base. */
function toneAt(x: number, y: number, bar: Element, minWidth: number): Tone {
  let r = 0, g = 0, b = 0, covered = 0;
  for (const el of paintedAt(x, y)) {
    if (bar.contains(el)) continue;
    // A chip or a button passing behind the bar is not the page's surface.
    if (el.getBoundingClientRect().width < minWidth) continue;
    const style = getComputedStyle(el);
    if (style.visibility === 'hidden' || Number(style.opacity) < 0.5) continue;
    const colour = firstColour(style.backgroundColor);
    const image = style.backgroundImage.includes('gradient') ? firstColour(style.backgroundImage) : null;
    for (const layer of [image, colour]) {
      if (!layer || layer[3] <= 0.02) continue;
      const share = (1 - covered) * layer[3];
      r += layer[0] * share; g += layer[1] * share; b += layer[2] * share; covered += share;
    }
    if (covered >= 0.9) break;
  }
  const rest = 1 - covered; // the site's own base, #12151b-like
  const luminance = (0.2126 * (r + 18 * rest) + 0.7152 * (g + 21 * rest) + 0.0722 * (b + 27 * rest)) / 255;
  return luminance > 0.6 ? 'light' : 'dark';
}

/** Light or dark for the whole bar: three points across it, majority wins.
 * Read again when the page changes, when scrolling comes to rest (a page may
 * mix dark and white sections) and after a tap (theme switches) — never on
 * every scroll frame, so the bar does not flicker while content slides by. */
function useSurfaceTone(ref: React.RefObject<HTMLElement>, pathname: string): Tone {
  const [tone, setTone] = useState<Tone>('dark');
  useEffect(() => {
    if (typeof document.elementsFromPoint !== 'function' || typeof window.getComputedStyle !== 'function') return;
    const timers = new Set<ReturnType<typeof setTimeout>>();
    const read = () => {
      const bar = ref.current;
      if (!bar) return;
      const box = bar.getBoundingClientRect();
      if (!box.width || !box.height) return; // not shown at this width
      const y = Math.min(window.innerHeight - 2, box.top + box.height / 2);
      const light = [0.18, 0.5, 0.82].filter(share => toneAt(box.left + box.width * share, y, bar, box.width * 0.5) === 'light').length;
      setTone(light >= 2 ? 'light' : 'dark');
    };
    const later = (ms: number) => {
      const timer = setTimeout(() => { timers.delete(timer); read(); }, ms);
      timers.add(timer);
    };
    let settle: ReturnType<typeof setTimeout> | undefined;
    const settled = (ms: number) => () => { if (settle) clearTimeout(settle); settle = setTimeout(read, ms); };
    const onScroll = settled(140);
    const onTap = settled(260);
    read();
    // Lazy pages and their data arrive after the route has changed.
    [120, 500, 1500, 4000].forEach(later);
    window.addEventListener('scroll', onScroll, { passive: true, capture: true });
    window.addEventListener('resize', onScroll, { passive: true });
    window.addEventListener('pointerup', onTap, { passive: true });
    return () => {
      timers.forEach(clearTimeout);
      if (settle) clearTimeout(settle);
      window.removeEventListener('scroll', onScroll, { capture: true });
      window.removeEventListener('resize', onScroll);
      window.removeEventListener('pointerup', onTap);
    };
  }, [ref, pathname]);
  return tone;
}

const styles: Record<string, React.CSSProperties> = {
  nav: {
    position: 'fixed',
    insetInline: 0,
    bottom: 0,
    zIndex: 90,
  },
  item: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    gap: 3,
    padding: '9px 0 8px',
    textDecoration: 'none',
  },
  label: { fontSize: 10, fontWeight: 600 },
};

function iconProps(active: boolean) {
  return {
    width: 20,
    height: 20,
    viewBox: '0 0 24 24',
    fill: 'none' as const,
    stroke: 'currentColor',
    strokeWidth: active ? 2.4 : 2,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
  };
}

function MarketsIcon({ active }: { active: boolean }) {
  return (
    <svg {...iconProps(active)}>
      <path d="M4 20V10M11 20V4M18 20v-6" />
    </svg>
  );
}

function TradeIcon({ active }: { active: boolean }) {
  return (
    <svg {...iconProps(active)}>
      <path d="M4 6h4v6H4zM10 3h4v13h-4zM16 9h4v5h-4z" />
      <line x1="3" y1="20" x2="21" y2="20" />
    </svg>
  );
}

function WalletIcon({ active }: { active: boolean }) {
  return (
    <svg {...iconProps(active)}>
      <rect x="3" y="6" width="18" height="13" rx="2" />
      <path d="M3 10h18" />
      <circle cx="16" cy="14" r="1.2" fill="currentColor" stroke="none" />
    </svg>
  );
}

function ProfileIcon({ active }: { active: boolean }) {
  return (
    <svg {...iconProps(active)}>
      <circle cx="12" cy="8" r="3.5" />
      <path d="M5 20c1.5-4 5-6 7-6s5.5 2 7 6" />
    </svg>
  );
}
