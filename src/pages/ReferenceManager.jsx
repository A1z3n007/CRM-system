import { useCallback, useEffect, useState } from "react";
import Modal from "../components/Modal.jsx";
import { Reference } from "../api/client";
import { useRoles } from "../hooks/useRoles";
import { useNotifications } from "../hooks/useNotifications";

function AccessDenied() {
  return (
    <div className="page">
      <section className="card" data-animate="fade-up">
        <h1 className="card-title">Недостаточно прав</h1>
        <p className="card-subtitle">
          Управление справочниками доступно только администраторам и руководителям. Обратитесь к
          администратору, чтобы получить доступ.
        </p>
      </section>
    </div>
  );
}

export default function ReferenceManager() {
  const { canEditReferences } = useRoles();
  const { notify } = useNotifications();

  const [types, setTypes] = useState([]);
  const [articles, setArticles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [typeModalOpen, setTypeModalOpen] = useState(false);
  const [typeForm, setTypeForm] = useState({ id: null, code: "", title: "" });

  const [articleModalOpen, setArticleModalOpen] = useState(false);
  const [articleForm, setArticleForm] = useState({
    id: null,
    code: "",
    title: "",
    order: "",
    is_active: true,
  });

  const loadReference = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [typeRows, articleRows] = await Promise.all([
        Reference.typesOfWork(),
        Reference.budgetArticles({ all: 1 }),
      ]);
      setTypes(typeRows);
      setArticles(articleRows);
    } catch (err) {
      console.error(err);
      setError(err?.message || "Не удалось загрузить справочники.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (canEditReferences) {
      loadReference();
    }
  }, [canEditReferences, loadReference]);

  const openTypeModal = useCallback((record = null) => {
    if (record) {
      setTypeForm({ id: record.id, code: record.code || "", title: record.title || "" });
    } else {
      setTypeForm({ id: null, code: "", title: "" });
    }
    setTypeModalOpen(true);
  }, []);

  const openArticleModal = useCallback((record = null) => {
    if (record) {
      setArticleForm({
        id: record.id,
        code: record.code || "",
        title: record.title || "",
        order: record.order ?? "",
        is_active: Boolean(record.is_active ?? true),
      });
    } else {
      setArticleForm({
        id: null,
        code: "",
        title: "",
        order: "",
        is_active: true,
      });
    }
    setArticleModalOpen(true);
  }, []);

  const handleTypeSubmit = useCallback(
    async (event) => {
      event.preventDefault();
      try {
        const payload = {
          code: typeForm.code.trim(),
          title: typeForm.title.trim(),
        };
        if (!payload.code || !payload.title) {
          notify({ type: "warning", title: "Тип работ", message: "Заполните код и название." });
          return;
        }
        if (typeForm.id) {
          await Reference.updateTypeOfWork(typeForm.id, payload);
          notify({ type: "success", title: "Тип работ", message: "Запись обновлена." });
        } else {
          await Reference.createTypeOfWork(payload);
          notify({ type: "success", title: "Тип работ", message: "Запись создана." });
        }
        setTypeModalOpen(false);
        loadReference();
      } catch (err) {
        console.error(err);
        notify({
          type: "error",
          title: "Тип работ",
          message: err?.message || "Не удалось сохранить запись.",
        });
      }
    },
    [loadReference, notify, typeForm]
  );

  const handleArticleSubmit = useCallback(
    async (event) => {
      event.preventDefault();
      try {
        const payload = {
          code: articleForm.code.trim(),
          title: articleForm.title.trim(),
          order: articleForm.order === "" ? null : Number(articleForm.order),
          is_active: Boolean(articleForm.is_active),
        };
        if (!payload.code || !payload.title) {
          notify({
            type: "warning",
            title: "Статья бюджета",
            message: "Заполните код и название.",
          });
          return;
        }
        if (articleForm.id) {
          await Reference.updateBudgetArticle(articleForm.id, payload);
          notify({ type: "success", title: "Статья бюджета", message: "Запись обновлена." });
        } else {
          await Reference.createBudgetArticle(payload);
          notify({ type: "success", title: "Статья бюджета", message: "Запись создана." });
        }
        setArticleModalOpen(false);
        loadReference();
      } catch (err) {
        console.error(err);
        notify({
          type: "error",
          title: "Статья бюджета",
          message: err?.message || "Не удалось сохранить запись.",
        });
      }
    },
    [articleForm, loadReference, notify]
  );

  const confirmDeleteType = useCallback(
    async (record) => {
      if (!window.confirm(`Удалить тип работ «${record.title}»?`)) {
        return;
      }
      try {
        await Reference.deleteTypeOfWork(record.id);
        notify({ type: "success", title: "Тип работ", message: "Запись удалена." });
        loadReference();
      } catch (err) {
        console.error(err);
        notify({
          type: "error",
          title: "Тип работ",
          message: err?.message || "Не удалось удалить запись.",
        });
      }
    },
    [loadReference, notify]
  );

  const confirmDeleteArticle = useCallback(
    async (record) => {
      if (!window.confirm(`Удалить статью «${record.title}»?`)) {
        return;
      }
      try {
        await Reference.deleteBudgetArticle(record.id);
        notify({ type: "success", title: "Статья бюджета", message: "Запись удалена." });
        loadReference();
      } catch (err) {
        console.error(err);
        notify({
          type: "error",
          title: "Статья бюджета",
          message: err?.message || "Не удалось удалить запись.",
        });
      }
    },
    [loadReference, notify]
  );

  if (!canEditReferences) {
    return <AccessDenied />;
  }

  return (
    <div className="page">
      <header className="page-header" data-animate="fade-up">
        <div>
          <h1 className="page-title">Справочники</h1>
          <p className="page-subtitle">Типы работ и статьи бюджета для быстрого редактирования.</p>
        </div>
        <button className="btn" type="button" onClick={loadReference} disabled={loading}>
          Обновить
        </button>
      </header>

      {error && (
        <section className="card error-banner" data-animate="fade-up">
          {error}
        </section>
      )}

      <section className="card" data-animate="fade-up">
        <div className="detail-column-header">
          <h2>Типы работ</h2>
          <button className="btn primary" type="button" onClick={() => openTypeModal()}>
            Добавить тип
          </button>
        </div>
        <div className="table-wrap compact">
          <table className="table">
            <thead>
              <tr>
                <th>Код</th>
                <th>Название</th>
                <th>Действия</th>
              </tr>
            </thead>
            <tbody>
              {types.length === 0 ? (
                <tr>
                  <td colSpan={3} className="table-placeholder">
                    {loading ? "Загружаем..." : "Нет данных."}
                  </td>
                </tr>
              ) : (
                types.map((type) => (
                  <tr key={type.id}>
                    <td>{type.code}</td>
                    <td>{type.title}</td>
                    <td>
                      <div className="table-actions">
                        <button className="btn link" type="button" onClick={() => openTypeModal(type)}>
                          Изменить
                        </button>
                        <button
                          className="btn link danger"
                          type="button"
                          onClick={() => confirmDeleteType(type)}
                        >
                          Удалить
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      <section className="card" data-animate="fade-up">
        <div className="detail-column-header">
          <h2>Статьи бюджета</h2>
          <button className="btn primary" type="button" onClick={() => openArticleModal()}>
            Добавить статью
          </button>
        </div>
        <div className="table-wrap compact">
          <table className="table">
            <thead>
              <tr>
                <th>Код</th>
                <th>Название</th>
                <th>Порядок</th>
                <th>Статус</th>
                <th>Действия</th>
              </tr>
            </thead>
            <tbody>
              {articles.length === 0 ? (
                <tr>
                  <td colSpan={5} className="table-placeholder">
                    {loading ? "Загружаем..." : "Нет данных."}
                  </td>
                </tr>
              ) : (
                articles.map((article) => (
                  <tr key={article.id}>
                    <td>{article.code}</td>
                    <td>{article.title}</td>
                    <td>{article.order ?? "-"}</td>
                    <td>
                      <span className={`pill ${article.is_active ? "pill-success" : "pill-muted"}`}>
                        {article.is_active ? "Активна" : "Скрыта"}
                      </span>
                    </td>
                    <td>
                      <div className="table-actions">
                        <button className="btn link" type="button" onClick={() => openArticleModal(article)}>
                          Изменить
                        </button>
                        <button
                          className="btn link danger"
                          type="button"
                          onClick={() => confirmDeleteArticle(article)}
                        >
                          Удалить
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      <Modal
        open={typeModalOpen}
        onClose={() => setTypeModalOpen(false)}
        title={typeForm.id ? "Изменить тип работ" : "Новый тип работ"}
        footer={
          <div className="modal-actions">
            <button className="btn" type="button" onClick={() => setTypeModalOpen(false)}>
              Отмена
            </button>
            <button className="btn primary" type="submit" form="type-form">
              Сохранить
            </button>
          </div>
        }
      >
        <form id="type-form" className="detail-form" onSubmit={handleTypeSubmit}>
          <label>
            Код *
            <input
              className="input"
              value={typeForm.code}
              maxLength={10}
              onChange={(event) => setTypeForm((prev) => ({ ...prev, code: event.target.value }))}
            />
          </label>
          <label>
            Название *
            <input
              className="input"
              value={typeForm.title}
              onChange={(event) => setTypeForm((prev) => ({ ...prev, title: event.target.value }))}
            />
          </label>
        </form>
      </Modal>

      <Modal
        open={articleModalOpen}
        onClose={() => setArticleModalOpen(false)}
        title={articleForm.id ? "Изменить статью" : "Новая статья бюджета"}
        footer={
          <div className="modal-actions">
            <button className="btn" type="button" onClick={() => setArticleModalOpen(false)}>
              Отмена
            </button>
            <button className="btn primary" type="submit" form="article-form">
              Сохранить
            </button>
          </div>
        }
      >
        <form id="article-form" className="detail-form" onSubmit={handleArticleSubmit}>
          <label>
            Код *
            <input
              className="input"
              value={articleForm.code}
              onChange={(event) => setArticleForm((prev) => ({ ...prev, code: event.target.value }))}
            />
          </label>
          <label>
            Название *
            <input
              className="input"
              value={articleForm.title}
              onChange={(event) => setArticleForm((prev) => ({ ...prev, title: event.target.value }))}
            />
          </label>
          <label>
            Порядок
            <input
              className="input"
              type="number"
              value={articleForm.order}
              onChange={(event) =>
                setArticleForm((prev) => ({ ...prev, order: event.target.value }))
              }
            />
          </label>
          <label className="form-checkbox">
            <input
              type="checkbox"
              checked={articleForm.is_active}
              onChange={(event) =>
                setArticleForm((prev) => ({ ...prev, is_active: event.target.checked }))
              }
            />
            Активная запись
          </label>
        </form>
      </Modal>
    </div>
  );
}

