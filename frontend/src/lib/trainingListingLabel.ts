export const TRAINING_QUOTE_LABEL = 'USDT';

// Display only. Session requests, storage keys and order safeguards use the actual pair.
export function trainingPairLabel(pair: string): string {
  return pair.replace(/\/SIMUSDT$/, '/' + TRAINING_QUOTE_LABEL);
}
