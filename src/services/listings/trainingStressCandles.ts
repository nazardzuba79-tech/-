import { stressBatch } from '../../shared/trainingStress';
import { REALISM_PROFILES, realisticHour, realisticTicks } from '../testMarkets/simulationRealism';
import { pauseInsideHour, waveHours } from '../testMarkets/simulationWaves';
import { MINUTE_MS } from '../testMarkets/testMarketSimulation';

const HOURS_PER_DAY = 24;
const MINUTES_PER_HOUR = 60;
const MINUTES_PER_DAY = HOURS_PER_DAY * MINUTES_PER_HOUR;
const MINUTES_PER_BODY = 5;
const TICKS_PER_MINUTE = 6;

/** Model an early multi-day pullback, then rejoin the original stress scenario. */
export function trainingStressMinutes(
  seed: string, base: number, hours: number, growth: number, start: number, from: number, cutoff: number,
) {
  const asset = { seed, growth };
  const episode = { start: 0, base, length: hours * MINUTES_PER_HOUR };
  const firstBreakout = base * Math.pow(1 + growth / 100, .43);
  const earlyAnchors = [base, firstBreakout, firstBreakout * .78];
  const anchor = (day: number) =>
    earlyAnchors[day] ?? stressBatch(asset, episode, day * MINUTES_PER_DAY - 1, 1)[0].close;
  const firstMinute = (from - start) / MINUTE_MS;
  const cutoffMinute = (cutoff - start) / MINUTE_MS;
  const bars = [];
  for (let day = Math.floor(firstMinute / MINUTES_PER_DAY); day * MINUTES_PER_DAY < cutoffMinute; day++) {
    const firstHour = day * HOURS_PER_DAY;
    const dayOpen = anchor(day);
    const dayClose = anchor(day + 1);
    const waveSeed = firstHour + HOURS_PER_DAY === hours ? seed + ':closing-session-1' : seed;
    const waves = waveHours(waveSeed, day, firstHour, HOURS_PER_DAY, Math.log(dayClose / dayOpen));
    let hourOpen = dayOpen;
    for (const [i, wave] of waves.entries()) {
      const hour = firstHour + i;
      const hourClose = i === HOURS_PER_DAY - 1 ? dayClose : hourOpen * Math.exp(wave.logReturn);
      const minute = hour * MINUTES_PER_HOUR;
      if (minute < cutoffMinute && minute + MINUTES_PER_HOUR > firstMinute) {
        const params = REALISM_PROFILES[wave.profile];
        const cluster = wave.volatility;
        const sigma = Math.max(.009, Math.abs(wave.logReturn) * .12, wave.trendStep * .55) * cluster;
        const shape = realisticHour({
          seed, offset: 0, hour, regime: wave.regime,
          previousRegime: waves[i - 1]?.regime ?? null, nextRegime: waves[i + 1]?.regime ?? null,
          logReturn: wave.logReturn, sigma, trendStep: wave.trendStep, params,
        });
        const steps = pauseInsideHour(seed, hour, wave, shape.steps, start % (15 * MINUTE_MS) === 0);
        const quotePerBody = 5200 * Math.pow(hourOpen / base, .3) * wave.volume;
        let open = hourOpen;
        for (const [slot, step] of steps.entries()) {
          const close = slot === steps.length - 1 ? hourClose : open * Math.exp(step);
          const slotMinute = minute + slot * MINUTES_PER_BODY;
          if (slotMinute < cutoffMinute && slotMinute + MINUTES_PER_BODY > firstMinute) {
            const ticks = realisticTicks(seed, 0, hour, slot, open, close, shape.shapes[slot], cluster, quotePerBody, params);
            for (let m = Math.max(firstMinute, slotMinute); m < Math.min(cutoffMinute, slotMinute + MINUTES_PER_BODY); m++) {
              const offset = (m - slotMinute) * TICKS_PER_MINUTE;
              const slice = ticks.slice(offset, offset + TICKS_PER_MINUTE);
              bars.push({
                openTime: start + m * MINUTE_MS, open: ticks[offset - 1]?.price ?? open,
                high: Math.max(...slice.map(tick => tick.high)), low: Math.min(...slice.map(tick => tick.low)),
                close: slice[slice.length - 1].price,
                volume: Number(slice.reduce((sum, tick) => sum + tick.volume, 0).toFixed(4)),
              });
            }
          }
          open = close;
        }
      }
      hourOpen = hourClose;
    }
  }
  return bars;
}
