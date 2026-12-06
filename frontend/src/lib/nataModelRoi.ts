import { KSENIA_TRADER_ID, type KseniaResponse } from './kseniaCopyTrading';

const ROI_90D = 671.6;
const ROI_ALL = 3536.9;
const DAY_MS = 86_400_000;

/** Reweight the existing synthetic days for the Nata ROI presentation only. */
export function projectNataModelRoi(data: KseniaResponse | null | undefined): KseniaResponse | null | undefined {
  if (data?.trader?.id !== KSENIA_TRADER_ID || data.provenance !== 'SYNTHETIC_REVIEW'
    || data.economics?.methodology !== 'CASH_FLOW_ADJUSTED_SIMPLE_RETURN') return data;

  const { dailyResults, economics } = data;
  const opening = data.equityHistory[0];
  const end = data.equityHistory[data.equityHistory.length - 1]?.date;
  const endTime = end ? Date.parse(end + 'T00:00:00Z') : NaN;
  if (!opening || !Number.isFinite(endTime) || !dailyResults.length
    || opening.date >= dailyResults[0].date || dailyResults[dailyResults.length - 1]?.date !== end) return data;

  const cutoff = (days: number) => new Date(endTime - days * DAY_MS).toISOString().slice(0, 10);
  const cutoff90 = cutoff(90);
  const cutoff30 = cutoff(30);
  const segment = (date: string) => date <= cutoff90 ? 0 : date <= cutoff30 ? 1 : 2;
  const totals = [0, 0, 0];
  for (const day of dailyResults) totals[segment(day.date)] += day.dailyReturn;
  const targets = [(ROI_ALL - ROI_90D) / 100, ROI_90D / 100 - totals[2], totals[2]];
  if (![totals[0], totals[1], targets[1]].every(value => Number.isFinite(value) && value > 0)) return data;
  const scales = [targets[0] / totals[0], targets[1] / totals[1], 1];

  // Positive multipliers preserve the sign and order of every supplied day.
  // The most recent 30 days and the monetary ledger keep their original inputs.
  const modeledDays = dailyResults.map(day => ({
    ...day,
    dailyReturn: day.dailyReturn * scales[segment(day.date)],
  }));
  let index = opening.equity;
  const equityHistory = [opening, ...modeledDays.map(day => {
    index += day.dailyReturn * 100;
    return { date: day.date, equity: index };
  })];
  return {
    ...data,
    dailyResults: modeledDays,
    equityHistory,
    analytics: {
      ...data.analytics,
      roi90: ROI_90D,
      roiAll: ROI_ALL,
      allTime: { ...data.analytics.allTime, roi: ROI_ALL },
    },
    economics: {
      ...economics,
      periods: {
        ...economics.periods,
        '90D': { ...economics.periods['90D'], roi: ROI_90D },
        ALL: { ...economics.periods.ALL, roi: ROI_ALL },
      },
    },
  };
}
