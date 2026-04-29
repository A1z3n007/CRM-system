import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { KPI, Reference, STATUS_LABELS } from "../api/client";
import { useRoles } from "../hooks/useRoles";
import { Skeleton, SkeletonTable } from "../components/Skeleton.jsx";

const numberFormatter = new Intl.NumberFormat("ru-RU", {
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

const PERIOD_OPTIONS = [
  { value: "month", label: "По месяцам" },
  { value: "quarter", label: "По кварталам" },
  { value: "week", label: "По неделям" },
];

const now = new Date();
const defaultTo = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
const from = new Date(now);
from.setMonth(from.getMonth() - 5);
const defaultFrom = `${from.getFullYear()}-${String(from.getMonth() + 1).padStart(2, "0")}`;

const INITIAL_FILTERS = {
  period: "month",
  from: defaultFrom,
  to: defaultTo,
  status: "",
  stage: "",
  type_of_work: "",
  responsible: "",
};

const EMPTY_DATA = {
  totals: {
    amount: 0,
    count: 0,
    budget_plan: 0,
    budget_fact: 0,
    won_count: 0,
    lost_count: 0,
    conversion_rate: 0,
  },
  by_period: [],
  by_status: [],
  by_stage: [],
  by_type: [],
  top_responsible: [],
};

const COLORS = {
  plan: "#4f46e5",
  fact: "#22c55e",
  conversion: "#f97316",
  funnel: ["#4ade80", "#facc15", "#fb7185", "#60a5fa", "#a855f7"],
};

function AccessDenied() {
  return (
    <div className="page">
      <section className="card" data-animate="fade-up">
        <h1 className="card-title">Недостаточно прав</h1>
        <p className="card-subtitle">
          Аналитика видна только администраторам, РОП/ГД и роли «Аналитика».
        </p>
      </section>
    </div>
  );
}

function formatMoney(value) {
  return `${numberFormatter.format(Number(value) || 0)} ₸`.trim();
}

function formatNumber(value) {
  return numberFormatter.format(Number(value) || 0);
}

function formatPercent(value, digits = 1) {
  return `${(Number(value) || 0).toFixed(digits)}%`;
}

function GaugeCard({ value = 0, max = 100, label, caption }) {
  const safe = Math.max(0, Math.min(value, max));
  const percent = (safe / max) * 100;
  const gradient = `conic-gradient(var(--accent) ${percent}%, rgba(255,255,255,0.12) ${percent}% 100%)`;
  return (
    <div className="card gauge-card">
      <div className="gauge">
        <div className="gauge-circle" style={{ background: gradient }}>
          <div className="gauge-center">
            <strong>{percent.toFixed(1)}%</strong>
            <span>{caption}</span>
          </div>
        </div>
      </div>
      <div className="gauge-label">
        <p className="card-title">{label}</p>
        <p className="card-subtitle">Цель: {max}%</p>
      </div>
    </div>
  );
}

export default function Kpi() {
  const { canViewAnalytics } = useRoles();
  const [filters, setFilters] = useState(INITIAL_FILTERS);
  const [dataset, setDataset] = useState(EMPTY_DATA);
  const [meta, setMeta] = useState({ stages: [], users: [], types: [] });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [exporting, setExporting] = useState(false);

  const requestRef = useRef(0);

  const loadReference = useCallback(async () => {
    try {
      const [stages, users, types] = await Promise.all([
        Reference.stages(),
        Reference.users({ page_size: 200 }),
        Reference.typesOfWork?.() ?? Reference.types?.(),
      ]);
      setMeta({
        stages: Array.isArray(stages) ? stages : [],
        users: Array.isArray(users?.results) ? users.results : [],
        types: Array.isArray(types) ? types : [],
      });
    } catch (err) {
      console.error(err);
    }
  }, []);

  const loadData = useCallback(async () => {
    const requestId = Date.now();
    requestRef.current = requestId;
    setLoading(true);
    setError("");
    try {
      const data = await KPI.fetch(filters);
      if (requestRef.current === requestId) {
        setDataset({
          totals: data.totals || EMPTY_DATA.totals,
          by_period: data.by_period || [],
          by_status: data.by_status || [],
          by_stage: data.by_stage || [],
          by_type: data.by_type || [],
          top_responsible: data.top_responsible || [],
        });
      }
    } catch (err) {
      console.error(err);
      if (requestRef.current === requestId) {
        setError("Не удалось загрузить данные аналитики.");
      }
    } finally {
      if (requestRef.current === requestId) {
        setLoading(false);
      }
    }
  }, [filters]);

  const handleExport = async () => {
    try {
      setExporting(true);
      const blob = await KPI.export(filters);
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `kpi_${new Date().toISOString().slice(0, 10)}.xlsx`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    } catch (err) {
      console.error(err);
    } finally {
      setExporting(false);
    }
  };

  useEffect(() => {
    if (!canViewAnalytics) {
      return;
    }
    loadReference();
  }, [canViewAnalytics, loadReference]);

  useEffect(() => {
    if (!canViewAnalytics) {
      return;
    }
    loadData();
  }, [canViewAnalytics, loadData]);

  const summary = useMemo(() => {
    const totals = dataset.totals || {};
    const avgCheck = totals.count ? totals.amount / totals.count : 0;
    return [
      {
        label: "Выручка (факт)",
        value: formatMoney(totals.amount),
        delta: `${formatPercent(((totals.amount || 0) / (totals.budget_plan || 1)) * 100)} от плана`,
      },
      {
        label: "План / Факт бюджета",
        value: `${formatMoney(totals.budget_fact)} / ${formatMoney(totals.budget_plan)}`,
        delta: formatPercent(((totals.budget_fact || 0) / (totals.budget_plan || 1)) * 100),
      },
      {
        label: "Количество сделок",
        value: formatNumber(totals.count),
        delta: `Победы: ${formatNumber(totals.won_count)} / Поражения: ${formatNumber(
          totals.lost_count,
        )}`,
      },
      {
        label: "Средний чек",
        value: formatMoney(avgCheck),
        delta: `Конверсия: ${formatPercent(totals.conversion_rate)}`,
      },
    ];
  }, [dataset]);

  const stageData = useMemo(() => {
    const source = dataset.by_stage || [];
    return source.map((item, index) => ({
      ...item,
      stage_display: item.stage_name || item.stage || `Стадия ${index + 1}`,
      value: item.count ?? item.amount ?? 0,
    }));
  }, [dataset]);

  const funnelData = useMemo(
    () => stageData.map((item) => ({ label: item.stage_display, value: item.value })),
    [stageData],
  );

  const conversionGauge = useMemo(
    () => ({
      value: dataset.totals?.conversion_rate || 0,
      label: "Конверсия в успех",
    }),
    [dataset],
  );

  const winRate = useMemo(() => {
    const totals = dataset.totals || {};
    const base = (totals.won_count || 0) + (totals.lost_count || 0);
    const value = base ? (totals.won_count / base) * 100 : 0;
    return {
      value,
      label: "Доля успешных сделок",
    };
  }, [dataset]);

  const satisfactionGauge = useMemo(() => {
    const plan = dataset.totals?.budget_plan || 0;
    const fact = dataset.totals?.budget_fact || 0;
    const value = plan ? Math.min((fact / plan) * 100, 140) : 0;
    return {
      value,
      label: "Исполнение бюджета",
    };
  }, [dataset]);

  const filteredStatuses = useMemo(
    () =>
      dataset.by_status?.map((row) => ({
        ...row,
        status_label: STATUS_LABELS[row.status] || row.status || "-",
      })) ?? [],
    [dataset],
  );

  if (!canViewAnalytics) {
    return <AccessDenied />;
  }

  return (
    <div className="page kpi-page">
      <header className="page-header" data-animate="fade-up">
        <div>
          <h1 className="page-title">Продажи и KPI</h1>
          <p className="page-subtitle">
            Сводка эффективности: выручка, конверсия, воронка и топ менеджеров.
          </p>
        </div>
        <div className="header-actions">
          <button className="btn btn-secondary" type="button" disabled={exporting} onClick={handleExport}>
            {exporting ? "Готовим..." : "Экспорт"}
          </button>
        </div>
      </header>

      <section className="card filters" data-animate="fade-up">
        <form className="kpi-filters">
          <label>
            Период
            <select
              className="select"
              value={filters.period}
              onChange={(event) => setFilters((prev) => ({ ...prev, period: event.target.value }))}
            >
              {PERIOD_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
          <label>
            С
            <input
              type="month"
              className="input"
              value={filters.from}
              max={filters.to}
              onChange={(event) => setFilters((prev) => ({ ...prev, from: event.target.value }))}
            />
          </label>
          <label>
            По
            <input
              type="month"
              className="input"
              value={filters.to}
              min={filters.from}
              onChange={(event) => setFilters((prev) => ({ ...prev, to: event.target.value }))}
            />
          </label>
          <label>
            Стадия
            <select
              className="select"
              value={filters.stage}
              onChange={(event) => setFilters((prev) => ({ ...prev, stage: event.target.value }))}
            >
              <option value="">Все стадии</option>
              {meta.stages.map((stage) => (
                <option key={stage.id} value={stage.id}>
                  {stage.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Ответственный
            <select
              className="select"
              value={filters.responsible}
              onChange={(event) =>
                setFilters((prev) => ({ ...prev, responsible: event.target.value }))
              }
            >
              <option value="">Все</option>
              {meta.users.map((user) => (
                <option key={user.id} value={user.id}>
                  {user.full_name || user.username}
                </option>
              ))}
            </select>
          </label>
          <label>
            Тип работ
            <select
              className="select"
              value={filters.type_of_work}
              onChange={(event) =>
                setFilters((prev) => ({ ...prev, type_of_work: event.target.value }))
              }
            >
              <option value="">Все типы</option>
              {meta.types.map((type) => (
                <option key={type.id} value={type.id}>
                  {type.title}
                </option>
              ))}
            </select>
          </label>
        </form>
      </section>

      {error && (
        <div className="card status text-danger" data-animate="fade-up">
          {error}
        </div>
      )}

      <section className="kpi-summary" data-animate="fade-up">
        {loading && dataset.by_period.length === 0
          ? summary.map((item) => (
              <div className="card summary-card" key={item.label}>
                <Skeleton height={12} width="65%" />
                <Skeleton height={20} width="80%" />
                <Skeleton height={12} width="50%" />
              </div>
            ))
          : summary.map((item) => (
              <div className="card summary-card" key={item.label}>
                <p className="summary-label">{item.label}</p>
                <p className="summary-value">{item.value}</p>
                <p className="summary-delta">{item.delta}</p>
              </div>
            ))}
      </section>

      <section className="kpi-grid" data-animate="fade-up">
        <div className="card chart-card">
          <div className="card-header">
            <div>
              <h2 className="card-title">Динамика плана / факта</h2>
              <p className="card-subtitle">Финансовые показатели по выбранному периоду.</p>
            </div>
          </div>
          <div className="chart-container">
            {dataset.by_period.length === 0 ? (
              loading ? (
                <div className="chart-empty">
                  <Skeleton height={160} />
                </div>
              ) : (
                <div className="chart-empty">Нет данных</div>
              )
            ) : (
              <ResponsiveContainer width="100%" height={280}>
                <AreaChart data={dataset.by_period}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="label" />
                  <YAxis tickFormatter={formatNumber} />
                  <Tooltip />
                  <Legend />
                  <Area
                    type="monotone"
                    dataKey="plan"
                    name="План"
                    stroke={COLORS.plan}
                    fill={COLORS.plan}
                    fillOpacity={0.15}
                  />
                  <Area
                    type="monotone"
                    dataKey="fact"
                    name="Факт"
                    stroke={COLORS.fact}
                    fill={COLORS.fact}
                    fillOpacity={0.2}
                  />
                  <Area
                    type="monotone"
                    dataKey="conversion"
                    name="Конверсия, %"
                    stroke={COLORS.conversion}
                    fill="none"
                    yAxisId={1}
                  />
                  <YAxis
                    yAxisId={1}
                    orientation="right"
                    tickFormatter={(value) => `${value}%`}
                    domain={[0, 100]}
                    stroke="transparent"
                  />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        <div className="card chart-card">
          <div className="card-header">
            <div>
              <h2 className="card-title">Воронка продаж</h2>
              <p className="card-subtitle">Количество сделок на каждой стадии.</p>
            </div>
          </div>
          <div className="chart-container">
            {funnelData.length === 0 ? (
              loading ? (
                <div className="chart-empty">
                  <Skeleton height={160} />
                </div>
              ) : (
                <div className="chart-empty">Нет данных</div>
              )
            ) : (
              <ResponsiveContainer width="100%" height={280}>
                <BarChart
                  layout="vertical"
                  data={[...funnelData].sort((a, b) => b.value - a.value)}
                  margin={{ left: 60 }}
                >
                  <XAxis type="number" hide />
                  <YAxis type="category" dataKey="label" width={140} />
                  <Tooltip formatter={(value) => formatNumber(value)} />
                  <Bar
                    dataKey="value"
                    name="Сделки"
                    radius={[20, 20, 0, 0]}
                    fill={COLORS.plan}
                  />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>
      </section>

      <section className="kpi-grid" data-animate="fade-up">
        <GaugeCard value={conversionGauge.value} label={conversionGauge.label} caption="CR" />
        <GaugeCard value={winRate.value} label={winRate.label} caption="Win" />
        <GaugeCard
          value={satisfactionGauge.value}
          max={140}
          label={satisfactionGauge.label}
          caption="Budget"
        />
      </section>

      <section className="kpi-grid" data-animate="fade-up">
        <div className="card chart-card">
          <div className="card-header">
            <div>
              <h2 className="card-title">Разрез по статусам</h2>
              <p className="card-subtitle">Количество и сумма сделок по статусу.</p>
            </div>
          </div>
          <div className="chart-container">
            {filteredStatuses.length === 0 ? (
              loading ? (
                <div className="chart-empty">
                  <Skeleton height={150} />
                </div>
              ) : (
                <div className="chart-empty">Нет данных</div>
              )
            ) : (
              <ResponsiveContainer width="100%" height={260}>
                <BarChart data={filteredStatuses}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="status_label" />
                  <YAxis tickFormatter={formatNumber} />
                  <Tooltip
                    formatter={(value, key) => (key === "amount" ? formatMoney(value) : formatNumber(value))}
                  />
                  <Legend />
                  <Bar dataKey="count" name="Количество" fill="#38bdf8" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="amount" name="Сумма" fill="#14b8a6" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        <div className="card chart-card">
          <div className="card-header">
            <div>
              <h2 className="card-title">По типам работ</h2>
              <p className="card-subtitle">План и факт расходов по каждому направлению.</p>
            </div>
          </div>
          <div className="chart-container">
            {dataset.by_type.length === 0 ? (
              loading ? (
                <div className="chart-empty">
                  <Skeleton height={150} />
                </div>
              ) : (
                <div className="chart-empty">Нет данных</div>
              )
            ) : (
              <ResponsiveContainer width="100%" height={260}>
                <BarChart data={dataset.by_type}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="type_title" />
                  <YAxis tickFormatter={formatMoney} />
                  <Tooltip formatter={(value) => formatMoney(value)} />
                  <Legend />
                  <Bar dataKey="budget_plan" name="План" fill={COLORS.plan} />
                  <Bar dataKey="budget_fact" name="Факт" fill={COLORS.fact} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>
      </section>

      <section className="kpi-grid" data-animate="fade-up">
        <div className="card table-card">
          <div className="card-header">
            <div>
              <h2 className="card-title">Лучшие менеджеры</h2>
              <p className="card-subtitle">Топ ответственных по сумме и выигрышам.</p>
            </div>
          </div>
          <div className="table-wrap compact">
            <table className="table">
              <thead>
                <tr>
                  <th>Ответственный</th>
                  <th>Сумма</th>
                  <th>Сделок</th>
                  <th>Успехов</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan={4} className="table-placeholder">
                      <SkeletonTable rows={4} columns={4} />
                    </td>
                  </tr>
                ) : dataset.top_responsible.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="table-placeholder">
                      Нет данных
                    </td>
                  </tr>
                ) : (
                  dataset.top_responsible.map((row) => (
                    <tr key={row.user}>
                      <td>{row.user || "-"}</td>
                      <td>{formatMoney(row.amount)}</td>
                      <td>{formatNumber(row.count)}</td>
                      <td>{formatNumber(row.won_count)}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="card chart-card">
          <div className="card-header">
            <div>
              <h2 className="card-title">Структура бюджета</h2>
              <p className="card-subtitle">Доли плановых затрат по стадиям.</p>
            </div>
          </div>
          <div className="chart-container">
            {stageData.length === 0 ? (
              loading ? (
                <div className="chart-empty">
                  <Skeleton height={160} />
                </div>
              ) : (
                <div className="chart-empty">Нет данных</div>
              )
            ) : (
              <ResponsiveContainer width="100%" height={280}>
                <PieChart>
                  <Pie
                    data={stageData}
                    dataKey="value"
                    nameKey="stage_display"
                    outerRadius={110}
                    innerRadius={60}
                    paddingAngle={2}
                  >
                    {stageData.map((_, index) => (
                      <Cell key={`slice-${index}`} fill={COLORS.funnel[index % COLORS.funnel.length]} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(value) => formatMoney(value)} />
                  <Legend />
                </PieChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
