# План 2: кілька СПРАВЖНІХ китів тижнями набирають малу монету → чи росте вона потім (записано до розрахунків)

Дата: 05.12.2026. Це суворий повтор першої перевірки (`PREREGISTRATION_WHALE_ACCUM.md`, результат
`RESULTS_WHALE_ACCUM_UA.md`: 0 з 16). На момент запису **ніхто не рахував за цими правилами жодного сигналу, ціни входу,
прибутковості чи порівняння з контролем.** До запису дивились лише на: план і результат першої перевірки, перевірку
«хто були кити» (`analysis/whale_accum/audit/`), опис нових даних `analysis/whale_accum2/DATA_NOTES2.md` і файли в
`exports/big/whale_accum2/`. Перед записом зроблено лише підрахунки цілісності даних і **кількості** станів «кит набирає»
за новими правилами (без жодної ціни і без того, що було з монетою потім) — розділ 1.2, скрипт
`analysis/whale_accum2/prereg2_counts.js`, результат `exports/big/whale_accum2/prereg2_counts.json`.

## Навіщо

Ви питали: чи після того, як **кілька** китів **тижнями регулярно** набирають **малу** монету, вона частіше росте?

Перша перевірка (105 монет) відповіла «ні» (0 з 16). Але перевіряльник потім подивився, **хто** були ці «кити», і
виявилось, що здебільшого це не інвестори, а біржова «сантехніка»:
- у 85% подій більшість набраного прийшла **прямо з бірж** (≥ 90% монет гаманця — з біржових адрес);
- у 60% подій більшість набраного **за 90 днів повернулась на біржі** (≥ 80%) — тобто монети лише пройшли через гаманець;
- лише в 10% подій більшість набрали покупці з DEX (Uniswap тощо);
- біржові гаманці без назви вважались «китами», поки не набирали 1 000 переказів у цій монеті, і при цьому тримали до
  41–64% усіх монет;
- кілька окремих виводів з біржі однією людиною на різні гаманці рахувались як кілька китів.

Тобто перша перевірка відповіла на питання «чи росте монета, коли біржові гаманці перекладають монети», а не на ваше.
Ви погодились на суворіший повтор зі справжніми китами («Так, перевір»). Цей план — саме він, на **255** монетах (було 105).

## Що змінено порівняно з першою перевіркою

Усе, що не стосується питання «хто кит», лишилось як було: ті самі вікна 30/60 днів, ті самі розміри набору S і L,
2 або 3 кити, умова «монета йде з бірж», ті самі результати через 30/90/180 днів, ті самі контролі, ті самі 100
випадкових зсувів, той самий портфель, комісія 0.15% за дію, те саме правило зарахування. **Жоден поріг не підбирався
за результатами першої перевірки.**

Змінено (повна таблиця з причинами — розділ 15):
1. **Більше монет:** 255 замість 105. **150 нових монет** — свіжа вибірка, на якій ще ніхто нічого не рахував; результат
   на них показується окремо.
2. **Кит не може бути «вузлом» з першого дня.** Рахуються перекази й різні контрагенти гаманця **по всіх 255 монетах
   разом**, починаючи з першого переказу: понад 1 000 переказів або понад 100 різних контрагентів — не кит. (Раніше:
   1 000 переказів лише в одній монеті, і до того гаманець вважався китом.)
3. **Один гаманець не може тримати понад 5% усіх монет** — так виглядають біржі, скарбниці, команда, а не інвестор.
4. **«Транзитні» гаманці відкидаються:** якщо гаманець до дня сигналу відправив на біржі ≥ 50% того, що отримав (у цій
   монеті або по всіх монетах разом), він не кит.
5. **Перевірка утримання:** набране мусить пролежати в гаманці ще **30 днів** після набору (≥ 80% набраного, на біржі за
   цей час відправлено ≤ 20%). Лише після цього сигнал вважається підтвердженим, і вхід — наступного дня. Так набір, що
   за тиждень повертається на біржу, у сигнал не потрапить, а розрахунок не заглядає в майбутнє.
6. **Кілька гаманців однієї людини = один кит:** об'єднуються гаманці, які (а) пересилали один одному помітні суми,
   (б) отримали перші монети від того самого приватного гаманця (не біржі), (в) були вперше поповнені з тієї самої
   біржової адреси в той самий день (типовий вивід однією людиною на кілька нових гаманців). Рахується кількість
   **власників**, а не гаманців.
7. **Два типи китів окремо:** (і) ті, хто купує на DEX (Uniswap тощо); (іі) ті, хто виводить з біржі й тримає. Головний
   тест — обидва разом; кожен тип окремо показується як додаткова група зі своєю поправкою.
8. **Обов'язкова перевірка «чистоти»:** для кожної події програма покаже, яку частку набраного тримали гаманці,
   поповнені з бірж, яку частку потім повернули на біржі, скільки різних власників. Заздалегідь записано поріг: якщо
   «повернули на біржі за 90 днів **після входу**» усе ще переважає в понад 20% подій (у першій перевірці «за 90 днів після
   сигналу» — 60%), звіт прямо скаже, що означення не
   відділило справжніх китів (те саме, якщо в понад 10% подій більшість набраного тримали гаманці, які потім стали «вузлами»).
9. **Ідея з першої перевірки «набір без попереднього росту»** (там 11 з 16 варіантів були в плюсі) знайдена **після**
   результатів. Вона перевіряється лише як окрема **пошукова** група з власною поправкою, позначена «знайдено заднім
   числом», і не може дати «пройшло».

## Коротко

- **Монети:** 255 альткоїнів з Binance, що живуть на Ethereum (ERC-20), усі перекази 01.01.2022–30.11.2026
  (122,5 млн переказів). Майже всі малоліквідні монети є (найменш ліквідна чверть 71 з 71, друга 69 з 70).
- **Хто кит (суворо):** звичайний гаманець (не контракт), не біржа/пул/міст/команда/маркетмейкер/скарбниця; не «вузол»
  (≤ 1 000 переказів і ≤ 100 контрагентів по всіх монетах з першого дня); тримає ≤ 5% монет; не транзитний (на біржі
  відправив < 50% отриманого); тримає ≥ 0.25% монет або ≥ 250 000 $.
- **Регулярний набір:** як у першій перевірці (баланс виріс на ≥ 0.1% монет і ≥ 100 тис. $ (S) або ≥ 0.25% і ≥ 250 тис. $
  (L); куплено на ринку; ≥ 4 дні купівлі за 30 днів або ≥ 6 за 60; жоден день не дає більше половини), **плюс**
  30 днів утримання після набору.
- **Сигнал:** одночасно набирають і утримують **≥ 2 або ≥ 3 різні власники**; великі власники разом у плюсі; у половині
  варіантів ще й біржі втрачають монету.
- **Варіантів, які можуть «пройти»: рівно 16** (вікно 30/60 × розмір S/L × 2/3 власники × «монета йде з бірж» так/ні),
  поправка на кількість перевірок (BH) — на ці 16. Окремо, зі своїми поправками і без права «пройти»: лише DEX-покупці
  (16), лише ті, хто виводить з біржі й тримає (16), пошукова група «без попереднього росту» (16).
- **Вхід:** наступного дня після підтвердження утримання, на відкритті Binance. **Мірило:** результат через 90 днів
  відносно BTC після комісії 0.30% за угоду.
- **З чим порівнюємо:** (а) та сама монета в інші місяці; (б) 5 монет зі схожою ліквідністю в той самий день;
  (в) 100 випадкових зсувів сигналів у часі.
- **Проходить (PASS)** лише варіант, що після поправки кращий за контроль (б), кращий у кожному періоді й у кожній
  половині монет, кращий за ту саму монету в інші дні, кращий за 95 зі 100 випадкових зсувів, не тримається на 3
  монетах, має ≥ 30 подій з ≥ 10 монет і портфель кращий за «усі монети порівну» (і за «ринок з тією ж часткою в
  монетах»). Окремо мусить підтвердитися на **150 нових монетах**, інакше ми не пропонуємо навіть паперового тесту.
- **Попередній підрахунок кількості (без цін):** на 105 старих монетах після нових правил лишається 39% записів «кит
  набирає»; подій на варіант орієнтовно 7–111 (у першій перевірці 28–250), у 7 з 16 варіантів менше 30. Покупців з
  DEX серед них лише ≈ 6%, тож група «лише DEX» на старих монетах майже порожня (0–4 події). Нові 150 монет додадуть
  подій, але частина варіантів може закінчитись чесним «не перевірити». Пороги через це **не** змінювались.
- **Після розрахунку** — список монет, де справжні кити набирають зараз, з адресами. Це **не порада купувати**.
- Два незалежні виконавці (A і B) пишуть код лише з цього тексту; звіт — лише після збігу. Якщо нічого не пройде, так і
  напишемо, з усіма числами.

## Як це побачити самому (безкоштовно)

| Що | Де | Безкоштовно? |
|---|---|---|
| Хто тримає монету зараз і яку частку | Etherscan → сторінка токена → вкладка **Holders** | так |
| Чи гаманець — біржа | там само: біля бірж Etherscan пише назву (Binance 14, Coinbase 10 …). Без назви — невідомо; якщо в гаманця тисячі переказів і сотні різних контрагентів — це майже напевно біржа або бот, не кит | так |
| Звідки гаманець брав монети | Etherscan → токен → **Transfers** → фільтр за адресою (`?a=0x…`): видно кожне надходження і відправника. Якщо відправник — Uniswap-пул або роутер, це покупка на DEX; якщо Binance/Coinbase — вивід з біржі | так |
| Чи монети потім повернулись на біржу | той самий фільтр, вихідні перекази після набору: якщо великі суми пішли на біржову адресу — це був транзит | так |
| Скільки всього переказів і контрагентів у гаманця | Etherscan → сторінка адреси → вкладка **Token Transfers (ERC-20)** (кількість записів угорі) | так |
| Чи гаманець — контракт | Etherscan → сторінка адреси: «Contract» чи звичайна адреса | так |
| Історія частки китів за тижнями | Arkham, Nansen та подібні | **платно** (є обмежений безкоштовний перегляд) |

Програма з цього плану робить саме це «вручну по переказах» для всіх 255 монет і всіх днів. Etherscan у цьому плані
програмою **не** відкривається (він за Cloudflare); назви бірж беруться лише з уже збереженого кешу.

## Чесні застереження (коротко, простими словами)

1. **Лише Ethereum.** Покупки тієї самої монети в інших мережах не видно.
2. **Біржа всередині не видна.** Хто купує на Binance і тримає там — не видно взагалі.
3. **Біржові гаманці без назви не зникли повністю.** Нові правила відсіюють «вузли», транзит і гігантські баланси, але
   «холодний» біржовий гаманець, що отримує рідко і тримає, може пройти. Тому є перевірка «чистоти» (розділ 10).
4. **Суворість має ціну.** Справжній активний фонд з понад 100 контрагентами або кит, що колись продав більше половини
   через біржу, теж відсіється. Подій може стати мало — тоді чесно напишемо «не перевірити», а не «не працює».
5. **Утримання 30 днів зсуває вхід.** Якщо ріст іде одразу після набору, ми його частково пропустимо. Це плата за те,
   щоб не плутати набір з транзитом; окремо показано довідковий варіант без утримання.
6. **Перша перевірка вже відбулась.** На 105 старих монетах ми знаємо, як поводились «кити» першої перевірки. Пороги тут
   записано без підбору під ті результати, але чистою перевіркою є лише 150 нових монет.

---

**Technical sections below are written in English so that two programmers who never talk produce identical outputs.
Where this text is ambiguous, the ambiguity is recorded as a plan error in the results report, not silently resolved.
Where this text says "as v1 §x", the v1 text (`PREREGISTRATION_WHALE_ACCUM.md`, commit ffaab03) applies verbatim with
the substitutions stated here (T → T2, `analysis/whale_accum/` → `analysis/whale_accum2/`, `exports/big/whale_accum/out/`
→ `exports/big/whale_accum2/out/`, WHALE → WHALE*, SIG_v → SIG*_v).**

Naming: builders **A** and **B**; universe **T2** (255 tokens) = **OLD** (the 105 v1 tokens) ∪ **NEW** (150 tokens);
token halves **K1**, **K2**; periods **R**, **H**; families **P** (primary, all buy sources), **D** (DEX buyers),
**C** (CEX-withdrawal holders), **E** (exploratory post-hoc, flat/down price); variant index **v** (0–15) within a
family. The 16 primary variants **P0…P15** are the only tests that can PASS.

All paths relative to `research/csi/tradingview/`. Node v24, plain Node, no npm packages, no Python. No ATAS tools, no
trading, order or authenticated endpoints, no API keys, no accounts. Network only in stage 0b (2.9: public keyless
Ethereum JSON-RPC `eth_getCode`, servers as `analysis/whale_accum/DATA_NOTES.md` §3 / `DATA_NOTES2.md` §2); Etherscan
is never contacted (captcha/Cloudflare; not bypassed). Nothing here places orders. `whales/*`, `paper_*`, `src/`,
`frontend/`, `prisma/` are not read or written. v1 outputs (`analysis/whale_accum/*_A*`, `*_B*`, `wa_A.js`, `wa_B.js`,
`PREREGISTRATION_WHALE_ACCUM.md`, `RESULTS_WHALE_ACCUM_UA.md`) and everything in `exports/big/whale_accum/` are
read-only.

## 1. Data (read-only)

| Item | File | Content |
|---|---|---|
| Universe | `exports/big/whale_accum/universe.json` | as v1 §1 |
| Token list, files, born, first day, self-issuer | `exports/big/whale_accum2/inputs/summary.json` | `tokens[]{base, contract, file, born, firstDay, selfIssuer, daysSLgtS_final, rows, validRows}` |
| Logs | `exports/big/whale_accum/logs/<file>.csv.gz` (the 255 `file`s of `summary.json`) | as v1 §1 |
| Labels v2 | `exports/big/whale_accum2/labels/` | `known_addresses.json`, `lp_pools.json`, `address_flags.csv.gz`, `per_token/<file>.json.gz`, `code_cache.json` (same formats as v1 §1; built by `classify_addresses2.js` over the 255 tokens) |
| Extra code status | `exports/big/whale_accum/labels/code_cache_wa.json` (v1 stage 0b) and `exports/big/whale_accum2/code_cache_wb.json` (this plan's stage 0b) | `{addr:{k, n}}` |
| Liquidity rank | `exports/big/whale_accum/liquidity_rank.json` | as v1 (all 255 bases present) |
| Prices | `exports/big/alt_base/spot1d/`, `perp1d/`, `manifest.json` | as v1 §1 (a spot or perp file exists for all 255) |
| BTC | `exports/big/alt_base/spot1d/BTCUSDT.csv.gz` | benchmark |
| Optional cross-check only | `exports/big/whale_accum2/inputs/{supply,addr_day,ex_flows,first_funder}/`, `candidates.csv.gz`, `edges_candidates.csv.gz` | builders compute everything from logs and labels themselves; these files may be used only to reconcile (13) |

Hashes: each builder records path, bytes and SHA-256 of every JSON input, and the combined log hash = SHA-256 of the
concatenation of `<file>.csv.gz:<sha256hex>\n` over the 255 log files in ascending base order (JS string compare). At
plan writing this hash is **`2d0082e7c3589e6be7aa6d23b69e9c7e7b34df2fc4154bed906d9c47a7484081`**. Same for the spot1d / perp1d files used.

### 1.1 Token universe T2

`summary.json → tokens` (255; = `fetch_state.json` status `done` and `universe.include`), ascending base:
A2Z, ACH, ACX, ADX, AERGO, AEVO, AGIX, AGLD, ALCX, ALICE, ALT, AMP, ANIME, ANKR, API3, APR, ARKM, ARPA, ATA, ATH,
AUCTION, AUDIO, AVA, AXS, AZTEC, BADGER, BAL, BANANA, BAND, BARD, BASED, BAT, BDXN, BEAMX, BEL, BICO, BIFI, BIGTIME,
BILL, BIO, BLUR, BNT, BREV, BSB, CELR, CFG, CHR, CHZ, CLV, COMP, COTI, COW, CREAM, CTSI, CVC, CVP, CVX, CYBER, DEGO,
DENT, DEXE, DF, DIA, DNT, DODO, DUSK, EDEN, EDGE, ELF, ENSO, ERA, ESP, EUL, F, FARM, FF, FHE, FIS, FLUID, FORTH, FRAX,
FRONT, FTT, G, GHST, GLM, GNO, GTC, GWEI, H, HEI, HEMI, HFT, HIFI, HOT, HYPER, ICNT, ID, IDEX, ILV, IMX, IN, INJ, INX,
IOTX, IQ, JASMY, JCT, KEEP, KERNEL, KITE, KNC, KP3R, LA, LINEA, LIT, LOKA, LPT, LQTY, LRC, LSK, LUMIA, MAGIC, MANA,
MASK, MAV, MAVIA, MC, MDT, METIS, MFT, MKR, MLN, MOCA, MORPHO, MOVE, NAORIS, NEIRO, NEWT, NEXO, NIL, NKN, NMR, NOM,
OBOL, OCEAN, OGN, OL, OMG, ON, OOKI, OPEN, OPN, ORBS, ORDER, ORN, OXT, PDA, PEOPLE, PERL, PERP, PHA, PIEVERSE, PIXEL,
PLUME, POLS, POND, PORTAL, POWER, POWR, PROM, PROMPT, PROVE, PTB, PUFFER, PUNDIX, PYR, Q, QKC, RAD, RAMP, RARE, RAVE,
RE, RED, REN, REP, REQ, RESOLV, REZ, RIVER, RLC, ROBO, RPL, RSR, SAFE, SAHARA, SENT, SHELL, SIGN, SKATE, SKL, SKY, SNT,
SNX, SOPH, SPELL, SPK, SSV, STG, STO, STORJ, STRK, SUPER, SUSHI, SWELL, SXT, SYN, SYRUP, T, TAIKO, TLM, TOKEN, TORN,
TOWNS, TRB, TREE, TRIA, TRIBE, TURBO, TURTLE, UB, UMA, UNFI, USUAL, UXLINK, VGX, VIRTUAL, WAXP, WLD, WNXM, WOO, XAN,
XCN, YB, YFI, YFII, YGG, ZAMA, ZBT, ZETA, ZKC, ZKP, ZRO, ZRX.

**OLD** = the 105 tokens of v1 §1.1. **NEW** = the other 150:
ACX, AGIX, ALICE, ALT, AMP, ANKR, API3, APR, ARKM, ATA, AXS, BADGER, BAL, BAND, BARD, BASED, BAT, BEAMX, BIGTIME, BILL,
BIO, BLUR, BREV, BSB, CELR, CFG, CHR, CHZ, CLV, COTI, COW, CTSI, DEGO, DENT, DODO, DUSK, EDEN, EDGE, ELF, ERA, ESP,
EUL, FF, FIS, FRONT, G, GWEI, H, HEMI, HFT, HOT, HYPER, ICNT, ID, IDEX, IMX, INJ, INX, IOTX, JASMY, KEEP, KERNEL, KNC,
KP3R, LINEA, LIT, LPT, LQTY, LUMIA, MAGIC, MANA, MAV, MC, MKR, MOCA, MORPHO, MOVE, NEIRO, NEWT, NIL, NKN, NOM, OBOL,
OMG, OPEN, OPN, ORDER, PEOPLE, PERL, PHA, PIXEL, POWER, POWR, PROM, PROMPT, PROVE, PTB, PYR, Q, RAD, RAMP, RAVE, RE,
RED, REN, RESOLV, REZ, RIVER, RLC, ROBO, RSR, SAHARA, SENT, SIGN, SKY, SNX, SOPH, SPELL, SPK, SSV, STG, STO, STORJ,
STRK, SUPER, SWELL, SXT, SYRUP, TLM, TOWNS, TRB, TRIA, TURBO, TURTLE, UNFI, USUAL, VIRTUAL, WAXP, WLD, XAN, YB, YFII,
YGG, ZAMA, ZBT, ZETA, ZKC, ZKP, ZRO, ZRX.

The list is fixed. Tokens still downloading or skipped (GRT, ENS, FLOKI, SAND, POL, PENDLE; QNT, MEME, MOG, 1INCH, SPX;
16 never started) are **not** added later. No token is dropped except by the data rules below (counted in `meta`).

### 1.2 Integrity and feasibility counts at plan writing (no price, return or outcome computed)

Integrity (all 255 files, `prereg2_counts.js`):
- 255 log files; **122,521,712** rows (OLD 46,713,512 — identical to v1 §1.2; NEW 75,808,200); rows by UTC year of `ts`:
  2022 13,324,597; 2023 14,007,720; 2024 22,771,017; 2025 35,156,771; 2026 37,261,607. 0 order violations of
  (`block`, `logIndex`), 0 duplicates, 0 decreasing `ts`, 0 rows outside the window. **1,404,692** rows with amount 0,
  **133,342** self-transfers, 891 both; rows used by section 3 (amount > 0, `from ≠ to`): **120,984,569** (equals the
  sum of `validRows` in `summary.json`).
- **Born in window** (first row `ts >= 1641081600`): **128 tokens** (89 of them NEW); for 124 the first row is a mint
  from ZERO; for ACX, EUL, STRK and ZETA it is not (EUL and ZETA are self-issuers, see 1.5; ACX and STRK pass the
  supply consistency check on every day).
- Combined log hash (1, ascending base): `2d0082e7c3589e6be7aa6d23b69e9c7e7b34df2fc4154bed906d9c47a7484081`.
- From `summary.json` (built by `build_inputs2.js`, rules of v1 §1.5): self-issuers BNT, EUL, MKR, ZETA; days with
  `SL > S` after the self-issuer rule: EUL 1,624, MKR 1,774, ZETA 1,765, all others 0.

Universe facts (from `universe.json` / `summary.json`; price files only tested for existence, never read):
- Liquidity quartile (1 = least liquid) of T2: 71 / 69 / 69 / 46; of NEW: 28 / 37 / 49 / 36.
- Instruments: 180 tokens have both spot and perp files, 32 spot only, 43 perp only, 0 none; 0 perps with `mult ≠ 1`.
  70 tokens are delisted in `universe.json` (31 of them NEW).
- Ethereum contract first seen more than 30 days after the first Binance bar (or after 2022-01-01, whichever is later):
  AVA, BIFI, DEGO, H, KITE, LIT, LSK, UXLINK, WAXP (only the later period can be evaluable).
- Fewer than 18 months (548 days) of logs in the window: 45 tokens (A2Z, APR, AZTEC, BARD, BASED, BILL, BREV, BSB, EDEN,
  EDGE, ENSO, ESP, FF, GWEI, H, IN, INX, JCT, KITE, LINEA, LIT, NAORIS, NOM, ON, OPEN, OPN, PIEVERSE, PTB, Q, RAVE, RE,
  RIVER, ROBO, SAHARA, SPK, TREE, TRIA, TURTLE, UB, UXLINK, XAN, YB, ZAMA, ZBT, ZKP). They stay in T2; the null (8) uses
  only tokens with evaluable range length `M_Y = 20786 − a_Y + 1 >= 360` (v1 §8; a range length, not a count of
  evaluable days).
- Inputs v2 (`summary.json`): 12,888,168 distinct addresses; 83,099 distinct non-infrastructure addresses reached
  ≥ 0.05% of `CS` in some token; of these only 34,728 have a code status in the existing code files, so stage 0b (2.9)
  is required.

Feasibility (state counts only; added so that the variant grid is not obviously empty; **no threshold below was changed
after these counts**): the v1 accumulator records (`exports/big/whale_accum/out/acc_A.csv.gz`, 124,896 records of
1,760 addresses on the 105 OLD tokens; the file has no price column) were passed through an approximation of the new
rules: static rules with v2 labels, cross-token caps (2.3), share cap (2.6), per-token pass-through (2.5, the cross-token
part not applied), and the 30-day hold confirmation (4.3). Owners were the v1 entities (shared-funder and co-withdrawal
linking of 4.4 not applied, so owner counts are upper bounds). v1 test-signal days were kept if at least M surviving
entities remained; confirmed day = day + 30; episodes and the 90-day cooldown as v1 §5.
- Of 124,896 v1 accumulator records: 3,402 fail the static rules with v2 labels; then 10,262 fail the cross-token caps,
  17,204 the 5% share cap and 14,286 the per-token pass-through at d; 79,742 pass at d. Of these, 240 cannot be confirmed
  (d + 30 after 2026-11-30), 27,743 fail the 80% retention, 2,606 sent more than 20% to exchanges during the hold, 420
  fail strict eligibility at d + 30; **48,733 (39%) are confirmed**. By source family (4.2): 2,952 DEX buyers (6%),
  45,781 CEX-withdrawal holders. (Hubs without a cached code status were counted as CEX here; stage 0b will classify
  them, so the DEX share may rise.)
- Approximate confirmed strict events per primary variant on OLD tokens, with entry ≤ 2026-09-02 (distinct tokens in
  brackets): `W30_S_M2_X0` 111 (45 tokens); `W30_S_M2_X1` 86 (41); `W30_S_M3_X0` 45 (30); `W30_S_M3_X1` 34 (25);
  `W30_L_M2_X0` 62 (35); `W30_L_M2_X1` 46 (27); `W30_L_M3_X0` 19 (16); `W30_L_M3_X1` 15 (12); `W60_S_M2_X0` 67 (34);
  `W60_S_M2_X1` 47 (29); `W60_S_M3_X0` 27 (19); `W60_S_M3_X1` 18 (13); `W60_L_M2_X0` 45 (29); `W60_L_M2_X1` 27 (21);
  `W60_L_M3_X0` 15 (12); `W60_L_M3_X1` 7 (7). (v1 had 28–250 usable events per variant on the same tokens.)
- Family D (DEX buyers only) on OLD tokens: 0–4 events per variant; family C: 6–104.
- Reading: on OLD tokens alone, 7 of 16 primary variants would have fewer than 30 events, and family D is almost empty;
  the 150 NEW tokens are expected to add events, but several M = 3 / L variants may still end with "не перевірити"
  (PASS rule 7). The grid was **not** changed because of this: dropping cells after seeing their counts would be a
  choice made on the data, and a variant with too few events simply fails rule 7 without affecting the others except
  through m = 16 in BH.
This approximation covers OLD tokens only, uses v1's USD-dependent ACC records as the starting set (they were computed
from signal-day closes in v1, not here) and ignores the new linking and cross-token pass-through, which can only remove
more; NEW tokens add events. It is a feasibility indication, not a count builders must reproduce.

**Plan-review count (added at review; state counts only, no price, return or outcome read).** Script
`exports/big/whale_accum2/critic/critic_counts.js` (git-ignored), output `critic/critic_counts.json`. Same starting set
and approximations as above, plus the parts left out: cross-token pass-through PT_all (2.5) at d and at c; owners
computed on **addresses** with L1 over any token and first funding, L2 and L3 (4.4) instead of v1 entities (funders
without a cached code status tried both as private and as not private); retention compared exactly in BigInt. Results:
- PT_all removes 1,495 records at d and 210 more at c; **48,105** records confirmed (was 48,733); DEX 2,952, CEX 45,153.
- Linking: only 176 address pairs among the 1,760 v1 accumulators have a direct row ≥ 0.02% of supply; 602 first
  funders pass the static part of "private" (291 of them have no cached code status). L1–L3 change the event counts by
  at most 1 event in 3 variants (`W30_L_M3_X1` 15 → 14, `W30_S_M3_X1` 34 → 33, `W60_L_M2_X0` 45 → 44), with either code
  assumption. So on OLD tokens **owners ≈ wallets**: L2/L3 as written barely merge anything. This does not show that
  the v1 "one owner, several CEX withdrawals" problem is gone — only that same-day first withdrawals into fresh wallets
  are rare among these accumulators; hence the added purity diagnostic `sharedHotWallet` (10).
- Approximate `T*` from these events (rule of 1.6): 2024-10-01. The smallest of the four R/H/K1/K2 counts (PASS rule 2
  needs ≥ 15 in each): `W30_S_M2_X0` 50, `W30_S_M2_X1` 39, `W30_L_M2_X0` 30, `W60_S_M2_X0` 30, `W30_L_M2_X1` 22,
  `W30_S_M3_X0` 21, `W60_L_M2_X0` 21, `W60_S_M2_X1` 18, `W30_S_M3_X1` 15, `W60_L_M2_X1` 11, `W60_S_M3_X0` 11,
  `W30_L_M3_X0` 9, `W60_S_M3_X1` 7, `W30_L_M3_X1` 6, `W60_L_M3_X0` 6, `W60_L_M3_X1` 3. On OLD tokens alone 7 of 16
  primary variants cannot meet rule 2; NEW tokens must roughly double their events for them to become testable.
  The grid is again **not** changed (same reason as above).
- Not covered by either count: AGG with strict eligibility (4.5), evaluability re-check, and all NEW tokens (their ACC
  states need signal-day prices for the USD floors, which a reviewer did not compute).

### 1.3 Prices and the instrument of a day

As v1 §1.3 for all 255 tokens (SPOT/PERP series, segments, cuts and end types exactly as `PREREGISTRATION_ALT_BASE.md`
§1.2–1.3). Migration set M members in T2: AGIX, KEEP, MC, MFT, MKR, OCEAN (each + `USDT`). None of the 7 redenomination
bridges concerns T2. Every perp in T2 has `mult = 1` (checked at plan writing); a builder that finds `mult ≠ 1` aborts.

### 1.4 Token start, evaluable days

As v1 §1.4: `a_Y = max(18993, first_Y) + 90`; **evaluable** day d: `d ∈ [a_Y, 20786]`, `tradable(Y, d)`, `CS_d > 0`,
`SL_d <= S_d`. The watchlist (12) evaluates `d = 20787` with tradability of `d+1` relaxed.

### 1.5 Supply proxy

As v1 §1.5, including the self-issuer rule. At plan writing the self-issuer rule applies to BNT, EUL, MKR, ZETA; after
it, `SL_d > S_d` remains on 1,624 (EUL), 1,774 (MKR) and 1,765 (ZETA) days, which are therefore **not evaluable** (these
three tokens stay in T2 and in all counts; in practice they almost never signal or serve as controls). Builders
reproduce these counts in `meta.integrity`.

### 1.6 Periods, token halves, OLD/NEW, seeds

- **Split day `T*`:** v1 §1.6 rule applied to the union of the events of the **16 primary variants P0–P15** (5) with entry
  day `<= 20698`, deduplicated by (base, event day). One `T*` for all families and references.
- **Halves:** the 255 bases in 1.1 order, Fisher–Yates with `mulberry32(20261205)` exactly as v1 §1.6; first 128 → **K1**,
  remaining 127 → **K2**.
- **OLD / NEW:** fixed by v1 membership (1.1).
- PRNG `mulberry32` exactly as v1 §1.6. **Seed index `u`:** P: `u = v`; D: `u = 20 + v`; C: `u = 40 + v`; E: `u = 60 + v`;
  reference M1 (4.7): `u = 100 + ρ` (ρ = 0–7); reference LOOSE (4.7): `u = 120 + v`; reference NOHOLD: `u = 140 + v`;
  strict-market: `u = 200 + v`. Seeds: control (b) `mulberry32(1000000000 + 1000000·u + q)`; control (a)
  `mulberry32(1500000000 + 1000000·u + q)`; null `mulberry32(1800000000 + 1000·u + r)`; NEW-only null (8)
  `mulberry32(1850000000 + 1000·u + r)`; bootstrap `mulberry32(1900000000 + u)`. Abort if any run has ≥ 1,000,000 events.

## 2. Address classes

Throughout, "row" means a log row with `amount > 0` and `from ≠ to` (rows with amount 0 or self-transfers are ignored
everywhere, as v1). "Through d" means all rows with `day <= d`.

### 2.1 Static exclusion set `X_Y`

As v1 §2.1 rules 1–8, with the **v2 labels** of section 1 (known addresses except categories `fund` and
`public figure / politically connected`; POOL = all pools of v2 `lp_pools.json`; SINK = v2
`address_flags.candidate_exchange_sink = 1`; FWD_Y and MINTR_Y from v2 `per_token`; MULTI = v2
`top_receiver_tokens >= 10`; CODE: kind `contract`, or missing/`unknown` after stage 0b, in the union of the three code
files of section 1, later files overriding earlier ones in the order v1 `code_cache_wa.json`, v2 `code_cache.json`,
`code_cache_wb.json`). MULTI keeps the v1 value 10 although it now counts over 255 tokens: a larger count over more
tokens can only exclude more, and 2.3 now carries the main "busy address" test. Look-ahead in classification only, as
v1 §2.1 (accepted for the same reasons; `meta.lookahead` as v1).

### 2.2 Per-token hubs

As v1 §2.2: `HUB(x, d)` ⇔ `n_x(d) >= 1000` rows of token Y through d with x as `from` or `to`.

### 2.3 Cross-token activity caps "not a hub from the start" (new; causal)

Over **all 255 tokens together**, for address x through day d:
- `GT_x(d)` = number of rows (any token) with x as `from` or `to` (a mint received by x counts; x = ZERO is never
  evaluated);
- `GC_x(d)` = number of distinct addresses y ≠ ZERO that appear as the other side of such a row.

**GHUB(x, d)** ⇔ `GT_x(d) > 1000` or `GC_x(d) > 100`.
(These are exactly `cum_transfers` / `cum_counterparties` of `inputs/addr_day` at the last row with `day <= d`; builders
compute them from the logs and may reconcile against that file.)

Why these values (fixed a priori from how the two kinds of addresses work, not from outcomes): an exchange hot wallet or
OTC/market-making wallet pays out to and receives from many different customers, so it passes 100 distinct
counterparties within days of starting; a key-controlled investor wallet deals with a handful of exchange hot wallets,
DEX pools/routers and its own wallets — tens of counterparties even over years and many tokens — so 100 gives a 2–3×
margin. 1,000 transfers is the v1 per-token hub level, now counted across all tokens and with no grace period (v1 let an
unlabelled exchange wallet count as a whale until its 1,000th transfer in that one token). Being cumulative, the caps
never "forgive": once exceeded, x is excluded on that day and all later days.

### 2.4 Market counterparties and buy-source families

`MKT_Y(t)` exactly as v1 §2.3 (known {exchange, dex, market maker} ∪ SINK ∪ FWD_Y ∪ POOL ∪ {y : HUB(y, t−1)}), with v2
labels. It is split into two disjoint source classes:
- **DEXSRC_Y(t)** = POOL ∪ known `dex` ∪ {y : HUB(y, t−1) and code kind(y) = `contract`} (pools, routers, aggregators);
- **CEXSRC_Y(t)** = MKT_Y(t) \ DEXSRC_Y(t) (known exchanges, market makers, sinks, forwarders, and hubs whose code kind
  is `eoa`, `eoa_7702_delegated`, missing or `unknown` — exchange hot wallets are key-controlled).

Strict market (reference only): MKT without the hub term, as v1.

### 2.5 Pass-through filter (new; causal)

Exchange class **EXC_Y** = known `exchange` ∪ SINK ∪ FWD_Y (identical to classes 1–3 of `inputs/ex_flows`).
- Per token: `IN_Y(x, d)` = Σ amounts of rows of Y through d with `to = x` (all senders, mints included);
  `OX_Y(x, d)` = Σ amounts of rows of Y through d with `from = x` and `to ∈ EXC_Y`. Exact BigInt.
  **PT_Y fails** ⇔ `IN_Y > 0n` and `2n·OX_Y >= IN_Y` (exact BigInt).
- Across tokens: for each row of any token Z on day t with `CS_Z(t) > 0`, share `s = Number(amount) / Number(CS_Z(t))`.
  `SIN_x(d)` = Σ s over rows through d with `to = x` (all tokens); `SOX_x(d)` = Σ s over rows through d with `from = x`
  and `to ∈ EXC_Z`. Summation order: per token in file order, then the per-token cumulative values at d summed over
  tokens in ascending base order (double precision). **PT_all fails** ⇔ `SIN > 0` and `SOX >= 0.5 · SIN`.

Why 50% (a priori): the question is about wallets that **accumulate and hold**; a wallet that has already sent half or
more of everything it ever received to exchanges is, by its own history, a conduit (OTC desk, market maker, exchange
sub-wallet) or a trader who distributes, not a holder. 50% is the natural "more out than kept" line; the v1 audit used
80% for a **future** 90-day return, which cannot be used causally.

Causality note (added at plan review): the amounts and their cumulation are strictly causal (rows through d only), but
membership of a counterparty in EXC_Y uses the static labels of 2.1 (SINK and FWD_Y are built from the whole window;
known exchanges are today's labels) — the same classification look-ahead as v1's `EX_Y`, applied to counterparties. It
can only mark more outflows as "to an exchange", so it can only exclude more wallets (PT_Y, PT_all) or fail more hold
confirmations (4.3 condition 3); it never uses a price or anything a token did later. The same applies to the
`known exchange ∪ SINK` test of L3 (4.4) and to the private-funder test of 2.8 (there it can only remove links, i.e.
give more owners). A deposit address (FWD) forwards within 48 h of receiving, so for the typical case the label would be
known two days after the outflow; this is accepted and not corrected.

### 2.6 Single-wallet share cap (new)

**CAP fails** ⇔ `Number(L_x(d)) / Number(CS_d) > 0.05`. Why: v1 counted unlabelled exchange wallets holding 41–64% of
supply as whales; above 5% of total supply sit exchanges, treasuries, team, vesting and market makers; an outside
investor holding more than 5% of a Binance-listed token is rare, and excluding it makes the test stricter, not easier.

### 2.7 Strict eligibility

**SE(x, d)** ⇔ `x ∉ X_Y` (rules 1–8) and not HUB(x, d) and not GHUB(x, d) and not PT_Y fails and not PT_all fails and
not CAP fails (all evaluated with data through d).

### 2.8 Private first funders (for linking, 4.4)

For token Z and address x: the **first funder** `FF_Z(x)` = `from` of the first row of Z (file order) with `to = x`, on
day `t0_Z(x)` (as `inputs/first_funder`). `FF_Z(x) = f` is **private** if: f is not a mint source of Z (ZERO, or Z's
contract for a self-issuer); `f ∉ X_Z` rules 1–7; not HUB_Z(f, t0); not GHUB(f, t0); and f's code kind (2.1 order) is
`eoa` or `eoa_7702_delegated`.

### 2.9 Stage 0 (shared, before the main runs)

- **0a — lists.** Each builder computes:
  - `U2_Y` = v1 §2.4 stage 0a definition over T2 with v2 labels (rules 1–7 only; lower-bound balance ≥ 0.1% of `CS`
    on some day with exact run-minimum method; not HUB at that run start). U2 = union, ascending.
  - `HB` = every address that is HUB in some token on some day (n ≥ 1000 rows in one token), ascending.
  - `FUN` = every address f such that, counting over all tokens Z, f is `FF_Z(x)` (2.8) for **at least two distinct**
    addresses x of U2, where for each such (Z, x) f is not ZERO, not a mint source of Z and not in `X_Z` rules 1–7;
    ascending.
  - Writes `analysis/whale_accum2/U2_<X>.json` = `{U2:{count, sha256}, HB:{count, sha256}, FUN:{count, sha256},
    perToken:{base: |U2_Y|}}` (sha256 of `list.join("\n")`). A and B must agree exactly before 0b runs.
- **0b — code status.** Builder A writes `analysis/whale_accum2/wb_code.js`, reviewed by B before it runs, for
  U2 ∪ HB ∪ FUN minus addresses already in the code files of section 1. Method, servers, batching, pauses, retries and
  classification exactly as v1 §2.4 0b (`0x` → `eoa`; exactly 23 bytes starting `0xef0100` → `eoa_7702_delegated`; else
  `contract`; still failing → `unknown`). Output `exports/big/whale_accum2/code_cache_wb.json` + log. If `unknown` > 1%
  of the queried addresses, stop and report. No captcha, login or key; if any server asks for one, stop and report.

## 3. Balances and daily flows (per token Y, per address x)

As v1 §3 (`F_x`, `m_x`, lower-bound `L_x = F_x − m_x`, `NET_x(t)`, `BUY_x(t)` with MKT of 2.4, exchange set
`EX_Y = EXC_Y`, `EXF(d, W)`, numeric forms). Added per address and day: `IN_Y`, `OX_Y` (2.5), and the gross market
inflows by source `GD_x(t)` = Σ amounts received from DEXSRC_Y(t), `GC_x(t)` = Σ amounts received from CEXSRC_Y(t).

## 4. Strict whales, accumulation, confirmation, owners, signal

On evaluable day d of token Y, window `W ∈ {30, 60}` = days `d−W+1 … d`.

### 4.1 WHALE* and ACC*

**WHALE*(x, d):** SE(x, d) and (`L_x(d)/CS_d >= 0.0025` or `L_x(d)` in USD at `c_d >= 250,000`).
**ACC*(x, d; W, tier):** v1 §4 ACC conditions 1–5 with WHALE* in place of WHALE (same NQ, BM, buy-day and no-dominant-day
rules; tiers S `p = 0.001`, `U = 100,000`; L `p = 0.0025`, `U = 250,000`).

### 4.2 Source family of an accumulator

With `GDW = Σ_{t ∈ W} GD_x(t)`, `GCW = Σ_{t ∈ W} GC_x(t)` (BigInt): x is a **DEX buyer** if `GDW >= GCW`, else a
**CEX-withdrawal holder** (`GDW + GCW > 0` always holds because BM > 0).

### 4.3 Hold confirmation (new; causal)

Confirmation day `c = d + 30`. **CONF(x, d; W, tier)** ⇔ ACC*(x, d; W, tier) and all of:
1. `c <= 20787`;
2. for every day `t ∈ [d+1, c]`: `F_x(t) − F_x(d−W) >= 0.8 · NQ_x(d)` (BigInt compare `5·(F_x(t) − F_x(d−W)) >= 4·NQ`);
3. `OX_Y(x, c) − OX_Y(x, d) <= 0.2 · NQ_x(d)` (BigInt: `5·Δ <= NQ`): at most a fifth of the accumulated amount was sent
   to exchange-class addresses during the 30 days, even if refilled;
4. SE(x, c).

Why 30 days (a priori): exchange-internal moves, OTC settlement and market-maker inventory turn over in days to a few
weeks; 30 days equals the shorter v1 window, so a pattern counts only if the position outlives a full accumulation
window. Entry is only after c, so nothing after the entry is used.

### 4.4 Owners (linking; new rules L2, L3)

For family F ∈ {P, D, C} the node set is `CA_F(d)` = addresses with CONF(x, d; W, tier) whose source family (4.2) is in
F (P = both). Two nodes x, y are joined by an edge if any of:
- **L1 (direct transfer, any token):** some row of any token Z on a day `t <= c` between x and y (either direction) with
  `CS_Z(t) > 0` and `Number(amount)/Number(CS_Z(t)) >= 0.0002`; or x is `FF_Z(y)` or y is `FF_Z(x)` for some Z with
  `t0 <= c` (any amount);
- **L2 (shared private funder):** some f with `f = FF_Z(x) = FF_Z'(y)` (Z, Z' any tokens, possibly different), both
  private (2.8) and both first-funding days `<= c`;
- **L3 (co-withdrawal):** `FF_Y(x) = FF_Y(y) = e` with `e ∈` known `exchange` ∪ SINK, `t0_Y(x) = t0_Y(y)` (same UTC
  day) in `[d−W+1, d]`, `CS_Y(t0) > 0` and both first amounts satisfy `Number(amount)/Number(CS_Y(t0)) >= 0.0002`.
**NO_F(d)** = number of connected components of this graph (components may chain through nodes; no chains through
non-nodes). Why L3: one person withdrawing from one exchange into several fresh wallets on the same day is the v1
"several whales" error; two unrelated customers of the same hot wallet each withdrawing ≥ 0.02% of a token's supply on
the same day can also be merged — this errs towards fewer whales, i.e. stricter.

### 4.5 Group conditions

`LH(d)`, `AGG(d)` as v1 §4 with "eligible" replaced by SE (strict eligibility at d, and at `d−W` for the second term).
Exactly (clarified at plan review): `LH(d) = {x : (SE(x, d) and L_x(d)/CS_d >= 0.0025) or (SE(x, d−W) and
L_x(d−W)/CS_{d−W} >= 0.0025)}` (second term false if `d−W < first_Y` or `CS_{d−W} <= 0`); `AGG(d) = Σ_{x ∈ LH(d)}
(F_x(d) − F_x(d−W))`. So a large holder who was strictly eligible at `d−W` and then sold into exchanges (and therefore
fails PT_Y/PT_all or becomes a hub by d) **stays** in AGG with its negative flow; requiring SE at d for everyone would
silently drop exactly those sellers and push AGG up.
`EXF(d, W)` as v1 with `EX_Y = EXC_Y`. LH, AGG and EXF do not depend on the family (P, D, C, E use the same values).

### 4.6 Signal

Underlying condition on evaluable day d: **UND_{F,v}(d)** ⇔ `NO_F(d) >= M` and `AGG(d)/CS_d >= 0.5·M·p` and (if X on)
`EXF(d, W)/CS_d <= −0.5·M·p`.
**Confirmed signal** on day c: **SIG*_{F,v}(c)** ⇔ c is evaluable and `UND_{F,v}(c − 30)` (which requires `c − 30` to be
an evaluable day too, since UND is defined only on evaluable days). Family E uses the owners `NO_P` of family P.
Episodes, events, cooldown, entry (`e = c + 1`, open of the instrument of day c) exactly as v1 §5 on the SIG* series.

### 4.7 Variants (fixed)

Variant index `v = ((w·2 + τ)·2 + μ)·2 + ξ` exactly as v1 §4.1 (W 30/60, tier S/L, M 2/3, X off/on). Ids
`<F>_W{30|60}_{S|L}_M{2|3}_X{0|1}`.

| Family | Variants | Multiple-testing | Can PASS? |
|---|---|---|---|
| **P** primary (DEX + CEX-withdrawal holders) | 16 | BH q = 0.05 over these 16 | **yes (only these)** |
| **D** DEX buyers only | 16 | own BH over 16 | no — secondary |
| **C** CEX-withdrawal holders only | 16 | own BH over 16 | no — secondary |
| **E** exploratory post-hoc: P plus "price did not rise during accumulation" (`c_d / c_{d−W} <= 1.10` at the underlying day d, same instrument rule as v1 §4.2; unknown → not signalled) applied inside SIG* before episodes | 16 | own BH over 16 | no — **post-hoc idea from v1 results** |

**Exactly 16 variants can PASS; BH for them uses m = 16.** D and C are reported with every statistic and the PASS
conditions evaluated as "would meet the rule" (never "passed"); E likewise, always labelled «знайдено заднім числом».

References (descriptive only; not in BH or PASS; cannot change the plan):
- **M1** (8): P with M = 1, id `P_W.._..M1_X.`, `ρ = (w·2 + τ)·2 + ξ`. Shows one strict whale vs several.
- **LOOSE** (16): the v1 definitions (v1 §2–4: eligible / WHALE / ACC / NE, no 2.3–2.6, no confirmation, no L2/L3) on
  T2 with v2 labels. Shows what the strictness changes, on the same 255 tokens; also feeds purity (10).
- **NOHOLD** (16): P without 4.3 (signal on the evaluable day d itself, entry d+1; owners over ACC* nodes with c = d
  in 4.4). Separates the effect of the
  30-day delay. Part-1 statistics only (7), no null, no portfolio.
- **Strict market** (16): P with the hub term removed from MKT (and therefore from DEXSRC/CEXSRC). Part-1 statistics only.
M1 and LOOSE get the statistics of 7 and the portfolio of 9 (no null); none of the references gets a null.
Five-whale references of v1 are dropped: in v1 they had 2–29 events per variant before the stricter rules.

## 5. Events

As v1 §5 on SIG*_{F,v} (episode gap ≤ 30 days; 90-day cooldown; entry row = row `c+1` of the instrument of day c).

## 6. Outcomes

As v1 §6 (X_90 primary; X_30, X_180, net_H, Hit2_180, Death180, stressed descriptive; 0.15% per side, perp funding).

## 7. Comparisons and statistics

As v1 §7 with T2 and SIG*:
- **Control (b):** tokens `Z ≠ Y` of T2 with c evaluable for Z, `SIG*_{F,v}` false for Z on every day of `[c−30, c]`,
  liquidity pct present; seed (u, q); nearest 5 by `|pct_Z − pct_Y|`.
- **Control (a):** days `c'` of Y with `60 <= |c' − c| <= 180`, evaluable, `SIG*_{F,v}` false on `[c'−30, c']`.
- Per-event differences, two-way cluster-robust t (token, month), one-sided p, bootstrap CI, BH, rates: as v1 §7.3–7.4.
- **Subsets** (same events, no new draws): R, H, K1, K2, **OLD, NEW**; descriptive: year, liquidity quartile, born vs
  older, spot vs perp, price context (v1 §4.2 at the underlying day d), delisted vs not, source mix (share of NQ from DEX
  buyers).
- **Base rates** (as v1 §7.5) per family and variant, plus: number of WHALE* per evaluable token-day (median, 90th);
  share of token-days with NO_P ≥ 1/2/3; counts of ACC* records, CONF records and the failure reason of every ACC*
  record that is not confirmed (first failing of 4.3 conditions 1–4, in that order); counts of addresses removed at
  ACC level by each strict rule (GHUB, PT_Y, PT_all, CAP) relative to the LOOSE reference.

## 8. Null (100 replicates)

As v1 §8 on each P, D, C and E variant (null seed of 1.6). Additionally, **NEW-only null** for P: the same replicate
construction restricted to NEW tokens with `M_Y >= 360` and NEW-only `T_real` (seed `1850000000 + 1000·u + r`);
`p_null_new` reported.

## 9. Portfolio

As v1 §9 (cells, rules, EW, BTC, EW_x, metrics) over T2, for every P, D, C and E variant, with one added cell:

| Cell | Tokens | Start | End |
|---|---|---|---|
| R | all 255 | 2022-04-01 | `T* − 1` |
| H | all 255 | `T*` | 2026-11-30 |
| K1 | K1 | 2022-04-01 | 2026-11-30 |
| K2 | K2 | 2022-04-01 | 2026-11-30 |
| **NEW** | the 150 NEW tokens | 2022-04-01 | 2026-11-30 |

## 10. Purity diagnostics (mandatory, descriptive; future information allowed only here)

Computed by both builders for every event of every P, D, C, E and LOOSE variant, over the event's accumulator nodes
(for P/D/C/E: `CA_F(d)`, d = c − 30; for LOOSE: the v1-rule ACC addresses at the event day d, with c = d below),
weights `NQ_x(d)`. For each event:
- `fromEx90`: share of Σ NQ held by addresses whose gross inflow of Y in the window from known `exchange` ∪ SINK is ≥ 90%
  of their gross inflow of Y in the window (v1 audit definition `from_sink_or_cex_ge90`);
- `freshCex`: same, restricted to addresses whose first inflow of Y is in the window;
- `returned90`: share of Σ NQ held by addresses that sent `>= 0.8·NQ_x` of Y to EXC_Y on days `d+1 … d+90` (v1 audit
  `pass_through_90d`); and `returned90_afterEntry`: the same over days `c+1 … c+90`;
- `dexBuyer`: share of Σ NQ held by addresses whose window inflow from POOL ∪ known `dex` ∪ per-token hubs is ≥ 50% of
  their window inflow (v1 audit definition); and the 4.2 DEX/CEX split as share of NQ;
- `laterHub`: share of Σ NQ held by addresses that become HUB (any day ≤ 20787) or GHUB (any day ≤ 20787);
- `owners` (NO_F at d), `wallets` (|nodes|), wallets per owner (max, mean), max `L_x(d)/CS_d` among nodes.
- `sharedHotWallet` (added at plan review): 1 if at least two different owners (components of 4.4) have the **same**
  address as their largest CEXSRC_Y sender in the window (largest Σ amount received, ties by address) and received from
  it on at least one common UTC day in the window; else 0. Descriptive: it flags events where unlinked "owners" may
  still be one person withdrawing from one exchange in several steps (not gated; changes nothing).
Per variant: event-level means and the share of events in which each flag holds a majority (share ≥ 0.5). Per family:
the same over the union of its events deduplicated by (base, c) (for each (base, c) the record of the lowest variant
index). Output `analysis/whale_accum2/purity_<X>.json`, with the v1 audit reference numbers (755/884 majority
`fromEx90`, 529/884 `returned90`, 84/884 `dexBuyer`) copied for comparison.

**Definition validity gate (fixed now; revised at plan review):** over the deduplicated P events (entries ≤ 20698), the
strict definition is said to "capture holders" only if the share of events with a `returned90_afterEntry` majority is
≤ 20% **and** with a `laterHub` majority is ≤ 10%. (The plan first used `returned90`, days d+1…d+90; but the hold
confirmation 4.3 already caps exchange outflows at 20% of NQ on days d+1…d+30 for every node, so a third of that
window is made "clean" by construction and the gate would be easier to meet than v1's 60%. Days c+1…c+90 are not
constrained by any rule. `returned90` is still reported and compared with v1's 529/884.)
`fromEx90` and `freshCex` are **expected to stay high** (family C — withdraw from an exchange and hold — is a legitimate
part of the question and was 94% of the confirmed records in the feasibility count of 1.2); they are reported, not gated. If the gate fails, the report says plainly that the definition still captures mostly exchange
plumbing, and no P variant is proposed for paper trading even if it passes. The gate uses future information and
therefore never changes which events exist; it only qualifies the conclusion.

## 11. PASS rule (fixed in advance; as v1 §10)

A primary variant `P_v` passes only if **all** hold:
1. **Pooled vs (b):** `m_b > 0` on X_90 and BH-significant (q = 0.05, m = 16, over P0–P15).
2. **Stability vs (b):** `m_b > 0` in each of R, H, K1, K2, each with ≥ 15 usable events.
3. **Same token (a):** `m_a > 0` pooled and in H (H ≥ 15 usable events).
4. **Null:** `p_null <= 0.05`.
5. **Not three coins:** in H, `m_b > 0` after removing all events of the 3 tokens with the largest Σ`δ^b_q` in H (ties by
   base); H events from fewer than 4 tokens → fail.
6. **Portfolio:** CAGR(v) > CAGR(EW) in each of R, H, K1, K2; H CAGR(v) > 0; H stressed CAGR(v) > H CAGR(EW);
   H CAGR(v) > H CAGR(EW_x).
7. **Activity:** ≥ 30 usable events (vs b) pooled from ≥ 10 tokens.

**NEW-token confirmation** (reported for every P variant; required before any PASS variant is proposed for a paper
plan): on NEW tokens only, `m_b > 0` with ≥ 15 usable events, one-sided `p < 0.05` (cluster t of 7, NEW events only,
uncorrected), `p_null_new <= 0.10`, NEW-cell CAGR(v) > NEW-cell CAGR(EW), and NEW-cell CAGR(v) > NEW-cell CAGR(EW_x).
A PASS without it is reported as «пройшло, але не підтвердилось на нових монетах».
Clarified at plan review: the small-sample rule of v1 §7.4 applies unchanged to the NEW-only t (if `n < 30`,
`G_tok < 10`, `G_mon < 10` or `V = 0`: t null, p = 1). So the p condition in practice needs **≥ 30 usable NEW events from
≥ 10 NEW tokens in ≥ 10 months**; "≥ 15" alone is not enough. EW_x was added for the same reason as in v1's review:
with few events the portfolio is mostly cash, and cash beats an equal-weight altcoin basket in a falling market without
any skill.
**«Корисно для власника»** (PASS variants only): also H CAGR(v) > H CAGR(BTC) and H max DD(v) not deeper than EW's.
**Lenient tier** (reported as «не пройшло»): as v1 (`p < 0.05` uncorrected with `m_b > 0`; `m_b > 0` in R and H;
`p_null <= 0.10`).
Nothing in D, C, E, references, subsets, other outcomes, purity or the watchlist may change, add or drop variants. A D,
C or E variant that "would meet the rule" can at most motivate a separate new plan written in advance.

## 12. Watchlist «Де справжні кити набирають зараз» (descriptive)

`analysis/whale_accum2/watch_<X>.json`, state at the close of 2026-11-30 (day 20787, tradability of day+1 relaxed), for
all P, D, C, E variants and M1 references: (i) **confirmed:** tokens with SIG* on 20787 or an episode whose last SIG* day
is in `[20757, 20787]`; (ii) **pending confirmation (not a signal):** tokens with `UND` true on some day in
`[20758, 20787]` whose confirmation day is after 20787, with the hold status so far. Fields as v1 §11 plus per address:
family (DEX/CEX), owner id, GT, GC, PT_Y, PT_all, first funder, Etherscan link
`https://etherscan.io/token/<contract>?a=<address>`. Same warnings as v1 §11; if no P variant passed, the list shows only
tokens matching a pattern that **did not** beat its controls.

## 13. Builders, outputs, determinism, reconciliation

Builders write `analysis/whale_accum2/wb_A.js` and `analysis/whale_accum2/wb_B.js` from this text only, without seeing
each other's code. Usage `node --max-old-space-size=40000 analysis/whale_accum2/wb_<X>.js --stage=U|main`. Large outputs
go to `exports/big/whale_accum2/out/` (git-ignored).

| File | Content |
|---|---|
| `analysis/whale_accum2/U2_<X>.json` | stage 0a (2.9) |
| `analysis/whale_accum2/events_<X>.json` | meta (plan name, input hashes, integrity of 1.2 and 1.5, universe, instruments/segments with end types, halves, OLD/NEW, `T*` with quarterly counts, lookahead counts, strict-rule removal counts of 7, run time); per family/variant/reference: base rates of 7; event list `(q, base, d_und, c, e, instrument, P0, NO, wallets, AGG, EXF, period, half, oldnew, price_context)` |
| `exports/big/whale_accum2/out/signals_<X>.csv.gz` | every SIG* day: `family,id,base,c,d_und,NO,agg_pct,exf_pct` (for NOHOLD and LOOSE the signal day in `c`, `d_und` = same) |
| `exports/big/whale_accum2/out/acc_<X>.csv.gz` | every ACC*(x, d) per (W, tier): `W,tier,base,d,address,family,NQ_raw,BM_raw,buy_days,L_raw,cs_raw,GT,GC,conf,conf_fail,owner_P,owner_D,owner_C` (`conf` 0/1; `conf_fail` = first failing 4.3 condition or empty; owner ids = smallest address of the component, per family, among confirmed nodes, empty otherwise) |
| `exports/big/whale_accum2/out/events_<X>.csv.gz` | as v1 `events` with `family` column; roles event / ctl_a / ctl_b |
| `analysis/whale_accum2/results_<X>.json` | per family and variant (index order) and references: `n, G_tok, G_mon, m_b, t, p, ci, bh, m_a, t_a, p_a`, subsets (incl. OLD/NEW), rates, other outcomes; BH k* per family; PASS / NEW-confirmation / корисно / lenient with the reason for every failed condition; D/C/E "would meet" flags |
| `analysis/whale_accum2/null_<X>.json` | per P/D/C/E variant: 100 `T_r`, event counts, `T_real`, min/median/95th/max, `p_null`; for P also the NEW-only null |
| `analysis/whale_accum2/portfolio_<X>.json` | per variant × cell (R, H, K1, K2, NEW): metrics of v1 §9.4, main and stressed, EW_x; EW and BTC per cell |
| `exports/big/whale_accum2/out/positions_<X>.csv.gz` | as v1 |
| `analysis/whale_accum2/purity_<X>.json` | section 10, incl. the validity gate result |
| `analysis/whale_accum2/watch_<X>.json` | section 12 |

- Numbers: as v1 §12 (8 decimals; t 4 decimals; decisions on unrounded values; raw quantities as decimal strings).
- Determinism: only the seeds of 1.6; tokens in 1.1 order; rows in file order; days ascending; exact BigInt sums; float
  sums in the orders stated (2.5, v1 §12); no `Math.random`, no date-dependent logic except `meta.run_time`.
- Runtime target: stage U ≤ 1.5 h; main ≤ 6 h per builder (122.5 M rows). Suggested structure: one cross-token pass
  for GT/GC/SIN/SOX/first funders/edges of U2 ∪ FUN addresses (store per-address change days only), then per token the
  v1 streaming pass, then the day loop over U2 addresses.

**Reconciliation (A vs B):** integrity counts, self-issuers, `SL > S` days and input hashes identical; `meta.lookahead`
identical; U2, HB, FUN identical (before 0b); `T*` and quarterly counts identical; `signals` and `acc` byte-identical
after sorting; event lists and all control picks identical; per variant `n, G_tok, G_mon` exact; `m_b, m_a`, rates within
1e-12; t within 1e-7; p within 1e-6; BH k* and sets identical per family; null `T_r` within 1e-12 and `p_null` identical;
portfolio position lists identical, CAGR (incl. EW_x) and max DD within 1e-9 (relative); purity per event within 1e-9 and
gate result identical; PASS / NEW-confirmation / корисно / lenient / would-meet lists identical; watchlists identical.
A pass-through decision (2.5) or share decision that differs between A and B only through floating-point summation
order is traced and recorded; the order of 2.5 is binding. Optional cross-check against `inputs/` (section 1) for a
random sample of 40 addresses (GT, GC, IN/OX, first funders) is reported. The results report
(`RESULTS_WHALE_ACCUM_2_UA.md`, Ukrainian, plain) is written only after A and B agree and must include the purity
section, the NEW-token section and the watchlist.

## 14. What we report if nothing passes

As v1 §13, plus: purity before/after (LOOSE vs P), the validity gate, NEW-token statistics, D vs C, the effect of the
hold delay (NOHOLD), and E clearly labelled post-hoc. "Nothing passed" is written as clearly as a pass would be.

## 15. Changes versus v1 and why

| Item | v1 | v2 | Why |
|---|---|---|---|
| Tokens | 105 | 255 (105 OLD + 150 NEW) | more data; NEW is an untouched sample |
| Labels | v1 labels (105 tokens) | v2 labels (255 tokens), same algorithm | built over all tokens |
| Busy-address rule | HUB: 1,000 rows in this token | HUB **and** GHUB: > 1,000 rows or > 100 counterparties across all tokens, from day one | v1 let unlabelled exchange wallets be whales until their 1,000th transfer |
| Share cap | none | `L/CS <= 5%` per wallet | v1 whales held up to 41–64% of supply |
| Pass-through | none | PT_Y and PT_all < 50% (causal) | 60% of v1 events were returned to exchanges |
| Hold | none | 30-day hold confirmation, entry after it | separates holding from transit without look-ahead |
| Owners | direct transfers ≥ 0.02% in the same token | + any token, + direct first funding, + shared private funder, + same-day co-withdrawal | one person's several CEX withdrawals counted as several whales |
| Large-holder group (AGG) | eligible | strictly eligible | consistency with the whale definition |
| Source families | none | D and C secondary families | owner asked; v1 had only 10% DEX buyers |
| Purity | post-hoc audit | mandatory, both builders, with a validity gate fixed now | to show whether the definition captures holders |
| References | M1, M5, strict market, price context | M1, LOOSE, NOHOLD, strict market; M5 dropped | M5 had 2–29 events in v1 even before stricter rules |
| Exploratory | price-context subsets (descriptive) | family E with own BH, post-hoc label, cannot pass | v1's "flat/down" observation was found after results |
| Portfolio cells | R, H, K1, K2 | + NEW | separate evidence on the fresh sample |
| NEW-token confirmation | — | required before any paper proposal | only fresh evidence |
| Seeds | u 0–215 | u ranges of 1.6 (non-overlapping) | more runs |

Unchanged: windows 30/60, tiers S/L with their USD floors, buy-day and no-dominant-day rules, M ∈ {2, 3}, X condition,
WHALE size thresholds, episodes and cooldown, entries, outcomes 30/90/180, controls (a)/(b), null construction, BH
(q = 0.05, m = 16), portfolio rules and benchmarks, PASS rule 1–7, costs 0.15% per side.

## 16. Honest caveats (written in advance)

1. All v1 caveats (v1 §14) still apply: Ethereum only, CEX/OTC invisible, Safe multisigs excluded, pre-2022 balances
   unknown for older tokens, supply proxy is total supply, thin coins may cost more than 0.15% per side, many earlier
   tests in this project not corrected for here (Wyckoff 0/780, confluence 0/1,536, clusters 0/80, alt-base 0/32,
   whale v1 0/16).
2. **Cold exchange wallets** that receive rarely, hold, and stay under 5% pass all causal rules; the validity gate (10)
   measures how much this matters but cannot remove them causally.
3. **Activity caps count only the 255 tokens.** A wallet busy in other tokens or in ETH looks quieter here than it is.
4. **First funder = first inflow of a token,** not who funded the wallet with ETH (ETH transfers are not in the data),
   so many same-owner wallets are not linked; L3 may merge unrelated customers of one exchange (stricter).
5. **Strictness removes real whales too:** active funds with > 100 counterparties, holders who once sold half via an
   exchange, holders above 5%. Fewer events → more "не перевірити".
6. **The 30-day hold delays entry;** a rise in those 30 days is missed by design (NOHOLD shows the size of this effect,
   descriptively).
7. **OLD tokens were seen in v1.** Thresholds were fixed without looking at any v1 outcome by subset, but the people
   writing this plan know v1's results; only NEW is untouched. The feasibility counts of 1.2 used v1 states (no prices
   computed here, no outcomes looked at) and changed no threshold.
8. **Labels are static and partly look-ahead** (forwarders, sinks, MULTI, mint recipients, code status), as v1; 43 of
   the top-150 candidate exchange sinks have no page name (Etherscan not contacted in v2).
9. **EUL, MKR, ZETA** have `SL > S` on almost all days and are practically not evaluable.
10. **Liquidity coverage is uneven:** top quartile 46 of 70 tokens (the heaviest liquid tokens are missing), which fits
    the low-cap question but limits liquid-token comparisons.
11. (Added at plan review.) **The hold check is per wallet.** A real whale that moves its coins from the withdrawal
    wallet to its own cold wallet within 30 days fails retention (4.3 condition 2) even though the owner still holds;
    linking (4.4) is not used to pool retention across an owner's wallets. This makes the test stricter, not easier.
12. (Added at plan review.) **"DEX source" includes every hub contract** (2.4): staking, vesting or bridge contracts with
    ≥ 1,000 transfers in the token count as DEX sources, so family D can contain unstaking/claims, and the D/C split is
    approximate. Family D is secondary and cannot pass.
13. (Added at plan review.) **Activity caps start on 2022-01-01.** GT/GC count only rows in the window; a wallet that
    was busy before 2022 starts from zero (an exchange wallet still crosses 100 counterparties within days).
14. (Added at plan review.) **PT_all adds supply shares of different tokens.** A wallet that once received and later
    sold a large share of a tiny token on an exchange can be excluded as "pass-through" in every other token; this
    removes some genuine investors who also trade (stricter). Its effect is counted in the review addendum below.

## Зміни після запису (до розрахунків)

Немає.

## Зміни після рецензії плану (до розрахунків)

Рецензент (05.12.2026) перечитав план і перевірив його на даних. **Жодних цін, прибутковостей чи порівнянь із
контролями не рахувалося і не читалося.** Що рахувалося: лише кількості — скільки записів «кит набирає» з першої
перевірки (105 старих монет) лишається після всіх нових правил, включно з тими, які автор плану в своєму підрахунку
пропустив (перевірка «транзиту» по всіх монетах разом і нове об'єднання гаманців одного власника). Робочі файли — у
`exports/big/whale_accum2/critic/` (не в git).

Перевірено і **не змінено** (усе гаразд):
- Усі нові правила «хто кит» дивляться лише в минуле: кількість переказів і контрагентів, «транзит», частка 5%,
  30 днів утримання, об'єднання гаманців — усе рахується по днях до сигналу включно, вхід — наступного дня після
  підтвердження. Заглядання вперед лишилось тільки в мітках «біржа / депозитна адреса» (як і в першій перевірці); воно
  може лише відкинути більше гаманців, а не додати.
- Пороги (1 000 переказів, 100 контрагентів, 5%, 50%, 30 днів, 80% / 20%) не підібрані під результати першої перевірки:
  у скрипті автора вони записані як сталі, і результатів (прибутковостей) він не читав.
- Рівно 16 варіантів можуть «пройти», поправка на 16; додаткові групи не можуть «пройти»; правило зарахування — як у
  першій перевірці.

Що змінено і чому:
1. **Перевірка «чистоти» тепер дивиться на 90 днів після входу, а не після сигналу.** Правило «утримання 30 днів» уже
   само забороняє повертати на біржу більше 20% у перші 30 днів після набору. Тому стара мірка («за 90 днів після
   сигналу») третину часу була б «чистою» за побудовою і пройти поріг 20% було б легше, ніж чесно. Тепер поріг 20%
   рахується за 90 днів **після входу**, коли жодне правило нічого не забороняє. Стара мірка теж показується.
2. **Підтвердження на нових монетах стало суворішим і чіткішим.** (а) Додано умову: портфель на нових монетах мусить
   обігнати не лише «усі монети порівну», а й такий самий кошик із тією ж часткою грошей у ринку (інакше портфель, що
   переважно стоїть у доларі, легко «виграє» в падаючому ринку). (б) Записано прямо: статистика рахується лише якщо
   подій ≥ 30 з ≥ 10 монет (так було й у першій перевірці), тож «≥ 15 подій» самі по собі не достатні.
3. **Уточнено «великі власники разом у плюсі».** Великий власник, який був «чистим» на початку вікна, а потім продав на
   біржу (і через це перестав бути «чистим»), **лишається** в підрахунку зі своїм мінусом. Інакше з групи випадали б саме
   продавці, і група виглядала б кращою, ніж є.
4. **Дрібні уточнення без зміни суті:** день набору теж мусить бути придатним днем; пошукова група «без попереднього
   росту» рахує власників так само, як головна; випадкові зсуви беруть монети з довжиною придатного періоду ≥ 360 днів
   (як у першій перевірці).
5. **Додано показник `sharedHotWallet`** (лише для звіту): чи двоє «різних власників» брали монети з того самого
   біржового гаманця в той самий день. Причина — див. нижче, пункт про об'єднання гаманців.
6. **Нові застереження:** утримання рахується по кожному гаманцю окремо (кит, що переклав монети на свій інший гаманець,
   не пройде — тест від цього суворіший); «покупка на DEX» включає й зняття зі стейкінгу великих контрактів (тому група
   «лише DEX» приблизна); лічильники переказів починаються з 01.01.2022; перевірка «транзиту по всіх монетах» додає
   частки різних монет і може відкинути справжнього інвестора, що продає інші монети через біржу.

Що показав підрахунок (лише кількості, старі 105 монет):
- Перевірка «транзиту по всіх монетах» прибирає мало: 1 705 записів із ≈ 80 тис.; підтверджених записів 48 105 (у автора
  48 733). Покупців з DEX серед них лише ≈ 6%.
- Нове об'єднання гаманців одного власника майже нічого не змінює: мінус 1 подія у 3 варіантах із 16. Тобто на старих
  монетах «власник» ≈ «гаманець». Це не доводить, що помилку першої перевірки («кілька виводів з біржі однією людиною»)
  повністю прибрано, — тому додано показник із пункту 5.
- Для зарахування треба ≥ 15 подій окремо в кожному періоді (до і після дати поділу, орієнтовно 01.10.2024) і в кожній
  половині монет. На старих монетах цього досягають лише 9 з 16 варіантів; у решти 7 (усі з 3 китами або великим
  розміром і вікном 60 днів) найменша частина має 3–11 подій. Нові 150 монет мусять приблизно подвоїти кількість подій,
  щоб ці варіанти взагалі можна було перевірити. Якщо ні — чесно напишемо «не перевірити». Сітку варіантів через це не
  змінювали.

Не змінено: хто кит і пороги, розміри набору, вікна 30/60 днів, 2 і 3 кити, умова «монета йде з бірж», 30 днів
утримання, контролі, випадкові зсуви, правило зарахування (1–7), витрати 0,15% за бік.
