import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import Modal from "../components/Modal.jsx";
import QuickHelp from "../components/QuickHelp.jsx";
import { SkeletonTable } from "../components/Skeleton.jsx";
import {
  Companies,
  Deals,
  Reference,
  STATUS_LABELS,
  Users,
} from "../api/client";

const STATUS_OPTIONS = [
  { value: "", label: "Все статусы" },
  { value: "open", label: STATUS_LABELS.open || "Открыта" },
  { value: "in_progress", label: STATUS_LABELS.in_progress || "В работе" },
  { value: "closed_won", label: STATUS_LABELS.closed_won || "Закрыта успешно" },
  {
    value: "closed_lost",
    label: STATUS_LABELS.closed_lost || "Закрыта неуспешно",
  },
  { value: "canceled", label: STATUS_LABELS.canceled || "Отменена" },
];

const SOURCE_LABELS = {
  direct: "Прямая продажа",
  tender: "Тендер",
  kp: "Коммерческое предложение",
  request: "Заявка",
};

const SOURCE_OPTIONS = [
  { value: "", label: "Все источники" },
  ...Object.entries(SOURCE_LABELS).map(([value, label]) => ({
    value,
    label,
  })),
];

const PRIORITY_OPTIONS = [
  { value: "", label: "Все категории" },
  { value: "true", label: "Стратегические" },
  { value: "false", label: "Обычные" },
];

const CURRENCY_OPTIONS = [
  { value: "KZT", label: "KZT" },
  { value: "RUB", label: "RUB" },
  { value: "USD", label: "USD" },
  { value: "CNY", label: "CNY" },
];

const CATEGORY_LABELS_LEGACY = {
  green: "Зелёный",
  yellow: "Жёлтый",
  red: "Красный",
};

const CATEGORY_LABELS = {
  green: "Зеленая",
  yellow: "Желтая",
  red: "Красная",
};

const CATEGORY_PILLS = {
  green: "pill pill-green",
  yellow: "pill pill-warning",
  red: "pill pill-danger",
};

const CATEGORY_OPTIONS = Object.entries(CATEGORY_LABELS).map(([value, label]) => ({ value, label }));

const STATUS_FORM_OPTIONS = Object.entries(STATUS_LABELS).map(
  ([value, label]) => ({
    value,
    label,
  })
);

const INITIAL_FILTERS = {
  ordering: "-created_at",
  stage: "",
  status: "",
  responsible: "",
  company: "",
  source: "",
  priority: "",
  type_of_work: "",
  category: "",
  summary: "",
  created_at_after: "",
  created_at_before: "",
  search: "",
};

const EMPTY_DEAL = {
  title: "",
  company: "",
  type_of_work: "",
  stage: "",
  amount: "",
  currency: "KZT",
  status: "open",
  source: "direct",
  responsible: "",
  priority_strategic: false,
  summary: "",
  category: "green",
  next_action_date: "",
};

const FORM_IDS = {
  create: "deal-create-form",
  edit: "deal-edit-form",
  filter: "deal-filter-form",
};

const REFERENCE_PAGE_SIZE = 25;

function formatAmount(amount, currency) {
  if (amount === null || amount === undefined) return "—";
  const numeric = Number(amount);
  if (Number.isNaN(numeric)) return "—";

  const abs = Math.abs(numeric);
  let display = numeric.toLocaleString("ru-RU");

  if (abs >= 1_000_000) {
    display = `${(numeric / 1_000_000).toFixed(2)}M`;
  } else if (abs >= 1_000) {
    display = `${(numeric / 1_000).toFixed(1)}K`;
  }

  return `${display} ${currency || ""}`.trim();
}

function formatDate(value) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleDateString("ru-RU");
}

function userFullName(user) {
  if (!user) return "";
  const full = `${user.last_name || ""} ${user.first_name || ""}`.trim();
  return full || user.username || "";
}

function mapDealToForm(deal) {
  return {
    id: deal.id,
    title: deal.title || "",
    company: deal.company?.id ? String(deal.company.id) : "",
    type_of_work: deal.type_of_work?.id ? String(deal.type_of_work.id) : "",
    stage: deal.stage?.id ? String(deal.stage.id) : "",
    amount:
      deal.amount === null || deal.amount === undefined
        ? ""
        : String(deal.amount),
    currency: deal.currency || "KZT",
    status: deal.status || "open",
    source: deal.source || "direct",
    responsible: deal.responsible?.id ? String(deal.responsible.id) : "",
    priority_strategic: Boolean(deal.priority_strategic),
    summary: deal.summary || "",
    category: deal.category || "green",
    next_action_date: deal.next_action_date || "",
  };
}

function normalizeDealPayload(values) {
  const payload = {
    title: values.title.trim(),
    status: values.status || "open",
    source: values.source || "direct",
    currency: values.currency || "KZT",
    priority_strategic: Boolean(values.priority_stratgic),
    next_action_date: values.next_action_date || null,
  }

  if (values.company) {
    payload.company = Number(values.company);
  }
  if (values.stage) {
    payload.stage = Number(values.stage);
  }
  if (values.responsible) {
    payload.responsible = Number(values.responsible);
  }

  if (values.amount !== "") {
    const normalized = Number(
      String(values.amount).replace(/\s+/g, "").replace(",", ".")
    );
    if (!Number.isNaN(normalized)) {
      payload.amount = normalized;
    }
  }

  if (values.type_of_work) {
    payload.type_of_work = Number(values.type_of_work);
  }

  if (typeof values.summary === "string") {
    payload.summary = values.summary.trim();
  }

  if (values.category) {
    payload.category = values.category;
  }
  return payload;
}


function validateDealForm(values) {
  if (!values.title || !values.title.trim()) {
    return "Укажите название сделки.";
  }
  if (!values.company) {
    return "Выберите заказчика.";
  }
  if (!values.stage) {
    return "Выберите стадию сделки.";
  }
  return "";
}

function parseApiError(error, fallback) {
  if (!error) return fallback;
  if (typeof error === "string") return error;

  if (error.detail) {
    return error.detail;
  }

  if (error.message) {
    const message = error.message;
    const jsonStart = message.indexOf("{");
    if (jsonStart !== -1) {
      try {
        const parsed = JSON.parse(message.slice(jsonStart));
        if (typeof parsed === "string") {
          return parsed;
        }
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed[0];
        }
        const firstKey = Object.keys(parsed)[0];
        if (firstKey) {
          const value = parsed[firstKey];
          if (Array.isArray(value) && value.length > 0) {
            return value[0];
          }
          if (typeof value === "string") {
            return value;
          }
        }
      } catch (_err) {
        // ignore JSON parse errors
      }
    }
    return message;
  }

  return fallback;
}

function LookupSelect({
  label,
  value,
  onChange,
  options,
  searchValue,
  onSearchChange,
  onLoadMore,
  hasMore,
  loading,
  placeholder,
  required = false,
  renderOption = (option) => option.name ?? option.title ?? option.identifier,
}) {
  return (
    <label>
      {label}
      <div className="lookup-control">
        <input
          className="input"
          value={searchValue}
          onChange={(event) => onSearchChange(event.target.value)}
          placeholder="Поиск..."
        />
        {loading && <span className="status muted">Ищем…</span>}
      </div>
      <select
        className="select"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        required={required}
      >
        <option value="">{placeholder}</option>
        {options.map((option) => (
          <option key={option.id} value={option.id}>
            {renderOption(option)}
          </option>
        ))}
      </select>
      {hasMore && (
        <button
          className="btn link"
          type="button"
          onClick={onLoadMore}
          disabled={loading}
        >
          Показать ещё
        </button>
      )}
    </label>
  );
}

function DealForm({
  formId,
  deal,
  onChange,
  onSubmit,
  companyLookup,
  companySearch,
  onCompanySearch,
  onCompanyLoadMore,
  companyHasMore,
  companyLoading,
  userLookup,
  userSearch,
  onUserSearch,
  onUserLoadMore,
  userHasMore,
  userLoading,
  typeOfWorkOptions,
  stageOptions,
  error,
}) {
  if (!deal) return null;

  const setField = (field, value) => {
    onChange((prev) => ({
      ...prev,
      [field]: value,
    }));
  };

  const handleInputChange = (field) => (event) => setField(field, event.target.value);

  return (
    <form id={formId} className="detail-form" onSubmit={onSubmit}>
      {error && <div className="error-banner">{error}</div>}
      <QuickHelp
        title="Подсказка по сделке"
        items={[
          "Обязательные поля: название, заказчик и стадия.",
          "Категория и краткое описание помогают фильтровать реестр.",
          "Следующее действие удобно использовать как контрольный срок.",
        ]}
      />

      <label>
        Название сделки *
        <input
          className="input"
          value={deal.title}
          onChange={handleInputChange("title")}
          placeholder="Введите название"
          required
        />
      </label>

      <LookupSelect
        label="Заказчик *"
        value={deal.company}
        onChange={(value) => setField("company", value)}
        options={companyLookup}
        searchValue={companySearch}
        onSearchChange={onCompanySearch}
        onLoadMore={onCompanyLoadMore}
        hasMore={companyHasMore}
        loading={companyLoading}
        placeholder="Выберите компанию"
        required
        renderOption={(option) => option.name}
      />

      <div className="form-row">
        <label>
          Стадия *
          <select
            className="select"
            value={deal.stage}
            onChange={handleInputChange("stage")}
            required
          >
            <option value="">Выберите стадию</option>
            {stageOptions.map((stage) => (
              <option key={stage.id} value={stage.id}>
                {stage.name}
              </option>
            ))}
          </select>
        </label>

        <LookupSelect
          label="Ответственный"
          value={deal.responsible}
          onChange={(value) => setField("responsible", value)}
          options={userLookup}
          searchValue={userSearch}
          onSearchChange={onUserSearch}
          onLoadMore={onUserLoadMore}
          hasMore={userHasMore}
          loading={userLoading}
          placeholder="Назначить автоматически"
          renderOption={(option) => userFullName(option)}
        />
      </div>

      <div className="form-row">
        <label>
          Тип работ *
          <select
            className="select"
            value={deal.type_of_work}
            onChange={handleInputChange("type_of_work")}
            required
          >
            <option value="">Выберите тип работ</option>
            {typeOfWorkOptions.map((type) => (
              <option key={type.id} value={type.id}>
                {type.code ? `${type.code} — ${type.title}` : type.title}
              </option>
            ))}
          </select>
        </label>

        <label>
          Категория
          <select
            className="select"
            value={deal.category}
            onChange={handleInputChange("category")}
          >
            {CATEGORY_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
      </div>

      <label>
        Краткая информация
        <textarea
          className="textarea"
          rows={3}
          value={deal.summary}
          onChange={handleInputChange("summary")}
          placeholder="Ключевые детали для команды продаж"
        />
      </label>

      <div className="form-row">
        <label>
          Сумма
          <input
            className="input"
            type="number"
            step="0.01"
            min="0"
            value={deal.amount}
            onChange={handleInputChange("amount")}
            placeholder="0.00"
          />
        </label>

        <label>
          Валюта
          <select
            className="select"
            value={deal.currency}
            onChange={handleInputChange("currency")}
          >
            {CURRENCY_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="form-row">
        <label>
          Статус
          <select
            className="select"
            value={deal.status}
            onChange={handleInputChange("status")}
          >
            {STATUS_FORM_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>

        <label>
          Источник
          <select
            className="select"
            value={deal.source}
            onChange={handleInputChange("source")}
          >
            {SOURCE_OPTIONS.slice(1).map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
      </div>

      <label>
        Следующее действие до
        <input
          className="input"
          type="date"
          value={deal.next_action_date}
          onChange={handleInputChange("next_action_date")}
        />
      </label>

      <label className="checkbox-field">
        <input
          type="checkbox"
          checked={deal.priority_strategic}
          onChange={(event) => setField("priority_strategic", event.target.checked)}
        />
        Стратегическая сделка
      </label>
    </form>
  );
}


function FilterForm({
  formId,
  values,
  onChange,
  onSubmit,
  stageOptions,
  companyOptions,
  userOptions,
  typeOfWorkOptions,
}) {
  const isActive = (value) => value !== "" && value !== null && value !== undefined;
  const setField = (field, value) => {
    onChange((prev) => ({
      ...prev,
      [field]: value,
    }));
  };

  return (
    <form id={formId} className="detail-form" onSubmit={onSubmit}>
      <QuickHelp
        title="Подсказка по фильтрам"
        items={[
          "Поиск по описанию ищет в краткой информации сделки.",
          "Период «создана после/до» фильтрует по дате создания.",
          "Комбинируйте фильтры и экспортируйте текущий вид.",
        ]}
      />
      <div className="filters-grid">
        <label className={`filter-field${isActive(values.status) ? " is-active" : ""}`}>
          Статус
          <select
            className="select"
            value={values.status}
            onChange={(event) => setField("status", event.target.value)}
          >
            {STATUS_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>

        <label className={`filter-field${isActive(values.stage) ? " is-active" : ""}`}>
          Стадия
          <select
            className="select"
            value={values.stage}
            onChange={(event) => setField("stage", event.target.value)}
          >
            <option value="">Все стадии</option>
            {stageOptions.map((stage) => (
              <option key={stage.id} value={stage.id}>
                {stage.name}
              </option>
            ))}
          </select>
        </label>

        <label className={`filter-field${isActive(values.responsible) ? " is-active" : ""}`}>
          Ответственный
          <select
            className="select"
            value={values.responsible}
            onChange={(event) => setField("responsible", event.target.value)}
          >
            <option value="">Все сотрудники</option>
            {userOptions.map((user) => (
              <option key={user.id} value={user.id}>
                {userFullName(user)}
              </option>
            ))}
          </select>
        </label>

        <label className={`filter-field${isActive(values.company) ? " is-active" : ""}`}>
          Компания
          <select
            className="select"
            value={values.company}
            onChange={(event) => setField("company", event.target.value)}
          >
            <option value="">Все компании</option>
            {companyOptions.map((company) => (
              <option key={company.id} value={company.id}>
                {company.name}
              </option>
            ))}
          </select>
        </label>

        <label className={`filter-field${isActive(values.type_of_work) ? " is-active" : ""}`}>
          Тип работ
          <select
            className="select"
            value={values.type_of_work}
            onChange={(event) => setField("type_of_work", event.target.value)}
          >
            <option value="">Все типы</option>
            {typeOfWorkOptions.map((type) => (
              <option key={type.id} value={type.id}>
                {type.code ? `${type.code} — ${type.title}` : type.title}
              </option>
            ))}
          </select>
        </label>

        <label className={`filter-field${isActive(values.category) ? " is-active" : ""}`}>
          Категория
          <select
            className="select"
            value={values.category}
            onChange={(event) => setField("category", event.target.value)}
          >
            <option value="">Все категории</option>
            {CATEGORY_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>

        <label className={`filter-field${isActive(values.source) ? " is-active" : ""}`}>
          Источник
          <select
            className="select"
            value={values.source}
            onChange={(event) => setField("source", event.target.value)}
          >
            {SOURCE_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>

        <label className={`filter-field${isActive(values.priority) ? " is-active" : ""}`}>
          Приоритет
          <select
            className="select"
            value={values.priority}
            onChange={(event) => setField("priority", event.target.value)}
          >
            {PRIORITY_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>

        <label className={`filter-field${values.summary?.trim() ? " is-active" : ""}`}>
          Краткая информация
          <input
            className="input"
            value={values.summary}
            onChange={(event) => setField("summary", event.target.value)}
            placeholder="Поиск по описанию"
          />
        </label>

        <label className={`filter-field${isActive(values.created_at_after) ? " is-active" : ""}`}>
          Создана после
          <input
            className="input"
            type="date"
            value={values.created_at_after}
            onChange={(event) => setField("created_at_after", event.target.value)}
          />
        </label>

        <label className={`filter-field${isActive(values.created_at_before) ? " is-active" : ""}`}>
          Создана до
          <input
            className="input"
            type="date"
            value={values.created_at_before}
            onChange={(event) => setField("created_at_before", event.target.value)}
          />
        </label>
      </div>
    </form>
  );
}
export default function DealsList() {
  const [filters, setFilters] = useState({ ...INITIAL_FILTERS });
  const [draftFilters, setDraftFilters] = useState({ ...INITIAL_FILTERS });

  const [rows, setRows] = useState([]);
  const [total, setTotal] = useState();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [stages, setStages] = useState([]);
  const [typeOfWorkOptions, setTypeOfWorkOptions] = useState([]);
  const stageTabs = useMemo(() => [
    { value: "", label: "Все" },
    ...stages.map((stage) => ({ value: String(stage.id), label: stage.name })),
  ], [stages]);
  const activeStage = filters.stage || "";

  const [companyOptions, setCompanyOptions] = useState([]);
  const [companySearch, setCompanySearch] = useState("");
  const [companyTotal, setCompanyTotal] = useState();

  const [userOptions, setUserOptions] = useState([]);
  const [userSearch, setUserSearch] = useState("");
  const [userTotal, setUserTotal] = useState();

  const [companyLoading, setCompanyLoading] = useState(false);
  const [userLoading, setUserLoading] = useState(false);

  const companyOptionsLengthRef = useRef(0);
  const userOptionsLengthRef = useRef(0);

  useEffect(() => {
    companyOptionsLengthRef.current = companyOptions.length;
  }, [companyOptions.length]);

  useEffect(() => {
    userOptionsLengthRef.current = userOptions.length;
  }, [userOptions.length]);

  const [newDeal, setNewDeal] = useState({ ...EMPTY_DEAL });
  const [editDeal, setEditDeal] = useState(null);

  const [creating, setCreating] = useState(false);
  const [savingEdit, setSavingEdit] = useState(false);
  const [createError, setCreateError] = useState("");
  const [editError, setEditError] = useState("");

  const [createOpen, setCreateOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [filterOpen, setFilterOpen] = useState(false);

  const [exporting, setExporting] = useState(false);
  const [deletingId, setDeletingId] = useState(null);
  const [pendingDelete, setPendingDelete] = useState(null);
  const [deleteConfirm, setDeleteConfirm] = useState("");

  useEffect(() => {
    Reference.stages()
      .then((list) => setStages(list))
      .catch((err) => console.warn("Не удалось загрузить стадии", err));
  }, []);

  useEffect(() => {
    Reference.typesOfWork()
      .then((list) => setTypeOfWorkOptions(list))
      .catch((err) => console.warn("Не удалось загрузить типы работ", err));
  }, []);

  useEffect(() => {
    loadCompanies({ search: "" });
    loadUsers({ search: "" });
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      loadCompanies({ search: companySearch });
    }, 300);
    return () => clearTimeout(timer);
  }, [companySearch]);

  useEffect(() => {
    const timer = setTimeout(() => {
      loadUsers({ search: userSearch });
    }, 300);
    return () => clearTimeout(timer);
  }, [userSearch]);

  const handleStageTabChange = useCallback((value) => {
    setFilters((prev) => ({
      ...prev,
      stage: value,
    }));
    setDraftFilters((prev) => ({
      ...prev,
      stage: value,
    }));
  }, []);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError("");

    async function loadDeals() {
      try {
        const list = await Deals.list(filters);
        if (!cancelled) {
          setRows(list.rows || []);
          setTotal(
            typeof list.count === "number"
              ? list.count
              : Array.isArray(list.rows)
              ? list.rows.length
              : undefined
          );
        }
      } catch (err) {
        console.error(err);
        if (!cancelled) {
          setError("Не удалось загрузить сделки.");
          setRows([]);
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    loadDeals();
    return () => {
      cancelled = true;
    };
  }, [filters]);

  const loadCompanies = useCallback(
    async ({ search = "", append = false } = {}) => {
      setCompanyLoading(true);
      try {
        const params = {
          ordering: "name",
          limit: REFERENCE_PAGE_SIZE,
        };
        if (search) {
          params.search = search;
        }
        if (append) {
          params.offset = companyOptionsLengthRef.current;
        }
        const { rows, count } = await Companies.list(params);
        setCompanyOptions((prev) => (append ? [...prev, ...rows] : rows));
        if (typeof count === "number") {
          setCompanyTotal(count);
        } else if (!append) {
          setCompanyTotal(rows.length);
        }
      } catch (err) {
        console.warn("Ошибка загрузки контактов!!!!", err);
      } finally {
        setCompanyLoading(false);
      }
    },
    []
  );

  const loadUsers = useCallback(
    async ({ search = "", append = false } = {}) => {
      setUserLoading(true);
      try {
        const params = {
          limit: REFERENCE_PAGE_SIZE,
          ordering: "username",
        };
        if (search) {
          params.search = search;
        }
        if (append) {
          params.offset = userOptionsLengthRef.current;
        }
        const { rows, count } = await Users.list(params);
        setUserOptions((prev) => (append ? [...prev, ...rows] : rows));
        if (typeof count === "number") {
          setUserTotal(count);
        } else if (!append) {
          setUserTotal(rows.length);
        }
      } catch (err) {
        console.warn("Ошибка загрузки пользователей!!!!!", err);
      } finally {
        setUserLoading(false);
      }
    },
    []
  );

  const companyHasMore =
    typeof companyTotal === "number"
      ? companyOptions.length < companyTotal
      : false;

  const userHasMore =
    typeof userTotal === "number" ? userOptions.length < userTotal : false;

  const filtersActive = useMemo(
    () =>
      Object.entries(filters).some(
        ([key, value]) =>
          !["ordering", "search"].includes(key) && value && value !== ""
      ),
    [filters]
  );

  const statusSummary = useMemo(() => {
    const base = {
      open: 0,
      in_progress: 0,
      closed_won: 0,
      closed_lost: 0,
      canceled: 0,
    };
    rows.forEach((deal) => {
      if (
        deal.status &&
        Object.prototype.hasOwnProperty.call(base, deal.status)
      ) {
        base[deal.status] += 1;
      }
    });
    return base;
  }, [rows]);

  const strategicCount = useMemo(
    () => rows.filter((deal) => deal.priority_strategic).length,
    [rows]
  );

  const overdueCount = useMemo(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    return rows.filter((deal) => {
      if (!deal.next_action_date) {
        return false;
      }
      const nextDate = new Date(deal.next_action_date);
      if (Number.isNaN(nextDate.getTime())) {
        return false;
      }
      return (
        nextDate < today && ["open", "in_progress"].includes(deal.status || "")
      );
    }).length;
  }, [rows]);

  const stageShortcuts = useMemo(
    () => [
      { label: "Все сделки", value: "" },
      ...stages.map((stage) => ({
        label: stage.name,
        value: String(stage.id),
      })),
    ],
    [stages]
  );

  const statCards = useMemo(
    () => [
      {
        label: "В таблице",
        icon: "📋",
        value: loading ? "…" : rows.length,
      },
      {
        label: "Стратегические",
        icon: "⭐",
        value: strategicCount,
      },
      {
        label: "Просрочен шаг",
        icon: "⏰",
        value: overdueCount,
        tone: overdueCount > 0 ? "danger" : "",
      },
      {
        label: "Успешно закрыто",
        icon: "🏆",
        value: statusSummary.closed_won,
      },
    ],
    [loading, rows.length, strategicCount, overdueCount, statusSummary]
  );

  function handleSearchChange(event) {
    const { value } = event.target;
    setFilters((prev) => ({
      ...prev,
      search: value,
    }));
  }

  function handleStageShortcut(value) {
    setFilters((prev) => ({
      ...prev,
      stage: value,
    }));
  }

  function resetFilters() {
    setFilters((prev) => ({
      ...INITIAL_FILTERS,
      search: prev.search,
    }));
  }

  function toggleOrdering(field) {
    setFilters((prev) => {
      const current = prev.ordering;
      if (current === field) {
        return { ...prev, ordering: `-${field}` };
      }
      if (current === `-${field}`) {
        return { ...prev, ordering: "" };
      }
      return { ...prev, ordering: field };
   });
  }

  function renderSortIndicator(field) {
    if (filters.ordering === field) return " ↑";
    if (filters.ordering === `-${field}`) return " ↓";
    return "";
  }

  function ensureReferenceOption(option, setter) {
    if (!option?.id) return;
    setter((prev) => {
      if (prev.some((item) => item.id === option.id)) {
        return prev;
      }
      return [...prev, option];
    });
  }

  function openCreateModal() {
    setCreateError("");
    setNewDeal({ ...EMPTY_DEAL });
    setCreateOpen(true);
  }

  function closeCreateModal() {
    setCreateOpen(false);
    setCreateError("");
  }

  function openEditModal(deal) {
    setEditError("");
    setEditDeal(mapDealToForm(deal));
    ensureReferenceOption(deal.company, setCompanyOptions);
    ensureReferenceOption(deal.responsible, setUserOptions);
    setEditOpen(true);
  }

  function closeEditModal() {
    setEditOpen(false);
    setEditDeal(null);
    setEditError("");
  }

  function openFilterModal() {
    setDraftFilters(filters);
    setFilterOpen(true);
  }

  function closeFilterModal() {
    setFilterOpen(false);
    setDraftFilters(filters);
  }

  async function handleCreateSubmit(event) {
    event.preventDefault();
    setCreateError("");
    setError("");

    const validationError = validateDealForm(newDeal);
    if (validationError) {
      setCreateError(validationError);
      return;
    }

    setCreating(true);
    try {
      const payload = normalizeDealPayload(newDeal);
      await Deals.create(payload);
      closeCreateModal();
      setFilters((prev) => ({ ...prev }));
    } catch (err) {
      console.error(err);
      setCreateError(parseApiError(err, "Не удалось создать сделку."));
    } finally {
      setCreating(false);
    }
  }

  async function handleEditSubmit(event) {
    event.preventDefault();
    if (!editDeal) {
      return;
    }
    setEditError("");
    setError("");

    const validationError = validateDealForm(editDeal);
    if (validationError) {
      setEditError(validationError);
      return;
    }

    setSavingEdit(true);
    try {
      const payload = normalizeDealPayload(editDeal);
      await Deals.update(editDeal.id, payload);
      closeEditModal();
      setFilters((prev) => ({ ...prev }));
    } catch (err) {
      console.error(err);
      setEditError(parseApiError(err, "Не удалось обновить сделку."));
    } finally {
      setSavingEdit(false);
    }
  }

  function handleDeleteRequest(deal) {
    setDeleteConfirm("");
    setPendingDelete(deal);
  }

  async function handleDeleteConfirm() {
    if (!pendingDelete) return;
    if (deleteConfirm.trim().toLowerCase() !== "удалить") {
      setError("Введите слово «Удалить», чтобы подтвердить действие.");
      return;
    }
    setError("");
    setDeletingId(pendingDelete.id);
    try {
      await Deals.remove(pendingDelete.id);
      if (editDeal?.id === pendingDelete.id) {
        closeEditModal();
      }
      setPendingDelete(null);
      setFilters((prev) => ({ ...prev }));
    } catch (err) {
      console.error(err);
      setError(parseApiError(err, "Не удалось удалить сделку."));
    } finally {
      setDeletingId(null);
    }
  }

  async function handleExport() {
    setExporting(true);
    try {
      const blob = await Deals.export(filters);
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `deals_${new Date().toISOString().slice(0, 10)}.xlsx`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    } catch (err) {
      console.error(err);
      setError(parseApiError(err, "Не удалось выгрузить реестр сделок."));
    } finally {
      setExporting(false);
    }
  }

  function handleApplyFilters(event) {
    event.preventDefault();
    setFilters((prev) => ({
      ...draftFilters,
      search: prev.search,
    }));
    setFilterOpen(false);
  }

  function handleResetDraftFilters() {
    setDraftFilters((prev) => ({
      ...INITIAL_FILTERS,
      search: prev.search,
    }));
  }

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h1 className="page-title">Реестр сделок</h1>
          <p className="page-subtitle">
            Управляйте воронкой: создавайте сделки, обновляйте статусы и
            фиксируйте следующий шаг.
          </p>
        </div>
        <div className="page-actions">
          <div className="search-field">
            <span className="icon" aria-hidden="true">
              🔍
            </span>
            <input
              className="input"
              type="search"
              value={filters.search}
              onChange={handleSearchChange}
              placeholder="Поиск по шифру, названию, компании"
            />
          </div>
          <button className="btn" type="button" onClick={openFilterModal}>
            Фильтры
          </button>
          {filtersActive && (
            <button className="btn link" type="button" onClick={resetFilters}>
              Сбросить фильтры
            </button>
          )}
          <button
            className="btn"
            type="button"
            onClick={() => setFilters((prev) => ({ ...prev }))}
            disabled={loading}
          >
            Обновить
          </button>
          <button
            className="btn primary"
            type="button"
           onClick={openCreateModal}

          >
            Новая сделка
          </button>
          <button
            className="btn"
            type="button"
            onClick={handleExport}
            disabled={exporting}
          >
            {exporting ? "Выгружаем…" : "Экспорт XLSX"}
          </button>
        </div>
      </div>

      <div className="stat-row">
        {statCards.map((card) => (
          <div
            key={card.label}
            className={`stat-card${card.tone ? ` stat-card--${card.tone}` : ""}`}
          >
            <div className="stat-icon" aria-hidden="true">
              {card.icon}
            </div>
            <div className="stat-label">{card.label}</div>
            <div className="stat-value">{card.value}</div>
          </div>
        ))}
      </div>

      {stageTabs.length > 0 && (
        <div className="stage-tabs">
          {stageTabs.map((tab) => (
            <button
              key={tab.value}
              className={`stage-chip${activeStage === tab.value ? " stage-chip--active" : ""}`}
              type="button"
              onClick={() => handleStageTabChange(tab.value)}
            >
              {tab.label}
            </button>
          ))}
        </div>
      )}

      <div className="card table-card">
        <div className="table-meta">
          <span>
            На странице: {loading ? "…" : rows.length}
            {typeof total === "number" ? ` из ${total}` : ""}
          </span>
          <button
            className="btn link"
            type="button"
            onClick={() => setFilters((prev) => ({ ...prev }))}
            disabled={loading}
          >
            Обновить
          </button>
        </div>

        <div className="table-wrap compact">
          <table className="table table-hover">
            <colgroup>
              <col className="col-id" />
              <col className="col-title" />
              <col className="col-category" />
              <col className="col-source" />
              <col className="col-type" />
              <col className="col-company" />
              <col className="col-amount" />
              <col className="col-amount" />
              <col className="col-amount" />
              <col className="col-status" />
              <col className="col-stage" />
              <col className="col-date" />
              <col className="col-date" />
              <col className="col-task" />
              <col className="col-actions" />
            </colgroup>
            <thead>
              <tr>
                <th
                  className="sticky-1 clickable"
                  onClick={() => toggleOrdering("identifier")}
                >
                  Шифр{renderSortIndicator("identifier")}
                </th>
                <th
                  className="sticky-2 clickable"
                  onClick={() => toggleOrdering("title")}
                >
                  Название{renderSortIndicator("title")}
                </th>
                <th>Категория</th>
                <th
                  className="clickable"
                  onClick={() => toggleOrdering("source")}
                >
                  Тип продажи{renderSortIndicator("source")}
                </th>
                <th
                  className="clickable"
                  onClick={() => toggleOrdering("type_of_work__title")}
                >
                  Тип работ{renderSortIndicator("type_of_work__title")}
                </th>
                <th
                  className="clickable"
                  onClick={() => toggleOrdering("company__name")}
                >
                  Компания{renderSortIndicator("company__name")}
                </th>
                <th
                  className="clickable"
                  onClick={() => toggleOrdering("amount")}
                >
                  Сумма{renderSortIndicator("amount")}
                </th>
                <th
                  className="clickable"
                  onClick={() => toggleOrdering("budget_plan")}
                >
                  План{renderSortIndicator("budget_plan")}
                </th>
                <th
                  className="clickable"
                  onClick={() => toggleOrdering("budget_fact")}
                >
                  Факт{renderSortIndicator("budget_fact")}
                </th>
                <th>Статус</th>
                <th
                  className="clickable"
                  onClick={() => toggleOrdering("stage__order")}
                >
                  Стадия{renderSortIndicator("stage__order")}
                </th>
                <th
                  className="clickable"
                  onClick={() => toggleOrdering("next_action_date")}
                >
                  Следующий шаг{renderSortIndicator("next_action_date")}
                </th>
                <th
                  className="clickable"
                  onClick={() => toggleOrdering("next_report_due")}
                >
                  Следующий отчёт{renderSortIndicator("next_report_due")}
                </th>
                <th>Задача</th>
                <th>Действия</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={15} className="table-placeholder">
                    <SkeletonTable rows={8} columns={15} />
                  </td>
                </tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={15} className="table-placeholder">
                    Нет сделок по текущему фильтру.
                  </td>
                </tr>
              ) : (
                rows.map((row) => {
                  const categoryLabel = CATEGORY_LABELS[row.category] || "—";
                  const categoryClass = CATEGORY_PILLS[row.category] || "pill";
                  const sourceLabel = SOURCE_LABELS[row.source] || row.source || "—";
                  const summary = row.summary || "";
                  const truncatedSummary = summary && summary.length > 120 ? `${summary.slice(0, 117)}…` : summary;
                  const nextTaskTitle = row.next_task_title || "—";
                  return (
                    <tr key={row.id}>
                      <td className="sticky-1">
                        <Link to={`/deals/${row.id}`} className="link-accent">
                          {row.identifier || `#${row.id}`}
                        </Link>
                      </td>
                      <td className="sticky-2">
                        <div className="deal-title-cell">
                          <span>{row.title}</span>
                          {row.priority_strategic && (
                            <span className="pill pill-green">Стратегия</span>
                          )}
                        </div>
                        {truncatedSummary && (
                          <p className="deal-summary">{truncatedSummary}</p>
                        )}
                      </td>
                      <td>
                        {row.category ? (
                          <span className={categoryClass}>{categoryLabel}</span>
                        ) : (
                          "—"
                        )}
                      </td>
                      <td>{sourceLabel}</td>
                      <td>{row.type_of_work?.title || "—"}</td>
                      <td>{row.company?.name || "—"}</td>
                      <td>{formatAmount(row.amount, row.currency)}</td>
                      <td>{formatAmount(row.budget_plan, row.currency)}</td>
                      <td>{formatAmount(row.budget_fact, row.currency)}</td>
                      <td>{row.status_display || STATUS_LABELS[row.status] || "—"}</td>
                      <td>{row.stage?.name || "—"}</td>
                      <td>{formatDate(row.next_action_date)}</td>
                      <td>{formatDate(row.next_report_due)}</td>
                      <td>
                        {row.next_task_id ? (
                          <Link to={`/tasks?deal=${row.id}`} className="link">
                            {nextTaskTitle}
                          </Link>
                        ) : (
                          "—"
                        )}
                      </td>
                      <td>
                        <div className="table-actions">
                          <button
                            className="btn link"
                            type="button"
                            onClick={() => openEditModal(row)}
                          >
                            ✏️ Редактировать
                          </button>
                          <button
                            className="btn link danger"
                            type="button"
                            onClick={() => handleDeleteRequest(row)}
                            disabled={deletingId === row.id}
                          >
                            {deletingId === row.id ? "Удаляем…" : "🗑 Удалить"}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
      <Modal
        open={createOpen}
        onClose={closeCreateModal}
        title="Новая сделка"
        subtitle="Заполните обязательные поля, чтобы создать карточку сделки."
        size="lg"
        footer={
          <>
            <button className="btn" type="button" onClick={closeCreateModal}>
              Отмена
            </button>
            <button
              className="btn primary"
              type="submit"
              form={FORM_IDS.create}
              disabled={creating}
            >
              {creating ? "Сохраняем…" : "Создать"}
            </button>
          </>
        }
      >
        <DealForm
          formId={FORM_IDS.create}
          deal={newDeal}
          onChange={setNewDeal}
          onSubmit={handleCreateSubmit}
          companyLookup={companyOptions}
          companySearch={companySearch}
          onCompanySearch={setCompanySearch}
          onCompanyLoadMore={() =>
            loadCompanies({ search: companySearch, append: true })
          }
          companyHasMore={companyHasMore}
          companyLoading={companyLoading}
          typeOfWorkOptions={typeOfWorkOptions}
          userLookup={userOptions}
          userSearch={userSearch}
          onUserSearch={setUserSearch}
          onUserLoadMore={() => loadUsers({ search: userSearch, append: true })}
          userHasMore={userHasMore}
          userLoading={userLoading}
          stageOptions={stages}
          error={createError}
        />
      </Modal>

      <Modal
        open={editOpen}
        onClose={closeEditModal}
        title="Редактирование сделки"
        subtitle="Обновите данные и сохраните изменения."
        size="lg"
        footer={
          <>
            <button className="btn" type="button" onClick={closeEditModal}>
              Отмена
            </button>
            <button
              className="btn primary"
              type="submit"
              form={FORM_IDS.edit}
              disabled={savingEdit}
            >
              {savingEdit ? "Сохраняем…" : "Сохранить"}
            </button>
          </>
        }
      >
        <DealForm
          formId={FORM_IDS.edit}
          deal={editDeal}
          onChange={setEditDeal}
          onSubmit={handleEditSubmit}
          companyLookup={companyOptions}
          companySearch={companySearch}
          onCompanySearch={setCompanySearch}
          onCompanyLoadMore={() =>
            loadCompanies({ search: companySearch, append: true })
          }
          companyHasMore={companyHasMore}
          companyLoading={companyLoading}
          typeOfWorkOptions={typeOfWorkOptions}
          userLookup={userOptions}
          userSearch={userSearch}
          onUserSearch={setUserSearch}
          onUserLoadMore={() => loadUsers({ search: userSearch, append: true })}
          userHasMore={userHasMore}
          userLoading={userLoading}
          stageOptions={stages}
          error={editError}
        />
      </Modal>

      <Modal
        open={filterOpen}
        onClose={closeFilterModal}
        title="Расширенные фильтры"
        subtitle="Используйте комбинацию параметров, чтобы сузить список сделок. Поле поиска остаётся доступным в верхней панели."
        size="lg"
        footer={
          <>
            <button className="btn" type="button" onClick={closeFilterModal}>
              Отмена
            </button>
            <button
              className="btn"
              type="button"
              onClick={handleResetDraftFilters}
            >
              Сбросить
            </button>
            <button
              className="btn primary"
              type="submit"
              form={FORM_IDS.filter}
            >
              Применить
            </button>
          </>
        }
      >
        <FilterForm
          formId={FORM_IDS.filter}
          values={draftFilters}
          onChange={setDraftFilters}
          onSubmit={handleApplyFilters}
          stageOptions={stages}
          companyOptions={companyOptions}
          userOptions={userOptions}
          typeOfWorkOptions={typeOfWorkOptions}
        />
      </Modal>

      <Modal
        open={Boolean(pendingDelete)}
        onClose={() => (deletingId ? null : setPendingDelete(null))}
        title="Удалить сделку?"
        subtitle={
          pendingDelete
            ? `Вы действительно хотите удалить сделку «${pendingDelete.title}»? Это действие нельзя отменить.`
            : ""
        }
        footer={
          <>
            <button
              className="btn"
              type="button"
              onClick={() => setPendingDelete(null)}
              disabled={Boolean(deletingId)}
            >
              Отмена
            </button>
            <button
              className="btn danger"
              type="button"
              onClick={handleDeleteConfirm}
              disabled={Boolean(deletingId)}
            >
              Удалить
            </button>
          </>
        }
      >
        <div className="status">
          Введите слово <strong>«Удалить»</strong>, чтобы подтвердить действие.
        </div>
        <input
          className="input"
          value={deleteConfirm}
          onChange={(event) => setDeleteConfirm(event.target.value)}
          placeholder="Удалить"
        />
      </Modal>
    </div>
  );
}
