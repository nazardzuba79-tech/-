# План паперового тесту на нових днях: шорт після пробою вниз двотижневого коридору (`S_T7R3_X4` = `M_S_B_00_Z6`)

Дата: 03.12.2026. Записано **до** будь-якого розрахунку на нових днях. Під час запису і рецензії ні автор плану, ні
рецензент не завантажували і не рахували жодної свічки, ставки фінансування, сигналу чи угоди після 30.11.2026 23:00 UTC
(ринок за 01–03.12 ви як трейдер могли бачити; правило від цього не змінювалось — воно зафіксоване тестами Вайкоффа і
«збігу ознак» раніше). Прочитано лише: плани і звіти Вайкоффа та
«збігу ознак», історичні файли до 30.11.2026 включно (`exports/big/wyckoff/`, `analysis/wyckoff/trades_A_top.csv.gz`) і
поточний публічний список контрактів Binance (`fapi/v1/exchangeInfo` на 03.12.2026: лише назви, статуси й типи контрактів,
без цін) — щоб точно записати, які контракти беруться.

Цей план вимагає розділ 11 плану `PREREGISTRATION_CONFLUENCE.md`. Правило, монети, дані, витрати, дата оцінки і поріг
успіху записані тут і більше не змінюються.

## Навіщо

Тести Вайкоффа (`RESULTS_WYCKOFF_UA.md`) і «збігу ознак» (`RESULTS_CONFLUENCE_UA.md`) на 649 монетах за 2020–2026 не дали
жодного правила, що пройшло строгу перевірку. Найближче до неї — **шорт після пробою вниз двотижневого коридору, на
відкаті**. Він у плюсі в кожному році з 2020 по 2026, на обох половинах монет, на тонких і на ліквідних монетах. Але:

- строгий поріг він **не пройшов** (з поправкою на 780 перевірених варіантів його сила недостатня);
- його **вибрали після того, як побачили всю історію 2020–2026**. Тому історія вже не може бути доказом: на ній його й
  знайшли.

Чесно перевірити його можна лише на днях, яких ще не було, коли його вибирали. Ви погодились на **паперовий** тест: без
грошей, без ордерів, лише запис того, що дало б правило. Цей план фіксує все заздалегідь, щоб потім нічого не можна було
підігнати під результат.

## Коротко

- **Сигнал (простими словами).** Монета 14 днів ходила в бічному коридорі (не надто широкому). Потім годинна свічка
  закрилась **нижче дна** коридору, і це був справжній пробій: свічка широка, обсяг у 1,5 раза більший за звичайний у
  коридорі, продажі переважають покупки (дельта ≤ −10% обсягу). Далі, протягом 48 годин, ціна **повертається до пробитого
  дна**, але закривається не вище нього більш ніж на чверть ширини коридору, і повертається **на малому обсязі** (у
  середньому не більше 70% обсягу години пробою). Тоді — шорт на відкритті наступної години. Дивиться лише **перший**
  такий підхід до дна: якщо він не підходить за цими умовами, сигналу від цього пробою вже не буде.
- **Вихід.** Стоп — над максимумом останніх 3 днів (плюс чверть середнього годинного розмаху), але не далі ніж +15% від
  входу. Тейк — ціна впала на 20%. Якщо ні стоп, ні тейк — закриття через 7 днів (168 годин). Якщо монету знімають з
  торгів — вихід за останньою ціною зі штрафом 2%.
- **На одній монеті одночасно лише одна угода.** Різних монет — скільки завгодно.
- **Монети:** усі криптовалютні безстрокові ф'ючерси Binance у USDT, **включно з новими** (лістинг після 30.11.2026) і з
  тими, які потім знімуть з торгів. Акції, метали, індекси й стейблкоїни не беруться. Перші 30 днів після лістингу (і після
  повернення монети на біржу) — без угод, як в історичному тесті.
- **Витрати:** 0,15% на вхід і 0,15% на вихід плюс справжнє фінансування.
- **Рахуються лише угоди з входом від 01.12.2026 00:00 UTC.** Сигнал може спиратися на старіші свічки.
- **Оцінка — одна, заздалегідь:** за угодами з входом до 25.05.2027 (щоб усі встигли закритися до 01.06.2027).
  **Успіх**, лише якщо угод щонайменше 100, середня угода після витрат більша за нуль **і** t ≥ 2 (t рахується з урахуванням
  того, що угоди різних монет в один тиждень і угоди однієї монети між собою залежні). Якщо 100 угод не набереться до
  01.12.2027 — вердикт «недостатньо угод».
- **До оцінки програма щодня показує проміжні числа, але вони нічого не вирішують.** Тест не можна зупинити раніше ні тому,
  що «вже добре», ні тому, що «вже погано», і правило не можна змінити.
- **Для довідки (не доказ):** у 2024–2026 це правило давало в середньому **+1,90%** на угоду після витрат (3 719 угод),
  57,7% угод у плюсі, медіана — 94 угоди на місяць на весь ринок (бували місяці лише з 8 угодами). Стоп спрацьовував у 25%
  угод із середнім збитком −12,7%.
- **Паперовий рахунок для наочності:** 10 000 USD, кожна угода — 200 USD (2% від стартових 10 000), без плеча, кількість
  одночасних угод не обмежена. Він нічого не вирішує. Увага: на історії 2024–2026 бувало до 162 одночасних угод, тобто до
  32 400 USD у позиціях — утричі більше за рахунок. Програма показуватиме це число.
- **Щодня автоматично** (Планувальник завдань Windows), як попередній паперовий тест. Результат — у файлі
  `paper_forward_confluence/STATUS_UA.md`.
- **Лише папір.** Жодних ордерів, жодних ключів біржі, жодних торгових інструментів ATAS.

## Як це читати (файл `paper_forward_confluence/STATUS_UA.md`)

- **Вгорі** — коли оновлено, до якої години є повні дані, і чи всі монети завантажені (якщо Binance чи інтернет підвели,
  там буде написано, яких монет і яких годин бракує; угоди по них дорахуються пізніше, нічого не губиться).
- **«Головне: чи працює правило»** — скільки угод уже закрито, середній результат угоди після витрат, t і порівняння з
  порогом успіху. До 01.06.2027 тут стоїть «ще рано» — числа проміжні.
- **«Відкриті угоди»** — монета, час і ціна входу, стоп, тейк і час, коли угода закриється за часом, якщо раніше не
  спрацює стоп чи тейк.
- **«Закриті угоди»** — останні 50 угод з результатом і причиною виходу (стоп, тейк, час, зняття з торгів). Повний список —
  у `trades_forward.csv`.
- **«Перенесені з історії»** — угоди, відкриті ще до 01.12.2026. Вони не рахуються, але поки вони відкриті, на тій самій
  монеті нова угода не відкривається (так само, як було в історичному тесті).
- **«Паперовий рахунок»** — що було б з 10 000 USD при 200 USD на угоду: рахунок, найбільша просадка, найбільша кількість
  одночасних угод.
- **«Для порівняння»** — як те саме виглядало на історії 2024–2026 і як за ці ж дні зробили б два «порожні» правила
  (шорт просто після бічного коридору і шорт випадкової монети в ту саму годину). Це лише довідка.
- Програма записує угоди **заднім числом**: вона запускається раз на день і рахує, що правило зробило б погодинно. Тобто
  це перевірка правила, а не того, чи встигли б ви його виконати.

## Чесні застереження (записані заздалегідь)

1. **Правило вибрали після того, як побачили історію 2020–2026.** Тому його історичні плюси — не доказ. Лише нові дні щось
   покажуть. Навіть успіх тут — це «на папері, на одному відрізку часу», а не гарантія.
2. **Комісія на тонких альткоїнах може бути вищою за 0,15%** через спред і прослизання. Реального виконання тут немає.
   Програма окремо покаже результат на малоліквідних, середніх і ліквідних монетах і при меншій комісії.
3. **Шорти на монетах, які знімають з торгів.** В історії такі шорти були прибутковішими. Але після оголошення про зняття
   Binance часто забороняє відкривати нові позиції; на папері угода є, а насправді відкрити її могло бути неможливо. Такі
   угоди програма покаже окремо.
4. **Шорти скупчуються в часі.** Пробої вниз часто трапляються одночасно на багатьох монетах — під час загального падіння
   ринку. Багато угод в один тиждень — це фактично одна ставка на ринок. Тому t рахується з урахуванням тижнів, а програма
   показує, скільки угод припадає на найкращі й найгірші тижні.
5. **Широкий стоп.** Коли спрацьовує стоп, збиток угоди в середньому −12,7%, найбільший в історії −19,1%. З плечем одна така
   угода може коштувати дуже дорого.
6. **Сотні угод одночасно.** Без обмеження кількості одночасних угод сумарні позиції можуть утричі перевищувати рахунок.
   Паперовий рахунок це показує, але не вирішує, як торгувати насправді.
7. **Нові монети.** В історичному тесті були лише монети з історією ≥ 180 днів (бо інакше не було б що перевіряти). На
   нових днях так зробити не можна без заглядання в майбутнє, тому тут беруться й молоді монети (від 31-го дня). Їхні угоди
   програма покаже окремо.
8. **Перші дні до запису плану.** Угоди з входом 01–03.12.2026 могли вже відбутися до того, як цей план записано. Ніхто їх
   не рахував; вони входять у тест за правилом розділу 11 плану «збігу ознак» (рахуються входи від 01.12.2026), а програма
   покаже їх окремо і покаже результат без них (лише для довідки).
9. **Лише папір.** Жодних справжніх грошей, ордерів чи торгових інструментів. Рішення про будь-які реальні дії — тільки ваше
   і тільки після оцінки.
10. **Перерва в даних теж закриває угоду.** Як в історичному тесті, якщо в даних монети з'являється пропуск годин або
    ціна між двома годинами стрибає в 1,5 раза, історія монети «розрізається»: відкрита угода закривається за останньою
    ціною зі штрафом 2% (як при знятті з торгів), а після розрізу знову 30 днів без угод. Програма покаже, скільки угод
    закрилось саме так і з якої причини.

---

**Technical sections below are written in English for the builder. Where this text is ambiguous, the ambiguity is
recorded as a plan error in the change log at the end and reported in `STATUS_UA.md`; it is not silently resolved.**

All paths are relative to `research/csi/tradingview/`. Node v24, plain Node (no npm packages), no Python. Only public,
unauthenticated endpoints: `https://fapi.binance.com` (`/fapi/v1/exchangeInfo`, `/fapi/v1/klines`, `/fapi/v1/fundingRate`)
and `https://data.binance.vision`. No API keys, no private endpoints, no order or trading tools, no ATAS MCP tools.
References: **WY** = `PREREGISTRATION_WYCKOFF.md`, **CF** = `PREREGISTRATION_CONFLUENCE.md`.
`/fapi/v1/time` (public server time) is also used (section 3.1). Symbols are percent-encoded as UTF-8
(`encodeURIComponent`) in every URL and query string (non-ASCII tickers exist).

## 0. Status of the rule

- The rule is WY variant `S_T7R3_X4` (canonical WY id), identical to CF variant `M_S_B_00_Z6` (CF §4.2: family M, dir S,
  anchor B = WY T7R3, mask 0, exit Z6 = WY X4). It is the only CF §11 forward candidate (Tier 2, "кандидат, не PASS").
- Result-informed choices (CF §0): the R3 box and the X4 exit were chosen because this combination was the best WY variant
  over 2020-01-01..2026-11-30. No period of 2020–2026 is unseen. Only entries at or after **2026-12-01 00:00 UTC
  (`F0 = 1796083200000`)** are evidence.
- Historical reference (computed at plan writing from `analysis/wyckoff/trades_A_top.csv.gz`, rows `id = S_T7R3_X4`):
  4,825 trades in total (RA 606, RB 500, HA 1,831, HB 1,888). Entries 2024-01-01..2026-11-30 (HA ∪ HB): n = 3,719, mean
  net_015 = +1.901%, win rate (net_015 > 0) 57.73%, 130 weeks with entries, average hold 130.8 h; exit reasons: `sl` 931
  (25.0%, mean −12.67%), `time` 2,222 (59.7%, mean +3.48%), `tp` 565 (15.2%, mean +19.69%), `delist` 1; entries per calendar
  month: median 94, min 8, max 318. Cell means from `RESULTS_WYCKOFF_UA.md` §4.6: HA +1.84%, HB +1.96%.
- Nothing in this plan changes any threshold, box, trigger, exit, cost or the one-trade rule of WY.

## 1. The rule, restated in full (short only; `dir = −1`)

Everything below is WY §1.2, §2, §2.1, §4 (T6a, T7), §5 (X4) restricted to this one variant. Where this restatement and WY
differ, **WY wins** and the difference is a plan error.

### 1.1 Rows, segments, base series

- A symbol's series = its 1h bars in ascending `ms` (`ms` = bar **open** time UTC, ms since epoch), fields
  `o, h, l, c, v, qv, n_trades, tb` (open, high, low, close, volume, quote_volume, trades, taker_buy_volume). Parsing:
  `Number()` of each field, float64.
- **Segment cuts** (WY §1.2): a cut is placed between consecutive kept rows `i−1` and `i` if
  `ms[i] − ms[i−1] != 3600000` **or** `max(o[i]/c[i−1], c[i−1]/o[i]) >= 1.5`. A segment is a maximal run of rows without a
  cut; `s0` = its first row, `b` = its last row (in live mode `b` may still be unknown, section 3). Nothing below crosses a
  cut.
- Prefix sums inside a segment (WY §2): for a series `x`, `P[0] = 0`, `P[k+1] = P[k] + x[s0+k]` (float64, ascending); the
  sum over rows `[p, q]` is `P[q−s0+1] − P[p−s0]`; a mean is that sum divided by the row count. Any window that reaches a
  row `< s0` is null. Every condition involving a null is **false**. Non-finite results are null.
- `D_i = 2·tb_i − v_i`; `d_i = D_i / v_i` (null if `v_i = 0`). `S_i = h_i − l_i`.
- `TR_{s0} = h_{s0} − l_{s0}`; for `i > s0`: `TR_i = max(h_i − l_i, |h_i − c_{i−1}|, |l_i − c_{i−1}|)`.
- `ATR_i = (sum of TR over [i−23, i]) / 24` via prefix sums; null if `i − 23 < s0`. Simple mean, not Wilder.
- **Prior 14-day box (R3: N = 336, k = 17)** at row `i`: rows `[i−336, i−1]`; `RL⁻_i = min l`, `RH⁻_i = max h` (exact),
  `W⁻_i = RH⁻_i − RL⁻_i`, `VMA⁻_i = (sum of v over [i−336, i−1]) / 336` (prefix sums); all null if `i − 336 < s0`.
  `valid⁻_i` ⇔ `W⁻_i > 0` AND `W⁻_i <= 17 * ATR_{i−1}` (false if `ATR_{i−1}` null).
- `HH72_i = max(h[i−71..i])` (exact; the WY R1 current-box high `RH_i`); null if `i − 71 < s0`.
- **Signal region** (WY §1.2): `a = s0 + 720` (the first 30 days of every segment are warm-up).
- Float expressions are evaluated literally as written (`1.5 * ATR_{i−1}`, `1.5 * VMA⁻_i`, `17 * ATR_{i−1}`,
  `0.5 * ATR_s`, `0.25 * W⁻_s`, `0.7 * v_s`, `0.25 * ATR_i`, `1.15 * E`, `E * 0.80`), as in `analysis/wyckoff/wy_A.js`.

### 1.2 Breakout bar (WY T6aR3, short)

Row `s` is a **T6aR3-short anchor** iff all of:
`valid⁻_s` AND `S_s >= 1.5 * ATR_{s−1}` AND `v_s >= 1.5 * VMA⁻_s` AND `c_s < RL⁻_s` AND `d_s <= −0.10`.

### 1.3 Pullback signal (WY T7R3, short)

For **every** anchor `s` (each processed independently; a later anchor does not cancel an earlier one):
`j` = the first row in `[s+1, s+48]` (inside the segment) with `h_j >= RL⁻_s − 0.5 * ATR_s`. If such `j` exists, a
**signal fires at `j`** iff `c_j <= RL⁻_s + 0.25 * W⁻_s` AND `mean(v[s+1..j]) <= 0.7 * v_s`, where
`mean(v[s+1..j]) = (sum of v over [s+1, j]) / (j − s)` via prefix sums. If the first touching row fails these two
conditions, anchor `s` produces no signal (the search stops at the first touch). The signal array is the OR over anchors.
The signal at `j` uses only rows `<= j`, so it is known at the close of bar `j`.
Anchors are computed at every row `s` of the segment where their inputs are non-null (from `s0 + 336`), **including rows
before `a`**; only the signal row `j` must satisfy `a <= j` (1.4). This is what `analysis/wyckoff/wy_A.js` does
(anchors over all rows, signal list restricted to local rows `>= 720`). The search for `j` never leaves the segment; in
live mode, while the segment is open and rows up to `s+48` have not all arrived, the search simply continues as rows
arrive (no row after the settled horizon, 3.4, is ever used).

### 1.4 Entry and the one-trade rule (WY §5)

- A signal at row `i` with `a <= i` and row `i+1` existing in the same segment gives an entry at `E = o_{i+1}`, entry time
  `entry_ms = ms[i+1]`. A signal on the last row of a segment (`i = b`) gives no trade. `ATR_i` null → ignored.
- **One open trade per symbol:** a signal at row `i` is taken only if `ms[i] >= ms[exit bar]` of this symbol's previous
  trade (a signal on the previous trade's exit bar may be taken). Not queued. The rule runs over the symbol's whole
  history (all segments, history and live) in time order, starting from the symbol's first row.

### 1.5 Exit X4 (WY §5, short mirror)

- `stop = min(HH72_i + 0.25 * ATR_i, 1.15 * E)`; `take = E * 0.80`; cap = 168 bars.
- Bars `j = i+1 .. i+168` are processed in order (the entry bar `i+1` included):
  (1) `o_j >= stop` → exit at `o_j`, reason `sl`; (2) else `o_j <= take` → exit at `o_j`, `tp`;
  (3) else `h_j >= stop` → exit at `stop`, `sl`; (4) else `l_j <= take` → exit at `take`, `tp`.
  Stop and take in the same bar → stop.
- No stop/take by bar `i+168` → exit at `c_{i+168}`, reason `time`.
- Exit time = `ms[j] + 3600000` (close of the exit bar). Exit bar = `j`. For a full time exit, exit time = `entry_ms + 168 h`.
- **Segment end before exit (WY §5):** if the segment is **closed** (section 3.3) at row `b` and the trade has not exited
  by row `b`, it exits at `c_b · (1 − 0.02 · dir) = c_b · 1.02`, reason `delist`, exit bar `b`, exit time `ms[b] + 1 h`.
  A stop/take/time exit on or before row `b` always takes precedence. While a segment is open (live), an unfinished trade
  stays open (WY `end_of_data` trades are therefore **not** dropped in live mode; they finish when the bars arrive).

### 1.6 Returns and costs (WY §5)

- `gross = dir · (exit / E − 1) = −(exit / E − 1)`.
- `fund = dir · Σ funding_rate` over the symbol's funding rows with `entry_ms < fms < exit_time` (strict on both sides;
  ascending; `fms = Math.round(ms / 60000) * 60000`; all of the symbol's funding rows, not limited to the segment; a
  missing row contributes nothing). For a short, a positive rate makes `fund` negative, i.e. the short receives it.
- `net_c = gross − 2c − fund` for `c ∈ {0.0015 (primary), 0.0005, 0}`. Primary metric: **`net_015`**.

## 2. Universe in live mode

1. **Candidate contracts:** every symbol ever listed by `exchangeInfo` (any status) or present in
   `exports/big/wyckoff/manifest.json`, with `contractType = "PERPETUAL"`, `quoteAsset = "USDT"`, symbol ending in `USDT` and
   containing no `_`. Non-ASCII symbol names (e.g. `我踏马来了USDT`) are valid symbols and are kept.
2. **Crypto only (WY §1.1, manifest `assetClass`):** `contractType = "TRADIFI_PERPETUAL"` (stocks, metals, commodities, FX,
   pre-IPO) is never taken. Quarterly contracts, COIN-M, USDC/USD1/other-quote contracts are not candidates.
3. **Named exclusions (WY §1.1 item 3, unchanged):** `BTCDOMUSDT, DEFIUSDT, BLUEBIRDUSDT, FOOTBALLUSDT, USDCUSDT`.
4. **Segment class.** Every segment has a class fixed once:
   - segments whose first row is before `F0`: exactly the WY classification — manifest `assetClass = "crypto"` symbols, and
     for `ANTUSDT`, `MDTUSDT`, `NUUSDT` only their first segment (WY §1.1 item 2); all later segments of these three are
     excluded. Crypto symbols that are absent from the manifest's included list (history < 180 days at 2026-11-30, e.g.
     the 16 contracts first traded 2026-06-04..2026-10-25 and still `TRADING` on 2026-12-03) use the manifest
     `assetClass`; a symbol absent from the manifest uses the exchangeInfo rule of the next item;
   - segments whose first row is at or after `F0` of a symbol that **already had a universe segment before `F0`** (a new
     segment after a gap, a removed zero-trade run or a 1.5× jump): the symbol's pre-`F0` class is inherited (so
     `ALLUSDT` stays in, consistently with WY), except that the segment is excluded if the `exchangeInfo` entry seen at the
     first daily run whose data contain the segment's first row has `contractType != "PERPETUAL"` (e.g. a ticker re-used
     for a stock contract, as happened to ANT/MDT/NU). Later segments of `ANTUSDT`, `MDTUSDT`, `NUUSDT` stay excluded (WY);
   - all other segments whose first row is at or after `F0` (new listings, relistings of symbols with no universe segment
     before `F0`): class from the `exchangeInfo` entry seen at
     the **first daily run whose data contain the segment's first row** (`contractType` must be `PERPETUAL`). For these
     new segments only, two exclusions are added now, before any forward data, to keep WY's intent ("index contracts and
     stablecoins are not coins") for contracts that did not exist when WY was written: `underlyingType = "INDEX"`, and
     base asset (after removing a `1000/10000/100000/1000000/1M` prefix) in the stablecoin list of
     `paper_forward2/frozen_rule.json → F2.exclusions.stablecoins` (copied here so this plan is self-contained: `USDT USDC
     BUSD TUSD USDP PAX DAI UST FDUSD AEUR EURI EUR GBP AUD XUSD USD1 BFUSD USDE RLUSD USDS KGST U RWUSD PYUSD SUSD USDJ
     IDRT BIDR BVND FRXUSD USDEB`). Pre-existing segments keep the WY classification unchanged (so, as in WY, `ALLUSDT`,
     an index contract that WY kept, stays in).
   - The class and the exchangeInfo record used are stored in the registry (section 4.6) and never re-decided.
5. **No 180-day minimum in live mode.** WY §1.1 item 4 dropped segments shorter than 4,320 rows; that uses the segment's
   *future* length and cannot be applied causally (a contract delisted after 100 days would be dropped retroactively,
   exactly the survivorship bias WY caveat 4 describes). In live mode every segment of the right class trades from its own
   `a = s0 + 720`, whatever its eventual length. This affects only segments that had fewer than 4,320 rows on
   2026-11-30 or start later; its effect is reported separately (section 7, "segment age"). WY segment cuts, warm-up,
   one-trade rule and delisting exit are unchanged.
6. **Relisting = new segment.** When a ticker returns after a cut (a gap, a removed run of ≥ 24 zero-trade bars, or a
   ≥ 1.5× open/close jump), the rows after the cut form a new segment with its own `s0`, its own warm-up `a = s0 + 720`
   and its own class (item 4). The one-trade rule still runs over the symbol's whole history (WY §5).
7. **Delisted contracts stay in:** a contract delisted after `F0` keeps all its forward trades; an open trade is closed by
   the delisting exit (1.5).

## 3. Live segments: which bars exist and when a segment ends

### 3.1 Closed bars only

A bar is used only if it is **closed**: `ms + 3600000 <= run_time` (and the API's `closeTime < run_time`). The currently
forming bar is never stored. `Hc = floor(run_time / 3600000) * 3600000 − 3600000` = open time of the last closed hour.
`run_time` = `min(local clock, Binance server time from GET /fapi/v1/time)`, read once at the start of the run, so a
local clock running ahead can never admit a forming bar; if the server time cannot be read, the run fetches nothing and
computes offline. Every time comparison of this plan that mentions a run (`run_time >= …`) uses this value.

### 3.2 Zero-trade bars (same rules as `analysis/wyckoff/trim_klines.js`)

Binance keeps printing flat bars with `trades = 0` before trading starts and after a contract stops trading. As in the WY
data: leading zero-trade bars of a symbol's series are removed; an inner run of **≥ 24** consecutive zero-trade bars is
removed (it becomes a gap, i.e. a cut); shorter inner runs are kept as normal bars. In live mode a zero-trade run that
reaches the last closed bar is **pending**: while it is shorter than 24 bars and no bar with `trades > 0` follows, the
symbol is not computed past the last bar before the run. As soon as a bar with `trades > 0` follows a run of < 24 bars, the
run is kept; as soon as the run reaches 24 bars, it is removed, and the segment is closed at the last traded bar before it.

### 3.3 Segment end (closed) in live mode

A live segment is **closed** at row `b` (the last kept row) when any of these is settled:
1. a cut after `b` (a confirmed gap, section 4.3; a removed run of ≥ 24 zero-trade bars; or a ≥ 1.5× jump to the next
   row);
2. `exchangeInfo` shows the symbol with `status != "TRADING"` (e.g. `SETTLING`, `CLOSE`, `PENDING_TRADING`) or no longer
   lists it, at a run with `run_time >= ms[b] + 2 h`, and no bar with `trades > 0` exists after `b`. The observation
   (time and status) is stored in the registry and is final; bars with `trades > 0` that appear later after such a closure
   start a new segment and are flagged in `STATUS_UA.md` as an anomaly. Zero-trade bars after `b` (a pending run) are
   dropped, as `trim_klines.js` drops trailing zero-trade runs;
3. **lag closure:** the symbol is lagging (4.3) with last stored traded bar `b`, at a run with `run_time >= ms[b] + 7 days`
   a successful klines response from `ms[b] + 1 h` still returned no bar with `trades > 0`, and the daily-file procedure
   (4.3) found no traded bar after `b` for any UTC day it checked. This prevents a contract that silently stops printing
   from staying open for ever and blocking the evaluation (6.2). The observation is stored and final; later traded bars
   start a new segment (anomaly, as in item 2).
Otherwise the segment is **open** (the live analogue of WY `end_of_data`). On closure, an open trade takes the delisting
exit of 1.5 at row `b`. The **cause** of every closure (`status`, `zero_run_24`, `gap`, `jump_1_5x`, `lag`) is stored in
the registry; trades with reason `delist` are reported by cause (section 7 item 6), because a gap or a 1.5× jump closes a
trade with the 2% penalty exactly as a delisting does (literal WY §1.2 and §5; WY's data had no gap shorter than 7 days,
so this case did not arise there).
A symbol is fetched only at runs whose `exchangeInfo` lists it (any status). A symbol not listed is not fetched; if its
last segment is open, item 2 applies. For a symbol that reappears after a closure, fetching starts at
`max(last stored ms + 1 h, onboardDate floored to the hour)`. An HTTP 400 "invalid symbol" answer for a listed symbol is a
fetch failure (4.3).

### 3.4 Settled horizon

For each symbol, `settled_ms` = the latest bar time up to which every hour after the history is decided: present (with
`trades > 0`, or inside a finished zero-trade run of < 24 bars), inside a removed run of ≥ 24 zero-trade bars, or a
confirmed gap. After a closure (3.3), the hours from `ms[b] + 1 h` up to the latest run's `Hc` count as decided (no
segment exists there) until a traded bar appears; so a delisted symbol never holds up completeness (6.2, 8). An
unconfirmed missing hour or a pending zero-trade run stops the horizon before it. Signals, entries and
exits of a symbol are computed only from rows with `ms <= settled_ms`. Consequently the record never has to be revised
when late data arrive: it only grows. Every run recomputes the whole record from the stored data (section 9.3), so the
result depends only on the stored bars, the stored funding and the registry, not on when or how often the program ran.

## 4. Data

### 4.1 History (to 2026-11-30 23:00 UTC)

- Symbols with a file in `exports/big/wyckoff/k1h/`: those rows exactly as stored (already trimmed by the WY pipeline),
  read-only. Funding: `exports/big/wyckoff/funding/<SYMBOL>.csv` (rows with `fms < F0`).
- Candidate symbols without a WY `k1h` file (younger than 180 days at 2026-11-30, or never in the archive list): rows with
  `ms < F0` are built into the forward cache by the WY procedure (`analysis/wyckoff/fetch_klines.js` → `trim_klines.js`
  logic: `data.binance.vision` monthly 1h kline zips, daily zips for missing days, SHA-256 checked against `.CHECKSUM`;
  the 180-day exclusion of `trim_klines.js` is **not** applied, see 2.5). Functions of `analysis/wyckoff/lib_vision.js` may be
  imported read-only. If the archive lacks the symbol, `fapi/v1/klines` from its first bar is used. Their funding before
  `F0`: `fapi/v1/fundingRate`. History is required only for symbols whose pre-`F0` series has a bar at 2026-11-30 23:00
  UTC (manifest `lastBar`, or the archive files for symbols absent from the manifest): any other pre-`F0` segment is
  closed before `F0`, cannot hold a trade open at `F0`, and a return of the ticker starts a new segment, so the builder
  may skip such symbols' history; the result is identical.
- The WY folders are never written to.

### 4.2 Live bars (from `F0` onward)

- `GET /fapi/v1/klines?symbol=S&interval=1h&startTime=…&limit=…` from the first missing hour (for a WY symbol: `F0`; for a
  new contract: its `onboardDate` floored to the hour) up to `Hc`. Field map: `[0]` ms, `[1]` o, `[2]` h, `[3]` l, `[4]` c,
  `[5]` v, `[7]` qv, `[8]` trades, `[9]` tb (taker buy base volume). Bars after `Hc` are discarded.
- Live bars are stored append-only in the forward cache (4.5). A stored bar is never overwritten; if a later response or a
  `data.binance.vision` daily file disagrees with a stored bar, the stored bar stays and the mismatch is counted in
  `status.json → data.mismatches` (descriptive).
- History and live bars of a symbol are concatenated in `ms` order; the segment rules of section 3 then apply to the whole
  series. (On 2026-12-03, every non-delisted WY symbol's history ends exactly at 2026-11-30 23:00 and every delisted one
  ends earlier, so the join at `F0` creates no artificial gap; the builder re-checks this and stops on a violation.)

### 4.3 Missing hours, outages, retries

- An HTTP error, timeout or rate-limit answer is a **fetch failure**, never evidence of a missing bar: the symbol is
  retried within the run (up to 3 times with back-off; HTTP 429/418: wait `Retry-After`, and if it repeats, end the run's
  fetching and compute with what is stored) and again at the next run.
- An hour `t <= Hc` that a **successful** klines response covering `t` did not return, while it returned a later bar, is
  **missing**. Each run then tries the `data.binance.vision` daily file
  `data/futures/um/daily/klines/<S>/1h/<S>-1h-<YYYY-MM-DD>.zip` (with `.CHECKSUM`). If that file has the hour, the bar is
  filled from it. The hour becomes a **confirmed gap** (a real cut, exactly as a gap in the WY data) when the verified
  daily file exists and lacks it, or when a run at least 7 days after the end of that UTC day still has neither source.
  Confirmed gaps are stored in the registry and never revisited.
- A symbol whose stored bars simply stop before `Hc` (no later bar returned) is **lagging**, not missing; it waits. After
  7 days of lag the daily-file procedure is applied to the lagging days as well.
- `status.json → data` and the top of `STATUS_UA.md` show: last closed hour `Hc`; number of universe symbols; how many are
  settled through `Hc`; the lagging symbols with their `settled_ms`; open (unconfirmed) missing hours; confirmed gaps;
  fetch failures of this run; mismatches with daily files.

### 4.4 Funding

- `GET /fapi/v1/fundingRate?symbol=S&startTime=…&limit=1000` (paged), stored append-only per symbol from `F0` (and before
  `F0` for symbols without a WY funding file). Rows with `fms < F0` come from the WY funding file when it exists; rows with
  `fms >= F0` from the API; duplicates by `fms` keep the first stored row.
- Funding is fetched only for symbols that have a trade of the rule (forward or carried-over), of baseline B0 or of
  control B1 (section 7), or an open trade valued in the paper account (section 8); it is used only for trade costs.
- A closed trade is **final** only after a successful funding fetch at a run with `run_time >= exit_time + 1 h` (one hour
  of margin so that the last rate before `exit_time` is surely published); until then it is
  shown as closed with "фінансування ще не завантажено" and is not counted in any statistic. If the API returns no rows for
  part of the interval (e.g. a delisted contract), the WY rule applies (missing rows contribute nothing); if no successful
  funding response is possible for 7 days after `exit_time`, the trade is finalised with the rows stored so far and flagged.

### 4.5 Cache (git-ignored)

`exports/big/forward_confluence/` (ignored by `exports/.gitignore` → `big/`): `k1h_hist/` (history of non-WY symbols),
`k1h_live/<SYMBOL>.csv.gz` (live bars, WY column order `ms,open,high,low,close,volume,quote_volume,trades,taker_buy_volume`),
`funding/<SYMBOL>.csv`, `vision_daily/` (verified daily zips or their parsed rows), `exchangeinfo/<run UTC>.json` (each
run's raw exchangeInfo, for audit), `registry.json` (mirror of the registry). Losing the cache loses nothing essential:
it is rebuilt from public data, and the registry is restored from the committed `status.json`.

### 4.6 Registry (committed inside `status.json`)

For every candidate symbol seen: first-seen run time, `onboardDate`, `contractType`, `underlyingType`, base asset; for every
segment: first row time, class and the exchangeInfo record used (2.4); delisting/status observations used in 3.3; confirmed
gaps (4.3); flagged anomalies. Each run reads the previous registry first and only appends to it.

### 4.7 Request pacing

Klines: at most 5 requests per second, `limit` ≤ 99 when ≤ 99 bars are needed (request weight 1), larger only for
catch-up. FundingRate: at most 1 request per second (its limit is 500 per 5 minutes per IP). A generic `User-Agent`; no
personal data in any request.

## 5. Forward window and carried state

- **Forward trade** = a trade of this rule on a live-universe segment with `entry_ms >= F0` (= 2026-12-01 00:00 UTC). Its
  signal bar may be earlier (a signal on the 2026-11-30 23:00 bar enters at `F0` and counts).
- The simulation runs over each symbol's full history and live bars in time order, so the one-trade state at `F0` is the
  exact continuation of the backtest. A **carried-over trade** (entry before `F0`, exit after `F0`; including trades WY did
  not record because their segment was `end_of_data`) is completed with live bars, blocks new entries on its symbol until
  its exit bar (1.4), and is shown in `STATUS_UA.md` and `status.json`, but is **never counted** in any forward statistic.
- **Before-plan flag:** forward trades with `entry_ms` earlier than the commit time of the first commit that added this
  plan file (`git log --diff-filter=A --format=%cI -- PREREGISTRATION_FORWARD_CONFLUENCE.md`) are counted (CF §11 fixes
  the window start at `F0`) and are also reported separately (count, mean) with the flag `before_plan_commit`; the
  interim and final reports also show the statistics of section 6.1 without them (descriptive, never the verdict). The
  builder writes that commit hash and time into `frozen_rule.json`.
- **Disclosed conflict with CF §11.** CF §11 says this plan is written and committed "before its first forward entry",
  and also that the forward test uses entries from 2026-12-01 00:00 UTC. Both cannot hold: CF's results were finished on
  2026-12-03, after `F0`. The entry-time rule is kept (it was fixed before any forward data existed, and moving the start
  to the commit time would be a choice made after `F0`); the plan writer and the reviewer state that they computed
  nothing on bars, funding or signals after 2026-11-30 23:00 UTC. The only post-`F0` input read was the contract
  metadata of one `exchangeInfo` call (section 2), which carries no price or volume.

## 6. Evaluation (fixed now)

### 6.1 Statistic (WY §3.6, as used in WY §6)

For a set of final forward trades with `x` = `net_015`, mean `m`, count `n`: clusterings by symbol, by week of `entry_ms`
(`week(ms) = floor((ms − 345600000) / 604800000)`, weeks start Monday 00:00 UTC) and by (symbol, week). For clustering `K`
with cluster sums `S_k`, counts `n_k`, `G_K` clusters:
`V_K = G_K/(G_K−1) · (Σ_k S_k² − 2m·Σ_k S_k·n_k + m²·Σ_k n_k²) / n²` (the three sums accumulated in ascending cluster-key
order: symbol by JS string comparison, week numerically, pairs by symbol then week).
`V = max(V_sym, V_wk, V_sym + V_wk − V_sw)`; `t = m / √V`; `df = min(G_sym, G_wk) − 1`. If `min(G_sym, G_wk) < 2` or
`V = 0`, `t` is null. Reported alongside (not used): the symbol-only, week-only and plain trade-level t, and the one-sided
`p = 1 − F_{t,df}(t)` (regularized incomplete beta as in `analysis/trend_delta/grid_A.js`).

### 6.2 Evaluation cohort and date

- Cohort `K(C)` = all forward trades with `F0 <= entry_ms < C`. Every such trade has `exit_time <= C + 167 h` (cap 168
  bars), so the cohort is complete once data are settled through `C + 7 days − 1 h` for every live-universe symbol and
  the funding of every cohort trade is final. Using an entry cut instead of "trades closed so far" avoids over-weighting
  fast exits (stops and takes) at the evaluation moment. The baselines and secondary reports (section 7) are not
  needed for completeness and never delay the verdict.
- **Formal cut:** `C_0 = 2027-05-25 00:00 UTC` (so the cohort is fully closed by 2027-06-01 00:00 UTC, six months after
  `F0`). The verdict is computed at the **first daily run on or after 2027-06-01 00:00 UTC** at which `K(C_0)` is complete.
  If data are incomplete, `STATUS_UA.md` says "оцінка чекає повних даних" and the next run tries again (the cohort is
  fixed by `C_0`, not by the run date).
- If `n(K(C_0)) < 100`: the cut moves by whole days, `C_k = C_0 + k days`, and the verdict is computed for the **first**
  `k` with `n(K(C_k)) >= 100`, at the first run at which `K(C_k)` is complete. The last allowed cut is
  `C_max = 2027-11-24 00:00 UTC` (cohort closed by 2027-12-01). If `n(K(C_max)) < 100`, the verdict is
  **«недостатньо угод»**.
- **Verdict** (computed once, on that cohort, never revised):
  - **«підтверджено на нових днях»** iff `n >= 100` AND `m > 0` AND `t` non-null AND `t >= 2` (CF §11);
  - **«не підтверджено»** if `n >= 100` and any of these fails;
  - **«недостатньо угод»** as above;
  - before the verdict: **«ще рано»**.
- The cohort's `n`, `m`, `t`, `df`, `G_sym`, `G_wk`, the cut used and the run time are written to
  `status.json → evaluation` and stay there unchanged after the verdict.

### 6.3 Interim reports

Before the verdict, every run shows the same statistics on all final forward trades so far, labelled
"проміжні числа, нічого не вирішують". Interim numbers can neither end the test early nor change the rule, the cohort, the
date or the threshold. After the verdict the record may keep running descriptively (the owner decides); later trades never
change the verdict.

## 7. Secondary reports (descriptive only; none of them decides anything)

On the evaluation cohort (after the verdict) and on all final forward trades (interim), each with n:
1. Win rate (share `net_015 > 0`); mean `net_005`, `net_0`; break-even cost per side `c* = mean(gross − fund) / 2`.
2. By exit reason (`sl`, `tp`, `time`, `delist`): count, share, mean `net_015`; average hold in hours.
3. Versus history (section 0): forward mean and win rate next to the 2024–2026 values (+1.90%, 57.7%; HA +1.84%, HB
   +1.96%; exit-reason shares `sl` 25.0%, `tp` 15.2%, `time` 59.7%) and whether +1.90% lies inside the forward interval `m ± 2·√V`.
4. Liquidity buckets by `QV720_i = mean(qv[i−719..i])` at the signal bar (WY §6): low < 200,000, mid [200,000, 2,000,000),
   high ≥ 2,000,000 USDT per hour.
5. Segment age at entry: `< 180 days` vs `>= 180 days` since `ms[s0]` (shows the effect of 2.5).
6. Contracts that were closed (3.3) within 30 days after entry (delisting risk; caveat 3), and trades with reason `delist`,
   split by closure cause (`status`, `zero_run_24`, `gap`, `jump_1_5x`, `lag`).
7. Clustering: number of weeks with entries; share of Σ`net_015` from the best 5 weeks and the best 5 symbols; mean without
   the 3 symbols with the largest Σ`net_015`.
8. `before_plan_commit` trades (section 5): count and mean.
9. **Baseline B0 — box only** (`S_T0R3_X4` of WY, its historical cell means −0.51 / +0.14 / −0.73 / +0.01% for
   RA / HA / RB / HB). Signal at `i`: onset of `flat_i` (R3) with `flat_i` ⇔ `0 < W_i <= 17 * ATR_i` AND
   `|c_i − o_{i−335}| <= 0.25 * W_i`, current box `[i−335, i]` (`W_i = max h − min l`), onset = `flat_i` true and
   `flat_{i−1}` false (null → no onset); same entry, X4 exit, costs, one-trade rule (its own state, carried from history)
   and forward window. Reported: n, mean, win rate, clustered t.
10. **Baseline B1 — random short at the same hour.** For each final forward trade `(symbol, entry_ms)`: pool = all other
    live-universe symbols whose segment has a row `r` with `ms[r] = entry_ms − 1 h` in its signal region (`r >= a`), a
    row with `ms = entry_ms` in the same segment, and non-null `ATR_r`; sorted by JS string comparison. Seed `h` = FNV-1a
    32-bit of the UTF-8 bytes of `<symbol>|<entry_ms>|20261201` (`h = 0x811c9dc5`; per byte `h ^= byte;
    h = Math.imul(h, 0x01000193) >>> 0`); `k = floor(mulberry32(h)() · |pool|)` with WY's `mulberry32`. The control trade
    is a short on `pool[k]` with signal row `r`, entry `o_{r+1}`, the X4 exit and costs of section 1 on that symbol's own
    bars and funding, no one-trade rule. Reported: control mean, and the paired difference forward − control with its
    two-way clustered t (clusters of the forward trade). It shows whether the rule beats shorting any coin at the same
    moments (i.e. whether it is more than market timing). The pool of a trade is formed only when every live-universe
    symbol is settled through `entry_ms` (otherwise a late symbol could change the pool and the draw); controls then wait
    while their own symbol is not settled.

## 8. Paper account illustration (descriptive only)

- Start equity 10,000 USD at `F0`. Every forward trade has a fixed notional of **200 USD** (2% of the **starting** equity;
  no compounding), no leverage on the trade, **no limit on concurrent trades**, all forward trades taken (carried-over
  trades excluded). P&L of a trade = `200 · net_015`, booked at its exit time.
- **Daily equity** at each 00:00 UTC `D` from `F0` to the last `D` with all symbols settled through `D − 1 h`:
  `10,000 + Σ 200·net_015` of final trades with `exit_time <= D` `+ Σ 200·(−(c_last/E − 1) − 0.003 − fund_to_D)` over
  trades with `entry_ms < D < exit_time`, where `c_last` = close of the bar with `ms = D − 1 h` and `fund_to_D` = `fund`
  over `entry_ms < fms < D` (the mark-to-market value if everything were closed at that close, both fees included).
- Reported: current equity, return %, maximum drawdown = max over days of `(peak − equity) / peak` (peak includes the
  start), maximum number of concurrent open trades and maximum open notional (`200 ×` that number) as % of 10,000.
- Historical illustration of the same account (computed at plan writing from the 3,719 trades of 2024–2026, realized at
  exit times only, not evidence): end 24,140 USD, maximum drawdown 11.7%, up to 162 concurrent trades (open notional
  324% of the start equity).

## 9. Implementation and daily operation

### 9.1 Files (new folder `paper_forward_confluence/`; no existing folder is touched)

| File | Content | Committed by |
|---|---|---|
| `frozen_rule.json` | machine-readable copy of sections 1, 2, 5, 6 and 8 (ids `S_T7R3_X4` / `M_S_B_00_Z6`, `F0`, costs, cohort cuts, threshold, account, the hash and committer time of the commit that added this plan) | builder, once, before the first run |
| `forward_confluence.js` | engine: `node forward_confluence.js` (live run), `--selfcheck` (section 9.2), `--offline` (compute from the cache without fetching) | builder, once |
| `auto_update.js` | unattended runner for Windows Task Scheduler, the pattern of `paper_forward2/auto_update.js` | builder, once |
| `update.cmd` | manual runner with Ukrainian messages, the pattern of `paper_forward2/update.cmd` | builder, once |
| `STATUS_UA.md` | plain-Ukrainian status (9.4) | daily run |
| `status.json` | machine status incl. registry, data completeness, open trades, carried-over trades, interim and evaluation statistics, verdict, secondary reports, account, self-check result and the engine's SHA-256 | daily run |
| `trades_forward.csv` | all forward trades (open and closed), one row each, sorted by `(entry_ms, symbol)` | daily run |
| `auto_update.log` | run log, not tracked by git | — |

`trades_forward.csv` columns: `symbol,seg_start_ms,signal_ms,entry_ms,entry,stop,take,time_exit_ms,status,exit_ms,exit,
reason,gross,fund,net_015,net_005,net_0,week,qv720,seg_age_days,closed_within_30d,close_cause,before_plan_commit` (`status` =
`open`, `closed_pending_funding` or `final`; returns rounded to 8 decimals; empty fields for open trades;
`time_exit_ms = entry_ms + 168 h`; `close_cause` = the closure cause of 3.3 for reason `delist`, else empty).

### 9.2 Self-check (must pass before the first commit of the engine and in every daily run)

1. With history data only and WY semantics (WY universe of 649 symbols / 659 segments incl. the 4,320-row rule, WY end
   types, `end_of_data` trades dropped), the engine reproduces the WY universe and segment counts (649 symbols,
   659 segments) and **exactly the 4,825 rows of `id = S_T7R3_X4` in `analysis/wyckoff/trades_A_top.csv.gz`**: the same
   set of `(symbol, signal_ms, entry_ms, exit_ms, reason)`, `entry` and `exit` equal to the printed values, and `gross`,
   `fund`, `net_015` within 1e-8 of the printed (8-decimal) values. (Checked at plan writing: `trades_B_top.csv.gz` has the
   same 4,825 `(symbol, signal_ms, entry_ms, exit_ms, reason)` keys, 0 differences.)
2. In every live run: the live record's trades on WY segments with `exit_time <= F0` are the same set as in step 1 (the
   join cannot change the past).
3. A failed check stops the run with exit code 1; nothing is written or committed.

### 9.3 Daily run

1. Fetch `exchangeInfo`; update the registry (new symbols, segment classes, status observations).
2. Fetch new closed 1h bars for every candidate symbol (and history for symbols never seen); fill/confirm missing hours
   (4.3); fetch funding for symbols with forward or carried-over trades.
3. Recompute the whole record from the stored data: segments, signals, trades of the rule, B0, B1, account, statistics.
4. Run the self-check of 9.2 step 2.
5. Write `STATUS_UA.md`, `status.json`, `trades_forward.csv`.
6. `auto_update.js`: refuses to commit if this plan, `frozen_rule.json` or `forward_confluence.js` are not committed or
   have uncommitted changes, or if the branch is not the one the files were committed on; otherwise commits **only**
   `paper_forward_confluence/STATUS_UA.md`, `status.json` and `trades_forward.csv` (if changed) with an ASCII message,
   e.g. `Paper forward confluence S_T7R3_X4: automatic status update (data through 2026-12-05T00:00Z)` (no symbol names
   in the message), then `git pull --rebase --autostash origin <branch>` and `git push origin <branch>`; never forces,
   never rewrites history. Exit codes as in `paper_forward2/auto_update.js` (0 fine, 1 run failed and nothing saved,
   2 run fine but the git step failed). Run time target ≤ 30 minutes; engine timeout 60 minutes.
7. Schedule: once a day by Windows Task Scheduler (created by the orchestrator, not by the builder), any hour; because the
   record depends only on stored data, a missed day is simply caught up by the next run.

### 9.4 `STATUS_UA.md` (plain Ukrainian, no code words except coin tickers)

In this order: title and one-line "що це" with a link to this plan; update time, last closed hour, data completeness;
**головне** (verdict or "ще рано", number of final forward trades, mean after costs, win rate, t, the success threshold
in words, the formal evaluation date); **відкриті угоди** (монета, час входу, ціна входу, стоп, тейк, вихід за часом не
пізніше ніж; current result of the trade at the last close, marked as provisional); **закриті угоди** (latest 50: монета,
вхід, вихід, причина виходу in words — «стоп», «тейк», «7 днів минуло», «зняття з торгів»; результат після витрат);
**перенесені з історії** (not counted, why they matter); **паперовий рахунок**; **для порівняння** (history 2024–2026, B0,
B1, by exit reason, liquidity, young coins, delisting cases, best weeks); short "як це читати" and the caveats in one or
two lines each. Dates in UTC, written as `03.12.2026 14:00 UTC`.

## 10. What may and may not change

- **Never:** the rule (section 1), the universe rules (section 2), costs, the window start `F0`, the cohort cuts, the
  evaluation date, the threshold, the verdict once computed.
- **Implementation errors** (the engine does something other than this text, or the self-check finds a difference) are
  fixed only to match this text; each fix is listed in the change log below with its date and effect, the whole record is
  recomputed, and `STATUS_UA.md` says so. A fix may never be chosen because of its effect on the result.
- **Data source changes** (an endpoint or field disappears, e.g. taker-buy volume): the run stops with a plain message;
  the change and its handling are written in the change log before the record continues.
- Binance data corrections after a bar was stored are not applied (stored bars are append-only, 4.2); if the cache is
  rebuilt from scratch and Binance has changed a bar since, the record follows the rebuilt data and the change is counted
  in `data.mismatches`.

## Зміни після запису

Немає.

## Зміни після рецензії (до старту)

Рецензія 03.12.2026, до першого запуску програми. Рецензент не завантажував і не рахував жодної свічки, ставки
фінансування чи сигналу після 30.11.2026 23:00 UTC і не звертався до Binance. Перевірено лише на історії до 30.11.2026:
числа «для довідки» (3 719 угод 2024–2026, +1,90%, 57,7% у плюсі, стоп 25% із −12,7%, тейк 15,2%, вихід за часом 59,7%,
медіана 94 угоди на місяць, до 162 одночасних угод, рахунок 24 140 USD, просадка 11,7%) збігаються з файлом угод; обидва
виконавці тесту Вайкоффа мають ті самі 4 825 угод цього правила; правило в розділі 1 збігається з планом Вайкоффа і з його
програмою. Усі зміни внесено в текст вище; тут — що і чому, простими словами. Правило, монети, витрати, дата оцінки і
поріг успіху **не змінено**.

1. **Чесніше про «ніхто не бачив».** Раніше було написано, що дні 01–03.12 «ніхто не бачив». Ви як трейдер ринок бачили.
   Тепер написано точно: автор плану і рецензент нічого за ці дні не завантажували й не рахували, а правило було
   зафіксоване раніше. Також прямо записано суперечність: план «збігу ознак» вимагав записати цей план до першого входу,
   але сам був закінчений 03.12, коли нові дні вже йшли. Початок тесту лишається 01.12 (так було записано заздалегідь);
   угоди 01–03.12 показуються окремо, і окремо — результат без них (лише для довідки).
2. **Незавершена година ніколи не потрапить у розрахунок**, навіть якщо годинник комп'ютера поспішає: програма бере
   час з сервера Binance (публічний, без ключів).
3. **Монета, яка просто перестала друкувати свічки,** тепер через 7 днів вважається закритою. Інакше одна така монета
   могла б назавжди заблокувати оцінку. Монети, зняті з торгів, теж не затримують оцінку.
4. **Пропуск у даних або стрибок ціни в 1,5 раза** закриває угоду зі штрафом 2%, як і в історичному тесті (там таких
   коротких пропусків не було). Тепер програма записує причину кожного такого закриття і показує їх окремо (додано
   застереження 10).
5. **Монети з новим відрізком історії** (після пропуску чи стрибка) зберігають свій клас; виключається лише той
   тікер, який біржа віддала під акцію. Так монета не може випасти з тесту лише через технічний розріз.
6. **Фінансування** завантажується також для порівняльних правил і для відкритих угод паперового рахунку (раніше —
   лише для угод правила), і вважається остаточним через годину після виходу.
7. **Випадковий контроль** («шорт випадкової монети в ту саму годину») вибирається лише тоді, коли дані всіх монет за ту
   годину вже є, щоб вибір не залежав від того, яка монета запізнилась.
8. **Уточнення для програміста:** пробій може статися ще в перші 30 днів відрізка, а вхід — лише після них (так було в
   історичному тесті); список стейблкоїнів переписано прямо в план; тікери з ієрогліфами кодуються в адресі запиту;
   історію монет, закритих до 01.12, можна не завантажувати (на результат це не впливає); у файлі угод додано стовпчик
   з причиною закриття; у `frozen_rule.json` записується коміт цього плану.
