import type { CardOpeningGesture } from '../lib/cardGesture';
import { useState, useEffect, useRef, useCallback } from 'react';
import { useFuturesExecution } from '../lib/futuresExecution';
import { futuresOrderErrorMessage } from '../lib/futuresOrderErrors';
import { useLanguage } from '../lib/i18n';
import { useFuturesAccount } from '../lib/useFuturesAccount';
import { FuturesPositionProtectionCell } from './FuturesPositionProtection';
import { formatPrice } from '../lib/formatNumber';
import { formatPositionQuantity } from '../lib/futuresPositionActions';
import { positionStatus } from './spotOrderPresentation';
import { ExternalLink } from 'lucide-react';
import { ArchivePositionCard } from './ArchiveTerminalDialogs';
import { FuturesLimitCloseDialog } from './FuturesLimitCloseDialog';
import { FuturesUnrealizedPnl } from './FuturesUnrealizedPnl';
import { FuturesPositionClosedCard, type ClosedPositionNotice } from './FuturesPositionClosedCard';
import type { FuturesPosition, FuturesPositionHistoryRow } from '../lib/futuresAccountStore';
import './FuturesPositionParity.css';
import './FuturesMobilePositions.css';

type Tab = 'open' | 'history';

/**
 * Money as the reference prints it: grouped thousands and a fixed number of
 * decimals. Grouping only ever changes how a figure is SPELLED — the value
 * itself is the server's, unrounded until this call, and the caller decides
 * how many decimals the column carries.
 */

function group(value: number, digits: number): string {
  if (!Number.isFinite(value)) return '—';
  return value.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits });
}
/**
 * A quantity, grouped like every other figure in the row — `15,000,000`,
 * not `15000000` — at the precision the server sent it in. The same rule
 * as the money columns: comma between thousands, dot before decimals.
 */
/**
 * Bybit's second line under a P&L figure, «≈-1,203.76 USD» (owner,
 * 2026-09-30): the same figure at two decimals, read as dollars. Only for a
 * dollar-stable quote asset — a figure in any other asset is not spelled as
 * dollars — and never «-0.00».
 */
const USD_QUOTES = new Set(['USDT', 'USDC', 'USD']);
function approxUsd(value: number, quoteAsset: string): string | null {
  if (!Number.isFinite(value) || !USD_QUOTES.has(quoteAsset)) return null;
  return `≈${group(Math.abs(value) < 0.005 ? 0 : value, 2)} USD`;
}
/**
 * One figure of a native position's P&L breakdown, in the same markup the
 * realized cell uses. `debit` shows a paid amount (fees) as a negative, so
 * the four columns read left to right as the sum they are:
 * Trading P&L − fees + funding = Net P&L.
 */
function PnlPart({ raw, quoteAsset, digits, debit = false, approx = false }: { raw: string; quoteAsset: string; digits: number; debit?: boolean; approx?: boolean }) {
  const parsed = parseFloat(raw);
  // `+ 0` turns the -0 of a zero debit into 0, so no «-0.00» is printed.
  const value = (debit ? -parsed : parsed) + 0;
  const known = Number.isFinite(value);
  const usd = approx ? approxUsd(value, quoteAsset) : null;
  return (
    <div className="futures-position-pnl">
      <span
        className="futures-position-realized"
        data-unit={known ? quoteAsset : undefined}
        data-positive={known && value > 0 ? 'true' : undefined}
      >{known ? group(value, digits) : '—'}</span>
      {usd && <small className="futures-position-approx">{usd}</small>}
    </div>
  );
}
const pnlTone = (raw: string, debit = false) => {
  const value = parseFloat(raw) * (debit ? -1 : 1);
  return !Number.isFinite(value) || value === 0 ? '' : value > 0 ? 'text-buy' : 'text-sell';
};
function groupQuantity(raw: string): string {
  const value = Number(raw);
  if (!raw.trim() || !Number.isFinite(value)) return raw;
  return group(value, Math.min(raw.split('.')[1]?.length ?? 0, 8));
}

export function FuturesPositionsPanel({
  refreshKey,
  tab: controlledTab,
  onCount,
  lastPrice,
  currentSymbol,
  onEditLeverage,
  leverageBusy = false,
  archive = false,
  mobile = false,
  symbolFilter,
  onSelectSymbol,
  onShowHistory,
  onHistoryWanted,
}: {
  archive?: boolean;
  /**
   * The phone layout (≤900px, `MOBILE_TERMINAL_QUERY`). There the TP/SL
   * cell is a «+ TP/SL» touch target with the armed levels listed under it
   * (`.futures-mobile-protection-values`, shown by the mobile sheet only).
   * 2026-10-13 audit: that compact trigger used to follow `archive`, which
   * is the DESKTOP design too — so on a 1440px screen the levels block
   * stayed `display:none` and a saved stop showed as «+ TP/SL», as if
   * nothing were armed. Desktop rows carry the chips in the trigger, which
   * the archive sheet styles (`.fut-tpslChip`).
   */
  mobile?: boolean;
  symbolFilter?: string;
  /** Open this position's contract in the terminal — chart, book and order
   *  form all follow. Selecting a contract NEVER touches the position: it
   *  changes what the terminal is looking at, nothing else. Absent means
   *  the panel is standalone and the ticker stays plain text rather than a
   *  button that does nothing. */
  onSelectSymbol?: (symbol: string) => void;
  /** «История позиций →» on the «Позиция закрыта» card. Absent: the card
   *  has no link (a standalone panel switches its own tab instead). */
  onShowHistory?: () => void;
  /** Whether this panel needs the position history while it is not on the
   *  history tab: true while a «Позиция закрыта» card is shown, whose result
   *  (Net P&L and, for the native demo, its split) is read from the closed
   *  row. The native demo loads history only on demand, so the page passes
   *  this on to it; the real engine's store already loads it from the
   *  resource request below. */
  onHistoryWanted?: (wanted: boolean) => void;
  refreshKey: number;
  /** Optional native position editor; the order form only configures new orders. */
  onEditLeverage?: (positionId: string) => void;
  leverageBusy?: boolean;
  /** The last traded price of a contract, for the limit-close dialog's
   *  «Рыночная цена» and its seeded close price. Absent, or `null` for a
   *  symbol, means the position's mark price stands in. */
  lastPrice?: (symbol: string) => number | null;
  /** The contract the page is on: the only one whose quantity rules and
   *  fee rate `execution.contract` describes. */
  currentSymbol?: string;
  /** When the page owns the tab row (the futures terminal does, so there is
   *  one row of tabs rather than two stacked), pass the active tab here and
   *  this panel renders content only. Left out, it keeps its own tabs and
   *  works standalone. */
  tab?: 'open' | 'history';
  /** Reports the real open-position count so the page's own Positions tab
   *  can show it as a badge, the same way OpenOrdersPanel reports its count
   *  to the spot terminal's Open Orders tab. */
  onCount?: (n: number) => void;
}) {
  const { t } = useLanguage();
  const [ownTab, setTab] = useState<Tab>('open');
  const tab: Tab = controlledTab ?? ownTab;
  const [closingId, setClosingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  /**
   * CLOSE ALL, as a small state machine rather than a boolean.
   *
   * `confirm` holds the ids the trader agreed to, captured at the moment
   * they pressed — not re-read at execution time. A position that opened
   * while the confirmation was on screen was never agreed to and must not
   * be closed by a button the trader pressed before it existed.
   *
   * `done` is a REPORT, not a celebration: it carries what was closed, what
   * was not, and why the first refusal happened. Nothing here ever shows a
   * success the engine did not confirm one position at a time.
   */
  const [closeAll, setCloseAll] = useState<
    | { phase: 'idle' }
    | { phase: 'confirm'; ids: string[] }
    | { phase: 'running'; total: number; done: number }
    | { phase: 'done'; total: number; closed: number; failed: number; reason: string | null }
  >({ phase: 'idle' });
  const [cardSelection, setCardSelection] = useState<{position:FuturesPosition | FuturesPositionHistoryRow; opening?:CardOpeningGesture} | null>(null);
  function openPositionCard(position:FuturesPosition | FuturesPositionHistoryRow,event:React.MouseEvent<HTMLButtonElement>) {
    const {clientX,clientY,detail,timeStamp} = event;
    const opening = {clientX,clientY,detail,timeStamp};
    if (execution.showPnlCard) execution.showPnlCard(position.id,opening);
    else setCardSelection({position,opening});
  }
  /** The position «Лимитный» was pressed on: the limit-close dialog is open
   *  for it. It closes itself once the account no longer lists that row. */
  const [limitClose, setLimitClose] = useState<FuturesPosition | null>(null);
  /**
   * The «Позиция закрыта» card for the last market close (owner, variant B).
   * `positionId` + `quote` find its realized P&L in the position history,
   * which is the only place the engine reports it; until that row arrives
   * the line reads «…», and it never shows an estimate instead.
   */
  const [closed, setClosed] = useState<(Omit<ClosedPositionNotice, 'pnl'> & { positionId: string; quote: string; closedAt: number }) | null>(null);
  const noticeSeq = useRef(0);

  // Open positions keep the 4s cadence this panel always polled at — it is
  // the fastest any component asks for, and the shared store honours the
  // fastest request, so nothing here refreshes more slowly than before.
  //
  // History asks for NO cadence at all, which is what an absent key means
  // to the store: no timer is ever created for it. It changes only when a
  // position closes, so it is loaded when its tab becomes active and
  // refreshed explicitly on the events that can change it.
  // While a close card waits for its realized P&L, the history is wanted
  // too: one load (histories have no timer), released with the card.
  const account = useFuturesAccount(tab === 'open'
    ? (closed?.kind === 'closed' ? { positions: 10_000, positionHistory: 0 } : { positions: 10_000 })
    : { positionHistory: 0 });
  const execution = useFuturesExecution();

  /** `null` = not known yet, or the request failed. It is deliberately NOT
   *  coerced to `[]`: an empty array is the server saying "you have none",
   *  and rendering "no open positions" over a failed request would be a
   *  claim about the account that nobody made. */
  const positions = account.positions.data === null ? null : account.positions.data.filter(p => !symbolFilter || p.symbol === symbolFilter);
  /**
   * `data-overflow` on the scroll region while the row is wider than it, and
   * which side currently has figures hidden under a pinned column:
   * `data-hidden-start` (under the contract) and `data-hidden-end` (under
   * «Закрыть как»), plus `--pin-start`, the pinned contract column's width.
   * The sheet fades the figures into the pinned edge only on that side, so
   * at a width where everything fits nothing looks cut.
   * Measured, not inferred from the viewport — the panel's width is the
   * chart's and the rail's business.
   */
  const scrollRef = useRef<HTMLDivElement | null>(null);
  /**
   * NARROW: TP/SL and «Закрыть как» share one column.
   *
   * Whenever the wide row does not fit the panel, it scrolls under the
   * pinned edges — and TP/SL, the column just before «Закрыть как», is the
   * one that disappears under it: «+ Добави…» fading into the pinned column
   * (owner, 2026-09-25). The two action columns are the one place the row
   * can give without losing a figure or wrapping a heading (which the owner
   * rejected): the TP/SL pill sits beside the two close pills stacked, in
   * one column, so it is pinned too, and the P&L card button moves onto
   * the ROI line. Decided from the wide row's own MEASURED width against
   * the PANEL's — never the viewport (the chart and the rail own how wide
   * the panel is), and never a fixed breakpoint: a fixed 1250px went stale
   * once the row lost a column, and left 1250–1356px of panel where the
   * pill was cut. Desktop only: the phone cards keep every column as its
   * own labelled block.
   */
  const [narrow, setNarrow] = useState(false);
  /** Per tab: the wide row's width (re-read whenever it is laid out wide)
   *  and whether that tab's table is laid out narrow right now. */
  const layoutRef = useRef<Record<string, { wide: number; narrow: boolean }>>({});
  useEffect(() => {
    const region = scrollRef.current;
    if (!region || typeof ResizeObserver === 'undefined') return;
    const measure = () => {
      const hidden = region.scrollWidth - region.clientWidth;
      region.dataset.overflow = String(hidden > 1);
      region.dataset.hiddenStart = String(hidden > 1 && region.scrollLeft > 1);
      region.dataset.hiddenEnd = String(hidden > 1 && region.scrollLeft < hidden - 1);
      // Where the pinned contract column ends, for the fade under it.
      const pinned = region.querySelector('thead th');
      const pinStart = `${pinned ? Math.round(pinned.getBoundingClientRect().width) : 0}px`;
      if (region.style.getPropertyValue('--pin-start') !== pinStart) region.style.setProperty('--pin-start', pinStart);
      // Laid out wide, the region scrolls exactly as far as the row is
      // wider than the panel; laid out narrow, the last wide width decides
      // when there is room to go back. Each tab has its own table.
      const layout = layoutRef.current[tab] ?? (layoutRef.current[tab] = { wide: 0, narrow: false });
      if (!layout.narrow) layout.wide = region.scrollWidth;
      const compact = archive && region.clientWidth >= 901 && region.clientWidth < layout.wide - 1;
      layout.narrow = compact;
      region.dataset.narrow = String(compact);
      // Only the open-positions row changes its markup when narrow.
      if (tab === 'open') setNarrow(previous => previous === compact ? previous : compact);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(region);
    const table = region.querySelector('table');
    if (table) observer.observe(table);
    region.addEventListener('scroll', measure, { passive: true });
    return () => { observer.disconnect(); region.removeEventListener('scroll', measure); };
    // The region is (re)mounted with the rows and the tab; sizes are the observer's.
  }, [positions, tab, archive]);
  const history = account.positionHistory.data;
  // The native engine reports every row's P&L taken apart; the real
  // endpoint does not, and its table keeps its two P&L columns unchanged.
  const openSplit = !!positions && positions.length > 0 && positions.every(p => p.pnlBreakdown !== undefined);
  const historySplit = !!history && history.length > 0 && history.every(row => row.pnlBreakdown !== undefined);
  const dismissClosed = useCallback(() => setClosed(null), []);
  const cardWantsHistory = closed?.kind === 'closed';
  useEffect(() => {
    if (!onHistoryWanted) return;
    onHistoryWanted(cardWantsHistory);
    return () => onHistoryWanted(false);
  }, [cardWantsHistory, onHistoryWanted]);
  const closedRow = closed?.kind === 'closed' ? history?.find(row => row.id === closed.positionId) ?? null : null;
  const closedPnl: ClosedPositionNotice['pnl'] = closed?.kind !== 'closed' ? null
    : closedRow ? (() => {
      const value = parseFloat(closedRow.realizedPnl);
      if (!Number.isFinite(value)) return null;
      const signed = (figure: number) => `${figure > 0 ? '+' : ''}${group(Math.abs(figure) < 0.005 ? 0 : figure, 2)} ${closed.quote}`.trim();
      const parts = closedRow.pnlBreakdown;
      const breakdown = parts && [parts.tradingPnl, parts.funding, parts.fees].every(v => Number.isFinite(parseFloat(v)))
        ? { trading: signed(parseFloat(parts.tradingPnl)), funding: signed(parseFloat(parts.funding)), fees: signed(-parseFloat(parts.fees)) }
        : undefined;
      return { text: signed(value), positive: value >= 0, ...(breakdown ? { breakdown } : {}) };
    })()
    // A history read that finished after the close without this position,
    // or a failed one, has nothing to report: the line is left out rather
    // than filled with an estimate. Before that answer it waits («…»).
    : account.positionHistory.failed || account.positionHistory.fetchedAt >= closed.closedAt ? null : undefined;
  const activeResource = tab === 'open' ? account.positions : account.positionHistory;

  // The one history load, on tab activation.
  useEffect(() => {
    if (tab === 'history' && execution.engine !== 'REAL') execution.refresh(['positionHistory']);
  }, [tab]);

  useEffect(() => {
    if (!limitClose || positions === null) return;
    if (!positions.some(p => p.id === limitClose.id)) setLimitClose(null);
  }, [limitClose, positions]);

  // `refreshKey` still means "the page says the account changed" — it now
  // asks the shared store rather than issuing this panel's own request.
  const previousRefreshKey = useRef(refreshKey);
  useEffect(() => {
    if (previousRefreshKey.current !== refreshKey) execution.refresh(tab === 'open' ? ['positions'] : ['positionHistory']);
    previousRefreshKey.current = refreshKey;
  }, [refreshKey, tab]);

  useEffect(() => {
    if (account.positions.data) onCount?.(account.positions.data.length);
  }, [account.positions.data, onCount]);

  async function handleClose(positionId: string) {
    setError(null);
    setClosingId(positionId);
    // What the row said before the close: the card names this position even
    // after the row has left the list.
    const position = account.positions.data?.find(p => p.id === positionId) ?? null;
    const contract = position
      ? `${position.symbol.replace('/', '')} · ${position.side === 'LONG' ? t('futures.long') : t('futures.short')} ${Number(position.leverage).toFixed(2)}x`
      : '';
    try {
      const fill = await execution.closePosition(positionId);
      // A close changes the open list, the history AND the margin the
      // position was holding, so all three are refreshed at once instead of
      // only this panel's own list.
      execution.refresh(['positions', 'positionHistory', 'balances']);
      if (position) {
        const base = position.symbol.split('/')[0] ?? '';
        const size = fill ? fill.quantity : position.size;
        setClosed({
          id: ++noticeSeq.current,
          kind: 'closed',
          positionId,
          quote: position.symbol.split('/')[1] ?? '',
          contract,
          quantity: `${groupQuantity(formatPositionQuantity(size, position.symbol))} ${base}`.trim(),
          // The fill's own price, or no price line at all.
          price: fill ? formatPrice(Number(fill.averagePrice)) : null,
          closedAt: Date.now(),
        });
      }
    } catch (err) {
      // Our sentence, not the server's — see futuresOrderErrors.ts.
      const reason = futuresOrderErrorMessage(err, t, t('futures.closePositionError'));
      setError(reason);
      setClosed({ id: ++noticeSeq.current, kind: 'failed', positionId, quote: '', contract, quantity: null, price: null, reason, closedAt: Date.now() });
    } finally {
      setClosingId(null);
    }
  }

  /**
   * Close every position the trader confirmed, ONE AT A TIME.
   *
   * Sequential on purpose. Each close is an authoritative command against
   * the same account, and the engine serializes them anyway — firing ten at
   * once earns nine `account_changed` retries and a report nobody can read.
   * In sequence, each answer is attributable to the position it belongs to.
   *
   * It is the SAME `execution.closePosition` a single row's Market button
   * calls. There is no bulk endpoint, no second settlement path, and no way
   * for this button to move a balance that one button could not.
   *
   * A refusal does not stop the run: the remaining positions are still the
   * trader's to close, and abandoning them because the third one failed
   * would leave the account in a state nobody asked for. Every outcome is
   * counted and the first refusal's reason is kept, so the report can say
   * what actually happened instead of "done".
   */
  async function runCloseAll(ids: string[]) {
    setError(null);
    setCloseAll({ phase: 'running', total: ids.length, done: 0 });
    let closed = 0;
    let failed = 0;
    let reason: string | null = null;
    for (const [index, id] of ids.entries()) {
      try {
        await execution.closePosition(id);
        closed += 1;
      } catch (err) {
        failed += 1;
        // Our sentence, not the server's — see futuresOrderErrors.ts.
        if (reason === null) reason = futuresOrderErrorMessage(err, t, t('futures.closePositionError'));
      }
      setCloseAll({ phase: 'running', total: ids.length, done: index + 1 });
    }
    // One refresh at the end rather than one per close: the intermediate
    // states are not states anybody asked to see, and ten refreshes of the
    // same three resources is ten times the work for one answer.
    execution.refresh(['positions', 'positionHistory', 'balances']);
    setCloseAll({ phase: 'done', total: ids.length, closed, failed, reason });
  }

  /**
   * Nothing to show yet: the tabs, then one short centred line.
   *
   * This used to draw the full strip of column headings above the message —
   * nine headings, 31px, over no rows at all. It reads as a table that has
   * broken rather than an account that simply has no positions, and on the
   * owner's own screen that strip is the first thing the eye lands on.
   *
   * The headings belong to rows; with no rows they say nothing that the
   * message does not say better. What the strip was carrying instead is
   * preserved where it belongs: whether this is a real zero or an unknown
   * stays in the MESSAGE and in the retry button — «Нет открытых позиций»
   * is an answer, a load failure is not, and only the failure offers the
   * retry. Absence of data is never painted as a confirmed zero.
   */
  function renderState(message: string, failed = false) {
    const resource = tab === 'open' ? account.positions : account.positionHistory;
    return <>
    <div className="futures-position-state" style={styles.empty} role="status" aria-busy={resource.loading || resource.refreshing}>
      <svg aria-hidden="true" width="32" height="32" viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth="1.3">
        <rect x="7" y="4" width="18" height="24" rx="3" /><path d="M12 11h8M12 16h8M12 21h5" />
      </svg>
      <span>{message}</span>
      {failed && <button type="button" disabled={resource.loading || resource.refreshing}
        onClick={() => execution.refresh([tab === 'open' ? 'positions' : 'positionHistory'])}>{t('trade.retry')}</button>}
    </div></>;
  }

  return (
    <div className="futures-positions-panel" style={styles.wrap}>
      {execution.engine === 'REAL' && cardSelection && <ArchivePositionCard opening={cardSelection.opening} position={cardSelection.position} onClose={()=>setCardSelection(null)} />}
      {limitClose && <FuturesLimitCloseDialog
        position={limitClose}
        marketPrice={lastPrice ? lastPrice(limitClose.symbol) : null}
        rules={currentSymbol !== undefined && currentSymbol === limitClose.symbol ? execution.contract : null}
        onClose={() => setLimitClose(null)}
        onPlaced={() => { setLimitClose(null); execution.refresh(['positions', 'orders', 'balances']); }}
      />}
      {closed && <FuturesPositionClosedCard
        notice={{ ...closed, pnl: closedPnl }}
        onDismiss={dismissClosed}
        onShowHistory={onShowHistory ?? (controlledTab === undefined ? () => setTab('history') : undefined)}
      />}
      {controlledTab === undefined && <div style={styles.tabs}>
        <button
          onClick={() => setTab('open')}
          style={{ ...styles.tab, ...(tab === 'open' ? styles.tabActive : {}) }}
        >
          {t('futures.positions')}
        </button>
        <button
          onClick={() => setTab('history')}
          style={{ ...styles.tab, ...(tab === 'history' ? styles.tabActive : {}) }}
        >
          {t('futures.positionHistory')}
        </button>
      </div>}

      {tab === 'history' && <button type="button" className="terminal-account-retry" disabled={activeResource.loading || activeResource.refreshing}
        onClick={() => execution.refresh(['positionHistory'])}>{t('wallet.refreshAccount')}</button>}
      {error && <div style={styles.error}>{error}</div>}
      {activeResource.failed && !!activeResource.data?.length && <div className="terminal-account-state" role="alert" aria-busy={activeResource.refreshing}>
        <span>{t('futures.loadPositionsError')}</span>
        <button type="button" className="terminal-account-retry" disabled={activeResource.loading || activeResource.refreshing}
          onClick={() => execution.refresh([tab === 'open' ? 'positions' : 'positionHistory'])}>{t('trade.retry')}</button>
      </div>}

      {/* CLOSE ALL.

          Above the rows it acts on, never inside them: a destructive
          control in the body of a table is one mis-aimed click away from
          the row button beside it.

          It outlives the run it reports on. A successful Close All empties
          the table, and a bar living inside the rows branch would unmount
          with them — taking "Closed 3 of 3" away and leaving the trader to
          infer the outcome from an empty screen. So it renders whenever
          there is something to close OR something to report. */}
      {/* «Закрыть все» is back on the phone layout of every design (owner, 2026-11-19: «Роби»); the same confirmed path. */}
      {(!archive || mobile) && tab === 'open' && (!!positions?.length || closeAll.phase !== 'idle') && (
        <div className="futures-close-all-bar">
          {closeAll.phase === 'confirm' ? (
            <div className="futures-close-all-confirm" role="alertdialog" aria-live="assertive"
                 data-close-all-confirm="true">
              <div className="futures-close-all-text">
                <strong>{t('futures.closeAllTitle')}</strong>
                <span>{t('futures.closeAllBody', { count: closeAll.ids.length })}</span>
              </div>
              <div className="futures-close-all-actions">
                <button type="button" className="futures-close-all-cancel"
                        onClick={() => setCloseAll({ phase: 'idle' })}>
                  {t('futures.protectionCancel')}
                </button>
                <button type="button" className="futures-close-all-go" data-close-all-confirmed="true"
                        onClick={() => void runCloseAll(closeAll.ids)}>
                  {t('futures.closeAllConfirm')}
                </button>
              </div>
            </div>
          ) : closeAll.phase === 'running' ? (
            <span className="futures-close-all-status" role="status">
              {t('futures.closeAllRunning')} {closeAll.done}/{closeAll.total}
            </span>
          ) : (
            <>
              {closeAll.phase === 'done' && (
                /* The REPORT. `closed` counts engine confirmations, so a
                   partial run reads as a partial run and a refused one
                   names its reason. */
                <span className={`futures-close-all-report${closeAll.failed ? ' futures-close-all-failed' : ''}`}
                      role="status" data-close-all-report="true">
                  {closeAll.failed
                    ? t('futures.closeAllPartial', { closed: closeAll.closed, count: closeAll.total, failed: closeAll.failed })
                    : t('futures.closeAllDone', { closed: closeAll.closed, count: closeAll.total })}
                  {closeAll.reason ? ` ${closeAll.reason}` : ''}
                </span>
              )}
              {!!positions?.length && (
                <button type="button" className="futures-close-all-trigger" data-close-all="true"
                        disabled={closingId !== null}
                        onClick={() => setCloseAll({ phase: 'confirm', ids: positions.map(p => p.id) })}>
                  {t('futures.closeAll')}
                </button>
              )}
            </>
          )}
        </div>
      )}

      {tab === 'open' ? (
        positions === null ? (
          // Unknown, not empty. Same distinction CfdPositionsPanel already
          // makes, with the same two existing strings.
          renderState(account.positions.failed ? t('futures.loadPositionsError') : t('trade.loading'), account.positions.failed)
        ) : positions.length === 0 ? (
          renderState(t(account.positions.failed ? 'futures.loadPositionsError' : 'futures.noPositions'), account.positions.failed)
        ) : (<>
          {/* Bybit's line above the table (owner, 2026-10-07, 1:1): the
              position count and the SUM of the unrealised P&L the rows
              already show. A reading of the same figures, nothing new is
              fetched; «—» while any row's P&L is still unknown. */}
          {(() => {
            const known = positions.filter(p => p.unrealizedPnl !== null);
            const total = known.length === positions.length ? known.reduce((sum, p) => sum + Number(p.unrealizedPnl), 0) : null;
            // Every contract settles in the quote of its pair; the sum is named after the first row's, as the rows name theirs.
            const quoteAsset = positions[0].symbol.split('/')[1] ?? '';
            return <div className="futures-positions-summary" data-positions-summary="true">
              <span className="futures-positions-summary-title">{t('futures.allPositions')}</span>
              <span className="futures-positions-summary-count">{t('futures.currentPositions')} <b>{positions.length}</b></span>
              <span className="futures-positions-summary-pnl">{t('futures.totalPnl')}: <b className={total === null ? '' : total >= 0 ? 'up' : 'down'}>
                {total === null ? '—' : `${total >= 0 ? '+' : '-'}${Math.abs(total).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${quoteAsset}`}
              </b></span>
            </div>;
          })()}
          <div className="futures-positions-scroll" style={styles.tableWrap} ref={scrollRef}
            tabIndex={archive ? 0 : undefined} role={archive ? 'region' : undefined}
            aria-label={archive ? t('futures.positions') : undefined}>
            <table className="futures-positions-table" style={styles.table}>
              <thead>
                <tr>
                  {/* The hints say what a heading abbreviates — the owner
                      himself asked what «Стоим.» is (2026-09-23), and a
                      trader will too. A title, so nothing is added to the
                      one-line heading the owner asked to keep. */}
                  <Th>{t('futures.colContracts')}</Th>
                  <Th>{t('futures.colQty')}</Th>
                  {/* The archive design drops the notional «Стоим.» column
                      (owner, 2026-09-24) and names the trader's own money
                      by its professional name, «Начальная маржа». */}
                  {!archive && <Th title={t('futures.hintValue')}>{t('futures.colValue')}</Th>}
                  <Th title={t('futures.hintMargin')}>{archive ? t('futures.initialMarginPct') : t('futures.margin')}</Th>
                  <Th>{t('futures.colEntry')}</Th>
                  <Th title={t('futures.hintMark')}>{t('futures.colMark')}</Th>
                  <Th title={t('futures.hintLiq')}>{t('futures.colLiq')}</Th>
                  <Th title={t('futures.hintUnrealized')}>{t('futures.colUnrealized')}</Th>
                  {openSplit
                    ? <><Th>{t('futures.colTradingPnl')}</Th><Th>{t('futures.colFunding')}</Th><Th>{t('futures.colFees')}</Th><Th>{t('futures.colNetPnl')}</Th></>
                    : <Th title={t('futures.hintRealized')}>{t('futures.colRealized')}</Th>}
                  {narrow
                    ? <Th>{t('futures.tpsl')} · {t('futures.colCloseAs')}</Th>
                    : <><Th>{t('futures.tpsl')}</Th><Th>{t('futures.colCloseAs')}</Th></>}
                </tr>
              </thead>
              <tbody>
                {positions.map((p) => {
                  const quoteAsset = p.symbol.split('/')[1] ?? '';
                  // Position value is the size at the price the position is
                  // currently marked at — the same two server figures the
                  // row already shows, multiplied. Unknown mark, unknown
                  // value: it is NOT silently valued at entry instead.
                  const markNumber = p.markPrice === null ? null : parseFloat(p.markPrice);
                  const value = markNumber === null ? null : parseFloat(p.size) * markNumber;
                  // Realized and unrealized are shown APART and never added:
                  // the size that banked the realized figure is no longer in
                  // the size that carries the unrealized one, and the fees
                  // and funding already inside the realized figure would be
                  // counted a second time by a total.
                  const realized = parseFloat(p.realizedPnl);
                  const realizedApprox = approxUsd(realized, quoteAsset);
                  /**
                   * A native Cross liquidation reference is only meaningful
                   * when the engine and the account header use the same
                   * collateral pool. They now do: the wallet valuation is
                   * journaled into the engine state with every command, so
                   * the engine's estimate and `aggregate.walletCollateral`
                   * come from one figure. What still cannot be answered is
                   * an account whose collateral is only partly priced — a
                   * price computed on a floor is not a liquidation price —
                   * so that stays a dash, never a smaller-pool number
                   * pretending to be account-authoritative.
                   *
                   * Isolated is self-contained, and the real engine stores
                   * its own liquidation price, so neither path is changed.
                   */
                  const aggregate = execution.account_aggregate;
                  const nativeCrossLiquidationUnknown = execution.engine === 'NATIVE'
                    && p.marginType === 'CROSS'
                    && (aggregate === null || !aggregate.collateralComplete);
                  const liquidationPrice = nativeCrossLiquidationUnknown ? null : p.liquidationPrice;
                  return (
                    <tr key={p.id} className="futures-position-row" data-side={p.side} data-pnl-split={openSplit && p.pnlBreakdown ? 'true' : undefined}>
                      {/* Contract, with Cross and the leverage under it. */}
                      <Td label={t('futures.colContracts')} col="contract">
                        <div className="futures-position-contract">
                          <span className="futures-position-ticker">
                            {/* The CONTRACT NAME is the control, not the
                                row: a whole clickable row beside Close and
                                the leverage editor is one slip away from an
                                action the trader did not mean. */}
                            {onSelectSymbol ? (
                              <button
                                type="button"
                                className="futures-position-symbol-link"
                                data-position-symbol={p.symbol}
                                title={t('futures.openContract', { symbol: p.symbol })}
                                aria-label={t('futures.openContract', { symbol: p.symbol })}
                                onClick={() => onSelectSymbol(p.symbol)}
                              ><b>{p.symbol.replace('/', '')}</b></button>
                            ) : <b>{p.symbol.replace('/', '')}</b>}
                            <i className="futures-position-perp">{t('futures.perpetual')}</i>
                          </span>
                          <span className="futures-sr-only">{p.side === 'LONG' ? t('futures.long') : t('futures.short')}</span>
                          {/* The reference's second line: the margin mode and
                              the leverage — «Марж. торговля 10.00x». The side
                              is the colour of the quantity and the bar on
                              this cell, and is said aloud above. */}
                          <small className="futures-position-mode">
                            {p.marginType === 'ISOLATED' ? t('futures.isolated') : mobile ? t('futures.cross') : t('futures.marginTrading')}{' '}
                            {onEditLeverage ? <button
                              type="button"
                              className="futures-position-leverage"
                              aria-label={`${t('futures.leverage')} · ${p.symbol} · ${p.side}`}
                              disabled={leverageBusy}
                              onClick={() => onEditLeverage(p.id)}
                              style={{ font: 'inherit', color: 'inherit', background: 'transparent', border: 0, borderBottom: '1px dotted currentColor', padding: '0 2px' }}
                            >{Number(p.leverage).toFixed(2)}x</button> : `${Number(p.leverage).toFixed(2)}x`}
                          </small>
                        </div>
                      </Td>
                      <Td label={mobile ? t('futures.mobileQty') : t('futures.colQty')} col="qty" unit={p.symbol.split('/')[0]} className={`mono ${p.side === 'LONG' ? 'text-buy' : 'text-sell'}`}>
                        {groupQuantity(formatPositionQuantity(p.size, p.symbol))} <span className="futures-position-unit">{p.symbol.split('/')[0]}</span>
                      </Td>
                      {!archive && <Td label={t('futures.colValue')} col="value" unit={quoteAsset} className="mono">
                        {value === null ? '—' : (
                          <>{group(value, 2)} <span className="futures-position-unit">{quoteAsset}</span></>
                        )}
                      </Td>}
                      {/* The trader's own money in the trade: the initial
                          margin the position posts — size × entry ÷ leverage
                          on Cross, the posted amount on Isolated. The
                          server's figure, the same one ROI is measured on. */}
                      <Td label={archive && !mobile ? t('futures.initialMarginPct') : t('futures.margin')} col="margin" unit={quoteAsset} className="mono">
                        {Number.isFinite(parseFloat(p.initialMargin)) ? (
                          <>{group(parseFloat(p.initialMargin), 2)} <span className="futures-position-unit">{quoteAsset}</span></>
                        ) : '—'}
                      </Td>
                      <Td label={t('futures.colEntry')} col="entry" className="mono">{archive ? formatPrice(Number(p.entryPrice)) : p.entryPrice}</Td>
                      <Td label={mobile ? t('futures.mobileMarkPrice') : t('futures.colMark')} col="mark" className="mono">{p.markPrice === null ? <span className="futures-position-empty">—</span> : archive ? formatPrice(Number(p.markPrice)) : p.markPrice}</Td>
                      <Td label={mobile ? t('futures.mobileLiqPrice') : t('futures.colLiq')} col="liq" className="mono" style={{ color: archive ? 'var(--accent)' : 'var(--sell)' }}>{liquidationPrice === null ? <span className="futures-position-empty">—</span> : archive ? formatPrice(Number(liquidationPrice)) : liquidationPrice}</Td>
                      {/* Unrealized, with ROI under it — one cell, two facts
                          about the same open exposure. */}
                      <Td label={mobile ? t('futures.unrealizedPnl') : t('futures.colUnrealized')} col="unrealized" unit={quoteAsset} className="mono futures-unrealized-cell">
                        <FuturesUnrealizedPnl amount={p.unrealizedPnl} roi={p.roe} asset={quoteAsset} approx={p.unrealizedPnl === null ? null : approxUsd(Number(p.unrealizedPnl), quoteAsset)}>
                          {archive && <button type="button" className="archive-pnl-open" title={t('futures.pnlCard')} aria-label={`${t('futures.pnlCard')} · ${p.symbol}`}
                            onClick={e=>openPositionCard(p,e)}><ExternalLink size={17} aria-hidden="true"/></button>}
                        </FuturesUnrealizedPnl>
                      </Td>
                      {openSplit && p.pnlBreakdown ? (<>
                        {/* The native engine's own split of this position's
                            result: what the price did (open and already
                            closed parts), the funding settled so far, the
                            fees paid, and their sum. Nothing is added here. */}
                        <Td label={t('futures.colTradingPnl')} col="trading" className={`mono ${pnlTone(p.pnlBreakdown.tradingPnl)}`}>
                          <PnlPart raw={p.pnlBreakdown.tradingPnl} quoteAsset={quoteAsset} digits={archive ? 2 : 4} />
                        </Td>
                        <Td label={t('futures.colFunding')} col="funding" className={`mono ${pnlTone(p.pnlBreakdown.funding)}`}>
                          <PnlPart raw={p.pnlBreakdown.funding} quoteAsset={quoteAsset} digits={archive ? 2 : 4} />
                        </Td>
                        <Td label={t('futures.colFees')} col="fees" className="mono">
                          <PnlPart raw={p.pnlBreakdown.fees} quoteAsset={quoteAsset} digits={archive ? 2 : 4} debit />
                        </Td>
                        <Td label={t('futures.colNetPnl')} col="net" className={`mono ${pnlTone(p.pnlBreakdown.netPnl)}`}>
                          <PnlPart raw={p.pnlBreakdown.netPnl} quoteAsset={quoteAsset} digits={archive ? 2 : 4} approx />
                        </Td>
                      </>) : (
                      <Td label={mobile ? t('futures.realizedPnl') : t('futures.colRealized')} col="realized" unit={quoteAsset} className={`mono ${realized >= 0 ? 'text-buy' : 'text-sell'}`}>
                        <div className="futures-position-pnl">
                          <span
                            className="futures-position-realized"
                            data-unit={Number.isFinite(realized) ? quoteAsset : undefined}
                            data-positive={Number.isFinite(realized) && realized > 0 ? 'true' : undefined}
                          >{Number.isFinite(realized) ? group(realized, archive ? 2 : 4) : '—'}</span>
                          {realizedApprox && <small className="futures-position-approx">{realizedApprox}</small>}
                        </div>
                      </Td>)}
                      {/* TP/SL and the two close pills: two columns, or one
                          on a narrow panel (see `narrow`). The elements are
                          built once and placed, so both layouts carry the
                          same controls with the same handlers. */}
                      {(() => {
                        /* Real server-held protection, carried on the same
                           positions payload this table already reads — no
                           extra endpoint and no extra timer. */
                        const protection = (
                          <FuturesPositionProtectionCell
                            compactTrigger={archive && mobile}
                            compactLabel={narrow || mobile}
                            phoneLabel={mobile}
                            positionId={p.id}
                            protection={p.protection ?? null}
                            onSaved={() => execution.refresh(['positions'])}
                          />
                        );
                        /* «Лимитный» opens «Закрытие по лимиту» for THIS
                           position — the reference's dialog, which places
                           a reduce-only LIMIT sized and priced there. The
                           order form is not involved: its Long/Short pair
                           could open the opposite side, and a close never
                           should. */
                        const closes = (
                          <>
                            <button type="button" className="futures-position-close" data-limit-close-open={p.id}
                              onClick={() => setLimitClose(p)}>
                              {mobile ? t('futures.mobileCloseLimit') : t('futures.closeLimit')}
                            </button>
                            <button
                              type="button"
                              className="futures-position-close"
                              onClick={() => handleClose(p.id)}
                              disabled={closingId === p.id}
                            >
                              {closingId === p.id ? t('futures.closing') : mobile ? t('futures.mobileCloseMarket') : t('futures.closeMarket')}
                            </button>
                          </>
                        );
                        if (narrow) return (
                          <Td label={`${t('futures.tpsl')} · ${t('futures.colCloseAs')}`} col="actions">
                            <div className="futures-position-actions futures-position-actions--joined">
                              {protection}
                              <div className="futures-position-close-pair">{closes}</div>
                            </div>
                          </Td>
                        );
                        return (
                          <>
                            <Td label={t('futures.tpsl')} col="tpsl">{protection}</Td>
                            <Td label={t('futures.colCloseAs')} col="close">
                              <div className="futures-position-actions">
                                {closes}
                                {/* The P&L card, as a compact icon button with a
                                    name — only where a card service exists. */}
                                {!archive && execution.showPnlCard && (
                                  <button
                                    type="button"
                                    className="futures-position-card"
                                    title={t('futures.pnlCard')}
                                    aria-label={`${t('futures.pnlCard')} · ${p.symbol}`}
                                    onClick={e => openPositionCard(p,e)}
                                  >
                                    <svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true" fill="none"
                                      stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                                      <rect x="3.5" y="4.5" width="17" height="15" rx="2.5" />
                                      <path d="M8 15l3-3.5 2.4 2.4L16.5 10" />
                                    </svg>
                                  </button>
                                )}
                              </div>
                            </Td>
                          </>
                        );
                      })()}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>)
      ) : history === null ? (
        renderState(account.positionHistory.failed ? t('futures.loadPositionsError') : t('trade.loading'), account.positionHistory.failed)
      ) : history.length === 0 ? (
        renderState(t(account.positionHistory.failed ? 'futures.loadPositionsError' : 'futures.noPositionHistory'), account.positionHistory.failed)
      ) : (
        <div style={styles.tableWrap}>
          <table className="futures-history-table" style={styles.table}>
            <thead>
              <tr>
                <Th>{t('trade.market')}</Th>
                <Th>{t('futures.side')}</Th>
                <Th>{t('futures.entryPrice')}</Th>
                {historySplit
                  ? <><Th>{t('futures.colTradingPnl')}</Th><Th>{t('futures.colFunding')}</Th><Th>{t('futures.colFees')}</Th><Th>{t('futures.colNetPnl')}</Th></>
                  : <Th>{t('futures.realizedPnl')}</Th>}
                <Th>{t('trade.status')}</Th>
              </tr>
            </thead>
            <tbody>
              {history.map((p) => {
                const pnl = parseFloat(p.realizedPnl);
                const positive = pnl >= 0;
                return (
                  <tr key={p.id}>
                    <Td>
                      {p.symbol} <span style={{ color: 'var(--text-tertiary)' }}>{p.leverage}x</span>
                    </Td>
                    <Td>
                      <span className={p.side === 'LONG' ? 'text-buy' : 'text-sell'} style={{ fontWeight: 700 }}>
                        {p.side === 'LONG' ? t('futures.long') : t('futures.short')}
                      </span>
                    </Td>
                    <Td className="mono">{p.entryPrice}</Td>
                    {historySplit && p.pnlBreakdown ? (<>
                      {/* A closed trade's whole result: its total is the
                          Net P&L the wallet actually moved by. */}
                      <Td label={t('futures.colTradingPnl')} className={`mono ${pnlTone(p.pnlBreakdown.tradingPnl)}`}>{group(parseFloat(p.pnlBreakdown.tradingPnl), 2)}</Td>
                      <Td label={t('futures.colFunding')} className={`mono ${pnlTone(p.pnlBreakdown.funding)}`}>{group(parseFloat(p.pnlBreakdown.funding), 2)}</Td>
                      {/* `+ 0`: a zero fee is «0.00», never «-0.00». */}
                      <Td label={t('futures.colFees')} className="mono">{group(-parseFloat(p.pnlBreakdown.fees) + 0, 2)}</Td>
                      <Td label={t('futures.colNetPnl')} className={`mono ${positive ? 'text-buy' : 'text-sell'}`}>{group(pnl, 2)}</Td>
                    </>) : (
                    <Td className={`mono ${positive ? 'text-buy' : 'text-sell'}`}>{group(pnl, 2)}</Td>)}
                    <Td>{(execution.showPnlCard || execution.engine === 'REAL') && (
                      <button type="button" className="archive-pnl-open" title={t('futures.pnlCard')}
                        aria-label={`${t('futures.pnlCard')} · ${p.symbol}`}
                        onClick={e=>openPositionCard(p,e)}>
                        <ExternalLink size={15} aria-hidden="true"/>
                      </button>
                    )} {p.status === 'LIQUIDATED' ? <span style={{ color: 'var(--sell)' }}>{positionStatus(p.status, t)}</span> : positionStatus(p.status, t)}</Td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function Th({ children, title }: { children?: React.ReactNode; title?: string }) {
  return <th style={styles.th} title={title}>{children}</th>;
}
/** `col` names the cell and `unit` its asset for the phone card (FuturesMobilePositions.css), which places
 *  cells by name and prints the unit in the label — «Размер (BTC)» — as Bybit's phone card does. */
function Td({ children, className, style, label, col, unit }: { children: React.ReactNode; className?: string; style?: React.CSSProperties; label?: string; col?: string; unit?: string }) {
  return (
    <td className={className} data-mobile-label={label} data-col={col} data-col-unit={unit || undefined} style={{ ...styles.td, ...style }}>
      {children}
    </td>
  );
}

const styles: Record<string, React.CSSProperties> = {
  wrap: { display: 'flex', flexDirection: 'column', height: '100%', minHeight: 0 },
  tabs: { display: 'flex', gap: 4, padding: '0 14px', borderBottom: '1px solid var(--border)', flexShrink: 0 },
  tab: { background: 'transparent', border: 'none', padding: '12px 6px', fontSize: 12, fontWeight: 600, color: 'var(--text-secondary)' },
  tabActive: { color: 'var(--text-primary)', boxShadow: 'inset 0 -2px 0 var(--accent)' },
  empty: { padding: 24, textAlign: 'center', color: 'var(--text-tertiary)', fontSize: 12 },
  error: { margin: 10, background: 'var(--sell-dim)', color: 'var(--sell)', padding: '6px 10px', borderRadius: 6, fontSize: 13 },
  tableWrap: { flex: 1, overflow: 'auto' },
  table: { width: '100%', borderCollapse: 'collapse', fontSize: 13 },
  // No fontSize here on purpose. An inline size beats every stylesheet,
  // which is why the terminal's own rules had to carry `!important` to
  // set a column heading at all. With the size left to CSS those can go,
  // and the heading scale lives in one place instead of three.
  // Padding is NOT set here on purpose. An inline style outranks every
  // ORDINARY rule in every sheet, media query or not — only an `!important`
  // one gets past it. So the terminal's narrow-width cell padding split in
  // two: the `!important` rules below 1500 applied, the plain ones at 1600
  // and wider silently did not, and the table kept its widest padding on
  // exactly the widths that had no room for it. Measured in #148: at 1664
  // that was 38px of sideways scroll inside the panel, and at 1440/1366 a
  // contract cell one line taller than its neighbours. The sheet owns cell
  // padding; the size and colour that belong to the component stay here.
  //
  // The history table below is the exception that proves it: it carried no
  // class at all, so no sheet could reach it and this inline padding was the
  // only padding it had. It now has one, `.futures-history-table`, and keeps
  // exactly these values in FuturesPositionParity.css.
  th: { textAlign: 'left', color: 'var(--text-secondary)', fontWeight: 400 },
  td: { color: 'var(--text-primary)', borderTop: '1px solid var(--border)' },
  closeBtn: {
    background: 'transparent',
    border: '1px solid var(--border)',
    borderRadius: 6,
    padding: '4px 10px',
    fontSize: 12,
    fontWeight: 600,
    color: 'var(--text-secondary)',
  },
};
