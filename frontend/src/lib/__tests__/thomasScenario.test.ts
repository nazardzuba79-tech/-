import { scenarioCapital } from "../thomasScenario";
import { THOMAS_SHOWCASE } from "../../pages/quant-marketplace/data/thomasShowcase";

const rates = THOMAS_SHOWCASE.monthlyReturns;

test.each([[1, 20500], [3, 51100], [6, 91250], [12, 188800], [24, 372400]])(
  "simple capital uses the latest %i months", (months, expected) => {
    const points = scenarioCapital(5000, rates, months, false);
    expect(points).toHaveLength(months + 1);
    expect(points[0].capital).toBe(5000);
    expect(points[months].capital).toBeCloseTo(expected, 2);
  },
);

test("both modes use the same monthly rates in chronological order", () => {
  const values = [99, 10, -20, 50];
  const simple = scenarioCapital(100, values, 3, false);
  const compounded = scenarioCapital(100, values, 3, true);
  [100, 110, 90, 140].forEach((n, i) => expect(simple[i].capital).toBeCloseTo(n, 8));
  [100, 110, 88, 132].forEach((n, i) => expect(compounded[i].capital).toBeCloseTo(n, 8));
  expect(scenarioCapital(5000, [-100, 10, 25], 3, true).map(p => p.capital)).toEqual([5000, 0, 0, 0]);
});

test("a flat month preserves capital and a single month agrees in both modes", () => {
  expect(scenarioCapital(5000, [0], 1, false)[1].capital).toBe(5000);
  expect(scenarioCapital(5000, rates, 1, true)).toEqual(scenarioCapital(5000, rates, 1, false));
});

test.each([false, true])("rejects invalid or missing inputs, reinvest %s", reinvest => {
  for (const initial of [0, 0.001, NaN]) expect(scenarioCapital(initial, rates, 12, reinvest)).toEqual([]);
  for (const rate of [Infinity, NaN, -101]) expect(scenarioCapital(5000, [rate], 1, reinvest)).toEqual([]);
  expect(scenarioCapital(5000, rates, 18, reinvest)).toEqual([]);
  expect(scenarioCapital(5000, [3], 3, reinvest)).toEqual([]);
  expect(scenarioCapital(1e300, [1e20], 1, reinvest)).toEqual([]);
});

test("24-month compounded capital keeps cents above the safe integer limit", () => {
  const points = scenarioCapital("5000", rates, 24, true);
  // Independent integer-ratio calculation, with a single rounding to cents.
  const numerator = rates.reduce((n, rate) => n * BigInt(100 + rate), 500000n);
  const denominator = 100n ** 24n;
  const cents = (numerator + denominator / 2n) / denominator;
  expect(cents.toString()).toBe("132256701352441057088");
  const [whole, fraction] = points[24].exactCapital.split(".");
  const firstThree = fraction.slice(0, 3);
  expect(BigInt(whole) * 100n + (BigInt(firstThree) + 5n) / 10n).toBe(cents);
  expect(points[1].exactCapital).toBe("17700");
});
