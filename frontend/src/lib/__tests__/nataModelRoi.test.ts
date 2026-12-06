import { advanceKseniaReview, createKseniaReviewState, kseniaReviewResponse } from '../../../../src/services/copyTrading/canonical/kseniaReview';
import { type KseniaResponse, kseniaTrader } from '../kseniaCopyTrading';
import { buildMonthlyPerformance } from '../monthlyCopyPerformance';
import { projectNataModelRoi } from '../nataModelRoi';
import { selectSyntheticPeriod, syntheticPerformancePoints } from '../syntheticCopyTrading';

test('Nata card, ROI series and monthly totals reconcile without altering monetary or identity data', () => {
  const data = kseniaReviewResponse(advanceKseniaReview(createKseniaReviewState(), 91)) as KseniaResponse;
  const modeled = projectNataModelRoi(data)!;
  const trader = kseniaTrader(modeled);
  expect(trader.roi90).toBe(671.6);
  expect(trader.roiAll).toBe(3536.9);
  expect(trader.identityVerified).toBe(false);
  for (const [period, target] of [['90D', 671.6], ['ALL', 3536.9]] as const) {
    const view = selectSyntheticPeriod(modeled, period);
    expect(view.roi).toBeCloseTo(target, 8);
    expect(view.daily.reduce((sum, day) => sum + day.dailyReturn * 100, 0)).toBeCloseTo(target, 8);
    expect(syntheticPerformancePoints(view, 'ROI').at(-1)?.value).toBeCloseTo(target, 8);
    expect(view.pnl).toBe(selectSyntheticPeriod(data, period).pnl);
  }
  for (const period of ['7D', '30D'] as const) {
    expect(selectSyntheticPeriod(modeled, period).roi).toBeCloseTo(selectSyntheticPeriod(data, period).roi, 8);
  }
  const table = buildMonthlyPerformance(modeled.dailyResults, modeled.economics?.methodology, modeled.monthly);
  const original = buildMonthlyPerformance(data.dailyResults, data.economics?.methodology, data.monthly);
  const monthCells = Object.values(table.cells).filter(cell => cell.month !== null);
  expect(monthCells.reduce((sum, cell) => sum + cell.roi, 0)).toBeCloseTo(3536.9, 8);
  expect(monthCells.some(cell => cell.roi > original.cells[cell.key].roi)).toBe(true);
  for (const cell of monthCells) {
    expect(cell.realizedPnl).toBe(original.cells[cell.key].realizedPnl);
    expect(cell.trades).toBe(original.cells[cell.key].trades);
  }
  expect(modeled.trades).toBe(data.trades);
  expect(modeled.followers).toBe(data.followers);
  expect(modeled.trader).toBe(data.trader);
  const other = { ...data, trader: { ...data.trader, id: 'VX-001' } };
  expect(projectNataModelRoi(other)).toBe(other);
  expect(projectNataModelRoi(null)).toBeNull();
});
