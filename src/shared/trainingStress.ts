import { createHash } from 'node:crypto';

/** The published training scenario and private replay use the same seeded targets. */
export function trainingStressParameters(seed: string) {
  const hash = createHash('sha256').update('queue-stress-v1:' + seed).digest();
  return {
    days: 5 + hash.readUInt32BE(0) % 3,
    growth: 7285 + hash.readUInt32BE(4) % (12756 - 7285 + 1),
  };
}

export function stressBatch(
  asset: { seed: string; growth: number },
  episode: { start: number; base: number; length: number },
  offset: number,
  count: number,
) {
  const { start, base, length } = episode;
  const hash = createHash('sha256').update(asset.seed).digest();
  const phase = (hash.readUInt32BE(0) / 2 ** 32) * 2 * Math.PI;
  const target = 1 + asset.growth / 100;
  function price(i: number) {
    if (i === 0) return base;
    if (i === length) return base * target;
    const t = i / length;
    const correction =
      Math.sin(Math.PI * t) * (0.19 * Math.sin(32 * t + phase) + 0.035 * Math.sin(173 * t + phase));
    return base * Math.exp(Math.log(target) * t + correction);
  }
  return Array.from({ length: count }, (_, j) => {
    const i = offset + j;
    const open = price(i);
    const close = price(i + 1);
    const wick = 0.0005 * (1 + Math.sin(i + phase));
    return { time: start + i * 60, open, high: Math.max(open, close) * (1 + wick),
      low: Math.min(open, close) / (1 + wick), close, volume: null };
  });
}
