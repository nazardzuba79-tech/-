# Дані для перевірки "кілька великих гаманців тижнями набирають монету" (ERC-20, Ethereum)

Зібрано 2026-12-04. Великі файли лежать у `exports/big/whale_accum/` (не в git). Тут лише факти про дані.
**Жодних цін, прибутковостей чи статистики сигналів тут не рахувалося.** Це лише сирі перекази токенів і позначки адрес.

Питання власника: чи передує зростанню ціни **регулярний набір позицій кількома великими гаманцями протягом тижнів**
(не одна покупка на 50 тис. $). Раніше перевіряли лише одиночні великі надходження до 2 маркет-мейкерів і біржові проксі
(`RESULTS_COMBINATIONS_UA.md`, `RESULTS_ALT_BASE_UA.md`). Тут зібрано всі перекази токенів, щоб можна було побачити
набір кількома гаманцями.

## Коротко
- Монети: усі, що торгувалися на Binance (спот USDT або ф'ючерси USDT, разом зі знятими), якщо їхній токен живе на Ethereum.
  Відібрано **282** токенів (із них 70 вже зняті з Binance).
- Вікно: **2022-01-01 00:00 UTC … 2026-11-30 23:59:59 UTC** (блоки 13 916 166 … 26 531 541), або з появи токена, якщо пізніше.
- Повністю завантажено переказів: **105 токенів** (з них 93 мають ≥ 18 місяців історії), разом **46 713 512** переказів.
- Пропущено як занадто важкі (> 3 млн переказів у вікні): 2 (QNT - зупинено на 3 002 240 переказах біля блоку 26 095 452; MEME - прогноз 5.85 млн).
- Не встигли за час завантаження (~6.5 год): 175 токенів - 20 почато й не дочекано, 155 не почато (див. "Покриття").
- Позначки адрес: біржі, мости, DEX, пули ліквідності, адреси спалення, "пересилачі на біржу", контракт чи звичайний гаманець.

## Файли (усі в `exports/big/whale_accum/`)
| файл | що всередині |
|---|---|
| `universe.json` | усі 776 баз Binance: чи взято, чому ні, адреса контракту, перевірка в мережі, порядок завантаження |
| `liquidity_rank.json` | помісячний ранг ліквідності на Binance (див. нижче) |
| `logs/<BASE>__<contract>.csv.gz` | усі перекази токена: `block,ts,logIndex,tx,from,to,amount` |
| `fetch_state.json`, `coverage.json` | стан завантаження по кожному токену, покриття |
| `blocktime_map.json` | запасна таблиця блок → час |
| `labels/known_addresses.json` | відомі адреси з джерелом і перевіркою |
| `labels/lp_pools.json` | пули Uniswap V2/V3 і SushiSwap кожного токена |
| `labels/code_cache.json` | контракт чи звичайний гаманець (EOA) |
| `labels/per_token/<file>.json.gz` | по токену: `pools`, `mintRecipients`, `forwardersToKnownExchange`, `forwardersToCandidateSink`, `sinkCounts`, `topNetReceivers` (200, з сумами), `topGrossReceivers` (50) |
| `labels/address_flags.csv.gz` | одна таблиця всіх позначених адрес (1 064 984): тип коду, відома мітка, пул, накопичувач і його назва на Etherscan, у скількох токенах адреса - пересилач / отримувач mint / великий отримувач |
| `labels/candidate_sink_tags.json` | публічні назви Etherscan для ймовірних біржових гаманців |
| `verify_sample.json` | незалежна звірка з іншим сервером |
| `*.log` | журнали всіх запусків |

Скрипти: `analysis/whale_accum/fetch_universe.js`, `fetch_logs.js`, `classify_addresses.js`, `verify_logs_sample.js`, `lib.js`.

## 1. Які монети взято
1. Бази з `exports/big/alt_base/manifest.json`: 595 спотових USDT-пар і 650 USDT-ф'ючерсів, разом зі знятими → 776 різних баз
   (ф'ючерс `1000PEPE` = база `PEPE`, `1MBABYDOGE` = `BABYDOGE`).
2. Відповідність монеті CoinGecko (публічне API без ключа):
   - `binance_ticker` (178 взятих): CoinGecko сам каже, яка монета стоїть за тікером Binance (`exchanges/binance/tickers`).
     Найнадійніше, але лише для пар, що торгуються зараз.
   - `symbol_unique` (70): у CoinGecko рівно одна монета з таким тікером.
   - `price_match` (17): кілька монет з тікером, але лише одна має ціну в межах ±25% від закриття Binance 2026-11-30.
   - `mcap_dominant` (17): кілька монет з тікером, одна має капіталізацію (або обсяг) щонайменше в 20 разів більшу за будь-яку іншу.
   - Після ручного перегляду слабших способів відкинуто 7 хибних відповідностей (`manual_reject`): TCT (TokenClub, а не Tectum),
     IRIS, BURGER, PNT, TON, BEAM (інша монета з тим самим тікером) і QUICK (торгується в мережі Polygon).
   - **Неоднозначні й відкинуті (28)**: AION, ALPACA, ALPHA, ANT, ANY, AST, BETA, BLZ, BOB, BOND, BRETT, DAM, EPIC, FUN, GAL, HIGH,
     HOOK, LOOM, MIR, MOB, NU, OMNI, POLY, PROS, REI, SLERF, TRU, X. Частина з них - справжні токени Ethereum (NU, ALPHA, BOND, LOOM...),
     але тікер у CoinGecko мають кілька монет і жодне правило не дало однозначної відповіді.
   - **Немає в CoinGecko під цим тікером (58)**: здебільшого перейменовані чи давно зняті (RNDR, FXS, MCO, NPXS, VEN, LUNA2, ...).
3. У монети має бути контракт у мережі Ethereum (`platforms.ethereum` у CoinGecko). Немає - **338 баз** (власні блокчейни,
   BNB Chain, Solana тощо).
4. Перевірка контракту в мережі (`eth_getCode`, `symbol()`, `decimals()`, `totalSupply()`): код є в усіх взятих; символ у мережі
   збігається з тікером (дозволено суфікс `V2`; для `binance_ticker` розбіжність лише позначається: FTT → "FTX Token",
   FRAX → "FXS", RENDER → "RNDR"). Відкинуто за розбіжністю символу: ZKJ.
5. **Основна кількість монет в іншій мережі (52, відкинуто)**: якщо `totalSupply()` на Ethereum менше 50% від загальної кількості в
   CoinGecko. Наприклад ARB, BNB, BONK, PENGU, ZK, W, CAKE, ICP, WAVES, AIXBT, GMT, SLP, ENJ, C98 ... (повний список у `universe.json`,
   `reason = main_supply_other_chain`). Порівнюється сьогоднішня кількість, тож токени, які частково спалили чи перенесли, можуть
   потрапити не в той бік межі (ENJ 0.49, DAR 0.49, C98 0.48).
6. Відкинуто також: стейблкоїни (USTC), обгорнуті BTC/ETH і золото (WBTC, WBETH, BETH, PAXG, XAUT, BTC, ETH),
   торги на Binance закінчилися до 2022 (LEND, STRAT).
7. Підсумок: **282 токени взято**, з них 70 зняті з Binance, 205 мають і спот, і ф'ючерс, 32 лише спот, 45 лише ф'ючерс.

## 2. Ліквідність (замість "капіталізації")
- Для кожного місяця M: медіана денного обороту на Binance (спот USDT + ф'ючерс USDT, у USDT) за 30 днів **до** початку M
  (потрібно ≥ 15 днів з даними). Ранг `pct` від 0 (найменш ліквідна) до 1 серед усіх баз Binance, що мали значення в цьому місяці.
  Використовуються лише дані до M, тобто ранг можна брати в тест без зазирання в майбутнє.
- Для порядку завантаження взято медіану `pct` за 2022-01 … 2026-11 і поділено 282 токени на 4 групи (квартилі, 1 = найменш ліквідні).
  Порядок: усередині групи від найменш ліквідних, групи чергуються за шаблоном 1,1,2,1,2,3,1,2,3,4 - тобто низ іде першим,
  але кожна група представлена від самого початку.
- Це ранг лише за біржовим оборотом Binance. Справжньої капіталізації тут немає.

## 3. Перекази (Transfer)
- Подія `Transfer(address,address,uint256)` кожного токена, запит `eth_getLogs` з фільтром за адресою токена.
  Рядок: `block` (номер блоку), `ts` (час блоку, unix-секунди UTC), `logIndex`, `tx` (хеш транзакції), `from`, `to`,
  `amount` (ціле число в найменших одиницях, ділити на `10^decimals` з `universe.json`).
- Події, де `from`/`to` не в індексованих полях (старі токени, 1 тема + 3 слова даних), теж розбираються. Інші нестандартні
  події (не 3 теми + 32 байти даних) пропускаються і рахуються в `nonstandard` (0 на всі токени).
- Мінт = переказ з `0x000…000`, спалення = на `0x000…000` або `0x…dead`; вони лишаються в файлі.
- **Сервери (усі публічні, без ключів)**, перевірені 2026-12-04:
  - Tenderly public gateway (`gateway.tenderly.co/public/mainnet` і `mainnet.gateway.tenderly.co`): до 1 млн блоків за запит,
    до 20 000 результатів (у помилці підказує менший діапазон), повертає час блоку. **Має денний ліміт трафіку 1 ГБ**
    (заголовок `x-tdly-egress-limit`); вичерпано о 07:55 UTC, оновлення 2026-12-05 07:35 UTC. З Tenderly повністю взято 32 токени
    (ще 2 почато там і докачано з MEV Blocker), решту - з трьох серверів нижче.
  - Polkachu (`ethereum-rpc.polkachu.com`): обмеження за кількістю результатів не помічено, ~100 000 блоків - максимум до його
    30-секундного таймауту. Повертає час блоку. На щільних запитах з багатьма токенами давав лише ~1 000 подій/с.
  - MEV Blocker (`rpc.mevblocker.io`): до 10 000 блоків і до 10 000 результатів за запит. Повертає час блоку. ~1 000 подій/с.
  - BlockPI public (`ethereum.public.blockpi.network/v1/rpc/public`): до 5 000 блоків за запит, уся історія, ліміту результатів не
    помічено (144 054 події в одній відповіді). Повертає час блоку. Доданий о 11:03.
  - Не підійшли: publicnode і Ankr (потрібен ключ для архіву), drpc (100 блоків), Cloudflare (800), 1rpc (50), Flashbots (2000;
    частина його серверів не має блоків до ~15.5 млн і відповідає непослідовно), Tatum (100), Nodies (50), llamarpc (помилка 525),
    BlockPI з ключем у назві (`ethereum.blockpi.network` - потрібен ключ), ще ~10 серверів не відповідали.
- Як качали: токени йдуть групами, один запит містить адреси всіх токенів групи, відповідь розкладається по файлах токенів.
  Розмір групи обмежено кількістю токенів (BlockPI 60, Polkachu 40, MEV Blocker 20) і сумарним прогнозом переказів, а також тим,
  що сервер встигне до кінця часу. Токени з прогнозом > 1.5 млн переказів поставлено в кінець черги (щоб за той самий час повністю
  взяти більше токенів). Діапазон блоків підлаштовується: якщо результатів забагато або сервер не встиг - береться діапазон з
  підказки сервера або половина, і наступний запит не більший; ціль ~30 000 подій на запит (70% від ліміту сервера, якщо він є).
  Запити до кожного сервера йдуть послідовно, з паузою 0.25-0.5 с, при обмеженні швидкості пауза зростає (лічильник обмежень
  пишеться в журнал з 09:59 UTC: після того жодного обмеження швидкості на Polkachu, MEV Blocker і BlockPI; до того - не записано). Стан зберігається після кожного запиту; після перерви
  недописаний хвіст файлу обрізається до збереженої довжини, і завантаження продовжується з того ж блоку. Процес кілька разів
  перезапускався (виправлення планувальника) - дані від цього не дублюються, бо хвіст обрізається.
- **Час блоку**: береться з поля `blockTimestamp` кожної події (усі чотири сервери його повертають), тобто точний.
  Подій, де час довелося б оцінювати, - 0. Перевірка: 2 рази по 40 випадкових рядків порівняно з заголовками блоків (07:44 і 14:10 UTC) - 0 розбіжностей.
  Запасна таблиця `blocktime_map.json` (заголовок кожного 50 000-го блоку + блоки 15537393/15537394 навколо The Merge,
  лінійна інтерполяція між ними) має похибку на 200 випадкових блоках: медіана 96 с, 95% - 758 с, максимум 4171 с
  (до The Merge час блоку плаваючий). У файлах вона не використана, якщо `tsInterpolated = 0`.
- **Незалежна звірка**: 41 випадковий діапазон по 5 000 блоків (з рядка випадкового токена) перекачано з MEV Blocker і порівняно поштучно (блок, logIndex, from, to, amount): **41 з 41 однакові** (`verify_sample.json`, `verify_sample.log`; 12 перевірок о 07:51 і 29 о 14:15). Застереження: 13 із 105 токенів самі качалися з MEV Blocker - для них ця звірка не незалежна.
- Ліміт "важких" токенів: спершу 8 пробних вікон по 20 000 блоків, рівномірно по всьому періоду; якщо прогноз > 3.6 млн
  переказів - токен пропускається; під час завантаження токен теж зупиняється, якщо переказів стало > 3 млн (частковий файл видаляється).

## 4. Позначки адрес (вхідні дані для тесту, без результатів)
- **Відомі адреси** (`labels/known_addresses.json`):
  - усі 35 гаманців Ethereum з `whales/wallets.json` (17 бірж, 7 маркет-мейкерів, 2 фонди, 4 скарбниці, 5 публічних осіб;
    джерела - посилання Etherscan там);
  - ще 47 адрес, які я вписав сам: біржі (Binance, Coinbase, Kraken, OKX, KuCoin, Gate, Bitget, MEXC, HTX, Crypto.com, Bitfinex),
    мости (Arbitrum, Optimism, Base, Polygon, Wormhole), DEX і агрегатори (роутери Uniswap V2/V3/Universal, Uniswap V4 PoolManager,
    Permit2, SushiSwap, Balancer Vault, 1inch, 0x, CoW), адреси спалення. Кожну адресу (крім спалення) перевірено за публічною
    назвою на сторінці Etherscan (лише заголовок сторінки, раз на 3.5 с). Узято, лише якщо назва збігається з очікуваною.
    Результат: усі 44 адреси (25 бірж, 6 мостів, 13 DEX/агрегаторів) збіглися, жодної бот-перевірки не було. Як мітку записано назву з Etherscan (напр. "Coinbase 12", "Binance: Cold Wallet 28", "HTX 1"; адреса Gate має мітку "Gate Deposit").
  - Сторінки-списки Etherscan (`/accounts/label/...`) закриті перевіркою на бота - їх **не** використано і не обходили.
- **Пули ліквідності** (`labels/lp_pools.json`): для кожного токена в мережі спитано фабрики Uniswap V2, SushiSwap і Uniswap V3
  (комісії 0.01/0.05/0.3/1%) про пари з WETH, USDC, USDT. Знайдено 570 пулів для 105 токенів. Пули інших DEX і пари з іншими токенами не знайдено - вони
  виглядатимуть як "контракт з великою кількістю переказів" (`busy_tokens`, ≥ 1000 переказів у токені).
- **Контракт чи звичайний гаманець** (`labels/code_cache.json`): `eth_getCode` на останньому блоці (тобто станом на 2026-12-04,
  не на дату переказу). `eoa` - звичайний гаманець, `contract` - контракт (зокрема Safe-мультипідписи і пули),
  `eoa_7702_delegated` - звичайний гаманець з делегуванням EIP-7702. Перевірено для: по кожному токену 200 найбільших чистих отримувачів + 50 найбільших за отриманим + до 200 отримувачів mint + адреси з ≥ 1000 переказів у токені + ймовірні біржові гаманці + відомі адреси і пули. Разом 23 224 адреси: 17 517 звичайних гаманців, 4 432 контракти, 1 275 з EIP-7702.
- **Пересилач на біржу (депозитна адреса)**, правило:
  адреса A (не відома і не пул) вважається пересилачем у токені, якщо **≥ 90% усіх токенів, що A отримала, вона переслала на
  відому біржову адресу не пізніше ніж через 48 год після отримання**. Рахується чергою "перший прийшов - перший пішов":
  кожне отримання - партія; кожна відправка списує найстаріші партії; партії, старші за 48 год на момент відправки, не
  зараховуються як переслані; на біржу зараховується лише списана сума при відправці на біржову адресу.
  Біржові адреси = категорія `exchange` з `wallets.json` + перевірені вище (усього 42 адреси: 17 з wallets.json + 25 перевірених).
- **Ймовірний біржовий гаманець ("накопичувач")**: невідома адреса, яка є звичайним гаманцем (не контрактом) і в яку ≥ 100 різних
  адрес (сума по токенах) переслали ≥ 90% отриманого протягом 48 год. Це шум-схильна евристика: туди потрапляють і роздавачі
  аірдропів, і боти. Для перевірки взято 150 таких адрес з найбільшою кількістю пересилачів (із 821). На Etherscan 103 з них мають публічну назву: 99 - біржі (Binance, KuCoin, Bitget, MEXC, CoinEx, BtcTurk, Indodax, CoinSpot, FTX, Celsius ...), 4 - мости/розв'язувачі (Relay, Layerswap, Aeroswap, puffervn.eth); 47 без назви. Назви - у `candidate_sink_tags.json` і в колонці `sink_etherscan_tag`. Адреси, що пересилають ≥ 90% на такий накопичувач, позначено окремо
  (`forwardersToCandidateSink`), не змішуючи з пересилачами на відомі біржі.
- Обсяги позначок на 105 токенах: пересилачів на відомі біржі - 468 057 адрес (хоча б в одному токені), на ймовірні накопичувачі -
  580 631; ймовірних накопичувачів 1 053, з них звичайних гаманців 821 (лише вони використовуються).
- **Отримувачі нових токенів (mint)**: перші 200 адрес за обсягом отриманого з `0x0` по кожному токену (команда, фонди, вестинг,
  мости). Окремого списку контрактів вестингу немає - вестинг можна розпізнати лише як контракт серед отримувачів mint.

## 5. Покриття
Завантаження йшло 2026-12-04 з 07:40 до 14:10 UTC. План був до 13:45; о 13:23 продовжено на 25 хв у режимі "лише дочекати почате"
(`--finish-only`), щоб не втратити дві майже готові групи (22 токени). Близько 25 хв із цього часу пішло на оцінки обсягів і перезапуски.

| ліквідність (квартиль) | токенів | повністю | почато, не дочекано | пропущено як важкі | не почато |
|---|---|---|---|---|---|
| 1 (найменш ліквідні) | 71 | 43 | 6 | 0 | 22 |
| 2 | 70 | 32 | 8 | 0 | 30 |
| 3 | 71 | 20 | 4 | 1 | 46 |
| 4 (найліквідніші) | 70 | 10 | 2 | 1 | 57 |
| **разом** | **282** | **105** | **20** | **2** | **155** |

- Повних токенів: **105**, з них **93** мають ≥ 18 місяців у вікні; 39 повних - уже зняті з Binance.
- Менше 18 місяців (токен з'явився пізно): A2Z 16.1, PIEVERSE 13.1, IN 16.0, ENSO 16.7, NAORIS 16.5, AZTEC 16.1, JCT 13.1, TREE 17.4,
  ON 13.3, UB 14.7, UXLINK 14.1, KITE 3.6 місяця.
- Переказів у повних токенах: 46 713 512 (від 1 734 до 2 924 228 на токен, медіана 297 312), 2.6 ГБ у gzip.
- Повні токени: WNXM, GNO, QKC, A2Z, VGX, OGN, IQ, AUDIO, SKL, PIEVERSE, REQ, TAIKO, ORBS, ALCX, IN, BANANA, POLS, F, AEVO, ENSO, MLN, DNT,
  SYN, OL, TORN, CYBER, NEXO, SKATE, ARPA, MASK, DF, FORTH, T, AVA, NMR, BNT, AGLD, BEL, PLUME, SNT, AERGO, ILV, DIA, CVX, ANIME, DEXE,
  NAORIS, YFI, ADX, LSK, FHE, FRAX, METIS, LRC, PUFFER, UMA, PORTAL, SUSHI, CVP, PUNDIX, MAVIA, MDT, LA, FLUID, POND, OXT, AUCTION, CVC,
  HEI, AZTEC, ACH, ORN, SAFE, PDA, SHELL, RPL, BDXN, GLM, OOKI, XCN, LOKA, RARE, FTT, BICO, JCT, GTC, HIFI, ATH, WOO, TREE, ON, UB, UXLINK,
  COMP, KITE, BIFI, REP, FARM, GHST, TRIBE, TOKEN, CREAM, PERP, MFT, OCEAN.
- Звідки: Tenderly - 32 токени, Polkachu - 51, MEV Blocker - 13, BlockPI - 9 (BlockPI public `ethereum.public.blockpi.network`: до 5 000 блоків
  за запит, повна історія, без ліміту результатів; доданий о 11:03, коли інші сервери давали лише ~1 000 подій/с).
- **Пропущено як важкі (2)**: QNT (зупинено на 3 002 240 переказах біля блоку 26 095 452, тобто майже в кінці вікна; частковий файл видалено),
  MEME (прогноз 5.85 млн).
- **Почато, не дочекано (20, зупинено на блоці 24 746 141, ~86% вікна)**: CELR, NEWT, PROVE, HFT, Q, TLM, STG, CHR, FF, ACX, PERL, MOCA, ICNT,
  TOWNS, SIGN, STO, OPN, FIS, ELF, RAMP. Файли `logs/*.csv` (не gzip) лишилися; наступний запуск `fetch_logs.js` продовжить з того ж блоку.
- **Не почато (155)**. Серед них 28 з прогнозом > 1.5 млн переказів були свідомо поставлені в кінець черги: BREV, COTI, LPT, MOG, GRT, 1INCH,
  SPX, ENS, FLOKI, SAND, POL, APE, PENDLE, RENDER, EIGEN, LDO, ETHFI, GALA, FET, UNI, AAVE, ONDO, CRV, WLFI, SHIB, LINK, ENA, PEPE
  (з них прогноз > 3 млн: MOG, 1INCH, SPX, APE, PENDLE, EIGEN, UNI, AAVE, ONDO, CRV, SHIB, LINK, ENA, PEPE - на публічних серверах їх брати не варто).
- Перекоси покриття: найменш ліквідні представлені краще (43 з 71), найліквідніші - гірше (10 з 70). Для питання про низьку капіталізацію
  це прийнятно, але порівняння "мала vs велика ліквідність" на цьому наборі буде нерівним.
- Продовжити можна командою `node analysis/whale_accum/fetch_logs.js --hours=6` (Tenderly знову доступний після 2026-12-05 07:35 UTC:
  `--eps=tenderly,blockpi,polkachu,mevblocker`), потім `node --max-old-space-size=12288 analysis/whale_accum/classify_addresses.js`.

## 6. Обмеження
- **Лише Ethereum mainnet.** Токени, що живуть на BNB Chain, Solana, Base, Arbitrum, власних мережах (338 без контракту на Ethereum
  + 52 з основною кількістю в іншій мережі) тут відсутні. Для токенів, що є і на Ethereum, і на L2/інших мережах (наприклад
  GHST, BIFI, MAVIA, ZETA), набір на інших мережах не видно.
- Перекази всередині бірж (між клієнтами) у блокчейні не видно взагалі; видно лише вводи/виводи.
- Позначки бірж неповні: невідома біржова адреса виглядатиме як "кит". Евристика пересилачів частково це закриває.
- Статус контракт/гаманець - на сьогодні, не на дату переказу.
- Відповідність тікеру через CoinGecko для знятих монет менш надійна (`symbol_unique`, `mcap_dominant`); їх варто перевірити
  очима перед висновками по конкретній монеті.
- Ранг ліквідності - лише оборот Binance; капіталізації тут немає.
- Перекази в одному блоці впорядковані за `logIndex`; час - лише до секунди блоку.

---

# English summary

Dataset for the multi-wallet, multi-week accumulation test on low-cap ERC-20 tokens. No prices, returns or signal statistics
are computed here.

- **Universe**: Binance spot USDT and USDT-perp bases incl. delisted (776) mapped to CoinGecko (Binance ticker coin_id; unique symbol;
  price within ±25% of the Binance 2026-11-30 close; market cap ≥ 20x all other same-symbol coins), then to the Ethereum contract,
  verified over RPC (code, `symbol()`, `decimals()`, `totalSupply()`). Excluded: no Ethereum contract (338), Ethereum supply < 50% of
  CoinGecko total supply (52, "main supply on another chain"), ambiguous mapping (28), not on CoinGecko under that symbol (58),
  7 manual rejects after review, wrapped majors/gold (7), stablecoin (1), symbol mismatch (1), Binance trading ended before 2022 (2).
  **282 tokens included** (70 delisted).
- **Liquidity rank** (`liquidity_rank.json`): monthly, causal - median daily Binance quote volume (spot + perp) over the 30 days before
  the month, percentile among all Binance bases.
- **Window**: 2022-01-01 00:00 UTC to 2026-11-30 23:59:59 UTC, blocks 13 916 166-26 531 541.
- **Logs**: all `Transfer` events per token, `eth_getLogs` by token address with adaptive block ranges (server-suggested range on
  "too many results", halving on timeouts), several tokens per call, polite sequential requests, resumable with byte-exact truncation.
  RPCs: Tenderly public gateway (until its 1 GB/day egress cap was hit), Polkachu, MEV Blocker, BlockPI public. Timestamps are the exact
  `blockTimestamp` returned with each log; the sampled block-time map (every 50,000 blocks, interpolation error median 96 s,
  max 4171 s) is a fallback only.
- **Coverage**: 105 of 282 tokens complete (93 with >= 18 months of history in the window), 46.7 M transfers, 2.6 GB gzip; complete by liquidity quartile (1 = least liquid): 43 / 32 / 20 / 10 of 71 / 70 / 71 / 70. 2 skipped as too heavy (QNT, MEME), 20 started but not finished (partial files kept, resumable), 155 not started (mostly quartiles 3-4; 28 of them projected > 1.5 M transfers). Download ran 07:40-14:10 UTC 2026-12-04 (planned cap 13:45, extended 25 min in finish-only mode to complete two started groups). Independent re-fetch of 41 random 5,000-block ranges from MEV Blocker: 41/41 identical; 80 random rows vs block headers: 0 timestamp mismatches; 0 non-standard logs; 0 interpolated timestamps.
- **Address inputs**: known exchanges/bridges/DEX/burn (wallets.json + 47 curated, each checked against its public Etherscan name tag),
  on-chain Uniswap V2/V3 and SushiSwap pools vs WETH/USDC/USDT, contract vs EOA (`eth_getCode` at latest block), mint recipients,
  deposit-forwarder flag (≥ 90% of received tokens forwarded to a known exchange address within 48 h, FIFO lots), candidate exchange
  sinks (EOA receiving ≥ 90% forwards from ≥ 100 distinct addresses).
- **Limitations**: Ethereum mainnet only (BSC/Solana/L2-native tokens missing; L2 activity of included tokens missing);
  internal exchange transfers invisible; exchange labels incomplete; code status is as of today; weaker CoinGecko mappings for
  delisted coins should be eyeballed.
