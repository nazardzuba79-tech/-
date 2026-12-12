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
          Доходность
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
          margin={{ top: 16, right: 18, left: 0, bottom: 2 }}
        >
          <defs>
            {/* The featured card's curve is drawn like the strategy page's (owner, 12 Dec 2026): a
                blue-to-mint-to-amber line over a soft fill, points on a monthly series, a halo on the last point.
                New gradient ids on purpose: the older sheets recolour #thomasGoldTeal* and must not reach these. */}
            <linearGradient id="flagAreaGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#2fc7a1" stopOpacity={0.3} />
              <stop offset="60%" stopColor="#3aa8f5" stopOpacity={0.09} />
              <stop offset="100%" stopColor="#3aa8f5" stopOpacity={0} />
            </linearGradient>
            <linearGradient id="flagStrokeGrad" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="100%" y2="0">
              <stop offset="0%" stopColor="#3aa8f5" />
              <stop offset="55%" stopColor="#2fc7a1" />
              <stop offset="100%" stopColor="#f7b538" />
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
          {/* Wide enough for «+8000%» in the page's face; at 48 the first characters were cut off. */}
          <YAxis
            tick={{ fill: "var(--chart-axis)", fontSize: 11 }}
            axisLine={false}
            tickLine={false}
            tickFormatter={(v) => `${v > 0 ? "+" : ""}${v}%`}
            width={62}
          />
          <ReferenceLine y={0} stroke="var(--chart-ref)" />
          <Tooltip
            cursor={{
              stroke: "#2fc7a1",
              strokeWidth: 1,
              strokeDasharray: "3 3",
            }}
            content={<QuantTooltip accentColor="#0a7d5c" showBenchmark />}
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
            stroke="url(#flagStrokeGrad)"
            strokeWidth={3.5}
            strokeLinecap="round"
            fill="url(#flagAreaGrad)"
            isAnimationActive={false}
            dot={(props: { cx?: number; cy?: number; index?: number }) => {
              const { cx, cy, index } = props;
              const last = index === data.length - 1;
              if (cx === undefined || cy === undefined || (!last && data.length > 26)) return <g key={`dot-${index}`} />;
              return (
                <g key={`dot-${index}`}>
                  {last && <circle cx={cx} cy={cy} r={12} fill="#f7b538" opacity={0.22} />}
                  <circle className={!last && data.length > 13 ? "qx-dot-dense" : undefined} cx={cx} cy={cy} r={last ? 6 : 4} fill="#ffffff" stroke={last ? "#f7b538" : "#2fc7a1"} strokeWidth={2.5} />
                </g>
              );
            }}
            activeDot={{ r: 6.5, fill: "#ffffff", stroke: "#2fc7a1", strokeWidth: 3 }}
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
          margin={{ top: 18, right: 20, left: 0, bottom: 4 }}
        >
          <defs>
            {/* One modern curve for every strategy page (owner, 12 Dec 2026): a blue-to-mint-to-amber line
                over a soft fill. The strategy's own accent stays on the cursor and in the tooltip. */}
            <linearGradient id="terminalAreaGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#2fc7a1" stopOpacity={0.3} />
              <stop offset="60%" stopColor="#3aa8f5" stopOpacity={0.09} />
              <stop offset="100%" stopColor="#3aa8f5" stopOpacity={0} />
            </linearGradient>
            <linearGradient id="terminalStrokeGrad" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#3aa8f5" />
              <stop offset="55%" stopColor="#2fc7a1" />
              <stop offset="100%" stopColor="#f7b538" />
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
            width={62}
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
            strokeWidth={3.5}
            strokeLinecap="round"
            fill="url(#terminalAreaGrad)"
            isAnimationActive={false}
            // Points are drawn while there are few enough to read (a monthly series); a daily one gets only
            // the last point, with a halo, so the eye lands on where the curve has arrived.
            dot={(props: { cx?: number; cy?: number; index?: number }) => {
              const { cx, cy, index } = props;
              const last = index === data.length - 1;
              if (cx === undefined || cy === undefined || (!last && data.length > 26)) return <g key={`dot-${index}`} />;
              return (
                <g key={`dot-${index}`}>
                  {last && <circle cx={cx} cy={cy} r={13} fill="#f7b538" opacity={0.22} />}
                  <circle cx={cx} cy={cy} r={last ? 6.5 : 4.5} fill="#ffffff" stroke={last ? "#f7b538" : "#2fc7a1"} strokeWidth={3} />
                </g>
              );
            }}
            activeDot={{
              r: 7,
              fill: "#ffffff",
              stroke: "#2fc7a1",
              strokeWidth: 3,
            }}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
};

/** The spectrum of the monthly bars, bottom to top (owner, 12 Dec 2026: gradient bars with many colours). */
const BAR_SPECTRUM = ["#4aa3f7", "#35bfe0", "#2fc9ad", "#6fd487", "#c9d95c", "#f6c653", "#f7a04c", "#f47a72", "#ea6aa6"];

export const MonthlyBarChart: React.FC<{
  entries: MonthlyReturnEntry[];
  height?: number;
  model?: boolean;
}> = ({ entries, height = 270, model = false }) => {
  // The spectrum is a fill style of the bar: the same smooth gradient in every month, no separate segments
  // and no key. It does not stand for assets or shares; the model has only the month's return and trade count.
  const spectrum = model && entries.length > 0 && entries.every((entry) => Number.isFinite(entry.returnPct) && entry.returnPct >= 0);
  const barLabel = (value: unknown) => {
    const n = Number(value);
    return Number.isFinite(n) ? `${n > 0 ? "+" : ""}${numberText(n, Number.isInteger(n) ? 0 : 1)}%` : "";
  };
  return (
    <div style={{ width: "100%", height }} className="qx-month-chart select-none">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart
          data={entries}
          margin={{ top: 26, right: 8, left: 0, bottom: 2 }}
        >
          <defs>
            <linearGradient id="qxBarSpectrum" x1="0" y1="1" x2="0" y2="0">
              {BAR_SPECTRUM.map((colour, index) => (
                <stop key={colour} offset={`${(index / (BAR_SPECTRUM.length - 1)) * 100}%`} stopColor={colour} />
              ))}
            </linearGradient>
            <linearGradient id="qxBarUp" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#2fc7a1" />
              <stop offset="100%" stopColor="#3aa8f5" />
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
                      {"Доходность"}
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
          <Bar
            dataKey="returnPct"
            radius={[14, 14, 6, 6]}
            maxBarSize={46}
            background={{ fill: "rgba(23,18,46,0.035)", radius: 14 }}
            isAnimationActive={false}
          >
            {entries.length <= 12 && (
              <LabelList
                dataKey="returnPct"
                position="top"
                offset={8}
                className="qx-bar-label"
                fill="#17122e"
                formatter={barLabel}
              />
            )}
            {entries.map((entry, idx) => (
              <Cell
                key={`${entry.year}-${entry.monthIndex}-${idx}`}
                fill={spectrum ? "url(#qxBarSpectrum)" : entry.returnPct >= 0 ? "url(#qxBarUp)" : "url(#qxBarDown)"}
              />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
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
