import type { NativePosition } from './nativeDemoApi';
import type { PrivateResultCard } from './privateTradingApi';

interface CardReader {
  card(positionId: string, signal?: AbortSignal): Promise<PrivateResultCard>;
}

/** Only an authenticated live row can carry a complete receipt. Its deadline is
 * based on the provider observation, never the time the browser received it. */
export async function readNativePositionCard(
  api: CardReader, id: string, row: NativePosition | undefined, revision: number, signal: AbortSignal,
): Promise<PrivateResultCard> {
  signal.throwIfAborted();
  const card = row?.cardSnapshot, now = Date.now(), until = row?.cardValidUntil;
  if (row && row.id === id && row.status === 'OPEN' && card && until !== undefined &&
      Number.isSafeInteger(revision) && revision > 0 && card.id.startsWith('native:' + revision + ':' + id + '--v1-') &&
      Date.parse(card.asOf) <= now && now < until && until <= Date.parse(card.asOf) + 5000 &&
      card.symbol === row.symbol && card.side === row.side && card.status === row.status &&
      card.mode === (row.historical ? 'HISTORICAL_REPLAY' : 'DEMO_LIVE') &&
      card.entryPrice === row.entryPrice && card.leverage === row.leverage && card.roiPercent === row.roiPercent &&
      card.pnl === row.unrealizedPnl && card.unrealizedPnl === row.unrealizedPnl && card.netPnl === row.netPnl &&
      card.valuationPrice === row.markPrice && card.quantity === row.quantity && Array.isArray(card.pnlHistory)) return card;
  const fresh = await api.card(id, signal);
  signal.throwIfAborted();
  return fresh;
}
