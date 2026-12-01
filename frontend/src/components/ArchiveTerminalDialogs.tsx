import type { CardOpeningGesture } from '../lib/cardGesture';
import { useMemo } from 'react';
import { api } from '../lib/api';
import type { FuturesPosition, FuturesPositionHistoryRow } from '../lib/futuresAccountStore';
import type { AccountResultCard } from '../lib/privateResultCard';
import { PrivateResultCardDialog } from '../pages/private-trading/PrivateResultCardDialog';

type Position = FuturesPosition | FuturesPositionHistoryRow;

/** Use only values on the authenticated Futures row. A history row from an
 * older server has no exit fill, original size, ROE or position PnL series. */
export function accountCard(position: Position): AccountResultCard {
  const open = 'size' in position;
  return {
    id: position.id, mode: 'ACCOUNT_POSITION', symbol: position.symbol.replace('/', ''),
    status: open ? 'OPEN' : position.status, side: position.side, leverage: String(position.leverage),
    entryPrice: position.entryPrice, valuationPrice: open ? position.markPrice : null,
    quantity: open ? position.size : null, roiPercent: open ? position.roe : null,
    pnl: open ? position.unrealizedPnl : position.realizedPnl,
  };
}

export function ArchivePositionCard({ position, onClose, opening }: { position: Position; opening?:CardOpeningGesture; onClose: () => void }) {
  const snapshot = useMemo(() => accountCard(position), [position]);
  async function authorize(id: string) {
    const current = snapshot.status === 'OPEN' ? await api.getFuturesPositions() : await api.getFuturesPositionHistory();
    if (id !== snapshot.id || !current.some(row => row.id === id)) throw new Error('Позиция недоступна');
    return snapshot;
  }
  return <PrivateResultCardDialog opening={opening} snapshot={snapshot} loadSnapshot={authorize} onClose={onClose}
    onError={() => { /* The dialog presents the export error inline. */ }}/>;
}
