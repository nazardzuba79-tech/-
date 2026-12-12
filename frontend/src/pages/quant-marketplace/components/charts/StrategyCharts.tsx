import { numberText, percent } from "../../data/catalogue";
import React from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  LabelList,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type {
  DistributionBucket,
  MonthlyReturnEntry,
  PerformancePoint,
} from "../../types/strategy";

interface TooltipPayloadItem {
  name?: string;
  value?: number;
  payload?: PerformancePoint;
}

const QuantTooltip: React.FC<{
  active?: boolean;
  payload?: TooltipPayloadItem[];
  label?: string;
  accentColor?: string;
  showBenchmark?: boolean;
  showDrawdown?: boolean;
}> = ({
  active,
  payload,
  label,
  accentColor = "#0F766E",
  showBenchmark = false,
  showDrawdown = true,
}) => {
  if (!active || !payload || !payload.length) return null;
  const pt = payload[0]?.payload;
  const val = typeof pt?.value === "number" ? pt.value : 0;
  const dd = typeof pt?.drawdown === "number" ? pt.drawdown : 0;
  const bench = typeof pt?.benchmark === "number" ? pt.benchmark : undefined;

  return (
    <div className="bg-white/95 dark:bg-[#0D132B]/95 border border-slate-200 dark:border-indigo-400/25 rounded-lg px-3 py-2 shadow-lg backdrop-blur-md text-xs">
      <div className="text-[var(--text-muted)] font-mono mb-1">
        Период: {label}
      </div>
      <div className="flex items-center justify-between gap-4">
        <span className="text-[var(--text-secondary)]">
          Модельная доходность
        </span>
        <span
          className="font-mono font-semibold tabular-nums"
          style={{ color: val >= 0 ? accentColor : "var(--text-crimson)" }}
        >
          {val >= 0 ? `+${val.toFixed(2)}%` : `${val.toFixed(2)}%`}
        </span>
      </div>
      {showDrawdown && (
        <div className="flex items-center justify-between gap-4 mt-0.5">
          <span className="text-[var(--text-muted)]">Просадка</span>
          <span className="font-mono text-[var(--text-crimson)] tabular-nums">
            {dd.toFixed(2)}%
          </span>
        </div>
      )}
      {showBenchmark && bench !== undefined && (
        <div className="flex items-center justify-between gap-4 mt-0.5 pt-1 border-t border-[var(--border-subtle)]">
          <span className="text-[var(--text-muted)]">Базовый индекс</span>
          <span className="font-mono text-[var(--text-secondary)] tabular-nums">
            {bench >= 0 ? `+${bench.toFixed(2)}%` : `${bench.toFixed(2)}%`}
          </span>
        </div>
      )}
    </div>
  );
};

export const MiniSparkChart: React.FC<{
  data: PerformancePoint[];
  accentColor: string;
  secondaryColor?: string;
  chartId: string;
  height?: number;
  showAxes?: boolean;
}> = ({
  data,
  accentColor,
  secondaryColor,
  chartId,
  height = 96,
  showAxes = true,
}) => {
  const safeId = `grad-${chartId.replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const strokeId = `stroke-${chartId.replace(/[^a-zA-Z0-9_-]/g, "")}`;

  return (
    <div style={{ width: "100%", height }} className="select-none">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart
          data={data}
          margin={{ top: 6, right: 4, left: showAxes ? -2 : 4, bottom: 0 }}
        >
          <defs>
            <linearGradient id={safeId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={accentColor} stopOpacity={0.26} />
              <stop offset="100%" stopColor={accentColor} stopOpacity={0.02} />
            </linearGradient>
            <linearGradient id={strokeId} x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor={accentColor} />
              <stop offset="100%" stopColor={secondaryColor || accentColor} />
            </linearGradient>
          </defs>
          {showAxes && (
            <CartesianGrid
              stroke="var(--chart-grid)"
              strokeDasharray="2 3"
              vertical={false}
            />
          )}
          <XAxis
            dataKey="date"
            hide={!showAxes}
            tick={{ fill: "var(--chart-axis)", fontSize: 10 }}
            axisLine={false}
            tickLine={false}
            interval="preserveStartEnd"
          />
          <YAxis
            hide={!showAxes}
            tick={{ fill: "var(--chart-axis)", fontSize: 10 }}
            axisLine={false}
            tickLine={false}
            tickFormatter={(v) => `${v}%`}
            width={42}
          />
          <ReferenceLine
            y={0}
            stroke="var(--chart-ref)"
            strokeDasharray="2 2"
          />
          <Tooltip
            cursor={{
              stroke: "rgba(180,137,56,0.55)",
              strokeWidth: 1,
              strokeDasharray: "3 3",
            }}
            content={
              <QuantTooltip accentColor={secondaryColor || accentColor} />
            }
          />
          <Area
            type="monotone"
            dataKey="value"
            stroke={`url(#${strokeId})`}
            strokeWidth={2.1}
            fill={`url(#${safeId})`}
            isAnimationActive={false}
            activeDot={{
              r: 3.5,
              fill: accentColor,
              stroke: "var(--bg-surface)",
              strokeWidth: 1.5,
            }}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
};

export const FlagshipPerformanceChart: React.FC<{
  data: PerformancePoint[];
  height?: number;
}> = ({ data, height = 240 }) => {
  return (
    <div style={{ width: "100%", height }} className="select-none">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart
          data={data}
          margin={{ top: 10, right: 8, left: 0, bottom: 2 }}
        >
          <defs>
            <linearGradient id="thomasGoldTealFill" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#FBBF24" stopOpacity={0.34} />
              <stop offset="50%" stopColor="#22D3EE" stopOpacity={0.18} />
              <stop offset="100%" stopColor="#A855F7" stopOpacity={0.04} />
            </linearGradient>
            <linearGradient
              id="thomasGoldTealStroke"
              x1="0"
              y1="0"
              x2="1"
              y2="0"
            >
              <stop offset="0%" stopColor="#F59E0B" />
              <stop offset="50%" stopColor="#FCD34D" />
              <stop offset="100%" stopColor="#22D3EE" />
            </linearGradient>
          </defs>
          <CartesianGrid
            stroke="var(--chart-grid)"
            strokeDasharray="3 3"
            vertical={false}
          />
          <XAxis
            dataKey="date"
            tick={{ fill: "var(--chart-axis)", fontSize: 11 }}
            axisLine={{ stroke: "var(--chart-grid)" }}
            tickLine={false}
            minTickGap={16}
          />
          <YAxis
            tick={{ fill: "var(--chart-axis)", fontSize: 11 }}
            axisLine={false}
            tickLine={false}
            tickFormatter={(v) => `${v > 0 ? "+" : ""}${v}%`}
            width={48}
          />
          <ReferenceLine y={0} stroke="var(--chart-ref)" />
          <Tooltip
            cursor={{
              stroke: "#FBBF24",
              strokeWidth: 1,
              strokeDasharray: "3 3",
            }}
            content={<QuantTooltip accentColor="#22D3EE" showBenchmark />}
          />
          <Area
            type="monotone"
            dataKey="benchmark"
            stroke="#64748B"
            strokeWidth={1.3}
            strokeDasharray="4 4"
            fill="none"
            isAnimationActive={false}
          />
          <Area
            type="monotone"
            dataKey="value"
            stroke="url(#thomasGoldTealStroke)"
            strokeWidth={2.5}
            fill="url(#thomasGoldTealFill)"
            isAnimationActive={false}
            activeDot={{
              r: 4.5,
              fill: "#D4AF6A",
              stroke: "var(--bg-surface)",
              strokeWidth: 2,
            }}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
};

export const TerminalPerformanceChart: React.FC<{
  data: PerformancePoint[];
  accentColor: string;
  secondaryColor: string;
  showBenchmark?: boolean;
  showDrawdown?: boolean;
  height?: number;
}> = ({
  data,
  accentColor,
  secondaryColor,
  showBenchmark = true,
  showDrawdown = true,
  height = 340,
}) => {
  return (
    <div style={{ width: "100%", height }} className="select-none">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart
          data={data}
          margin={{ top: 14, right: 12, left: 0, bottom: 4 }}
        >
          <defs>
            <linearGradient id="terminalAreaGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={secondaryColor} stopOpacity={0.26} />
              <stop offset="65%" stopColor={accentColor} stopOpacity={0.07} />
              <stop offset="100%" stopColor={accentColor} stopOpacity={0} />
            </linearGradient>
            <linearGradient id="terminalStrokeGrad" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor={accentColor} />
              <stop offset="100%" stopColor={secondaryColor} />
            </linearGradient>
          </defs>
          <CartesianGrid
            stroke="var(--chart-grid)"
            strokeDasharray="3 3"
            vertical={false}
          />
          <XAxis
            dataKey="date"
            tick={{ fill: "var(--chart-axis)", fontSize: 11 }}
            axisLine={{ stroke: "var(--chart-grid)" }}
            tickLine={false}
          />
          <YAxis
            tick={{ fill: "var(--chart-axis)", fontSize: 11 }}
            axisLine={false}
            tickLine={false}
            tickFormatter={(v) => `${v > 0 ? "+" : ""}${v}%`}
            width={52}
          />
          <ReferenceLine y={0} stroke="var(--chart-ref)" />
          <Tooltip
            cursor={{
              stroke: accentColor,
              strokeWidth: 1,
              strokeDasharray: "3 3",
            }}
            content={
              <QuantTooltip
                accentColor={secondaryColor}
                showBenchmark={showBenchmark}
                showDrawdown={showDrawdown}
              />
            }
          />
          {showBenchmark && (
            <Area
              type="monotone"
              dataKey="benchmark"
              stroke="#64748B"
              strokeWidth={1.4}
              strokeDasharray="4 4"
              fill="none"
              isAnimationActive={false}
            />
          )}
          <Area
            type="monotone"
            dataKey="value"
            stroke="url(#terminalStrokeGrad)"
            strokeWidth={2.5}
            fill="url(#terminalAreaGrad)"
            isAnimationActive={false}
            activeDot={{
              r: 5,
              fill: accentColor,
              stroke: "var(--bg-surface)",
              strokeWidth: 2,
            }}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
};

/** Band colours of the monthly bars, bottom to top, and the steps the band height is chosen from. */
const BAND_COLOURS = ["#3aa8f5", "#2fc7a1", "#f7b538", "#f97366"];
const BAND_STEPS = [1, 2, 5, 10, 20, 25, 50, 100, 150, 200, 250, 500, 1000];

export const MonthlyBarChart: React.FC<{
  entries: MonthlyReturnEntry[];
  height?: number;
  model?: boolean;
}> = ({ entries, height = 270, model = false }) => {
  // Colour bands (owner, 12 Dec 2026: multicoloured bars). Presentation of the same monthly figure:
  // each band is one step of the value axis, so a taller month reaches more colours. The model has no
  // per-asset data, and the bands do not stand for assets. Used only for an all-positive model period.
  const peak = Math.max(0, ...entries.map((entry) => entry.returnPct));
  const banded = model && entries.length > 0 && entries.every((entry) => Number.isFinite(entry.returnPct) && entry.returnPct >= 0) && peak > 0;
  const bandStep = banded ? (BAND_STEPS.find((step) => step * BAND_COLOURS.length >= peak) ?? Math.ceil(peak / BAND_COLOURS.length)) : 0;
  const rows = banded
    ? entries.map((entry) => ({
        ...entry,
        ...Object.fromEntries(BAND_COLOURS.map((_, band) => [
          "band" + band,
          band === BAND_COLOURS.length - 1
            ? Math.max(0, entry.returnPct - band * bandStep)
            : Math.min(bandStep, Math.max(0, entry.returnPct - band * bandStep)),
        ])),
      }))
    : entries;
  const barLabel = (value: unknown) => {
    const n = Number(value);
    return Number.isFinite(n) ? `${n > 0 ? "+" : ""}${numberText(n, Number.isInteger(n) ? 0 : 1)}%` : "";
  };
  return (
    <div className="qx-month-chart select-none">
    <div style={{ width: "100%", height }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart
          data={rows}
          margin={{ top: 26, right: 8, left: 0, bottom: 2 }}
        >
          <defs>
            <linearGradient id="qxBarUp" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#9b7bff" />
              <stop offset="100%" stopColor="#6a3df5" />
            </linearGradient>
            <linearGradient id="qxBarDown" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#f472a0" />
              <stop offset="100%" stopColor="#c2255c" />
            </linearGradient>
          </defs>
          <CartesianGrid
            stroke="var(--chart-grid)"
            strokeDasharray="3 3"
            vertical={false}
          />
          <XAxis
            dataKey="monthShort"
            tick={{ fill: "var(--chart-axis)", fontSize: 12 }}
            axisLine={{ stroke: "var(--chart-grid)" }}
            tickLine={false}
          />
          <YAxis
            tick={{ fill: "var(--chart-axis)", fontSize: 11 }}
            axisLine={false}
            tickLine={false}
            tickFormatter={(v) => `${v > 0 ? "+" : ""}${v}%`}
            width={46}
          />
          <ReferenceLine y={0} stroke="var(--chart-ref)" />
          <Tooltip
            cursor={{ fill: "rgba(23,18,46,0.05)", radius: 12 }}
            content={({ active, payload }) => {
              if (!active || !payload || !payload.length) return null;
              const item = payload[0]?.payload as MonthlyReturnEntry;
              return (
                <div className="bg-white/95 dark:bg-[#0D132B]/95 border border-slate-200 dark:border-indigo-400/25 rounded-lg px-3 py-2 text-xs shadow-lg">
                  <div className="font-medium text-[var(--text-primary)] mb-1">
                    {item.monthFull}
                  </div>
                  <div className="flex items-center justify-between gap-4">
                    <span className="text-[var(--text-muted)]">
                      {model ? "Модельная доходность" : "Доходность"}
                    </span>
                    <span
                      className={`font-mono font-semibold tabular-nums ${
                        item.returnPct >= 0
                          ? "text-[var(--text-teal)]"
                          : "text-[var(--text-crimson)]"
                      }`}
                    >
                      {item.returnPct >= 0
                        ? `+${item.returnPct.toFixed(1)}%`
                        : `${item.returnPct.toFixed(1)}%`}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-4 mt-0.5">
                    <span className="text-[var(--text-muted)]">
                      Сделок
                    </span>
                    <span className="font-mono text-[var(--text-primary)] tabular-nums">
                      {numberText(item.tradesCount, 0)}
                    </span>
                  </div>
                  {Number.isFinite(item.maxDrawdownPct) && (
                  <div className="flex items-center justify-between gap-4 mt-0.5">
                    <span className="text-[var(--text-muted)]">
                      Внутримесячная просадка
                    </span>
                    <span className="font-mono text-[var(--text-crimson)] tabular-nums">
                      {percent(item.maxDrawdownPct)}
                    </span>
                  </div>
                  )}
                </div>
              );
            }}
          />
          {banded ? (
            BAND_COLOURS.map((colour, band) => (
              <Bar
                key={band}
                dataKey={"band" + band}
                stackId="bands"
                fill={colour}
                stroke="#ffffff"
                strokeWidth={2}
                radius={6}
                maxBarSize={52}
                background={band === 0 ? { fill: "rgba(23,18,46,0.035)", radius: 12 } : undefined}
                isAnimationActive={false}
              >
                {/* The month's figure above the whole stack. It hangs on the lowest band, which every month has;
                    the top of the stack is found from that band's own scale. */}
                {band === 0 && entries.length <= 12 && (
                  <LabelList
                    dataKey="band0"
                    content={(props) => {
                      const { x, y, width, height, value, index } = props as { x?: number; y?: number; width?: number; height?: number; value?: number; index?: number };
                      const total = index === undefined ? NaN : entries[index]?.returnPct;
                      if (x === undefined || y === undefined || !width || !height || !value || !Number.isFinite(total)) return null;
                      const top = y + height - (height / value) * total;
                      return (
                        <text x={x + width / 2} y={top - 9} textAnchor="middle" className="qx-bar-label">
                          {barLabel(total)}
                        </text>
                      );
                    }}
                  />
                )}
              </Bar>
            ))
          ) : (
          <Bar
            dataKey="returnPct"
            radius={[12, 12, 4, 4]}
            maxBarSize={52}
            background={{ fill: "rgba(106,61,245,0.05)", radius: 12 }}
            isAnimationActive={false}
          >
            {entries.length <= 12 && (
              <LabelList
                dataKey="returnPct"
                position="top"
                offset={8}
                className="qx-bar-label"
                formatter={barLabel}
              />
            )}
            {entries.map((entry, idx) => (
              <Cell
                key={`${entry.year}-${entry.monthIndex}-${idx}`}
                fill={entry.returnPct >= 0 ? "url(#qxBarUp)" : "url(#qxBarDown)"}
              />
            ))}
          </Bar>
          )}
        </BarChart>
      </ResponsiveContainer>
    </div>
    {banded && (
      <ul className="qx-band-legend" aria-label="Цвет — уровень месячной доходности">
        {BAND_COLOURS.map((colour, band) => (
          band > 0 && peak <= band * bandStep ? null :
          <li key={band}>
            <i style={{ background: colour }} aria-hidden="true" />
            {band === BAND_COLOURS.length - 1
              ? `выше ${numberText(band * bandStep, 0)}%`
              : band === 0
                ? `до ${numberText(bandStep, 0)}%`
                : `${numberText(band * bandStep, 0)}–${numberText((band + 1) * bandStep, 0)}%`}
          </li>
        ))}
      </ul>
    )}
    </div>
  );
};

export const DistributionChart: React.FC<{
  buckets: DistributionBucket[];
  height?: number;
}> = ({ buckets, height = 220 }) => {
  return (
    <div style={{ width: "100%", height }} className="select-none">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart
          data={buckets}
          margin={{ top: 10, right: 8, left: 0, bottom: 2 }}
        >
          <CartesianGrid
            stroke="var(--chart-grid)"
            strokeDasharray="3 3"
            vertical={false}
          />
          <XAxis
            dataKey="range"
            tick={{ fill: "var(--chart-axis)", fontSize: 10 }}
            axisLine={{ stroke: "var(--chart-grid)" }}
            tickLine={false}
          />
          <YAxis
            tick={{ fill: "var(--chart-axis)", fontSize: 10 }}
            axisLine={false}
            tickLine={false}
            width={36}
          />
          <Tooltip
            cursor={{ fill: "rgba(148,163,184,0.08)" }}
            content={({ active, payload }) => {
              if (!active || !payload || !payload.length) return null;
              const b = payload[0]?.payload as DistributionBucket;
              return (
                <div className="bg-white/95 dark:bg-[#0D132B]/95 border border-slate-200 dark:border-indigo-400/25 rounded-lg px-3 py-2 text-xs shadow-lg">
                  <div className="text-[var(--text-muted)] mb-1">
                    Диапазон сделки: {b.range}
                  </div>
                  <div className="font-mono font-semibold text-[var(--text-primary)] tabular-nums">
                    {b.count} мес.
                  </div>
                </div>
              );
            }}
          />
          <Bar
            dataKey="count"
            radius={[4, 4, 0, 0]}
            maxBarSize={36}
            isAnimationActive={false}
          >
            {buckets.map((b, idx) => (
              <Cell
                key={`${b.range}-${idx}`}
                fill={b.isPositive ? "#34D399" : "#FB7185"}
                fillOpacity={0.86}
              />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
};
