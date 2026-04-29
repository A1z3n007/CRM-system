import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import Modal from "../components/Modal.jsx";
import {
  Deals,
  Interactions,
  Tasks,
  Reference,
  STATUS_LABELS,
} from "../api/client";
import { useRoles } from "../hooks/useRoles";
import { useNotifications } from "../hooks/useNotifications";

const INTERACTION_KINDS = [
  { value: "note", label: "Заметка" },
  { value: "call", label: "Звонок" },
  { value: "email", label: "Email" },
  { value: "meeting", label: "Встреча" },
];

const QUARTER_OPTIONS = [
  { value: "", label: "Не указано" },
  { value: "1", label: "Q1" },
  { value: "2", label: "Q2" },
  { value: "3", label: "Q3" },
  { value: "4", label: "Q4" },
];

const CATEGORY_LABELS = {
  green: "Зелёный",
  yellow: "Жёлтый",
  red: "Красный",
};

const CLOSE_STATUS_OPTIONS = [
  { value: "closed_won", label: STATUS_LABELS.closed_won || "Закрыта успешно" },
  { value: "closed_lost", label: STATUS_LABELS.closed_lost || "Закрыта неуспешно" },
  { value: "canceled", label: STATUS_LABELS.canceled || "Отменена" },
];

const CURRENCY_OPTIONS = ["KZT", "RUB", "USD", "CNY"];

function fullName(user) {
  if (!user) return "-";
  const name = `${user.last_name || ""} ${user.first_name || ""}`.trim();
  return name || user.username || "-";
}

function formatDateTime(value) {
  if (!value) return "-";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "-";
  return date.toLocaleString("ru-RU", {
    dateStyle: "short",
    timeStyle: "short",
  });
}

function formatDate(value) {
  if (!value) return "-";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "-";
  return date.toLocaleDateString("ru-RU");
}

function formatAmount(amount, currency) {
  if (amount === null || amount === undefined) return "-";
  const numeric = Number(amount);
  if (Number.isNaN(numeric)) return "-";
  const abs = Math.abs(numeric);
  let display = numeric.toLocaleString("ru-RU");
  if (abs >= 1_000_000) {
    display = `${(numeric / 1_000_000).toFixed(2)}M`;
  } else if (abs >= 1_000) {
    display = `${(numeric / 1_000).toFixed(1)}K`;
  }
  return `${display} ${currency || ""}`.trim();
}

function formatReportPeriod(year, quarter) {
  if (!year) {
    return "-";
  }
  if (!quarter) {
    return `${year}`;
  }
  return `${year} / Q${quarter}`;
}

export default function DealDetail() {
  const { id } = useParams();
  const navigate = useNavigate();

  const [deal, setDeal] = useState(null);
  const [dealError, setDealError] = useState("");
  const [loadingDeal, setLoadingDeal] = useState(true);

  const [timeline, setTimeline] = useState([]);
  const [tasks, setTasks] = useState([]);
  const [taskError, setTaskError] = useState("");
  const [savingTask, setSavingTask] = useState(false);
  const [taskForm, setTaskForm] = useState({
    title: "",
    deadline: "",
    assigned_to: "",
  });

  const [users, setUsers] = useState([]);
  const [assignableUsers, setAssignableUsers] = useState([]);
  const [stages, setStages] = useState([]);

  const [interactionForm, setInteractionForm] = useState({
    kind: "note",
    happened_at: new Date().toISOString().slice(0, 16),
    note: "",
  });
  const [interactionError, setInteractionError] = useState("");
  const [savingInteraction, setSavingInteraction] = useState(false);

  const [budgetApproval, setBudgetApproval] = useState(null);
  const [approvalLoading, setApprovalLoading] = useState(false);
  const [approvalError, setApprovalError] = useState("");
  const [selectedApprovers, setSelectedApprovers] = useState([]);
  const [decisionComments, setDecisionComments] = useState({});
  const [decisionSubmitting, setDecisionSubmitting] = useState(false);

  const [reports, setReports] = useState([]);
  const [reportsLoading, setReportsLoading] = useState(true);
  const [reportsError, setReportsError] = useState("");
  const [reportModalOpen, setReportModalOpen] = useState(false);
  const [reportForm, setReportForm] = useState({
    comment: "",
    stage: "",
    contract_year: "",
    contract_quarter: "",
  });
  const [reportSaving, setReportSaving] = useState(false);

  const [budgetItems, setBudgetItems] = useState([]);
  const [budgetArticles, setBudgetArticles] = useState([]);
  const [budgetModalOpen, setBudgetModalOpen] = useState(false);
  const [budgetEditingId, setBudgetEditingId] = useState(null);
  const [budgetForm, setBudgetForm] = useState({
    article: "",
    amount_plan: "",
    amount_fact: "",
    currency: "KZT",
    note: "",
    attachment: null,
  });
  const [budgetSaving, setBudgetSaving] = useState(false);
  const [budgetError, setBudgetError] = useState("");
  const [documents, setDocuments] = useState([]);
  const [documentsLoading, setDocumentsLoading] = useState(true);
  const [documentsError, setDocumentsError] = useState("");
  const [documentModalOpen, setDocumentModalOpen] = useState(false);
  const [documentEditingId, setDocumentEditingId] = useState(null);
  const [documentForm, setDocumentForm] = useState({
    title: "",
    description: "",
    file: null,
  });
  const [documentSaving, setDocumentSaving] = useState(false);

  const [closeModalOpen, setCloseModalOpen] = useState(false);
  const [closeForm, setCloseForm] = useState({
    status: "closed_won",
    stage: "",
    comment: "",
  });
  const [closeSaving, setCloseSaving] = useState(false);
  const [closeError, setCloseError] = useState("");

  const [returnModalOpen, setReturnModalOpen] = useState(false);
  const [returnForm, setReturnForm] = useState({
    stage: "",
    comment: "",
  });
  const [returnSaving, setReturnSaving] = useState(false);
  const [returnError, setReturnError] = useState("");

  const currentUsername = localStorage.getItem("username") || "";
  const {
    canManageBudget,
    canCloseDeal,
    canManageDocuments,
    isAdmin,
    isGd,
    isTaskApprover,
  } = useRoles();
  const currentUserId = Number(localStorage.getItem("user_id") || 0) || null;
  const { notify } = useNotifications();

  const refreshBudgetApproval = useCallback(async () => {
    setApprovalLoading(true);
    try {
      const data = await Deals.getBudgetApproval(id);
      if (data && data.status === "not_started") {
        setBudgetApproval(null);
      } else {
        setBudgetApproval(data);
      }
      setApprovalError("");
    } catch (error) {
      console.error(error);
      setApprovalError("Не удалось обновить данные согласования бюджета.");
    } finally {
      setApprovalLoading(false);
    }
  }, [id]);

  const handleDecisionCommentChange = useCallback((stepId, value) => {
    setDecisionComments((prev) => ({
      ...prev,
      [stepId]: value,
    }));
  }, []);

  const handleStartApproval = useCallback(
    async (event) => {
      event.preventDefault();
      if (!selectedApprovers.length) {
        setApprovalError("Выберите хотя бы одного согласующего.");
        return;
      }
      setApprovalLoading(true);
      try {
        const steps = selectedApprovers.map((value, index) => {
          const userId = Number(value);
          const userInfo = users.find((user) => user.id === userId);
          const title =
            (userInfo &&
              (`${userInfo.last_name || ""} ${userInfo.first_name || ""}`.trim() ||
                userInfo.username)) ||
            "";
          return {
            approver: userId,
            title,
            is_final: index === selectedApprovers.length - 1,
          };
        });
        const data = await Deals.startBudgetApproval(id, steps);
        setBudgetApproval(data);
        setSelectedApprovers([]);
        setDecisionComments({});
        setApprovalError("");
        notify({
          type: "success",
          title: "Согласование бюджета",
          message: "Маршрут согласования запущен.",
        });
      } catch (error) {
        console.error(error);
        setApprovalError(
          error?.message ||
            "Не удалось запустить процесс согласования. Попробуйте ещё раз."
        );
        notify({
          type: "error",
          title: "Согласование бюджета",
          message:
            error?.message ||
            "Не удалось запустить согласование. Попробуйте ещё раз.",
        });

      } finally {
        setApprovalLoading(false);
      }
    },
    [id, selectedApprovers, users]
  );

  const handleDecision = useCallback(
    async (stepId, decision) => {
      const comment = (decisionComments[stepId] || "").trim();
      if (decision === "return" && comment.length === 0) {
        setApprovalError("Для возврата на доработку необходимо указать комментарий.");
        return;
      }
      setDecisionSubmitting(true);
      try {
        const data = await Deals.decideBudgetStep(id, stepId, {
          decision,
          comment,
        });
        setBudgetApproval(data);
        setDecisionComments((prev) => ({
          ...prev,
          [stepId]: "",
        }));
        setApprovalError("");
        notify({
          type: "success",
          title: "Решение по шагу",
          message:
            decision === "approved"
              ? "Шаг согласования утверждён."
              : "Шаг возвращён инициатору.",
        });
      } catch (error) {
        console.error(error);
        setApprovalError(
          error?.message || "Не удалось сохранить решение. Попробуйте ещё раз."
        );
        notify({
          type: "error",
          title: "Решение по шагу",
          message:
            error?.message ||
            "Не удалось отправить решение. Попробуйте ещё раз.",
        });

      } finally {
        setDecisionSubmitting(false);
      }
    },
    [decisionComments, id]
  );


  const approvalStatusLabel = useMemo(() => {
    if (!budgetApproval) {
      return "Не запущено";
    }
    return budgetApproval.status_display || budgetApproval.status || "Неизвестно";
  }, [budgetApproval]);

  const canStartApproval = useMemo(() => {
    if (!budgetApproval) {
      return true;
    }
    return (
      budgetApproval.status === "draft" ||
      budgetApproval.status === "returned"
    );
  }, [budgetApproval]);

  const handleApproverSelection = useCallback((event) => {
    const values = Array.from(event.target.selectedOptions || []).map(
      (option) => option.value
    );
    setSelectedApprovers(values);
  }, []);
  const approvalStartForm = (
    <form className="detail-form approval-start-form" onSubmit={handleStartApproval}>
      <label>
        <span className="form-label">Согласующие (по порядку)</span>
        <select
          className="select"
          multiple
          value={selectedApprovers}
          onChange={handleApproverSelection}
          disabled={approvalLoading || decisionSubmitting}
        >
          {users.map((user) => (
            <option key={user.id} value={user.id}>
              {fullName(user)}
            </option>
          ))}
        </select>
        <span className="form-hint">
          Последний выбранный сотрудник станет финальным согласующим.
        </span>
      </label>
      <div className="approval-start-actions">
        <button
          className="btn primary"
          type="submit"
          disabled={approvalLoading || decisionSubmitting}
        >
          {approvalLoading ? "Запускаем…" : "Запустить согласование"}
        </button>
        <button
          className="btn link"
          type="button"
          onClick={refreshBudgetApproval}
          disabled={approvalLoading}
        >
          Обновить список
        </button>
      </div>
      <div className="card detail-card">
        <div className="detail-column-header">
          <h2>Документы</h2>
          <div className="detail-actions">
            <span className="detail-count">{documents.length}</span>
            {canManageDocuments && (
              <button className="btn link" type="button" onClick={() => openDocumentModal()} disabled={documentSaving}>
                Загрузить документ
              </button>
            )}
          </div>
        </div>
        {documentsError && <div className="error-banner">{documentsError}</div>}
        {documentsLoading ? (
          <div className="status muted">Загружаем документы…</div>
        ) : documents.length === 0 ? (
          <div className="status muted">Документы отсутствуют.</div>
        ) : (
          <div className="table-wrap compact">
            <table className="table">
              <thead>
                <tr>
                  <th>Название</th>
                  <th>Описание</th>
                  <th>Файл</th>
                  <th>Загружен</th>
                  <th>Действия</th>
                </tr>
              </thead>
              <tbody>
                {documents.map((doc) => (
                  <tr key={doc.id}>
                    <td>{doc.title}</td>
                    <td>{doc.description || "—"}</td>
                    <td>
                      {doc.file ? (
                        <a href={doc.file} target="_blank" rel="noopener noreferrer">
                          Скачать
                        </a>
                      ) : (
                        "—"
                      )}
                    </td>
                    <td>
                      {doc.uploaded_by ? fullName(doc.uploaded_by) : "—"}
                      <div className="table-subtext">{formatDateTime(doc.created_at)}</div>
                    </td>
                    <td>
                      {canManageDocuments ? (
                        <div className="table-actions">
                          <button
                            className="btn link"
                            type="button"
                            onClick={() => openDocumentModal(doc)}
                            disabled={documentSaving}
                          >
                            Редактировать
                          </button>
                          <button
                            className="btn link danger"
                            type="button"
                            onClick={() => handleDocumentDelete(doc.id)}
                            disabled={documentSaving}
                          >
                            Удалить
                          </button>
                        </div>
                      ) : (
                        "—"
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </form>
  );

  const openReportModal = useCallback(() => {
    setReportsError("");
    setReportForm({
      comment: "",
      stage: deal?.stage?.id ? String(deal.stage.id) : "",
      contract_year: "",
      contract_quarter: "",
    });
    setReportModalOpen(true);
  }, [deal]);

  const closeReportModal = useCallback(() => {
    if (!reportSaving) {
      setReportModalOpen(false);
    }
  }, [reportSaving]);

  const handleReportChange = useCallback((field, value) => {
    setReportForm((prev) => ({
      ...prev,
      [field]: value,
    }));
  }, []);

  const submitReport = useCallback(
    async (event) => {
      event.preventDefault();
      setReportSaving(true);
      setReportsError("");
      try {
        const payload = {
          comment: reportForm.comment,
          stage: reportForm.stage ? Number(reportForm.stage) : null,
          contract_year: reportForm.contract_year
            ? Number(reportForm.contract_year)
            : null,
          contract_quarter: reportForm.contract_quarter
            ? Number(reportForm.contract_quarter)
            : null,
        };
        const created = await Deals.createReport(id, payload);
        setReports((prev) => [created, ...prev]);
        if (created.stage) {
          setDeal((prev) =>
            prev
              ? {
                  ...prev,
                  stage: created.stage,
                }
              : prev
          );
        }
        setReportModalOpen(false);
        setReportForm({
          comment: "",
          stage: created.stage?.id ? String(created.stage.id) : "",
          contract_year: "",
          contract_quarter: "",
        });
        notify({
          type: "success",
          title: "Отчёт по сделке",
          message: "Отчёт успешно сохранён.",
        });
      } catch (error) {
        console.error(error);
        setReportsError(
          error?.message || "Не удалось сохранить отчёт. Попробуйте ещё раз."
        );
      } finally {
        setReportSaving(false);
      }
    },
    [
      id,
      reportForm.comment,
      reportForm.contract_quarter,
      reportForm.contract_year,
      reportForm.stage,
    ]
  );

  const openBudgetModal = useCallback(
    (item = null) => {
      setBudgetError("");
      if (item) {
        setBudgetEditingId(item.id);
        setBudgetForm({
          article: item.article?.id ? String(item.article.id) : "",
          amount_plan:
            item.amount_plan !== null && item.amount_plan !== undefined
              ? String(item.amount_plan)
              : "",
          amount_fact:
            item.amount_fact !== null && item.amount_fact !== undefined
              ? String(item.amount_fact)
              : "",
          currency: item.currency || deal?.currency || "KZT",
          note: item.note || "",
          attachment: null,
        });
      } else {
        setBudgetEditingId(null);
        setBudgetForm({
          article: budgetArticles[0]?.id ? String(budgetArticles[0].id) : "",
          amount_plan: "",
          amount_fact: "",
          currency: deal?.currency || "KZT",
          note: "",
          attachment: null,
        });
      }
      setBudgetModalOpen(true);
    },
    [budgetArticles, deal]
  );

  const closeBudgetModal = useCallback(() => {
    setBudgetModalOpen(false);
    setBudgetForm({
      article: "",
      amount_plan: "",
      amount_fact: "",
      currency: "KZT",
      note: "",
      attachment: null,
    });
    setBudgetEditingId(null);
    setBudgetError("");
  }, []);

  const handleBudgetFieldChange = useCallback((field, value) => {
    setBudgetForm((prev) => ({
      ...prev,
      [field]: value,
    }));
  }, []);

  const handleBudgetFileChange = useCallback((event) => {
    const file = event.target.files && event.target.files[0] ? event.target.files[0] : null;
    setBudgetForm((prev) => ({
      ...prev,
      attachment: file,
    }));
  }, []);

  const refreshBudget = useCallback(async () => {
    const [items, detail] = await Promise.all([
      Deals.listBudgetItems(id),
      Deals.detail(id),
    ]);
    setBudgetItems(Array.isArray(items) ? items : []);
    setDeal(detail);
  }, [id]);

  const submitBudgetItem = useCallback(
    async (event) => {
      event.preventDefault();
      if (!budgetForm.article) {
        setBudgetError("Выберите статью бюджета.");
        return;
      }
      if (!budgetForm.amount_plan) {
        setBudgetError("Укажите плановую сумму.");
        return;
      }
      setBudgetSaving(true);
      setBudgetError("");
      try {
        const payload = {
          article: Number(budgetForm.article),
          amount_plan: budgetForm.amount_plan,
          amount_fact: budgetForm.amount_fact,
          currency: budgetForm.currency,
          note: budgetForm.note,
          attachment: budgetForm.attachment,
        };
        if (budgetEditingId) {
          await Deals.updateBudgetItem(id, budgetEditingId, payload);
        } else {
          await Deals.createBudgetItem(id, payload);
        }
        await refreshBudget();
        closeBudgetModal();
        notify({
          type: "success",
          title: "Бюджет сделки",
          message: budgetEditingId ? "Строка бюджета обновлена." : "Строка бюджета добавлена.",
        });
      } catch (error) {
        console.error(error);
        setBudgetError(error?.message || "Не удалось сохранить строку бюджета.");
      } finally {
        setBudgetSaving(false);
      }
    },
    [budgetEditingId, budgetForm, closeBudgetModal, id, refreshBudget]
  );

  const handleBudgetDelete = useCallback(
    async (itemId) => {
      if (!window.confirm("Удалить эту строку бюджета?")) {
        return;
      }
      setBudgetSaving(true);
      try {
        await Deals.deleteBudgetItem(id, itemId);
        await refreshBudget();
        notify({
          type: "success",
          title: "Бюджет сделки",
          message: "Строка бюджета удалена.",
        });
      } catch (error) {
        console.error(error);
        setBudgetError(error?.message || "Не удалось удалить строку бюджета.");
      } finally {
        setBudgetSaving(false);
      }
    },
    [id, refreshBudget]
  );

  const openDocumentModal = useCallback(
    (doc = null) => {
      setDocumentsError("");
      if (doc) {
        setDocumentEditingId(doc.id);
        setDocumentForm({
          title: doc.title || "",
          description: doc.description || "",
          file: null,
        });
      } else {
        setDocumentEditingId(null);
        setDocumentForm({
          title: "",
          description: "",
          file: null,
        });
      }
      setDocumentModalOpen(true);
    },
    []
  );

  const closeDocumentModal = useCallback(() => {
    setDocumentModalOpen(false);
    setDocumentForm({
      title: "",
      description: "",
      file: null,
    });
    setDocumentEditingId(null);
    setDocumentsError("");
  }, []);

  const handleDocumentFieldChange = useCallback((field, value) => {
    setDocumentForm((prev) => ({
      ...prev,
      [field]: value,
    }));
  }, []);

  const handleDocumentFileChange = useCallback((event) => {
    const file = event.target.files && event.target.files[0] ? event.target.files[0] : null;
    setDocumentForm((prev) => ({
      ...prev,
      file,
    }));
  }, []);

  const refreshDocuments = useCallback(async () => {
    setDocumentsLoading(true);
    setDocumentsError("");
    try {
      const data = await Deals.listDocuments(id);
      setDocuments(Array.isArray(data) ? data : []);
    } catch (error) {
      console.error(error);
      setDocumentsError(error?.message || "Не удалось загрузить документы.");
      setDocuments([]);
    } finally {
      setDocumentsLoading(false);
    }
  }, [id]);

  const submitDocument = useCallback(
    async (event) => {
      event.preventDefault();
      if (!documentForm.title.trim()) {
        setDocumentsError("Укажите название документа.");
        return;
      }
      setDocumentSaving(true);
      setDocumentsError("");
      try {
        const payload = {
          title: documentForm.title.trim(),
          description: documentForm.description || "",
          file: documentForm.file || undefined,
        };
        if (documentEditingId) {
          await Deals.updateDocument(id, documentEditingId, payload);
        } else {
          if (!payload.file) {
            setDocumentsError("Выберите файл для загрузки.");
            setDocumentSaving(false);
            return;
          }
          await Deals.uploadDocument(id, payload);
        }
        await refreshDocuments();
        closeDocumentModal();
        notify({
          type: "success",
          title: "Документы сделки",
          message: documentEditingId ? "Документ обновлён." : "Документ добавлен.",
        });
      } catch (error) {
        console.error(error);
        setDocumentsError(error?.message || "Не удалось сохранить документ.");
      } finally {
        setDocumentSaving(false);
      }
    },
    [closeDocumentModal, documentEditingId, documentForm, id, refreshDocuments]
  );

  const handleDocumentDelete = useCallback(
    async (docId) => {
      if (!window.confirm("Удалить документ?")) {
        return;
      }
      try {
        await Deals.deleteDocument(id, docId);
        await refreshDocuments();
        notify({
          type: "success",
          title: "Документы сделки",
          message: "Документ удалён.",
        });
      } catch (error) {
        console.error(error);
        setDocumentsError(error?.message || "Не удалось удалить документ.");
      }
    },
    [id, refreshDocuments]
  );

  const openCloseModal = useCallback(() => {
    setCloseError("");
    setCloseForm({
      status: "closed_won",
      stage: "",
      comment: deal?.return_comment || "",
    });
    setCloseModalOpen(true);
  }, [deal]);

  const closeCloseModal = useCallback(() => {
    setCloseModalOpen(false);
    setCloseError("");
  }, []);

  const handleCloseFormChange = useCallback((field, value) => {
    setCloseForm((prev) => ({
      ...prev,
      [field]: value,
    }));
  }, []);

  const submitCloseDeal = useCallback(
    async (event) => {
      event.preventDefault();
      setCloseSaving(true);
      setCloseError("");
      try {
        const payload = {
          status: closeForm.status,
          comment: closeForm.comment,
        };
        if (closeForm.stage) {
          payload.stage = Number(closeForm.stage);
        }
        const updated = await Deals.close(id, payload);
        setDeal(updated);
        setCloseModalOpen(false);
        notify({
          type: "success",
          title: "Статус сделки",
          message: "Сделка закрыта.",
        });
      } catch (error) {
        console.error(error);
        setCloseError(error?.message || "Не удалось закрыть сделку.");
      } finally {
        setCloseSaving(false);
      }
    },
    [closeForm, id]
  );

  const openReturnModal = useCallback(() => {
    setReturnError("");
    setReturnForm({
      stage: deal?.stage?.id ? String(deal.stage.id) : "",
      comment: "",
    });
    setReturnModalOpen(true);
  }, [deal]);

  const closeReturnModal = useCallback(() => {
    setReturnModalOpen(false);
    setReturnError("");
  }, []);

  const handleReturnFormChange = useCallback((field, value) => {
    setReturnForm((prev) => ({
      ...prev,
      [field]: value,
    }));
  }, []);

  const submitReturnDeal = useCallback(
    async (event) => {
      event.preventDefault();
      if (!returnForm.comment || !returnForm.comment.trim()) {
        setReturnError("Укажите комментарий для доработки.");
        return;
      }
      setReturnSaving(true);
      setReturnError("");
      try {
        const payload = {
          comment: returnForm.comment,
        };
        if (returnForm.stage) {
          payload.stage = Number(returnForm.stage);
        }
        const updated = await Deals.returnToWork(id, payload);
        setDeal(updated);
        setReturnModalOpen(false);
        notify({
          type: "success",
          title: "Статус сделки",
          message: "Сделка возвращена на доработку.",
        });
      } catch (error) {
        console.error(error);
        setReturnError(error?.message || "Не удалось вернуть сделку на доработку.");
      } finally {
        setReturnSaving(false);
      }
    },
    [id, returnForm.comment, returnForm.stage]
  );

  useEffect(() => {
    let cancelled = false;

    async function loadAll() {
      setLoadingDeal(true);
      setDealError("");
      setReportsLoading(true);
      setReportsError("");
      setDocumentsLoading(true);
      setDocumentsError("");
      try {
        const [
          detail,
          interactionList,
          taskList,
          userList,
          assignableList,
          stageList,
          reportsList,
          budgetList,
          articlesList,
          documentsList,
        ] = await Promise.all([
          Deals.detail(id),
          Interactions.list({ deal: id }),
          Tasks.list({ deal: id }),
          Reference.users(),
          Reference.users({ assignable: 1 }),
          Reference.stages(),
          Deals.getReports(id),
          Deals.listBudgetItems(id),
          Reference.budgetArticles(),
          Deals.listDocuments(id),
        ]);
        if (!cancelled) {
          setDeal(detail);
          setBudgetApproval(detail?.budget_approval || null);
          setTimeline(Array.isArray(interactionList) ? interactionList : []);
          setTasks(Array.isArray(taskList) ? taskList : []);
          setUsers(Array.isArray(userList) ? userList : []);
          setAssignableUsers(Array.isArray(assignableList) ? assignableList : []);
          setStages(Array.isArray(stageList) ? stageList : []);
          setReports(Array.isArray(reportsList) ? reportsList : []);
          setBudgetItems(Array.isArray(budgetList) ? budgetList : []);
          setBudgetArticles(Array.isArray(articlesList) ? articlesList : []);
          setDocuments(Array.isArray(documentsList) ? documentsList : []);
          setDocumentsLoading(false);
          setReportsLoading(false);
          setApprovalError("");
        }
      } catch (error) {
        console.error(error);
        if (!cancelled) {
          setDeal(null);
          setDealError("Не удалось загрузить данные сделки.");
          setApprovalError("Не удалось загрузить данные согласования.");
          setReportsError("Не удалось загрузить отчёты.");
          setBudgetItems([]);
          setBudgetArticles([]);
          setDocuments([]);
          setDocumentsLoading(false);
          setReportsLoading(false);
        }
      } finally {
        if (!cancelled) {
          setLoadingDeal(false);
          setReportsLoading(false);
          setDocumentsLoading(false);
        }
      }
    }

    loadAll();
    return () => {
      cancelled = true;
    };
  }, [id]);

  useEffect(() => {
    if (deal && !budgetApproval && deal.responsible?.id) {
      setSelectedApprovers((prev) =>
        prev.length ? prev : [String(deal.responsible.id)]
      );
    }
  }, [deal, budgetApproval]);

  const responsibleName = useMemo(() => fullName(deal?.responsible), [deal]);
  const categoryLabel = useMemo(() => {
    if (!deal?.category) {
      return "Без категории";
    }
    return CATEGORY_LABELS[deal.category] || deal.category;
  }, [deal?.category]);
  const nextReportDueValue = useMemo(() => (deal?.next_report_due ? formatDate(deal.next_report_due) : "—"), [deal?.next_report_due]);
  const lastReportValue = useMemo(() => (deal?.last_report_at ? formatDate(deal.last_report_at) : "—"), [deal?.last_report_at]);
  const reportIntervalDays = deal?.report_interval_days || 14;
  const isReportOverdue = Boolean(deal?.report_overdue);
  const reportOverdueDays = deal?.report_overdue_days || 0;
  const nextReportItemClass = isReportOverdue ? "detail-item danger" : "detail-item";
  const reportPillClass = isReportOverdue ? "pill pill-warning" : "pill";
  const reportStatusClass = isReportOverdue ? "status danger" : "status";
  const archivedValue = useMemo(() => (deal?.archived_at ? formatDateTime(deal.archived_at) : "—"), [deal?.archived_at]);
  const contractProcessValue = useMemo(() => (deal?.contract_process_started ? "Запущен" : "Не запущен"), [deal?.contract_process_started]);

  const submitInteraction = useCallback(
    async (event) => {
      event.preventDefault();
      setInteractionError("");
      setSavingInteraction(true);
      try {
        const payload = {
          deal: Number(id),
          kind: interactionForm.kind,
          happened_at: interactionForm.happened_at
            ? new Date(interactionForm.happened_at).toISOString()
            : new Date().toISOString(),
          note: interactionForm.note,
        };
        await Interactions.create(payload);
        setInteractionForm({
          kind: "note",
          happened_at: new Date().toISOString().slice(0, 16),
          note: "",
        });
        const updated = await Interactions.list({ deal: id });
        setTimeline(Array.isArray(updated) ? updated : []);
        notify({
          type: "success",
          title: "Контакт с заказчиком",
          message: "Взаимодействие зафиксировано.",
        });
      } catch (error) {
        console.error(error);
        setInteractionError(
          error?.message || "Не удалось сохранить коммуникацию."
        );
      } finally {
        setSavingInteraction(false);
      }
    },
    [id, interactionForm.kind, interactionForm.happened_at, interactionForm.note]
  );

  const submitTask = useCallback(
    async (event) => {
      event.preventDefault();
      setTaskError("");
      setSavingTask(true);
      try {
        const payload = {
          deal: Number(id),
          title: taskForm.title,
          deadline: taskForm.deadline || null,
        };
        if (taskForm.assigned_to) {
          payload.assigned_to = Number(taskForm.assigned_to);
        }
        await Tasks.create(payload);
        setTaskForm({
          title: "",
          deadline: "",
          assigned_to: "",
        });
        const updated = await Tasks.list({ deal: id });
        setTasks(Array.isArray(updated) ? updated : []);
        notify({
          type: "success",
          title: "Задачи сделки",
          message: "Задача создана.",
        });
      } catch (error) {
        console.error(error);
        setTaskError(error?.message || "Не удалось создать задачу.");
      } finally {
        setSavingTask(false);
      }
    },
    [id, taskForm.assigned_to, taskForm.deadline, taskForm.title]
  );

  const markTaskDone = useCallback(
    async (taskId) => {
      try {
        await Tasks.update(taskId, { is_done: true });
        const updated = await Tasks.list({ deal: id });
        setTasks(Array.isArray(updated) ? updated : []);
        notify({
          type: "success",
          title: "Задачи сделки",
          message: "Задача отмечена выполненной.",
        });
      } catch (error) {
        console.error(error);
        setTaskError(error?.message || "Не удалось завершить задачу.");
      }
    },
    [id]
  );

  const requestTaskReview = useCallback(
    async (taskId) => {
      try {
        await Tasks.update(taskId, { review_requested: true });
        const updated = await Tasks.list({ deal: id });
        setTasks(Array.isArray(updated) ? updated : []);
        notify({
          type: "success",
          title: "Задачи сделки",
          message: "Задача отправлена на проверку.",
        });
      } catch (error) {
        console.error(error);
        setTaskError(error?.message || "Не удалось отправить задачу на проверку.");
      }
    },
    [id]
  );

  const rejectTaskReview = useCallback(
    async (taskId) => {
      try {
        await Tasks.update(taskId, { review_rejected: true });
        const updated = await Tasks.list({ deal: id });
        setTasks(Array.isArray(updated) ? updated : []);
        notify({
          type: "warning",
          title: "Задачи сделки",
          message: "Задача отправлена на доработку.",
        });
      } catch (error) {
        console.error(error);
        setTaskError(error?.message || "Не удалось отправить задачу на доработку.");
      }
    },
    [id]
  );

  const approveTask = useCallback(
    async (taskId) => {
      try {
        await Tasks.update(taskId, { approval_status: "approved" });
        const updated = await Tasks.list({ deal: id });
        setTasks(Array.isArray(updated) ? updated : []);
        notify({
          type: "success",
          title: "Задачи сделки",
          message: "Задача согласована.",
        });
      } catch (error) {
        console.error(error);
        setTaskError(error?.message || "Не удалось согласовать задачу.");
      }
    },
    [id]
  );

  const rejectTask = useCallback(
    async (taskId) => {
      try {
        await Tasks.update(taskId, { approval_status: "rejected" });
        const updated = await Tasks.list({ deal: id });
        setTasks(Array.isArray(updated) ? updated : []);
        notify({
          type: "warning",
          title: "Задачи сделки",
          message: "Задача отклонена.",
        });
      } catch (error) {
        console.error(error);
        setTaskError(error?.message || "Не удалось отклонить задачу.");
      }
    },
    [id]
  );

  const resubmitTask = useCallback(
    async (taskId) => {
      try {
        await Tasks.update(taskId, { approval_status: "pending" });
        const updated = await Tasks.list({ deal: id });
        setTasks(Array.isArray(updated) ? updated : []);
        notify({
          type: "info",
          title: "Задачи сделки",
          message: "Задача отправлена на согласование.",
        });
      } catch (error) {
        console.error(error);
        setTaskError(error?.message || "Не удалось отправить задачу на согласование.");
      }
    },
    [id]
  );
  if (loadingDeal) {
    return (
      <div className="page">
        <button className="btn link" type="button" onClick={() => navigate(-1)}>
          Назад
        </button>
        <div className="card">
          <div className="table-placeholder">Загружаем данные сделки…</div>
        </div>
      </div>
    );
  }

  if (!deal) {
    return (
      <div className="page">
        <button className="btn link" type="button" onClick={() => navigate(-1)}>
          Назад
        </button>
        <div className="card">
          <div className="error-banner">
            {dealError || "Сделка недоступна или была удалена."}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="page deal-detail-page">
      <div className="page-header">
        <div>
          <button className="btn link" type="button" onClick={() => navigate(-1)}>
            Назад
          </button>
          <h1 className="page-title">
            {deal.title} <span className="deal-id">#{deal.identifier}</span>
          </h1>
          <p className="page-subtitle">
            {deal.company?.name || "-"} · Ответственный: {responsibleName}
          </p>
        </div>
        <div className="status-badge">
          {deal.status_display || STATUS_LABELS[deal.status] || "Без статуса"}
        </div>
      </div>

      {dealError && <div className="error-banner">{dealError}</div>}

      <div className="card detail-card">
        <h2 className="card-title">Информация о сделке</h2>
        <div className="detail-grid">
          <div className="detail-item">
            <div className="detail-label">Компания</div>
            <div className="detail-value">{deal.company?.name || "-"}</div>
          </div>
          <div className="detail-item">
            <div className="detail-label">Вид работ</div>
            <div className="detail-value">
              {deal.type_of_work
                ? `${deal.type_of_work.code} — ${deal.type_of_work.title}`
                : "-"}
            </div>
          </div>
          <div className="detail-item">
            <div className="detail-label">Стадия</div>
            <div className="detail-value">{deal.stage?.name || "-"}</div>
          </div>
          <div className="detail-item">
            <div className="detail-label">Ответственный</div>
            <div className="detail-value">{responsibleName}</div>
          </div>
          <div className="detail-item">
            <div className="detail-label">Статус</div>
            <div className="detail-value">
              {deal.status_display || STATUS_LABELS[deal.status] || "-"}
            </div>
          </div>
          <div className="detail-item">
            <div className="detail-label">Источник</div>
            <div className="detail-value">
              {deal.source_display || deal.source || "-"}
            </div>
          </div>
          <div className="detail-item">
            <div className="detail-label">Сумма</div>
            <div className="detail-value">
              {formatAmount(deal.amount, deal.currency)}
            </div>
          </div>
          <div className="detail-item">
            <div className="detail-label">План бюджет</div>
            <div className="detail-value">
              {formatAmount(deal.budget_plan, deal.currency)}
            </div>
          </div>
          <div className="detail-item">
            <div className="detail-label">Факт бюджет</div>
            <div className="detail-value">
              {formatAmount(deal.budget_fact, deal.currency)}
            </div>
          </div>
          <div className="detail-item">
            <div className="detail-label">Следующее действие</div>
            <div className="detail-value">
              {formatDate(deal.next_action_date)}
            </div>
          </div>
          <div className="detail-item">
            <div className="detail-label">Создана</div>
            <div className="detail-value">{formatDateTime(deal.created_at)}</div>
          </div>
          <div className="detail-item">
            <div className="detail-label">Обновлена</div>
            <div className="detail-value">{formatDateTime(deal.updated_at)}</div>
          </div>
        </div>
      </div>
      <div className="card detail-card">
        <h2 className="card-title">Дополнительные сведения</h2>
        <div className="detail-grid">
          <div className="detail-item">
            <div className="detail-label">Категория</div>
            <div className="detail-value">{categoryLabel}</div>
          </div>
          <div className="detail-item">
            <div className="detail-label">Краткое описание</div>
            <div className="detail-value">{deal.summary || "—"}</div>
          </div>
          <div className={nextReportItemClass}>
            <div className="detail-label">Следующий отчёт</div>
            <div className="detail-value">
              {nextReportDueValue}
              <span className={reportPillClass}>
                {isReportOverdue
                  ? `Просрочено на ${reportOverdueDays} дн.`
                  : `Интервал ${reportIntervalDays} дн.`}
              </span>
            </div>
          </div>
          <div className="detail-item">
            <div className="detail-label">Последний отчёт</div>
            <div className="detail-value">{lastReportValue}</div>
          </div>
          <div className="detail-item">
            <div className="detail-label">Запуск модуля 2</div>
            <div className="detail-value">{contractProcessValue}</div>
          </div>
          <div className="detail-item">
            <div className="detail-label">В архиве</div>
            <div className="detail-value">{archivedValue}</div>
          </div>
        </div>
      </div>
      <div className="card detail-card">
        <div className="detail-column-header">
          <h2>Бюджет сделки</h2>
          <div className="detail-actions">
            <span className="detail-count">{budgetItems.length}</span>
            {canManageBudget && (
              <button
                className="btn link"
                type="button"
                onClick={() => openBudgetModal()}
                disabled={budgetSaving}
              >
                Добавить строку
              </button>
            )}
          </div>
        </div>
        <div className="table-wrap compact">
          <table className="table">
            <thead>
              <tr>
                <th>Статья</th>
                <th>План</th>
                <th>Факт</th>
                <th>Валюта</th>
                <th>Примечание</th>
                <th>Файл</th>
                <th>Действия</th>
              </tr>
            </thead>
            <tbody>
              {budgetItems.length === 0 ? (
                <tr>
                  <td colSpan={7} className="table-placeholder">
                    Бюджет ещё не заполнен.
                  </td>
                </tr>
              ) : (
                budgetItems.map((item) => {
                  const planValue =
                    item.amount_plan !== null && item.amount_plan !== undefined
                      ? formatAmount(item.amount_plan, item.currency)
                      : "—";
                  const factValue =
                    item.amount_fact !== null && item.amount_fact !== undefined
                      ? formatAmount(item.amount_fact, item.currency)
                      : "—";
                  return (
                    <tr key={item.id}>
                      <td>{item.article?.title || item.article?.code || "—"}</td>
                      <td>{planValue}</td>
                      <td>{factValue}</td>
                      <td>{item.currency || deal.currency}</td>
                      <td>{item.note || "—"}</td>
                      <td>
                        {item.attachment_url ? (
                          <a
                            href={item.attachment_url}
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            Скачать
                          </a>
                        ) : (
                          "—"
                        )}
                      </td>
                      <td>
                        {canManageBudget ? (
                          <div className="table-actions">
                            <button
                              className="btn link"
                              type="button"
                              onClick={() => openBudgetModal(item)}
                              disabled={budgetSaving}
                            >
                              Редактировать
                            </button>
                            <button
                              className="btn link danger"
                              type="button"
                              onClick={() => handleBudgetDelete(item.id)}
                              disabled={budgetSaving}
                            >
                              Удалить
                            </button>
                          </div>
                        ) : (
                          "—"
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
            <tfoot>
              <tr>
                <td>Итого</td>
                <td>{formatAmount(deal.budget_plan, deal.currency)}</td>
                <td>{formatAmount(deal.budget_fact, deal.currency)}</td>
                <td>{deal.currency}</td>
                <td colSpan={3} />
              </tr>
            </tfoot>
          </table>
        </div>
      </div>
      <div className="card detail-card">
        <div className="detail-column-header">
          <h2>Согласование бюджета</h2>
          <div className="detail-actions">
            <span className="pill pill-muted">{approvalStatusLabel}</span>
            <button
              className="btn link"
              type="button"
              onClick={refreshBudgetApproval}
              disabled={approvalLoading}
            >
              Обновить
            </button>
          </div>
        </div>
        {approvalError && <div className="error-banner">{approvalError}</div>}
        {approvalLoading ? (
          <div className="status muted">Загрузка данных согласования…</div>
        ) : budgetApproval ? (
          <div className="approval-section">
            <ul className="approval-steps-list">
              {budgetApproval.steps.map((step) => {
                const approverName = step.approver
                  ? fullName(step.approver)
                  : "-";
                const stepTitle = step.title || approverName;
                const isCurrent = step.status === "in_progress";
                const commentValue = decisionComments[step.id] || "";
                const canAct =
                  isCurrent &&
                  (step.approver?.username === currentUsername || canManageBudget);

                return (
                  <li
                    key={step.id}
                    className={`approval-step ${isCurrent ? "current" : ""}`}
                  >
                    <div className="approval-step-header">
                      <div>
                        <strong>{stepTitle}</strong>
                        <span className="approval-step-sub">
                          {approverName}
                          {step.is_final ? " · финальный шаг" : ""}
                        </span>
                      </div>
                      <span className="pill pill-muted">
                        {step.status_display || step.status || "-"}
                      </span>
                    </div>
                    {step.decided_at && (
                      <div className="approval-step-meta">
                        Решение: {formatDateTime(step.decided_at)}
                      </div>
                    )}
                    {step.comment && (
                      <div className="approval-step-comment">
                        <span className="approval-step-comment-label">
                          Комментарий:
                        </span>
                        <span>{step.comment}</span>
                      </div>
                    )}
                    {canAct && (
                      <div className="approval-step-actions">
                        <textarea
                          className="textarea"
                          rows={2}
                          placeholder="Добавьте комментарий"
                          value={commentValue}
                          onChange={(event) =>
                            handleDecisionCommentChange(
                              step.id,
                              event.target.value
                            )
                          }
                          disabled={decisionSubmitting}
                        />
                        <div className="btn-group">
                          <button
                            className="btn primary"
                            type="button"
                            onClick={() => handleDecision(step.id, "approve")}
                            disabled={decisionSubmitting}
                          >
                            {decisionSubmitting ? "Сохраняем…" : "Согласовать"}
                          </button>
                          <button
                            className="btn danger"
                            type="button"
                            onClick={() => handleDecision(step.id, "return")}
                            disabled={decisionSubmitting}
                          >
                            Вернуть
                          </button>
                        </div>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
            {budgetApproval.status === "returned" && (
              <div className="info-banner">
                {budgetApproval.last_comment
                  ? `Комментарий по возврату: ${budgetApproval.last_comment}`
                  : "Процесс возвращён на доработку. Обновите план и запустите согласование повторно."}
              </div>
            )}
            {canStartApproval && approvalStartForm}
          </div>
        ) : (
          approvalStartForm
        )}
      </div>
      <div className="detail-columns">
        <div className="card detail-column">
          <div className="detail-column-header">
            <h2>Отчёты по сделке</h2>
            <div className="detail-actions">
              <span className="detail-count">{reports.length}</span>
              <button
                className="btn link"
                type="button"
                onClick={openReportModal}
                disabled={reportsLoading || reportSaving}
              >
                Добавить отчёт
              </button>
            </div>
          </div>


          {reportsError && <div className="error-banner">{reportsError}</div>}
          <div className={reportStatusClass}>
            Следующий отчёт: <strong>{nextReportDueValue}</strong>
            {isReportOverdue
              ? ` - Просрочено на ${reportOverdueDays} дн.`
              : ` - Интервал ${reportIntervalDays} дн.`
            }
          </div>


          <div className="table-wrap compact">
            <table className="table">
              <thead>
                <tr>
                  <th>Дата</th>
                  <th>Комментарий</th>
                  <th>Стадия</th>
                  <th>Период</th>
                  <th>Автор</th>
                  <th>Следующий отчёт</th>
                </tr>
              </thead>
              <tbody>
                {reportsLoading ? (
                  <tr>
                    <td colSpan={6} className="table-placeholder">
                      Загрузка отчётов…
                    </td>
                  </tr>
                ) : reports.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="table-placeholder">
                      Отчёты ещё не создавались.
                    </td>
                  </tr>
                ) : (
                  reports.map((report) => (
                    <tr key={report.id}>
                      <td>{formatDateTime(report.created_at)}</td>
                      <td>{report.comment || "-"}</td>
                      <td>{report.stage?.name || "-"}</td>
                      <td>
                        {formatReportPeriod(
                          report.contract_year,
                          report.contract_quarter
                        )}
                      </td>
                      <td>
                        {report.created_by ? fullName(report.created_by) : "-"}
                      </td>
                      <td>
                        {report.next_due_at
                          ? formatDateTime(report.next_due_at)
                          : "-"}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="card detail-column">
          <div className="detail-column-header">
            <h2>Коммуникации</h2>
            <span className="detail-count">{timeline.length}</span>
          </div>

          {interactionError && (
            <div className="error-banner">{interactionError}</div>
          )}

          <form className="detail-form" onSubmit={submitInteraction}>
            <div className="form-row">
              <label>
                Тип
                <select
                  className="select"
                  value={interactionForm.kind}
                  onChange={(event) =>
                    setInteractionForm((prev) => ({
                      ...prev,
                      kind: event.target.value,
                    }))
                  }
                  disabled={savingInteraction}
                >
                  {INTERACTION_KINDS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Дата
                <input
                  className="input"
                  type="datetime-local"
                  value={interactionForm.happened_at}
                  onChange={(event) =>
                    setInteractionForm((prev) => ({
                      ...prev,
                      happened_at: event.target.value,
                    }))
                  }
                  disabled={savingInteraction}
                />
              </label>
            </div>
            <label>
              Комментарий
              <textarea
                className="textarea"
                rows={3}
                value={interactionForm.note}
                onChange={(event) =>
                  setInteractionForm((prev) => ({
                    ...prev,
                    note: event.target.value,
                  }))
                }
                placeholder="Кратко опишите результат коммуникации"
                disabled={savingInteraction}
              />
            </label>
            <button className="btn primary" type="submit" disabled={savingInteraction}>
              {savingInteraction ? "Сохраняем…" : "Добавить запись"}
            </button>
          </form>

          <ul className="timeline">
            {timeline.map((item) => (
              <li key={item.id} className="timeline-item">
                <div className="timeline-meta">
                  <span className={`badge badge-${item.kind}`}>
                    {item.human_kind || item.kind}
                  </span>
                  <span>{formatDateTime(item.happened_at)}</span>
                  <span className="timeline-author">{item.author}</span>
                </div>
                <div className="timeline-note">{item.note || "-"}</div>
              </li>
            ))}
            {timeline.length === 0 && (
              <li className="timeline-empty">
                Коммуникации ещё не добавлены. Зафиксируйте первый контакт, чтобы начать историю.
              </li>
            )}
          </ul>
        </div>
      </div>
      <div className="card">
        <div className="detail-column-header">
          <h2>Задачи по сделке</h2>
          <span className="detail-count">{tasks.length}</span>
        </div>

        {taskError && <div className="error-banner">{taskError}</div>}

        <form className="detail-form" onSubmit={submitTask}>
          <div className="form-row">
            <label>
              Название
              <input
                className="input"
                type="text"
                required
                value={taskForm.title}
                onChange={(event) =>
                  setTaskForm((prev) => ({
                    ...prev,
                    title: event.target.value,
                  }))
                }
                placeholder="Что нужно сделать?"
                disabled={savingTask}
              />
            </label>
            <label>
              Срок
              <input
                className="input"
                type="date"
                value={taskForm.deadline}
                onChange={(event) =>
                  setTaskForm((prev) => ({
                    ...prev,
                    deadline: event.target.value,
                  }))
                }
                disabled={savingTask}
              />
            </label>
            <label>
              Ответственный
              <select
                className="select"
                value={taskForm.assigned_to}
                onChange={(event) =>
                  setTaskForm((prev) => ({
                    ...prev,
                    assigned_to: event.target.value,
                  }))
                }
                disabled={savingTask}
              >
                <option value="">Не назначено</option>
                {(assignableUsers.length ? assignableUsers : users).map((user) => (
                  <option key={user.id} value={user.id}>
                    {fullName(user)}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <button className="btn primary" type="submit" disabled={savingTask}>
            {savingTask ? "Сохраняем…" : "Добавить задачу"}
          </button>
        </form>

        <div className="table-wrap compact">
          <table className="table tasks-table">
            <thead>
              <tr>
                <th>Название</th>
                <th>Срок</th>
                <th>Исполнитель</th>
                <th>Статус</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {tasks.length === 0 ? (
                <tr>
                  <td colSpan={5} className="table-placeholder">
                    Задачи ещё не созданы.
                  </td>
                </tr>
              ) : (
                tasks.map((task) => {
                  const isCreator = task.created_by === currentUserId;
                  const isAssignee = task.assigned_to === currentUserId;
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
                      <td className="task-title-cell" title={task.title}>
                        {task.title}
                      </td>
                      <td>{formatDate(task.deadline)}</td>
                      <td>{task.assignee_name || "-"}</td>
                      <td>
                        {isPending ? (
                          <span className="pill pill-muted">На согласовании</span>
                        ) : isApprovalRejected ? (
                          <span className="pill pill-red">Отклонено</span>
                        ) : task.is_done ? (
                          <span className="pill pill-green">Готово</span>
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
                            {canRequestReview && isAssignee && !isTaskApprover && (
                              <button
                                className="btn link"
                                type="button"
                                onClick={() => requestTaskReview(task.id)}
                              >
                                Завершить (на проверку)
                              </button>
                            )}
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
                            {isApprovalRejected && (isCreator || isTaskApprover) && (
                              <button
                                className="btn link"
                                type="button"
                                onClick={() => resubmitTask(task.id)}
                              >
                                На согласование
                              </button>
                            )}
                            {canClose && (
                              <>
                                <button
                                  className="btn link"
                                  type="button"
                                  onClick={() => markTaskDone(task.id)}
                                >
                                  Закрыть
                                </button>
                                {task.review_requested && (
                                  <button
                                    className="btn link"
                                    type="button"
                                    onClick={() => rejectTaskReview(task.id)}
                                  >
                                    На доработку
                                  </button>
                                )}
                              </>
                            )}
                            {canRequestReview &&
                              isAssignee &&
                              !isTaskApprover &&
                              isApproved &&
                              task.review_rejected && (
                                <button
                                  className="btn link"
                                  type="button"
                                  onClick={() => requestTaskReview(task.id)}
                                >
                                  Повторно на проверку
                                </button>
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
        open={reportModalOpen}
        onClose={closeReportModal}
        title="Новый отчёт по сделке"
        footer={
          <div className="modal-actions">
            <button
              className="btn"
              type="button"
              onClick={closeReportModal}
              disabled={reportSaving}
            >
              Отмена
            </button>
            <button
              className="btn primary"
              type="submit"
              form="deal-report-form"
              disabled={reportSaving}
            >
              {reportSaving ? "Сохраняем…" : "Сохранить"}
            </button>
          </div>
        }
      >
        <form
          id="deal-report-form"
          className="detail-form"
          onSubmit={submitReport}
        >
          <label>
            Комментарий
            <textarea
              className="textarea"
              rows={4}
              required
              value={reportForm.comment}
              onChange={(event) =>
                handleReportChange("comment", event.target.value)
              }
              placeholder="Опишите текущий статус и следующие шаги"
            />
          </label>
          <label>
            Стадия сделки
            <select
              className="select"
              value={reportForm.stage}
              onChange={(event) =>
                handleReportChange("stage", event.target.value)
              }
            >
              <option value="">Без изменений</option>
              {stages.map((stage) => (
                <option key={stage.id} value={stage.id}>
                  {stage.name}
                </option>
              ))}
            </select>
          </label>
          <div className="form-row">
            <label>
              Год
              <input
                className="input"
                type="number"
                min={2000}
                max={2100}
                value={reportForm.contract_year}
                onChange={(event) =>
                  handleReportChange("contract_year", event.target.value)
                }
              />
            </label>
            <label>
              Квартал
              <select
                className="select"
                value={reportForm.contract_quarter}
                onChange={(event) =>
                  handleReportChange("contract_quarter", event.target.value)
                }
              >
                {QUARTER_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
          </div>
          {reportsError && <div className="error-banner">{reportsError}</div>}
        </form>
      </Modal>

      <Modal
        open={budgetModalOpen}
        onClose={budgetSaving ? undefined : closeBudgetModal}
        title={budgetEditingId ? "Редактирование строки бюджета" : "Новая строка бюджета"}
        footer={
          <div className="modal-actions">
            <button
              className="btn"
              type="button"
              onClick={closeBudgetModal}
              disabled={budgetSaving}
            >
              Отмена
            </button>
            <button
              className="btn primary"
              type="submit"
              form="budget-item-form"
              disabled={budgetSaving}
            >
              {budgetSaving ? "Сохраняем…" : "Сохранить"}
            </button>
          </div>
        }
      >
        <form id="budget-item-form" className="detail-form" onSubmit={submitBudgetItem}>
          <label>
            Статья
            {budgetArticles.length === 0 ? (
              <div className="info-banner">Не найдено статей бюджета. Добавьте их в справочнике.</div>
            ) : (
              <select
                className="select"
                value={budgetForm.article}
                onChange={(event) => handleBudgetFieldChange("article", event.target.value)}
                required
              >
                <option value="">Выберите статью</option>
                {budgetArticles.map((article) => (
                  <option key={article.id} value={article.id}>
                    {article.title}
                  </option>
                ))}
              </select>
            )}
          </label>
          <div className="form-row">
            <label>
              Плановая сумма
              <input
                className="input"
                type="number"
                step="0.01"
                min="0"
                required
                value={budgetForm.amount_plan}
                onChange={(event) => handleBudgetFieldChange("amount_plan", event.target.value)}
              />
            </label>
            <label>
              Фактическая сумма
              <input
                className="input"
                type="number"
                step="0.01"
                min="0"
                value={budgetForm.amount_fact}
                onChange={(event) => handleBudgetFieldChange("amount_fact", event.target.value)}
              />
            </label>
          </div>
          <div className="form-row">
            <label>
              Валюта
              <select
                className="select"
                value={budgetForm.currency}
                onChange={(event) => handleBudgetFieldChange("currency", event.target.value)}
              >
                {CURRENCY_OPTIONS.map((currency) => (
                  <option key={currency} value={currency}>
                    {currency}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Вложение
              <input className="input" type="file" onChange={handleBudgetFileChange} />
            </label>
          </div>
          <label>
            Примечание
            <textarea
              className="textarea"
              rows={3}
              value={budgetForm.note}
              onChange={(event) => handleBudgetFieldChange("note", event.target.value)}
              placeholder="Комментарий к статье бюджета"
            />
          </label>
          {budgetError && <div className="error-banner">{budgetError}</div>}
        </form>
      </Modal>

      <Modal
        open={documentModalOpen}
        onClose={documentSaving ? undefined : closeDocumentModal}
        title={documentEditingId ? "Редактировать документ" : "Новый документ"}
        footer={
          <div className="modal-actions">
            <button className="btn" type="button" onClick={closeDocumentModal} disabled={documentSaving}>
              Закрыть
            </button>
            <button
              className="btn primary"
              type="submit"
              form="deal-document-form"
              disabled={documentSaving}
            >
              {documentSaving ? "Сохраняем…" : "Сохранить"}
            </button>
          </div>
        }
      >
        <form id="deal-document-form" className="detail-form" onSubmit={submitDocument}>
          <label>
            Название *
            <input
              className="input"
              required
              value={documentForm.title}
              onChange={(event) => handleDocumentFieldChange("title", event.target.value)}
              placeholder="Например, договор или акт"
            />
          </label>
          <label>
            Описание
            <textarea
              className="textarea"
              rows={3}
              value={documentForm.description}
              onChange={(event) => handleDocumentFieldChange("description", event.target.value)}
              placeholder="Комментарий к документу"
            />
          </label>
          <label>
            Файл {documentEditingId ? "(оставьте пустым, чтобы не менять)" : "*"}
            <input
              className="input"
              type="file"
              onChange={handleDocumentFileChange}
              required={!documentEditingId}
            />
          </label>
          {documentsError && <div className="error-banner">{documentsError}</div>}
        </form>
      </Modal>

      <Modal
        open={closeModalOpen}
        onClose={closeSaving ? undefined : closeCloseModal}
        title="Закрытие сделки"
        footer={
          <div className="modal-actions">
            <button className="btn" type="button" onClick={closeCloseModal} disabled={closeSaving}>
              Отмена
            </button>
            <button className="btn primary" type="submit" form="close-deal-form" disabled={closeSaving}>
              {closeSaving ? "Сохраняем…" : "Закрыть"}
            </button>
          </div>
        }
      >
        <form id="close-deal-form" className="detail-form" onSubmit={submitCloseDeal}>
          <label>
            Статус
            <select
              className="select"
              value={closeForm.status}
              onChange={(event) => handleCloseFormChange("status", event.target.value)}
            >
              {CLOSE_STATUS_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
          <label>
            Стадия (необязательно)
            <select
              className="select"
              value={closeForm.stage}
              onChange={(event) => handleCloseFormChange("stage", event.target.value)}
            >
              <option value="">Без изменений</option>
              {stages.map((stage) => (
                <option key={stage.id} value={stage.id}>
                  {stage.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Комментарий
            <textarea
              className="textarea"
              rows={4}
              value={closeForm.comment}
              onChange={(event) => handleCloseFormChange("comment", event.target.value)}
              placeholder="Отметьте итоговые выводы"
            />
          </label>
          {closeError && <div className="error-banner">{closeError}</div>}
        </form>
      </Modal>

      <Modal
        open={returnModalOpen}
        onClose={returnSaving ? undefined : closeReturnModal}
        title="Возврат сделки на доработку"
        footer={
          <div className="modal-actions">
            <button className="btn" type="button" onClick={closeReturnModal} disabled={returnSaving}>
              Отмена
            </button>
            <button className="btn primary" type="submit" form="return-deal-form" disabled={returnSaving}>
              {returnSaving ? "Отправляем…" : "Отправить"}
            </button>
          </div>
        }
      >
        <form id="return-deal-form" className="detail-form" onSubmit={submitReturnDeal}>
          <label>
            Стадия (необязательно)
            <select
              className="select"
              value={returnForm.stage}
              onChange={(event) => handleReturnFormChange("stage", event.target.value)}
            >
              <option value="">Как есть</option>
              {stages.map((stage) => (
                <option key={stage.id} value={stage.id}>
                  {stage.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Комментарий
            <textarea
              className="textarea"
              rows={4}
              value={returnForm.comment}
              onChange={(event) => handleReturnFormChange("comment", event.target.value)}
              required
              placeholder="Опишите, что нужно доработать"
            />
          </label>
          {returnError && <div className="error-banner">{returnError}</div>}
        </form>
      </Modal>

    </div>
  );
}
