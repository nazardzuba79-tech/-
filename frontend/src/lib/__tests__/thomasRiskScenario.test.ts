import { calculateThomasRiskScenario } from "../../pages/quant-marketplace/data/thomasRiskScenario";
import { catalogue } from "../../pages/quant-marketplace/data/catalogue";
import { examplePresentation } from "../../../../src/services/quantPresentation";
import { THOMAS_SHOWCASE, updateLegacyThomasShowcase } from "../../pages/quant-marketplace/data/thomasShowcase";

test("24-month hypothetical trade sample reproduces +7348% and all eleven risk values", () => {
  const example = examplePresentation();
  const s = calculateThomasRiskScenario(example.monthlyReturns, example.exampleWinRate);
  expect(s).not.toBeNull();
  expect(s!.sharpeRatio).toBeCloseTo(5.5618549405, 6);
  expect(s!.sortinoRatio).toBeCloseTo(5.9009051519, 6);
  expect(s!.calmarRatio).toBeCloseTo(22.187204432, 6);
  expect(s!.profitFactor).toBeCloseTo(2.8939024896, 6);
  expect(s!.recoveryFactor).toBeCloseTo(9.0269607279, 6);
  expect(s!.annualizedVolatility).toBeCloseTo(40.4001499835, 6);
  expect(s!.avgWinPct).toBeCloseTo(0.7614825413, 6);
  expect(s!.avgLossPct).toBe(-10);
  expect(s!.expectancyPct).toBeCloseTo(0.4493995476, 6);
  expect(s!.maxConsecutiveWins).toBe(96);
  expect(s!.maxConsecutiveLosses).toBe(4);
  expect(971 * Math.log1p(s!.avgWinPct / 100)
    + 29 * Math.log1p(s!.avgLossPct / 100))
    .toBeCloseTo(Math.log(1 + 7348 / 100), 8);
});

test("risk model applies only to invited Thomas scenario and never to verified/source-free data", () => {
  const example = examplePresentation();
  const showcased = catalogue(20, {}, false, undefined, [], example);
  const thomas = showcased.find(s => s.id === "range")!;
  expect(thomas.statistics.sharpeRatio).toBeCloseTo(5.56, 2);
  expect(thomas.returnAllArithmetic).toBe(7348);
  expect(thomas.winRate).toBe(97.1);
  expect(showcased.filter(s => s.id !== "range").every(s => !s.statistics.sharpeRatio)).toBe(true);

  const ordinary = catalogue(20, {}, false, { status: "unavailable" });
  expect(ordinary.find(s => s.id === "range")?.statistics).toEqual({});
  expect(calculateThomasRiskScenario([], 97.1)).toBeNull();
  expect(calculateThomasRiskScenario(example.monthlyReturns, 70)).toBeNull();
  expect(calculateThomasRiskScenario([...Array(23).fill(306), NaN], 97.1)).toBeNull();
});

test("Thomas monthly model varies across both years while keeping all period totals consistent", () => {
  const thomas = catalogue(20, {}, false, undefined, [], THOMAS_SHOWCASE).find(s => s.id === "range")!;
  const months = thomas.monthly24.map(month => month.returnPct);
  const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);

  expect(months).toHaveLength(24);
  expect(new Set(months).size).toBe(24);
  expect(Math.min(...months)).toBe(160);
  expect(Math.max(...months)).toBe(420);
  expect(sum(months.slice(0, 12))).toBe(3672);
  expect(sum(months.slice(12))).toBe(3676);
  expect(thomas.returnAllArithmetic).toBe(sum(months));
  expect(thomas.returnAllArithmetic).toBe(7348);
  expect(thomas.series.ALL.map(point => point.value)).toEqual(
    [0, ...months.map((_, index) => sum(months.slice(0, index + 1)))],
  );
  expect(thomas.return1yArithmetic).toBe(3676);
  expect(thomas.series["90D"].at(-1)?.value).toBe(922);
  expect(thomas.return30d).toBe(310);
  expect(thomas.source).toBe("model");
  expect(thomas.netPnl).toBeNull();
});

test("only the legacy flat invitation sample is updated", () => {
  const legacy = examplePresentation();
  expect(updateLegacyThomasShowcase(legacy)).toEqual(THOMAS_SHOWCASE);
  expect(legacy.monthlyReturns.every((value, index) => value === (index === 23 ? 310 : 306))).toBe(true);
  const custom = { ...legacy, monthlyReturns: [200, ...legacy.monthlyReturns.slice(1)] };
  expect(updateLegacyThomasShowcase(custom)).toBe(custom);
});
