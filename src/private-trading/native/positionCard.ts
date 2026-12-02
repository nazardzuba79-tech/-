import BigNumber from 'bignumber.js';
import { createHmac, timingSafeEqual } from 'crypto';
import { settledCardHistory } from '../cardHistory';
import { DemoEngineError, demoPositionView, emptyDemoState, type DemoEvent, type DemoPosition } from './engine';
import type { NativeAccount } from './store';

export const nativeCardKinds = ['OPEN','CLOSE','TAKE_PROFIT','STOP_LOSS','LIQUIDATION','FUNDING'];
export type CardEvent = Pick<DemoEvent, 'kind'|'time'|'quantity'|'price'|'cashflow'>;
export type CardHistory = ReturnType<typeof settledCardHistory>;
export interface CardPositionSource {
  revision: number;
  executionMode: string;
  time: number;
  position: DemoPosition;
  events: CardEvent[];
}
export interface CardMark { price: string; time: number }

/** For adapters that already hold immutable revisions in memory. */
export function positionCardSource(account:NativeAccount,id:string): CardPositionSource | null {
  const position=account.snapshot.positions.find(p=>p.id===id);
  return position?{position,revision:account.revision,time:account.snapshot.time,executionMode:account.executionMode??'LIVE_EXECUTION',
    events:account.snapshot.events.filter(e=>e.positionId===id && nativeCardKinds.includes(e.kind))}:null;
}

export function cardHistory(events: CardEvent[], realized: string): CardHistory {
  return settledCardHistory(events.map(e => ({time:e.time, amount:e.cashflow})), realized);
}

// Immutable revision supplies the position and all booked settlements. The
// server authenticates only the ephemeral provider observation missing from it.
function signature(owner: string, revision: number, id: string, mark: CardMark) {
  const secret = process.env.JWT_SECRET;
  if (!secret) throw new Error('Card signing key unavailable');
  return createHmac('sha256', secret).update(JSON.stringify(['voltex/futures/card/v1',owner,revision,id,mark.time,mark.price])).digest();
}
export function cardReference(owner: string, revision: number, id: string, mark?: CardMark) {
  const base = 'native:' + revision + ':' + id;
  if (!mark) return base;
  const price = /^[0-9]+(?:\.[0-9]+)?$/.test(mark.price) ? mark.price : new BigNumber(mark.price).toFixed();
  if (!/^[0-9]+(?:\.[0-9]+)?$/.test(price) || !Number.isSafeInteger(mark.time)) throw new DemoEngineError('MARK_MISSING');
  return base + '--v1-' + mark.time.toString(36) + '-' + price.replace('.', 'p') + '-' +
    signature(owner,revision,id,{price,time:mark.time}).toString('hex');
}
export function decodeCardReference(owner: string, revision: number, segment: string): {id: string; mark?: CardMark} {
  if (!segment.includes('--v1-')) return {id:segment};
  const m = /^(.+)--v1-([0-9a-z]+)-(\d+(?:p\d+)?)-([0-9a-f]{64})$/.exec(segment);
  if (!m) throw new DemoEngineError('POSITION_MISSING');
  const mark = {time:parseInt(m[2],36), price:m[3].replace('p','.')};
  if (!Number.isSafeInteger(mark.time) || !timingSafeEqual(signature(owner,revision,m[1],mark), Buffer.from(m[4],'hex')))
    throw new DemoEngineError('POSITION_MISSING');
  return {id:m[1],mark};
}

export function projectPositionCard(id: string, revision: number, time: number,
  view: ReturnType<typeof demoPositionView>, pnlHistory: CardHistory, events: CardEvent[] = []) {
  const open = view.status === 'OPEN';
  const exits = open ? [] : events.filter(e => e.kind !== 'OPEN' && e.kind !== 'FUNDING');
  const quantity = exits.reduce((sum,e) => sum.plus(e.quantity), new BigNumber(0));
  return {id,revision,symbol:view.symbol,side:view.side,leverage:view.leverage,
    mode:view.historical?'HISTORICAL_REPLAY' as const:'DEMO_LIVE' as const,status:view.status,
    netPnl:view.netPnl,unrealizedPnl:view.unrealizedPnl,pnl:open?view.unrealizedPnl:view.netPnl,roiPercent:view.roiPercent,
    entryPrice:view.entryPrice,valuationPrice:open?view.markPrice:(exits.at(-1)?.price??null),
    quantity:open?view.quantity:quantity.gt(0)?quantity.toFixed():null,pnlHistory,usdPnl:null,
    asOf:new Date(time).toISOString(),label:view.historical?'Historical Test':'Demo'};
}

export function capturedPositionCard(owner: string, source: CardPositionSource, mark?: CardMark) {
  const position = mark ? {...source.position,markPrice:mark.price} : source.position;
  const view = demoPositionView(emptyDemoState('0',source.time),position);
  return projectPositionCard(cardReference(owner,source.revision,position.id,mark),source.revision,
    mark?.time ?? source.time,view,cardHistory(source.events,view.realizedPnl),source.events);
}
