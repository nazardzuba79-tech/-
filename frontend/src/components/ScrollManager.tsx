import { useEffect, useLayoutEffect, useRef } from 'react';
import { useLocation, useNavigationType } from 'react-router-dom';
import { VIEW_PUSH_EVENT, historyEntryKey } from '../lib/viewHistory';

/**
 * Scroll position across navigation, for the whole site.
 *
 * - A new page (link, button, redirect) opens at its top. Before this, the
 *   window kept the previous page's scroll, so a page opened from a footer
 *   link started somewhere in its middle.
 * - The browser's Back and Forward return to where the visitor was on that
 *   page, once the page is tall enough again (lazy chunks and data arrive
 *   after the navigation). Any input from the visitor stops the restoring.
 * - Changes of the query string made with `replace` (the terminals' pair and
 *   tab parameters) are not navigation and are left alone.
 *
 * The trading terminals manage their own panes and always open at the top.
 */
const OWN_SCROLL = /^\/(trade|futures)(\/|$)/;
const positions = new Map<string, number>();

export function ScrollManager() {
  const location = useLocation();
  const type = useNavigationType();
  const entry = useRef<string>('');
  const routerKey = useRef<string>(location.key);
  const previous = useRef<{ pathname: string; search: string } | null>(null);
  const stopRestore = useRef<(() => void) | null>(null);

  // Returns to `target` once the page is tall enough. Lazy chunks and data arrive after the navigation, so
  // this tries on every frame for a short while and holds the position for a moment against a page's own
  // scroll-to-top on mount. Any input from the visitor ends it.
  const restore = (target: number) => {
    stopRestore.current?.();
    stopRestore.current = null;
    if (target <= 0) { window.scrollTo(0, 0); return; }
    let frame = 0, held = 0, cancelled = false;
    const started = performance.now();
    const inputs = ['wheel', 'touchstart', 'keydown', 'mousedown'] as const;
    const cancel = () => {
      cancelled = true;
      window.cancelAnimationFrame(frame);
      for (const name of inputs) window.removeEventListener(name, cancel);
    };
    const step = () => {
      if (cancelled) return;
      const reachable = document.documentElement.scrollHeight - window.innerHeight;
      if (reachable >= target - 1) {
        if (Math.abs(window.scrollY - target) > 1) window.scrollTo(0, target);
        held += 1;
      }
      if (held > 20 || performance.now() - started > 3000) { cancel(); return; }
      frame = window.requestAnimationFrame(step);
    };
    for (const name of inputs) window.addEventListener(name, cancel, { passive: true });
    stopRestore.current = cancel;
    frame = window.requestAnimationFrame(step);
  };
  const restoreRef = useRef(restore);
  restoreRef.current = restore;

  useEffect(() => {
    try { window.history.scrollRestoration = 'manual'; } catch { /* older browsers */ }
    entry.current = historyEntryKey();
    const remember = () => { positions.set(entry.current, window.scrollY); };
    const viewPushed = () => { entry.current = historyEntryKey(); };
    // Back or Forward between views of one page (lib/viewHistory) does not change the router's location,
    // so the effect below never runs for it; the position is restored here, after the page has switched views.
    const popped = () => {
      const sameRoute = ((window.history.state as { key?: string } | null)?.key ?? 'default') === routerKey.current;
      if (!sameRoute) return;
      const key = historyEntryKey();
      if (key === entry.current) return;
      window.requestAnimationFrame(() => { entry.current = key; restoreRef.current(positions.get(key) ?? 0); });
    };
    window.addEventListener('scroll', remember, { passive: true });
    window.addEventListener(VIEW_PUSH_EVENT, viewPushed);
    window.addEventListener('popstate', popped);
    return () => {
      window.removeEventListener('scroll', remember);
      window.removeEventListener(VIEW_PUSH_EVENT, viewPushed);
      window.removeEventListener('popstate', popped);
    };
  }, []);

  useLayoutEffect(() => {
    const before = previous.current;
    previous.current = { pathname: location.pathname, search: location.search };
    routerKey.current = location.key;
    entry.current = historyEntryKey();
    stopRestore.current?.();
    stopRestore.current = null;
    if (!before) return; // first render: the browser's own position stands

    if (type !== 'POP') {
      const moved = before.pathname !== location.pathname || (type === 'PUSH' && before.search !== location.search);
      if (moved) window.scrollTo(0, 0);
      return;
    }
    restore(OWN_SCROLL.test(location.pathname) ? 0 : positions.get(entry.current) ?? 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location, type]);

  useEffect(() => () => { stopRestore.current?.(); }, []);
  return null;
}
