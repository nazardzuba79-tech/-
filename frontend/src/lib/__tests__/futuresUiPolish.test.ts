// @ts-nocheck
// Integration baseline: fresh main ac2d583 + approved archive f1836a7 + Pro 0a76da5.
// Mobile follow-up: page fingerprint refreshed for workspace state, viewport inset and draft handoffs.
// Mounted mobile handoff tests in futuresFinalPolish assert no second ticket or submission.
// Financial behavior is independently covered by nativeHistoricalCurrent, nativeLiveProjection,
// calculatorMath, nativeQuoteReadOnly and mounted Futures Pro/order tests.

import {readFileSync} from 'fs';
import {resolve} from 'path';
const ts=require('typescript'),crypto=require('node:crypto');
function restoreBookPresentation(source) {
 // Only display amount strings and their tooltips changed. Restore those exact
 // statements before checking the frozen aggregation/click-selection fingerprint.
 return source.replace(/\r\n/g, '\n')
  // Only the launched Spot display reads a listing reference. Futures keeps its midpoint.
  .replace('  referenceLastPrice,\n', '')
  .replace('  referenceLastPrice?: number | null;\n', '')
  .replace('  const displayedPrice = referenceLastPrice === undefined ? midPrice : referenceLastPrice;\n', '')
  .replace("{displayedPrice !== null ? priceLabel(displayedPrice) : '—'}", "{midPrice !== null ? priceLabel(midPrice) : '—'}")
  .replace('{showUsd && displayedPrice !== null && <span className="usd">≈ ${priceLabel(displayedPrice)}</span>}', '{showUsd && midPrice !== null && <span className="usd">≈ ${priceLabel(midPrice)}</span>}')
  // NRX supplies its own book/tape tab title. All existing callers retain the
  // original title; reverse only this optional presentation slot, not book logic.
  .replace(', type ReactNode', '')
  .replace('  headerTitle,\n', '')
  .replace('  headerTitle?: ReactNode;\n', '')
  .replace("{headerTitle ?? <span className=\"orderbook-title\">{t('trade.orderBook')}</span>}", "<span className=\"orderbook-title\">{t('trade.orderBook')}</span>")
  .replace(/import \{ formatBookAmount \} from '..\/lib\/terminalPresentation';\r?\n/, '')
  .replace('const quantityText = formatBookAmount(level.quantity);', 'const quantityText = spotStep === undefined ? level.quantity.toFixed(5) : formatSpotBookNumber(level.quantity);')
  .replace('const totalText = formatBookAmount(level.price * level.quantity);', 'const totalText = spotStep === undefined ? (level.price * level.quantity).toFixed(2) : formatSpotBookNumber(level.price * level.quantity);')
  .replace('title={String(level.quantity)}','title={spotStep !== undefined ? quantityText : undefined}')
  .replace('title={String(level.price * level.quantity)}','title={spotStep !== undefined ? totalText : undefined}');
}
function semantic(source){
 const sf=ts.createSourceFile('component.tsx',source.replace(/\r\n/g,'\n'),ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
 const transformed=ts.transform(sf,[context=>root=>{
  const visit=node=>{
   if(ts.isJsxAttribute(node)&&['className','style','aria-pressed','data-premium-terminal-preview'].includes(node.name.getText(sf)))return undefined;
   if(ts.isVariableStatement(node)&&node.declarationList.declarations.some(d=>d.name.getText(sf)==='styles'))return undefined;
   if(ts.isImportDeclaration(node)&&node.moduleSpecifier.text.endsWith('.css'))return undefined;
   return ts.visitEachChild(node,visit,context);
  };return ts.visitNode(root,visit);
 }]);
 const result=ts.createPrinter({removeComments:true,newLine:ts.NewLineKind.LineFeed}).printFile(transformed.transformed[0]);
 transformed.dispose();return crypto.createHash('sha256').update(result).digest('hex');
}

const read = name => readFileSync(resolve(__dirname, '../..',name),'utf8');
function restoreAccountActions(source) {
 // 2026-10-04: «Депозит» asks the page's header for its deposit window
 // (lib/depositRequest) and falls back to the Wallet route it used before.
 // Reverse exactly that button and its import; every figure stays frozen.
 source = source.replace(/\r\n/g,'\n')
  .replace("import { requestDeposit } from '../lib/depositRequest';\n", '')
  .replace("        {/* The page's own deposit window when there is one (the terminal\n            header's), so the trader stays on the contract; the Wallet\n            otherwise, exactly as before. */}\n        <button type=\"button\" onClick={() => { if (!requestDeposit({ asset: quoteAsset })) navigate('/wallet?action=deposit'); }} style={styles.actionBtn}>", "        <button type=\"button\" onClick={() => navigate('/wallet?action=deposit')} style={styles.actionBtn}>");
 // 2026-09-30: the account block gained «Вывести», a link to the Wallet's
 // withdraw panel. Remove exactly that button; the rest stays frozen.
 const added="        <button type=\"button\" onClick={() => navigate('/wallet?action=withdraw')} style={styles.actionBtn}>\n          {t('wallet.withdraw')}\n        </button>\n";
 const text=source.replace(/\r\n/g,'\n');
 expect(text.split(added).length-1).toBe(1);
 return text.replace(added,'');
}
function restoreFormPresentation(source) {
 // Reverse only the approved details wrapper and repeated price-pick signal.
 // The original complete order payload, calculations and controls remain frozen.
 // 2026-10-04 phone ticket: `compact` turns the order families into one select
 // and `accountSlot` portals the SAME account block under the positions.
 // Reverse exactly those props, that attribute and that wrapper.
 const text = source.replace(/\r\n/g,'\n')
  .replace("import { createPortal } from 'react-dom';\n", '')
  .replace("  lastPrice = null,\n  archive = false,\n  compact = false,\n  accountSlot = null,\n}: {\n  archive?: boolean;\n  /** A phone: the order families become one select (OrderFamilyTabs). */\n  compact?: boolean;\n  /**\n   * Where the account block and the leverage tiers render on a phone: under\n   * the positions, so the trade buttons are followed by the positions and\n   * not by a screen of account figures. The SAME elements, moved by a\n   * portal \u2014 never a second copy. Null renders them here, as on desktop.\n   */\n  accountSlot?: HTMLElement | null;\n", "  lastPrice = null,\n  archive = false,\n}: {\n  archive?: boolean;\n")
  .replace('<OrderFamilyTabs value={family} archive={archive} compact={compact} onChange', '<OrderFamilyTabs value={family} archive={archive} onChange')
  .replace("      {(() => {\n        const accountBlock = <>\n      <FuturesAccountSummary quoteAsset={quoteAsset} config={config} onOpenTransfer={onOpenTransfer} />\n\n      {config && (\n        <details className=\"fo-tiersBox\">\n          <summary className=\"fo-tiersTitle\">{t('futures.leverageTiersTitle')}</summary>\n          <table className=\"fo-tiersTable\">\n            <thead>\n              <tr>\n                <th className=\"fo-tiersTh\">{t('futures.tierNotional')}</th>\n                <th className=\"fo-tiersTh\">{t('futures.tierMaxLeverage')}</th>\n                <th className=\"fo-tiersTh\">{t('futures.tierMmr')}</th>\n              </tr>\n            </thead>\n            <tbody>\n              {config.leverageTiers.map((tr, i) => (\n                <tr key={i} className={resultingTier === tr ? 'fo-tiersRowActive' : undefined}>\n                  <td className=\"fo-tiersTd mono\">\n                    {tr.notionalCap === null ? '\u221e' : tr.notionalCap.toLocaleString('en-US')}\n                  </td>\n                  <td className=\"fo-tiersTd mono\">\n                    {tr.maxLeverage}x\n                  </td>\n                  <td className=\"fo-tiersTd mono\">\n                    {(tr.maintenanceMarginRate * 100).toFixed(2)}%\n                  </td>\n                </tr>\n              ))}\n            </tbody>\n          </table>\n        </details>\n      )}\n        </>;\n        return accountSlot ? createPortal(<div className=\"fo-account-slot-content\">{accountBlock}</div>, accountSlot) : accountBlock;\n      })()}\n", "      <FuturesAccountSummary quoteAsset={quoteAsset} config={config} onOpenTransfer={onOpenTransfer} />\n\n      {config && (\n        <details className=\"fo-tiersBox\">\n          <summary className=\"fo-tiersTitle\">{t('futures.leverageTiersTitle')}</summary>\n          <table className=\"fo-tiersTable\">\n            <thead>\n              <tr>\n                <th className=\"fo-tiersTh\">{t('futures.tierNotional')}</th>\n                <th className=\"fo-tiersTh\">{t('futures.tierMaxLeverage')}</th>\n                <th className=\"fo-tiersTh\">{t('futures.tierMmr')}</th>\n              </tr>\n            </thead>\n            <tbody>\n              {config.leverageTiers.map((tr, i) => (\n                <tr key={i} className={resultingTier === tr ? 'fo-tiersRowActive' : undefined}>\n                  <td className=\"fo-tiersTd mono\">\n                    {tr.notionalCap === null ? '\u221e' : tr.notionalCap.toLocaleString('en-US')}\n                  </td>\n                  <td className=\"fo-tiersTd mono\">\n                    {tr.maxLeverage}x\n                  </td>\n                  <td className=\"fo-tiersTd mono\">\n                    {(tr.maintenanceMarginRate * 100).toFixed(2)}%\n                  </td>\n                </tr>\n              ))}\n            </tbody>\n          </table>\n        </details>\n      )}\n");
 // 2026-10-03: remove the duplicate lower calculator entry, while the
 // page-owned, accessible header icon still opens the same calculator.
 // Restore ONLY the exact removed destructuring line and JSX block for
 // this fingerprint; any order, guard or arithmetic change must still fail.
 const propsAnchor = '  calculatorDraft,\n  lastPrice = null,\n';
 const renderAnchor = '      </form>\n\n      {/* The compact account summary';
 const removedCalculator = `      {archive && onOpenCalculator && <div className="archive-calculator-slot">
        <button type="button" className="archive-calculator-trigger" onClick={onOpenCalculator}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><rect x="5" y="2" width="14" height="20" rx="2" /><path d="M8 6h8M8 10h2m4 0h2M8 14h2m4 0h2M8 18h2m4 0h2" /></svg>
          {t('calc.title')}
        </button>
      </div>}
`;
 expect(text.split(propsAnchor).length - 1).toBe(1);
 expect(text.split(renderAnchor).length - 1).toBe(1);
 expect(text).not.toContain('className="archive-calculator-trigger"');
 // 2026-10-22 (owner: no «Недоступно» / «not trading yet» line anywhere): the red «Недоступно» row and the
 // buttons' «Недоступно» tooltip are gone — the buttons were already disabled. Put back exactly those for the
 // fingerprint; `canSubmit`, the guards and the payload stay frozen.
 const ctaAnchor = '\n\n        {/* The shared terminal CTA';
 expect(text.split(ctaAnchor).length - 1).toBe(1);
 expect(text).not.toContain("t('analytics.unavailable')");
 return text
  .replace(ctaAnchor, "\n        {!executionEnabled && <div className=\"fo-error\" role=\"status\">{t('analytics.unavailable')}</div>}" + ctaAnchor)
  .replace("title={!connectedFamily ? undefined : reduceBlockedReason('BUY')}", "title={!connectedFamily ? t('analytics.unavailable') : reduceBlockedReason('BUY')}")
  .replace("title={!connectedFamily ? undefined : reduceBlockedReason('SELL')}", "title={!connectedFamily ? t('analytics.unavailable') : reduceBlockedReason('SELL')}")
  .replace(propsAnchor, '  calculatorDraft,\n  onOpenCalculator,\n  lastPrice = null,\n')
  .replace(renderAnchor, '      </form>\n' + removedCalculator + '\n      {/* The compact account summary')
  .replace('  pickedPriceSequence,\n','')
  .replace('  pickedPriceSequence?: number;\n','')
  .replace('[pickedPrice, pickedPriceSequence]', '[pickedPrice]')
  .replace('<details className="fo-tiersBox">','<div className="fo-tiersBox">')
  .replace('<summary className="fo-tiersTitle">', '<div className="fo-tiersTitle">')
  .replace('</summary>', '</div>').replace('</details>', '</div>')
  // The info-box figures are SPELLED by lib/formatNumber (grouped money,
  // tiered prices; owner 2026-09-25). The values, their order and the rows'
  // conditions are the audited ones — only the spelling call differs.
  .replace("import { formatAmount, formatPrice } from '../lib/formatNumber';\n", '')
  .replace(/        \{\/\* Every figure below is printed by the terminal's own rules[\s\S]*?how it is typed\. \*\/\}\n/, '')
  .replace('formatAmount(notional)', 'notional.toFixed(2)')
  .replace('formatAmount(requiredMargin)', 'requiredMargin.toFixed(2)')
  .replace('formatPrice(liqPreviewLong)', 'liqPreviewLong.toFixed(2)')
  .replace('formatPrice(liqPreviewShort)', 'liqPreviewShort.toFixed(2)')
  .replace('formatPrice(effectivePrice)', 'effectivePrice.toFixed(2)')
  .replace('formatAmount(orderCosting.feeReserve, 4)', 'orderCosting.feeReserve.toFixed(4)')
  .replace('formatAmount(maxPositionNotional)', 'maxPositionNotional.toFixed(2)');
}
// 2026-11-19 phone layout after the owner's reference (pages/trade-terminal/FuturesMobileReference.css).
// Presentation only: icons in the view switch, the funding line over the book, the «Ордера» title row and
// its entry, Long / Short under the chart that open the ticket, the short «Ордера» tab name, and the size
// unit swap in the ticket. Each pair is [text as it stands now, text it replaced]; every addition must be
// present exactly once and is undone before the historic fingerprint is enforced, so every order, balance,
// account and trading callback is still held byte for byte.
const PHONE_REFERENCE_PAGE = [["import { FuturesTickerBar, FuturesFundingLine } from '../components/FuturesTickerBar';\n", "import { FuturesTickerBar } from '../components/FuturesTickerBar';\n"], ["import { Calculator, ArrowLeft, CandlestickChart, ClipboardList, ReceiptText } from 'lucide-react';\n", "import { Calculator } from 'lucide-react';\n"], ["// The phone layout after the owner's reference (2026-11-19); TerminalPanelTiles stays last.\nimport './trade-terminal/FuturesMobileReference.css';\n", ""], ["              {/* Phone (owner reference, 2026-11-19): the three workspaces are an\n                  icon switch in the instrument row. The words stay in the\n                  button for a screen reader; the sheet hides them from sight. */}\n              {id === 'chart' ? <CandlestickChart size={18} aria-hidden=\"true\" /> : id === 'trade' ? <ReceiptText size={18} aria-hidden=\"true\" /> : <ClipboardList size={18} aria-hidden=\"true\" />}\n              <b className=\"futures-mobile-tab-label\">{t(label)}</b>{id === 'positions' && <span>{visibleAccount.positions.data?.length ?? '—'}</span>}\n", "              {t(label)}{id === 'positions' && <span>{visibleAccount.positions.data?.length ?? '—'}</span>}\n"], ["            {/* Phone: the funding rate and its countdown head the book column,\n                where the reference keeps them; the instrument row no longer\n                carries a «24h +» drawer in the trade view. */}\n            {compact && <FuturesFundingLine />}\n", ""], ["          {/* Phone, «Ордера» screen: its own title row with the way back to the ticket. */}\n          {compact && <div className=\"futures-mobile-orders-bar\">\n            <button type=\"button\" aria-label={t('nav.trade')} onClick={() => selectMobileTab('trade', true)}><ArrowLeft size={22} aria-hidden=\"true\" /></button>\n            <strong>{t('trade.mobileTabOrders')}</strong>\n          </div>}\n", ""], ["                {/* A phone names the open-orders tab «Ордера», as the Spot terminal's phone tab does. */}\n                {t(compact && tab.id === 'orders' ? 'trade.mobileTabOrders' : tab.labelKey)}\n", "                {t(tab.labelKey)}\n"], ["          {/* Phone: the list glyph at the end of the tab row opens the «Ордера» screen — every tab, full height. */}\n          {compact && <button type=\"button\" className=\"futures-mobile-orders-open\" aria-label={t('trade.mobileTabOrders')} title={t('trade.mobileTabOrders')}\n            onClick={() => { selectMobileTab('positions', true); accountPanel.reveal(); }}><ClipboardList size={18} aria-hidden=\"true\" /></button>}\n", ""], ["        {/* Phone, chart screen: Long and Short under the chart carry the last\n            price and open the ticket. They submit nothing — the order is\n            still placed with the ticket's own buttons. */}\n        {compact && <div className=\"futures-mobile-quick\" role=\"group\" aria-label={t('nav.trade')}>\n          {(['long', 'short'] as const).map(side => <button type=\"button\" key={side} className={side} data-quick-side={side} onClick={() => selectMobileTab('trade', true)}>\n            <b>{t(side === 'long' ? 'futures.long' : 'futures.short')}</b>\n            <span>{livePrice ?? '—'}</span>\n          </button>)}\n        </div>}\n", ""]];
const PHONE_REFERENCE_FORM = [["  /** Phone only: which of the two size fields is on screen — the contract quantity or its value in the quote asset.\n   *  Presentation; both fields keep writing the one quantity the order submits. */\n  const [sizeUnit, setSizeUnit] = useState<'base' | 'quote'>('base');\n  const unitSwap = <button type=\"button\" className=\"fo-unitSwap\" aria-label={`${t('trade.quantity')} / ${t('trade.total')}`} aria-pressed={sizeUnit === 'quote'}\n    onClick={() => setSizeUnit(unit => unit === 'base' ? 'quote' : 'base')}><span aria-hidden=\"true\">⇄</span></button>;\n", ""], ["      <form noValidate={viewer} onSubmit={handleSubmit} className=\"fo-form\" data-size-unit={sizeUnit} data-close-position-id={activeCloseTarget?.id}\n", "      <form noValidate={viewer} onSubmit={handleSubmit} className=\"fo-form\" data-close-position-id={activeCloseTarget?.id}\n"], ["        <label className=\"fo-label fo-field fo-sizeField\" data-size-field=\"base\">\n", "        <label className=\"fo-label fo-field\">\n"], ["            <span className=\"fo-fieldTrailing\"><span className=\"fo-unit\">{baseAsset}</span>{unitSwap}</span>\n", "            <span className=\"fo-fieldTrailing\"><span className=\"fo-unit\">{baseAsset}</span></span>\n"], ["        <label className=\"fo-label fo-field fo-sizeField\" data-size-field=\"quote\">\n", "        <label className=\"fo-label fo-field\">\n"], ["            <span className=\"fo-fieldTrailing\"><span className=\"fo-unit\">{quoteAsset}</span>{unitSwap}</span>\n", "            <span className=\"fo-fieldTrailing\"><span className=\"fo-unit\">{quoteAsset}</span></span>\n"], ["            {submitting && side === 'BUY' ? t('auth.wait') : compact && !reduceOnly ? t('futures.long') : t(reduceOnly ? 'futures.closeShort' : 'futures.buyLong')}\n", "            {submitting && side === 'BUY' ? t('auth.wait') : t(reduceOnly ? 'futures.closeShort' : 'futures.buyLong')}\n"], ["            {submitting && side === 'SELL' ? t('auth.wait') : compact && !reduceOnly ? t('futures.short') : t(reduceOnly ? 'futures.closeLong' : 'futures.sellShort')}\n", "            {submitting && side === 'SELL' ? t('auth.wait') : t(reduceOnly ? 'futures.closeLong' : 'futures.sellShort')}\n"]];
function restorePhoneReference(source, pairs) {
  source = source.replace(/\r\n/g, '\n');
  for (const [added, original] of pairs) {
    expect(source.split(added)).toHaveLength(2);
    source = source.replace(added, () => original);
  }
  return source;
}

function restoreFuturesWiring(source) {
  // GitHub Actions Windows checks out sources as CRLF; compare LF-normalized audited bytes.
  source = source.replace(/\r\n/g, '\n');
  // The result dialog reuses the signed profile read through one navigation prop.
  // Restore exactly those two additions before checking the original full-page digest.
  const profileImport = "import { loadFuturesProfile } from '../lib/resultCardProfile';\n";
  const profileNav = '      <Nav\n        active="/futures"\n        loadProfile={loadFuturesProfile}\n';
  expect(source.split(profileImport)).toHaveLength(2);
  expect(source.split(profileNav)).toHaveLength(2);
  source = source.replace(profileImport, '').replace(profileNav, '      <Nav\n        active="/futures"\n');
  // 2026-11-04 mobile gesture enhancement only. Undo exactly these additions
  // before enforcing the historic full-page semantic fingerprint: all order,
  // balance, account and trading callbacks must stay byte-equivalent.
  const imports = "import { useSwipeTabs } from '../lib/useSwipeTabs';\n" +
    "const FUTURES_TAB_ORDER = ['chart', 'trade', 'positions'] as const;\n" +
    "const SWIPE_SKIP_CHART = { skipFrom: ['chart'] as const };\n";
  const listener = "  // A sideways swipe on the ticket or the positions tab moves to the neighbouring tab (2026-11-04); the chart keeps its own gestures.\n" +
    "  const swipeTo = useCallback((next: 'chart' | 'trade' | 'positions') => { selectMobileTab(next); if (next === 'positions') accountPanel.reveal(); }, [selectMobileTab, accountPanel]);\n" +
    "  useSwipeTabs(terminalRef, FUTURES_TAB_ORDER, mobileTab, swipeTo, SWIPE_SKIP_CHART);\n";
  expect(source.split(imports)).toHaveLength(2);
  expect(source.split(listener)).toHaveLength(2);
  return source.replace(imports, '').replace(listener, '');
}
describe('Futures UI-only reconciliation',()=>{
// Frozen from main 00c6dc3; exclude only CSS imports, style declarations and visual attributes.
// All render conditions, labels, callbacks, effects, API payloads and calculations are included.
test.each([
  [
    "components/FuturesOrderForm.tsx",
    // Issue #691: deliberate admission/draft-input/total-field change. New browser
    // and server-boundary tests cover viewers; all engine/payload regressions remain.
    // Re-taken for the removal of the fee row. The owner settled the rate:
    // VOLTEX charges nothing. A row that can only ever read "nothing" is
    // noise, so it is gone — from the spot panel too, along with the
    // frontend-only `FEE_RATE = 0` that multiplied a total into "0.00".
    // Nothing else in this file moved: no field, no guard, no payload.
    //
    // Re-taken a second time, for the quantity field's unit. The ONLY
    // difference from the previous fingerprint: the input is wrapped in a
    // `fo-qtyInputRow` div carrying a `fo-unit` span that prints
    // `baseAsset`, and `symbol.split('/')` now names that base instead of
    // discarding it. The input's own props — value, onChange, required,
    // step, placeholder — are byte-identical, and the unit is a label, not
    // a selector: this form trades the one contract the page is on.
    //
    // Re-taken for the direction control. What differs, exactly, and
    // nothing else:
    //   * the `fo-sideTabs` block is GONE. The side was a mode entered
    //     before the form was touched; it is now the button that submits.
    //   * `submitOrder` takes the side as an ARGUMENT rather than reading
    //     `side` from state. This is not a refactor for taste: a `setSide`
    //     scheduled by the button's click is not visible to a handler
    //     firing in the same event, so state here would send the PREVIOUS
    //     direction. Pinned by three tests in futuresOrderPanel.
    //   * `handleSubmit` delegates to `place(side)`, so Enter still places
    //     the order the trader last acted on.
    //   * the ONE submit button became two, `submit-btn buy` and
    //     `submit-btn sell` — the same classes, the same `!canSubmit`
    //     guard, the same labels. Neither is `type="submit"`.
    //   * the liquidation preview is computed for BOTH directions and
    //     shown as a long/short pair, because there is no selected side to
    //     compute it for. `previewLiquidationPrice` is called with exactly
    //     the arguments it had; only the `side` argument varies, and the
    //     formula is untouched.
    // The order payload, the leverage ceiling, the exposure projection,
    // the margin arithmetic and every guard are unchanged.
    //
    // The ceiling now mirrors resulting position + active-order exposure;
    // backend FuturesPositionService remains authoritative.
    //
    // Re-taken for the shared Futures account store. What differs, exactly:
    //   * the three `setInterval`s that fetched balances, positions and
    //     open orders are replaced by ONE `useFuturesAccount` subscription
    //     at the SAME 5s cadence. Same endpoints, same arguments.
    //   * `availableMargin` is `number | null` instead of `number`. It was
    //     initialised to 0 and left at 0 when the balances request failed —
    //     a fake zero on the most financially sensitive figure in the form.
    //     `null` now means "not known" and renders as a dash.
    //   * `applyPercent` returns early on an unknown balance instead of
    //     sizing from that fake 0. The formula is byte-identical.
    //   * the liquidation PREVIEW is suppressed when the balance is unknown
    //     AND the margin type is CROSS — the only case where `freeBalance`
    //     enters previewLiquidationPrice at all (ISOLATED ignores it). Same
    //     formula, same inputs whenever the balance is known.
    //   * a `refreshFuturesAccount` call after a successful placement, so
    //     the locked margin updates immediately rather than up to 5s later.
    // The ORDER PAYLOAD, leverage tiers, exposure projection and every
    // margin calculation are untouched, which futuresFinalPolish's 24
    // behavioural tests assert directly and still pass unmodified.
    //
    // Re-taken again for the review follow-up on the same PR. One further
    // difference: `positions` and `activeOrders` are no longer coerced from
    // `null` to `[]` before they reach projectFuturesExposureNotional.
    // Unknown is not empty, and in THIS direction the coercion was
    // optimistic — an account whose existing position had not been fetched
    // projected as if it held none, which yields the highest leverage tier.
    // `effectiveMaxLeverage` is now null while those inputs are genuinely
    // needed and unknown, which suspends the leverage slider and the submit
    // guard until the account state is known.
    //
    // The projection is needed only when `!reduceOnly && notional > 0`:
    // reduce-only and zero-notional short-circuit to a REAL 0 before either
    // resource is read, so the initial paint and risk-reducing orders are
    // unaffected. projectFuturesExposureNotional itself, getLeverageTier,
    // the tier table and the order payload are byte-unchanged.
    //
    // Re-taken for the professional order-panel redesign — the one change
    // in this file's history that is deliberately a UX change. What differs:
    //   * MarginTypeToggle and LeverageSlider are replaced by ONE compact
    //     FuturesMarginLeverage popover, so the panel keeps exactly one
    //     persistent slider and that slider is position size. The bounds it
    //     receives are the SAME values: config.minLeverage, the live
    //     effectiveMaxLeverage, config.highLeverageWarningThreshold.
    //   * the position-size slider now takes explicit 10/25/50/75/100
    //     presets; the sizing formula is byte-identical.
    //   * the fee row renders a dash. VOLTEX has no futures fee source —
    //     none in src/futures, none in futuresConfig, no fee column in the
    //     Prisma schema — so the figure it used to print was not a real
    //     zero, it was a number nobody computed.
    //   * Order Value and Required Margin render a dash when the price or
    //     quantity is unknown instead of printing 0.00. Both formulas are
    //     unchanged; only the rendering of an unknown changed.
    // The ORDER PAYLOAD, leverage tiers, exposure projection, liquidation
    // preview and every margin calculation are untouched — futuresFinalPolish's
    // 24 behavioural tests assert them directly and still pass with every
    // asserted value unchanged.
    //
    // Re-taken once more within the same PR, for one UX consistency fix:
    // the guard `handleSubmit` already had is extracted into a single
    // `canSubmit` boolean that the submit button's `disabled` now reads
    // too. The CONDITIONS are unchanged — config present, a known
    // effectiveMaxLeverage, leverage within it, not already submitting —
    // and nothing was added: no balance, order or exposure requirement.
    // The high-leverage confirmation deliberately stays inside
    // handleSubmit (a prompt, not a precondition), and a reduce-only order
    // keeps a non-null ceiling with unknown exposure, so risk-reducing
    // orders remain submittable during an outage.
    //
    // Re-taken for the /futures/config dedup. ONE difference: the form's own
    // `useState` + mount effect calling `api.getFuturesConfig()` is replaced
    // by `useFuturesConfig()`, the one shared read of that static endpoint —
    // a cold /futures fetched it three times inside ~250 ms because this
    // form, FuturesPage and FuturesTickerBar each fetched it independently.
    // `config` is the same object with the same `null`-until-known meaning,
    // so `canSubmit`, the tier table, `effectiveMaxLeverage`, the leverage
    // bounds and the order payload are byte-unchanged — which
    // futuresOrderPanel's 40 behavioural tests assert directly and still
    // pass unmodified.
    // Both existing calculator triggers open the same page-owned dialog.
    //
    // RE-TAKEN for the historical entry (a bar picked on the chart, on the
    // simulation engine). A REAL semantic change, recorded as such: with a
    // bar selected the leverage ceiling is the contract range rather than
    // the risk tier, the contract quantity ceilings are not applied, the %
    // sizing ignores the tier table, the order is costed at the bar's
    // price (`execution.candlePrice`) on every tab, the price field shows
    // that price read-only — and is held to it, since the form's own clearing
    // after a submit would otherwise reseed today's price under a bar that is
    // still the entry — and the entry row prints it. Every one of those
    // branches is gated on `historicalEntry`; without a selected bar every
    // value, guard and payload is what it was — the sibling suites that
    // drive this form with no bar (futuresOrderPanel, unknown-state, final
    // polish, protection) pass unchanged, which is the evidence.
    //
    // RE-TAKEN (owner, 2026-09-22): the «Вход · date · interval · price» row
    // is gone — the chart marks the selected bar and the read-only price
    // field carries its price; the order's candle reference now travels as
    // `data-entry-reference` on the form itself. Only the armed-but-empty
    // picker still prints «Выберите свечу на графике». The margin row
    // prints a dash for a reduce-only order, which posts nothing. And a
    // close ticket drops itself once the account no longer lists its
    // position, and releases the «Только уменьшение» it ticked when its
    // order succeeds — so neither stays armed against nothing and the next
    // bar picked on the chart is an entry again. No payload, guard or
    // calculation changed.
    // Re-taken 2026-09-22 (owner, production report): under «Только
    // уменьшение» the Long/Short pair reads `reducible(side)` — the side with
    // no position to reduce on this symbol and bucket is disabled with the
    // reason as its title, and `place` sets that reason as the error rather
    // than returning silently. Positions not yet known block nothing (the
    // outage rule stands); the margin bucket is left to the engine. Payload
    // unchanged.
    // Re-taken for hidden-tab mark polling and one pending read per symbol.
    // Visible cadence stays 5s; order payloads and sizing math are unchanged.
    // futuresOrderPanel exercises hidden mount/hour, resume, slow/failing reads,
    // symbol changes and cleanup against the actual component.
    // Owner-approved 2026-09-25: shield/caption/chevron TP/SL markup,
    // visible labels around unchanged inputs, max-position details wrapper.
    // Audited diff has no calculation, state or submission changes. The
    // native browser regression checks retention and reduce-only exclusion.
    // Compact follow-up: move the secondary TP/SL caption to its title tooltip.
    // Existing expansion, retention, validation and submission remain unchanged.
    // Owner removed archive fee-estimate and position-limit display rows.
    // Audited change gates presentation only; fee reserve and sizing are intact.
    // Browser budget: shared mark hook + slower account subscription only.
    // Owner-approved 2026-09-29 (compact ticket only): «Доступно … USDT (+)»
    // above the price, printing the same `availableMargin` the slider and the
    // margin check size with; the shield toggle becomes a «TP / SL» checkbox
    // beside «Только уменьшение» (disabled under Reduce Only), and each level
    // shows its % from the price and ≈ P&L. Same `protectionEnabled` state,
    // same `armedProtection` and order payload; the standard ticket is untouched.
    // Follow-up: TP/SL uses the round plus, and decimal text drafts are fail-closed:
    // comma decimals normalize to a dot, unsupported syntax is preserved as invalid
    // instead of being silently rewritten into another executable number.
    // Decimal completion: plain programmatic prices, linked localized refusal
    // notes, valid-only blur normalization and exact decimal-string payloads.
    // The mounted compact/standard-ticket suite covers refusal of all four
    // fields, tiny-price execution, protection and historical-entry precision.
    // Existing engine, leverage, margin, contract and Reduce Only checks stay.
    // 2026-09-30: the «+» beside «Доступно» is gone with its `onTransfer`
    // prop (owner); the row keeps the figure. Nothing else in the form moved.
    "40396bf83b9f124bc5fa1c94053df17821e2b67583a2164c471126ab2d7fefd3"
  ],
  [
    "components/FuturesAccountSummary.tsx",
    // Re-taken for the shared Futures account store. What differs, exactly:
    //   * its own 5s `setInterval` over /futures/balances + /futures/positions
    //     is replaced by ONE `useFuturesAccount` subscription at the SAME
    //     5s cadence, shared with the order form above it — so the two can
    //     no longer show different snapshots of the same account.
    //   * every displayed figure is `number | null`. Margin balance,
    //     available margin, unrealised PnL and both margin percentages used
    //     to render 0.00 / 0.00% when their request failed, which is the
    //     fake zero VOLTEX forbids and was reproduced in browser QA against
    //     a 503. They render a dash now.
    // The margin, PnL and maintenance-margin arithmetic is unchanged: same
    // reduce over the same fields, same getLeverageTier lookup, same
    // maintenanceMarginRate. A real 0 (a funded account with no position)
    // is still 0, not a dash.
    //
    // Re-taken for `groupAmount`'s separator: a comma between thousands
    // instead of a space, the one rule the rest of the terminal follows.
    // Digits, decimals, masking and every sum are untouched.
    // Browser budget: subscription cadence only; financial expressions unchanged.
    "294f72ef4d57e2b571aa87d14375197d1e67c15f739d3e7a9fb15680f64080de"
  ],
  [
    "components/LeverageSlider.tsx",
    "4672879e4ede8605fb09cc86bdd0240617ff4334074228bd39bfb4250bcecae2"
  ],
  [
    "components/MarginTypeToggle.tsx",
    "4623ca56d2987f7d215bbb5be76db9293f2d6aba92de64b063f3f97105fa1a0d"
  ],
  [
    "pages/FuturesPage.tsx",
    // Final pass: dynamic book opt-in, symbol-bound read lifecycle and repeat picks.
    // futuresFinalPolish covers exact selection and stale-response rejection.
    // Explicit Futures wallet source; other terminal wiring remains unchanged.
    // Close All removed from the archive toolbar at the owner's request:
    // one import and one render site dropped, nothing else in this page touched.
    // Re-taken for the shared drawing rail. ONE LINE differs: the PriceChart
    // element gained `drawingTools market="futures"`, opting this page into
    // the SAME rail Spot already used. No other byte changed — the contract
    // list, mark/index/funding/OI reads, order form, positions and every
    // layout class are untouched, and the spot-only MACD warm-up and price
    // axis were explicitly decoupled so enabling the rail does not alter
    // this page's indicators.
    //
    // Re-taken for the /futures/config dedup. ONE difference: the page's own
    // mount effect calling `api.getFuturesConfig()` is replaced by
    // `useFuturesConfig()` plus an effect keyed on the shared value. The
    // listing still comes from the backend and nowhere else, and the
    // fallback for a contract that is no longer listed is the same
    // expression it always was — marketUniverseScale asserts both directly.
    // PR #159 sync: keep mobile workspaces; remove only the archive Close All import/render from #161.
    //
    // RE-TAKEN so a refresh keeps the contract the trader was on. The
    // selection itself is unchanged — same state, same value, same single
    // source — but every caller that used to call `setSymbol` now calls one
    // `selectSymbol`, which additionally writes `?pair=` into the address
    // (replace, never push) and remembers the pair for a bare `/futures`.
    // The initial value reads that address first, then the remembered pair,
    // then BTC/USDT; the catalogue reconcile keeps a listed contract exactly
    // as restored and only replaces one the venue has dropped. Also on this
    // page: the positions panel is handed `onSelectSymbol`, so a position's
    // contract name selects that contract. No order, execution, account,
    // depth, chart-wiring or layout byte changed.
    // Re-taken 2026-09-22: «Лимитный» no longer hands the order form a
    // close ticket — the positions panel opens its own «Закрытие по лимиту»
    // dialog (the reference's). The page now lends the panel the last
    // traded price per contract and names the current symbol; the
    // `closeTicket` state and its effects are gone. Routing, polling and
    // the order payload are untouched.
    //
    // Re-taken once more over the merge of the two changes above: both
    // landed on this page independently and the file now carries both.
    //
    // Re-taken 2026-09-23 for the production chart outage: display-only
    // Futures candles no longer switch to the authenticated native loader.
    // The native execution seam, interaction overlays, account and order
    // paths are untouched; TerminalChart supplies the public exact-contract
    // Futures candle loader for both ordinary and native-bound accounts.
    // Owner-approved sampled-display switch: only setFuturesDepthFallbackBase(API_BASE, true).
    // Order payload, engine, overlays, symbols and account polling remain unchanged.
    // Re-taken for the owner-approved zero-backend public market-data path:
    // FuturesPage changes only the depth transport mode from sampled REST to
    // the existing direct Bybit public WebSocket, with Cloudflare public REST
    // as fallback. Order payloads, execution, accounts and private APIs are unchanged.
    //
    // Re-taken for the contract details under the order ticket on the
    // archive design. TWO lines differ: one import of the read-only
    // `FuturesContractDetails` component and one render site after the
    // order form, gated on `archivePreview`. No hook, handler, request or
    // layout class of this page changed; the ticket, the book, the
    // positions and the account block are byte-identical.
    //
    // Re-taken 2026-09-24 for the archive order book: the page passes two
    // props to FuturesReferenceBook — `archive`, which selects the
    // reference's 28px pitch and the one-repaint-a-second hold inside the
    // component, and `markPrice`, the reference quote's mark the book
    // already had beside it. Display only: the depth transport, the tape,
    // order payloads, execution and accounts are unchanged.
    // Re-taken 2026-09-25 for bandwidth only: the discovery catalogue
    // poll is 5 minutes instead of 1 minute, hidden tabs skip it, and
    // visibility return refreshes immediately. Execution/price/account
    // freshness paths are separate and unchanged; marketUniverseScale pins
    // the new cadence and visibility contract explicitly.
    // Owner-approved removal of the Maker/Taker display component and import.
    // Browser budget: account cadence and visibility-aware universe read only.
    // 2026-09-29: the order ticket gets `onTransfer` for its «+» beside
    // «Доступно» — the transfer dialog on the real engine, /wallet?action=
    // transfer on the simulation one (where the account panel already goes).
    // 2026-09-30: that `onTransfer` is gone with the «+»; the chart gets
    // `chartSettings` and, on a desktop archive terminal, `foldHeading`.
    // 2026-10-01: ONE prop added — the positions panel gets `onShowHistory`,
    // so «История позиций →» on the «Позиция закрыта» card opens this page's
    // Position History tab. No order, execution, account or layout byte changed.
    // Re-taken 2026-10-04 for the phone trading workspace. What differs:
    //   * a phone opens on the Trade workspace (initial `mobileTab` 'trade');
    //   * Nav receives the «Спот / Фьючерсы» switch, and `?from=PAIR` (a Spot
    //     pair this browser could not vouch for) selects the pair through
    //     `selectSymbol` once the venue lists it, or opens the chooser with
    //     a note; `selectSymbol` also clears `from`, and the mount-time
    //     address seed waits for that resolver while `from` is pending;
    //   * on a phone (`useMediaQuery`) the ticket's heading row is not drawn,
    //     the calculator key rides in the instrument row, the ticket gets
    //     `compact` and an `accountSlot`, and the contract facts render once
    //     under the positions instead of under the ticket;
    //   * a book pick no longer resets the scroll; a chooser pick lands on Trade.
    // Order placement, execution, account source, depth and reference reads
    // are unchanged; futuresFinalPolish mounts the page and still proves one
    // chart, book, ticket and calculator instance across every workspace.
    // Re-taken 2026-10-07 (Bybit 1:1). What differs: the chart heading is
    // no longer folded into the toolbar (`foldHeading={false}`), so the
    // chart has Bybit's two rows — «График» with the VOLTEX | TradingView
    // switch, then the intervals. Payload, math and every handler unchanged;
    // futuresFinalPolish still mounts the page and counts one chart.
    // 2026-10-13 audit: one prop, `mobile={compact}`, on FuturesPositionsPanel so the
    // phone-only compact TP/SL trigger stops following the desktop archive design.
    // Re-taken 2026-10-13 (chart workspace). ONE more prop differs: the chart
    // element gets `onSelectPair={selectSymbol}`, the page's existing
    // instrument switch, so a second chart pane's «Торговать» moves the
    // whole terminal through the same path the pair list already uses.
    // No order, execution, account, depth or layout byte changed.
    // Re-taken again on the merge of main d694b2a0 (#517): both props above.
    // Re-taken 2026-10-16 (funding V2, P&L split): one state flag and one prop.
    // `onHistoryWanted={setCloseCardHistory}` on FuturesPositionsPanel lets a
    // «Позиция закрыта» card ask for the native position history, which the
    // page's existing `setHistoryDemand` effect now also loads while the card
    // is shown. No order, execution, account, depth or layout byte changed.
    // Re-taken for the account panel's draggable top edge (owner, 2026-10-21,
    // «як у байбіт … показати дві угоди разом»). What differs: one hook
    // import (`useFuturesPanelHeight`) and one stylesheet import; two module
    // helpers that read the pair row's height and the grid's padding and
    // gaps; the height state, two refs, a ResizeObserver effect and the
    // drag/keyboard handlers beside `accountPanel`; the grid div carries
    // `--futures-account-height` inline with `data-account-height`; the
    // panel's first child is the Spot terminal's `orders-resize-handle`.
    // No order, position, balance, book, chart or execution wiring changed.
    // Re-taken 2026-10-21 (CTO): the ceiling is measured in a layout effect,
    // the grid gets `effectivePanelHeight` (the preference held inside the
    // live ceiling, `panelShown`), the terminal flags
    // `data-account-height-limited`, the handle's ARIA value is the shown
    // height. Still no trading wiring changed.
    // Re-taken 2026-10-22 (owner, Bybit page scroll): the account panel
    // continues below the screen's edge by `--futures-account-extension`;
    // two module helpers read it and the screen's room, the ceiling and the
    // measured height leave it out, and a window resize re-measures. Still
    // no order, position, balance, book, chart or execution wiring changed.
    // Re-taken 2026-10-22 (owner's second Bybit recording): one import
    // (`installPageFirstWheel`), one ref on the order column's div and one
    // effect that installs the desktop wheel listener on it, so the wheel
    // over the column moves the page first. No order, position, balance,
    // book, chart or execution wiring changed.
    "ddfa053511db9bed65dd36ed5a4198e063a9d54fe8636ec65e222faae10a462e"
  ],
  [
    "components/FuturesPairList.tsx",
    // Re-taken at the Market Data Gateway migration. Two changes, both
    // reference-data plumbing: the 4s reference-ticker poll moved to the
    // shared market-data store, and the 500-coin CoinGecko rankings
    // download that existed only to build an icon map was replaced by the
    // batched asset-registry lookup inside CryptoIcon. Sorting, filtering,
    // favourites, routing and every futures value are unchanged — the
    // other twelve Futures fingerprints in this table are untouched,
    // which is the evidence.
    //
    // Re-taken for the data-driven market universe. This one is a REAL
    // semantic change and is recorded as such, not waved through:
    //
    //   1. Unpriced markets carry `null` instead of `0`. The rendered
    //      output is unchanged — the dash was already guarded — but the
    //      SORT changes, and that is the point: at 500+ contracts the
    //      unpriced tail used to sort as the cheapest markets on the
    //      exchange. Nulls now sort last in BOTH directions.
    //   2. The list renders through a window. Spacer divs preserve the
    //      real scroll height; the row markup, grid, classes, favourites,
    //      search, sort modes and `onChange` routing are untouched.
    //
    // No futures financial value is read here and none was added: this
    // component still shows reference price and 24h change only.
    //
    // RE-TAKEN. The 7-day column and its sort were removed. That column was
    // the one value in this list that came from outside the contract's own
    // price domain — a CoinGecko asset matched by BASE TICKER — and it put
    // GreenHood's +190.54% under the HOOD perpetual. Price, 24h change and
    // turnover all still come from `tickers.get(symbol)`, so the sentence
    // above is now true of every column rather than most of them.
    "0bcf05430051f9ec9d75f9717c3658e1c20e57117a01cb68a85a9467ecc30bfa"
  ],
  [
    "components/OrderBookPanel.tsx",
    "526bad7c7c0ec2277e62cc3daf2e9adc4984d7ef65d3885297a582d5d652e16a"
  ],
  [
    "lib/futuresMath.ts",
    // Re-taken for `fitQuantityToContract`'s `historicalDemo` option: a
    // historical simulation entry has no venue quantity ceiling, mirroring
    // the engine's `validateContractOrder`. The option is opt-in; every
    // existing call without it is floored, capped and refused exactly as
    // before, and no other function in this module changed.
    "698c91b891d7e62f5e8c526983687499b1fa1cc4e77532760747a9b182673519"
  ]
])('%s matches the audited integration fingerprint',(name,hash)=>expect(semantic(name === 'components/OrderBookPanel.tsx' ? restoreBookPresentation(read(name)) : name === 'components/FuturesOrderForm.tsx' ? restoreFormPresentation(restorePhoneReference(read(name), PHONE_REFERENCE_FORM)) : name === 'components/FuturesAccountSummary.tsx' ? restoreAccountActions(read(name)) : name === 'pages/FuturesPage.tsx' ? restoreFuturesWiring(restorePhoneReference(read(name), PHONE_REFERENCE_PAGE)) : read(name))).toBe(hash));
test('every new stylesheet selector is Futures-scoped',()=>{
 const css=read('pages/trade-terminal/FuturesTerminal.css');
 const selectors=[]; require('postcss').parse(css).walkRules(rule=>selectors.push(...rule.selectors));
 expect(selectors.length).toBeGreaterThan(40);
 expect(selectors.every(selector=>selector.startsWith('.futures-terminal ')||selector.startsWith('.trade-terminal.futures-terminal '))).toBe(true);
 expect(css).toContain('clamp(280px, 15vw, 290px)');
 expect(css).toContain('clamp(240px, 13vw, 250px)');
 expect(css).toContain('clamp(300px, 16vw, 310px)');
});
test('form uses styled real inputs and accessible selected-side/type state',()=>{
 const source=read('components/FuturesOrderForm.tsx');
 // FIVE real inputs with #691 editable total: price and quantity, plus the two TP/SL
 // levels the ticket arms with the order on an engine that accepts them
 // there. The point of the count was never the number — it was that every
 // field in this form is a real styled <input> rather than an inline-styled
 // div, so the count moves with the form and `styles.` stays banned.
 expect(source.match(/className="mono fo-input"/g)).toHaveLength(5);
 expect(source).not.toContain('styles.');
 // The ORDER TYPE is still a selected mode, so it still reports pressed
 // state. The SIDE no longer is: there is nothing above the form to press,
 // the direction is chosen by the button that submits. Asserting
 // `aria-pressed` for it would now pin a control that must not exist. What
 // replaces it is stricter — both directions are present as real buttons,
 // each naming its own side, and NEITHER is type="submit", so a stray
 // Enter cannot pick a direction on the trader's behalf.
 expect(source).toContain('<OrderFamilyTabs');
 expect(read('components/OrderFamilyPresentation.tsx')).toContain('aria-selected={value === family}');
 expect(source).not.toContain('fo-sideTab');
 expect(source).toContain("onClick={() => place('BUY')}");
 expect(source).toContain("onClick={() => place('SELL')}");
 expect(source.match(/className="submit-btn (buy|sell)"/g)).toHaveLength(2);
 expect(source.match(/type="submit"/g)).toBeNull();
 // And the direction travels as an argument, never as state read later —
 // a `setSide` scheduled by the click is not visible to the same event.
 expect(source).toMatch(/async function submitOrder\(orderSide: 'BUY' \| 'SELL'\)/);
 expect(source).toContain('side: orderSide,');
 // The submit button now reflects the SAME condition handleSubmit uses,
 // not just the in-flight flag: a CTA that looks pressable while the guard
 // would refuse is misleading in a trading interface. `submitting` is still
 // one of the conditions, so "disabled while sending" stays pinned, and the
 // button and the guard are pinned to ONE expression rather than two copies.
 // Since 2026-09-22 the pair also reads `reducible(side)`: under reduce-only
 // the side with nothing to reduce is disabled, with the reason as its title.
 expect(source).toContain("disabled={!viewer && (!canSubmit || protectionBreachFor('BUY') || !reducible('BUY'))}");
 expect(source).toContain("disabled={!viewer && (!canSubmit || protectionBreachFor('SELL') || !reducible('SELL'))}");
 expect(source).toContain('if (!canSubmit) return;');
 expect(source).toMatch(/const canSubmit = [\s\S]*?&& !submitting;/);
});
});
