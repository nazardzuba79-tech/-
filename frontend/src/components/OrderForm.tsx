import { TRAINING_QUOTE_LABEL } from '../lib/trainingListingLabel';
import { browserSetInterval, browserClearInterval } from '../lib/browserActivity';
import { useState, useEffect, useRef, FormEvent } from 'react';
import { api, ApiError, getToken, onSessionChange } from '../lib/api';
import { onSpendableBalancesChanged } from '../lib/balanceInvalidation';
import { readVtaIntent, prepareVtaIntent, clearVtaIntent, withVtaSaleLock } from '../lib/vtaSaleIntent';
import { useVtaSpotAccount } from '../lib/useVtaSpotAccount';
import { useMarketTicker } from '../lib/useMarketData';
import { useLanguage } from '../lib/i18n';
import { formatPrice, formatAmount, formatCompact } from '../lib/formatNumber';
import { formatSpotBookNumber } from '../lib/spotOrderBook';
import { useToast } from '../lib/toast';
import { parseChangePercent } from '../lib/priceChange';
import { positiveOrderNumber, orderFundingPrice, balancePercentageQuantity } from '../lib/spotOrderEntry';
import { spotOrderFeedback, type SpotOrderFeedback } from '../lib/spotOrderFeedback';
import { customerErrorText } from '../lib/customerError';
import { isLaunchedModelPair, isManagedTradablePair, isTestMarketPair } from '../lib/testMarkets';
import { MOBILE_TERMINAL_QUERY, useMediaQuery } from '../lib/useMediaQuery';
import { orderDecimal, ticketTotal, ticketQuantity } from '../lib/orderTicketNumbers';
import { useOrderTicketAccess } from '../lib/useOrderTicketAccess';
import type { DemoSpotMode } from '../lib/demoSpot';

// The exchange charges no trading fee anywhere in this codebase (see the
// "0% fee" claim already on the registration page) — shown here as an
// honest 0.00, not a fabricated rate.

type OrderFamily = 'LIMIT' | 'MARKET' | 'STOP' | 'TAKE_PROFIT' | 'OCO';
type Execution = 'LIMIT' | 'MARKET';

export interface PickedPrice {
  value: string;
  pair?: string;
  /** Bumped on every pick so clicking the same level twice still applies. */
  seq: number;
}

export function OrderForm({
  pair,
  onPlaced,
  pickedPrice,
  refreshKey = 0,
  demo = 'off',
  isolated = false,
  trainingPrice,
  trainingStats,
  presentationOnly = false,
  awaitingPair = false,
  sideRequest = null,
}: {
  pair: string;
  onPlaced: () => void;
  pickedPrice?: PickedPrice | null;
  refreshKey?: number;
  /** Demo Spot (lib/demoSpot): which ledger this account trades on this
   * pair. TradePage passes 'off' for test markets, listings and VTA. */
  demo?: DemoSpotMode;
  /** A live original-regime ticket edits drafts only. Server execution guards are independent. */
  isolated?: boolean;
  trainingPrice?: number | null;
  trainingStats?: { changePercent: number; high24h: number; low24h: number; volume24h: number; quoteVolume24h: number };
  presentationOnly?: boolean;
  awaitingPair?: boolean;
  /** Phone chart screen: «Купить» / «Продать» under the chart open the ticket on that side. A new `seq` is a new press. */
  sideRequest?: { side: 'BUY' | 'SELL'; seq: number } | null;
}) {
  const { t } = useLanguage();
  const toast = useToast();
  const ticketAccess = useOrderTicketAccess(!isolated);
  const viewer = isolated || presentationOnly || !ticketAccess.allowed;
  // A phone gets the order families as one native select (see below).
  const compact = useMediaQuery(MOBILE_TERMINAL_QUERY);
  const [baseAsset, quoteAsset] = pair.split('/');
  const quoteLabel = isolated ? TRAINING_QUOTE_LABEL : quoteAsset;
  const privateVta = pair.toUpperCase() === 'VTA/USDT';
  const vta = useVtaSpotAccount(privateVta);
  // The demo ledger replaces the ordinary one; an account with nothing to
  // trade ('silent') sends nothing at all. 'spot' keeps the ordinary ledger.
  const demoLedger = (demo === 'trader' || demo === 'silent') && !privateVta;
  // With Demo Spot on, an order's request ID is kept while its outcome is
  // unknown (network error, 5xx): the same terms reuse it, so pressing Buy
  // again after a lost response cannot place twice (both ledgers).
  const demoPending = useRef<{ terms: string; requestId: string } | null>(null);
  const demoRequest = demo !== 'off' && !privateVta;
  const vtaPending = useRef<{ requestId: string; quantity: string } | null>(null);
  const [vtaUnconfirmed, setVtaUnconfirmed] = useState(false);
  const [side, setSide] = useState<'BUY' | 'SELL'>('BUY');
  const sideRequestSeq = sideRequest?.seq;
  useEffect(() => { if (sideRequest) setSide(sideRequest.side); }, [sideRequestSeq]);
  const [family, setFamily] = useState<OrderFamily>('LIMIT');
  const [execution, setExecution] = useState<Execution>('LIMIT');
  const [price, setPrice] = useState('');
  const [triggerPrice, setTriggerPrice] = useState('');
  const [ocoTakeProfitPrice, setOcoTakeProfitPrice] = useState('');
  const [ocoStopTriggerPrice, setOcoStopTriggerPrice] = useState('');
  const [ocoStopLimitPrice, setOcoStopLimitPrice] = useState('');
  const [quantity, writeQuantity] = useState('');
  const [totalDraft, setTotalDraft] = useState<string | null>(null);
  function setQuantity(value: string) { setTotalDraft(null); writeQuantity(value); }
  const [percent, setPercent] = useState(0);
  const [available, setAvailable] = useState<{ base: number; quote: number }>({ base: 0, quote: 0 });
  const [marketPrice, setMarketPrice] = useState<number | null>(null);
  // Everything the new market-info block below the CTA shows — same ticker
  // poll that already drove marketPrice, just keeping the rest of the
  // payload instead of discarding it. No extra request.
  const [marketStats, setMarketStats] = useState<{
    changePercent24h: number;
    high24h: number;
    low24h: number;
    volume24h: number;
    quoteVolume24h: number;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);
  const [balanceReady, setBalanceReady] = useState(false);
  const [balanceError, setBalanceError] = useState(false);
  const [balanceLoading, setBalanceLoading] = useState(true);
  const [balanceVersion, setBalanceVersion] = useState(0);
  useEffect(() => onSpendableBalancesChanged(() => {
    if (privateVta) return;
    setBalanceReady(false);
    setBalanceVersion(version => version + 1);
  }), [privateVta]);
  // An upcoming listing (VOLTORA) shows the whole form, like any pair, but
  // trading has not opened: a Buy/Sell answers with that and sends nothing.
  // The server refuses the pair on its own as well (OrderService).
  // NRX and a tradable managed listing use the ordinary Spot order path (the server refuses them before listing).
  const notTradingYet = isTestMarketPair(pair) && pair.toUpperCase() !== 'NRX/USDT' && !isManagedTradablePair(pair) && !(privateVta && vta.snapshot && marketPrice) && !vtaUnconfirmed;
  // A market that is not open, or what a private VTA account may not do: the button is simply disabled.
  const orderBlocked = notTradingYet || (privateVta && (side === 'BUY' || family !== 'MARKET'));
  const vtaLocked = privateVta && (submitting || vtaUnconfirmed);
  useEffect(() => onSessionChange(() => {
    if (!privateVta) return;
    vtaPending.current = null; setVtaUnconfirmed(false); setQuantity(''); setError(null);
  }), [privateVta]);
  useEffect(() => {
    const accountId = vta.snapshot?.account.id;
    if (!privateVta || !accountId) return;
    const token = getToken(); let disposed = false;
    const current = () => !disposed && getToken() === token;
    const recover = async () => {
      try {
        const pending = readVtaIntent(accountId);
        if (!current()) return;
        vtaPending.current = pending; setVtaUnconfirmed(!!pending);
        if (!pending) return;
        setSide('SELL'); setFamily('MARKET'); setQuantity(pending.quantity); setError(t('trade.orderStatusUnconfirmed'));
        // Recovery is a GET only. Missing/failed lookup keeps the same intent.
        const result = await api.getVtaSale(pending.requestId);
        if (!current() || vtaPending.current?.requestId !== pending.requestId) return;
        if (result.receipt) {
          clearVtaIntent(accountId, pending.requestId);
          vtaPending.current = null; setVtaUnconfirmed(false); setQuantity(''); setError(null);
          void vta.refresh();
        }
      } catch { if (current()) setError(t('trade.orderStatusUnconfirmed')); }
    };
    void recover();
    const changed = (event: StorageEvent) => {
      if (event.key === 'exchange_token') { disposed = true; vtaPending.current = null; setVtaUnconfirmed(false); setQuantity(''); return; }
      if (event.key === 'voltex:vta-sale:v1:' + accountId) { void recover(); void vta.refresh(); }
    };
    window.addEventListener('storage', changed);
    return () => { disposed = true; window.removeEventListener('storage', changed); };
  }, [privateVta, vta.snapshot?.account.id]);
  useEffect(() => {
    if (!privateVta) return;
    setAvailable({
      base: Number(vta.snapshot?.balances.find(b => b.asset === 'VTA')?.available ?? 0),
      quote: Number(vta.snapshot?.balances.find(b => b.asset === 'USDT')?.available ?? 0),
    });
    setBalanceReady(!!vta.snapshot); setBalanceError(vta.failed); setBalanceLoading(vta.loading);
  }, [privateVta, vta.snapshot, vta.failed, vta.loading]);

  const isConditional = family === 'STOP' || family === 'TAKE_PROFIT';
  const type: 'LIMIT' | 'MARKET' | 'STOP_LIMIT' | 'STOP_MARKET' | 'TAKE_PROFIT_LIMIT' | 'TAKE_PROFIT_MARKET' =
    family === 'LIMIT'
      ? 'LIMIT'
      : family === 'MARKET'
      ? 'MARKET'
      : family === 'STOP'
      ? execution === 'LIMIT'
        ? 'STOP_LIMIT'
        : 'STOP_MARKET'
      : execution === 'LIMIT'
      ? 'TAKE_PROFIT_LIMIT'
      : 'TAKE_PROFIT_MARKET';

  // Clicking a level in the order book fills the price here — the reason
  // the reference gives every `.ob-row` a pointer cursor. A picked price is
  // a limit price, so the form switches to LIMIT rather than silently
  // setting a field the active order type would ignore.
  useEffect(() => {
    if (!pickedPrice || (pickedPrice.pair && pickedPrice.pair !== pair)) return;
    setPrice(pickedPrice.value);
    setFamily('LIMIT');
    setExecution('LIMIT');
  }, [pickedPrice, pair, privateVta]);

  // The demo ledger matches LIMIT and MARKET orders only.
  useEffect(() => {
    if (!viewer && demoLedger && family !== 'LIMIT' && family !== 'MARKET') setFamily('LIMIT');
  }, [demoLedger, family, viewer]);

  useEffect(() => {
    let cancelled = false;
    if (isolated) { setBalanceLoading(false); return; }
    if (privateVta) return;
    let pending = false;
    async function load() {
      if (pending) return;
      pending = true;
      setBalanceLoading(true);
      await (demoLedger ? (demo === 'trader' ? api.getDemoBalances() : Promise.resolve([])) : api.getBalances())
      .then((balances) => {
        if (cancelled) return;
        const base = balances.find((b) => b.asset === baseAsset);
        const quote = balances.find((b) => b.asset === quoteAsset);
        setAvailable({ base: base ? parseFloat(base.available) : 0, quote: quote ? parseFloat(quote.available) : 0 });
        setBalanceReady(true);
        setBalanceError(false);
      })
      .catch(() => { if (!cancelled) setBalanceError(true); })
      .finally(() => { pending = false; if (!cancelled) setBalanceLoading(false); });
    }
    void load();
    const timer = browserSetInterval(load, 4000);
    return () => { cancelled = true; browserClearInterval(timer); };
  }, [baseAsset, quoteAsset, side, refreshKey, balanceVersion, privateVta, demoLedger, demo, isolated]);

  const { ticker: referenceTicker } = useMarketTicker(pair, 5000);

  // A live reference price is needed for more than just MARKET orders now:
  // the % slider/total estimate for conditional orders, and the inline
  // "must be above/below current price" hint that mirrors the server's
  // own trigger-direction validation.
  //
  // Same 5s cadence, same figures, now from the shared market-data store
  // rather than this form's own per-pair poll — the ticker bar directly
  // above it was already fetching the identical data.
  //
  // This is REFERENCE price only: it drives estimates and the client-side
  // hint. Order placement, validation and execution are unchanged, and the
  // server re-validates every trigger direction against its own book.
  useEffect(() => {
    if (isolated) { setMarketPrice(trainingPrice ?? null); setMarketStats(trainingStats ? { ...trainingStats, changePercent24h: trainingStats.changePercent } : null); return; }
    if (!referenceTicker) { if (privateVta || isLaunchedModelPair(pair)) { setMarketPrice(null); setMarketStats(null); } return; }
    setMarketPrice(positiveOrderNumber(referenceTicker.lastPrice));
    setMarketStats({
      changePercent24h: parseChangePercent(referenceTicker.changePercent24h, pair),
      high24h: parseFloat(referenceTicker.high24h),
      low24h: parseFloat(referenceTicker.low24h),
      volume24h: parseFloat(referenceTicker.volume24h),
      quoteVolume24h: parseFloat(referenceTicker.quoteVolume24h),
    });
    return;
  }, [pair, referenceTicker, privateVta, isolated, trainingPrice, trainingStats]);

  const effectivePrice =
    family === 'OCO' ? Math.max(positiveOrderNumber(orderDecimal(ocoTakeProfitPrice)) || 0, positiveOrderNumber(orderDecimal(ocoStopLimitPrice)) || 0) :
    family === 'LIMIT' || (isConditional && execution === 'LIMIT') ? positiveOrderNumber(orderDecimal(price)) ?? 0 : marketPrice ?? 0;
  const total = totalDraft ?? ticketTotal(quantity, effectivePrice);
  useEffect(() => {
    if (totalDraft !== null) writeQuantity(ticketQuantity(totalDraft, effectivePrice));
  }, [totalDraft, effectivePrice]);

  // % slider / drag both spend a share of whichever balance funds this
  // side of the trade — quote balance (e.g. USDT) for a buy, base balance
  // (e.g. BTC) for a sell — driven by real balances, not a fake number.
  function applyPercent(pct: number) {
    if (!viewer && (!balanceReady || balanceError || vtaLocked)) return;
    setPercent(pct);
    if (pct === 0) { setQuantity('0'); return; }
    if (!balanceReady || balanceError) return;
    if (side === 'BUY') {
      const funding = orderFundingPrice(family, execution, orderDecimal(price) ?? '', orderDecimal(triggerPrice) ?? '', orderDecimal(ocoTakeProfitPrice) ?? '', orderDecimal(ocoStopLimitPrice) ?? '', marketPrice);
      setQuantity(balancePercentageQuantity(available.quote, pct, funding));
    } else {
      if (privateVta && pct === 100) {
        setQuantity(vta.snapshot?.balances.find(b => b.asset === 'VTA')?.available ?? '0');
      } else {
        setQuantity(balancePercentageQuantity(available.base, pct));
      }
    }
  }

  // Same direction rule the backend enforces (OrderService.validateTriggerDirection):
  // a SELL stop/BUY take-profit must sit below the current price, the reverse above.
  function triggerHint(kind: 'STOP' | 'TAKE_PROFIT'): string | null {
    if (!marketPrice) return null;
    const mustBeBelow = (kind === 'STOP' && side === 'SELL') || (kind === 'TAKE_PROFIT' && side === 'BUY');
    return mustBeBelow
      ? t('trade.triggerMustBeBelow', { price: marketPrice })
      : t('trade.triggerMustBeAbove', { price: marketPrice });
  }

  function resetFields() {
    setPrice('');
    setTriggerPrice('');
    setOcoTakeProfitPrice('');
    setOcoStopTriggerPrice('');
    setOcoStopLimitPrice('');
    setQuantity('');
    setPercent(0);
  }

  /** One request ID per order while its outcome is unknown: the same terms
   * after a network error or 5xx reuse it (the server answers with the order
   * the first attempt committed); any definite answer (4xx) releases it. */
  async function withRequestId<T>(terms: object, send: (requestId: string) => Promise<T>): Promise<T> {
    const key = JSON.stringify(terms);
    if (demoPending.current?.terms !== key) demoPending.current = { terms: key, requestId: crypto.randomUUID() };
    try {
      const result = await send(demoPending.current.requestId);
      demoPending.current = null;
      return result;
    } catch (error) {
      if (error instanceof ApiError && error.status < 500) demoPending.current = null;
      throw error;
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (isolated || presentationOnly) return;
    if (isLaunchedModelPair(pair)) return;
    if (awaitingPair) return;
    if (!ticketAccess.canSubmit()) return;
    if (submittingRef.current) return;
    setError(null);
    // The button is disabled for these; no «not trading yet» line or toast (owner, 2026-10-22).
    if (orderBlocked) return;
    // Nothing to trade on either ledger: Buy/Sell stay clickable and nothing is sent or shown (Issue #592).
    if (demoLedger && demo !== 'trader') return;
    // Nothing on the balance this side spends: the same — no order, no line, no toast.
    // An amount above a non-zero balance still gets the ordinary «not enough» answer.
    if (demoRequest && balanceReady && !balanceError && (side === 'BUY' ? available.quote : available.base) <= 0) return;
    const requiredValues = [quantity, ...(family === 'OCO' ? [ocoTakeProfitPrice, ocoStopTriggerPrice, ocoStopLimitPrice] : [
      ...(family === 'LIMIT' || (isConditional && execution === 'LIMIT') ? [price] : []),
      ...(isConditional ? [triggerPrice] : []),
    ])];
    if (requiredValues.some(value => positiveOrderNumber(orderDecimal(value)) === null)) {
      setError(t('trade.positiveInputRequired'));
      return;
    }
    submittingRef.current = true;
    setSubmitting(true);
    const session = getToken();
    const numeric = (value: string) => orderDecimal(value)!;
    try {
      let feedback: SpotOrderFeedback = { kind: 'placed' };
      if (privateVta) {
        if (side !== 'SELL' || family !== 'MARKET' || (!vta.snapshot && !vtaPending.current)) return;
        const accountId = vta.snapshot?.account.id;
        if (!accountId) return;
        await withVtaSaleLock(accountId, async () => {
          if (getToken() !== session) return;
          const existed = readVtaIntent(accountId) !== null;
          const pending = prepareVtaIntent(accountId, numeric(quantity));
          vtaPending.current = pending; setVtaUnconfirmed(true); setQuantity(pending.quantity);
          try {
            await api.sellVtaDemo(pending.requestId, pending.quantity);
            if (getToken() !== session) return;
            clearVtaIntent(accountId, pending.requestId);
            vtaPending.current = null; setVtaUnconfirmed(false);
          } catch (error) {
            // Only an explicit first-attempt server rejection can discard an
            // intent. 429, timeout, conflict or any earlier ambiguity retain it.
            if (getToken() === session && !existed && error instanceof ApiError && error.body.vtaOutcome === 'REJECTED') {
              clearVtaIntent(accountId, pending.requestId); vtaPending.current = null;
            }
            throw error;
          }
        });
        if (getToken() !== session) return;
        await vta.refresh();
        if (getToken() !== session) return;
      } else if (demoLedger) {
        const terms = { pair, side, type: family === 'MARKET' ? 'MARKET' as const : 'LIMIT' as const, price: family === 'MARKET' ? undefined : numeric(price), quantity: numeric(quantity) };
        feedback = spotOrderFeedback(await withRequestId(terms, requestId => api.placeDemoSpotOrder({ ...terms, requestId })));
      } else if (family === 'OCO') {
        const terms = {
          pair,
          side,
          quantity: numeric(quantity),
          takeProfitPrice: numeric(ocoTakeProfitPrice),
          stopTriggerPrice: numeric(ocoStopTriggerPrice),
          stopLimitPrice: numeric(ocoStopLimitPrice),
        };
        if (demoRequest) await withRequestId(terms, requestId => api.placeOcoOrder({ ...terms, requestId }));
        else await api.placeOcoOrder(terms);
      } else {
        const terms = {
          pair,
          side,
          type,
          price: type === 'LIMIT' || type === 'STOP_LIMIT' || type === 'TAKE_PROFIT_LIMIT' ? numeric(price) : undefined,
          triggerPrice: isConditional ? numeric(triggerPrice) : undefined,
          quantity: numeric(quantity),
        };
        const result = demoRequest ? await withRequestId(terms, requestId => api.placeOrder({ ...terms, requestId })) : await api.placeOrder(terms);
        feedback = spotOrderFeedback(result);
      }
      onPlaced();
      setBalanceVersion(version => version + 1);
      if (feedback.kind === 'cancelledEmpty') {
        const message = t('trade.orderCancelledNoFill');
        setError(message);
        toast.error(message);
      } else if (feedback.kind === 'cancelledPartial') {
        resetFields();
        toast.info(t('trade.orderPartiallyFilledCancelled', { filled: feedback.filled, remaining: feedback.remaining, asset: baseAsset }));
      } else if (feedback.kind === 'unknown') {
        toast.info(t('trade.orderStatusUnconfirmed'));
      } else {
        resetFields();
        toast.success(t('trade.orderPlaced'));
      }
    } catch (err) {
      if (privateVta) {
        if (getToken() !== session) return;
        setVtaUnconfirmed(vtaPending.current !== null);
      }
      const message = customerErrorText(err, t, t('trade.placeOrderError'));
      setError(message);
      toast.error(message);
    } finally {
      setSubmitting(false);
      submittingRef.current = false;
    }
  }

  // Keep every order family reachable. The compact reference geometry
  // below fits all five real order modes without replacing OCO with a mock.
  const FAMILY_TABS: { id: OrderFamily; label: string }[] = [
    { id: 'LIMIT', label: t('trade.limitOrder') },
    { id: 'MARKET', label: t('trade.marketOrder') },
    { id: 'STOP', label: t('trade.stopOrder') },
    { id: 'TAKE_PROFIT', label: t('trade.takeProfitOrder') },
    { id: 'OCO', label: t('trade.ocoOrder') },
  ].filter(f => viewer || !demoLedger || f.id === 'LIMIT' || f.id === 'MARKET') as { id: OrderFamily; label: string }[];

  const lastPriceLabel = t('trade.lastPriceBtn');
  const sideClass = side === 'BUY' ? 'buy' : 'sell';

  // The reference's Total field is editable and back-computes Amount from
  // it. Our Total was previously read-only; making it writable here is the
  // designed control, driven by the same price/quantity state the rest of
  // the form already uses — no new order concept.
  function applyTotal(value: string) {
    setTotalDraft(value);
    writeQuantity(ticketQuantity(value, effectivePrice));
    setPercent(0);
  }

  // The reference's slider is five discrete steps, filled up to the one
  // clicked. Same percentages the previous drag slider offered.
  const SLIDER_STEPS = [0, 25, 50, 75, 100];

  return (
    <>
      <div className="order-form-tabs">
        <button
          type="button"
          className={`order-form-tab buy ${side === 'BUY' ? 'active' : ''}`}
          aria-pressed={side === 'BUY'}
          onClick={() => { setSide('BUY'); setPercent(0); setError(null); }}
        >
          {/* Spot says «Купить» / «Продать», never «Купить BTC». The ticker
              is already on the pair header, the quantity field's suffix and
              the balance line; repeating it inside the action turned a
              two-word button into a wrapping one on long symbols. Futures
              keeps its own position wording — see FuturesOrderForm. */}
          {t('trade.buy')}
        </button>
        <button
          type="button"
          className={`order-form-tab sell ${side === 'SELL' ? 'active' : ''}`}
          aria-pressed={side === 'SELL'}
          onClick={() => { setSide('SELL'); setPercent(0); setError(null); }}
        >
          {t('trade.sell')}
        </button>
      </div>

      {compact ? (
        /* Same five families, same handler — one select instead of five
           cramped tabs on a phone. Only one of the two is ever rendered. */
        <label className="order-type-select">
          <span className="order-type-select-label">{t('trade.orderType')}</span>
          <select value={family} aria-label={t('trade.orderType')} onChange={(event) => {
            const next = FAMILY_TABS.find((f) => f.id === event.target.value);
            if (!next) return;
            setFamily(next.id); setPercent(0); setError(null);
          }}>
            {FAMILY_TABS.map((f) => <option key={f.id} value={f.id}>{f.label}</option>)}
          </select>
        </label>
      ) : <div className="order-type-tabs">
        {FAMILY_TABS.map((f) => (
          <button
            key={f.id}
            type="button"
            className={`order-type-tab ${family === f.id ? 'active' : ''}`}
            aria-pressed={family === f.id}
            onClick={() => { setFamily(f.id); setPercent(0); setError(null); }}
          >
            {f.label}
          </button>
        ))}
      </div>}

      <form onSubmit={handleSubmit} className="order-form-content" data-original-ticket={presentationOnly || undefined} noValidate={viewer || notTradingYet || privateVta}>
        {/* Stop and take-profit orders can execute as either a limit or a
            market order — the reference has no equivalent control because
            it has no conditional orders, so this reuses its order-type tab
            styling rather than introducing a third look. */}
        {isConditional && (
          <div className="order-type-tabs" style={{ padding: 0 }}>
            <button
              type="button"
              className={`order-type-tab ${execution === 'LIMIT' ? 'active' : ''}`}
              aria-pressed={execution === 'LIMIT'}
              onClick={() => setExecution('LIMIT')}
            >
              {t('trade.limitOrder')}
            </button>
            <button
              type="button"
              className={`order-type-tab ${execution === 'MARKET' ? 'active' : ''}`}
              aria-pressed={execution === 'MARKET'}
              onClick={() => setExecution('MARKET')}
            >
              {t('trade.marketOrder')}
            </button>
          </div>
        )}

        {family === 'OCO' && (
          <>
            <div className="form-group">
              <div className="form-label"><span>{t('trade.takeProfitPrice')}</span></div>
              <div className="input-group">
                <input aria-label={t('trade.takeProfitPrice')} type="text" inputMode="decimal" autoComplete="off" required value={ocoTakeProfitPrice} onChange={(e) => setOcoTakeProfitPrice(e.target.value)} placeholder="0.00" />
                <span className="input-suffix">{quoteLabel}</span>
              </div>
              {triggerHint('TAKE_PROFIT') && <div className="form-label"><span>{triggerHint('TAKE_PROFIT')}</span></div>}
            </div>
            <div className="form-group">
              <div className="form-label"><span>{t('trade.stopTriggerPrice')}</span></div>
              <div className="input-group">
                <input aria-label={t('trade.stopTriggerPrice')} type="text" inputMode="decimal" autoComplete="off" required value={ocoStopTriggerPrice} onChange={(e) => setOcoStopTriggerPrice(e.target.value)} placeholder="0.00" />
                <span className="input-suffix">{quoteLabel}</span>
              </div>
              {triggerHint('STOP') && <div className="form-label"><span>{triggerHint('STOP')}</span></div>}
            </div>
            <div className="form-group">
              <div className="form-label"><span>{t('trade.stopLimitPrice')}</span></div>
              <div className="input-group">
                <input aria-label={t('trade.stopLimitPrice')} type="text" inputMode="decimal" autoComplete="off" required value={ocoStopLimitPrice} onChange={(e) => setOcoStopLimitPrice(e.target.value)} placeholder="0.00" />
                <span className="input-suffix">{quoteLabel}</span>
              </div>
            </div>
          </>
        )}

        {family !== 'OCO' && (
          <>
            {isConditional && (
              <div className="form-group">
                <div className="form-label"><span>{t('trade.triggerPrice')}</span></div>
                <div className="input-group">
                  <input aria-label={t('trade.triggerPrice')} type="text" inputMode="decimal" autoComplete="off" required value={triggerPrice} onChange={(e) => setTriggerPrice(e.target.value)} placeholder="0.00" />
                  <span className="input-suffix">{quoteLabel}</span>
                </div>
                {triggerHint(family === 'STOP' ? 'STOP' : 'TAKE_PROFIT') && (
                  <div className="form-label"><span>{triggerHint(family === 'STOP' ? 'STOP' : 'TAKE_PROFIT')}</span></div>
                )}
              </div>
            )}

            {(family === 'LIMIT' || (isConditional && execution === 'LIMIT')) && (
              <div className="form-group">
                <div className="form-label">
                  <span>{t('trade.price')}</span>
                  {marketPrice !== null && (
                    <button type="button" className="max-btn" onClick={() => setPrice(String(marketPrice))}>
                      {lastPriceLabel}
                    </button>
                  )}
                </div>
                <div className="input-group">
                  <input aria-label={t('trade.price')} type="text" inputMode="decimal" autoComplete="off" required value={price} onChange={(e) => setPrice(e.target.value)} placeholder="0.00" />
                  <span className="input-suffix">{quoteLabel}</span>
                </div>
              </div>
            )}

            {(family === 'MARKET' || (isConditional && execution === 'MARKET')) && (
              <div className="form-group">
                <div className="form-label"><span>{t('trade.price')}</span></div>
                <div className="input-group">
                  <input aria-label={t('trade.price')} readOnly value={marketPrice !== null ? `≈ ${marketPrice}` : isolated || notTradingYet ? '—' : t('trade.loading')} />
                  <span className="input-suffix">{quoteLabel}</span>
                </div>
              </div>
            )}
          </>
        )}

        <div className="form-group">
          <div className="form-label"><span>{t('trade.quantity')}</span></div>
          <div className="input-group">
            <input
              aria-label={t('trade.quantity')}
              type="text"
              inputMode="decimal"
              autoComplete="off"
              required
              disabled={!viewer && vtaLocked}
              value={quantity}
              onChange={(e) => {
                setQuantity(e.target.value);
                setPercent(0);
              }}
              placeholder="0.00"
            />
            <span className="input-suffix">{baseAsset}</span>
          </div>
        </div>

        <div className="form-group">
          <div className="form-label"><span>{t('trade.total')}</span></div>
          <div className="input-group">
            <input aria-label={t('trade.total')} type="text" inputMode="decimal" autoComplete="off" disabled={!viewer && vtaLocked} value={total} onChange={(e) => applyTotal(e.target.value)} placeholder="0.00" />
            <span className="input-suffix">{quoteLabel}</span>
          </div>
        </div>

        <div className="slider-container">
          <input className="terminal-size-range" type="range" min="0" max="100" step="25" aria-label={t('trade.quantity')} value={percent} disabled={!viewer && (!balanceReady || balanceError || vtaLocked)} onChange={event => applyPercent(Number(event.target.value))} />
          <div className="slider-track">
            {SLIDER_STEPS.map((step, idx) => (
              <button
                key={step}
                type="button"
                data-label={`${step}%`}
                aria-label={`${step}%`}
                aria-pressed={percent === step}
                disabled={!viewer && (!balanceReady || balanceError || vtaLocked)}
                className={`slider-step ${percent >= step ? 'active' : ''} ${sideClass}`}
                onClick={() => applyPercent(SLIDER_STEPS[idx])}
              />
            ))}
          </div>
          {/* On a phone these are the tappable keys (SpotMobileCompact.css); on desktop they stay the scale under the dots. */}
          <div className="slider-labels">
            {SLIDER_STEPS.map((step) => (
              <button key={step} type="button" aria-pressed={percent === step} disabled={!viewer && (!balanceReady || balanceError || vtaLocked)} onClick={() => applyPercent(step)}>{step}%</button>
            ))}
          </div>
        </div>

        <div className="order-summary" data-initial-loading={balanceLoading && !balanceReady && !balanceError || undefined} aria-busy={balanceLoading && !balanceReady && !balanceError}>
          <div className="available-balance">
            <span>{t('trade.available')}</span>
            <span className="amount">
              {balanceReady && !balanceError ? (side === 'BUY' ? available.quote : available.base).toFixed(side === 'BUY' ? 2 : privateVta ? 8 : 6) : '—'}{' '}
              {side === 'BUY' ? quoteLabel : baseAsset}
            </span>
          </div>

        </div>

        {balanceError && <div className="terminal-account-state" role="alert" aria-busy={balanceLoading}>
          <span>{t('trade.loadAssetsError')}</span>
          <button type="button" className="terminal-account-retry" disabled={balanceLoading} onClick={() => privateVta ? void vta.refresh() : setBalanceVersion(version => version + 1)}>{t('trade.retry')}</button>
        </div>}
        {error && (
          <div role="alert" className="available-balance" style={{ color: 'var(--color-sell)' }}>
            <span style={{ color: 'inherit' }}>{error}</span>
          </div>
        )}

        <button type="submit" disabled={!viewer && (submitting || orderBlocked)} className={`submit-btn ${sideClass}`}>
          {submitting ? t('auth.wait') : side === 'BUY' ? t('trade.buy') : t('trade.sell')}
        </button>

        {/* Fills the space that used to sit empty below the CTA — the same
            ticker poll driving marketPrice above, plus the same balances
            call from the effect near the top of this component. Nothing
            here is fetched or computed just for this block, and nothing
            futures-only (funding rate, mark/index price, open interest)
            is shown, since this is a spot pair and doesn't have any of
            those. */}
        <div className="info-section">
          <div className="info-heading">{t('trade.marketInfo')}</div>
          <div className="info-row">
            <span className="info-label">{t('trade.lastPrice')}</span>
            <span className="info-value">
              {marketPrice !== null ? formatSpotBookNumber(marketPrice) : '—'}
            </span>
          </div>
          <div className="info-row">
            <span className="info-label">{t('markets.change24h')}</span>
            <span className={`info-value ${marketStats ? (marketStats.changePercent24h >= 0 ? 'up' : 'down') : ''}`}>
              {marketStats
                ? `${marketStats.changePercent24h >= 0 ? '+' : ''}${marketStats.changePercent24h.toFixed(2)}%`
                : '—'}
            </span>
          </div>
          <div className="info-row">
            <span className="info-label">{t('trade.high24h')}</span>
            <span className="info-value">
              {marketStats ? formatSpotBookNumber(marketStats.high24h) : '—'}
            </span>
          </div>
          <div className="info-row">
            <span className="info-label">{t('trade.low24h')}</span>
            <span className="info-value">
              {marketStats ? formatSpotBookNumber(marketStats.low24h) : '—'}
            </span>
          </div>
          <div className="info-row">
            <span className="info-label">{`${t('trade.volume24h')} (${baseAsset})`}</span>
            <span className="info-value">
              {marketStats ? formatAmount(marketStats.volume24h) : '—'}
            </span>
          </div>
          <div className="info-row">
            <span className="info-label">{`${t('trade.volume24h')} (${quoteLabel})`}</span>
            <span className="info-value">
              {marketStats
                ? formatCompact(marketStats.quoteVolume24h)
                : '—'}
            </span>
          </div>
        </div>

        <div className="info-section">
          <div className="info-heading">{t('trade.accountInfo')}</div>
          <div className="info-row">
            <span className="info-label">{`${t('trade.available')} ${baseAsset}`}</span>
            <span className="info-value">{balanceReady && !balanceError ? formatPrice(available.base) : '—'}</span>
          </div>
          <div className="info-row">
            <span className="info-label">{`${t('trade.available')} ${quoteLabel}`}</span>
            <span className="info-value">{balanceReady && !balanceError ? formatAmount(available.quote) : '—'}</span>
          </div>
        </div>
      </form>
    </>
  );
}
