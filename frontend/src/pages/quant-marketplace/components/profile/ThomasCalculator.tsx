import BigNumber from "bignumber.js";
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
const groupFormat = { groupSeparator: "\u00a0", groupSize: 3, decimalSeparator: "," };
function fullAmount(n: BigNumber) {
  return n.toFormat(Math.min(2, n.decimalPlaces() ?? 0), BigNumber.ROUND_HALF_UP, groupFormat);
}
function shortAmount(n: BigNumber) {
  const exponent = (n.e ?? 0);
  if (exponent < 15) return fullAmount(n);
  const power = String(exponent).replace(/\d/g, digit => "⁰¹²³⁴⁵⁶⁷⁸⁹"[Number(digit)]);
  return n.shiftedBy(-exponent).toFormat(2, BigNumber.ROUND_HALF_UP, groupFormat) + "·10" + power;
}
const terms = [
  [1, "Месяц"],
  [3, "3 месяца"],
  [6, "6 месяцев"],
  [12, "1 год"],
  [24, "2 года"],
] as const;
const windows: TimeframeKey[] = ["7D", "30D", "90D", "1Y", "ALL"];
export function ThomasCalculator({ strategy, title = "Инвестиционный калькулятор" }: { strategy: Strategy; title?: string }) {
  const [principal, setPrincipal] = useState("5000");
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
          exactCapital: String(initial * (1 + r / 100)),
        }))
      : !historical && validCapital
        ? scenarioCapital(principal, monthlyReturns, months, false)
        : [];
  const series = calculated.every(point => Number.isFinite(point.capital)) ? calculated : [];
  const lastPoint = series[series.length - 1];
  const closing = lastPoint ? new BigNumber(lastPoint.exactCapital) : null;
  const opening = closing ? new BigNumber(principal) : null;
  const profit = closing && opening ? closing.minus(opening) : null;
  const amounts = [
    { label: "Начальный капитал", amount: opening },
    { label: "Результат", amount: profit },
    { label: "Конечный капитал", amount: closing },
  ];
  const largeResult = amounts.some(({ amount }) => amount && (amount.e ?? 0) >= 15);
  return (
    <section
      className="th-panel th-calculator"
      aria-label="Инвестиционный калькулятор"
    >
      <header>
        <h2>{title}</h2>
      </header>
      {strategy.verified && (
        <div className="th-options">
          {(["scenario", "history"] as const).map((m) => (
            <button
              key={m}
              aria-pressed={mode === m}
              onClick={() => setMode(m)}
            >
              {m === "scenario" ? "По месяцам" : "Подтверждённая история"}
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
          {!validCapital && <small role="status">
            Минимальный капитал — {money.format(minCapital)} USDT.
          </small>}
        </div>
        <div className="th-output">
          <div className="th-values" aria-live="polite">
            {amounts.map(({ label, amount }) => (
              <div key={label}>
                <small>{label}</small>
                <strong data-negative={amount?.isNegative() || undefined}>
                  {amount ? ((amount.e ?? 0) >= 15 ? "≈ " : "") +
                    (label === "Результат" && amount.gt(0) ? "+" : "") + shortAmount(amount) : "—"}
                </strong>
                <small>USDT</small>
              </div>
            ))}
          </div>
          {largeResult && profit && closing && (
            <details className="th-exact-capital">
              <summary>Полные суммы в USDT</summary>
              <p>Результат: {fullAmount(profit)}</p>
              <p>Конечный капитал: {fullAmount(closing)}</p>
            </details>
          )}
          {series.length > 0 ? (
            <div
              role="img"
              aria-label="График изменения капитала"
              className="th-capital-chart"
            >
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                  data={series}
                  margin={{ top: 18, right: 20, bottom: 0, left: 0 }}
                >
                  <defs>
                    {/* The same curve as the strategy page's performance chart (owner, 12 Dec 2026): a
                        blue-to-mint-to-amber line over a soft fill, points on a monthly series, a halo on the
                        last point. userSpaceOnUse keeps the line painted when every value is equal. */}
                    <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#2fc7a1" stopOpacity={0.3} />
                      <stop offset="60%" stopColor="#3aa8f5" stopOpacity={0.09} />
                      <stop offset="100%" stopColor="#3aa8f5" stopOpacity={0} />
                    </linearGradient>
                    <linearGradient id={id + "s"} gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="100%" y2="0">
                      <stop offset="0%" stopColor="#3aa8f5" />
                      <stop offset="55%" stopColor="#2fc7a1" />
                      <stop offset="100%" stopColor="#f7b538" />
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
                    axisLine={{ stroke: "var(--chart-grid)" }}
                    tickLine={false}
                  />
                  <YAxis
                    domain={["auto", "auto"]}
                    width={largeResult ? 82 : 62}
                    tickFormatter={n => Math.abs(n) >= 1e15 ? shortAmount(new BigNumber(n)) : compact.format(n)}
                    tick={{ fill: "var(--chart-axis)", fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    cursor={{ stroke: "#2fc7a1", strokeWidth: 1, strokeDasharray: "3 3" }}
                    formatter={(n, _name, item) => [
                      fullAmount(new BigNumber(item.payload?.exactCapital ?? Number(n))) + " USDT",
                      "Капитал",
                    ]}
                    contentStyle={{
                      background: "var(--bg-surface)",
                      color: "var(--text-primary)",
                      borderColor: "var(--border-subtle)",
                      borderRadius: 12,
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="capital"
                    stroke={"url(#" + id + "s)"}
                    strokeWidth={3.5}
                    strokeLinecap="round"
                    fill={"url(#" + id + ")"}
                    isAnimationActive={false}
                    dot={(props: { cx?: number; cy?: number; index?: number }) => {
                      const { cx, cy, index } = props;
                      const last = index === series.length - 1;
                      if (cx === undefined || cy === undefined || (!last && series.length > 26)) return <g key={"dot-" + index} />;
                      return (
                        <g key={"dot-" + index}>
                          {last && <circle cx={cx} cy={cy} r={12} fill="#f7b538" opacity={0.22} />}
                          <circle className={!last && series.length > 13 ? "qx-dot-dense" : undefined} cx={cx} cy={cy} r={last ? 6 : 4} fill="#ffffff" stroke={last ? "#f7b538" : "#2fc7a1"} strokeWidth={2.5} />
                        </g>
                      );
                    }}
                    activeDot={{ r: 6.5, fill: "#ffffff", stroke: "#2fc7a1", strokeWidth: 3 }}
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
          Без реинвестирования: доходность каждого месяца применяется к начальной сумме инвестиции.
        </small>
      )}
    </section>
  );
}
