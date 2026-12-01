import type { NativePosition } from './nativeDemoApi';
import type { PrivateResultCard } from './privateTradingApi';
import { PrivateTradingError } from './privateTradingError';

interface CardReader {
  getCard(id: string, signal?: AbortSignal): Promise<PrivateResultCard>;
  card(positionId: string): Promise<PrivateResultCard>;
}

/** A revision is usable only if it reproduces the row the user selected.
 * An unpersisted mark can be newer than the stored revision with the same number.
 */
export async function readNativePositionCard(
  api: CardReader, id: string, row: NativePosition | undefined, revision: number, signal: AbortSignal,
): Promise<PrivateResultCard> {
  signal.throwIfAborted();
  if (row?.id === id && Number.isSafeInteger(revision) && revision > 0) {
    const key = 'native:' + revision + ':' + id;
    try {
      const card = await api.getCard(key, signal);
      signal.throwIfAborted();
      const open = row.status === 'OPEN';
      if (card.id === key && card.symbol === row.symbol && card.side === row.side &&
          card.mode === (row.historical ? 'HISTORICAL_REPLAY' : 'DEMO_LIVE') &&
          card.status === row.status && card.entryPrice === row.entryPrice && card.leverage === row.leverage &&
          card.roiPercent === row.roiPercent && card.pnl === (open ? row.unrealizedPnl : row.netPnl) &&
          card.netPnl === row.netPnl && card.unrealizedPnl === row.unrealizedPnl &&
          (!open || (card.valuationPrice === row.markPrice && card.quantity === row.quantity))) {
        return card;
      }
    } catch (error) {
      // Only a genuinely absent snapshot can fall back to creating a fresh one.
      if (!(error instanceof PrivateTradingError && error.status === 409 &&
          (error.code === 'ACCOUNT_MISSING' || error.code === 'POSITION_MISSING'))) throw error;
    }
  }
  signal.throwIfAborted();
  return api.card(id);
}
