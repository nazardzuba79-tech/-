// Public aliases of the four already-launched, display-only models.
const symbols = new Set(['AITH', 'ECLV', 'NRYIA', 'AELRI']);

export function isLaunchedModelSymbol(symbol: string): boolean {
  return symbols.has(symbol.toUpperCase());
}

export function isLaunchedSpotAlias(pair: string): boolean {
  return isLaunchedModelSymbol(pair.trim().replace(/[/_-]?USDT$/i, ''));
}
