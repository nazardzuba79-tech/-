/**
 * In-page views that deserve their own step in the browser's history.
 *
 * Some pages switch between a list and a detail view without changing the
 * address (Copy Trading: marketplace -> trader profile). Without a history
 * entry the browser's Back leaves the whole page instead of returning to the
 * list. `pushView` adds one entry on the same address; the page listens for
 * `popstate` and reads `currentView()` to decide what to show.
 *
 * The router's own fields in `history.state` are kept, so the router still
 * recognises the entry. No router import here: pages that are also mounted
 * outside a router (tests) can use it.
 */
export const VIEW_PUSH_EVENT = 'vx:viewpush';

type ViewState = { vxView?: string; key?: string } | null;

function state(): ViewState {
  try { return (window.history.state as ViewState) ?? null; } catch { return null; }
}

export function currentView(): string | null {
  return state()?.vxView ?? null;
}

export function pushView(view: string): void {
  try {
    window.history.pushState({ ...(state() ?? {}), vxView: view }, '');
    window.dispatchEvent(new Event(VIEW_PUSH_EVENT));
  } catch { /* history unavailable: the view still switches, only Back is unaffected */ }
}

/** One key per history entry, including in-page view entries. */
export function historyEntryKey(): string {
  const current = state();
  return (current?.key ?? 'default') + '|' + (current?.vxView ?? '');
}
