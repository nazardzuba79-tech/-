import { useEffect, useRef, useState } from 'react';
import { api } from '../../lib/api';
import { parseCfdCandles } from '../../lib/cfdCandles';
import { HOME_MARKET_REFRESH_MS } from './useHomeMarket';

/**
 * THE SMALL CHART IN THE POPULAR-ASSETS TABLE (owner, 12 Dec 2026).
 *
 * The column used to be drawn from the prices the homepage itself had
 * received, and the homepage asks once every six hours — so a row needed two
 * visits six hours apart before it had a line, and every visitor saw «—».
 *
 * A row's line is now the closes of its last 24 hourly candles: received
 * data, the same public candle routes the terminals use, nothing drawn or
 * interpolated. The cost is kept inside the homepage's six-hour budget:
 *   • nothing is asked until the table is on screen;
 *   • only the rows shown are asked for (eight per tab);
 *   • an answer (24 numbers a row) is kept for the homepage's six hours,
 *     across reloads, and not asked for again inside them;
 *   • a row that fails is asked again no sooner than a minute later, and
 *     keeps «—» meanwhile.
 */
export type RowHistoryKind = 'spot' | 'cfd';
export interface RowHistoryRequest { kind: RowHistoryKind; key: string }

const HOURS = 24;
const RETRY_MS = 60_000;
const AT_ONCE = 3;
const MARKET_EDGE_BASE = 'https://market.voltextech.net';
const production = () => typeof window !== 'undefined' && !!window.location
  && (window.location.hostname === 'voltextech.net' || window.location.hostname.endsWith('.voltextech.net'));

/** Closes of validated candles, oldest first; fewer than two means «no line». */
export function closesOf(candles: unknown): number[] {
  if (!Array.isArray(candles)) return [];
  return candles
    .map(c => ({ time: Number((c as { time?: unknown })?.time), close: Number((c as { close?: unknown })?.close) }))
    .filter(c => Number.isFinite(c.time) && c.time > 0 && Number.isFinite(c.close) && c.close > 0)
    .sort((a, b) => a.time - b.time)
    .slice(-HOURS)
    .map(c => c.close);
}

async function edgeJson(path: string): Promise<unknown> {
  const response = await fetch(`${MARKET_EDGE_BASE}${path}`, { credentials: 'omit', headers: { Accept: 'application/json' } });
  if (!response.ok) throw new Error('edge_market_unavailable');
  return response.json();
}

async function spotCloses(pair: string): Promise<number[]> {
  const fromApi = () => api.getExternalCandles(pair, '1h', HOURS).then(body => body.pair === pair ? closesOf(body.candles) : []);
  if (!production()) return fromApi();
  try {
    const body = await edgeJson(`/market/display/spot-candles/${pair.replace('/', '-')}?interval=1h&limit=${HOURS}`) as { pair?: string; candles?: unknown };
    const closes = body?.pair === pair ? closesOf(body.candles) : [];
    if (closes.length >= 2) return closes;
  } catch { /* the exchange's own API carries the same pairs */ }
  return fromApi();
}

/** CFD bars come from the market edge only; elsewhere (a local stand) the row keeps «—». */
async function cfdCloses(symbol: string): Promise<number[]> {
  if (!production()) return [];
  const body = await edgeJson(`/cfd/display/candles/${encodeURIComponent(symbol)}?interval=1h&limit=${HOURS}`);
  return closesOf(parseCfdCandles(body, symbol, '1h'));
}

const STORE = 'voltex.home.row-history.v1';
const KEPT_ROWS = 48;
type Kept = Record<string, { at: number; closes: number[] }>;

/** What earlier visits received, still inside the six hours. Anything malformed is dropped. */
export function readKeptHistory(now = Date.now()): Kept {
  const kept: Kept = {};
  try {
    const raw = JSON.parse(localStorage.getItem(STORE) ?? 'null');
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return kept;
    for (const [id, entry] of Object.entries(raw as Record<string, { at?: unknown; closes?: unknown }>)) {
      const at = Number(entry?.at);
      if (!Number.isFinite(at) || at > now + 5_000 || now - at >= HOME_MARKET_REFRESH_MS || !Array.isArray(entry?.closes)) continue;
      const closes = (entry.closes as unknown[]).map(Number);
      if (closes.length < 2 || closes.length > HOURS || !closes.every(value => Number.isFinite(value) && value > 0)) continue;
      kept[id] = { at, closes };
    }
  } catch { /* storage is optional */ }
  return kept;
}

function keepHistory(id: string, closes: number[]) {
  try {
    const kept = readKeptHistory();
    kept[id] = { at: Date.now(), closes };
    const newest = Object.entries(kept).sort((a, b) => b[1].at - a[1].at).slice(0, KEPT_ROWS);
    localStorage.setItem(STORE, JSON.stringify(Object.fromEntries(newest)));
  } catch { /* private browsing or a full disk must not break the table */ }
}

export const rowHistoryId = (row: RowHistoryRequest) => `${row.kind}:${row.key}`;

/** Hourly closes for the rows given, keyed by rowHistoryId. Asks only while `active`. */
export function useRowHistory(rows: RowHistoryRequest[], active: boolean): Record<string, number[]> {
  const [history, setHistory] = useState<Record<string, number[]>>(() =>
    Object.fromEntries(Object.entries(readKeptHistory()).map(([id, entry]) => [id, entry.closes])));
  const state = useRef({ have: new Set<string>(Object.keys(history)), busy: new Set<string>(), retryAt: new Map<string, number>(), alive: true });
  const wanted = rows.map(rowHistoryId).join('|');

  useEffect(() => {
    const s = state.current;
    s.alive = true;
    return () => { s.alive = false; };
  }, []);

  useEffect(() => {
    if (!active) return;
    const s = state.current;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const pump = () => {
      if (!s.alive) return;
      const now = Date.now();
      let soonest = Infinity;
      for (const row of rows) {
        if (s.busy.size >= AT_ONCE) break;
        const id = rowHistoryId(row);
        if (s.have.has(id) || s.busy.has(id)) continue;
        const retryAt = s.retryAt.get(id) ?? 0;
        if (retryAt > now) { soonest = Math.min(soonest, retryAt - now); continue; }
        s.busy.add(id);
        (row.kind === 'cfd' ? cfdCloses(row.key) : spotCloses(row.key))
          .then(closes => {
            if (closes.length < 2) throw new Error('row_history_short');
            s.have.add(id);
            keepHistory(id, closes);
            if (s.alive) setHistory(previous => ({ ...previous, [id]: closes }));
          })
          .catch(() => { s.retryAt.set(id, Date.now() + RETRY_MS); })
          .finally(() => { s.busy.delete(id); pump(); });
      }
      if (timer) clearTimeout(timer);
      if (Number.isFinite(soonest)) timer = setTimeout(pump, soonest + 50);
    };
    pump();
    return () => { if (timer) clearTimeout(timer); };
    // `wanted` is the rows' identity; the array itself is rebuilt on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wanted, active]);

  return history;
}
