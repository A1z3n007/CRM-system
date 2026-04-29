import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { Reports, STATUS_LABELS } from "../api/client"
import { useRoles } from "../hooks/useRoles"
import { Skeleton, SkeletonTable } from "../components/Skeleton.jsx"

const SOURCE_OPTIONS = [
  { value: "", label: "Все источники" },
  { value: "direct", label: "Прямой контакт" },
  { value: "kp", label: "Коммерческое предложение" },
  { value: "tender", label: "Тендер" },
  { value: "request", label: "Заявка" },
]

const CATEGORY_OPTIONS = [
  { value: "", label: "Любая категория" },
  { value: "green", label: "Зелёная" },
  { value: "yellow", label: "Жёлтая" },
  { value: "red", label: "Красная" },
]

const PRIORITY_OPTIONS = [
  { value: "", label: "Любой приоритет" },
  { value: "true", label: "Высокий" },
  { value: "false", label: "Обычный" },
]

const ORDERING_OPTIONS = [
  { value: "-created_at", label: "Дата создания (новые)" },
  { value: "created_at", label: "Дата создания (старые)" },
  { value: "-budget_plan", label: "План бюджета (↓)" },
  { value: "budget_plan", label: "План бюджета (↑)" },
  { value: "-budget_fact", label: "Факт бюджета (↓)" },
  { value: "budget_fact", label: "Факт бюджета (↑)" },
  { value: "-amount", label: "Сумма сделки (↓)" },
  { value: "amount", label: "Сумма сделки (↑)" },
]

const INITIAL_FILTERS = {
  ordering: "-created_at",
  stage: "",
  status: "",
  type_of_work: "",
  company: "",
  responsible: "",
  source: "",
  category: "",
  priority: "",
  amount_min: "",
  amount_max: "",
  created_at_after: "",
  created_at_before: "",
  search: "",
  include_empty: false,
}

const EMPTY_RESPONSE = {
  rows: [],
  count: 0,
  totals: { amount: 0, budget_plan: 0, budget_fact: 0 },
  totals_by_currency: {},
  filters: { stages: [], types_of_work: [], companies: [], responsible: [] },
}

const numberFormatter = new Intl.NumberFormat("ru-RU", {
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
})

function AccessDenied() {
  return (
    <div className="page">
      <section className="card" data-animate="fade-up">
        <h1 className="card-title">Недостаточно прав</h1>
        <p className="card-subtitle">
          Доступ к отчёту «План‑факт» открыт только ролям Аналитика / РОП / ГД / Админ.
        </p>
      </section>
    </div>
  )
}

function ensureValue(value) {
  return value === "" || value === null || value === undefined ? undefined : value
}

function toRequestParams(filters) {
  return {
    ordering: filters.ordering,
    stage: ensureValue(filters.stage),
    status: ensureValue(filters.status),
    type_of_work: ensureValue(filters.type_of_work),
    company: ensureValue(filters.company),
    responsible: ensureValue(filters.responsible),
    source: ensureValue(filters.source),
    category: ensureValue(filters.category),
    priority: ensureValue(filters.priority),
    amount_min: ensureValue(filters.amount_min),
    amount_max: ensureValue(filters.amount_max),
    created_at_after: ensureValue(filters.created_at_after),
    created_at_before: ensureValue(filters.created_at_before),
    search: filters.search?.trim() || undefined,
    include_empty: filters.include_empty ? 1 : undefined,
  }
}

function formatMoney(value, currency) {
  if (value === null || value === undefined || Number.isNaN(Number(value))) {
    return "-"
  }
  const formatted = numberFormatter.format(Number(value))
  return currency ? `${formatted} ${currency}`.trim() : formatted
}

function formatDate(value) {
  if (!value) return "-"
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return date.toLocaleDateString("ru-RU")
}

function formatUser(record) {
  if (!record) return ""
  const { last_name, first_name, username } = record
  const fullName = `${last_name || ""} ${first_name || ""}`.trim()
  return fullName || username || ""
}

export default function PlanFact() {
  const { canViewAnalytics } = useRoles()
  const hasAccess = canViewAnalytics

  const [filters, setFilters] = useState(INITIAL_FILTERS)
  const [draftFilters, setDraftFilters] = useState(INITIAL_FILTERS)
  const [dataset, setDataset] = useState(EMPTY_RESPONSE)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState("")
  const [exporting, setExporting] = useState(false)

  const requestIdRef = useRef(0)

  const loadReport = useCallback(
    async (payload) => {
      if (!hasAccess) return
      const currentRequest = ++requestIdRef.current
      setLoading(true)
      setError("")
      try {
        const response = await Reports.planFact(toRequestParams(payload))
        if (requestIdRef.current !== currentRequest) {
          return
        }
        setDataset({
          rows: response.rows || [],
          count: response.count || 0,
          totals: response.totals || { amount: 0, budget_plan: 0, budget_fact: 0 },
          totals_by_currency: response.totals_by_currency || {},
          filters: response.filters || EMPTY_RESPONSE.filters,
        })
      } catch (err) {
        console.error(err)
        setDataset(EMPTY_RESPONSE)
        setError(err?.message || "Не удалось загрузить отчёт. Проверьте подключение и повторите попытку.")
      } finally {
        if (requestIdRef.current === currentRequest) {
          setLoading(false)
        }
      }
    },
    [hasAccess]
  )

  useEffect(() => {
    if (hasAccess) {
      loadReport(filters)
    }
  }, [hasAccess, loadReport, filters])

  const handleDraftChange = useCallback((field) => (event) => {
    const value = event.target.type === "checkbox" ? event.target.checked : event.target.value
    setDraftFilters((prev) => ({ ...prev, [field]: value }))
  }, [])

  const handleApplyFilters = useCallback(
    (event) => {
      event.preventDefault()
      setFilters(draftFilters)
    },
    [draftFilters]
  )

  const handleResetFilters = useCallback(() => {
    setDraftFilters(INITIAL_FILTERS)
    setFilters(INITIAL_FILTERS)
  }, [])

  const handleStageShortcut = useCallback(
    (stageId) => {
      setDraftFilters((prev) => ({ ...prev, stage: stageId }))
      setFilters((prev) => ({ ...prev, stage: stageId }))
    },
    []
  )

  const handleExport = useCallback(async () => {
    try {
      setExporting(true)
      const blob = await Reports.exportPlanFact(toRequestParams(filters))
      const url = URL.createObjectURL(blob)
      const link = document.createElement("a")
      link.href = url
      link.download = "plan_fact_report.xlsx"
      document.body.appendChild(link)
      link.click()
      document.body.removeChild(link)
      URL.revokeObjectURL(url)
    } catch (err) {
      console.error(err)
      setError(err?.message || "Не удалось выгрузить отчёт. Проверьте подключение.")
    } finally {
      setExporting(false)
    }
  }, [filters])

  const stages = dataset.filters.stages || []
  const typeOfWorkOptions = dataset.filters.types_of_work || []
  const companyOptions = dataset.filters.companies || []
  const responsibleOptions = dataset.filters.responsible || []

  const summaryCards = useMemo(
    () => [
      { label: "План бюджета", value: formatMoney(dataset.totals?.budget_plan) },
      { label: "Факт бюджета", value: formatMoney(dataset.totals?.budget_fact) },
      { label: "Сумма сделок", value: formatMoney(dataset.totals?.amount) },
      { label: "Количество", value: numberFormatter.format(dataset.count || 0) },
    ],
    [dataset]
  )

  const currencyRows = useMemo(
    () =>
      Object.entries(dataset.totals_by_currency || {}).map(([currency, value]) => ({
        currency: currency || "-",
        value: formatMoney(value, currency || ""),
      })),
    [dataset.totals_by_currency]
  )

  if (!hasAccess) {
    return <AccessDenied />
  }

  return (
    <div className="page">
      <header className="page-header" data-animate="fade-up">
        <div>
          <h1 className="page-title">План‑факт по расходам</h1>
          <p className="page-subtitle">Сравниваем план, факт и сумму сделок по стадиям и источникам.</p>
        </div>
        <div className="header-actions">
          <button className="btn" type="button" disabled={loading} onClick={() => loadReport(filters)}>
            Обновить
          </button>
          <button className="btn primary" type="button" disabled={exporting || loading} onClick={handleExport}>
            {exporting ? "Готовим..." : "Экспорт в Excel"}
          </button>
        </div>
      </header>

      <section className="filters-card" data-animate="fade-up">
        <div className="stage-tabs">
          <button
            type="button"
            className={`stage-chip ${!filters.stage ? "stage-chip--active" : ""}`}
            onClick={() => handleStageShortcut("")}
          >
            Все стадии
          </button>
          {stages.map((stage) => (
            <button
              key={stage.id}
              type="button"
              className={`stage-chip ${filters.stage === String(stage.id) ? "stage-chip--active" : ""}`}
              onClick={() => handleStageShortcut(String(stage.id))}
            >
              {stage.name}
            </button>
          ))}
        </div>

        <form className="filters-grid" onSubmit={handleApplyFilters}>
          <label className="form-field">
            <span className="form-label">Статус</span>
            <select className="select" value={draftFilters.status} onChange={handleDraftChange("status")}>
              <option value="">Все статусы</option>
              {Object.entries(STATUS_LABELS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </label>

          <label className="form-field">
            <span className="form-label">Тип работ</span>
            <select className="select" value={draftFilters.type_of_work} onChange={handleDraftChange("type_of_work")}>
              <option value="">Все типы</option>
              {typeOfWorkOptions.map((type) => (
                <option key={type.id} value={type.id}>
                  {type.title || type.code}
                </option>
              ))}
            </select>
          </label>

          <label className="form-field">
            <span className="form-label">Компания</span>
            <select className="select" value={draftFilters.company} onChange={handleDraftChange("company")}>
              <option value="">Все компании</option>
              {companyOptions.map((company) => (
                <option key={company.id} value={company.id}>
                  {company.name}
                </option>
              ))}
            </select>
          </label>

          <label className="form-field">
            <span className="form-label">Ответственный</span>
            <select className="select" value={draftFilters.responsible} onChange={handleDraftChange("responsible")}>
              <option value="">Любой менеджер</option>
              {responsibleOptions.map((user) => (
                <option key={user.id} value={user.id}>
                  {formatUser(user)}
                </option>
              ))}
            </select>
          </label>

          <label className="form-field">
            <span className="form-label">сточник</span>
            <select className="select" value={draftFilters.source} onChange={handleDraftChange("source")}>
              {SOURCE_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>

          <label className="form-field">
            <span className="form-label">Категория</span>
            <select className="select" value={draftFilters.category} onChange={handleDraftChange("category")}>
              {CATEGORY_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>

          <label className="form-field">
            <span className="form-label">Приоритет</span>
            <select className="select" value={draftFilters.priority} onChange={handleDraftChange("priority")}>
              {PRIORITY_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>

          <label className="form-field">
            <span className="form-label">Сортировка</span>
            <select className="select" value={draftFilters.ordering} onChange={handleDraftChange("ordering")}>
              {ORDERING_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>

          <label className="form-field">
            <span className="form-label">Сумма, от</span>
            <input
              className="input"
              type="number"
              inputMode="numeric"
              value={draftFilters.amount_min}
              onChange={handleDraftChange("amount_min")}
            />
          </label>

          <label className="form-field">
            <span className="form-label">Сумма, до</span>
            <input
              className="input"
              type="number"
              inputMode="numeric"
              value={draftFilters.amount_max}
              onChange={handleDraftChange("amount_max")}
            />
          </label>

          <label className="form-field">
            <span className="form-label">Создана с</span>
            <input
              className="input"
              type="date"
              value={draftFilters.created_at_after}
              onChange={handleDraftChange("created_at_after")}
            />
          </label>

          <label className="form-field">
            <span className="form-label">Создана по</span>
            <input
              className="input"
              type="date"
              value={draftFilters.created_at_before}
              onChange={handleDraftChange("created_at_before")}
            />
          </label>

          <label className="form-field">
            <span className="form-label">Поиск</span>
            <input
              className="input"
              type="text"
              value={draftFilters.search}
              onChange={handleDraftChange("search")}
              placeholder="Компания, номер или название"
            />
          </label>

          <label className="form-checkbox">
            <input
              type="checkbox"
              checked={draftFilters.include_empty}
              onChange={handleDraftChange("include_empty")}
            />
            Показывать сделки без бюджета
          </label>
        </form>

        <div className="filters-footer">
          <div className="filters-summary">Найдено {numberFormatter.format(dataset.count || 0)} сделок</div>
          <div className="filters-actions">
            <button className="btn" type="button" onClick={handleResetFilters} disabled={loading}>
              Сбросить
            </button>
            <button className="btn primary" type="submit" onClick={handleApplyFilters} disabled={loading}>
              Применить
            </button>
          </div>
        </div>
      </section>

      {error && (
        <div className="card error-banner" data-animate="fade-up">
          {error}
        </div>
      )}

      <section className="summary-grid" data-animate="fade-up">
        {loading && dataset.rows.length === 0
          ? Array.from({ length: 4 }).map((_, index) => (
              <div className="summary-item" key={`summary-skeleton-${index}`}>
                <Skeleton height={12} width="60%" />
                <Skeleton height={20} width="80%" />
              </div>
            ))
          : summaryCards.map((card) => (
              <div className="summary-item" key={card.label}>
                <span className="summary-label">{card.label}</span>
                <span className="summary-value">{card.value}</span>
              </div>
            ))}
      </section>

      {currencyRows.length > 0 && (
        <section className="card currency-card" data-animate="fade-up">
          <h2 className="card-title">Разбивка по валютам</h2>
          <div className="table-wrap compact table-hover">
            <table className="table">
              <thead>
                <tr>
                  <th>Валюта</th>
                  <th>Сумма</th>
                </tr>
              </thead>
              <tbody>
                {currencyRows.map((row) => (
                  <tr key={row.currency}>
                    <td>{row.currency}</td>
                    <td>{row.value}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <section className="card table-card" data-animate="fade-up">
        <div className="detail-column-header">
          <h2>Детализация сделок</h2>
          {loading && <span className="status">Загружаем данные...</span>}
        </div>
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Номер</th>
                <th>Компания</th>
                <th>Название</th>
                <th>Стадия</th>
                <th>Статус</th>
                <th>Сумма</th>
                <th>План</th>
                <th>Факт</th>
                <th>Ответственный</th>
                <th>сточник</th>
                <th>Категория</th>
                <th>След. действие</th>
                <th>След. отчёт</th>
              </tr>
          </thead>
          <tbody>
              {loading ? (
                <tr>
                  <td colSpan={13} className="table-placeholder">
                    <SkeletonTable rows={6} columns={13} />
                  </td>
                </tr>
              ) : dataset.rows.length === 0 ? (
                <tr>
                  <td colSpan={13} className="table-placeholder">
                    Сделки по заданным фильтрам не найдены.
                  </td>
                </tr>
              ) : (
                dataset.rows.map((row) => (
                  <tr key={row.id}>
                    <td>{row.identifier}</td>
                    <td>{row.company}</td>
                    <td>{row.title}</td>
                    <td>{row.stage}</td>
                    <td>{STATUS_LABELS[row.status] || row.status || "-"}</td>
                    <td>{formatMoney(row.amount, row.currency)}</td>
                    <td>{formatMoney(row.budget_plan, row.currency)}</td>
                    <td>{formatMoney(row.budget_fact, row.currency)}</td>
                    <td>{row.responsible}</td>
                    <td>{row.source_display || "-"}</td>
                    <td>{row.category_display || "-"}</td>
                    <td>{formatDate(row.next_action_date)}</td>
                    <td>{formatDate(row.next_report_due)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  )
}
