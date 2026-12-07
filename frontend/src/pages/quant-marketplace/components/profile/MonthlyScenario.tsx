import { useState } from "react";
import { percent } from "../../data/catalogue";
import type { MonthlyReturnEntry } from "../../types/strategy";
import { MonthlyBarChart } from "../charts/StrategyCharts";

function rangeLabel(entries: MonthlyReturnEntry[]) {
  const first = entries[0], last = entries[entries.length - 1];
  return first.year > 2
    ? first.monthShort + " " + first.year + " — " + last.monthShort + " " + last.year
    : "Модельный год " + first.year;
}

export function MonthlyScenario({ entries }: { entries: MonthlyReturnEntry[] }) {
  const [period, setPeriod] = useState(1);
  const windows = [entries.slice(0, 12), entries.slice(12)].filter(group => group.length);
  const months = windows[period] ?? windows[0];
  const trades = months.every(m => Number.isFinite(m.tradesCount))
    ? months.reduce((sum, m) => sum + m.tradesCount, 0) : null;
  const total = (list: MonthlyReturnEntry[]) => list.reduce((sum, m) => sum + m.returnPct, 0);
  const scale = Math.max(1, ...months.map(m => Math.abs(m.returnPct)));

  return (
    <section className="th-panel th-monthly" aria-label="Помесячная модель Quant AI">
      <header>
        <h2>Помесячная доходность модели</h2>
        <p>Каждый месяц показывает результат на начальную сумму. Итог за период — сумма этих процентов без реинвестирования.</p>
      </header>
      <div className="th-month-periods" role="group" aria-label="Период графика">
        {windows.map((group, index) => (
          <button key={index} aria-pressed={months === group} onClick={() => setPeriod(index)}>
            {rangeLabel(group)}
          </button>
        ))}
      </div>
      <div className="th-month-summary" aria-live="polite">
        <div><small>Доходность за период</small><strong>{percent(total(months), true)}</strong></div>
        {trades !== null && <div><small>Условных сделок за период</small><strong>{trades}</strong></div>}
        <div><small>Доходность за {entries.length} месяца</small><strong>{percent(total(entries), true)}</strong></div>
      </div>
      <MonthlyBarChart entries={months} model height={228} />
      <div className="th-month-grid">
        {months.map(m => (
          <article key={m.monthFull}>
            <h3>{m.monthFull}</h3>
            <strong>{percent(m.returnPct, true)}</strong>
            {Number.isFinite(m.tradesCount) && <small>Условных сделок: {m.tradesCount}</small>}
            <span aria-hidden="true" className="th-month-meter">
              <i style={{ width: Math.abs(m.returnPct) / scale * 100 + "%" }} />
            </span>
          </article>
        ))}
      </div>
    </section>
  );
}
