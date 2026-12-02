import { CardReadTiming } from './cardTransport';
import { Router, Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { createHash } from 'crypto';
import { CommandScope } from './commandScope';
import { NativeCommand, NativeDemoService, NativeQuoteInput } from './service';
import { OwnerSession } from '../serviceTypes';
import { DemoEngineError, NATIVE_DEMO_MODEL } from './engine';
import { nativeAdmissionLimits } from './replay';
import { ContractRuleError } from '../math';
import { PrivateTradingError } from '../serviceTypes';
import BigNumber from 'bignumber.js';
import { historyQuery } from './historyPage';
import { bestEffortWake } from '../../services/IdleBackoffScheduler';
const key=z.string().min(8).max(100).regex(/^[a-zA-Z0-9:_-]+$/);
const positive=z.string().max(60).regex(/^\d{1,18}(?:\.\d{1,18})?$/).refine(x=>new BigNumber(x).gt(0));
const collateralAsset=z.string().trim().toUpperCase().regex(/^[A-Z0-9]{2,16}$/);
const candle=z.object({source:z.literal('BYBIT_LINEAR'),interval:z.enum(['1m','5m','15m','1h','4h','1d','1w']),openTime:z.number().int().positive(),pricePoint:z.enum(['OPEN','CLOSE'])}).strict();
const protection=z.object({takeProfit:positive.nullable().optional(),stopLoss:positive.nullable().optional(),triggerBy:z.enum(['MARK','LAST']).optional(),quantity:positive.nullable().optional()}).strict();
export const nativeCommandSchema=z.discriminatedUnion('kind',[
  z.object({kind:z.literal('OPEN'),idempotencyKey:key,symbol:z.string().regex(/^[A-Z0-9]{1,32}(?:\/)?USDT$/),side:z.enum(['LONG','SHORT']),type:z.enum(['MARKET','LIMIT']),margin:positive.optional(),quantity:positive.optional(),leverage:positive,price:positive.optional(),candle:candle.optional(),protection:protection.optional(),
    // A reducing order names the position it reduces and keeps its own
    // type: a reduce-only LIMIT rests at its price instead of becoming a
    // market close.
    reduceOnly:z.literal(true).optional(),positionId:key.optional(),
    // Omitted means Cross, which is what every order placed before this
    // field existed was. The engine validates it again on the way in.
    marginType:z.enum(['CROSS','ISOLATED']).optional(),executionMode:z.enum(['LIVE_EXECUTION','HISTORICAL_DEMO']).optional()}).strict(),
  z.object({kind:z.literal('CLOSE'),idempotencyKey:key,positionId:key,quantity:positive.optional(),candle:candle.optional()}).strict(),
  z.object({kind:z.literal('CANCEL'),idempotencyKey:key,orderId:key}).strict(),
  z.object({kind:z.literal('PROTECTION'),idempotencyKey:key,positionId:key,protection}).strict(),
  z.object({kind:z.literal('LEVERAGE'),idempotencyKey:key,positionId:key,leverage:positive}).strict(),
  z.object({kind:z.literal('REFRESH'),idempotencyKey:key}).strict(),
]).superRefine((x,c)=>{
  if(x.kind==='OPEN'&&(Boolean(x.margin)===Boolean(x.quantity)||x.type==='LIMIT'&&!x.price))c.addIssue({code:'custom',message:'Укажите маржу или количество; для лимитного ордера нужна цена'});
  if(x.kind==='OPEN'&&x.reduceOnly&&!x.positionId)c.addIssue({code:'custom',message:'Для сокращающего ордера нужна позиция'});
  if(x.kind==='OPEN'&&x.executionMode==='LIVE_EXECUTION'&&x.candle)c.addIssue({code:'custom',message:'Историческая точка недоступна для live execution'});
});
const symbol=z.string().regex(/^[A-Z0-9]{1,32}(?:\/)?USDT$/);
/** A signed decimal: PnL targets and funding rates may be negative. */
const signed=z.string().max(60).regex(/^-?\d{1,18}(?:\.\d{1,18})?$/);
export const nativeQuoteSchema=z.discriminatedUnion('kind',[
  z.object({kind:z.literal('ORDER'),symbol,side:z.enum(['LONG','SHORT']),quantity:positive,price:positive,leverage:positive,maker:z.boolean().optional(),market:z.boolean().optional()}).strict(),
  z.object({kind:z.literal('POSITION'),symbol,side:z.enum(['LONG','SHORT']),quantity:positive,entryPrice:positive,markPrice:positive,leverage:positive,allocatedMargin:signed.optional()}).strict(),
  z.object({kind:z.literal('TARGET'),symbol,side:z.enum(['LONG','SHORT']),quantity:positive,entryPrice:positive,leverage:positive,
    basis:z.enum(['GROSS','NET']),targetPnl:signed.optional(),targetRoiPercent:signed.optional(),allocatedMargin:signed.optional(),maker:z.boolean().optional()}).strict(),
  z.object({kind:z.literal('FUNDING'),symbol,side:z.enum(['LONG','SHORT']),quantity:positive,markPrice:positive,rate:signed,intervals:z.number().int().positive().max(1000).optional()}).strict(),
  z.object({kind:z.literal('PNL'),symbol,side:z.enum(['LONG','SHORT']),quantity:positive,entryPrice:positive,exitPrice:positive,leverage:positive,maker:z.boolean().optional()}).strict(),
]).superRefine((x,c)=>{
  // A target needs something to aim at. Checked on the union rather than the
  // member because `discriminatedUnion` only accepts plain object members.
  if(x.kind==='TARGET'&&x.targetPnl===undefined&&x.targetRoiPercent===undefined)c.addIssue({code:'custom',message:'Укажите целевой PnL или ROI'});
});

export const NATIVE_ERROR_TEXT:Record<string,string>={
  HISTORICAL_ENTRY_REQUIRED:'Выберите точку входа на графике.',EXECUTION_MODE_MISMATCH:'Сначала закройте позиции и отмените ордера другого режима.',
  HISTORY_GAP:'История содержит пропуски. Сделка не записана.',HISTORY_LIMIT:'Слишком длинный участок истории для одного расчёта.',MARK_HISTORY_GAP:'Нет Mark Price истории для этого участка.',
  // Say what the trader can act on. The cause here is genuinely the
  // account's free collateral, so it is named as that and nothing else —
  // it is NOT reported as a contract-size problem, and it no longer calls
  // the account a demo account in the one place the owner sees.
  INSUFFICIENT_DEMO_MARGIN:'Вам не хватает средств для размещения этого ордера.',
  MARGIN_TYPE_MISMATCH:'Этот ордер относится к другому типу маржи, чем позиция.',
  INVALID_MARGIN_TYPE:'Неизвестный тип маржи.',
  INSUFFICIENT_FILL_MARGIN:'Вам не хватает средств для исполнения этого ордера.',
  // A reducing order names ONE position. These say which part of the name did not fit.
  POSITION_ID_REQUIRED:'Для сокращающего ордера нужна позиция.',INVALID_REDUCE_SIDE:'Сокращающий ордер должен быть противоположен стороне позиции.',
  INVALID_REDUCE_SYMBOL:'Позиция относится к другому контракту.',INCONSISTENT_BOOK:'Стакан изменился во время расчёта. Повторите.',
  ENTRY_MARK_UNAVAILABLE:'Недостаточно Mark Price истории для выбранной свечи.',POSITION_NOT_OPEN:'Позиция уже закрыта или не найдена.',
  INVALID_TRIGGER_PRICE:'Проверьте цену TP/SL относительно текущей цены.',INVALID_TRIGGER_STEP:'Цена TP/SL не кратна шагу цены.',INVALID_PROTECTION_QUANTITY:'Количество TP/SL больше позиции или не кратно шагу.',
  SET_EXISTING_POSITION_LEVERAGE_FIRST:'Сначала измените плечо уже открытой позиции.',CANCEL_ORDERS_BEFORE_LEVERAGE:'Сначала отмените активные ордера этой позиции.',
  EXIT_BEFORE_ENTRY:'Свеча выхода должна быть позже входа.',CONTRACT_LIMIT:`Одновременно можно держать не более ${nativeAdmissionLimits().contracts} разных контрактов. Закройте позицию, чтобы открыть новый контракт.`,
  CLOSE_EXCEEDS_POSITION:'Количество больше открытой позиции.',LIMIT_PRICE_REQUIRED:'Укажите лимитную цену.',ORDER_NOT_OPEN:'Ордер уже исполнен или отменён.',ORDER_NOT_FOUND:'Ордер не найден.',
  LATEST_MARK_STALE:'Котировка устарела. Повторите.',STALE_BOOK:'Стакан устарел. Повторите.',COMMAND_LIMIT:'Достигнут лимит новых сделок на этом счёте. Закрытие и отмена по-прежнему доступны.',JOURNAL_LIMIT:'Журнал счёта слишком велик для расчёта.',ACCOUNT_MISSING:'Демо-счёт не подключён.',POSITION_MISSING:'Позиция не найдена.',
};
const NATIVE_INPUT_ERROR_TEXT:Record<string,string>={
  INVALID_ORDER_SIZE:'Размер ордера вне лимитов контракта.',INVALID_QUANTITY_STEP:'Количество не кратно шагу контракта.',
  INVALID_PRICE_STEP:'Цена не кратна шагу цены контракта.',INVALID_LEVERAGE:'Недопустимое плечо для контракта.',TIER_LEVERAGE_EXCEEDED:'Плечо выше допустимого для такого размера позиции.',
  RISK_LIMIT_EXCEEDED:'Позиция превышает лимит риска контракта.',INVALID_QUANTITY:'Маржа слишком мала для минимального количества.',INVALID_AMOUNT:'Проверьте числовые значения.',INVALID_PRICE:'Проверьте цену.',
};
/** The contract limits by their own names, so a refusal quotes the rule the
 *  exchange publishes rather than a paraphrase of it. */
const LIMIT_TEXT:Record<string,string>={
  qtyStep:'Шаг количества',tickSize:'Шаг цены',minOrderQty:'Минимальное количество',maxOrderQty:'Максимальное количество лимитного ордера',
  maxMarketOrderQty:'Максимальное количество рыночного ордера',minNotionalValue:'Минимальная стоимость ордера, USDT',
  minLeverage:'Минимальное плечо',maxLeverage:'Максимальное плечо',leverageStep:'Шаг плеча',tierMaxLeverage:'Максимальное плечо для этого размера позиции',
};
/** Does this account, as a command left it, need the server-side limit pass?
 * The same two facts the pass's own scan selects on: an OPEN position or a
 * working (OPEN / PARTIALLY_FILLED) order. A reply of any other shape answers
 * yes — an unrecognised reply must never be the reason the pass sleeps. */
export function nativeReplyHasWork(reply:unknown):boolean{
  const view=reply as {positions?:unknown;orders?:unknown}|null;
  if(!view||!Array.isArray(view.positions)||!Array.isArray(view.orders))return true;
  return view.positions.some((p:any)=>p?.status==='OPEN')
    ||view.orders.some((o:any)=>o?.status==='OPEN'||o?.status==='PARTIALLY_FILLED');
}

/** Mount ONLY below the existing authenticated owner+ADMIN+session middleware.
 * `onWork` wakes the server-side limit pass after the COMMITTED command that
 * leaves it something to do, and after a session admission (which is what
 * lets a sleeping pass act for an account whose previous session expired). */
export function nativeDemoRoutes(service:NativeDemoService,actor:(res:Response)=>OwnerSession,onWork:()=>void=()=>{},clientTier:'SUPREME_VIP'|null='SUPREME_VIP'){
  const r=Router();const wake=bestEffortWake(onWork,'native-limit-pass');const handle=(run:(req:Request,res:Response)=>Promise<unknown>)=>(req:Request,res:Response,next:NextFunction)=>void run(req,res).then(result=>res.json(result)).catch(next);
  r.get('/state',handle((_req,res)=>service.state(actor(res))));
  r.get('/live',handle((_req,res)=>service.live(actor(res))));
  // Session admission for the existing executor, separate from pure GET revaluation.
  r.post('/execution-session',handle(async(_req,res)=>{
    if(!service.repository.activate)throw new PrivateTradingError('live_unavailable','Счёт временно недоступен',503);
    await service.repository.activate(actor(res));wake();return{ok:true};
  }));
  r.get('/history',handle((req,res)=>{
    if(!service.repository.history)throw new PrivateTradingError('history_unavailable','История временно недоступна',503);
    return service.repository.history(actor(res),historyQuery.parse(req.query));
  }));
  // The terminal's order form sizes against these. Without them the client
  // can only guess a quantity and let the engine refuse it, which is exactly
  // how a slider-sized order used to fail on the contract's quantity step.
  // The Cross collateral base: every wallet asset priced in the settle
  // asset, with the unpriced ones named rather than silently valued at 0.
  // The single authoritative account: equity, margins, the liquidation
  // verdict and the ledger that explains every change to the balance.
  r.get('/account',handle(async(_req,res)=>{
    const result=await service.account(actor(res));
    if(!result)throw new PrivateTradingError('initialize_demo','Сначала подключите демо-баланс',409);
    return result;
  }));
  r.get('/collateral',handle((_req,res)=>service.collateral(actor(res))));
  r.post('/collateral-preference',handle(async(req,res)=>{
    const input=z.object({asset:collateralAsset,enabled:z.boolean(),idempotencyKey:key}).strict().parse(req.body);
    const result=await service.setCollateralPreference(actor(res),input.asset,input.enabled,input.idempotencyKey);
    return {...result,clientTier};
  }));
  // The Wallet page's ONE request: the same authoritative account the
  // terminal reads, together with the per-asset collateral it was computed
  // from, so the two surfaces cannot report different equity and the page
  // never needs a second round trip to fill in its rows.
  r.get('/wallet',handle(async(_req,res)=>{
    const result=await service.wallet(actor(res));
    if(!result)throw new PrivateTradingError('initialize_demo','Сначала подключите демо-баланс',409);
    return {...result,clientTier};
  }));
  r.get('/contracts/:symbol',handle((req,res)=>service.contract(actor(res),z.string().regex(/^[A-Z0-9]{1,32}USDT$/).parse(req.params.symbol))));
  r.post('/initialize',handle((req,res)=>{const input=z.object({idempotencyKey:key,acceptedModel:z.literal(NATIVE_DEMO_MODEL.version)}).strict().parse(req.body);return service.initialize(actor(res),input.idempotencyKey);}));
  r.post('/commands',handle((req,res)=>{
    const input=nativeCommandSchema.parse(req.body) as NativeCommand;
    // Existing authenticated terminal builds sent the selected candle before
    // the mode field existed. New HTTP entries use the hybrid policy; stored
    // journal instructions are never rewritten or reinterpreted here.
    if(input.kind==='OPEN'&&input.candle&&!input.reduceOnly&&!input.executionMode)input.executionMode='HISTORICAL_DEMO';
    const scope=new CommandScope(input.kind);
    res.setHeader('X-Native-Request-Id',scope.id);
    scope.trace('http.accepted',{keyHash:createHash('sha256').update(input.idempotencyKey).digest('hex').slice(0,16)});
    if(input.kind==='OPEN')scope.trace('entry.reference',{executionMode:input.executionMode??'LIVE_EXECUTION',symbol:input.symbol,candle:input.candle??null});
    res.once('finish',()=>scope.trace('http.finish',{status:res.statusCode}));
    res.once('close',()=>{if(!res.writableFinished)scope.trace('http.disconnected');});
    return service.command(actor(res),input,{scope}).then(reply=>{if(nativeReplyHasWork(reply))wake();return reply;});
  }));
  /**
   * PRICING, NOT TRADING. This route computes and returns; it writes nothing,
   * issues no command and creates no revision, which is why it takes no
   * idempotency key — there is nothing to be idempotent about. It sits behind
   * the same owner gate as every other native route.
   */
  r.post('/quote',handle((req,res)=>service.priceQuote(actor(res),nativeQuoteSchema.parse(req.body) as NativeQuoteInput)));
  r.post('/cards',handle(async (req,res)=>{
    const id=z.object({positionId:key}).strict().parse(req.body).positionId;
    const timing=new CardReadTiming();
    const card=await service.card(actor(res),id,undefined,timing);
    const allowedOrigin = res.get('Access-Control-Allow-Origin');
    if (allowedOrigin && allowedOrigin === req.get('Origin')) {
      res.setHeader('Timing-Allow-Origin', allowedOrigin);
      res.vary('Origin');
    }
    res.setHeader('Server-Timing',timing.header(res.locals.cardRequestStart));
    return card;
  }));
  r.get('/cards/:revision/:positionId',handle((req,res)=>service.card(actor(res),z.string().min(8).max(280).regex(/^[a-zA-Z0-9:_-]+$/).parse(req.params.positionId),z.coerce.number().int().positive().parse(req.params.revision))));
  r.use((e:unknown,_req:Request,res:Response,next:NextFunction)=>{
    if(e instanceof DemoEngineError){
      // A code the trader has never seen is not a message. The code still
      // travels — the client maps it to its own localized text, and the
      // logs keep it — but the human-readable field never becomes one.
      if(!NATIVE_ERROR_TEXT[e.code])console.warn('[native] unmapped engine error',e.code);
      return res.status(409).json({code:e.code,error:NATIVE_ERROR_TEXT[e.code]??'Операция не выполнена. Проверьте параметры ордера.'});
    }
    // Contract-rule violations from the shared decimal validators are the owner's input, not a server fault.
    // A refusal names the limit it hit and the value that limit allows: without
    // them "вне лимитов контракта" tells the trader nothing they can act on.
    if(e instanceof ContractRuleError)return res.status(400).json({code:e.message,limit:e.detail.limit,allowed:e.detail.allowed,actual:e.detail.actual,
      error:`${NATIVE_INPUT_ERROR_TEXT[e.message]??'Ордер отклонён контрактом.'} ${LIMIT_TEXT[e.detail.limit]??e.detail.limit}: ${e.detail.allowed}. Запрошено: ${e.detail.actual}.`});
    if(e instanceof Error&&Object.prototype.hasOwnProperty.call(NATIVE_INPUT_ERROR_TEXT,e.message))return res.status(400).json({code:e.message,error:NATIVE_INPUT_ERROR_TEXT[e.message]});
    next(e);
  });return r;
}
