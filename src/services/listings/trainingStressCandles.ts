import { stressBatch } from '../../shared/trainingStress';
import { seededRandom } from '../testMarkets/simulationRandom';
import { REALISM_PROFILES, realisticHour, realisticTicks } from '../testMarkets/simulationRealism';
import { pauseInsideHour, waveHours } from '../testMarkets/simulationWaves';
import { MINUTE_MS } from '../testMarkets/testMarketSimulation';

const HOURS_PER_DAY = 24;
const MINUTES_PER_HOUR = 60;
const MINUTES_PER_DAY = HOURS_PER_DAY * MINUTES_PER_HOUR;
const MINUTES_PER_BODY = 5;
const TICKS_PER_MINUTE = 6;
const HOUR_MS = MINUTES_PER_HOUR * MINUTE_MS;

/** Give upcoming listings a full daily correction using the chart's UTC boundaries. */
function calendarAnchors(seed: string, base: number, growth: number, hours: number, start: number) {
  const firstHour = Math.max(1, Math.round(HOURS_PER_DAY - (start / HOUR_MS) % HOURS_PER_DAY));
  const boundaries = [0];
  for (let hour = firstHour; hour < hours; hour += HOURS_PER_DAY) boundaries.push(hour);
  boundaries.push(hours);

  const random = seededRandom(seed, 'public-training-daily');
  const target = 1 + growth / 100;
  const targetLog = Math.log(target);
  const breakout = targetLog * (.37 + random() * .08);
  const pullback = breakout + Math.log(.69 + random() * .12);
  const pullbackHour = boundaries[3];
  return boundaries.map((hour, i) => {
    if (hour === hours) return { hour, price: base * target };
    const progress = (hour - pullbackHour) / (hours - pullbackHour);
    const log = i === 0 ? 0
      : i === 1 ? breakout * (.25 + firstHour / HOURS_PER_DAY * .28)
      : i === 2 ? breakout
      : pullback + (targetLog - pullback) * progress + (random() - .5) * .24 * Math.sin(Math.PI * progress);
    return { hour, price: base * Math.exp(log) };
  });
}

function closingWaves(seed: string, block: number, start: number, hours: number, total: number) {
  // Finish near the planned target without a large overshoot and last-hour crash.
  let best = waveHours(seed, block, start, hours, total);
  let lowestOvershoot = Infinity;
  for (let variant = 0; variant < 12; variant++) {
    const waves = variant === 0 ? best : waveHours(seed + ':' + variant, block, start, hours, total);
    let close = 0;
    let peak = 0;
    for (const wave of waves) {
      close += wave.logReturn;
      peak = Math.max(peak, close);
    }
    const overshoot = peak - total;
    if (overshoot <= .025) return waves;
    if (overshoot < lowestOvershoot) {
      best = waves;
      lowestOvershoot = overshoot;
    }
  }
  return best;
}

export function trainingStressMinutes(
  seed: string, base: number, hours: number, growth: number, start: number, from: number, cutoff: number,
  preserveLaunchedModel: boolean,
) {
  const asset = { seed, growth };
  const episode = { start: 0, base, length: hours * MINUTES_PER_HOUR };
  const firstBreakout = base * Math.pow(1 + growth / 100, .43);
  const earlyAnchors = [base, firstBreakout, firstBreakout * .78];
  const anchors = preserveLaunchedModel
    ? Array.from({ length: hours / HOURS_PER_DAY + 1 }, (_, day) => ({
      hour: day * HOURS_PER_DAY,
      price: earlyAnchors[day] ?? stressBatch(asset, episode, day * MINUTES_PER_DAY - 1, 1)[0].close,
    }))
    : calendarAnchors(seed, base, growth, hours, start);
  const firstMinute = (from - start) / MINUTE_MS;
  const cutoffMinute = (cutoff - start) / MINUTE_MS;
  const bars = [];
  for (let block = 0; block + 1 < anchors.length; block++) {
    const { hour: firstHour, price: dayOpen } = anchors[block];
    const { hour: lastHour, price: dayClose } = anchors[block + 1];
    if (firstHour * MINUTES_PER_HOUR >= cutoffMinute) break;
    if (lastHour * MINUTES_PER_HOUR <= firstMinute) continue;
    const waveSeed = lastHour === hours ? seed + ':closing-session-1' : seed;
    const logReturn = Math.log(dayClose / dayOpen);
    const planWaves = lastHour === hours && !preserveLaunchedModel ? closingWaves : waveHours;
    const waves = planWaves(waveSeed, block, firstHour, lastHour - firstHour, logReturn);
    let hourOpen = dayOpen;
    for (const [i, wave] of waves.entries()) {
      const hour = firstHour + i;
      const hourClose = hour + 1 === lastHour ? dayClose : hourOpen * Math.exp(wave.logReturn);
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
