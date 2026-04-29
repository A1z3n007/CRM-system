import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import Modal from "../components/Modal.jsx";
import QuickHelp from "../components/QuickHelp.jsx";
import { SkeletonTable } from "../components/Skeleton.jsx";
import { Deals, Reference, Tasks, Me } from "../api/client";
import { useRoles } from "../hooks/useRoles";

function formatDate(value) {
  if (!value) return "-";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "-" : date.toLocaleDateString("ru-RU");
}

const INITIAL_FORM = {
  dealId: "",
  title: "",
  deadline: "",
  assigned_to: "",
};

const FORM_ID = "task-create-form";
const SELECT_PAGE_SIZE = 25;

function TaskForm({
  formId,
  values,
  onChange,
  onSubmit,
  userOptions,
  dealOptions,
  dealSearch,
  onDealSearch,
  onDealLoadMore,
  dealHasMore,
  dealLoading,
  error,
  saving,
}) {
  const handleChange = (field) => (event) => {
    onChange((prev) => ({
      ...prev,
      [field]: event.target.value,
    }));
  };

  return (
    <form id={formId} className="detail-form" onSubmit={onSubmit}>
      {error && <div className="error-banner">{error}</div>}
      <QuickHelp
        title="Подсказка по задаче"
        items={[
          "Сделка необязательна - можно создать внутреннюю задачу без привязки.",
          "После создания задача уходит на согласование PD/GD.",
          "Срок можно оставить пустым, тогда задача будет без дедлайна.",
          "Если исполнитель не выбран, ответственный назначится автоматически.",
        ]}
      />

      <label>
        Сделка (необязательно)
        <div className="lookup-control">
          <input
            className="input"
            value={dealSearch}
            onChange={(event) => onDealSearch(event.target.value)}
            placeholder="Поиск по коду или названию"
          />
          {dealLoading && <span className="status muted">Загрузка…</span>}
        </div>
        <select
          className="select"
          value={values.dealId}
          onChange={handleChange("dealId")}
        >
          <option value="">Без привязки</option>
          {dealOptions.map((deal) => (
            <option key={deal.value} value={deal.value}>
              {deal.label}
            </option>
          ))}
        </select>
        {dealHasMore && (
          <button
            className="btn link"
            type="button"
            onClick={onDealLoadMore}
            disabled={dealLoading}
          >
            Показать ещё сделки
          </button>
        )}
      </label>

      <label>
        Название задачи *
        <input
          className="input"
          value={values.title}
          onChange={handleChange("title")}
          placeholder="Например, оформить документы"
          required
        />
      </label>

      <div className="form-row">
        <label>
          Срок выполнения
          <input
            className="input"
            type="date"
            value={values.deadline}
            onChange={handleChange("deadline")}
          />
        </label>
        <label>
          Ответственный
          <select
            className="select"
            value={values.assigned_to}
            onChange={handleChange("assigned_to")}
          >
            <option value="">Ответственный по умолчанию</option>
            {userOptions.map((user) => {
              const displayName = user.first_name || user.last_name
                ? `${user.last_name || ""} ${user.first_name || ""}`.trim()
                : user.username;
              return (
                <option key={user.id} value={user.id}>
                  {displayName}
                </option>
              );
            })}
          </select>
        </label>
      </div>

      <button className="btn primary" type="submit" disabled={saving}>
        {saving ? "Сохраняем…" : "Создать задачу"}
      </button>
    </form>
  );
}

export default function TasksPage() {
  const { canManageTasks, isAdmin, isGd, isTaskApprover } = useRoles();
  // Try to initialize immediately from all possible storage keys
  const [currentUserId, setCurrentUserId] = useState(() => {
    const val = localStorage.getItem("user_id") || localStorage.getItem("id") || "";
    return val ? Number(val) : null;
  });
  const [filters, setFilters] = useState({
    status: "open",
    assigned_to: "",
    deal: "",
    deadline_from: "",
    deadline_to: "",
  });
  const [tasks, setTasks] = useState([]);
  const [stats, setStats] = useState([]);
  const [users, setUsers] = useState([]);
  const [assignableUsers, setAssignableUsers] = useState([]);
  const [dealLookup, setDealLookup] = useState([]);
  const [dealSearch, setDealSearch] = useState("");
  const [dealTotal, setDealTotal] = useState();
  const [dealLoading, setDealLoading] = useState(false);
  const dealLookupLengthRef = useRef(0);

  const loadDealLookup = useCallback(
    async ({ search = "", append = false } = {}) => {
      setDealLoading(true);
      try {
        const params = {
          ordering: "-created_at",
          limit: SELECT_PAGE_SIZE,
        };
        if (search) params.search = search;
        if (append) params.offset = dealLookupLengthRef.current;
        const { rows = [], count } = await Deals.list(params);
        const options = rows.map((deal) => {
          const parts = [deal.identifier || `#${deal.id}`, deal.title || ""];
          return { value: String(deal.id), label: parts.filter(Boolean).join(" — ") };
        });
        setDealLookup((prev) => (append ? [...prev, ...options] : options));
        setDealTotal(typeof count === "number" ? count : options.length);
      } catch (err) {
        console.error("Не удалось загрузить сделки", err);
      } finally {
        setDealLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    dealLookupLengthRef.current = dealLookup.length;
  }, [dealLookup]);

  const loadReference = useCallback(async ({ signal } = {}) => {
    const results = await Promise.allSettled([
      Reference.users(),
      Reference.users({ assignable: 1 }),
    ]);
    if (signal?.aborted) {
      return;
    }

    const [userResult, assignableResult] = results;
    const userList = userResult.status === "fulfilled" ? userResult.value : [];
    const assignableList =
      assignableResult.status === "fulfilled" ? assignableResult.value : [];

    let resolvedUsers = userList;
    let resolvedAssignable = assignableList;

    if (!resolvedUsers.length && !resolvedAssignable.length) {
      try {
        const me = await Me.getMe();
        if (me?.id) {
          resolvedUsers = [
            {
              id: me.id,
              username: me.username || "Пользователь",
              first_name: me.first_name || "",
              last_name: me.last_name || "",
            },
          ];
        }
      } catch (err) {
        console.warn("Не удалось получить профиль пользователя", err);
      }
    }

    setUsers(resolvedUsers);
    setAssignableUsers(resolvedAssignable);

    if (userResult.status === "rejected") {
      console.warn("Не удалось загрузить список пользователей", userResult.reason);
    }
    if (assignableResult.status === "rejected") {
      console.warn("Не удалось загрузить список исполнителей", assignableResult.reason);
    }
  }, []);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [statsError, setStatsError] = useState("");
  const [statsLoading, setStatsLoading] = useState(false);
  const statsParams = useMemo(
    () => ({
      assigned_to: filters.assigned_to,
      deal: filters.deal,
      deadline_from: filters.deadline_from,
      deadline_to: filters.deadline_to,
    }),
    [filters.assigned_to, filters.deal, filters.deadline_from, filters.deadline_to]
  );

  const loadTasks = useCallback(
    async ({ withSpinner = false, signal } = {}) => {
      if (withSpinner) {
        setLoading(true);
      }
      setError("");
      try {
        const list = await Tasks.list(filters);
        if (!signal?.aborted) {
          setTasks(list);
        }
        return list;
      } catch (err) {
        if (!signal?.aborted) {
          console.error(err);
          setError("Не удалось загрузить задачи.");
        }
        throw err;
      } finally {
        if (withSpinner && !signal?.aborted) {
          setLoading(false);
        }
      }
    },
    [filters]
  );

  const loadStats = useCallback(async () => {
    setStatsLoading(true);
    setStatsError("");
    try {
      const data = await Tasks.stats(statsParams);
      setStats(data);
    } catch (err) {
      console.error(err);
      setStatsError("Не удалось загрузить аналитику задач.");
    } finally {
      setStatsLoading(false);
    }
  }, [statsParams]);

  const [form, setForm] = useState(INITIAL_FORM);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");
  const [taskModalOpen, setTaskModalOpen] = useState(false);
  const [selectedTask, setSelectedTask] = useState(null);

  useEffect(() => {
    const controller = new AbortController();
    loadReference({ signal: controller.signal });
    return () => controller.abort();
  }, [loadReference]);

  useEffect(() => {
    // Load current user ID from API with fallbacks
    async function loadUserId() {
      try {
        // Try API first
        const me = await Me.getMe();
        console.log('[Tasks] Me.getMe() response:', me);
        if (me?.id) {
          console.log('[Tasks] Setting currentUserId from API:', me.id);
          setCurrentUserId(me.id);
          return;
        }
      } catch (err) {
        console.error('[Tasks] Failed to load user ID from API:', err);
      }

      // Fallback to localStorage
      const fromStorage = localStorage.getItem("user_id") || localStorage.getItem("id");
      if (fromStorage) {
        const userId = Number(fromStorage);
        console.log('[Tasks] Setting currentUserId from localStorage:', userId);
        setCurrentUserId(userId);
        return;
      }

      console.error('[Tasks] Could not determine current user ID from any source');
    }
    loadUserId();
  }, []);

  useEffect(() => {
    if (dealSearch === "") {
      loadDealLookup({ search: "" });
      return undefined;
    }
    const timer = setTimeout(() => loadDealLookup({ search: dealSearch }), 300);
    return () => clearTimeout(timer);
  }, [dealSearch, loadDealLookup]);

  useEffect(() => {
    const controller = new AbortController();
    loadTasks({ withSpinner: true, signal: controller.signal }).catch(() => { });
    return () => controller.abort();
  }, [loadTasks]);

  useEffect(() => {
    loadStats();
  }, [loadStats]);

  const dealHasMore =
    typeof dealTotal === "number" ? dealLookup.length < dealTotal : false;

  const handleDealLoadMore = useCallback(() => {
    loadDealLookup({ search: dealSearch, append: true });
  }, [dealSearch, loadDealLookup]);

  const openCount = useMemo(
    () =>
      tasks.filter(
        (task) =>
          (!task.approval_status || task.approval_status === "approved") &&
          !task.is_done &&
          !task.review_requested &&
          !task.review_rejected
      ).length,
    [tasks]
  );
  const pendingCount = useMemo(
    () => tasks.filter((task) => task.approval_status === "pending").length,
    [tasks]
  );
  const approvalRejectedCount = useMemo(
    () => tasks.filter((task) => task.approval_status === "rejected").length,
    [tasks]
  );
  const reviewCount = useMemo(
    () => tasks.filter((task) => task.review_requested).length,
    [tasks]
  );
  const rejectedCount = useMemo(
    () => tasks.filter((task) => task.review_rejected).length,
    [tasks]
  );
  const doneCount = useMemo(() => tasks.filter((task) => task.is_done).length, [tasks]);
  const statCards = useMemo(
    () => [
      { label: "\u0412 \u0440\u0430\u0431\u043e\u0442\u0435", icon: "\u23f3", value: openCount },
      { label: "\u041d\u0430 \u0441\u043e\u0433\u043b\u0430\u0441\u043e\u0432\u0430\u043d\u0438\u0438", icon: "\ud83d\udcdd", value: pendingCount },
      { label: "\u041d\u0430 \u043f\u0440\u043e\u0432\u0435\u0440\u043a\u0435", icon: "\ud83d\udd0e", value: reviewCount },
      { label: "\u041d\u0430 \u0434\u043e\u0440\u0430\u0431\u043e\u0442\u043a\u0443", icon: "\ud83d\udd27", value: rejectedCount },
      { label: "\u041e\u0442\u043a\u043b\u043e\u043d\u0435\u043d\u043e", icon: "\u26d4", value: approvalRejectedCount },
      { label: "\u0417\u0430\u0432\u0435\u0440\u0448\u0435\u043d\u043e", icon: "\u2705", value: doneCount },
      { label: "\u0412\u0441\u0435\u0433\u043e", icon: "\ud83d\udcca", value: tasks.length },
    ],
    [openCount, pendingCount, reviewCount, rejectedCount, approvalRejectedCount, doneCount, tasks.length]
  );

  const statusTabs = useMemo(
    () => [
      { value: "open", label: "В работе" },
      { value: "pending", label: "На согласовании" },
      { value: "review", label: "На проверке" },
      { value: "rejected", label: "На доработку" },
      { value: "approval_rejected", label: "Отклонено" },
      { value: "done", label: "Завершено" },
      { value: "", label: "Все" },
    ],
    []
  );

  const handleStatusTabChange = useCallback((value) => {
    setFilters((prev) => ({ ...prev, status: value }));
  }, []);


  function openTaskModal() {
    if (!canManageTasks) {
      setFormError("У вас нет прав на создание задач.");
      return;
    }
    setFormError("");
    setForm(INITIAL_FORM);
    setDealSearch("");
    setTaskModalOpen(true);
  }

  function closeTaskModal() {
    setTaskModalOpen(false);
    setFormError("");
  }

  function handleTaskClick(task) {
    setSelectedTask(task);
  }

  function closeDetailModal() {
    setSelectedTask(null);
  }

  async function submitTask(event) {
    event.preventDefault();
    setFormError("");
    setSaving(true);
    try {
      const payload = {
        title: form.title.trim(),
        deadline: form.deadline || null,
      };
      if (form.dealId) {
        payload.deal = Number(form.dealId);
      }
      if (form.assigned_to) {
        payload.assigned_to = Number(form.assigned_to);
      }
      await Tasks.create(payload);
      setForm(INITIAL_FORM);
      setTaskModalOpen(false);
      try {
        await Promise.all([loadTasks({ withSpinner: true }), loadStats()]);
      } catch (refreshError) {
        console.error("Не удалось обновить список задач", refreshError);
      }
    } catch (err) {
      console.error(err);
      setFormError("Не удалось создать задачу. Проверьте заполненные поля.");
    } finally {
      setSaving(false);
    }
  }

  async function markDone(taskId) {
    try {
      await Tasks.update(taskId, { is_done: true });
      await Promise.all([loadTasks({ withSpinner: true }), loadStats()]);
    } catch (err) {
      console.error(err);
      setError("Не удалось обновить задачу.");
    }
  }

  async function requestReview(taskId) {
    try {
      await Tasks.update(taskId, { review_requested: true });
      await Promise.all([loadTasks({ withSpinner: true }), loadStats()]);
    } catch (err) {
      console.error(err);
      setError("Не удалось отправить задачу на проверку.");
    }
  }

  async function rejectReview(taskId) {
    try {
      await Tasks.update(taskId, { review_rejected: true });
      await Promise.all([loadTasks({ withSpinner: true }), loadStats()]);
    } catch (err) {
      console.error(err);
      setError("Не удалось отправить задачу на доработку.");
    }
  }

  async function approveTask(taskId) {
    try {
      await Tasks.update(taskId, { approval_status: "approved" });
      await Promise.all([loadTasks({ withSpinner: true }), loadStats()]);
    } catch (err) {
      console.error(err);
      setError("Не удалось согласовать задачу.");
    }
  }

  async function rejectTask(taskId) {
    try {
      await Tasks.update(taskId, { approval_status: "rejected" });
      await Promise.all([loadTasks({ withSpinner: true }), loadStats()]);
    } catch (err) {
      console.error(err);
      setError("Не удалось отклонить задачу.");
    }
  }

  async function resubmitTask(taskId) {
    try {
      await Tasks.update(taskId, { approval_status: "pending" });
      await Promise.all([loadTasks({ withSpinner: true }), loadStats()]);
    } catch (err) {
      console.error(err);
      setError("Не удалось отправить задачу на согласование.");
    }
  }

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h1 className="page-title">Задачи и напоминания</h1>
          <p className="page-subtitle">
            Ведите внутренние поручения команды и контролируйте сроки независимо от сделок.
          </p>
        </div>
        <div className="page-actions">
          <button className="btn primary" type="button" onClick={openTaskModal} disabled={!canManageTasks}>
            Новая задача
          </button>
        </div>
      </div>

      <div className="stat-row">
        {statCards.map((card) => (
          <div key={card.label} className="stat-card">
            <div className="stat-icon" aria-hidden="true">
              {card.icon}
            </div>
            <div className="stat-label">{card.label}</div>
            <div className="stat-value">{card.value}</div>
          </div>
        ))}
      </div>

      <div className="stage-tabs">
        {statusTabs.map((tab) => (
          <button
            key={tab.value || "all"}
            className={`stage-chip${filters.status === tab.value ? " stage-chip--active" : ""}`}
            type="button"
            onClick={() => handleStatusTabChange(tab.value)}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div className="card filters-card">
        <QuickHelp
          title="Подсказка по фильтрам"
          items={[
            "Фильтры одновременно влияют на аналитику и список задач.",
            "Статус «На согласовании» показывает новые задачи, ожидающие решения PD/GD.",
            "Статус «На проверке» показывает задачи, ожидающие подтверждения закрытия.",
            "Период по срокам помогает быстро найти просроченные задачи.",
          ]}
        />
        <div className="filters-grid">
          <label
            className={`filter-field${filters.assigned_to ? " is-active" : ""}`}
            htmlFor="assigned_to"
          >
            Ответственный
            <select
              id="assigned_to"
              className="select"
              value={filters.assigned_to}
              onChange={(event) =>
                setFilters((prev) => ({ ...prev, assigned_to: event.target.value }))
              }
            >
              <option value="">Все</option>
              {users.map((user) => {
                const displayName = user.first_name || user.last_name
                  ? `${user.last_name || ""} ${user.first_name || ""}`.trim()
                  : user.username;
                return (
                  <option key={user.id} value={user.id}>
                    {displayName}
                  </option>
                );
              })}
            </select>
          </label>

          <label
            className={`filter-field${filters.status && filters.status !== "open" ? " is-active" : ""
              }`}
            htmlFor="status"
          >
            Статус
            <select
              id="status"
              className="select"
              value={filters.status}
              onChange={(event) =>
                setFilters((prev) => ({ ...prev, status: event.target.value }))
              }
            >
              <option value="open">В работе</option>
              <option value="pending">На согласовании</option>
              <option value="review">На проверке</option>
              <option value="rejected">На доработку</option>
              <option value="approval_rejected">Отклонено</option>
              <option value="done">Завершённые</option>
              <option value="">Все</option>
            </select>
          </label>

          <label
            className={`filter-field${filters.deal ? " is-active" : ""}`}
            htmlFor="deal"
          >
            Сделка
            <select
              id="deal"
              className="select"
              value={filters.deal}
              onChange={(event) =>
                setFilters((prev) => ({ ...prev, deal: event.target.value }))
              }
            >
              <option value="">Все сделки</option>
              <option value="none">Без сделки</option>
              {dealLookup.map((deal) => (
                <option key={deal.value} value={deal.value}>
                  {deal.label}
                </option>
              ))}
            </select>
            {dealHasMore && (
              <button
                className="btn link"
                type="button"
                onClick={handleDealLoadMore}
                disabled={dealLoading}
              >
                Показать ещё сделки
              </button>
            )}
          </label>

          <label
            className={`filter-field${filters.deadline_from ? " is-active" : ""}`}
            htmlFor="deadline_from"
          >
            Срок с
            <input
              id="deadline_from"
              type="date"
              className="input"
              value={filters.deadline_from}
              onChange={(event) =>
                setFilters((prev) => ({ ...prev, deadline_from: event.target.value }))
              }
            />
          </label>

          <label
            className={`filter-field${filters.deadline_to ? " is-active" : ""}`}
            htmlFor="deadline_to"
          >
            Срок по
            <input
              id="deadline_to"
              type="date"
              className="input"
              value={filters.deadline_to}
              onChange={(event) =>
                setFilters((prev) => ({ ...prev, deadline_to: event.target.value }))
              }
            />
          </label>
        </div>
      </div>

      <div className="card table-card">
        <div className="table-meta">
          <span>Аналитика задач</span>
          <button
            className="btn link"
            type="button"
            onClick={loadStats}
            disabled={statsLoading}
          >
            Обновить
          </button>
        </div>
        {statsError && <div className="error-banner">{statsError}</div>}
        <div className="table-wrap compact">
          <table className="table task-analytics-table">
            <thead>
              <tr>
                <th>Исполнитель</th>
                <th>Всего</th>
                <th>Выполнено</th>
                <th>В работе</th>
                <th>Просрочено</th>
              </tr>
            </thead>
            <tbody>
              {statsLoading ? (
                <tr>
                  <td colSpan={5} className="table-placeholder">
                    <SkeletonTable rows={4} columns={5} />
                  </td>
                </tr>
              ) : stats.length === 0 ? (
                <tr>
                  <td colSpan={5} className="table-placeholder">
                    Нет данных по задачам.
                  </td>
                </tr>
              ) : (
                stats.map((row) => (
                  <tr key={row.assignee_id || row.assignee_name}>
                    <td>{row.assignee_name}</td>
                    <td>{row.total}</td>
                    <td>{row.done}</td>
                    <td>{row.open}</td>
                    <td>{row.overdue}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {error && <div className="error-banner">{error}</div>}

      <div className="card table-card">
        <div className="table-meta">
          <span>Задач: {loading ? "…" : tasks.length}</span>
          <button
            className="btn link"
            type="button"
            onClick={() => loadTasks({ withSpinner: true }).catch(() => { })}
            disabled={loading}
          >
            Обновить
          </button>
        </div>
        <div className="table-wrap compact">
          <table className="table tasks-table">
            <thead>
              <tr>
                <th>Сделка</th>
                <th>Задача</th>
                <th>Дедлайн</th>
                <th>Исполнитель</th>
                <th>Автор</th>
                <th>Статус</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={7} className="table-placeholder">
                    <SkeletonTable rows={6} columns={7} />
                  </td>
                </tr>
              ) : tasks.length === 0 ? (
                <tr>
                  <td colSpan={7} className="table-placeholder">
                    Задачи не найдены.
                  </td>
                </tr>
              ) : (
                tasks.map((task) => {
                  const isCreator = Number(task.created_by) === Number(currentUserId);
                  const isAssignee = Number(task.assigned_to) === Number(currentUserId);
                  const isApproved = !task.approval_status || task.approval_status === "approved";
                  const isPending = task.approval_status === "pending";
                  const isApprovalRejected = task.approval_status === "rejected";
                  const canCloseDirectly =
                    isTaskApprover && isApproved && (isCreator || isAssignee);
                  const canClose =
                    isTaskApprover && isApproved && (task.review_requested || canCloseDirectly);
                  const canRequestReview =
                    isApproved && !task.is_done && !task.review_requested;
                  return (
                    <tr key={task.id}>
                      <td>
                        {task.deal ? (
                          <Link to={`/deals/${task.deal}`}>
                            {task.deal_identifier || `#${task.deal}`}
                          </Link>
                        ) : (
                          <span className="muted">Без сделки</span>
                        )}
                      </td>
                      <td className="task-title-cell" onClick={() => handleTaskClick(task)}>
                        <span className="task-title-text">{task.title}</span>
                      </td>
                      <td>{formatDate(task.deadline)}</td>
                      <td>{task.assignee_name || "-"}</td>
                      <td>{task.created_by_name || "-"}</td>
                      <td>
                        {isPending ? (
                          <span className="pill pill-muted">На согласовании</span>
                        ) : isApprovalRejected ? (
                          <span className="pill pill-red">Отклонено</span>
                        ) : task.is_done ? (
                          <span className="pill pill-green">Закрыта</span>
                        ) : task.review_rejected ? (
                          <span className="pill pill-red">На доработку</span>
                        ) : task.review_requested ? (
                          <span className="pill pill-orange">На проверке</span>
                        ) : (
                          <span className="pill">В работе</span>
                        )}
                      </td>
                      <td>
                        {!task.is_done && (
                          <>
                            {/* Кнопки для утверждающего: согласовать/отклонить новую задачу */}
                            {isPending && isTaskApprover && (
                              <>
                                <button
                                  className="btn link"
                                  type="button"
                                  onClick={() => approveTask(task.id)}
                                >
                                  Согласовать
                                </button>
                                <button
                                  className="btn link"
                                  type="button"
                                  onClick={() => rejectTask(task.id)}
                                >
                                  Отклонить
                                </button>
                              </>
                            )}

                            {/* Кнопка для автора/утверждающего: повторно отправить отклоненную задачу на согласование */}
                            {isApprovalRejected && (isCreator || isTaskApprover) && (
                              <button
                                className="btn link"
                                type="button"
                                onClick={() => resubmitTask(task.id)}
                              >
                                На согласование
                              </button>
                            )}

                            {/* Кнопка для исполнителя/автора: отправить задачу на проверку */}
                            {canRequestReview && (isAssignee || isCreator) && (
                              <button
                                className="btn link"
                                type="button"
                                onClick={() => requestReview(task.id)}
                              >
                                {task.review_rejected ? "Повторно на проверку" : "Завершить (на проверку)"}
                              </button>
                            )}

                            {/* Кнопки для утверждающего: закрыть задачу или вернуть на доработку */}
                            {canClose && (
                              <>
                                <button
                                  className="btn link"
                                  type="button"
                                  onClick={() => markDone(task.id)}
                                >
                                  Закрыть
                                </button>
                                {task.review_requested && (
                                  <button
                                    className="btn link"
                                    type="button"
                                    onClick={() => rejectReview(task.id)}
                                  >
                                    На доработку
                                  </button>
                                )}
                              </>
                            )}
                          </>
                        )}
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
        open={taskModalOpen}
        onClose={closeTaskModal}
        title="Новая задача"
        subtitle="Фиксируйте внутренние поручения и при необходимости связывайте их со сделками."
        footer={
          <>
            <button className="btn" type="button" onClick={closeTaskModal}>
              Отмена
            </button>
            <button className="btn primary" type="submit" form={FORM_ID} disabled={saving}>
              {saving ? "Сохраняем…" : "Создать"}
            </button>
          </>
        }
      >
        <TaskForm
          formId={FORM_ID}
          values={form}
          onChange={setForm}
          onSubmit={submitTask}
          userOptions={assignableUsers.length ? assignableUsers : users}
          dealOptions={dealLookup}
          dealSearch={dealSearch}
          onDealSearch={setDealSearch}
          onDealLoadMore={handleDealLoadMore}
          dealHasMore={dealHasMore}
          dealLoading={dealLoading}
          error={formError}
          saving={saving}
        />
      </Modal>

      {/* Модальное окно просмотра задачи */}
      <Modal
        isOpen={!!selectedTask}
        onClose={closeDetailModal}
        title="Детали задачи"
      >
        {selectedTask && (
          <div className="task-detail-view">
            <div className="detail-group">
              <label>Название</label>
              <div className="detail-value highlighted">{selectedTask.title}</div>
            </div>

            <div className="detail-grid">
              <div className="detail-group">
                <label>Статус</label>
                <div className="detail-value">
                  {selectedTask.is_done ? (
                    <span className="pill pill-green">Закрыта</span>
                  ) : selectedTask.approval_status === "pending" ? (
                    <span className="pill pill-muted">На согласовании</span>
                  ) : selectedTask.approval_status === "rejected" ? (
                    <span className="pill pill-red">Отклонено</span>
                  ) : selectedTask.review_rejected ? (
                    <span className="pill pill-red">На доработку</span>
                  ) : selectedTask.review_requested ? (
                    <span className="pill pill-orange">На проверке</span>
                  ) : (
                    <span className="pill">В работе</span>
                  )}
                </div>
              </div>

              <div className="detail-group">
                <label>Дедлайн</label>
                <div className="detail-value">{formatDate(selectedTask.deadline)}</div>
              </div>
            </div>

            <div className="detail-group">
              <label>Сделка</label>
              <div className="detail-value">
                {selectedTask.deal ? (
                  <Link to={`/deals/${selectedTask.deal}`} className="link-underlined">
                    {selectedTask.deal_identifier || selectedTask.deal_title || `#${selectedTask.deal}`}
                  </Link>
                ) : (
                  <span className="muted">Вне сделки</span>
                )}
              </div>
            </div>

            <div className="detail-grid">
              <div className="detail-group">
                <label>Ответственный</label>
                <div className="detail-value">{selectedTask.assignee_name || "Не назначен"}</div>
              </div>

              <div className="detail-group">
                <label>Автор задачи</label>
                <div className="detail-value">{selectedTask.created_by_name || "-"}</div>
              </div>
            </div>

            <div className="modal-footer actions-footer">
              <button
                className="btn primary"
                onClick={closeDetailModal}
              >
                Закрыть
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
