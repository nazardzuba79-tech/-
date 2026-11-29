import catalogue from './trainingListingDefinitions.json';
import { ORIGINAL_MODEL_VERSION, ORIGINAL_REGIMES } from './originalSimulationRegimes';
import { SIMULATION_QUOTE } from './history20PrivateSymbol';

export const TRAINING_INTERVALS = ['1m', '5m', '15m', '1h', '4h', '1d'] as const;
export type TrainingInterval = (typeof TRAINING_INTERVALS)[number];
export const trainingListings = catalogue.map((entry) => {
  const regime = ORIGINAL_REGIMES.find((r) => r.id === entry.regime);
  if (!regime) throw new Error('Unknown training regime ' + entry.regime);
  return Object.freeze({
    ...entry,
    regime: regime.id,
    title: regime.title,
    hours: regime.hours,
    pair: entry.ticker + '/' + SIMULATION_QUOTE,
    version: ORIGINAL_MODEL_VERSION,
  });
});
export function trainingAsset(slot: string, at: number) {
  const config = trainingListings.find((item) => item.slot === slot);
  if (!config) throw new Error('Unknown training slot');
  return {
    symbol: config.ticker,
    name: config.name,
    quote: SIMULATION_QUOTE,
    pair: config.pair,
    isTestAsset: true as const,
    isTradable: false,
    listingArmed: true,
    listingAt: at,
    initialPrice: Number(config.initialPrice),
    seed: config.seed,
    originalRegime: {
      version: config.version,
      id: config.regime,
      disclosure: 'SIMULATED_ORIGINAL_MODEL' as const,
    },
  };
}
