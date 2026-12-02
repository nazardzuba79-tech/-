import BigNumber from 'bignumber.js';

export const CARD_SETTLEMENT_KINDS = ['OPEN_FEE', 'CLOSE_FEE', 'REALIZED_PNL', 'LIQUIDATION_FEE', 'FUNDING'];

/** Display projection only. Each change is a booked, signed position cash flow.
 * Several fills at the same instant form one observation. Never start a curve
 * from a partial ledger or mix unrealized marks with settled PnL. */
export function settledCardHistory(
  entries: ReadonlyArray<{ time: number; amount: string }>, expected: string,
): { time: number; pnl: string }[] {
  if (entries.length < 2) return [];
  const totals = new Map<number, BigNumber>();
  for (const { time, amount } of entries) {
    const delta = new BigNumber(amount);
    if (!Number.isSafeInteger(time) || !delta.isFinite()) return [];
    totals.set(time, (totals.get(time) ?? new BigNumber(0)).plus(delta));
  }
  let total = new BigNumber(0);
  const points = [...totals].sort(([a], [b]) => a - b).map(([time, delta]) => {
    total = total.plus(delta);
    return { time, pnl: total.toFixed() };
  });
  if (points.length < 2 || !total.eq(expected)) return [];
  // Preserve actual observations, including the initial and final settlements.
  const limit = 96;
  if (points.length <= limit) return points;
  return Array.from({ length: limit }, (_, i) => points[Math.round(i * (points.length - 1) / (limit - 1))]);
}
