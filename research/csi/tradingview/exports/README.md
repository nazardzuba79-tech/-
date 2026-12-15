# Експорт даних графіка

## btcusd_bitstamp_1d_20261126.csv

- Символ: BITSTAMP:BTCUSD. Таймфрейм: 1 день.
- 5547 барів, з 2011-08-18 по 2026-11-26. Останній бар на момент збору ще не закрився (2026-11-26, близько 17:54 UTC), тому його значення не остаточні.
- 131 стовпчик: `time, open, high, low, close, volume`, далі значення кожного індикатора.
- SHA-256 файлу: `7fe7222dd60507456c0f073c4af0e5ea2d8428e71c4c53e1f2c878cfbb70926a`.

### Як зроблено

Штатний пункт «Експортувати дані графіка» в TradingView працює лише для збереженого макета. Щоб не створювати нічого в акаунті власника, індикатори поставлено на тимчасовий незбережений графік, історію дозавантажено до початку, а значення зчитано з цього графіка. Це ті самі числа, які TradingView показує в легенді та віддав би в штатному експорті, але назви стовпчиків складено тут.

### Назви стовпчиків

`Назва індикатора | назва лінії [тип]`. Типи:

- `line` — лінія зі значенням ціни або показника;
- `shapes` — позначка (стрілка, мітка): непорожнє значення означає, що на цьому барі позначка є;
- `alertcondition` — умова сповіщення: 1 означає, що умова спрацювала;
- `colorer`, `bg_colorer` — номер кольору лінії або фону. Що означає кожен номер, без коду достеменно невідомо.

Якщо автор не дав лінії назву, TradingView називає її `Plot`, `Shapes` або `Background Color`. Такі стовпчики йдуть у тому порядку, у якому їх малює індикатор.

### Індикатори у файлі

Volume, Opportunity, Nazar V1, Nazar V2, Pi Pi, div, GLOBAL, Pifagor_ALTS 3.7 strategy, Trader 01, bottomline, Trap line.

Усі з аргументами за замовчуванням.

### Застереження

- **Nazar V1** — стовпчики порожні: скрипт відмовляється працювати на BTCUSD Bitstamp.
- **GLOBAL, Pi Pi** — усі лінії порожні на цьому символі й таймфреймі; заповнені лише позначки, фон і сповіщення.
- **Значення закритих індикаторів могли бути перемальовані.** Файл показує історію такою, якою її видно сьогодні. Чи бачив би трейдер ті самі значення в реальному часі, із файлу не видно; це треба перевіряти окремо, спостерігаючи за живими барами.
- Стратегії (GLOBAL, Pifagor_ALTS) у файлі представлені лише своїми лініями та позначками, без списку угод.

## btcusdtp_binance_1h_20261126.csv.gz і ethusdtp_binance_1h_20261126.csv.gz

- BINANCE:BTCUSDT.P і BINANCE:ETHUSDT.P, 1 година, по 25 459 барів, 2024-01-01 … 2026-11-26 (останній бар не закритий). Глибше TradingView годинну історію не віддав.
- 148 стовпчиків: ціни, обсяг і ті самі індикатори, що в денному файлі, плюс «CSI Режим ринку» і «CSI Шкала циклу». Trader 01 на годинному графіку видає помилку, його стовпчики порожні.
- Файли стиснуті gzip. SHA-256 розпакованих: BTC `3a6d44a5c9e28e2778f16ad29d9da6222e7209c03167cd78a410e809981bde8e`, ETH `c5c44f92121ce67b3a239c10f8d3a46edc58e2572cab6b91b4baf551a503b6bc`.
- Зроблено тим самим способом, що й денний файл.

## coins_binance_spot_1d_20261126.json.gz

- Десять пар до USDT на Binance (спот), денний таймфрейм, уся історія з TradingView: ETH, BNB, SOL, XRP, DOGE, ADA, LTC, LINK, AVAX, TRX. Лише ціни та обсяг, без індикаторів.
- Формат: `{"ETH": {"symbol": "BINANCE:ETHUSDT", "rows": [[дата, open, high, low, close, volume], ...]}, ...}`. Останній рядок кожної монети — незакритий день.
- SHA-256 розпакованого файлу: `f6673eecf0c6440eb6a4da9dfa955ad7ce21b110c3e83a338926ac6c5a306fdf`.

## Файли від 01.12.2026 (BITSTAMP:BTCUSD, усі 25 доступних індикаторів Pifagor)

Зібрано тим самим способом на тимчасовому незбереженому графіку. Останній рядок кожного файлу — незакритий бар.

| Файл | Таймфрейм | Індикатори |
|---|---|---|
| `btcusd_bitstamp_1d_20261201_snap2.csv` | 1 день | Ті самі вісім, що в першому файлі (Opportunity, Pi Pi, GLOBAL, div, ALTS strategy, Trader 01, bottomline, Trap line) — другий знімок для перевірки перемальовування |
| `btcusd_bitstamp_3d_20261201.csv` | 3 дні | Ті самі вісім. Trader 01 порожній: скрипт вимагає денний таймфрейм |
| `btcusd_bitstamp_1d_20261201_batchB.csv`, `btcusd_bitstamp_3d_20261201_batchB.csv` | 1 день, 3 дні | 4h radar, forever sma, Opportunity (private), Дно по ATR, BTC mood temp, DCA pifagor, Warm buy, ALTS_mood, Histogram R/S/M |
| `btcusd_bitstamp_1d_20261201_batchC.csv`, `btcusd_bitstamp_3d_20261201_batchC.csv` | 1 день, 3 дні | ETH/BTC HERO, ETH/BTC BEST, Global mini+, Warm buy overlay, Trap line (private), BUY MORE (safety trade), Mfi 3.2, Big guy. ETH/BTC BEST на 3D видає помилку |

Не зібрано: «Pifagor 02 Forever sma» і «Pifagor 14 Global mini» (доступу немає); індикатори ETH/BTC на парі ETHBTC.

## csi_bottom_chart_count_20261201.txt і csi_bottom_chart_count_3d_20261201.txt

- Кількість виконаних ознак індикатора «CSI Дно», прочитана з графіка BITSTAMP:BTCUSD 01.12.2026: перший файл — 1 день (5552 бари), другий — 3 дні (1864 бари).
- Формат: список `РРРРММДД:кількість`; новий запис з'являється щоразу, коли кількість змінюється. Між записами кількість та сама.
- Навіщо: `analysis/bottom_chart_check.js` звіряє ці числа з незалежним розрахунком. Подробиці — `RESULTS_BOTTOM_UA.md`.

## csi_top_chart_count_20261201.txt і csi_top_chart_count_3d_20261201.txt

- Кількість виконаних ознак індикатора «CSI Вершина» на графіку BITSTAMP:BTCUSD 01.12.2026: перший файл — 1 день (5552 бари), другий — 3 дні (1864 бари). Формат той самий, що у файлів `csi_bottom_chart_count_*`.
- Файли записано з незалежного розрахунку після того, як їхня контрольна сума SHA-256 збіглася з рядом, прочитаним із графіка (1 день: `4090f4af…8d1e13`, 3 дні: `af7fa667…ccd279`).
- Навіщо: `analysis/top_chart_check.js`. Подробиці — `RESULTS_TOP_UA.md`.

## btcusd_bitstamp_4h_20261201.csv і btcusdt_binance_spot_4h_20261201.csv

- Бари по 4 години з відкритих API бірж, без ключів. Bitstamp BTC/USD: 30 494 бари з 01.01.2013 по 01.12.2026, пропусків немає (`analysis/fetch_bitstamp_4h.js`). Binance BTCUSDT: 20 343 бари з 17.08.2017, вісім пропусків.
- Стовпчики: `time, open, high, low, close, volume`. Час — початок бара за Гринвічем. Записано лише закриті бари.
- SHA-256: Bitstamp `14ce0edd55ed479c0def215404f8c52ccddee69b3d3890590781debe5f6ec50f`, Binance `d3e82e296c54cd05d9a25aee461614191cd946573cac8807804ea64adfb3314e`.
- Навіщо: перевірка трендових правил, `RESULTS_SWING_UA.md`.

## Бари 4 години з Bybit (01.12.2026)

- `btcusdt_bybit_perp_4h_20261201.csv` — безстроковий контракт BTCUSDT біржі Bybit, бари 4 години з відкритого API Bybit, 2020-03-25 08:00 … 2026-12-01 08:00 за Гринвічем, 14 653 закриті бари, пропусків немає. Стовпці: час, відкриття, максимум, мінімум, закриття, обсяг.
- Як отримано: `analysis/fetch_bybit_4h.js`.
- Навіщо: додаткова перевірка зведеного сигналу на іншій біржі і звірка індикатора ATAS, `RESULTS_ENSEMBLE_UA.md`.

## Великі файли, які лежать лише на комп'ютері (01.12.2026)

Тека `exports/big/` у git не зберігається: файли великі. Їх можна завантажити заново програмами `analysis/fetch_binance_perp.js` (безстрокові контракти Binance BTCUSDT, ETHUSDT, SOLUSDT: бари 1 година і 15 хвилин, плата за фінансування) і `analysis/fetch_binance_spot_all_1d.js` (денні бари всіх пар Binance до USDT, разом зі знятими з торгів). Кінець даних: 2026-11-30. Копія цих файлів є в архіві на комп'ютері (див. `research/csi/START_HERE.md`).

| Файл | Байтів | SHA-256 |
|---|---|---|
| `binance_spot_usdt_all_1d_20261130.json.gz` | 11608281 | `e5fc67debde237c01a9796d525d22ad20dd0d7dd2d046877ecce530a93a40a99` |
| `btcusdt_binance_perp_15m_20261130.csv.gz` | 6229925 | `4146ab23ad5eada8dc6d7db0d8de07e2d8138cba73b6c74fc03f38d02809a745` |
| `btcusdt_binance_perp_1h_20261130.csv.gz` | 1638386 | `60e03cd69dda65d843182bb962fcc8ecab870e5130fa6ade174c8fe53f4f2765` |
| `btcusdt_binance_perp_funding_20261130.csv` | 199053 | `bb903e15d818bf451c170ca5c0ec467a75f1636eccedb76a8407e38d4436a999` |
| `ethusdt_binance_perp_15m_20261130.csv.gz` | 6059026 | `d7d543822c1465eda32407d16704262960306a87be5fecc5a34defe7046d6239` |
| `ethusdt_binance_perp_1h_20261130.csv.gz` | 1592107 | `bf5f933a272053631c615e8718913478ba6f6c9021663d7ae09efa3a4414bb94` |
| `ethusdt_binance_perp_funding_20261130.csv` | 193148 | `2e32c7b4db7aac85ef9e91f382321b62bd705b4896112e6505c8c7fbf7d60444` |
| `solusdt_binance_perp_15m_20261130.csv.gz` | 4583343 | `b77c2affea50778082339f843575998a1f38f55d52c666f8dc83480b84782998` |
| `solusdt_binance_perp_1h_20261130.csv.gz` | 1225178 | `42a8543f3fc30d5694cd6fae5f768c5bae20d441c6d2b295dbd8f355f438fbc1` |
| `solusdt_binance_perp_funding_20261130.csv` | 174074 | `26015cce08e9a65c3402e856be34fa64243a39dcc3c1ec7ba5bd37e9c5b63480` |
