type Point = { label: string; capital: number };

export function scenarioCapital(
  initial: number,
  monthlyReturns: readonly number[],
  months: number,
  reinvest: boolean,
): Point[] {
  if (
    !Number.isFinite(initial) || initial < 0.01 ||
    ![1, 3, 6, 12, 24].includes(months) || monthlyReturns.length < months
  ) return [];

  const points: Point[] = [{ label: "Старт", capital: initial }];
  let capital = initial;
  let totalPercent = 0;
  for (const rate of monthlyReturns.slice(-months)) {
    if (!Number.isFinite(rate) || rate < -100) return [];
    totalPercent += rate;
    capital = reinvest ? capital * (1 + rate / 100) : initial * (1 + totalPercent / 100);
    if (!Number.isFinite(capital)) return [];
    points.push({ label: "Мес. " + points.length, capital });
  }
  return points;
}
