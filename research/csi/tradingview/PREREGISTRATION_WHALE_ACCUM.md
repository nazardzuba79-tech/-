# План: кілька великих гаманців тижнями регулярно набирають альткоїн → чи росте він потім (записано до розрахунків)

Дата: 04.12.2026. На момент запису ніхто не рахував за цими правилами жодного балансу кита, сигналу, події, ціни
входу чи прибутковості. До запису дивились лише на `analysis/whale_accum/DATA_NOTES.md`, файли в
`exports/big/whale_accum/` і зробили перевірку цілісності даних (кількість монет, переказів, порядок рядків, дублікати,
пропуски, звідки береться ціна, і скільки адрес узагалі колись тримали ≥ 0,1% монети — без цін і без того, що було
з ціною потім; розділ 1.2). Стиль, статистика і правила відтворення взято з `PREREGISTRATION_ALT_BASE.md` і
`PREREGISTRATION_WYCKOFF.md`; попередні результати, на які спирається план: `RESULTS_COMBINATIONS_UA.md` частина А
(одиночні великі надходження до 2 маркетмейкерів: 48 подій, на відкладеній частині −5,4% до BTC за 7 днів) і
`RESULTS_ALT_BASE_UA.md` (біржові замінники «великих угод» на дні: 0 з 32 пройшло).
Після запису план перевірив рецензент: він порахував лише **кількість** випадків набору китами (без прибутковостей і
без цін після сигналу) і за цим виправив план — див. останній розділ.

## Навіщо

Ваше уточнення: «не кит купив, а кити, в множені, мені не цікаво одна покупка на 50 000 тис доларів, а регулярний
набір позицій, на більші суми, а можливо навіть не один кит закуплявся, а декілька».

Що вже перевіряли і чому це не те саме:
- **Раніше:** одна велика покупка (надходження) до одного з двох відомих маркетмейкерів (Galaxy, Jump) → що далі з
  монетою. Відповідь: нічого хорошого (частіше падала до BTC). Це **одна** покупка **одного** гаманця.
- **Раніше:** «великі угоди» на біржі (середній розмір угоди, обсяги) на дні. Відповідь: не допомагає. Це біржові
  числа, а не гаманці.
- **Тепер (ще не перевіряли ніколи):** у блокчейні Ethereum видно **кожен** переказ токена. Тож можна побачити, коли
  **кілька різних великих гаманців** (не біржі, не пули, не команда проєкту) **тижнями**, у **різні дні**, купують
  ту саму монету на **великі суми** (від 100 тисяч доларів на гаманець і більше). Питання: чи після такого набору монета
  частіше росте, ніж (а) та сама монета в інші місяці, (б) схожі за ліквідністю монети в ті самі тижні, (в) якщо
  «сигнал» поставити у випадкові дні.

**Головна пастка.** Заднім числом завжди можна знайти монету, яку кити набирали і яка потім виросла. Але кити так само
набирають монети, які потім падають (маркетмейкер бере запас, щоб продавати; фонд отримує розблоковані токени; біржа
переносить монети на новий гаманець). Тому тест рахує **всі** випадки набору, разом із монетами, які потім зняли з
торгів, і порівнює з контрольними днями.

## Коротко

- **Монети:** 105 альткоїнів, які торгувались на Binance (спот або ф'ючерс, разом зі знятими — їх 39) і живуть на
  Ethereum як ERC-20; для кожного є **всі** перекази 2022-01-01 … 2026-11-30 (46,7 млн переказів). Більшість — малої
  ліквідності (43 монети з найменш ліквідної чверті Binance, 10 — з найліквіднішої).
- **Хто «кит»:** звичайний гаманець (не контракт), який **не** є біржею, депозитною адресою біржі, пулом DEX, адресою
  спалення, гаманцем команди/вестингу (отримувачем нових монет), маркетмейкером чи скарбницею, і тримає **≥ 0,25%** усіх
  монет або **≥ 250 000 $**.
- **«Регулярний набір» одним китом** за останні 30 або 60 днів:
  - баланс виріс на **≥ 0,1% монет і ≥ 100 000 $** (варіант «S») або на **≥ 0,25% і ≥ 250 000 $** (варіант «L»);
  - монети **куплені**, а не подаровані: прийшли з біржі, пулу DEX або іншого «ринкового» вузла, і чиста ринкова покупка
    сама досягає порогу;
  - купував **у різні дні**: щонайменше 4 дні купівлі за 30 днів (6 днів за 60), і жоден день не дав більше половини;
  - гаманці, які пересилали один одному великі суми, рахуються як **один** кит.
- **Сигнал «кити набирають»:** одночасно набирають **≥ 2 або ≥ 3** різних китів, і всі великі власники разом
  (з тими, що продають) за вікно в плюсі щонайменше на половину того,
  що мали набрати ці кити. Додатково: варіант, де ще й біржі втратили монету (монета йде з бірж).
- **Варіантів, які можуть «пройти»: рівно 16** = 2 вікна (30 / 60 днів) × 2 розміри (S / L) × 2 кількості китів
  (2 / 3) × 2 (з умовою «монета йде з бірж» чи без). Поправка на кількість перевірок (BH) — на всі 16. Окремо, лише
  для порівняння: те саме з **одним** китом і з **п'ятьма** китами (по 8 довідкових варіантів). «П'ять китів» прибрано
  з тесту після рецензії: таких випадків майже немає (див. останній розділ).
- **Вхід:** наступного дня на відкритті Binance (спот, якщо є, інакше ф'ючерс). Одна подія на монету на один «епізод»
  набору; наступна подія тієї ж монети — не раніше ніж через 90 днів.
- **Що міряємо:** результат через 30, 90 і 180 днів відносно BTC і в доларах, з комісією 0,30% за вхід і вихід;
  чи виросла монета вдвічі за 180 днів; «смерть» (зняли з торгів або −80%). **Головне мірило — результат відносно BTC
  через 90 днів.**
- **З чим порівнюємо:** (а) та сама монета в інші дні (±2–6 місяців) без сигналу; (б) 5 інших монет із тих самих 105 з
  найближчою ліквідністю в той самий день, без сигналу; (в) «випадковість»: сигнали кожної монети зсуваються по колу на
  випадкову кількість днів, 100 разів.
- **Портфель:** купити на сигнал, тримати 90 днів, до 10 монет по 1/10 рахунку; порівняння з «усі 105 монет порівну»
  і з BTC.
- **Періоди:** частина для відбору і частина для перевірки ділиться датою, яку програма обчислить **лише з дат
  сигналів** (до будь-якої ціни після сигналу): перший день кварталу, до якого назбиралась половина подій, але не
  раніше 01.07.2023 і не пізніше 01.01.2025. Плюс дві випадкові половини монет.
- **Проходить (PASS)** лише варіант, який після поправки BH кращий за монети-ровесники (б), кращий у кожному періоді і
  в кожній половині монет, кращий за ту саму монету в інші дні (а), кращий за 95 зі 100 випадкових зсувів, не тримається
  на 3 монетах, а його портфель кращий за «усі монети порівну» в кожному періоді (на перевірочному періоді — і з
  поправкою на те, що портфель частину часу стоїть у доларі). Повне правило — розділ 10.
- **Після розрахунку** програма видасть список монет, де кити набирають зараз (30.11.2026), з адресами гаманців. Це
  **не порада купувати**.
- Два незалежні виконавці (A і B) пишуть код лише з цього тексту; звіт — лише після збігу результатів. Якщо нічого не
  пройде, так і напишемо, з усіма числами.

## Як це побачити самому (безкоштовно)

| Що | Де | Безкоштовно? |
|---|---|---|
| Хто тримає монету зараз, яка частка в кожного | Etherscan → сторінка токена → вкладка **Holders** (перші 1000 власників, частка у %) | так |
| Які з них біржі | там само: біля адрес бірж Etherscan пише назву (Binance 14, Coinbase 10 …); адреси без назви — невідомі | так (назви є не в усіх) |
| Що робив конкретний гаманець з цією монетою | Etherscan → токен → **Transfers** → фільтр за адресою (`?a=0x…`) — видно кожну покупку, дату, звідки прийшло (біржа, пул Uniswap) | так |
| Чи гаманець — контракт | Etherscan → сторінка адреси: «Contract» або звичайна адреса | так |
| Графік частки китів за часом | Etherscan Holders показує лише «зараз», історії немає. Історію дають Arkham, Nansen і подібні | **платно** (деякі мають обмежений безкоштовний перегляд) |
| Готові панелі | публічні панелі Dune (дивитись безкоштовно, якщо хтось уже зробив під вашу монету) | так |

Тобто «зараз» видно безкоштовно, а «хто й коли набирав протягом тижнів» — лише вручну по переказах або платно.
Програма з цього плану робить саме це «вручну по переказах», для всіх 105 монет і всіх днів.

## Чесні застереження (коротко, простими словами)

1. **Лише Ethereum.** Монети, що живуть на BNB Chain, Solana, Base, Arbitrum тощо, не потрапили. Покупки тієї самої
   монети в інших мережах не видно.
2. **Біржа всередині не видна.** Якщо кит купує на Binance і тримає там — у блокчейні цього немає. Видно лише тих, хто
   виводить на свій гаманець або купує на DEX.
3. **Невідомі біржові гаманці.** Назви є лише в частини бірж. Невідомий біржовий гаманець може виглядати як кит.
   Частково це закрито правилами (адреси з тисячами переказів, «депозитні» адреси, адреси, що великі власники десятків
   монет одночасно), але не повністю.
4. **Набір ≠ віра в ріст.** Маркетмейкер, який бере запас під продаж, фонд, якому розблокували токени, або перекладання
   між своїми гаманцями виглядають як набір. Правила відсіюють частину (монети мають прийти з біржі/DEX, а не від
   команди), але не все.
5. **Мало випадків.** 105 монет, 5 років. Подій «кілька китів одночасно» може бути десятки, а не тисячі. Тоді тест
   чесно скаже «не перевірити».
6. **Баланс до 2022 року невідомий** для 66 старших монет: ми бачимо лише, скільки гаманець набрав після 01.01.2022.
   Тому «тримає ≥ 0,25%» для старих монет рахується обережно (не більше, ніж точно відомо).

---

**Technical sections below are written in English so that two programmers who never talk produce identical outputs.
Where this text is ambiguous, the ambiguity is recorded as a plan error in the results report, not silently resolved.**

Naming: builders **A** and **B**; token halves **K1**, **K2**; periods **R** (research) and **H** (holdout); the token
universe is **T**; a test variant is **v** (0–15) and a reference variant is **ρ** (0–15).

All paths are relative to `research/csi/tradingview/`. Node v24, plain Node, no npm packages, no Python. No ATAS tools,
no trading, order or authenticated endpoints, no API keys. Network is used **only** in stage 0b (section 2.4: public,
keyless Ethereum JSON-RPC `eth_getCode`); everything else reads local files. Nothing here places orders. `whales/*`,
`paper_*`, `src/`, `frontend/`, `prisma/` are not read or written.

## 1. Data (read-only)

| Item | File | Content |
|---|---|---|
| Universe | `exports/big/whale_accum/universe.json` | `tokens[]`: `base, spot{symbol,…}, perp[]{symbol,mult,…}, delisted, contract, chain_check{decimals,totalSupplyRaw}, liqQuartile, …` |
| Coverage | `exports/big/whale_accum/coverage.json` | `tokens[]`: `base, contract, status, rows, file, …`; `window` |
| Logs | `exports/big/whale_accum/logs/<BASE>__<contract>.csv.gz` | header `block,ts,logIndex,tx,from,to,amount`; `ts` unix seconds UTC; `amount` decimal integer string in raw units |
| Known addresses | `exports/big/whale_accum/labels/known_addresses.json` | `addresses{addr:{category,label,…}}` (82) |
| Pools | `exports/big/whale_accum/labels/lp_pools.json` | `{tokenContract:[{pool,dex,quote,fee}]}` (570 pools) |
| Code status | `exports/big/whale_accum/labels/code_cache.json` + `code_cache_wa.json` (stage 0b) | `{addr:{k:"eoa"|"contract"|"eoa_7702_delegated", n}}` |
| Address flags | `exports/big/whale_accum/labels/address_flags.csv.gz` | columns as in `DATA_NOTES.md` §4; used: `candidate_exchange_sink`, `top_receiver_tokens` |
| Per token labels | `exports/big/whale_accum/labels/per_token/<BASE>__<contract>.json.gz` | used: `forwardersToKnownExchange`, `forwardersToCandidateSink`, `mintRecipients[]{address,shareOfMinted}` |
| Liquidity rank | `exports/big/whale_accum/liquidity_rank.json` | `byBase[base][YYYY-MM] = {medQV, pct}` (causal: data before the month) |
| Prices | `exports/big/alt_base/spot1d/<SYM>.csv.gz`, `exports/big/alt_base/perp1d/<SYM>.csv.gz`, `exports/big/alt_base/manifest.json` | as `PREREGISTRATION_ALT_BASE.md` §1 |
| BTC | `exports/big/alt_base/spot1d/BTCUSDT.csv.gz` | benchmark |

All addresses are lower-case hex strings; compare as strings. Each builder records path, bytes and SHA-256 of every
JSON input, and for the logs a combined hash = SHA-256 of the concatenation of `<filename>:<sha256hex>\n` over the 105
log files in **ascending base order** (JavaScript string comparison of `base`), filename = basename. At plan writing this
combined hash is `3f077ed6f427df0db3efb259838a3ba52834da8b7345a5edc28041c87f0b21c1`; both builders must reproduce it
(and the same combined hash, same order, for the spot1d / perp1d files used).

### 1.1 Token universe T

`coverage.tokens` with `status = "done"`, joined to `universe.tokens` by `base`: **105 tokens**, in ascending base order:
A2Z, ACH, ADX, AERGO, AEVO, AGLD, ALCX, ANIME, ARPA, ATH, AUCTION, AUDIO, AVA, AZTEC, BANANA, BDXN, BEL, BICO, BIFI,
BNT, COMP, CREAM, CVC, CVP, CVX, CYBER, DEXE, DF, DIA, DNT, ENSO, F, FARM, FHE, FLUID, FORTH, FRAX, FTT, GHST, GLM, GNO,
GTC, HEI, HIFI, ILV, IN, IQ, JCT, KITE, LA, LOKA, LRC, LSK, MASK, MAVIA, MDT, METIS, MFT, MLN, NAORIS, NEXO, NMR, OCEAN,
OGN, OL, ON, OOKI, ORBS, ORN, OXT, PDA, PERP, PIEVERSE, PLUME, POLS, POND, PORTAL, PUFFER, PUNDIX, QKC, RARE, REP, REQ,
RPL, SAFE, SHELL, SKATE, SKL, SNT, SUSHI, SYN, T, TAIKO, TOKEN, TORN, TREE, TRIBE, UB, UMA, UXLINK, VGX, WNXM, WOO,
XCN, YFI.

This list is fixed. Tokens downloaded later (the 20 partial, 155 pending, QNT, MEME) are **not** added to this test.
No token is dropped for any reason other than the data rules below (each drop counted in `meta`).

### 1.2 Integrity check at plan writing (data only; no balance-based signal, price after a signal, or return computed)

- 105 log files; **46,713,512** rows; rows by UTC year of `ts`: 2022 6,432,326; 2023 5,732,309; 2024 8,847,262;
  2025 13,163,360; 2026 12,538,255. Rows ascending by (`block`, `logIndex`) in every file (0 violations); 0 duplicate
  (`block`, `logIndex`); 0 non-integer amounts; **397,322 rows with amount 0**; **95,397 self-transfers** (`from = to`).
- **Born in window** (first row `ts >= 1641081600`, i.e. on or after 2022-01-02): **39 tokens**, and for all 39 the first
  row is a mint (`from = 0x000…000`). The other **66** have their first row on 2022-01-01 (they existed before; T's first
  row is its own mint on 2022-01-01).
- Supply reconstruction check: for born tokens, `Σ mint − Σ burn0` over the whole window equals `totalSupplyRaw` (read
  2026-12-04) within 0.1% except AEVO (ratio 0.922) and IN (0.9984): the forward rule of 1.5 is used for them anyway.
  For the 66 older tokens the backward rule of 1.5 gives a positive supply at the window start for all but T (0 before
  its mint on day 1) and OOKI (positive but ≈ 0 relative to today's supply, because OOKI minted/burned ~10¹⁶ units in the
  window).
- Prices: 61 tokens have both spot and perp files, **23 spot only**, **21 perp only**, 0 none; every perp `mult` is 1;
  39 tokens' price files end before 2026-11-30 (delisted); spot calendar gaps: CVC 1, FTT 1 (two spot segments each by
  the alt-base rule). 48 tokens have no Binance price before 2022-04-01. MFT and OCEAN are in the alt-base migration
  set M. BTCUSDT 1d runs to 2026-11-30.
- Liquidity rank: all 105 bases present in `liquidity_rank.byBase` (4,316 base-months).
- (Added at plan review.) Rows used by section 3 (amount > 0 and `from ≠ to`): **46,221,219** (426 rows are both
  zero-amount and self-transfers). Supply consistency (1.5): with the ZERO-only mint/burn rule, the exact BigInt check
  `Σ_x L_x(d) <= S_d` fails on **1,665** days for **BNT** only (Bancor issues/destroys through its own contract address);
  with the self-issuer rule of 1.5 it fails on 0 days for all 105 tokens. Tokens whose Ethereum contract appeared more
  than 30 days after their first Binance bar (migrations/bridges): AVA, LSK, BIFI, KITE, UXLINK; UXLINK's contract starts
  after its Binance perp ended, so it has **0 evaluable days** (it stays in T and in all counts, it just never signals or
  serves as a control).
- Large holders (feasibility of stage 0b; no prices, no flows by source, no signal): addresses not excluded by the
  static rules of 2.1 (excluding the code rule) that at some point hold a lower-bound balance ≥ 0.1% of the supply
  proxy: about **28,445** addresses over the 105 tokens (median 306 per token, max 1,275), of which about **22,435**
  are not yet in `code_cache.json` (stage 0b fetch size); 1,290 of the 28,445 are hubs by the end of the window.
  (Approximation used at plan writing: checked after every transfer against the running total supply, rule 7 MULTI
  not applied, hubs not removed. At ≤ 50 addresses per batch that is ≈ 450 requests; with single calls at ~4 per second
  ≈ 1.5 h.)

Builders must reproduce the counts of the first six bullets exactly and report them in `events_<X>.json →
meta.integrity`; the last bullet was computed with a per-transfer approximation and is superseded by the exact stage-0a
count (2.4).

### 1.3 Prices and the instrument of a day

- SPOT and PERP series, segments, kept rows, first-row drop, cuts and end types exactly as
  `PREREGISTRATION_ALT_BASE.md` §1.2 (SPOT, incl. migration set M) and §1.3 (PERP). None of the 7 redenomination bridges
  concerns T. Spot symbol = `universe.spot.symbol` (if any); perp symbol = `universe.perp[0].symbol` (if any; every T
  token has at most one perp; `mult = 1` for all, so the perp price is the token price).
- `D = 86,400,000` ms; **UTC day index** `day(ms) = ms / D` (integer); for a log row `day = floor(ts / 86400)`.
  Window days: 18,993 (2022-01-01) … 20,787 (2026-11-30).
- **Instrument of day d** for token Y: `spot` if the spot series has kept rows with `day = d` and `day = d+1` in the same
  segment; else `perp` if the perp series has them; else none. **tradable(Y, d)** = instrument exists.
  `c_d` = close of that instrument's row `d` (used for USD values). Entry for a signal on d is at the open of row `d+1`
  of the same instrument.
- BTC: BTCUSDT spot row of the same calendar day.

### 1.4 Token start, evaluable days

- `first_Y` = day of the first log row; `a_Y = max(18993, first_Y) + 90` (90-day warm-up for balances, hub counts and
  60-day windows). Signals are evaluated on days `d ∈ [a_Y, 20786]` (20786 = 2026-11-29; the entry needs day `d+1 <=
  20787`) with `tradable(Y, d)`, `CS_d > 0` and `SL_d <= S_d` (1.5). These are the **evaluable days** of Y.
- The **watchlist** (section 11) additionally evaluates `d = 20787` without the tradability-of-`d+1` requirement.

### 1.5 Supply proxy (causal)

All token quantities are BigInt raw units. `mint` = row with `from = 0x0000000000000000000000000000000000000000`
(ZERO); `burn0` = row with `to = ZERO`.
- **Born tokens (39):** `S_d = Σ_{rows with day <= d} (mint amounts − burn0 amounts)` (forward; equals the sum of all
  holder balances implied by the logs).
- **Older tokens (66):** `S_d = TS_ref − Σ_{rows with day > d} (mint amounts − burn0 amounts)`, `TS_ref =
  BigInt(universe.chain_check.totalSupplyRaw)` (backward; this is the on-chain total supply at the end of day d, which
  was public at d; mints/burns between 2026-12-01 and the 2026-12-04 read are ignored).
- **Circulating proxy** `CS_d = S_d − L_d(0x000000000000000000000000000000000000dead) − L_d(0x0000000000000000000000000000000000000001)`
  (lower-bound balances, section 3). A day with `CS_d <= 0` is not evaluable.
- `CS_d` is the denominator of every "% of supply" in this plan. It includes team, treasury and vesting holdings (they
  cannot be measured reliably), so percentages are of total, not free-float, supply (conservative for whales).
- **Supply consistency (added at plan review).** `SL_d = Σ L_x(d)` over every tracked address (all except the mint
  sources below; dead, `0x…0001`, pools and Y's contract included), exact BigInt. If `SL_d > S_d` on any day of the
  window with ZERO as the only mint/burn address, Y is a **self-issuer**: everything is recomputed with Y's own contract
  address treated **exactly like ZERO** (rows from it are mints, rows to it are burns, it is not tracked, never a hub,
  never a counterparty in MKT, never in EX_Y). At review this applies to **BNT only**. After that, a day with
  `SL_d > S_d` is **not evaluable** (expected: none). Counts in `meta.integrity`.
- For the migration/bridge tokens of 1.2 (AVA, LSK, BIFI, KITE, UXLINK) "% of supply" is % of the Ethereum ERC-20 supply
  from the day the contract exists; earlier Binance history is simply not evaluable.

### 1.6 Periods and token halves

- **Split day `T*`** (fixed by this rule before any outcome is computed; written to `meta.split` together with the
  quarterly counts): take the union over the 16 test variants of all events (section 5) with entry day `<= 20698`
  (2026-09-02, the last entry with a complete 90-day window), deduplicated by (base, event day). For each calendar-quarter
  start `Q` (2022-04-01, 2022-07-01, …) compute the share of these events with entry day `< day(Q)`. `T*` = the first `Q`
  with share `>= 0.50`, clamped to [2023-07-01, 2025-01-01]. If the union is empty, `T* = 2024-07-01`.
  Events, controls and positions belong to **R** if their entry day `< T*`, else **H**.
  Why: the transfer count doubles from 2023 to 2025 and 39 of 105 tokens appear only after 2022, so a fixed date
  could leave one side almost empty; the rule uses event dates only, never what happened after an event.
- **Token halves:** the 105 bases in 1.1 order, Fisher–Yates with `mulberry32(20261205)` (for `k = n−1` down to 1:
  `j = floor(rng()·(k+1))`, swap `[k]` and `[j]`); first 53 → **K1**, remaining 52 → **K2**. Lists in `meta.halves`.

PRNG used everywhere (exactly):
`function mulberry32(a){return function(){a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;}}`

**Seed index `u`** (revised at plan review; the earlier seeds overlapped, e.g. control (b) of event q+1 reused the seed
of control (a) of event q): `u = v` (0–15) for test variants, `u = 100 + ρ` (ρ = 0–15) for reference variants,
`u = 200 + v` for strict-market runs. Seeds: control (b) `mulberry32(1000000000 + 1000000·u + q)`; control (a)
`mulberry32(1500000000 + 1000000·u + q)`; null `mulberry32(1800000000 + 1000·u + r)`; bootstrap
`mulberry32(1900000000 + u)`; halves `mulberry32(20261205)`. If any run has ≥ 1,000,000 events, abort (ranges would
overlap; expected maximum is a few hundred).

## 2. Address classes

### 2.1 Static exclusion set `X_Y` (per token Y; an address in `X_Y` is never a whale of Y)

1. ZERO, `0x…dead`, `0x…0001`, and Y's own contract address.
2. Every address of `known_addresses.json` **except** categories `fund` and `public figure / politically connected`
   (so exchange 42, market maker 7, project treasury 4, burn 3, dex 13, bridge 6 are excluded).
3. **POOL**: every `pool` in `lp_pools.json` (all tokens).
4. **SINK**: `address_flags.candidate_exchange_sink = 1` (821 EOA candidate exchange sinks).
5. **FWD_Y**: Y's `forwardersToKnownExchange` ∪ `forwardersToCandidateSink` (deposit addresses).
6. **MINTR_Y**: Y's `mintRecipients` with `shareOfMinted >= 0.001` (team, investors, vesting, airdrop distributors).
7. **MULTI**: `address_flags.top_receiver_tokens >= 10` (an address that, over the whole window, is among the top-200
   net receivers **or** the top-50 gross receivers in ≥ 10 of the 105 tokens — this is what `classify_addresses.js`
   counts; at plan writing these are mostly exchange hot/cold wallets, many untagged; a single real investor
   accumulating ≥ 10 of these mostly obscure tokens is unlikely).
8. **CODE**: code kind `contract` in `code_cache.json` ∪ `code_cache_wa.json`, or code kind missing/`unknown` after
   stage 0b. Allowed kinds: `eoa` and `eoa_7702_delegated` (an ordinary wallet with an EIP-7702 delegation is still a
   key-controlled wallet). Smart-contract wallets (Safe multisigs etc.) are **excluded** (they cannot be told apart from
   vesting, staking and treasury contracts with the available labels; caveat 14.3).

Rules 4–7 use labels built from the whole window (a label that appeared later is applied earlier too); code kind is as
of the fetch date. This is look-ahead in **classification only**, never in prices; caveat 14.2.
Why it is accepted (reviewed): (i) every one of these labels is built from token flows only — none uses a price, a
return or anything about what a token did after a day; (ii) they can only **remove** an address from the whale set or
mark it as a market counterparty; (iii) the forwarder and sink rules require ≥ 90% of received tokens to leave within
48 h, which an address that holds for weeks cannot meet, so they cannot remove a genuine multi-week accumulator except
one whose later lifetime volume is ≥ 90% fast forwarding; (iv) MULTI and MINTR are address-level (team / exchange)
properties that rarely change. Residual risk: an address excluded because of what it did later (e.g. a later mint
receipt) — counted, not corrected: `meta.lookahead` reports the number of addresses that meet the size condition of
stage 0a (2.4) but are excluded by rules 1–7, by the lowest-numbered rule that excludes them (descriptive).

### 2.2 Hubs (causal)

Count per address x and token Y: `n_x(d)` = number of rows with `day <= d`, `amount > 0`, `from ≠ to`, and x as `from`
or `to`. **HUB(x, d)** ⇔ `n_x(d) >= 1000`. (Rows with amount 0 — address-poisoning spam — are ignored here and
everywhere else.)

### 2.3 Market counterparties (where a "bought" token comes from)

A row on day t between whale candidate x and counterparty y is a **market row** if y is in
**MKT(t)** = known categories {exchange, dex, market maker} ∪ SINK ∪ FWD_Y ∪ POOL ∪ {y : HUB(y, t−1)}
(hub status at the end of the previous day). Inflow to x from MKT = **market buy**; outflow from x to MKT = **market
sell**. Everything else (mints, team/vesting, bridges, treasuries, funds, other wallets, unknown contracts that are not
hubs, staking contracts that are not hubs) is **non-market**.
**Strict market** (descriptive sensitivity only, 7.6): MKT without the hub term.

### 2.4 Stage 0 (shared, before the builders' main runs)

- **0a — U list.** Each builder computes `U_Y` = addresses `x ∉ X_Y` (rules 1–7 only, i.e. ignoring rule 8) such that
  on some day `d ∈ [max(18993, first_Y), 20787]` with `CS_d > 0`: `Number(L_x(d)) / Number(CS_d) >= 0.001` and not
  HUB(x, d). (The range starts at the first log day, not at `a_Y`, because the large-holder term of section 4 looks
  back to `d − W`.) **Exact computation (added at review):** `L_x` and HUB(x, ·) change only on days x has a row, but
  `CS_d` changes on other days too, so checking only "touched" days is not enough. For each maximal run of days
  `[d1, d2]` on which x has no row after `d1` (d1 = a day x has a row; d2 = the day before x's next row, or 20787), x
  qualifies if it is not HUB at d1 and `Number(L_x(d1)) / Number(minCS) >= 0.001`, where `minCS` = the smallest positive
  `CS_d` over `[d1, d2]` (skip the run if none is positive); use a range-minimum structure over `CS`. This equals the
  day-by-day definition. U = the
  union over T, sorted ascending. Each writes `analysis/whale_accum/U_<X>.json` = `{count, sha256 of U.join("\n"),
  perToken: {base: count}}`. A and B must agree exactly before 0b runs.
  (Every address that can ever be an accumulating whale or a large holder in this plan is in U: both require
  `L >= 0.001·CS`.)
- **0b — code status.** Builder A writes `analysis/whale_accum/wa_code.js`, reviewed by B before it runs. For every
  address of U not in `code_cache.json`: `eth_getCode(address, "latest")` on the public keyless servers listed in
  `DATA_NOTES.md` §3 (order: Polkachu, BlockPI public, MEV Blocker; Tenderly only if its daily cap has reset), JSON-RPC
  batches of ≤ 50 calls if the server accepts batches, else single calls; sequential requests, pause ≥ 0.25 s, back-off on
  rate limits, at most 3 attempts per address. Classification: result `0x` → `eoa`; result of exactly 23 bytes starting
  `0xef0100` → `eoa_7702_delegated`; anything else → `contract`; still failing → `unknown`. Output
  `exports/big/whale_accum/labels/code_cache_wa.json` (same format `{k, n}`, `n` = code bytes) plus a log with servers,
  call counts and failures. If `unknown` > 1% of the queried addresses, stop and report (do not run the main test).
  (Review estimate, touched days only: U ≈ 24,997 addresses, ≈ 18,489 of them not in `code_cache.json`, i.e. ≈ 370
  batches of 50.)
  No captcha, login or key; if any server asks for one, stop and report.

## 3. Balances and daily flows (per token Y, per address x)

Process rows in file order; skip rows with amount 0 and self-transfers. For a row of amount `a` (BigInt):
`F_from −= a`, `F_to += a`; after each update of an address, `m_x = min(m_x, F_x)` (`m_x` starts at 0n). ZERO is not
tracked. At the end of day d (after the last row with `day <= d`):
- `F_x(d)` = cumulative net flow since the window start (0n before any row);
- **lower-bound balance** `L_x(d) = F_x(d) − m_x(d)`. For born tokens `m_x` stays 0n if the logs are consistent
  (count of born-token addresses with `m_x < 0n` reported in `meta.integrity`; expected 0). For older tokens the
  pre-2022 balance is unknown and `L` is the smallest balance consistent with the logs (never negative).
- Daily per address: `NET_x(t)` = Σ in − Σ out on day t; `BUY_x(t)` = Σ market buys − Σ market sells on day t (2.3).
- Exchange set `EX_Y` = known category `exchange` ∪ SINK ∪ FWD_Y. `EXF(d, W) = Σ_{x ∈ EX_Y} (F_x(d) − F_x(d−W))`
  (net change of tokens held by exchanges and their deposit addresses over the window; transfers inside `EX_Y` cancel).

Numeric forms (mandatory, so both builders round identically): a share test is
`Number(Q) / Number(CS_d) >= p` with Q, CS BigInt; a USD value is `(Number(Q) / 10 ** dec) * c_d` with `dec =
universe.chain_check.decimals`. All sums of BigInt are exact; floats are formed only at these comparisons and in outputs.

## 4. Whales, accumulation, multi-whale signal

On evaluable day d (1.4) of token Y, window `W ∈ {30, 60}` days = days `d−W+1 … d`; `F_x(d−W)` is the value at the
end of day `d−W`.

**Eligible(x, d):** `x ∉ X_Y` (rules 1–8) and not HUB(x, d).
**WHALE(x, d):** eligible and (`L_x(d)/CS_d >= 0.0025` or `L_x(d)` in USD at `c_d` `>= 250,000`).

**ACC(x, d; W, tier)** — one whale's regular buying — all of:
1. WHALE(x, d);
2. `NQ = F_x(d) − F_x(d−W)`: `NQ/CS_d >= p` and `NQ` in USD at `c_d` `>= U`;
3. `BM = Σ_{t ∈ W} BUY_x(t)`: `BM/CS_d >= p` (the market-bought part alone reaches the threshold);
4. **buy days** `#{t ∈ W : BUY_x(t)/CS_d >= 0.05·p} >= k`, with `k = 4` for W = 30 and `k = 6` for W = 60;
5. **no single day dominates:** `max_{t ∈ W} BUY_x(t) <= 0.5 · Σ_{t ∈ W} max(BUY_x(t), 0)`.

Tiers: **S** `p = 0.001` (0.1%), `U = 100,000` USD; **L** `p = 0.0025` (0.25%), `U = 250,000` USD.

**Linking (one owner, several wallets).** Pair (x, y), both not in `X_Y` rules 1–7, is **linked from day t** if a row
between them (either direction, amount > 0) on day t has `amount/CS_t >= 0.0002` (0.02% of supply; no link on a day
  with `CS_t <= 0`). On day d, the
accumulating addresses `ACC(d)` form a graph with an edge for each pair linked on or before d; **NE(d)** = number of
connected components (distinct whale entities). Only direct links count (no chains through non-accumulating
addresses).

**Large holders:** `LH(d) = {x eligible at d : L_x(d)/CS_d >= 0.0025 or L_x(d−W)/CS_{d−W} >= 0.0025}` (the second term
uses `CS_{d−W}`; it is false if `d−W` is before `first_Y` or `CS_{d−W} <= 0`). `AGG(d) = Σ_{x ∈ LH(d)} (F_x(d) − F_x(d−W))`.

**Signal SIG_v(d)** (variant v = (W, tier, M, X)), on an evaluable day:
1. `NE(d) >= M`, M ∈ {2, 3} for tests (M ∈ {1, 5} only in references, 4.2);
2. `AGG(d)/CS_d >= 0.5·M·p` (large holders as a group, sellers included, gained at least half of the minimum the
   accumulating whales alone bought);
3. if X = on: `EXF(d, W)/CS_d <= −0.5·M·p` (exchanges and deposit addresses lost at least that much).

### 4.1 Variants (fixed; exactly 16 tests enter BH)

`v = ((w·2 + τ)·2 + μ)·2 + ξ` with `w` = 0 for W = 30, 1 for W = 60; `τ` = 0 for S, 1 for L; `μ` = 0, 1 for
M = 2, 3; `ξ` = 0 for X off, 1 for X on. Id string `W{30|60}_{S|L}_M{2|3}_X{0|1}`, e.g. `v = 0` is `W30_S_M2_X0`,
`v = 15` is `W60_L_M3_X1`.
(Changed at review from 24 variants with M ∈ {2, 3, 5}: an approximate count without prices after the signal showed
M = 5 gives at most 29 events per variant before stage 0b removes contracts — 7 of its 8 variants have ≤ 22 — so
M = 5 could never meet rule 7 of section 10 and would only dilute BH. M = 5 is kept as a reference.)

### 4.2 Reference variants (descriptive only; not in BH, not in PASS, not usable to change the plan)

- **ρ = 0…7 "one whale":** M = 1 for each (W, tier, X), `ρ = (w·2 + τ)·2 + ξ`, id `…_M1_…`. Shows whether "several
  whales" differs from "one whale" on the same machinery.
- **ρ = 8…15 "five whales":** M = 5, `ρ = 8 + (w·2 + τ)·2 + ξ`, id `…_M5_…`.
- **Strict market** version of all 16 tests (2.3, hub term removed): Part 1 statistics only (7.6).
- **Price context** subsets of each variant's events: `flat/down` if `c_d / c_{d−W} <= 1.10` (close of the same
  instrument rule at `d−W`; if no price at `d−W`, `unknown`), else `up`.

## 5. Events (one per accumulation episode)

Per token and variant: the SIG days, ascending. **Episodes:** two successive SIG days `d_prev < d_next` belong to the
same episode if `d_next − d_prev <= 30`; otherwise `d_next` starts a new episode. **Event** = the first day d of an episode, provided no earlier event of the same (token, variant)
has an event day in `[d−89, d−1]`; otherwise the episode has no event (counted as `cooldown_skipped`). Entry row =
row `d+1` of the instrument of day d (exists by tradability); `P0` = its open; entry day `e = d+1`. Events of a variant
are ordered by (event day, base) → index `q = 0, 1, …`.

## 6. Outcomes (from P0)

For `H ∈ {30, 90, 180}`, target day `x_H = e + H − 1`. Let s be the instrument segment of the entry row, `b` its last
kept row.
- If s has a kept row with day `>= x_H`: exit row = last kept row with day `<= x_H`; complete.
- Else if s's end type is `delisted`: exit row = b; complete (the coin died; counted, not dropped).
- Else (`end_of_data`, `migration`, `cut`): **censored**, excluded for that H.
- `R = close(exit)/P0`. Perp instrument: `FS = Σ funding_sum` over kept rows from the entry row to the exit row
  inclusive (long pays positive funding); spot: `FS = 0`.
- **net_H** `= (1 − 0.0015)²·R − 1 − FS` (0.15% per side, 0.30% round trip).
- **BTC:** `netB_H = (1 − 0.0015)²·close_BTC(day of exit row)/open_BTC(e) − 1`. **X_H = net_H − netB_H** (excess vs BTC).
- **Hit2_180** = 1 if `max close` over kept rows from entry to the exit row of H = 180 `>= 2·P0` (complete windows only).
- **Death180** = 1 if (s ends `delisted` with day(b) `< x_180`) or `min close` over the same rows `<= 0.2·P0`
  (complete windows only).
- **Stressed** (descriptive): delisted exits valued at 0 (`net = −1 − FS`).
- **Primary outcome: X_90.** Others (X_30, X_180, net_H, Hit2_180, Death180) are descriptive.

## 7. Comparisons and statistics (per variant; also per reference variant, descriptive)

### 7.1 Control (b) — other tokens, same day, similar liquidity (primary comparison)

For event q (token Y, day d): `pct_Y` = `liquidity_rank.byBase[Y][month of d].pct`; if missing the event is
**unmatched_b**. Candidates: tokens `Z ≠ Y` of T with `d` evaluable for Z (1.4), `SIG_v` false for Z on every day in
`[d−30, d]`, and `pct_Z` for the month of d present. Order: candidates sorted by base, shuffled (Fisher–Yates as 1.6)
with the control (b) seed of 1.6 (`u`, q), then **stable** sort by `|pct_Z − pct_Y|` ascending; take the first 5 (fewer
if fewer exist; 0 → unmatched_b). Each control gets outcomes from its own entry on day `d+1` (its own instrument of
day d), same rules as section 6. Controls may repeat across events.

### 7.2 Control (a) — same token, other months

Candidate days `d'` of Y with `60 <= |d' − d| <= 180`, `d'` evaluable for Y, and `SIG_v` false for Y on every day of
`[d'−30, d']` (days outside Y's evaluable range count as false). Sorted ascending, shuffled with the control (a) seed
of 1.6 (`u`, q), first 5. Outcomes from entry `d'+1`. 0 candidates → unmatched_a.
(Changed at review from `[d'−30, d'+30]`: requiring "no signal in the next 30 days" picks control days by what happens
after them; because the USD thresholds of section 4 are easier to meet after a price rise, that could remove control
days that precede rallies and bias `m_a` upward. The window is now the same backward-only one as control (b).)

### 7.3 Per-event differences

Event q is **usable** for outcome Y_H and control type c if its own outcome is complete and at least one of its controls
of type c has a complete outcome. `δ^c_q = X_90,q − mean(X_90 of its complete c-controls)`. `m_c = mean(δ^c_q)` over usable
events. Same for every other outcome (descriptive).

### 7.4 Statistics

- **Two-way cluster-robust t (token and month)** exactly as `PREREGISTRATION_ALT_BASE.md` §5.4 with "symbol" = base and
  `month = 12·UTCyear + UTCmonth` of the event day d: expanded-form `V_K`, `V = max(V_tok, V_mon, V_tok + V_mon − V_tm)`,
  `t = m/√V`, `df = min(G_tok, G_mon) − 1`, **one-sided** `p = 1 − F_{t,df}(t)` (regularized incomplete beta as in
  `analysis/trend_delta/grid_A.js`). If `n < 30`, `G_tok < 10`, `G_mon < 10` or `V = 0`: t null, p = 1, flagged.
- **BH** (q = 0.05) over the **16 primary p-values** (`m_b`, X_90, pooled R+H), p ascending, ties by v;
  `k* = max{k : p_(k) <= 0.05·k/16}`.
- **Bootstrap CI** of `m_b` by token clusters: B = 1,000, bootstrap seed of 1.6 (`u`), draw `G_tok` tokens with
  replacement from the ascending list of used event tokens (`k = floor(rng()·G_tok)`); CI = sorted 0-based 25 and 974.
- **Subsets** (same events and controls, no new draws): R, H, K1, K2; descriptive: by year of d, by liquidity
  quartile (`universe.liqQuartile`), born vs older token, instrument spot vs perp, price context (4.2), delisted-at-end vs
  not.
- **Rates:** for Hit2_180 and Death180, event rate, mean control rate (b) and (a) (mean over usable events of the mean
  over their complete controls), and odds ratio as alt-base §5.4 (null if any term is 0).

### 7.5 Base rates (descriptive)

Per variant: SIG days, episodes, events, `cooldown_skipped`, unmatched_a/b, usable counts by period and half, number of
distinct tokens with events, median NE at events, median AGG and EXF (% of CS), median per-whale NQ (USD and %).
For all evaluable token-days (no signal condition): number of WHALE addresses per token-day (median, 90th), and the
share of token-days with NE ≥ 1/2/3/5 for each (W, tier).

### 7.6 Strict-market sensitivity (descriptive)

The 16 test variants recomputed with the strict MKT (2.3): SIG days, events, and the full 7.3–7.4 statistics (no BH, no
PASS; seeds with `u = 200 + v`).

## 8. Null: circular time shift of each token's signal series (100 replicates)

Per test variant v (references and strict runs: no null) and replicate `r = 1…100`: `rng` = the null seed of 1.6
(`u = v`, r). For each token Y in 1.1 order with
evaluable range length `M_Y = 20786 − a_Y + 1 >= 360` (tokens with `M_Y < 360` are left out of the null **and** of the
real statistic below), draw `s_Y = 90 + floor(rng()·(M_Y − 179))` (90 ≤ s ≤ M_Y − 90; one draw per such token, in
order). Shifted series: `SIG'(d) = SIG_v(a_Y + ((d − a_Y − s_Y) mod M_Y + M_Y) mod M_Y)` for `d ∈ [a_Y, 20786]`, then
AND with "d is evaluable" (signals moved onto non-tradable days vanish). Episodes, cooldown, entries and outcomes exactly
as sections 5–6. Statistic `T = mean X_90` over events with complete X_90. Real `T_real` = the same over the real events
of tokens with `M_Y >= 360`. `p_null = (1 + #{r : T_r >= T_real}) / 101`; report null min, median (mean of the 50th and
51st sorted), 95th (the 95th of 100 ascending) and max, and mean event count per replicate.
The shift keeps each token's number and clustering of signal days and moves them to random other times of the same
token, so it tests **timing**, not the token.

## 9. Portfolio (long only, no leverage; spot if available, else perp)

### 9.1 Cells

| Cell | Tokens | Start (equity 1 at the open) | End (mark at the close) |
|---|---|---|---|
| R | all 105 | 2022-04-01 (day 19083) | day `T* − 1` |
| H | all 105 | day `T*` | 2026-11-30 (day 20787) |
| K1 | half K1 | 2022-04-01 | 2026-11-30 |
| K2 | half K2 | 2022-04-01 | 2026-11-30 |

### 9.2 Rules (one engine for variants and benchmarks)

- Candidates on day t (entry): events of v with event day `d = t−1` and token in the cell. Priority: descending
  `pct` of the token for the month of d (missing → −1), ties by base. Max **10** positions; one per token.
- Day t order: (1) exits scheduled at the open of t (proceeds `qty·open·(1 − 0.0015)` to cash); (2) buys at the open in
  priority order: target `T_pos = E_d/10`, `E_d` = cash + Σ qty·(last close ≤ d) after the close of d; `S = min(T_pos,
  cash)`; if `S < T_pos/2` stop buying that day; else `qty = S·(1 − 0.0015)/open_t`; (3) perp positions held at the
  close of t pay `qty·close_t·funding_sum_t` from cash (negative funding is received); (4) mark at the close.
- **Exit:** open of the first kept row of the position's segment with day `>= entry day + 90`. Segment ends before
  that: `delisted` or `cut` → sold at `close_b` with cost (main run) or at 0 (stressed run); `migration` → sold at
  `close_b` with cost in both runs. Days without a row (holes): value at the last close.
- Open positions at the cell end are marked at the last close (no exit cost in equity).

### 9.3 Benchmarks (per cell, same costs)

- **EW**: equal weight of the cell's tokens: on the first day of each calendar month inside the cell (and on the cell
  start day), decided at the previous close: eligible = tokens tradable that day with `a_Y <=` that day; target `1/n` each;
  turnover cost as alt-base §6.3(b) (`V' = V·(1 − 0.0015·TO)`); perp holdings pay funding as 9.2(3); segment ends as 9.2
  (proceeds to cash until the next rebalance). No eligible token → cash.
- **BTC**: BTCUSDT bought at the cell start open with 0.15% cost, marked daily.
- **EW_x (exposure-matched EW; added at review)**, per variant and cell: `E_x = 1` at the cell start; for each later day
  t of the cell, `E_x(t) = E_x(t−1) · (1 + s(t−1) · (EW(t)/EW(t−1) − 1))`, where `EW(t)` is the EW equity at the close
  of t and `s(t−1)` is the variant's invested share at the close of t−1 (Σ qty·mark / equity of 9.2, 0 if no position;
  `s` of the start day's previous close = 0). No extra cost. Why: with few events the portfolio is mostly cash, and
  cash beats an equal-weight altcoin basket in any falling market without any skill; EW_x holds the same amount of
  market exposure as the variant, so beating it requires better coin and timing choice.

### 9.4 Metrics

CAGR = `E_end^(365.25/N) − 1` (N = calendar days from start to end inclusive), max drawdown of the daily close equity
(including the starting 1), calendar-year returns, positions opened, mean open positions, mean invested share, % winning
positions (net of both costs and funding), mean/median/max position return, share of total pnl from the top-5
positions (null if total ≤ 0), exits by reason, stressed run. A portfolio that never opens a position has CAGR 0 and
max DD 0 (its position count is shown next to it).

## 10. PASS rule (fixed in advance)

A variant v passes only if **all** hold:
1. **Pooled vs (b):** `m_b > 0` on X_90 and BH-significant (q = 0.05, m = 16).
2. **Stability vs (b):** `m_b > 0` in each of R, H, K1, K2, each with ≥ 15 usable events (fewer → fail).
3. **Same token (a):** `m_a > 0` pooled and in H (H with ≥ 15 usable events; fewer → fail).
4. **Null:** `p_null <= 0.05`.
5. **Not three coins:** in H, `m_b > 0` after removing all events of the 3 tokens with the largest Σ`δ^b_q` in H
   (ties by base); if H events come from fewer than 4 tokens → fail.
6. **Portfolio:** CAGR(v) > CAGR(EW) in each of R, H, K1, K2; H CAGR(v) > 0; H stressed CAGR(v) > H CAGR(EW);
   H CAGR(v) > H CAGR(EW_x) (9.3).
7. **Activity:** ≥ 30 usable events (vs b) pooled from ≥ 10 tokens.

**"Корисно для власника"** (reported only for PASS variants): also H CAGR(v) > H CAGR(BTC), and H max DD(v) not deeper
than H max DD(EW).
**Lenient tier** (reported, explicitly "не пройшло"): uncorrected `p < 0.05` with `m_b > 0`; `m_b > 0` in R and H;
`p_null <= 0.10`.
Nothing in the reference variants, strict-market runs, price-context subsets, other outcomes or the watchlist may be
used to change, add or drop variants.

## 11. Watchlist "Де кити набирають зараз" (descriptive)

`analysis/whale_accum/watch_<X>.json`, state at the close of **2026-11-30** (day 20787, evaluated with `tradable`
relaxed to "has a kept row on day 20787"): for each of the 16 test variants and 16 references, tokens with `SIG` on 20787 or
with an episode whose last SIG day is in `[20757, 20787]`. Fields: base, contract, variant ids, episode start, last SIG
day, NE, AGG % of CS, EXF % of CS, `c` on 20787, liquidity pct, and per accumulating address: address, entity id, NQ
(tokens, USD at `c`, % of CS), BM % of CS, buy days, `L` % of CS, an Etherscan link
`https://etherscan.io/token/<contract>?a=<address>`. The report must say: this is not a recommendation; if no variant
passed, the list only shows tokens currently matching a pattern that **did not** beat its controls; if one passed, it is
a candidate for a separate forward paper plan, not for real money.

## 12. Builders, outputs, determinism, reconciliation

Two builders write `analysis/whale_accum/wa_A.js` and `analysis/whale_accum/wa_B.js` from this text only, without
seeing each other's code. Usage: `node --max-old-space-size=12288 analysis/whale_accum/wa_<X>.js --stage=U|main
exports/big analysis/whale_accum`. Large outputs go to `exports/big/whale_accum/out/` (git-ignored by
`exports/.gitignore`).

| File | Content |
|---|---|
| `analysis/whale_accum/U_<X>.json` | stage 0a (2.4) |
| `analysis/whale_accum/events_<X>.json` | meta (plan name, input hashes, integrity 1.2 + 3, universe, instruments and segments with end types, halves, `T*` with quarterly counts, run time); per variant and reference: counts of 7.5; event list `(q, base, d, e, instrument, P0, NE, AGG, EXF, period, half, price_context)` |
| `exports/big/whale_accum/out/signals_<X>.csv.gz` | every SIG day of every variant, reference and strict run: `kind,id,base,day,NE,agg_pct,exf_pct,c` in (kind, id, base, day) order |
| `exports/big/whale_accum/out/acc_<X>.csv.gz` | every ACC(x, d) for each (W, tier): `W,tier,base,day,address,entity,NQ_raw,BM_raw,buy_days,L_raw,cs_raw` |
| `exports/big/whale_accum/out/events_<X>.csv.gz` | `kind,id,role,q,base,d,e,instrument,P0,x30,x90,x180,net30,net90,net180,hit2_180,death180,stressed90,period,half` (role = event / ctl_a / ctl_b; excluded = empty) |
| `analysis/whale_accum/results_<X>.json` | per variant (index order) and reference: `n, G_tok, G_mon, m_b, t, p, ci, bh, m_a, t_a, p_a`, subsets, rates, other outcomes; BH k*; strict-market table; PASS / корисно / lenient with the reason for every failed condition |
| `analysis/whale_accum/null_<X>.json` | per variant: 100 `T_r` with event counts, `T_real`, min/median/95th/max, `p_null` |
| `analysis/whale_accum/portfolio_<X>.json` | per variant × cell: metrics 9.4, main and stressed, and EW_x; EW and BTC per cell |
| `exports/big/whale_accum/out/positions_<X>.csv.gz` | `id,cell,base,entry_day,entry_px,qty,exit_day,exit_px,reason,net_ret,pnl,pnl_stressed` |
| `analysis/whale_accum/watch_<X>.json` | section 11 |

- Numbers in JSON: returns, shares, CAGR, DD, p rounded to 8 decimals; t to 4; all decisions use unrounded values.
  Raw token quantities are written as decimal strings.
- Determinism: only the seeds above; tokens in 1.1 order; rows in file order; days ascending; BigInt sums exact; float
  sums (outcome means, cluster sums) accumulated in ascending (event index) or ascending cluster-key order; no
  `Math.random`, no date-dependent logic except `meta.run_time`.
- Runtime target per builder: stage U ≤ 1 h; main run ≤ 3 h (46.7 M rows with BigInt; per token: one streaming pass for
  balances, hub counts, daily NET/BUY per address and qualifying link pairs; then a day loop over addresses in U only;
  then free the token). The null needs only the per-token SIG arrays and precomputed X_90 per (token, entry day) — compute
  X_90 for every tradable day once per token. (Review: a simplified version of stages 0a and the section 3–5 signal
  logic, holding each token's rows in memory, ran over all 105 tokens in about 2.5 minutes, so these targets are loose.)

**Reconciliation (A vs B):** integrity counts (incl. self-issuers and supply-consistency days, 1.5) and input hashes
identical; `meta.lookahead` identical; `U` identical (stage 0a, before 0b); `T*`
and quarterly counts identical; `signals_<X>` identical (byte-identical after sorting); `acc_<X>` identical; event
lists and all control picks identical; per test `n, G_tok, G_mon` exact; `m_b, m_a`, rates within 1e-12; t within 1e-7;
p within 1e-6; BH k* and set identical; null `T_r` within 1e-12 and `p_null` identical; portfolio position lists
`(id, cell, base, entry_day, exit_day, reason)` identical, CAGR (incl. EW_x) and max DD within 1e-9 (relative); PASS / корисно /
lenient lists identical; watchlists identical. Every mismatch is traced and fixed according to this text; an ambiguity
is recorded as a plan error. The results report (`RESULTS_WHALE_ACCUM_UA.md`, Ukrainian, plain) is written only after A
and B agree, and must include the watchlist section.

## 13. What we report if nothing passes

How often several whales accumulate at all (7.5), by year and liquidity quartile; the 16 tests with `m_b`, `m_a`, t, p,
Hit2 and Death rates; "several whales" vs "one whale" (references); the null comparison; the strongest portfolios against
EW and BTC by cell; the strict-market and price-context tables; the lenient list labelled "не пройшло"; the watchlist with
the warning of section 11. "Nothing passed" is written as clearly as a pass would be.

## 14. Honest caveats (written in advance)

1. **Ethereum ERC-20 only.** Tokens native to other chains (338 without an Ethereum contract, 52 with most supply
   elsewhere) are absent; accumulation of T tokens on L2s and other chains is invisible. Coverage is skewed to low
   liquidity (43/32/20/10 tokens by liquidity quartile 1–4), which fits the question but makes liquidity comparisons
   uneven.
2. **Exchange labels are incomplete and partly look-ahead.** 42 verified exchange addresses, 821 candidate sinks,
   ~1 M forwarder flags, the MULTI rule and hubs catch most exchange wallets, but an unknown exchange cold wallet that is
   not a hub can still look like an accumulating whale. Forwarder, sink, MULTI and mint-recipient labels were built
   from the whole window, and code status from the fetch date (classification look-ahead; prices and outcomes stay
   causal). A contract that self-destructed before the March 2024 Ethereum upgrade has no code today and is classified
   as an ordinary wallet (mostly bots, which are usually hubs).
3. **Safe multisigs and other smart wallets are excluded.** Funds often use them; they cannot be told apart from vesting,
   staking or treasury contracts here. The test therefore measures key-controlled wallets only.
4. **CEX and OTC are invisible.** Buying and holding on an exchange, OTC deals settled off-chain, and transfers inside
   exchanges are not seen; OTC deals with a known market maker count as market buys.
5. **Unlocks, market makers and internal moves look like accumulation.** Tokens from vesting are non-market only if the
   sender is a mint recipient, known treasury, or otherwise non-market; a team wallet that first sends tokens to an
   exchange or through a pool can look like a buyer. Staking contracts with ≥ 1,000 transfers are hubs and their
   withdrawals count as "market" (the strict-market sensitivity shows how much this matters). Linking catches only direct
   large transfers between accumulating wallets.
6. **Pre-2022 balances unknown** for 66 tokens: lower-bound balances understate old holders, so some genuine large
   holders are not counted as whales and the group condition (AGG) ignores their pre-2022 coins.
7. **Supply proxy is total, not free-float.** Team and treasury holdings are in the denominator, so "0.25% of supply"
   can be a larger share of what actually trades.
8. **Small sample, overlapping windows.** 105 tokens; events of different tokens in the same months are dependent (the
   two-way clustering covers this but power is limited); events with entries after 2026-09-02 have no 90-day outcome.
9. **Thin coins.** 0.15% per side may understate real costs on the least liquid tokens; perp-only tokens carry funding.
10. **Many earlier tests in this project.** BH covers only the 16 test variants of this plan; earlier failed searches
    (Wyckoff 0/780, confluence 0/1,536, clusters 0/80, alt-base 0/32, whale part A) are not corrected for here.
11. **Ticker mapping.** Delisted tokens mapped by weaker CoinGecko rules (`symbol_unique`, `mcap_dominant`) should be
    eyeballed before any conclusion about a single coin.
12. **Unlabelled DEX aggregators count as "non-market" in thin tokens.** A router that is not in the known list and has
    < 1,000 transfers in that token is not a hub, so a whale's buy delivered through it is not a market buy (makes the
    test stricter, not easier). Review measurement over all 105 tokens (supply-share-weighted inflows into the
    approximate U): ≈ 59% came from market counterparties (≈ 39% hubs, ≈ 19% static labels), ≈ 18% from other large
    holders, ≈ 11% from contracts that are not market counterparties at that time, ≈ 6% from addresses of unknown code
    status, the rest from ordinary wallets and mints.
13. **Migrated / bridged tokens.** AVA, LSK, BIFI, KITE and UXLINK have an Ethereum contract that appeared long after
    their Binance listing; only the later period is evaluable (UXLINK: none). BNT issues and burns through its own
    contract; the self-issuer rule of 1.5 handles it.
14. **Event counts are modest.** Review estimate (before stage 0b removes contracts, without the instrument segment
    rules): 30–239 events per test variant with a full 90-day window, from 21–67 tokens; the four M = 3 / L-tier
    variants have 30–53. After stage 0b these may fall below 30, in which case rule 7 fails and the report says "не
    перевірити", not "не працює".

## Зміни після запису (до розрахунків)

Немає.

## Зміни після рецензії плану (до розрахунків)

Рецензент (04.12.2026) перечитав план і перевірив його на даних. **Жодних прибутковостей, цін після сигналу чи
порівнянь із контролями не рахувалося.** Що рахувалося: спрощена версія правил «кит / набір / кілька китів» по всіх
105 монетах, щоб порахувати, **скільки** таких випадків узагалі буває (ціна дня сигналу потрібна лише для порогів у
доларах). Спрощення: адреси з невідомим типом (контракт чи гаманець) не відкидались; не застосовано правила сегментів
цін. Тобто справжні кількості будуть трохи меншими. Також звірено кількість переказів і узгодженість «скільки монет
існує». Робочі файли рецензента лежать у `exports/big/whale_accum/critic/` (не в git).

Що змінено і чому:

1. **«П'ять китів одночасно» прибрано з тесту (тепер 16 варіантів, а не 24).** Таких випадків за 5 років на 105
   монетах — від 2 до 29 на варіант (ще до відсіву контрактів), а для зарахування треба щонайменше 30. Ці 8 варіантів
   ніколи не могли б пройти, але «з'їдали» б частину поправки на кількість перевірок і робили б її суворішою для
   решти. «П'ять китів» лишається в звіті для довідки, як і «один кит». У тесті лишились 2 і 3 кити.
2. **Контроль «та сама монета в інші місяці» більше не дивиться вперед.** Раніше день-контроль брався лише тоді, коли в
   наступні 30 днів не було сигналу. Але сигнал частіше виникає після росту ціни (пороги в доларах легше пройти), тож
   таке правило могло викидати з контролю дні перед ростом і штучно «покращити» результат китів. Тепер, як і для іншого
   контролю, перевіряються лише 30 днів **до** дня.
3. **BNT: виправлено підрахунок «скільки монет існує».** BNT (Bancor) випускає і спалює монети через адресу самого
   контракту, а не через нульову адресу. Без виправлення в BNT на 1 665 днях гаманці разом «мали» більше монет, ніж
   існувало. Тепер для таких монет адреса контракту вважається місцем випуску/спалення; після цього розбіжностей 0 на
   всіх 105 монетах. Додано загальне правило: день, де гаманці разом мають більше монет, ніж існує, не рахується.
4. **Додано порівняння портфеля з «тим самим ринком, але з тією самою часткою в доларі».** Якщо сигналів мало, портфель
   більшість часу стоїть у доларі, а долар у падаючому ринку альтів легко обганяє «усі монети порівну» без жодного
   вміння. Тепер на перевірочному періоді портфель має обігнати й кошик, де в ринку лежить стільки ж грошей, скільки
   в портфелі. Це додаткова умова зарахування.
5. **Виправлено випадкові числа (seed).** Старі формули давали однакові числа для різних вибірок (наприклад, вибір
   контролю одного виду для події 2 і іншого виду для події 1). Тепер діапазони не перетинаються.
6. **Уточнено, як шукати великих власників**: кількість монет в обігу змінюється й тоді, коли гаманець нічого не робить,
   тож перевіряти треба весь проміжок між його переказами, а не лише дні переказів. Записано точний спосіб.
7. **Уточнено опис правила MULTI** (як воно насправді рахується: великий чистий **або** валовий отримувач у ≥ 10
   монетах) і пояснено, чому позначки бірж/пересилачів, зібрані за весь період, допустимі: вони не використовують ціни
   і лише прибирають адреси з китів. Програма додатково покаже, скільки великих власників прибрано кожним правилом.
8. **Уточнено «епізод»**: два дні сигналу належать одному епізоду, якщо між ними ≤ 30 днів.
9. **Нові застереження**: монети, що переїхали на Ethereum пізніше (AVA, LSK, BIFI, KITE, UXLINK; у UXLINK через це
   немає жодного придатного дня); агрегатори DEX без мітки в малих монетах рахуються як «не ринок» (тест від цього
   суворіший); контракти, що самознищились до 2024 року, виглядають як звичайні гаманці.

Що показав підрахунок (лише кількості, без результатів):
- Великих власників (кандидатів у кити) ≈ 25 000 адрес; ≈ 18 500 з них ще треба перевірити «контракт чи гаманець».
- Хоча б один кит набирає (вікно 30 днів, розмір S) приблизно в 23% монето-днів; два і більше — у ≈ 7%; три і більше —
  у ≈ 2,4%; п'ять і більше — у ≈ 0,4%.
- Подій (з повними 90 днями після входу) на тестовий варіант: від 30 до 239, з 21–67 різних монет; найрідкісніші —
  «3 кити, великий розмір» (30–53). Після відсіву контрактів частина з них може впасти нижче 30 — тоді чесно напишемо
  «не перевірити».
- Дата поділу на «відбір» і «перевірку» за правилом плану, на цих наближених подіях, виходить близько 01.10.2024
  (рахується лише з дат подій; остаточно її визначить програма).
- Спрощений розрахунок по всіх монетах ішов ≈ 2,5 хвилини, тож час виконання реалістичний.

Не змінено: пороги китів (0,25% / 250 000 $), розміри набору S і L, вікна 30/60 днів, 4/6 днів купівлі, правило
зарахування (крім пп. 1 і 4), контрольні монети за ліквідністю, перевірка на випадкових зсувах, витрати 0,15% за бік.
