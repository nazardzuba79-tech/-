import type { QuantPresentation } from "../../../../../src/shared/quantPresentation";

export const THOMAS_SHOWCASE: QuantPresentation = {
  source: "presentation",
  monthlyReturns: [
    254, 374, 160, 352, 306, 415, 271, 389, 226, 334, 287, 304,
    295, 391, 216, 358, 279, 412, 182, 347, 274, 420, 192, 310,
  ],
  exampleWinRate: 97.1,
};

// The invitation endpoint can still serve the original flat sample.
// Replace only that specific sample. Keep custom scenarios as supplied.
export function updateLegacyThomasShowcase(presentation: QuantPresentation): QuantPresentation {
  const { monthlyReturns } = presentation;
  if (
    monthlyReturns.length === 24 &&
    monthlyReturns.every((value, index) => value === (index === 23 ? 310 : 306))
  ) {
    return { ...presentation, monthlyReturns: THOMAS_SHOWCASE.monthlyReturns };
  }
  return presentation;
}

// The original scenario ends in November 2026. Every calendar month has one
// stable model result across reloads and all overlapping 24-month windows.
const firstMonth = 2024 * 12 + 11;
const modelTrades = [
  55, 32, 24, 43, 41, 61, 33, 47, 28, 54, 34, 46,
  38, 57, 30, 49, 39, 62, 23, 44, 37, 71, 25, 27,
];
const shortMonth = new Intl.DateTimeFormat("ru-RU", { month: "short", timeZone: "UTC" });
const fullMonth = new Intl.DateTimeFormat("ru-RU", { month: "long", timeZone: "UTC" });

export function showcaseMonths(now: number) {
  const date = new Date(now);
  const start = date.getUTCFullYear() * 12 + date.getUTCMonth() - 24;
  return Array.from({ length: 24 }, (_, index) => {
    const serial = start + index;
    const offset = serial - firstMonth;
    const slot = ((offset % 24) + 24) % 24;
    const year = Math.floor(serial / 12);
    const monthIndex = serial % 12;
    const month = new Date(Date.UTC(year, monthIndex, 1));
    const base = THOMAS_SHOWCASE.monthlyReturns[slot];
    const cycle = Math.floor(offset / 24);
    // Vary the reference return in successive cycles while preserving its scale.
    const adjustment = cycle === 0 ? 0 : 1 + ((Math.abs(cycle) * 13 + slot * 7) % 29);
    return {
      year, monthIndex,
      monthShort: shortMonth.format(month).replace(/\.$/, ""),
      monthFull: fullMonth.format(month) + " " + year,
      tradesCount: modelTrades[slot],
      returnPct: base + (slot % 2 === 0 ? adjustment : -adjustment),
      maxDrawdownPct: NaN,
    };
  });
}
