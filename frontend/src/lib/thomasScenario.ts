import BigNumber from "bignumber.js";

type Point = { label: string; capital: number; exactCapital: string };

export function scenarioCapital(
  initial: number | string,
  monthlyReturns: readonly number[],
  months: number,
  reinvest: boolean,
): Point[] {
  const principal = new BigNumber(initial);
  if (
    !Number.isFinite(principal.toNumber()) || principal.lt(0.01) ||
    ![1, 3, 6, 12, 24].includes(months) || monthlyReturns.length < months
  ) return [];

  const points: Point[] = [{ label: "Старт", capital: principal.toNumber(), exactCapital: principal.toFixed() }];
  let capital = principal;
  for (const rate of monthlyReturns.slice(-months)) {
    if (!Number.isFinite(rate) || rate < -100) return [];
    const monthlyProfit = (reinvest ? capital : principal).times(rate).shiftedBy(-2);
    capital = capital.plus(monthlyProfit);
    const chartValue = capital.toNumber();
    if (!Number.isFinite(chartValue)) return [];
    points.push({ label: "Мес. " + points.length, capital: chartValue, exactCapital: capital.toFixed() });
  }
  return points;
}
