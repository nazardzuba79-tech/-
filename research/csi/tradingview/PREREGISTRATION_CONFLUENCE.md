# План: входити лише тоді, коли кілька ознак збіглися разом (записано до розрахунків)

Дата: 03.12.2026. На момент запису жодного сигналу, угоди, прибутковості чи статистики ознак за цими правилами ніхто не
рахував. До запису зроблено лише перевірку цілісності даних: SHA-256 файлу `manifest.json` і зведені хеші папок `k1h`
(649 файлів), `oi1h` (80) і `funding` (649) збігаються з тими, на яких рахувався тест Вайкоффа
(`analysis/wyckoff/events_A.json → meta.input_hashes`). Тобто дані ті самі, і всі перевірки цілісності з розділу 1
`PREREGISTRATION_WYCKOFF.md` чинні.

Основа: `PREREGISTRATION_WYCKOFF.md` (усі формули, позначення T1–T16, X1–X6, статистика, нульовий перебір, половини
монет), `RESULTS_WYCKOFF_UA.md`, `analysis/wyckoff/features_A.json` (список стійких ознак),
`PREREGISTRATION_TREND_DELTA_SEARCH.md` (визначення E3 «CSI Сигнал» і виходів на 1h).

## Навіщо

Ви сказали: «поєднати все це, тобто входити тільки тоді, коли ці речі разом співпали». Тест Вайкоффа знайшов кілька
речей окремо:
- **«Ринок прокидається»** перед великим рухом (у будь-який бік): обсяг за добу вищий за звичайний, сплески обсягу,
  діапазон ширшає, росте відкритий інтерес (OI).
- **Єдина підказка напрямку:** перед великим падінням монета зазвичай уже виросла за 3–7 днів, з обсягом на зелених
  свічках і покупною дельтою (спочатку памп, потім злив). Дзеркально для росту — слабко.
- **Найкращий торговий кандидат** (поріг не пройшов): шорт на відкаті після пробою вниз 14-денного коридору
  (`S_T7R3_X4`), і дзеркальний лонг після пробою вгору.
- З попередніх тестів проєкту — **фільтр тренду E3 «CSI Сигнал»** і **напрям дельти/CVD**.

Кожна з цих речей окремо не дала надійного заробітку. Цей план перевіряє інше питання: **чи стає вхід кращим, коли ці
ознаки збігаються одночасно**, і наскільки часто таке взагалі буває (якщо все разом збігається раз на рік на всьому
ринку — торгувати цим не вийде, і ми так і скажемо).

## Коротко

- **Монети, дані, періоди, половини монет, комісія** — ті самі, що в тесті Вайкоффа: 649 криптомонет Binance (з них 145
  уже зняті з торгів), годинні свічки 2020–2026, комісія 0.15% за дію (0.30% за угоду) плюс справжнє фондування. OI — лише
  для 80 монет, тому всі правила з OI — окрема група.
- **8 «цеглинок»** (кожна — так/ні в момент сигналу, пороги взято з попередніх планів без змін):
  - **Подія входу (задає напрямок, одна з двох обов'язкова):**
    **P** — «памп → шорт»: ціна за 3 дні +10% і більше, обсяг на зелених свічках ≥ 1.3× обсягу на червоних, сумарна
    дельта за 3 дні покупна (дзеркально «злив → лонг»);
    **B** — відкат після пробою 14-денного коридору (той самий сигнал, що `S_T7R3` / `L_T7R3` у Вайкоффі).
  - **«Прокидання» (без напрямку):** **W1** обсяг за добу ≥ 1.43× середнього за тиждень; **W2** за 3 дні була година з
    обсягом ≥ 2.5× звичайного; **W3** діапазон за 3 дні ≥ 1.67× своєї звичайної ширини; **W4** OI за тиждень виріс
    сильніше, ніж у 80% днів за останні 90 (лише 80 монет).
  - **Напрям дельти:** **C1** дельта за 48 год у бік угоди (≥ +5% обсягу для лонгу, ≤ −5% для шорту).
  - **Тренд:** **G1** E3 «CSI Сигнал»: для лонгу ≥ 2 з 3 частин угору, для шорту ≤ 1 з 3.
- **Варіанти:** подія входу (P або B) × будь-який набір з W1, W2, W3, C1, G1 (32 набори, від «нічого не додавати» до
  «всі п'ять») × лонг/шорт × 6 виходів = **768**; те саме з обов'язковим W4 на 80 монетах з OI = ще **768**.
  Разом **1 536 варіантів**.
- **Виходи:** три внутрішньоденні (вихід через 8 год; стоп 1 ATR / тейк 2 ATR до 24 год; вихід через 24 год) і три
  свінгові з тесту Вайкоффа (стоп за мінімумом/максимумом 3 днів і тейк 10% до 72 год; вихід через 72 год; той самий стоп
  і тейк 20% до 7 днів).
- **Головне питання («сходинки»):** для кожної події входу рахуємо, скільки з 5 додаткових ознак збіглося (0–5).
  Перевіряємо, чи **росте середній результат угоди після комісії (і частка виграшних) зі зростанням цього числа**.
  Окремо в 2020–2023 і 2024–2026, на обох половинах монет. Похибка — «за монетами і за тижнями одночасно», як у Вайкоффі.
  Головних перевірок 8: 4 родини (памп-шорт, злив-лонг, пробій-шорт, пробій-лонг) × 2 виходи (24 год — ваш
  внутрішньоденний горизонт; тиждень — свінг).
- **Додатково:** (а) чи краще поєднання за свою найкращу окрему частину; (б) строге правило PASS для кожного варіанта,
  як у Вайкоффі, але суворіше (t ≥ 2 в усіх чотирьох частинах); (в) як часто все збігається: угод на місяць по всьому
  ринку.
- **Перевірка на випадковість:** 100 переборів, у яких ознаки «прокидання/дельта/тренд» зсунуто в часі на ту саму
  випадкову кількість днів для всіх монет (події входу й ціни справжні). Якщо «сходинки» в справжніх даних не крутіші,
  ніж у зсунутих, — вони випадкові.
- **Чесно наперед:** ці цеглинки вибрано **після** того, як ми побачили результати Вайкоффа за 2020–2026, включно з
  2024–2026. Тому 2024–2026 тут **не є чистою перевіркою**. Цей тест може показати, що поєднання **не допомагає** (це
  буде надійний висновок), але **не може довести**, що воно заробляє в майбутньому. Найкраще, що з нього може вийти, —
  до 3 варіантів на **паперовий** тест на нових днях (після 30.11.2026), без реальних грошей.
- Два незалежні виконавці (A і B) пишуть код лише з цього тексту; звіт — лише після збігу їхніх результатів.
  Прибутку ніхто не обіцяє.

### Як це виглядатиме в ATAS

Усе в тесті рахується на годинних свічках (15m не перевіряється: даних 15m на всіх монетах немає).

| Цеглинка | Що дивитись в ATAS (графік 1h) |
|---|---|
| **P** памп → шорт | ціна за останні 72 свічки виросла на ≥ 10%; гістограма Volume: обсяг на зелених свічках за 72 год ≥ 1.3× обсягу на червоних; Cumulative Delta за ці 72 год вище, ніж була (сумарна дельта > 0). Лонг — дзеркально: −10%, обсяг на червоних ≥ 1.3× зелених, CVD нижче |
| **B** відкат після пробою | бічний коридор за 14 днів (336 свічок, найвищий і найнижчий рівні); свічка пробою вниз: закриття під низом коридору, свічка ≥ 1.5 ATR, обсяг ≥ 1.5× середнього в коридорі, Delta свічки ≤ −10% її обсягу; потім за 48 год ціна повертається до пробитого низу на слабшому обсязі (у середньому ≤ 70% обсягу свічки пробою) і закривається не вище низу + чверть ширини коридору. Лонг — дзеркально |
| **W1** обсяг за добу | сума Volume за 24 свічки, поділена на 24, ≥ 1.43× середнього обсягу свічки за 168 свічок |
| **W2** сплеск обсягу | за останні 72 свічки була хоча б одна з обсягом ≥ 2.5× середнього за 168 свічок перед нею |
| **W3** діапазон ширшає | (найвищий High − найнижчий Low за 72 свічки) / ціна ≥ 1.67× звичайного (медіана того самого показника за 30 попередніх днів) |
| **W4** OI росте | індикатор Open Interest: зміна за 168 свічок більша, ніж у 80% з 90 попередніх днів |
| **C1** дельта в бік угоди | сумарна Delta за 48 свічок / сумарний обсяг ≥ +5% (лонг) або ≤ −5% (шорт); на графіку — Cumulative Delta за 2 дні йде в бік угоди |
| **G1** тренд E3 | «CSI Сигнал»: Donchian 20/10 на денному, Donchian 55/20 на 4H, Supertrend 10/3 на 4H. Лонг — щонайменше 2 з 3 угору; шорт — щонайменше 2 з 3 не вгору |

---

**Technical sections below are written in English so that two programmers who never talk produce identical outputs.
Where this text is ambiguous, the ambiguity is recorded as a plan error in the results report, not silently resolved.**

All paths are relative to `research/csi/tradingview/`. Node v24, plain Node, no npm packages, no Python. No ATAS or
trading tools are used. Nothing here places orders. Any rule not restated here is taken **verbatim** from
`PREREGISTRATION_WYCKOFF.md` (cited as "WY §x") or `PREREGISTRATION_TREND_DELTA_SEARCH.md` (cited as "TD §x").

## 0. Honest leakage statement (mandatory; read before any result)

**Українською.** Усі цеглинки цього тесту вибрано після того, як ми побачили результати тесту Вайкоффа за **весь** період
2020–2026, включно з 2024–2026:
- ознаки «прокидання» (W1–W4) взяті зі списку тих, що були стійкими **і** в 2020–2023, **і** в 2024–2026;
- підказка «памп → злив» (P) знайдена на всіх роках;
- подія B (відкат після пробою) — найкращий варіант Вайкоффа, і ми вже знаємо, що він у плюсі в 2024–2026;
- фільтр E3 сам був вибраний на історії, що містить 2024–2026 (застереження 2 у `PREREGISTRATION_TREND_DELTA_SEARCH.md`);
  E3 і Donchian уже перевірялись на ~10 великих монетах (`RESULTS_SWING_UA.md`), а «тренд-ворота» G2 — у тесті «тренд +
  дельта»;
- дельта C1 (нахил CVD за 48 год) взята з родини F6, яка в тесті «тренд + дельта» найчастіше покращувала вхід (ми це
  бачили, `RESULTS_TREND_DELTA_UA.md` розділ 3);
- для події B взято саме 14-денний коридор (R3), а головний свінговий вихід Z6 — саме той вихід (X4), з яким шорт після
  пробою був найкращим у Вайкоффі. Обидва вибори зроблені **за прибутком**, який ми вже бачили;
- вікно 168 год для W1 вибрано серед двох стійких вікон (72 і 168) тому, що W04_168 мала найбільший AUC — це теж вибір
  після перегляду результатів;
- дельтова частина події P (сумарна дельта за 3 дні > 0) у Частині 1 **не** була стійкою ознакою (W06_72: 0 з 6 типів);
  стійкими були ріст ціни, обсяг на зелених свічках і дельта за добу. Тобто ця частина P — найслабше обґрунтована.

Тому **жоден період у цьому тесті не є «невидимим»**. Поділ на 2020–2023 / 2024–2026 і на половини монет тут показує лише
**узгодженість** (чи однаково поводиться правило в різні роки й на різних монетах), а не справжню перевірку на нових даних.

Що цей тест **може** сказати надійно:
1. Що поєднання **не допомагає**: якщо навіть на вже баченій історії результат не росте зі збігом ознак, то й надії мало.
2. Наскільки часто ознаки збігаються разом і чи вистачить таких угод для торгівлі.
3. Чи додає кожна цеглинка щось понад саму подію входу, на тих самих угодах.

Що цей тест **не може** довести:
1. Що будь-яке поєднання заробить у майбутньому. Позитивний результат тут — лише гіпотеза.
2. Що 2024–2026 підтверджує 2020–2023 (бо вибір цеглинок уже бачив обидва періоди).

Єдина чиста перевірка — **паперова торгівля на нових днях після 30.11.2026** (розділ 11). Реальних грошей і реальних
ордерів у цьому тесті немає й не буде.

**In English.** All blocks were chosen after the Wyckoff results over 2020-01-01..2026-11-30 were known, including the
2024–2026 holdout: W1–W4 come from the Part 1 robust list (robust = same sign in R and H); the P cue was found on all
years; B is the best Wyckoff Part 2 candidate whose H performance is known; E3 was itself chosen on history that includes
2024–2026. Further profit- or result-informed choices, disclosed here: the R3 box of B and the swing exit Z6 (= WY X4)
are the box and exit of the best Wyckoff variant `S_T7R3_X4`; C1 comes from family F6, one of the two families that most
often improved entries in the trend-delta paired test (`RESULTS_TREND_DELTA_UA.md` §3), and G1 is gate G2 of that test;
E3/Donchian were run earlier on ~10 large coins (`RESULTS_SWING_UA.md`); N = 168 for W1 was taken over the equally robust
N = 72 because W04_168 had the larger Part 1 AUC; the delta part of P (`NTI_72 > 0`) was **not** robust in Part 1
(W06_72: 0/6 types; only G02, the 24 h delta, was robust before drops). No period here is unseen. R/H and A/B splits measure consistency, not out-of-sample validity. This test can
credibly refute "confluence helps" and can measure frequency; it cannot establish future profitability. The only clean
test is a paper forward test on bars after 2026-11-30 (section 11). No real money, no orders.

What was **not** looked at and is therefore genuinely new: no combination of these blocks, no conditional statistic
(any block given any other block), no confluence score, no return of P, of C1 or G1 as filters, or of any intraday exit
(Z1, Z2) on this 649-coin universe has ever been computed. Threshold **values** are not tuned: each is copied from an
earlier plan (section 2.2 table); the result-informed **choices** are those listed in the previous paragraph. New
fixed-now numbers that do not come from an earlier plan: the high-confluence cut `s >= 3`, the frequency flags (4 and 1
trades per month) and the 30-event / 10-symbol minimums of section 5.

## 1. Data, universe, segments, periods, halves

Exactly WY §1, §1.1, §1.2, §1.3: same files under `exports/big/wyckoff/`, same parsing, same universe (649 symbols,
659 segments), same OI subset (80 symbols), same delisted group (145), same segment cuts and end types, same signal
region `a = s0 + 720`, same periods R = [1577836800000, 1704067200000) and H = [1704067200000, 1796083200000), same
coin halves (Fisher–Yates with `mulberry32(20261205)`), same four cells RA, HA, RB, HB, same PRNG.

Integrity at plan writing (data only, no feature or return computed): manifest SHA-256
`7bedd52908d7d3d4b4054ae2d982d619324f23212ba1c95c946d0df1f0f8c687` (1,019,969 bytes); combined hashes (WY §1 recipe)
`k1h` = `bec094b8fcffdcd92afeae51a65f5355ac15f5bafe2fb05fc65186d6d3cf4f6c` (649 files),
`oi1h` = `dceebb7cd9ad5f1a0e570375a2e878cdf4037cc823caa04494870c56cc9d82e6` (80),
`funding` = `810b3645046c72fcee3290a48ef91a1699bc16d18e7d2ae1510e4446cdd2ec59` (649) — identical to the Wyckoff run.
Builders record and must reproduce these hashes and all WY §1 integrity counts; if not, both stop. (The plan reviewer
re-ran the same hash check independently and got the same four values.)

**OI availability (checked at plan review; OI row presence only, no OI value, feature or return used).** The 80 OI
symbols split 40 / 40 between halves A and B. Inside each OI symbol's own OI range there are 1,660 hours without an OI
row in total (every OI symbol has some; at most 41 per symbol). Because `PR90(dOI_168)` needs 91 daily-sampled `dOI_168`
values, each missing hour makes W4 null at up to ~182 later rows. Rows in `[a, b]` of OI symbols where W4 is computable:
R 1,210,955 of 2,189,303; H 1,960,350 of 2,044,800 (about 4% of H rows are null because of missing OI hours). The first
row with a computable W4 is 2020-12-07 for BTCUSDT and 2022-03-08 for the other 79 (their OI starts 2021-11-30).
Family O therefore has about 22 months of R (2022-03..2023-12), on 40 coins per half.

Base series exactly WY §2 (D, d, S, CLV, TR, ATR = 24-row simple mean, VMA168, prefix sums, null and non-finite rules,
`OI*_i` with one bar of lag, PR90, funding window). **One ATR** is used everywhere in this plan: WY `ATR_i` (not the
Wilder ATR(14) of TD §4).

## 2. Blocks (all decided at the close of bar i, rows `<= i` only)

Every block is a **tri-state** array per segment and direction: 1, 0 or null (null = an input is null). Event-level
analyses (sections 5, 6a) use only **evaluable events**, defined once for all of them:
- **main-evaluable**: W1, W2, W3, C1 and G1 (of the event's direction) are all non-null at the event bar — used by the
  main ladders (section 5) and by all 744 main comparisons of 6a, whatever the mask (so C and Ref(C) are always compared
  on the same event set);
- **OI-evaluable**: main-evaluable AND W4 non-null — used by the OI ladders and by the 768 "OI adds?" comparisons
  (both the O side and its M reference are restricted to OI-evaluable events of OI symbols).
Variant simulation (section 6b) treats null as 0 (WY convention). All windows lie inside one segment.

**Exact arithmetic (so both builders compare the same float64 numbers with the thresholds):** every mean is a WY prefix
sum divided by its row count, and ratios of means are formed from those means, e.g. `VDU_168,i = (S24/24) / (S168/168)`
with `S24`, `S168` the prefix-sum window sums; `NTI_L = ΣD / Σv` (window sums); `v_j / VMA168_j` with
`VMA168_j = S/168`; thresholds are the literal float64 expressions `1 / 0.7`, `1 / 0.6`, `1 / 1.3`, `1 + 0.1`,
`1 − 0.1`. No algebraic rearrangement (e.g. `S24·168 / (S168·24)`) is allowed.

### 2.1 Anchors (direction cue; every variant has exactly one)

**P — pump → short / dump → long** (Part 1 direction cue: W11, W07, W06/G02 before drops).
State at bar i (all three required):

| | Short state `P^S_i` (after a pump) | Long state `P^L_i` (after a dump) |
|---|---|---|
| price over 72 rows | `c_i >= c_{i−72} * (1 + 0.1)` | `c_i <= c_{i−72} * (1 − 0.1)` |
| up/down volume | `UDV_72,i >= 1.3` | `UDV_72,i <= 1 / 1.3` |
| delta over 72 rows | `NTI_72,i > 0` | `NTI_72,i < 0` |

`UDV_72,i` and `NTI_72,i` exactly as WY §4 (prefix sums over `[i−71, i]`; UDV null if its denominator is 0; NTI null if
Σv = 0). Null if `i − 72 < s0`. The anchor fires at the **onset**: `P_i = 1` iff state_i = 1 and state_{i−1} = 0
(state_{i−1} null → no fire), WY §2.1. Sources of thresholds: X = 0.10 is the smallest big-move size (WY §3.1);
1.3 and 1/1.3 are T10 (WY §4); the delta sign rule is T5 (WY §4). Expressions are evaluated literally as written in
float64 (`1 + 0.1`, `1 − 0.1`, `1 / 1.3`).

**B — pullback after a 14-day range break** = WY trigger **T7R3**, long and short, exactly as WY §4 (anchors = T6aR3
bars of the same direction; search window `[s+1, s+48]`; OR over anchors). B short is the signal of the Wyckoff candidate
`S_T7R3`, B long is `L_T7R3`.

P and B are never combined in one variant (they are two different entry events). How often P and B fire on the same bar
is reported (section 8).

### 2.2 Additional blocks

| Id | Group | Condition at bar i (long and short identical unless shown) | Source of the threshold |
|---|---|---|---|
| **W1** | wake-up | `VDU_168,i >= 1 / 0.7`, `VDU_168,i = mean(v[i−23..i]) / mean(v[i−167..i])` (WY W04, N = 168) | mirror of the dry-up threshold `VDU <= 0.7` (T16 component 2, T6b), reciprocal mirror as in T10 |
| **W2** | wake-up | `VSPIKE_72,i >= 2.5`, `VSPIKE_72,i = max over j in [i−71, i] of v_j / VMA168_j` (WY W15, N = 72; j with null ratio skipped; null if none) | climax volume multiple m = 2.5 × VMA168 (T2a/T2b) |
| **W3** | wake-up | `CR_72,i >= 1 / 0.6` (WY W01 formula at i with N = 72: `RW_i = W_i / c_i` over the current box `[i−71, i]`; `CR = RW_i / median(RW_{i−24k}, k = 1..30)`, median = mean of 15th and 16th smallest; null if any ref null, i.e. for `i < s0 + 791`) | mirror of the compression threshold `CR <= 0.6` (T16 component 1) |
| **W4** | wake-up, OI subset only | `PR90(dOI_168)_i >= 0.8`, `dOI_168,i = OI*_i / OI*_{i−168} − 1` (WY T5R2 OI condition) | T5 (WY §4) |
| **C1** | delta direction | long: `NTI_48,i >= 0.05`; short: `NTI_48,i <= −0.05` (`NTI_48,i` = ΣD/Σv over `[i−47, i]`, WY prefix sums) | TD trigger F6c (L = 48, θ = 0.05) on 1h |
| **G1** | trend | long: `k_i >= 2` (E3 ≥ 2/3); short: `k_i <= 1` (E3 ≤ 1/3) | TD gate G2 |

Choice of N for W1–W4 follows the WY Part 1 robust list (`analysis/wyckoff/features_A.json → robust`, checked at
review): W04_168, W15_72, W01_72 and W13_168 are robust in 6/6 types before both up and down moves. Each Part 1 feature is
used at one N only. For W01 and W15 only one N is robust in both directions (W01_168: 3/6 up, 0/6 down; W15_168: 1/6 up,
2/6 down). For W13, N = 168 is the only one robust 6/6 in both directions (W13_72: 5/6 up). For W04 **both** N = 72 and
N = 168 are robust 6/6 in both directions; N = 168 was taken because W04_168 had the larger AUC (0.64–0.71 vs
0.61–0.68) — a result-informed choice, disclosed in section 0. W4 uses the T5R2 OI condition (`PR90(dOI_168) >= 0.8`),
not the W13 log change itself. No threshold **value** is derived from Part 1 or Part 2 numbers.

**G1 — E3 per segment (TD §3 applied to one segment).** For each segment, build 4H and daily bars from the segment's 1h
rows only: 4H key `floor(ms / 14,400,000) * 14,400,000`, daily key `floor(ms / 86,400,000) * 86,400,000`; open = first,
high = max, low = min, close = last; close time = key + 4h / + 24h. The first (possibly partial) HTF bar of the segment is
index 0. Components exactly TD §3.2: `D` = Donchian 20/10 on daily bars, `C` = Donchian 55/20 on 4H bars, `S` =
Supertrend (Wilder ATR 10, factor 3) on 4H bars with the TD §3.2 recursion (first bar with ATR sets the final bands and
state down; `S = 0` before ATR exists), as in `supertrend()` of `analysis/swing_backtest.js`. Alignment TD §3.3: at 1h
bar i with close time `C_i = ms[i] + 3,600,000`, each component takes the state of its latest HTF bar of the same segment
whose close time `<= C_i`; none → 0. `k_i = D + S + C` ∈ {0, 1, 2, 3} (integers; no float comparison). G1 is never null.
(At `a = s0 + 720` a segment has ≥ 30 daily bars and ≥ 180 4H bars, so all three components are past their warm-up.)
Because every segment starts its own HTF bars and states (D and C start at state 0, S at "down"), G1 near the start of
a segment can differ from E3 computed on a longer history of the same coin; this is intended (no information from before
a cut is used). Builders may read `donchian()`, `atrWilder()` and `supertrend()` of `analysis/swing_backtest.js`.

Directional blocks (C1, G1) have a long and a short array; W1–W4 are the same array for both directions.

### 2.3 Score

For an anchor event at bar i in direction dir:
- **main score** `s_i = W1 + W2 + W3 + C1 + G1` ∈ {0..5} (blocks of that direction);
- **OI score** `s^OI_i = s_i + W4` ∈ {0..6} (OI subset only).

## 3. Block summary (8 blocks)

| Group | Blocks | Role |
|---|---|---|
| D — direction anchors | P, B | entry event; defines dir; exactly one per variant |
| W — wake-up, no direction | W1, W2, W3; W4 (OI subset) | filters |
| D — direction confirmation | C1 | filter in the trade direction |
| G — trend gate | G1 | filter in the trade direction |

The BTC regime of WY §3.3 is **not** used (it was a Part 1 matching variable, not a tested condition; adding it would be
a ninth block).

## 4. Variants, exits, trades

### 4.1 Exits (all from earlier plans; ATR = WY `ATR_i`)

| Exit | Rule (long; short mirrored as in WY §5) | Cap (bars) | Source |
|---|---|---|---|
| **Z1** | time only, exit at `c_{i+8}` | 8 | TD X5 on 1h |
| **Z2** | stop `E − 1·ATR_i`, take `E + 2·ATR_i` | 24 | TD X2 on 1h |
| **Z3** | time only, exit at `c_{i+24}` | 24 | WY X5 = TD X6 on 1h |
| **Z4** | swing stop `max(min(l[i−71..i]) − 0.25·ATR_i, 0.85·E)`, take `E·1.10` | 72 | WY X3 |
| **Z5** | time only, exit at `c_{i+72}` | 72 | WY X6 |
| **Z6** | swing stop as Z4, take `E·1.20` | 168 | WY X4 |

Z1–Z3 are intraday (≤ 24 h, the owner's horizon); Z4–Z6 are the Wyckoff swing exits. Entry `E = o_{i+1}`; bar
processing, same-bar stop and take = stop, exit time, delisting exit with 2% penalty, `end_of_data` truncation, funding
strictly between entry and exit time, `net_c = gross − 2c − fund` for c ∈ {0.0015 (primary), 0.0005, 0}: all exactly
WY §5. Signal at bar i must be in `[a, b − 1]`; `ATR_i` null → ignored.

### 4.2 Variants and exact count

A variant = (family, dir, anchor, mask, exit):
- family **M** (main, all 649 symbols) or **O** (OI family, 80 OI symbols, W4 always required);
- dir L, S; anchor P, B;
- mask ∈ 0..31 = subset of {W1, W2, W3, C1, G1}: bit0 = W1, bit1 = W2, bit2 = W3, bit3 = C1, bit4 = G1;
- exit Z1..Z6.

Signal at bar i: anchor fires at i (dir) AND every block in the mask is 1 at i (null = 0) AND, for family O, W4 = 1 at i.

**Count: M = 2 dir × 2 anchors × 32 masks × 6 exits = 768; O = 768; total 1,536.** Within M: mask 0 (anchor alone)
24 variants, one added block 120, two or more blocks 624 (masks with 2, 3, 4, 5 bits: 10, 10, 5, 1).

Id: `<M|O>_<L|S>_<P|B>_<mask as two digits>_<Z>`, e.g. `M_S_B_00_Z6` (= Wyckoff `S_T7R3_X4`), `M_L_P_31_Z3`; the report
also spells the mask as block names (`S_B+W1+C1_Z6`). Canonical order: family (M, O) → dir (L, S) → anchor (P, B) → mask
0..31 → exit Z1..Z6; canonical index 1..1,536.

### 4.3 Trades

- **Variant trades (section 6b):** one open trade per variant per symbol, WY §5 rule (`i >= exitBar` of the previous trade;
  not queued; carries over the segments of one symbol). Cell by entry time `ms[i+1]`.
- **Event trades (sections 5, 6a):** every anchor event gets its own trade for each exit, **without** the one-open-trade
  rule (overlapping trades allowed; dependence is handled by the two-way clustering). An event whose trade is not recorded
  (`end_of_data`) is dropped for that exit. Cell by entry time.

## 5. PRIMARY hypothesis: the confluence ladder

**H1:** within an anchor family, mean net return per trade (and win rate) increase with the number of coinciding blocks.

- **Families:** (anchor, dir) ∈ {P-L, P-S, B-L, B-S} on the main universe; events = all anchor fires at `i` in `[a, b−1]`
  that are evaluable (all of W1, W2, W3, C1, G1 non-null at i). Non-evaluable events are counted and reported.
- **Ladder test** for (family, exit, cell): OLS slope of `x_e` on `s_e` over the events of the cell, with `x_e` =
  net_015 of the event trade (primary) and, separately, `x_e = 1[net_015 > 0]` (win rate).
- **Clustered slope t (exact).** Events in canonical order (symbol 1.1 order, then signal row ascending). `n` events;
  `s̄ = Σs/n`, `x̄ = Σx/n`; `Sss = Σ(s−s̄)²`, `Ssx = Σ(s−s̄)(x−x̄)` (all sums ascending in canonical order);
  `β = Ssx / Sss` (Sss = 0 → β null, t null, p = 1); `α = x̄ − β·s̄`; `u_e = x_e − α − β·s_e`;
  `ψ_e = n·(s_e − s̄)·u_e / Sss`. Variance from WY §3.6 applied to `ψ` **with m = 0 exactly**:
  `V_K = G_K/(G_K−1) · Σ_k S_k² / n²`, `S_k` = Σψ in cluster k, sums in ascending cluster-key order; clusterings by
  symbol, by week of `ms[i+1]` (WY §3.3 week), and by (symbol, week); `V = max(V_sym, V_wk, V_sym + V_wk − V_sw)`;
  `t = β / √V`; `df = min(G_sym, G_wk) − 1`; one-sided `p = 1 − F_{t,df}(t)` (incomplete beta as in WY). If
  `min(G_sym, G_wk) < 10` or V = 0: t null, p = 1.
- **Cells:** RA, HA, RB, HB, and pooled **R** = RA ∪ RB, **H** = HA ∪ HB.
- **Primary tests (8):** families {P-L, P-S, B-L, B-S} × exits {Z3 (24 h, intraday), Z6 (swing, the Wyckoff
  candidate's exit)}; order dir (L, S) → anchor (P, B) → exit (Z3, Z6). Per test `p_test = max(p_R, p_H)` (both periods
  must show it); **Holm** step-down at α = 0.05 over the 8 `p_test` (ties by test order).
- **Ladder confirmed** ("сходинки підтверджені") for a primary test iff all hold:
  (a) Holm-significant; (b) `β_net > 0` in each of RA, HA, RB, HB; (c) the N1 null per-test empirical p ≤ 0.05
  (section 7).
- **Ladder useful for trading** ("сходинки корисні") iff confirmed AND the high-confluence group (events with s ≥ 3)
  has event-level mean net_015 > 0 in R and in H, each with ≥ 30 events from ≥ 10 symbols, AND that group averages
  ≥ 4 events per calendar month in H (all symbols, `ms[i+1]` months 2024-01..2026-11, 35 months). A ladder that meets
  everything except the frequency rule is "корисні, але рідко".
- **Verdict word per primary test** (fixed now): "сходинки є" = confirmed and useful; "сходинки є, але рідко" = confirmed,
  useful except frequency; "сходинки є, але верх у мінусі" = confirmed, not useful because the s ≥ 3 mean is ≤ 0 in R or
  H or has too few events/symbols; "сходинок немає" = not confirmed.
- **Empty levels:** a score level (or group) with n = 0 in a cell has all its statistics null and is shown as "—"; a
  median of an even count is the mean of the two middle values.
- **Win rate:** `β_win` and its t reported for every test; the report says "і частка виграшних росте" only if
  `β_win > 0` with t ≥ 2 in R and in H.
- **Block rates at events (descriptive, mandatory):** per family and cell, the share of main-evaluable events with each
  of W1, W2, W3, C1, G1 (and W4 on OI-evaluable events) equal to 1, and the 5 × 5 table of pairwise co-occurrence. This
  shows blocks that are mechanically almost always 1 or almost never 1 at an anchor (section 10, caveat 3).
- **Also reported (descriptive, no verdict):** all 24 main (family × exit) ladders; per score level 0..5 per cell: n,
  n_symbols, mean_gross, mean_net_015, mean_net_005, mean_net_0, win rate, median net; the OI ladder (score 0..6, OI
  subset, evaluable incl. W4) for all 24 (family × exit) with β and t; the ladder by liquidity bucket (WY §6 QV720) for the
  8 primary tests.

## 6. SECONDARY analyses

### 6a. Does adding a condition help? (paired, event level)

For every main combination C = (dir, anchor, mask ≠ 0, exit) — 31 × 24 = **744** comparisons:
- Reference `Ref(C)`: if mask has 1 bit → anchor alone (mask 0); if ≥ 2 bits → the single-block combination
  (same dir, anchor, exit, mask = one bit of C) with the highest event-level mean net_015 in **R** (pooled RA ∪ RB,
  main-evaluable events with a recorded trade for that exit; ties: lower bit; a candidate with no such event in R ranks
  below every candidate with events; if all have none, the lowest bit). This picks the **strongest** single part as
  the bar to beat, so it can only make "adding helps" harder in R.
- All events are main-evaluable (section 2); block value 1 means "in". Events of C are then a subset of events of Ref(C).
  Per cell: `Δ = mean_C − mean_Ref` (net_015) and `Δwin`; if C or Ref(C) has no event in a cell, Δ is null for that cell.
  Clustered t of `mean_in − mean_out` = the slope test of section 5 with `s_e` replaced by `z_e = 1[event in C]` over
  Ref(C)'s events, in R and in H (if all `z_e` are equal, t null).
- **"Adding helps"** for C iff Δ is non-null and > 0 in each of RA, HA, RB, HB and the in-vs-out t is non-null and ≥ 2 in
  R and in H. Counts reported by number
  of bits (1..5), by family and exit; plus the same Δ at trade level (variants of 6b, one-at-a-time), descriptive only.
- **OI adds?** For each O variant: event-level Δ vs the M combination with the same (dir, anchor, mask, exit) restricted
  to the OI subset (evaluable incl. W4), with the same rule: 768 comparisons, reported as counts.

### 6b. Per-variant PASS (as WY §6, stricter)

Per variant and cell: the full WY §6 statistics set (n, mean_gross, mean_net_015/005/0, win_rate, pf, avg hold, delist
count and mean, n_symbols, top-5 share, G_sym, G_wk, `t_cl` two-way, one-sided p, `t_wk`, `t_sym`, `t_plain`), plus
per entry year 2020..2026: n and mean_net_015.
- **Eligible:** RA n ≥ 100, `G_wk` ≥ 20, `G_sym` ≥ 10. Non-eligible → p = 1.
- **BH** q = 0.05 on RA one-sided clustered p, **separately** for family M (m = 768) and family O (m = 768); ties by
  canonical index.
- **PASS** (all): (a) BH-significant, RA mean > 0; (b) HA: n ≥ 100, mean > 0, `t_cl >= 2`, n_symbols ≥ 10;
  (c) RB: n ≥ 50, mean > 0, `t_cl >= 2`; (d) HB: n ≥ 100, mean > 0, `t_cl >= 2`, n_symbols ≥ 10; (e) HA mean > 0 and HB
  mean > 0 after removing all trades of the 3 symbols with the largest Σnet_015 in that cell. (Stricter than WY: RB
  also needs t ≥ 2, and HB has the top-3 rule, because of section 0.)
- **Lenient tier** (reported, explicitly not a pass): mean > 0 and `t_cl >= 2` in all four cells with RA n ≥ 100,
  HA n ≥ 50, RB n ≥ 30, HB n ≥ 50.
- **"Confluence pass"**: a PASS variant with mask ≠ 0 whose combination also satisfies "adding helps" (6a). A PASS with
  mask 0 is reported as "anchor-only pass" (not a confluence result); an O variant PASS is "OI pass, 80 surviving coins".
- Also: number of variants with RA p < 0.05 uncorrected; results at 0.05% and 0 cost; liquidity buckets (WY §6) for
  the top-20 by RA `t_cl` and for forward candidates; delisted group separately.

**Built-in reproduction check:** M variants with mask 0 and anchor B are Wyckoff variants: `M_<d>_B_00_Z3` =
`<d>_T7R3_X5`, `_Z4` = `_X3`, `_Z5` = `_X6`, `_Z6` = `_X4` (d = L, S; 8 variants). Each builder must reproduce
`analysis/wyckoff/results_A.json → variants[id].cells` for these 8 in all four cells. The stored numbers are rounded
(returns to 8 decimals, t to 4), so the check is against the rounded values: n exact; |mean_net_015 − stored| ≤ 6e-9;
|`t_cl` − stored| ≤ 6e-5; G_sym and G_wk exact. (Between A and B of this plan the unrounded tolerances of section 9
apply.) A mismatch stops the run until traced. This check covers the B anchor, the one-trade rule, Z3–Z6, funding,
cells and the two-way t; it does not cover P, the blocks, Z1, Z2 or the event-level ladder (A-vs-B reconciliation does).

### 6c. Frequency: how often does everything coincide?

Per variant: signals (anchor AND mask blocks, before the one-trade rule) and trades per calendar month (UTC) over all
symbols of its family, both halves pooled, months by entry time `ms[i+1]`; mean trades per month in R (48 months,
2020-01..2023-12; for family O also over its 22 months 2022-03..2023-12, when W4 exists) and H (35 months,
2024-01..2026-11); mean per month in the last 12 months (2025-12..2026-11); number of distinct symbols per month
(median); trades per symbol-year. Flags, fixed now:
- **"рідко"**: fewer than 4 trades per month in H across the whole universe (less than one a week on the entire market);
- **"дуже рідко, практично неторгово"**: fewer than 1 trade per month in H.
Per (family, anchor, dir): distribution of the score over evaluable events (counts at 0..5, per cell); the count of bars
where P and B fire together (same dir, same bar), per period. Results of "рідко" variants are still reported, with the flag
next to every number.

## 7. Null controls (100 replicates, new seed)

One shift per replicate, common to all segments: `u_r = mulberry32(20261401 + r)()` (first draw), r = 1..100 (seed
range 20261402..20261501 does not overlap the shift seeds of the Wyckoff null, 20261210..20261309, or of the
trend-delta null, 20261204..20261303, so no replicate reuses an earlier shift);
`s_r = 720 + floor(u_r · 2,161)` (720 ≤ s_r ≤ 2,880 rows). Circular shift inside `[a, b]` of every segment exactly as WY
§7: `T'[i] = T[a + ((i − a − s_r) mod M + M) mod M]`, `M = b − a + 1` (min M = 3,618, so the shift never wraps to itself).
Tri-state arrays keep their null markers when shifted. Prices, ATR, exits, funding and E3's HTF bars are never
recomputed; only the arrays named below are moved.

**N1 — ladder null (primary null of this plan).** Shift the block arrays W1, W2, W3, W4, C1 (both dirs), G1 (both dirs)
together by `s_r`; anchors (P, B), their events and their trades stay real. Recompute scores and main-evaluability at
the real events (an event can become evaluable or non-evaluable after the shift) and recompute, on all symbols, only what
the null statistics need: `β_net` and its t in R and in H for the 8 primary tests. This keeps the autocorrelation of each block, the correlation
between blocks and the cross-coin co-occurrence, and destroys only the alignment of blocks with the entry event.
- Per primary test f: `m_f = min(t_R, t_H)` of `β_net` (null t → −∞). Per-test empirical p_f =
  `(1 + #{r : m_f,null,r >= m_f,real}) / 101`.
- **Primary null statistic `L* = max over the 8 primary tests of m_f`.** Empirical `p(L*) = (1 + #{r : L*_r >= L*_real}) / 101`;
  reported with null min / median (mean of 50th and 51st sorted) / 95th (95th of 100 ascending) / max.
- **"Confluence beyond chance"** only if `p(L*) <= 0.05` and real `L* >= 2`.
- Secondary N1 statistic `Lc` = number of primary tests with `β_net > 0` and t ≥ 2 in both R and H (same p rule).

**N2 — variant null (as WY §7).** Shift every variant's signal array as a whole (equivalently: shift anchors and blocks
together by `s_r`; signal = shifted anchor AND shifted blocks, null = 0). Half A only, cells RA and HA, both families.
For family M (768 variants): S1 = best RA `t_cl` among eligible; S2 = # eligible with RA `t_cl >= 2`; S3 = # with HA
n ≥ 100 and `t_cl >= 2`; **S4** = # eligible with RA `t_cl >= 2` AND HA n ≥ 100, `t_cl >= 2`; S5 = # BH-significant
(BH over the replicate's own 768 p-values). Same S1–S5 for family O (reported, secondary). Empirical p as above.
"Variants beyond chance" only if p(S4_M) ≤ 0.05 and real S4_M > 0.

The replicate shift values `s_r` are written to `null_<X>.json`.

## 8. What will be reported (Ukrainian results file `RESULTS_CONFLUENCE_UA.md`, plain language)

1. The 8 primary ladders as a table: for each family and exit, mean net per trade and win rate at score 0, 1, 2, 3, 4, 5
   in R and H, slope t, Holm, null p, verdict word of section 5 ("сходинки є" / "є, але рідко" / "є, але верх у
   мінусі" / "сходинок немає"), and the block rates at events.
2. `L*` real vs null.
3. Frequency: how many trades per month all-blocks combinations give; which are "рідко".
4. "Adding helps" counts; the anchor-alone baselines (B alone = Wyckoff T7R3; P alone, new).
5. PASS / lenient / top-20 by RA with all four cells; S1–S5 real vs N2 null.
6. Results at 0.05% and 0 cost.
7. Forward candidates per section 11, or the statement that there are none.
"Nothing helps" is written as clearly as a positive result would be.

## 9. Builders, outputs, determinism, runtime

Two builders write `analysis/confluence/cf_A.js` and `analysis/confluence/cf_B.js` from this text only, without seeing
each other's code. They may read the WY plan, the TD plan, `analysis/wyckoff/results_A.json` (for the reproduction check
only) and `analysis/swing_backtest.js` (for `donchian()`, `atrWilder()`, `supertrend()` only), but not `wy_A.js`,
`wy_B.js`, `grid_A.js`, `grid_B.js`. Usage:
`node analysis/confluence/cf_<X>.js exports/big/wyckoff analysis/confluence`. Large outputs go to
`exports/big/confluence/` (git-ignored). Nothing under `exports/big/wyckoff/` is written.

| File | Content |
|---|---|
| `analysis/confluence/ladder_<X>.json` | meta (plan name, input hashes, integrity counts, run time); per (universe M/O, family, exit, cell): n, n_symbols, non-evaluable count, per score level stats (section 5), `β_net`, `t`, `p`, `β_win`, `t_win`, G_sym, G_wk, block rates and pairwise co-occurrence at events; s ≥ 3 events per month in H; the 8 primary tests with `p_test`, Holm, N1 per-test p, verdicts; 6a comparisons (744 + 768) with Δ per cell and in-vs-out t |
| `analysis/confluence/results_<X>.json` | 1,536 variants in canonical order: per cell stats (6b), years, eligible, bh, pass, lenient, confluence_pass, frequency flags; summary (BH k per family, PASS lists, lenient, top-50 by RA `t_cl`, reproduction check vs Wyckoff, liquidity, delisted group, cost sensitivity, forward candidates) |
| `analysis/confluence/null_<X>.json` | 100 entries `{r, s_r, N1: {m_f[8], Lstar, Lc}, N2: {M: {S1..S5, bh_k, best_id}, O: {…}}}`; real values; null min/median/95th/max; empirical p; verdicts |
| `analysis/confluence/freq_<X>.json` | per variant monthly signal and trade counts, means per month (R, H, last 12 months), flags; score distributions; P∧B coincidence counts |
| `analysis/confluence/trades_<X>_top.csv.gz` | trades of the top-50 variants by RA `t_cl` (eligible first, then all; ties canonical): `id,symbol,seg,cell,signal_ms,entry_ms,entry,exit_ms,exit,reason,score,gross,fund,net_015,net_005,net_0` |
| `exports/big/confluence/events_<X>.csv.gz` | every anchor event: `anchor,dir,symbol,seg,signal_ms,entry_ms,cell,W1,W2,W3,W4,C1,G1` (1/0/n) then `net_015` for Z1..Z6 (empty if not recorded); order (anchor, dir, symbol, signal_ms) |

- Numbers in JSON: returns, shares, p rounded to 8 decimals; β to 10 decimals; t and pf to 4; comparisons and verdicts
  use unrounded values.
- Determinism: only the seeds above; symbols in WY §1.1 order, segments in time order, rows ascending, events in canonical
  order, all sums ascending in that order, cluster sums in ascending key order; no `Math.random`, no date-dependent logic
  except `meta.run_time`.
- Runtime target: **≤ 60 minutes per builder** for the full run (real + both nulls); a slower run is not an error and
  is reported in `meta`. For scale: the Wyckoff builder A needed 874 s for 780 variants plus 100 nulls on the same data;
  this plan has 1,536 variants in N2 plus the N1 ladders. Recommended: per symbol compute base series, blocks and anchors
  once (anchors are sparse); precompute exit tables per (dir, exit) once per symbol (WY §10 advice); N1 needs only
  re-reading shifted block values at the real event rows (≈ events × 100); N2 runs half A with per-variant per-week
  accumulators as in WY §10. Memory: 100 × 1,536 variants × ~361 weeks × (float64 + int32) ≈ 0.67 GB if both families
  are held at once; running N2 for family M and family O in two passes halves this. Either way is allowed (results are
  identical).

**Reconciliation (A vs B must match):** input hashes and WY §1 integrity counts; per (anchor, dir) the full event list
(symbol, signal_ms) and every block value at every event (exact); the 8-variant Wyckoff reproduction check; per ladder
test n per score level (exact), means within 1e-9, `β` within 1e-9, t within 1e-7; Holm results and ladder verdicts
(exact); 6a counts (exact) and Δ within 1e-9; per variant per cell n (exact), means within 1e-9, `t_cl` within 1e-7;
BH k, PASS, lenient, confluence-pass and forward-candidate lists (exact); frequency counts (exact) and flags; null `s_r`
(exact), N1 `m_f` and `L*` within 1e-7, `Lc` exact, N2 S1 within 1e-7 and S2–S5 exact; top-50 trades by
`(id, symbol, entry_ms, exit_ms)`. p values may differ by ≤ 1e-6 but every verdict must be identical. Every mismatch is
traced and fixed per this text; an ambiguity is recorded as a plan error. The results report is written only after A and
B agree.

## 10. Caveats written in advance

1. **Leakage** (section 0): no period is unseen; positive results are hypotheses only.
2. **Blocks are correlated with volatility.** W1–W3 mark volatile moments; returns at high scores have larger spread.
   N1 shows whether the alignment of blocks with the entry matters, but cannot separate "confluence" from "volatility at
   entry".
3. **Some blocks are mechanically linked to the anchors.** B: its breakout bar already has high volume, a wide candle and
   delta ≤ −10% (short), so W1, W2 and C1 are often 1 at B events. P: a +10% move in 3 days with volume on green candles
   usually comes with high volume and a wide range, so W1–W3 are often 1 at P events. In the other direction, C1 and G1
   are trend-following confirmations while P is a contrarian anchor: P short needs buy delta over 72 h (`NTI_72 > 0`)
   while C1 short needs sell delta over the last 48 h, and after a +10% pump E3 is usually up, so C1 and G1 will
   rarely be 1 at P events. This is deliberate (for P they mean "the pump has started to turn"), but it makes P scores
   skew low. Block rates at events are reported (section 5) so the reader sees this.
4. **The P anchor fires on state onsets**, which can flicker; event trades overlap heavily. Two-way clustering covers the
   dependence; variant trades use one trade at a time.
5. **OI family = 80 coins that still trade** (survivorship) and OI starts 2021-11-30, so W4 is computable from
   2022-03-08 (BTC from 2020-12-07); family O has about 22 months of R on 40 coins per half, and about 4% of H rows have
   W4 null because of missing OI hours (section 1).
6. **E3 short gate mirrors a long-only system** (TD caveat 6).
7. **1h bars only**; no 15m, no footprint, no order book. Costs on thin alts may exceed 0.15% (liquidity table).
8. **Many tests.** 8 primary ladder tests (Holm), 1,536 variants (BH per family), 1,512 paired comparisons
   (descriptive counts). Only the primary verdicts and PASS are decisions.
9. **Survivorship and warm-up** exactly as WY §12 items 4, 5, 7, 12.

## 11. Paper forward rule (fixed now; no real money)

At most **3** variants may go to a paper forward test, chosen mechanically:
- **Tier 1:** PASS variants (6b) of either family. Rank by `min(t_cl HA, t_cl RB, t_cl HB)` descending (ties canonical
  index). Take distinct signal definitions (family, dir, anchor, mask): for a signal with several PASS exits, only its
  highest-ranked exit. Up to 3.
- **Tier 2 (only if Tier 1 is empty):** variants with mean > 0 and `t_cl >= 2` in all four cells, HA and HB positive
  without the top-3 symbols, not flagged "рідко", and — if mask ≠ 0 — "adding helps" (6a). Same ranking and distinctness;
  up to 3; labelled "кандидат, не PASS".
- If both tiers are empty, **nothing** from this test goes to a forward test, and the report says so.

The forward test uses only bars with entry time ≥ 2026-12-01 00:00 UTC, the rules exactly as here (no change of blocks,
thresholds or exits), costs 0.15% per side plus actual funding. Before its first forward entry a separate forward plan
(`PREREGISTRATION_FORWARD_CONFLUENCE.md`) is written and committed, fixing the data source and the evaluation date. Fixed
now: a forward candidate is judged a success only if, after at least 100 forward trades, mean net_015 > 0 with two-way
clustered t ≥ 2. **Paper only: no real money, no orders, no ATAS trading tools.**

## Зміни після запису (до розрахунків)

Немає.

## Зміни після рецензії плану (до розрахунків)

Рецензія 03.12.2026, до будь-якого розрахунку сигналів, ознак, угод чи прибутковості за цим планом. Під час рецензії
рахували лише перевірки даних: повторили перевірку хешів (ті самі чотири значення, що й у тесті Вайкоффа), порахували,
скільки годин OI бракує і з якої дати OI-ознаку взагалі можна порахувати, як 80 монет з OI діляться між половинами, і
переглянули вже опубліковані результати Вайкоффа (`features_A.json`, `results_A.json`) лише для того, щоб звірити посилання.
Усі зміни внесено в текст плану вище; тут — що і чому, простими словами.

1. **Чесніше про «підглядання».** Дописано, що кілька виборів зроблено вже після того, як ми бачили результати: 14-денний
   коридор для пробою і тижневий вихід Z6 — бо саме з ними шорт після пробою був найкращим у Вайкоффі; дельта C1 — з
   родини, яка найчастіше покращувала вхід у тесті «тренд + дельта»; вікно 168 год для W1 — бо воно мало найбільший AUC;
   E3 уже перевірявся на ~10 великих монетах. А дельтова частина «пампу» (P) у Вайкоффі стійкою ознакою **не** була. Також
   прямо названо три нові числа, яких немає в попередніх планах (поріг «3 і більше збігів», пороги «рідко», мінімум 30 угод
   з 10 монет). Висновок той самий: позитивний результат тут — лише гіпотеза для паперового тесту.
2. **Одна множина подій для всіх порівнянь.** Раніше не було сказано, які події брати в порівнянні «чи допомагає
   додавання умови», і два виконавці могли б узяти різні. Тепер усюди — події, де всі 5 ознак можна порахувати (для OI —
   ще й W4).
3. **Точна арифметика.** Записано, в якому порядку ділити (наприклад, обсяг за добу / обсяг за тиждень), щоб на межі
   порогу два виконавці не розійшлися через останній знак після коми.
4. **Перевірка «відтворити Вайкоффа»** раніше вимагала точності, якої в збереженому файлі немає (там числа округлені до
   8 і 4 знаків). Тепер звіряються округлені значення; додано звірку кількості монет і тижнів.
5. **Порожні клітинки.** Якщо в якійсь частині (2020–2023 / 2024–2026, половина монет) немає жодної угоди потрібного
   типу, результат «порожній» і умова вважається невиконаною (раніше не було сказано).
6. **«Корисні сходинки» тепер вимагають ще й частоти:** в середньому щонайменше 4 входи на місяць по всьому ринку в
   2024–2026. Інакше вердикт «сходинки є, але рідко». Записано точні слова вердиктів.
7. **Обов'язкова таблиця «як часто кожна ознака горить у момент входу».** Деякі ознаки механічно пов'язані з подією:
   у пробою майже завжди великий обсяг; а для «пампу → шорт» дельта і тренд у бік шорту майже ніколи не збігаються з
   пампом (памп — це якраз покупна дельта і тренд угору). Це дописано в застереження, а таблиця покаже, наскільки сильно.
8. **OI (80 монет):** 40 у половині A, 40 у половині B. Ознаку W4 можна порахувати лише з 08.03.2022 (BTC — з 07.12.2020),
   тому для OI-групи 2020–2023 — це лише ~22 місяці. Через пропущені години OI близько 4% годин 2024–2026 мають W4
   «порожнім». Ці числа записано.
9. **Зерно «перевірки на випадковість» змінено**, бо старе давало ті самі зсуви, що й частина переборів у тесті Вайкоффа.
   Тепер перебори незалежні від попередніх тестів.
10. **Перевірка на випадковість для сходинок** рахує лише те, що потрібно для вердикту (8 головних перевірок), щоб
    не витрачати час.
11. **Час роботи:** ціль — до 60 хвилин на виконавця (раніше 30), бо варіантів удвічі більше, ніж у Вайкоффі (там 15 хв);
    перевищення — не помилка. Додано оцінку пам'яті (~0.7 ГБ) і дозвіл рахувати дві групи по черзі.
12. **Тренд E3 на кожному відрізку історії рахується з нуля** — записано явно, що це навмисно (не підмішуємо історію
    старої монети з тим самим тікером), і дозволено брати готові функції Donchian/Supertrend з `swing_backtest.js`.

Без змін: 8 цеглинок і всі їхні пороги, **1 536 варіантів** (768 на всіх 649 монетах + 768 на 80 монетах з OI), 6 виходів,
головна перевірка (8 «сходинок»: памп-шорт, злив-лонг, пробій-шорт, пробій-лонг × вихід 24 год і тижневий), комісія 0.15%
за дію плюс фондування, поділ на періоди й половини монет, правила PASS і паперового тесту.
