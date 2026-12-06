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
