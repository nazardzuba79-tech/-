import {
  Activity,
  BrainCircuit,
  ChartNoAxesCombined,
  CircleCheck,
  Network,
  PieChart,
  ShieldCheck,
} from "lucide-react";
import type { Strategy } from "../../types/strategy";

const modules = [
  {
    title: "Multi-Asset Intelligence",
    icon: Network,
    detail:
      "Единая лента VOLTEX поставляет спотовые котировки. До 100 активов с актуальными данными отбираются по обороту в USDT.",
    ready: true,
  },
  {
    title: "Quantitative Research",
    icon: ChartNoAxesCombined,
    detail:
      "Рассчитывается ширина рынка: сколько отобранных активов выросло и снизилось за 24 часа.",
    ready: true,
  },
  {
    title: "Machine Learning",
    icon: BrainCircuit,
    detail:
      "Предусмотрено подключение обученных алгоритмов и проверка их качества на данных вне обучающей выборки.",
  },
  {
    title: "Market Regime Detection",
    icon: Activity,
    detail:
      "Запланирована классификация трендовых, боковых и волатильных состояний рынка.",
  },
  {
    title: "Dynamic Risk Management",
    icon: ShieldCheck,
    detail:
      "Планируется учитывать волатильность и корреляции при распределении риска.",
  },
  {
    title: "Portfolio Optimization",
    icon: PieChart,
    detail:
      "В проекте — подбор долей активов с учётом концентрации, ликвидности и общего риска портфеля.",
  },
];
// The «Покрытие рыночных данных» line under the grid was removed at the owner's request (13 Dec 2026),
// and with it the request that fed it every 45 seconds.
export function ThomasResearch({ summary }: { summary: string }) {
  return (
    <section className="th-panel">
      <header>
        <h2>Архитектура стратегии Quant AI</h2>
        <p>{summary}</p>
      </header>
      <div className="th-research-grid">
        {modules.map(({ title, detail, icon: Icon, ready }, i) => (
          <article key={title} data-ready={ready || undefined}>
            <Icon aria-hidden size={22} />
            <small className="th-module-state">
              {ready && <CircleCheck aria-hidden size={15} strokeWidth={2.4} />}
              {ready ? "Реализовано" : "Запланировано"}
            </small>
            <h3>{"0" + (i + 1) + ". " + title}</h3>
            <p>{detail}</p>
          </article>
        ))}
      </div>
    </section>
  );
}
const fmt = (n: number) =>
  n.toLocaleString("ru-RU", { maximumFractionDigits: 2 }) + "%";
export function ThomasPortfolio({ strategy }: { strategy: Strategy }) {
  const data = strategy.verified?.portfolio;
  return (
    <section className="th-panel">
      <header>
        <h2>Портфельная экспозиция</h2>
        <p>
          {data
            ? "Распределение по активам на " +
              new Date(data.asOf).toLocaleString("ru-RU") +
              ". Доли рассчитаны от собственного капитала."
            : "Распределение по активам и экспозиция появятся после получения подтверждённого снимка позиций стратегии."}
        </p>
      </header>
      {data && (
        <>
          <div className="th-values">
            <div>
              <small>Валовая экспозиция</small>
              <strong>{fmt(data.grossPct)}</strong>
            </div>
            <div>
              <small>Чистая экспозиция</small>
              <strong data-negative={data.netPct < 0 || undefined}>
                {fmt(data.netPct)}
              </strong>
            </div>
          </div>
          {data.weights.length ? (
            <ul className="th-holdings">
              {data.weights.map((p) => (
                <li key={p.asset}>
                  <span>{p.asset}</span>
                  <strong>{fmt(p.pct)}</strong>
                </li>
              ))}
            </ul>
          ) : (
            <p>Открытых позиций на дату снимка нет.</p>
          )}
        </>
      )}
    </section>
  );
}
