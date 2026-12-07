import { useId, useState } from "react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { Strategy, TimeframeKey } from "../../types/strategy";

import { scenarioCapital } from "../../../../lib/thomasScenario";
import { showcaseMonths } from "../../data/thomasShowcase";

const money = new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 2 });
const compact = new Intl.NumberFormat("ru-RU", {
  notation: "compact",
  maximumFractionDigits: 1,
});
const terms = [
  [1, "Месяц"],
  [3, "3 месяца"],
  [6, "6 месяцев"],
  [12, "1 год"],
  [24, "2 года"],
] as const;
const windows: TimeframeKey[] = ["7D", "30D", "90D", "1Y", "ALL"];
export function ThomasCalculator({ strategy }: { strategy: Strategy }) {
  const [principal, setPrincipal] = useState("5000");
  const [reinvest, setReinvest] = useState(false);
  const [months, setMonths] = useState(24);
  const [mode, setMode] = useState<"scenario" | "history">("scenario"),
    [period, setPeriod] = useState<TimeframeKey>("30D");
  const id = useId().replace(/:/g, "");
  const initial = Number(principal);
  const minCapital = strategy.minInvestmentUsdt;
  const validCapital = principal.trim() !== "" && Number.isFinite(initial) && initial >= minCapital;
  const historical = mode === "history" && !!strategy.verified;
  const monthlyReturns = strategy.verified
    ? showcaseMonths(Date.now()).map(month => month.returnPct)
    : strategy.monthly24.map(month => month.returnPct);
  const record = historical ? strategy.verified?.periods[period] : null;
  const calculated =
    record && validCapital
      ? record.series.map((r, i) => ({
          label:
            i === 0
              ? "Старт"
              : (record.observationDates?.[i - 1] ?? "Шаг " + i),
          capital: initial * (1 + r / 100),
        }))
      : !historical && validCapital
        ? scenarioCapital(initial, monthlyReturns, months, reinvest)
        : [];
  const series = calculated.every(point => Number.isFinite(point.capital)) ? calculated : [];
  const closing = series[series.length - 1]?.capital,
    delta = closing === undefined ? null : closing - initial;
  return (
    <section
      className="th-panel th-calculator"
      aria-label="Инвестиционный калькулятор"
    >
      <header>
        <h2>Инвестиционный калькулятор</h2>
      </header>
      {strategy.verified && (
        <div className="th-options">
          {(["scenario", "history"] as const).map((m) => (
            <button
              key={m}
              aria-pressed={mode === m}
              onClick={() => setMode(m)}
            >
              {m === "scenario" ? "Сценарий" : "Подтверждённая история"}
            </button>
          ))}
        </div>
      )}
      <div className="th-calc-grid">
        <div className="th-controls">
          <label>
            Сумма инвестиции, USDT
            <input
              inputMode="decimal"
              type="number"
              min={minCapital}
              step="any"
              value={principal}
              onChange={(e) => setPrincipal(e.target.value)}
            />
          </label>
          <div className="th-options">
            {[5000, 10000, 25000, 50000, 100000].map((n) => (
              <button
                key={n}
                aria-pressed={initial === n}
                onClick={() => setPrincipal(String(n))}
              >
                {money.format(n)}
              </button>
            ))}
          </div>
          <span className="th-label">Период</span>
          <div className="th-options">
            {historical
              ? windows.map((k) => (
                  <button
                    key={k}
                    aria-pressed={period === k}
                    onClick={() => setPeriod(k)}
                  >
                    {k}
                  </button>
                ))
              : terms.map(([n, t]) => (
                  <button
                    key={n}
                    aria-pressed={months === n}
                    onClick={() => setMonths(n)}
                  >
                    {t}
                  </button>
                ))}
          </div>
          {!historical && (
            <label className="th-reinvestment">
              <input type="checkbox" checked={reinvest} onChange={e => setReinvest(e.target.checked)} />
              Учитывать сложный процент
            </label>
          )}
          {!validCapital && <small role="status">
            Минимальный капитал — {money.format(minCapital)} USDT.
          </small>}
        </div>
        <div className="th-output">
          <div className="th-values" aria-live="polite">
            {[
              ["Начальный капитал", series.length ? initial : null],
              ["Расчётный результат", delta],
              ["Конечный капитал", closing],
            ].map(([label, n]) => (
              <div key={label}>
                <small>{label}</small>
                <strong
                  data-negative={(typeof n === "number" && n < 0) || undefined}
                >
                  {typeof n === "number"
                    ? (label === "Расчётный результат" && n > 0 ? "+" : "") +
                      money.format(n)
                    : "—"}
                </strong>
                <small>USDT</small>
              </div>
            ))}
          </div>
          {series.length > 0 ? (
            <div
              role="img"
              aria-label="График изменения капитала"
              className="th-capital-chart"
            >
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                  data={series}
                  margin={{ top: 12, right: 16, bottom: 0, left: 0 }}
                >
                  <defs>
                    <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
                      <stop
                        offset="0%"
                        stopColor="#35836b"
                        stopOpacity={0.27}
                      />
                      <stop
                        offset="100%"
                        stopColor="#35836b"
                        stopOpacity={0.025}
                      />
                    </linearGradient>
                  </defs>
                  <CartesianGrid
                    vertical={false}
                    stroke="var(--chart-grid)"
                    strokeDasharray="3 4"
                  />
                  <XAxis
                    dataKey="label"
                    minTickGap={40}
                    tick={{ fill: "var(--chart-axis)", fontSize: 11 }}
                  />
                  <YAxis
                    domain={["auto", "auto"]}
                    width={56}
                    tickFormatter={(n) => compact.format(n)}
                    tick={{ fill: "var(--chart-axis)", fontSize: 11 }}
                  />
                  <Tooltip
                    formatter={(n) => [
                      money.format(Number(n)) + " USDT",
                      "Капитал",
                    ]}
                    contentStyle={{
                      background: "var(--bg-surface)",
                      color: "var(--text-primary)",
                      borderColor: "var(--border-subtle)",
                    }}
                  />
                  <Area
                    type="linear"
                    dataKey="capital"
                    stroke="var(--text-teal)"
                    strokeWidth={2.5}
                    fill={"url(#" + id + ")"}
                    isAnimationActive={false}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <p role="status">
              {validCapital ? "Расчёт за выбранный период недоступен." : "Проверьте сумму инвестиции."}
            </p>
          )}
        </div>
      </div>
      {record ? (
        <small>
          Исторический расчёт за {record.firstDate} — {record.lastDate}.{" "}
          {strategy.verified?.marketScope === "XRP/USDT"
            ? "Источник за этот период — XRP/USDT. "
            : ""}
          К начальному капиталу применён дневной индекс TWR с реинвестированием,
          без пополнений. Комиссии исходной истории:{" "}
          {record.fees === null
            ? "разбивка недоступна"
            : money.format(record.fees) + " USDT"}
          . Дополнительные комиссии и налоги не начисляются.
        </small>
      ) : (
        <small>
          {reinvest
            ? "Модельный расчёт с ежемесячным реинвестированием. Доходность каждого месяца применяется к капиталу на начало этого месяца."
            : "Модельный расчёт без реинвестирования. Доходность каждого месяца применяется к начальной сумме инвестиции."}
        </small>
      )}
    </section>
  );
}
