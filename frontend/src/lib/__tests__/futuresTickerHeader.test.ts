// Integration baseline: fresh main ac2d583 + approved archive f1836a7 + Pro 0a76da5.
// Financial behavior is independently covered by nativeHistoricalCurrent, nativeLiveProjection,
// calculatorMath, nativeQuoteReadOnly and mounted Futures Pro/order/close-all tests.
import { readFileSync } from 'fs';
import { browserReadModules } from '../../../test-utils/browserReadModules';
import { resolve } from 'path';
import { createRequire } from 'module';
import { createHash } from 'crypto';
import { readLocale } from '../../../test-utils/i18nSource';
import ts from 'typescript';
import * as numbers from '../formatNumber';
import * as changes from '../priceChange';
import * as futuresReference from '../futuresReference';

const root = resolve(__dirname, '../../../..');
const req = createRequire(resolve(root, 'frontend/package.json'));
const read = (path: string) => readFileSync(resolve(root, path), 'utf8').replace(/\r\n/g, '\n');
const source = read('frontend/src/components/FuturesTickerBar.tsx');
const hash = (text: string) => createHash('sha256').update(text).digest('hex');

// KYC additional materials (2026-10-15): the review-stage types, two
// optional fields on the KYC reads and two admin calls are additions only
// (`git diff` over api.ts: +66/-0). Each block must occur exactly once and is
// removed by its exact text, so every Futures/Spot method stays byte-pinned.
const KYC_MATERIALS_API_ADDITIONS: readonly string[] = [
  "export type KycReviewStage =\n  | 'NOT_STARTED' | 'UNDER_REVIEW' | 'DOCUMENT_REQUIRED' | 'SELFIE_REQUIRED' | 'DOCUMENT_AND_SELFIE_REQUIRED'\n  | 'MATERIALS_RECEIVED' | 'RE_REVIEW' | 'APPROVED' | 'REJECTED';\nexport type KycMaterialKind = 'DOCUMENT' | 'SELFIE' | 'DOCUMENT_AND_SELFIE';\nexport type KycDocumentReason = 'BLURRY' | 'UNREADABLE' | 'CROPPED' | 'LOW_LIGHT' | 'OTHER';\n\n/** What the user sees about an open request: the ask and the reason, nothing internal. */\nexport interface KycMaterialRequestView {\n  id: string;\n  kind: KycMaterialKind;\n  documentReason: KycDocumentReason | null;\n  documentReasonText: string | null;\n  selfieComment: string | null;\n  documentRequested: boolean;\n  selfieRequested: boolean;\n  documentReceived: boolean;\n  selfieReceived: boolean;\n  createdAt: string;\n}\n\n/** The admin's view of one request, newest first in a submission's history. */\nexport interface AdminKycMaterialRequest {\n  id: string;\n  kind: KycMaterialKind;\n  status: 'OPEN' | 'RECEIVED' | 'CLOSED';\n  documentReason: KycDocumentReason | null;\n  documentReasonText: string | null;\n  selfieComment: string | null;\n  requestedBy: string;\n  createdAt: string;\n  document: { receivedAt: string | null; messageId: string | null; mimeType: string | null; sizeBytes: number | null } | null;\n  selfie: {\n    receivedAt: string | null; messageId: string | null; mimeType: string | null; sizeBytes: number | null;\n    consentAt: string | null; consentVersion: string | null;\n  } | null;\n  acknowledgedAt: string | null;\n  closedAt: string | null;\n  closedOutcome: 'APPROVED' | 'REJECTED' | 'SUPERSEDED' | null;\n}\n\n",
  "      /** The finer stage of the latest submission; kycStatus stays PENDING while materials are requested. */\n      reviewStage?: KycReviewStage;\n      /** The admin's open request for a new document photo and/or a selfie, if any. */\n      materialRequest?: KycMaterialRequestView | null;\n",
  "          // Paged admin reads only (/admin/clients/page); absent from the legacy list.\n          reviewStage?: KycReviewStage;\n          activeMaterialRequestId?: string | null;\n          materialRequests?: AdminKycMaterialRequest[];\n",
  "  // Admin: ask for a new document photo and/or a selfie without rejecting.\n  // `clientRequestId` makes a repeated click (or a retry) the same request.\n  requestKycMaterials: (submissionId: string, body: {\n    clientRequestId: string;\n    kind: KycMaterialKind;\n    documentReason?: KycDocumentReason;\n    documentReasonText?: string;\n    selfieComment?: string;\n  }) =>\n    request<{ materialRequest: AdminKycMaterialRequest; reviewStage: KycReviewStage }>(`/kyc/${encodeURIComponent(submissionId)}/material-requests`, {\n      method: 'POST',\n      body: JSON.stringify(body),\n    }),\n\n  // Admin: the received materials were opened — «Материалы получены» → «Повторная проверка».\n  acknowledgeKycMaterials: (materialRequestId: string) =>\n    request<{ acknowledged: boolean }>(`/kyc/material-requests/${encodeURIComponent(materialRequestId)}/acknowledge`, { method: 'POST' }),\n\n",
];

function stripKycMaterialsApi(text: string): string {
  return KYC_MATERIALS_API_ADDITIONS.reduce((out, block) => out.replace(block, ''), text);
}

// Withdrawal review notices (#688, 2026-11-06): only these two client methods
// and the optional reviewAssets field are additive. Remove their exact text
// before the existing withdrawal-options normalisation; never re-take the pin.
const WITHDRAWAL_REVIEW_API_ADDITIONS: readonly string[] = [
  "\n  /** Nonpayable Cross-account review notice; not a Withdrawal and cannot be approved. */\n  requestWithdrawalReview: (params: { asset: string; network: string; toAddress: string; amount: string }) =>\n    request<{ id: string; status: 'REVIEW_ONLY'; balanceHeld: false; payable: false; duplicate: boolean }>(\n      '/withdrawals/review-request',\n      { method: 'POST', body: JSON.stringify(params) }\n    ),\n\n  getAdminWithdrawalReviews: (signal?: AbortSignal) =>\n    request<{ items: Array<{ id: string; userId: string | null; userEmail: string; asset: string; network: string; amount: string; toAddress: string; createdAt: string; status: 'REVIEW_ONLY'; payable: false; balanceHeld: false }> }>(\n      '/admin/withdrawals/review-requests', { signal }\n    ),\n",
  "      reviewAssets?: { asset: string; available: string }[];\n",
];

function stripWithdrawalReviewApi(text: string): string {
  const [methods, assets] = WITHDRAWAL_REVIEW_API_ADDITIONS;
  // Altered or duplicated additions stay visible to the financial fingerprint.
  if (text.split(methods).length !== 2 || text.split(assets).length !== 2) return text;
  // #688 main has a two-space blank line; the production backport has none.
  // Accept only those exact spellings, without trimming other whitespace.
  const exactMethods = text.includes(`  ${methods}`) ? `  ${methods}` : methods;
  return text.replace(exactMethods, '').replace(assets, '');
}

/**
 * The financial-API fingerprint of frontend/src/lib/api.ts: every approved
 * additive change is removed by its exact text, then the whole file must hash
 * to the original pin. Shared by the pin test and its negative checks.
 */
function normalizeApiTs(text: string): string {
  return stripKycMaterialsApi(stripWithdrawalReviewApi(text))
    // Exclude only conversion additions from the existing Futures/Spot fingerprint.
    .replace(/export interface WalletConversionQuote \{[\s\S]*?export interface WalletConversionReceipt[^\n]*\n\n/, '')
    .replace(/^  getConversionReceipt:[^\n]*\n\n/m, '')
    .replace(/^  (?:getWalletActivity|getConversionAvailability|getConversionAssets|quoteConversion|confirmConversion):[^\n]*\n/gm, '')
    // Demo Spot (Issue #592): additive demo-ledger methods only; no Futures/Spot method changes.
    .replace("  // Demo Spot (Issue #592): with the server's DEMO_SPOT_ENABLED an\n  // admin-credited account trades the demo ledger too (see lib/demoSpot).\n  getDemoSpotAccess: () => request<{ enabled: boolean; admitted: boolean; ledger?: 'spot' | 'demo' | 'none' }>('/demo/spot/access'),\n\n  /** `requestId` makes a retry after a lost response return the same order. */\n  placeDemoSpotOrder: (params: { pair: string; side: 'BUY' | 'SELL'; type: 'LIMIT' | 'MARKET'; price?: string; quantity: string; requestId: string }) =>\n    request('/demo/orders', { method: 'POST', body: JSON.stringify(params) }),\n\n  getDemoOrderHistory: () =>\n    request<\n      {\n        id: string;\n        pair: string;\n        side: 'BUY' | 'SELL';\n        type: 'LIMIT' | 'MARKET';\n        price: string | null;\n        originalQuantity: string;\n        remainingQuantity: string;\n        status: string;\n        createdAt: string;\n      }[]\n    >('/demo/orders/history'),\n\n", '')
    // Demo Spot on: the optional request ID on the two ordinary Spot order calls (Issue #592 review).
    .replace("    quantity: string;\n    /** With Demo Spot on: a retry after a lost response returns the same order. */\n    requestId?: string;\n  }) => request('/orders',", "    quantity: string;\n  }) => request('/orders',")
    .replace("    stopLimitPrice: string;\n    requestId?: string;\n  }) =>\n    request<{ ocoGroupId: string;", "    stopLimitPrice: string;\n  }) =>\n    request<{ ocoGroupId: string;")
    // Reuse the identical authenticated transport in the lazy OTC module.
    .replace('export async function request<T>', 'async function request<T>')
    // Remembered-device auth (2026-10-03, admin accounts only) adds logout and
    // a sessions-response flag. Normalize only those exact auth-only additions
    // so this guard keeps pinning Futures/Spot API.
    .replace("  /** Ends this session on the server as well; the caller clears the token. */\n  logout: () => request<{ status: 'ok' }>('/auth/logout', { method: 'POST' }),\n\n", '')
    .replace("current: boolean; remembered?: boolean }[]", "current: boolean }[]")
    // Withdrawal requests (2026-09-30): the POST result names `balanceHeld`,
    // one read of what can be withdrawn, and the admin list's `balanceHeld`.
    // Removed here by exact text; every Futures/Spot method stays byte-pinned.
    .replace("status: string; balanceHeld: boolean }>(\n      '/withdrawals',", "status: string }>(\n      '/withdrawals',")
    .replace("\n  /** What the caller can withdraw, per asset, exactly as the server checks it.\n   * TRADING = the Cross trading account; SPOT = the spot ledger, with\n   * `futures` naming what would have to be transferred first. */\n  getWithdrawalOptions: () =>\n    request<{\n      source: 'TRADING' | 'SPOT';\n      assets: { asset: string; available: string }[];\n      futures: { asset: string; available: string }[];\n    }>('/withdrawals/options'),\n", '')
    .replace("        rejectionReason: string | null;\n        balanceHeld: boolean;\n        createdAt: string;", "        rejectionReason: string | null;\n        createdAt: string;")
    // NRX public reads alone use Cloudflare; byte-pin all existing transports,
    // especially index/funding/internal OI and every account write, as before.
    .replace("import { fetchNrxPublic, isNrxPair } from './nrxMarket';\n", '')
    .replace(/\(isNrxPair\(pair\) \? fetchNrxPublic : request\)</g, 'request<')
    // Managed listings (Admin → Listings) are edge-served like NRX: the same four
    // public reads, routed by isEdgeMarketPair (NRX or a published listing).
    .replace("import { fetchNrxPublic, isEdgeMarketPair } from './nrxMarket';\n", '')
    .replace(/\(isEdgeMarketPair\(pair\) \? fetchNrxPublic : request\)</g, 'request<')
    // Private VTA adds only these two methods and response types. Continue
    // fingerprinting every pre-existing Futures/Spot method unchanged.
    .replace("export interface VtaSaleReceipt { id: string; price: string; quantity: string; proceeds: string }\nexport interface VtaDemoSnapshot {\n  balances: { asset: string; available: string; locked: string }[];\n  sales: (VtaSaleReceipt & { createdAt: string })[];\n}\n\n", '')
    .replace("  getVtaDemo: () => request<VtaDemoSnapshot>('/demo/vta'),\n  sellVtaDemo: (requestId: string, quantity: string) => request<VtaSaleReceipt>('/demo/vta/sell', {\n    method: 'POST', body: JSON.stringify({ requestId, quantity }),\n  }),\n", '')
    // Idle sleep adds transport scheduling and session isolation only. Remove
    // these exact additions to retain the existing financial API fingerprint.
    .replace("import { browserFetch as fetch } from './browserActivity';\n", '')
    .replace("if (typeof window !== 'undefined') window.addEventListener('storage', event => {\n  if (event.key === TOKEN_KEY || event.key === null) notifySessionChange();\n});\n", '')
    .replace("  if (getToken() !== token) throw new DOMException('Session changed', 'AbortError');\n", '')
    .replace('        userId: string | null;\n        userEmail: string | null;', '        userId: string;\n        userEmail: string;')
    .replace("  getAdminIncomingDepositFeed: () =>\n    request<{ transfers: { chain: string; txHash: string; asset: string; amount: string; confirmations: number; timestamp: string | null; status: string }[];\n      failedChains: string[]; configuredChains: string[] }>('/admin/deposits/incoming?includeStatus=true'),\n\n", '').replace(
    "tickers: import('../components/CfdInstrumentList').CfdTickerRow[];",
    'tickers: { symbol: string; name: string; price: string; changePercent24h: string }[];'
).replace("  getFuturesUniverse: () =>\n    request<import('./futuresDiscovery').FuturesUniverse>('/market/universe?type=linear_perpetual'),\n\n", '')
    // Admin KYC email delivery (2026-09-25, reshaped 2026-09-26 for the KYC edge) — one admin-only method, no Futures/Spot read touched.
    .replace("  // Admin: where new KYC documents are emailed (by the KYC edge, not this API).\n  getKycDelivery: () => request<{ mode: 'EDGE_EMAIL'; configured: boolean; recipient: string | null }>('/kyc/admin/delivery'),\n\n", '')
    // KYC edge (2026-09-26): the Render document upload left api.ts for lib/kycEdge.ts. Restore the removed KYC-only method by name.
    .replace("  // KYC verification. The document itself is uploaded by lib/kycEdge.ts to\n  // the Cloudflare KYC edge, never to this API.\n  getMyKyc: () =>", "  // KYC verification\n  submitKyc: (fields: {\n    country: string;\n    fullName: string;\n    dateOfBirth: string;\n    documentType: 'PASSPORT' | 'ID_CARD' | 'DRIVERS_LICENSE';\n    document: File;\n  }) => {\n    const form = new FormData();\n    form.append('country', fields.country);\n    form.append('fullName', fields.fullName);\n    form.append('dateOfBirth', fields.dateOfBirth);\n    form.append('documentType', fields.documentType);\n    form.append('document', fields.document);\n    return requestForm<{ id: string; status: string }>('/kyc/submit', form);\n  },\n\n  getMyKyc: () =>")
    // Admin bandwidth optimization (2026-09-25): one compact admin-only
    // recent-deposit read. It does not touch any Futures/Spot method.
    .replace("  // Compact helper for the Users page. Returns only one recent deposit\n  // badge row per user from the rolling last 24h — not full deposit history.\n  getAdminRecentDepositsByUser: () =>\n    request<\n      {\n        userId: string;\n        amount: string;\n        asset: string;\n        createdAt: string;\n      }[]\n    >('/admin/deposits/recent-by-user'),\n\n", '')
    // Support became a form posting to the support Worker (2026-09-26): the
    // live-chat methods and their types were removed. Restore their exact
    // text here so every Futures/Spot method stays byte-pinned.
    .replace("  // --- Admin panel (/admin)", "  // Live-chat support widget\n  startSupportConversation: (name: string, email: string, subject: SupportSubject, message: string) =>\n    request<SupportConversation & { messages: SupportMessage[] }>('/support/conversations', {\n      method: 'POST',\n      body: JSON.stringify({ name, email, subject, message }),\n    }),\n\n  getMySupportConversation: () =>\n    request<{ conversation: (SupportConversation & { messages: SupportMessage[] }) | null }>(\n      '/support/conversations/mine'\n    ),\n\n  getSupportConversation: (id: string) =>\n    request<{ conversation: SupportConversation; messages: SupportMessage[] }>(`/support/conversations/${id}`),\n\n  getSupportConversationStatus: (id: string) =>\n    request<{ unreadByUser: boolean }>(`/support/conversations/${id}/status`),\n\n  sendSupportMessage: (id: string, body: string) =>\n    request<SupportMessage>(`/support/conversations/${id}/messages`, {\n      method: 'POST',\n      body: JSON.stringify({ body }),\n    }),\n\n  markSupportConversationRead: (id: string) => request<void>(`/support/conversations/${id}/read`, { method: 'POST' }),\n\n" + "  // --- Admin panel (/admin)")
    .replace("};\n\nfunction pairToSlug(", "};\n\n" + "export type SupportSubject = 'TECHNICAL' | 'KYC' | 'CARD' | 'OTHER';\n\nexport interface SupportMessage {\n  id: string;\n  sender: 'USER' | 'ADMIN';\n  body: string;\n  createdAt: string;\n}\n\nexport interface SupportConversation {\n  id: string;\n  userId: string | null;\n  guestName: string;\n  guestEmail: string;\n  subject: SupportSubject;\n  unreadByUser: boolean;\n  createdAt: string;\n  updatedAt: string;\n}\n\n" + "function pairToSlug(");
}

// Baselines re-taken at the Market Data Gateway migration (see
// docs/MARKET_DATA_ARCHITECTURE.md). What changed in these three files is
// exactly one thing: the 24h REFERENCE spot figures (last/change/high/low/
// volume/turnover) now come from the shared market-data store instead of
// each component running its own poll.
//
// What did NOT change, and what the behavioural tests below still prove:
// mark price, the settled funding rate and this venue's own open interest
// are still read from the futures services, per symbol, exactly as before.
// No external venue's derivatives metric is read here, and the seven-block
// header hierarchy is untouched.
test('VOLTEX derivatives reads (mark, index, funding) stay VOLTEX\'s own', () => {
  // The per-symbol VOLTEX loop, isolated from the separate external
  // market-stats effect beside it.
  const voltexLoop = source.slice(
    source.indexOf('  useEffect(() => {', source.indexOf('  const { t }')),
    source.indexOf('  }, [symbol]);')
  );
  // The VOLTEX financial reads are still here, still per symbol.
  expect(source).toContain('useFuturesMark(symbol)');
  expect(read('frontend/src/lib/useFuturesMark.ts')).toContain('api.getFuturesMarkPrice(symbol)');
  // Funding is VOLTEX's fixed rates by side from its own /futures/config
  // (the rates every position settles at), so nothing polls for it — and
  // neither the settled-record read nor a provider's live rate is used.
  expect(source).toContain('voltexFundingRates(futuresConfig)');
  expect(source).not.toContain('getFuturesFundingRate');
  // Financial display freshness is bounded by what can actually change:
  // mark/index keep their shared read; hidden tabs make no request until
  // visibility returns.
  expect(read('frontend/src/lib/useFuturesMark.ts')).toContain('30_000, true');
  // And no external venue's data may enter this loop or substitute for
  // one of its figures.
  expect(voltexLoop).not.toMatch(/binance|bybit|okx|deribit|bitget|MarketStats/i);
});
// Re-taken for Futures Real Derivatives Market Stats. The reads block
// changed in exactly two ways: a new effect reading the tracked external
// derivatives endpoint for the header's two MARKET-reference cells, and
// the removal of the internal `getFuturesOpenInterest` read, which now
// had no cell to render into. The VOLTEX reads this suite protects —
// mark price, index price and the settled funding rate — are byte-
// unchanged inside the per-symbol loop, as the behavioural test above
// re-proves against the loop in isolation.
// Re-taken again for the /futures/config dedup. The reads block changed in
// exactly one way, and it is asserted below rather than only hashed: the
// funding interval is read from the ONE shared store instead of this
// component's own `api.getFuturesConfig()` mount effect, because a cold
// /futures fetched that static endpoint three times over. The VOLTEX
// reads this suite exists to protect — mark price, index price and the
// settled funding rate — are byte-unchanged, as the behavioural tests
// above re-prove.
// Re-taken again for the instrument cluster's asset caption. The reads
// block changed in exactly one way, asserted by name below rather than only
// hashed: one display-metadata read for the name that sits under the pair,
// through the same batched store `CryptoIcon` already uses. It is not a
// financial read and adds no request — the store coalesces it with the
// icon's own ask. The VOLTEX reads this suite exists to protect — mark
// price, index price and the settled funding rate — are byte-unchanged,
// as the behavioural tests above re-prove.
// Exact perpetual display replaces spot references; financial reads remain protected above.
test('external derivatives reference polling sleeps hidden tabs and is one-minute bounded', () => {
  const first = source.indexOf('  }, [symbol]);');
  const effect = source.slice(source.indexOf('  useEffect(() => {', first + 1), source.indexOf('  }, [baseAsset]);'));
  expect(effect).toContain('getFuturesMarketStats(baseAsset)');
  expect(effect).toContain('60_000, true');
  expect(effect).toContain('createVisibleRead');
  expect(effect).toContain('reader.stop()');
});

test('market-data reads use perpetual references and preserve financial inputs', () => {
  const reads = source.slice(source.indexOf('  const { t }'), source.indexOf('  return ('));
  // What the re-take is allowed to have changed, pinned so the digest
  // cannot be advanced again for something else without deleting these.
  expect(reads).toContain('const futuresConfig = useFuturesConfig().config;');
  expect(reads).toContain('futuresConfig?.fundingIntervalHours ?? null');
  expect(reads).not.toContain('getFuturesConfig');
  // The caption's read, pinned by name so this re-take is bounded to it.
  expect(reads).toContain("useAssetMetadata([baseAsset])[baseAsset.toUpperCase()]?.name ?? null");
  // And it must stay display-only: no price, size or money enters here.
  expect(reads).not.toMatch(/assetMetadata[^;]*(price|balance|position|margin)/i);
  // What it is not allowed to have changed.
  for (const read of ['useFuturesMark', 'voltexFundingRates(futuresConfig)']) {
    expect(reads).toContain(read);
  }
  expect(reads).not.toContain('getFuturesFundingRate');
  // Previous digest, before the caption's read: 27318636…a152e.
  // Retaken only for shared mark reads and visibility-aware read scheduling.
  // Retaken 2026-10-16 for VOLTEX funding V2 (previous 45ca07c9…9eee3c):
  // the settled-record funding poll (getFuturesFundingRate, one visible
  // minute) is replaced by VOLTEX's fixed rates by side from the same shared
  // /futures/config read, asserted by name above. Mark/index reads unchanged.
  expect(hash(reads)).toBe('1cf80b0fc54545841fed49fb274cc34c7c18c59512d96a3372297e6b2b1c25c8');
});
test('funding countdown arithmetic is unchanged and only its scheduler gains browser sleep', () => {
  const countdown = source.slice(source.indexOf('const NextFundingCountdown'));
  expect(countdown.match(/browserSetInterval\(/g)).toHaveLength(1);
  expect(countdown.match(/browserClearInterval\(/g)).toHaveLength(1);
  // Normalize exactly the two scheduler names; keep the established arithmetic
  // fingerprint, including UTC settlement boundaries and invalid intervals.
  expect(hash(countdown.replace('browserSetInterval(', 'setInterval(').replace('browserClearInterval(', 'clearInterval(')))
    .toBe('304d4757ab9cc6874c85026ca77405d7074d066934ea856e5d6133756b5f5032');
});
test.each([
  // Admin console only: add overview/config response fields and remove unused
  // admin Product methods. Prefix before admin methods and support suffix are
  // byte-identical to main ab564ae; all Futures/Spot/request/auth code is intact.
  // VTA recovery: scoped projection/receipt GET, bounded requests, and late-401
  // token identity guards. Existing Spot/Futures endpoint methods are unchanged.
  // The browser regression exercises the session-switch guard with a real 401.
  // Admin Users password column: one additive nullable field in getAdminUsers'
  // response type. Futures/Spot methods and their transport stay unchanged.
  // API lifecycle audit: optional AbortSignals on GETs only; mutation transports are unchanged.
  // Re-taken 2026-10-13 (full audit): `getMyOrders` takes an optional
  // `{ fresh }` and goes through `readSpotOrders` (lib/readCoalescer) so the
  // chart and the open-orders panel share one request per tick, and its row
  // type is named `SpotOrderRecord`. Every futures read this suite protects
  // — mark price, open interest, funding rate, the book route, `request()`,
  // the Authorization header, `handleUnauthorized` — is untouched.
  // 2026-10-14: exact source re-reviewed after account-scoped Spot order
  // coalescing and a post-session-response guard. Financial writes and
  // Futures/Spot trading endpoints are unchanged; keep the byte-pin active.
  // Re-taken 2026-10-16 for VOLTEX funding V2 (previous adae38b5…ed6b8d2):
  // types only — `getFuturesConfig` gains the optional `fundingCashflow`, and
  // the positions/history rows gain the optional `fundingNet` with their
  // `realizedPnl` documented as including settled funding. No request,
  // route, transport or auth line changed.
  ['frontend/src/lib/api.ts', 'e163d3511b852f72b394b175f030578be1c16ef6eea412cf43b0de36048930ce'],
  // 2026-09-30: reviewed Express 4 async-error containment. All fourteen
  // handler bodies are byte-identical to f62d28da; only asyncRoute and the
  // local wrapped auth binding changed. Pin the complete reviewed file;
  // request failures are exercised by futuresAsyncErrors.test.ts.
  // OTC prerequisite: only /transfer delegates to guarded atomic wallet deltas;
  // all other route handlers, authentication, margin and response contracts stay pinned.
  // Re-taken 2026-10-13 (full audit): the three `catch` blocks that answered
  // a refused order, quick close or transfer with `{ error: err.message }`
  // now answer `futuresRefusalBody(err)` — the same sentence plus a code for
  // the two known engine refusals (thin book, self-match). One import, no
  // route added, no read touched.
  // Re-taken 2026-10-16 for VOLTEX funding V2 (previous 35a60abf…787fb5):
  // /futures/config adds `fundingCashflow` (config/voltexFunding), and
  // /futures/positions and /futures/positions/history add the funding each
  // position settled — one grouped FundingPayment read — into `realizedPnl`
  // and as `fundingNet`. No order, close, transfer, margin or auth handler
  // changed; covered by futuresProtection.test.ts.
  ['src/api/routes/futures.ts', '3db9e99effe204f478d8a2c06a2bfa8571064c8adb401bffe14169f3779610a4'],
  ['frontend/src/components/TickerBar.tsx', 'f0ec1548e89eb9abb5841a4196bd4ae1e4dbe8680f5a00645995029d71d26c27'],
  // api.ts re-taken for Analytics Live V1: purely ADDITIVE (+57/-0) —
  // getAnalyticsOverview and its response types. Every futures method,
  // including the index-price and internal open-interest reads this suite
  // protects, is byte-unchanged, and src/api/routes/futures.ts below is
  // still at its original fingerprint.
  //
  // Re-taken again for Analytics Phase 2 (+143/-1). The single deleted
  // line is getAnalyticsOverview gaining an optional `asset` parameter;
  // everything else is ADDITIVE external-derivatives and derived-metric
  // types for the Analytics page. `markPrice`/`indexPrice` appear in the
  // new VenueBasis shape, which describes an EXTERNAL venue's contract —
  // the futures index-price and internal open-interest methods this suite
  // protects are byte-unchanged, and src/api/routes/futures.ts below is
  // still at its original fingerprint.
  //
  // Re-taken again for Crypto Catalogue 500+ (+38/-2). The change is
  // confined to the catalogue types and getAssetCatalogue's query
  // parameters: AssetMarketSnapshot added, CanonicalAsset given `market`,
  // and AssetCatalogueResponse's `total` renamed to `matched` (it always
  // meant "rows passing the filter", and the catalogue view needs that
  // distinct from catalogueTotal). No futures, index-price, open-interest
  // or spot method is touched — the reads this suite protects are still
  // byte-identical, and src/api/routes/futures.ts below is still at its
  // original fingerprint.
  //
  // Re-taken again for Futures Real Derivatives Market Stats (+13/-0).
  // Purely ADDITIVE: the FuturesMarketStats response type and the
  // getFuturesMarketStats reader for GET /market/derivatives/:baseAsset.
  // getFuturesOpenInterest, getFuturesMarkPrice, getFuturesFundingRate
  // and every spot method are byte-unchanged — the internal open-interest
  // endpoint keeps its client, its route (still at the original
  // fingerprint below) and its Analytics consumer; only the HEADER
  // stopped using it for the MARKET figure.
  //
  // Re-taken again for the Futures account store (+35/-0). Purely
  // ADDITIVE apart from two lines: `setToken` and `clearToken` each gained
  // a `notifySessionChange()` call. The rest is the new `onSessionChange`
  // subscription used by lib/futuresAccountStore to drop authenticated
  // account state when the session changes — module-level caches outlive
  // the components that read them, because a logout here is a route change
  // rather than a reload.
  //
  // NOTHING about a request changed: not `request()`, not a URL, not a
  // header, not the Authorization token, not `handleUnauthorized`. Every
  // futures method this suite protects — getFuturesMarkPrice,
  // getFuturesOpenInterest, getFuturesFundingRate — and every spot method
  // is byte-unchanged, and src/api/routes/futures.ts below is still at its
  // original fingerprint.
  //
  // BOTH re-taken for real Futures TP/SL. api.ts is +46/-0 — not one line
  // removed or edited: two response interfaces, a `protection` field on the
  // getFuturesPositions response TYPE, and three readers/mutators for
  // GET/PUT/DELETE /futures/positions/:id/protection. futures.ts is +74/-1,
  // and the single removed line is `marketRegistry: FuturesMarketRegistry`
  // gaining a trailing comma because a sixth router parameter follows it.
  //
  // Advanced again by the TP/SL REVIEW FOLLOW-UP. api.ts is now +49/-0 —
  // still not one line removed or edited, the addition being a `revision`
  // compare-and-swap token on the protection trigger type. futures.ts is
  // +96/-2: the second deletion is `import { Router } from 'express'`
  // gaining `Response` for the shared protection error mapper, alongside
  // the trailing comma already noted above. The follow-up adds the 409
  // PROTECTION_TRIGGERING / 503 MARK_PRICE_UNAVAILABLE contract and nothing
  // else touching this suite's subject.
  //
  // Re-taken again for the simulation-only guard. futures.ts gains exactly
  // two things: an import of `isSimulationOnlyUser`, and a module-scope
  // `refuseSimulationOnly(req,res)` called as the FIRST line of the six
  // routes that can move money or rest liquidity — POST /futures/orders,
  // DELETE /futures/orders/:orderId, POST .../close, PUT and DELETE
  // .../protection, POST /futures/transfer. It returns 403 for the pinned
  // private-trading owner and false for everyone else, so no other user's
  // path changes by a single branch.
  //
  // It is a WRITE guard. Not one read this suite protects is inside it, and
  // the routes below are untouched.
  //
  // Every read this suite exists to protect is untouched in both files:
  // getFuturesMarkPrice / GET /futures/mark-price/:symbol,
  // getFuturesOpenInterest / GET /futures/open-interest/:symbol,
  // getFuturesFundingRate / GET /futures/funding-rate/:symbol, the order
  // book route, `request()`, the Authorization header, `handleUnauthorized`
  // and every spot method. The protection routes are new paths under
  // /futures/positions and reach none of them.
])('%s remains intact (index API, internal OI, Spot)', (path, expected) => {
  // TickerBar's pair-selector chevron stopped being a "\u25bc" glyph that CSS
  // hid with `font-size:0`. On an inline <span> the width and height in that
  // rule did not apply, so its two rotated borders drew a stray pale stroke
  // beside the pair name — the artifact this header work was asked to
  // remove. It is now drawn once, for every terminal, in
  // TerminalPresentationPolish.css. Restoring the old element here keeps
  // this fingerprint covering the BEHAVIOUR it exists for: any other change
  // to this file, including anything that touches a read or a handler,
  // still trips it.
  const normalized = path === 'frontend/src/components/TickerBar.tsx'
    ? read(path)
      // 2026-10-04 phone instrument row: the four secondary 24h figures fold
      // behind a «24h +» disclosure (display state only). Remove exactly that
      // state, its attribute and its button; every read and handler stays pinned.
      .replace("import { useState } from 'react';\n", '')
      .replace("  // Phones show pair, change and price; the four 24h figures fold behind\n  // \u00ab24h +\u00bb (the same disclosure the Futures header uses) instead of\n  // wrapping into a wall of numbers above the order form.\n  const [mobileDetails, setMobileDetails] = useState(false);\n", '')
      .replace('<div className="ticker-bar" data-mobile-details={mobileDetails}>', '<div className="ticker-bar">')
      .replace("      <button type=\"button\" className=\"spot-mobile-stats-toggle\" aria-expanded={mobileDetails} aria-label={t('trade.marketInfo')}\n        onClick={() => setMobileDetails(value => !value)}>24h <span aria-hidden=\"true\">{mobileDetails ? '\u2212' : '+'}</span></button>\n", '')
      // Strip only the isolated SIMUSDT props, private logo and last-price branch.
      // The normal Spot source still has to match the original fingerprint.
        .replace('trainingPrice, trainingStats, pair,', 'trainingPrice, pair,')
        .replace('trainingStats?: Stats; ', '')
        .replace('const stats: Stats | null = training ? trainingStats ?? null : ticker', 'const stats: Stats | null = !training && ticker')
        .replace('TickerBar({ training, trainingPrice, pair,', 'TickerBar({ pair,')
      .replace('training?: { logo: string }; trainingPrice?: number | null; ', '')
      .replace('  const metadata = useAssetMetadata(training ? [] : [baseAsset]);\n  const assetName = training ? null : metadata[baseAsset.toUpperCase()]?.name ?? null;',
        '  const assetName = useAssetMetadata([baseAsset])[baseAsset.toUpperCase()]?.name ?? null;')
      .replace('const stats: Stats | null = !training && ticker', 'const stats: Stats | null = ticker')
      .replace(' imageUrl={training?.logo} metadataOnly={!!training}', '')
      .replace('trainingPrice != null ? displayPrice(trainingPrice) : stats ?', 'stats ?')
      // 2026-09-26 terminal design parity: Spot intentionally received only
      // the final Futures HEADER PRESENTATION (market-list affordance, icon,
      // pair/name stack). Normalize those display-only additions back to the
      // old markup before hashing so this guard still byte-pins every Spot
      // market-data read, calculation and order/navigation handler.
      .replace("import { List as ListIcon } from 'lucide-react';\nimport { CryptoIcon } from './CryptoIcon';\nimport { useAssetMetadata } from '../lib/assetMetadataStore';\n", '')
      .replace("  const assetName = useAssetMetadata([baseAsset])[baseAsset.toUpperCase()]?.name ?? null;\n", '')
      .replace(`      <div className="pair-cluster">
        {onSelectPair && (
          <button type="button" className="pair-markets-btn" aria-label={t('nav.markets')} title={t('nav.markets')} onClick={onSelectPair}>
            <ListIcon size={16} />
          </button>
        )}
        <div
          className="pair-selector"
          role={onSelectPair ? 'button' : undefined}
          tabIndex={onSelectPair ? 0 : undefined}
          onClick={onSelectPair}
          onKeyDown={(e) => {
            if (onSelectPair && (e.key === 'Enter' || e.key === ' ')) {
              e.preventDefault();
              onSelectPair();
            }
          }}
        >
          <CryptoIcon symbol={baseAsset} size={24} />
          <span className="pair-identity">
            <span className="pair-name">{pair}</span>
            <span className="pair-asset">{assetName}</span>
          </span>
          <span className="pair-arrow" aria-hidden="true" />
        </div>
      </div>`, `      <div
        className="pair-selector"
        role={onSelectPair ? 'button' : undefined}
        tabIndex={onSelectPair ? 0 : undefined}
        onClick={onSelectPair}
        onKeyDown={(e) => {
          if (onSelectPair && (e.key === 'Enter' || e.key === ' ')) {
            e.preventDefault();
            onSelectPair();
          }
        }}
      >
        <span className="pair-name">{pair}</span>
        <span className="pair-arrow" aria-hidden="true" />
      </div>`)
      .replace('<span className="pair-arrow" aria-hidden="true" />', '<span className="pair-arrow">\u25bc</span>')
    : read(path);
  // Only the CFD read-response TYPE changes: nullable price + quote metadata.
  // Restore that exact line for this fingerprint of all existing API behavior.
  // Deposit-only contract additions are approved separately. Restore their
  // exact text here so every Futures/Spot API method remains byte-pinned.
  let source = path === 'frontend/src/lib/api.ts' ? normalizeApiTs(read(path)) : normalized;
  if (path === 'src/api/routes/futures.ts') {
    // #630 deliberately supplies authoritative prices only to the existing
    // wallet-transfer admission. Require that exact wiring once, then retain
    // the ORIGINAL fingerprint of every other Futures/Spot route byte.
    const guardedTransfer = `await transferWalletBalance(prisma, userId, asset, transferAmount, direction, {
        getTicker: async pair => {
          const price = await markPriceService.getIndexPrice(pair);
          return price ? { lastPrice: price.toFixed() } : null;
        },
      });`;
    expect(source.split(guardedTransfer)).toHaveLength(2);
    source = source.replace(guardedTransfer, 'await transferWalletBalance(prisma, userId, asset, transferAmount, direction);');
  }
  expect(hash(source)).toBe(expected);
});

function mount(overrides: Record<string, any> = {}, countdown = false, doc?: any) {
  let cursor = 0;
  const hooks: any[] = [], effects: (() => void)[] = [];
  // The 24h reference figures moved from this component's own
  // getExternalTicker call to the shared market-data store; the FIXTURE
  // VALUES ARE IDENTICAL, so every rendered-output assertion below still
  // asserts exactly what it did before.
  // `__ticker` lets a case vary the quote without touching any other
  // fixture; every existing assertion still runs against the values above.
  const referenceTicker = {
    lastPrice: '72345.67', changePercent24h: '2.34', high24h: '73000', low24h: '70000',
    volume24h: '123456', quoteVolume24h: '987654321',
    ...(overrides.__ticker ?? {}),
  };
  // Tracked EXTERNAL derivatives statistics — the header's two
  // market-reference figures. `getFuturesOpenInterest` is deliberately
  // absent: this component no longer reads VOLTEX's own open interest,
  // because the cell asks about the market, not this venue's book.
  const marketStats = {
    available: true, source: 'binance', fetchedAt: 0, stale: false,
    value: {
      baseAsset: 'BTC',
      turnover24hUsd: 987654321, turnoverVenues: ['binance', 'okx'],
      openInterestBase: 1.23456789, openInterestUsd: null,
      openInterestBaseVenues: ['binance'], openInterestUsdVenues: [],
    },
  };
  const api = {
    getFuturesConfig: jest.fn(async () => ({ fundingIntervalHours: 8, fundingCashflow: { version: 'VOLTEX_FIXED_V2', long: '-0.0001', short: '0.0004' } })),
    getFuturesMarkPrice: jest.fn(async () => ({ markPrice: '72340.12', indexPrice: '71999.88' })),
    getFuturesFundingRate: jest.fn(async () => ({ history: [{ rate: '0.00003' }] })),
    getFuturesMarketStats: jest.fn(async () => marketStats),
    ...overrides,
  };

  /**
   * The header reads `/futures/config` through the one shared store now
   * rather than its own mount effect (see lib/futuresConfigStore). The stub
   * resolves the SAME `getFuturesConfig` this harness already defines — and
   * still honours an override — so the funding interval driving the
   * countdown below is exactly the one this test supplies.
   */
  let sharedFuturesConfig: any = null;
  void Promise.resolve(api.getFuturesConfig()).then((c: any) => { sharedFuturesConfig = c; }).catch(() => {});
  const futuresConfigModule = {
    useFuturesConfig: () => ({
      config: sharedFuturesConfig,
      loading: sharedFuturesConfig === null,
      failed: false,
      loaded: sharedFuturesConfig !== null,
    }),
  };
  const react = { ...req('react'), memo: (fn: any) => fn,
    useState(initial: any) {
      const i = cursor++;
      if (!(i in hooks)) hooks[i] = typeof initial === 'function' ? initial() : initial;
      return [hooks[i], (value: any) => { hooks[i] = typeof value === 'function' ? value(hooks[i]) : value; }];
    },
    useEffect(fn: any, deps: any[]) {
      const i = cursor++, previous = hooks[i];
      if (!previous || deps.some((v, n) => !Object.is(v, previous.deps[n]))) {
        hooks[i] = { deps };
        effects.push(() => { previous?.cleanup?.(); hooks[i].cleanup = fn(); });
      }
    },
  };
  const output: any = {};
  const readModules = browserReadModules(react, api, doc);
  const compiled = ts.transpileModule(source + '\nexport { NextFundingCountdown };', {
    compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  new Function('require', 'exports', compiled)((name: string) => {
    if (name === './FuturesTurnover') {
      const child: any = {};
      const childCode = ts.transpileModule(readFileSync(resolve(root, 'frontend/src/components/FuturesTurnover.tsx'), 'utf8'), { compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
      new Function('require','exports','window',childCode)((dependency: string) => {
        if (dependency === 'react') return react;
        if (dependency === '../lib/browserActivity') return readModules.activity;
        if (dependency.endsWith('/useLiveMarket')) return { useLiveMarket: () => ({status:'disabled',rows:new Map(),revision:0}) };
        if (dependency.endsWith('/terminalPresentation')) return require('../terminalPresentation');
        if (dependency.endsWith('/formatNumber')) return numbers;
        return req(dependency);
      }, child, {setInterval,clearInterval});
      return child;
    }
    // The instrument artwork. Stubbed rather than evaluated: it resolves a
    // remote icon URL and falls back to a letter avatar, none of which this
    // suite is about — but it must render SOMETHING, so the header's cell
    // order and text assertions still see the real child count.
    if (name === './CryptoIcon') return { CryptoIcon: ({ symbol }: { symbol: string }) => react.createElement('img', { alt: symbol }) };
    if (name === 'react') return react;
    if (name === '../lib/browserActivity') return readModules.activity;
    if (name === '../lib/api') return { api };
    if (name === '../lib/useFuturesMark') return readModules.mark;
    if (name === '../lib/visibleRead') return readModules.visible;
    if (name === '../lib/futuresConfigStore') return futuresConfigModule;
    if (name === '../lib/futuresReference') return futuresReference;
    if (name === '../lib/useFuturesReference') return { useFuturesReference: () => new Map(overrides.__noTicker ? [] : [
      ['BTC/USDT', overrides.__referenceRow ?? Object.fromEntries(Object.entries(referenceTicker).map(([key, value]) => [key, key === 'pair' ? value : Number(value)]))],
    ]) };
    if (name === '../lib/useMarketData') {
      return {
        useMarketTicker: (_pair: string) => ({
          ticker: overrides.__noTicker ? null : referenceTicker,
          loading: false, error: false, stale: false,
        }),
      };
    }
    if (name === '../lib/i18n') return { useLanguage: () => ({ t: (key: string) => key }) };
    // Display metadata for the asset caption under the pair. `overrides`
    // can name the asset so a test can assert the caption; the default is
    // "the catalogue does not know this symbol", which is the state the
    // caption must survive by rendering nothing rather than a guess.
    if (name === '../lib/assetMetadataStore') return {
      useAssetMetadata: (symbols: string[]) => overrides.__assetName
        ? Object.fromEntries(symbols.map(s => [s.toUpperCase(),
          { id: `cg:${s.toLowerCase()}`, name: overrides.__assetName, logoUrl: null }]))
        : {},
    };
    if (name === '../lib/formatNumber') return numbers;
    if (name === '../lib/priceChange') return changes;
    if (name === '../lib/terminalPresentation') return require('../terminalPresentation');
    if (name === '../lib/contractDetails') return require('../contractDetails');
    return req(name);
  }, output);
  return { api, render(props: any = { symbol: 'BTC/USDT' }) {
    cursor = 0;
    const tree = output[countdown ? 'NextFundingCountdown' : 'FuturesTickerBar'](props);
    effects.splice(0).forEach(fn => fn());
    return tree;
  } };
}
function nodes(tree: any): any[] {
  if (Array.isArray(tree)) return tree.flatMap(nodes);
  return tree && typeof tree === 'object' ? [tree, ...nodes(tree.props?.children)] : [];
}
function text(tree: any): string {
  if (Array.isArray(tree)) return tree.map(text).join('');
  if (tree == null || typeof tree === 'boolean') return '';
  if (tree.type?.name === 'FuturesTurnover') return text(tree.type(tree.props));
  return typeof tree === 'object' ? text(tree.props?.children) : String(tree);
}
const flush = async () => { await Promise.resolve(); await Promise.resolve(); };
beforeEach(() => { jest.useFakeTimers(); jest.setSystemTime(new Date('2026-09-08T03:22:43Z')); });
afterEach(() => { jest.clearAllTimers(); jest.useRealTimers(); });

test('tiny price formatting keeps nonzero digits and existing zero, precision and magnitude tiers', () => {
  for (const [value, expected] of [
    [0.0000001, '0.0000001'], [0.00000011, '0.00000011'], [0.00000009, '0.00000009'],
    [-0.0000001, '-0.0000001'], [0.000000123456789, '0.000000123457'],
    [0, '0'], [-0, '-0'], [0.000001, '0.000001'], [0.046193, '0.046193'],
    [5.7391, '5.7391'], [97.96, '97.96'], [76714.6, '76,714.60'],
  ] as const) expect(numbers.formatPrice(value)).toBe(expected);
  for (const value of [1e-12, 1e-24, Number.MIN_VALUE]) {
    const displayed = numbers.formatPrice(value);
    expect(displayed).toMatch(/^0\.0*[1-9]\d*$/);
    expect(Number(displayed)).toBeGreaterThan(0);
  }
  for (const value of [NaN, Infinity, -Infinity]) expect(numbers.formatPrice(value)).toBe('—');
  expect(numbers.formatAmount(0.0000001, 8)).toBe('0.00000010');
});

test.each([false, true])('tiny last, mark, high and low prices survive the actual header render (archive=%s)', async archive => {
  const component = mount({
    __ticker: { lastPrice: '0.0000001', high24h: '0.00000011', low24h: '0.00000009' },
    getFuturesMarkPrice: jest.fn(async () => ({ markPrice: '0.0000001', indexPrice: '0.0000001' })),
  });
  const props = { symbol: 'BTC/USDT', archive };
  component.render(props); await flush();
  const tree = component.render(props);
  const last = nodes(tree).find(node => node.props['aria-label'] === 'trade.lastPrice');
  const mark = nodes(tree).find(node => node.props['aria-label'] === 'futures.markPrice');
  expect(text(last).replace(/[↑↓]/g, '').trim()).toBe('0.0000001');
  expect(text(mark)).toBe('0.0000001');
  expect(text(tree)).toContain('futures.headerHigh24h0.00000011');
  expect(text(tree)).toContain('futures.headerLow24h0.00000009');
});

test('visible metrics follow price, market, derivatives order, with the mark as the only secondary price', async () => {
  // ONE SECONDARY REFERENCE PRICE, and this test changed to say so.
  //
  // It previously required the index beside the mark, on the reasoning that
  // a mark quoted without the index it is anchored to cannot be judged. In
  // practice the two agree to within a few ticks, so on the face of the
  // terminal they read as the same number printed twice — noise in the row
  // a trader scans most often. The mark is what a position is actually
  // marked against, so the mark is the figure that keeps the slot.
  //
  // PRESENTATION ONLY. `indexPrice` is still fetched and still held in the
  // component's state; /futures/mark-price returns both and MarkPriceService
  // still computes both. The byte-for-byte source guard over this file's
  // reads (see the derivatives-reads test above) is unchanged and still
  // passes, which is what proves the data path was not touched.
  //
  // Everything else this test guards is unchanged: seven cells, no venue is
  // named, base volume is still not shown, an unknown figure is still a
  // dash, and the funding countdown still carries its interval.
  const component = mount(); component.render(); await flush();
  const tree = component.render();
  const blocks = nodes(tree).filter(n => n.props.className?.split(' ').includes('ticker-item'));
  expect(blocks).toHaveLength(7);
  // Last price, then the mark as the NUMBER ALONE. The owner's terminal
  // pack drops the "Маркировочная цена:" prefix from the face of the
  // header: the figure directly under the last price is the mark, and the
  // label only repeated what its position says.
  expect(text(blocks[0])).toBe('72,345.6772,340.12');
  // Dropped from the VISIBLE text only. It still carries its label for
  // assistive tech and on hover, so the figure is not anonymous.
  const markCell = nodes(blocks[0]).find(n => n.props.className === 'futures-secondary-price');
  expect(markCell).toBeDefined();
  expect(nodes(markCell).find(n => n.props['aria-label'])?.props['aria-label']).toBe('futures.markPrice');
  expect(blocks.slice(1).map(b => text(nodes(b).find(n => n.props.className === 'label')))).toEqual([
    'futures.headerChange24h', 'futures.headerHigh24h', 'futures.headerLow24h',
    // The two market-reference cells name the unit they actually show —
    // the contract's quote currency for turnover — and nothing else. No
    // upstream venue is named anywhere in this header.
    'futures.headerTurnover24h (USDT)', 'futures.openInterest (BTC)', 'futures.headerFunding',
  ]);
  // AND THE INDEX IS NOT ANYWHERE IN THE HEADER — a stronger statement
  // than the one it replaces, because it forbids the figure coming back in
  // any cell rather than only describing where it used to sit.
  expect(nodes(tree).find(n => n.props['data-metric'] === 'index')).toBeUndefined();
  expect(text(tree)).not.toContain('71,999.88');
  expect(text(tree)).not.toContain('futures.indexPrice');
  // Base volume still does not render, and no upstream venue is named.
  expect(text(tree)).not.toMatch(/volume24h|123,456/);
  expect(text(tree)).toContain('987.65M');
  // VOLTEX's fixed rates by side, from /futures/config — the rates positions settle at.
  expect(text(blocks[6])).toContain('futures.long \u22120.01% · futures.short +0.04% / ');
  expect(nodes(blocks[6]).find(n => typeof n.type === 'function')?.props.intervalHours).toBe(8);
});
const oiStats = (value: Record<string, unknown>) =>
  jest.fn(async () => ({ available: true, source: 'binance', fetchedAt: 0, stale: false,
    value: { baseAsset: 'ETH', turnover24hUsd: null, turnoverVenues: [], ...value } }));

// The figure is whatever the market published, rendered in the unit it
// was published in — a real 0 stays 0, a tiny real size is not rounded
// away, and a notional is never printed under a base-currency label.
//
// Every expectation below is the COMPLETE text of the cell, so a venue
// name reappearing anywhere in it would fail these outright.
test.each([
  [{ openInterestBase: 0, openInterestUsd: 999999, openInterestBaseVenues: ['binance'], openInterestUsdVenues: ['binance'] },
    'futures.openInterest (ETH)0'],
  [{ openInterestBase: 1.23456789, openInterestUsd: 999999, openInterestBaseVenues: ['binance', 'okx'], openInterestUsdVenues: ['binance'] },
    'futures.openInterest (ETH)1.23456789'],
  [{ openInterestBase: 0.000000001, openInterestUsd: null, openInterestBaseVenues: ['okx'], openInterestUsdVenues: [] },
    'futures.openInterest (ETH)0.000000001'],
  // No venue reported base units — the cell falls back to the notional
  // AND relabels to the quote currency, so the unit on screen is the unit
  // of the number.
  [{ openInterestBase: null, openInterestUsd: 4_200_000_000, openInterestBaseVenues: [], openInterestUsdVenues: ['okx'] },
    'futures.openInterest (USDT)4.2B'],
])('open interest renders the market figure %#, in its own unit and with no venue named', async (value, expected) => {
  const component = mount({ getFuturesMarketStats: oiStats(value) });
  component.render({ symbol: 'ETH/USDT' }); await flush();
  const tree = component.render({ symbol: 'ETH/USDT' });
  const block = nodes(tree).find(n => n.props.className === 'ticker-item' && text(n).startsWith('futures.openInterest'));
  expect(text(block)).toBe(expected);
  expect(component.api.getFuturesMarketStats).toHaveBeenCalledWith('ETH');
});

test('unavailable data stays unavailable rather than becoming fake zero', async () => {
  const component = mount({
    getFuturesMarketStats: async () => ({ available: false, reason: 'provider_unavailable' }),
    // A config without funding rates (an older backend): the cell shows a dash, never a guess.
    getFuturesConfig: async () => ({ fundingIntervalHours: 8 }),
  });
  component.render(); await flush();
  const tree = component.render();
  expect(text(tree)).toContain('futures.openInterest (USDT)—');
  expect(text(tree)).toContain('futures.headerTurnover24h (USDT)—');
  expect(text(tree)).toContain('futures.headerFunding— / ');
});

// Production: the server's cross-venue turnover is Binance's alone, and
// Binance Futures refuses the backend's US region, so that aggregate never
// arrives and the cell used to sit on «—». The header's OWN Bybit reference
// row — the one its 24h high and low already come from — names it instead.
// No request is added, and no venue is named.
const bybitRow = (patch: Record<string, unknown> = {}) => ({
  id: 'linear_perpetual:BTCUSDT', pair: 'BTC/USDT', symbol: 'BTC/USDT', providerSymbol: 'BTCUSDT', provider: 'bybit',
  marketType: 'linear_perpetual', volumeAsset: 'BTC', turnoverAsset: 'USDT', baseAsset: 'BTC', quoteAsset: 'USDT', settleAsset: 'USDT',
  lastPrice: 83514.9, bidPrice: null, askPrice: null, high24h: 85937.4, low24h: 82800, volume24h: 98765.4, quoteVolume24h: 8_234_567_890.12,
  changePercent24h: -2.81, indexPrice: null, markPrice: null, fundingRate: null, fundingIntervalMinutes: null, openInterest: null,
  openInterestValue: null, providerEventAt: null, sequence: null, receivedAt: Date.now(), fetchedAt: Date.now(), stale: false, ...patch,
});
test.each([
  ['unavailable', async () => ({ available: false, reason: 'provider_unavailable' })],
  ['available without turnover', async () => ({ available: true, source: 'okx', fetchedAt: 0, stale: true,
    value: { baseAsset: 'BTC', turnover24hUsd: null, turnoverVenues: [], openInterestBase: 126305.2302, openInterestUsd: null, openInterestBaseVenues: ['okx'], openInterestUsdVenues: [] } })],
])('with the server turnover %s, the cell shows the header\'s own Bybit perpetual turnover', async (_case, stats) => {
  const component = mount({ getFuturesMarketStats: stats, __referenceRow: bybitRow() });
  component.render(); await flush();
  const tree = component.render();
  expect(text(tree)).toContain('futures.headerTurnover24h (USDT)8.23B');
  expect(text(tree)).not.toMatch(/binance|okx|bybit/i);
});
test('a stale or foreign reference row never fills the turnover', async () => {
  for (const patch of [{ stale: true }, { provider: 'okx' }, { receivedAt: Date.now() - 600_001 }, { quoteVolume24h: null }]) {
    const component = mount({ getFuturesMarketStats: async () => ({ available: false, reason: 'provider_unavailable' }), __referenceRow: bybitRow(patch) });
    component.render(); await flush();
    expect(text(component.render())).toContain('futures.headerTurnover24h (USDT)—');
  }
});
test('a fresh cross-venue turnover still wins over the reference row', async () => {
  const component = mount({ __referenceRow: bybitRow() });
  component.render(); await flush();
  expect(text(component.render())).toContain('futures.headerTurnover24h (USDT)987.65M');
});

test('the header names no upstream venue, in any state', async () => {
  for (const overrides of [
    {},
    { getFuturesMarketStats: async () => ({ available: false, reason: 'provider_unavailable' }) },
    { getFuturesMarketStats: async () => { throw new Error('offline'); } },
  ]) {
    const component = mount(overrides);
    component.render(); await flush();
    expect(text(component.render())).not.toMatch(/binance|okx|kraken|coingecko|marketSource/i);
  }
});

test('a provider read that throws leaves the cells empty, never zeroed', async () => {
  const component = mount({ getFuturesMarketStats: async () => { throw new Error('offline'); } });
  component.render(); await flush();
  const tree = component.render();
  expect(text(tree)).toContain('futures.openInterest (USDT)—');
  expect(text(tree)).toContain('futures.headerTurnover24h (USDT)—');
});
test('countdown uses actual clock, ticks and rolls over at the existing UTC boundary', () => {
  const component = mount({}, true);
  expect(text(component.render({ intervalHours: 8 }))).toBe('04:37:17');
  jest.advanceTimersByTime(1000);
  expect(text(component.render({ intervalHours: 8 }))).toBe('04:37:16');
  jest.setSystemTime(new Date('2026-09-08T07:59:59Z'));
  jest.advanceTimersByTime(1000);
  expect(text(component.render({ intervalHours: 8 }))).toBe('08:00:00');
});
test('countdown stops its timer while hidden and resumes from the current clock once', () => {
  const doc = Object.assign(new EventTarget(), { hidden: false });
  const component = mount({}, true, doc);
  expect(text(component.render({ intervalHours: 8 }))).toBe('04:37:17');
  doc.hidden = true; doc.dispatchEvent(new Event('visibilitychange'));
  expect(jest.getTimerCount()).toBe(0);
  jest.advanceTimersByTime(60_000);
  expect(text(component.render({ intervalHours: 8 }))).toBe('04:37:17');
  doc.hidden = false; doc.dispatchEvent(new Event('visibilitychange'));
  expect(text(component.render({ intervalHours: 8 }))).toBe('04:36:17');
  expect(jest.getTimerCount()).toBe(1);
  doc.dispatchEvent(new Event('visibilitychange'));
  expect(jest.getTimerCount()).toBe(1);
});
test.each([null, 0, -1])('invalid funding interval %s has no invented countdown', intervalHours => {
  expect(text(mount({}, true).render({ intervalHours }))).toBe('—');
});
test('symbol selector keyboard behavior is preserved', () => {
  const onSelectSymbol = jest.fn(), preventDefault = jest.fn();
  const tree = mount().render({ symbol: 'BTC/USDT', onSelectSymbol });
  const selector = nodes(tree).find(n => n.props.className === 'pair-selector');
  selector.props.onKeyDown({ key: 'Enter', preventDefault });
  expect(onSelectSymbol).toHaveBeenCalledTimes(1);
  expect(preventDefault).toHaveBeenCalledTimes(1);
});
test('professional RU terminology is additive and does not reuse Spot volume labels', () => {
  // Russian is the eager locale and lives in its own file now.
  const dictionary = readLocale('ru');
  // «Ставка финансирования», not «Ставка / Отсчет до финансирования»: the
  // owner asked for the shorter label, and the countdown it used to name is
  // still rendered beside the rate — the slash was naming a second figure
  // the row already shows. What this guard exists to protect is that the
  // Futures header has its OWN derivatives terminology and does not fall
  // back on Spot's volume wording, which is unchanged.
  for (const label of ['Изменение за 24ч', 'Макс. за 24ч', 'Мин. за 24ч', 'Оборот за 24ч', 'Ставка финансирования', 'Маркировочная цена']) {
    expect(dictionary).toContain(label);
  }
  expect(source).not.toContain("t('trade.volume24h')");
});

/**
 * The 24h change cell shows the move in QUOTE currency AND the percent, as
 * the owner's terminal pack asks: `+387.10 (+0.87%)`, `-387.10 (-0.87%)`.
 *
 * The absolute figure is DERIVED, because the feed publishes a last price
 * and a percent but no previous close. The recovery is exact algebra —
 * `last * p / (100 + p)` — so it agrees with the percent printed beside it
 * by construction rather than by a second, independently fetched number
 * that could disagree with it.
 */
describe('24h change shows the quote move beside the percent', () => {
  // Found by what the cell IS rather than by where it sits: the strip
  // gained an index cell ahead of this one, and a test that knows the
  // change figure by its ordinal breaks every time a metric is added
  // without telling anyone anything true about the change figure.
  const changeCell = (tree: any) => nodes(tree)
    .filter(n => n.props.className?.split(' ').includes('ticker-item'))
    .map(cell => nodes(cell).find(n => n.props.className?.includes('change')))
    .find(Boolean);
  const changeText = (ticker?: Record<string, string>) => {
    const component = mount(ticker ? { __ticker: ticker } : {});
    return text(changeCell(component.render()));
  };

  it('prints the gain in quote currency and the percent, both signed', () => {
    // 72,345.67 at +2.34% opened at 72,345.67 / 1.0234, so the move is
    // 72,345.67 * 2.34 / 102.34 = 1,654.18 — not a rounded invention.
    expect(changeText()).toBe('+1,654.18 (+2.34%)');
  });

  it('prints a fall with one minus on each figure, never a bare percent', () => {
    expect(changeText({ lastPrice: '70000', changePercent24h: '-1.5' })).toBe('-1,065.99 (-1.50%)');
  });

  it('still prints the percent when the absolute move cannot be computed', () => {
    // A -100% move means the open was zero: the division is undefined, so
    // the quote figure is dropped rather than guessed, and the percent —
    // which IS published — still renders.
    expect(changeText({ lastPrice: '0', changePercent24h: '-100' })).toBe('(-100.00%)');
  });

  it('reports no change at all rather than a zero when there is no quote', () => {
    const component = mount({ __noTicker: true });
    expect(text(changeCell(component.render()))).toBe('—');
  });
});

/**
 * THE TOP-LEFT INSTRUMENT CLUSTER.
 *
 * The owner's reference builds this corner as one block: list button, a
 * large asset mark, and a two-line identity. Geometry is proven in a real
 * browser by `scripts/qa-futures-topbar-cluster.cjs`, which measures the
 * mark, the gaps inside the cluster against the gap to the first statistic,
 * and every part's optical centre. What is pinned HERE is the structure
 * those measurements depend on, and the honesty of the caption.
 */
describe('the instrument cluster is one node, and its caption is real', () => {
  it('holds the list button, the mark and the identity inside one container', () => {
    const body = source.slice(source.indexOf('  return ('));
    expect(body).toContain('className="pair-cluster"');
    // Order inside the cluster, as the reference has it.
    const cluster = body.slice(body.indexOf('className="pair-cluster"'));
    expect(cluster.indexOf('className="pair-markets-btn"'))
      .toBeLessThan(cluster.indexOf('className="pair-selector"'));
    expect(cluster.indexOf('className="pair-selector"'))
      .toBeLessThan(cluster.indexOf('<CryptoIcon'));
    expect(cluster.indexOf('<CryptoIcon'))
      .toBeLessThan(cluster.indexOf('className="pair-identity"'));
  });

  it('gives the mark the larger size the reference asks for', () => {
    expect(source).toContain('<CryptoIcon symbol={baseAsset} size={archive ? 24 : 28} />');
    expect(source).not.toContain('size={20}');
  });

  it('stacks the pair over the asset name, in that order', () => {
    const identity = source.slice(source.indexOf('className="pair-identity"'),
      source.indexOf('className="pair-arrow"'));
    expect(identity.indexOf('className="pair-name"')).toBeGreaterThan(-1);
    expect(identity.indexOf('className="pair-name"'))
      .toBeLessThan(identity.indexOf('className="pair-asset"'));
    expect(identity).toContain('{symbol}');
    // The caption is the asset's name alone, in every design — the pair is
    // not repeated under itself (owner, 2026-09-24).
    expect(identity).toContain('<span className="pair-asset">{assetName}</span>');
    expect(identity).not.toContain('quoteAsset');
  });

  it('never invents a name: an unknown asset renders an empty caption', () => {
    // No fallback string, no base ticker standing in for a name, no dash
    // pretending to be one. `?? null` and nothing else.
    expect(source).toContain("?.name ?? null");
    expect(source).not.toMatch(/assetName\s*(\|\||\?\?)\s*['"`]/);
    // Unknown by default in this fixture, so this is the real render.
    const unknown = mount().render();
    const text = JSON.stringify(unknown);
    expect(text).toContain('pair-asset');
    expect(text).not.toContain('Bitcoin');
  });

  it('prints the catalogue name when the catalogue has one', () => {
    const named = mount({ __assetName: 'Bitcoin' }).render();
    expect(JSON.stringify(named)).toContain('Bitcoin');
  });

  it('prints the name alone on the archive design too, without the quote asset', () => {
    const caption = (tree: any) => nodes(tree).find(n => n.props?.className === 'pair-asset')?.props.children;
    expect(caption(mount({ __assetName: 'Bitcoin' }).render({ symbol: 'BTC/USDT', archive: true }))).toBe('Bitcoin');
    // Unknown to the catalogue: nothing, not «BTC USDT» standing in for a name.
    expect(caption(mount().render({ symbol: 'BTC/USDT', archive: true }))).toBeNull();
  });
});

// Reviewer request on PR #530: the KYC normalisation removes exactly the four
// approved blocks, once each, and nothing else — a change to any protected read
// or to the transport still trips the original pin.
test('api.ts review-only withdrawal additions are exact; review and payable changes still break the pin', () => {
  const PIN = 'e163d3511b852f72b394b175f030578be1c16ef6eea412cf43b0de36048930ce';
  const api = read('frontend/src/lib/api.ts');
  expect(WITHDRAWAL_REVIEW_API_ADDITIONS).toHaveLength(2);
  for (const block of WITHDRAWAL_REVIEW_API_ADDITIONS) expect(api.split(block).length - 1).toBe(1);
  expect(hash(normalizeApiTs(api))).toBe(PIN);
  // Exact matching must refuse edits, duplicated additions and changes to the
  // ordinary payable withdrawal endpoint; never normalize a route by regex.
  const review = WITHDRAWAL_REVIEW_API_ADDITIONS[0];
  for (const [from, to] of [
    ['/withdrawals/review-request', '/withdrawals/review-request-x'],
    ['/admin/withdrawals/review-requests', '/admin/withdrawals/review-requests-x'],
    ['balanceHeld: false', 'balanceHeld: true'],
    ['payable: false', 'payable: true'],
    ["method: 'POST'", "method: 'GET'"],
    ['body: JSON.stringify(params)', 'body: JSON.stringify({})'],
  ]) {
    expect(review).toContain(from);
    expect(hash(normalizeApiTs(api.replace(review, review.replace(from, to))))).not.toBe(PIN);
  }
  expect(hash(normalizeApiTs(api.replace(review, review + review)))).not.toBe(PIN);
  const field = WITHDRAWAL_REVIEW_API_ADDITIONS[1];
  expect(hash(normalizeApiTs(api.replace(field, field.replace('available: string', 'available: number'))))).not.toBe(PIN);
  expect(api).toContain("'/withdrawals',");
  expect(hash(normalizeApiTs(api.replace("'/withdrawals',", "'/withdrawals-x',")))).not.toBe(PIN);
});

test('api.ts KYC additions are stripped exactly once; any other change still breaks the pin', () => {
  const PIN = 'e163d3511b852f72b394b175f030578be1c16ef6eea412cf43b0de36048930ce'; // re-taken for funding V2, see the api.ts pin above
  const api = read('frontend/src/lib/api.ts');
  expect(KYC_MATERIALS_API_ADDITIONS).toHaveLength(4);
  for (const block of KYC_MATERIALS_API_ADDITIONS) expect(api.split(block).length - 1).toBe(1);
  expect(hash(normalizeApiTs(api))).toBe(PIN);
  // Without the KYC strip the file no longer matches: the strip is doing real work.
  expect(hash(normalizeApiTs(api.replace(KYC_MATERIALS_API_ADDITIONS[3], KYC_MATERIALS_API_ADDITIONS[3] + '\n')))).not.toBe(PIN);
  for (const [from, to] of [
    ['/futures/mark-price/', '/futures/mark-price-x/'],
    ['/futures/open-interest/', '/futures/open-interest-x/'],
    ['/futures/funding-rate/', '/futures/funding-rate-x/'],
    ['Authorization', 'X-Authorization'],
  ]) {
    expect({ from, found: api.includes(from) }).toEqual({ from, found: true });
    expect({ from, same: hash(normalizeApiTs(api.replace(from, to))) === PIN }).toEqual({ from, same: false });
  }
});

// The review feature changes api.ts additively. It must not hide modifications
// to the existing payout call, transport, or Futures/Spot methods.
test('api.ts withdrawal review additions are exact, unique and preserve the original financial pin', () => {
  const PIN = 'e163d3511b852f72b394b175f030578be1c16ef6eea412cf43b0de36048930ce';
  const api = read('frontend/src/lib/api.ts');
  const [methods, assets] = WITHDRAWAL_REVIEW_API_ADDITIONS;
  for (const block of WITHDRAWAL_REVIEW_API_ADDITIONS) expect(api.split(block).length - 1).toBe(1);
  expect(hash(normalizeApiTs(api))).toBe(PIN);
  // Both checked-in spellings restore the same bytes; no blanket whitespace strip.
  const unspaced = api.replace(`  ${methods}`, methods);
  expect(hash(normalizeApiTs(unspaced))).toBe(PIN);
  expect(hash(normalizeApiTs(unspaced.replace(methods, `  ${methods}`)))).toBe(PIN);
  for (const [block, mutation] of [
    [methods, methods.replace('/withdrawals/review-request', '/withdrawals/review-request-unsafe')],
    [methods, methods.replace('payable: false', 'payable: true')],
    [methods, methods + methods],
    [assets, assets.replace('available: string', 'available: number')],
    [assets, assets + assets],
  ]) {
    const changed = api.replace(block, mutation);
    expect(changed).not.toBe(api);
    expect(stripWithdrawalReviewApi(changed)).toBe(changed);
    expect(hash(normalizeApiTs(changed))).not.toBe(PIN);
  }
  const changedPayout = api.replace("'/withdrawals',", "'/withdrawals-unsafe',");
  expect(changedPayout).not.toBe(api);
  expect(hash(normalizeApiTs(changedPayout))).not.toBe(PIN);
});
