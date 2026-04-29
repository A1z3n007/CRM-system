import { useEffect, useMemo, useState } from "react";
import Modal from "../components/Modal.jsx";
import { Users } from "../api/client";

const MIN_PASSWORD_LENGTH = 6;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const EMPTY_FORM = {
  id: null,
  username: "",
  first_name: "",
  last_name: "",
  email: "",
  password: "",
  confirm: "",
  groups: [],
  is_active: true,
};

const INITIAL_RESET_STATE = {
  open: false,
  user: null,
  password: "",
  confirm: "",
  error: "",
  saving: false,
};

export default function UserAdminPage() {
  const storedRoles = JSON.parse(localStorage.getItem("roles") || "[]");
  const currentUsername = localStorage.getItem("username") || "";
  const isAdmin = storedRoles.includes("admin");

  const [loading, setLoading] = useState(isAdmin);
  const [users, setUsers] = useState([]);
  const [groups, setGroups] = useState([]);
  const [error, setError] = useState("");

  const [formModal, setFormModal] = useState({ open: false, mode: "create" });
  const [form, setForm] = useState(EMPTY_FORM);
  const [formErrors, setFormErrors] = useState({});
  const [saving, setSaving] = useState(false);

  const [resetModal, setResetModal] = useState(INITIAL_RESET_STATE);

  useEffect(() => {
    if (!isAdmin) {
      setLoading(false);
      return;
    }

    let cancelled = false;

    async function load() {
      setLoading(true);
      setError("");
      try {
        const [userPayload, groupPayload] = await Promise.all([
          Users.list(),
          Users.groups(),
        ]);
        if (!cancelled) {
          setUsers(userPayload.rows || []);
          setGroups(groupPayload || []);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err?.message || "Не удалось загрузить список пользователей.");
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    load();
    return () => {
      cancelled = true;
    };
  }, [isAdmin]);

  const sortedUsers = useMemo(() => {
    return [...users].sort((a, b) =>
      (a.username || "").localeCompare(b.username || "", "ru", {
        sensitivity: "base",
      })
    );
  }, [users]);

  const sortedGroups = useMemo(() => {
    return [...groups].sort((a, b) =>
      (a.name || "").localeCompare(b.name || "", "ru", {
        sensitivity: "base",
      })
    );
  }, [groups]);

  function openCreateModal() {
    setFormModal({ open: true, mode: "create" });
    setForm({ ...EMPTY_FORM, groups: [] });
    setFormErrors({});
  }

  function openEditModal(user) {
    setFormModal({ open: true, mode: "edit" });
    setForm({
      id: user.id,
      username: user.username || "",
      first_name: user.first_name || "",
      last_name: user.last_name || "",
      email: user.email || "",
      password: "",
      confirm: "",
      groups: (user.groups || []).map((group) =>
        String(group?.id ?? group)
      ),
      is_active: user.is_active !== false,
    });
    setFormErrors({});
  }

  function closeFormModal() {
    setFormModal({ open: false, mode: "create" });
    setForm(EMPTY_FORM);
    setFormErrors({});
  }

  function handleFormChange(field, value) {
    setForm((prev) => ({
      ...prev,
      [field]: value,
    }));
    if (formErrors[field]) {
      setFormErrors((prev) => {
        const next = { ...prev };
        delete next[field];
        return next;
      });
    }
  }

  function toggleGroup(groupId) {
    setForm((prev) => {
      const id = String(groupId);
      const hasGroup = prev.groups.includes(id);
      return {
        ...prev,
        groups: hasGroup
          ? prev.groups.filter((value) => value !== id)
          : [...prev.groups, id],
      };
    });
  }

  function validateForm() {
    const nextErrors = {};
    if (!form.username.trim()) {
      nextErrors.username = "Логин обязателен.";
    }
    if (formModal.mode === "create" && !form.password.trim()) {
      nextErrors.password = "Пароль обязателен.";
    }
    if (form.password && form.password.length < MIN_PASSWORD_LENGTH) {
      nextErrors.password = `Пароль должен содержать не меньше ${MIN_PASSWORD_LENGTH} символов.`;
    }
    if (form.password && form.password !== form.confirm) {
      nextErrors.confirm = "Пароли не совпадают.";
    }
    if (form.email && !EMAIL_REGEX.test(form.email)) {
      nextErrors.email = "Введите корректный email.";
    }
    return nextErrors;
  }

  async function refreshUsers() {
    try {
      const payload = await Users.list();
      setUsers(payload.rows || []);
    } catch (err) {
      setError(err?.message || "Не удалось обновить список пользователей.");
    }
  }

  async function handleFormSubmit(event) {
    event.preventDefault();
    const nextErrors = validateForm();
    if (Object.keys(nextErrors).length > 0) {
      setFormErrors(nextErrors);
      return;
    }

    const payload = {
      username: form.username.trim(),
      first_name: form.first_name.trim(),
      last_name: form.last_name.trim(),
      email: form.email.trim(),
      is_active: !!form.is_active,
      groups: form.groups.map((value) => Number(value)),
    };

    if (form.password) {
      payload.password = form.password;
    }

    setSaving(true);
    try {
      if (formModal.mode === "create") {
        await Users.create(payload);
      } else {
        await Users.update(form.id, payload);
      }
      await refreshUsers();
      closeFormModal();
    } catch (err) {
      setFormErrors({
        submit: err?.message || "Не удалось сохранить данные пользователя.",
      });
    } finally {
      setSaving(false);
    }
  }

  function openResetModal(user) {
    setResetModal({
      open: true,
      user,
      password: "",
      confirm: "",
      error: "",
      saving: false,
    });
  }

  function closeResetModal() {
    setResetModal(INITIAL_RESET_STATE);
  }

  async function submitResetPassword(event) {
    event.preventDefault();
    if (!resetModal.password || resetModal.password.length < MIN_PASSWORD_LENGTH) {
      setResetModal((prev) => ({
        ...prev,
        error: `Пароль должен содержать не меньше ${MIN_PASSWORD_LENGTH} символов.`,
      }));
      return;
    }
    if (resetModal.password !== resetModal.confirm) {
      setResetModal((prev) => ({
        ...prev,
        error: "Пароли не совпадают.",
      }));
      return;
    }

    setResetModal((prev) => ({ ...prev, saving: true, error: "" }));
    try {
      await Users.resetPassword(resetModal.user.id, resetModal.password);
      closeResetModal();
    } catch (err) {
      setResetModal((prev) => ({
        ...prev,
        error: err?.message || "Не удалось обновить пароль.",
        saving: false,
      }));
    }
  }

  async function handleDelete(user) {
    if (user.username === currentUsername) {
      alert("Нельзя удалить собственный аккаунт.");
      return;
    }
    const confirmed = window.confirm(
      `Удалить пользователя «${user.username}»?`
    );
    if (!confirmed) {
      return;
    }
    try {
      await Users.remove(user.id);
      await refreshUsers();
    } catch (err) {
      alert(err?.message || "Не удалось удалить пользователя.");
    }
  }

  if (!isAdmin) {
    return (
      <div className="page">
        <div className="card">
          <h1 className="page-title">Доступ запрещён</h1>
          <p className="page-subtitle">
            Управление пользователями доступно только администраторам системы.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h1 className="page-title">Управление пользователями</h1>
          <p className="page-subtitle">
            Создавайте учётные записи, назначайте роли и управляйте доступом к CRM.
          </p>
        </div>
        <div className="page-actions">
          <button className="btn" type="button" onClick={openCreateModal}>
            Новый пользователь
          </button>
        </div>
      </div>

      {error && <div className="error-banner">{error}</div>}

      <div className="card">
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Логин</th>
                <th>Фамилия и имя</th>
                <th>Email</th>
                <th>Роли</th>
                <th>Статус</th>
                <th className="text-right">Действия</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={6} className="table-placeholder">
                    Загрузка данных…
                  </td>
                </tr>
              ) : sortedUsers.length === 0 ? (
                <tr>
                  <td colSpan={6} className="table-placeholder">
                    Пользователи не найдены.
                  </td>
                </tr>
              ) : (
                sortedUsers.map((user) => {
                  const roleTitles = (user.groups || []).map((item) =>
                    typeof item === "string" ? item : item?.name
                  );
                  return (
                    <tr key={user.id}>
                      <td>{user.username}</td>
                      <td>
                        {[user.last_name, user.first_name]
                          .filter(Boolean)
                          .join(" ") || "—"}
                      </td>
                      <td>{user.email || "—"}</td>
                      <td>{roleTitles.filter(Boolean).join(", ") || "—"}</td>
                      <td>
                        <span className={`pill ${user.is_active ? "pill-green" : "pill-red"}`}>
                          {user.is_active ? "Активен" : "Заблокирован"}
                        </span>
                      </td>
                      <td>
                        <div className="table-actions">
                          <button
                            className="btn link"
                            type="button"
                            onClick={() => openEditModal(user)}
                          >
                            Редактировать
                          </button>
                          <button
                            className="btn link"
                            type="button"
                            onClick={() => openResetModal(user)}
                          >
                            Сбросить пароль
                          </button>
                          <button
                            className="btn link danger"
                            type="button"
                            onClick={() => handleDelete(user)}
                          >
                            Удалить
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
        open={formModal.open}
        onClose={saving ? undefined : closeFormModal}
        title={
          formModal.mode === "create"
            ? "Новый пользователь"
            : "Редактирование пользователя"
        }
        size="lg"
        footer={
          <div className="modal-actions">
            <button
              className="btn"
              type="button"
              onClick={closeFormModal}
              disabled={saving}
            >
              Отменить
            </button>
            <button
              className="btn primary"
              type="submit"
              form="user-manage-form"
              disabled={saving}
            >
              {saving ? "Сохраняем…" : "Сохранить"}
            </button>
          </div>
        }
      >
        <form id="user-manage-form" className="detail-form" onSubmit={handleFormSubmit}>
          <div className="form-row">
            <label>
              Логин *
              <input
                className="input"
                value={form.username}
                onChange={(event) => handleFormChange("username", event.target.value)}
                placeholder="username"
              />
              {formErrors.username && (
                <div className="error-text">{formErrors.username}</div>
              )}
            </label>
            <label>
              Email
              <input
                className="input"
                type="email"
                value={form.email}
                onChange={(event) => handleFormChange("email", event.target.value)}
                placeholder="mail@example.com"
              />
              {formErrors.email && (
                <div className="error-text">{formErrors.email}</div>
              )}
            </label>
          </div>

          <div className="form-row">
            <label>
              Имя
              <input
                className="input"
                value={form.first_name}
                onChange={(event) => handleFormChange("first_name", event.target.value)}
                placeholder="Имя"
              />
            </label>
            <label>
              Фамилия
              <input
                className="input"
                value={form.last_name}
                onChange={(event) => handleFormChange("last_name", event.target.value)}
                placeholder="Фамилия"
              />
            </label>
          </div>

          <div className="form-row">
            <label>
              Пароль{formModal.mode === "edit" ? " (необязательно)" : " *"}
              <input
                className="input"
                type="password"
                value={form.password}
                onChange={(event) => handleFormChange("password", event.target.value)}
                placeholder={
                  formModal.mode === "edit"
                    ? "Заполните, чтобы обновить пароль"
                    : "Введите пароль"
                }
              />
              {formErrors.password && (
                <div className="error-text">{formErrors.password}</div>
              )}
            </label>
            <label>
              Подтверждение
              <input
                className="input"
                type="password"
                value={form.confirm}
                onChange={(event) => handleFormChange("confirm", event.target.value)}
                placeholder="Повторите пароль"
              />
              {formErrors.confirm && (
                <div className="error-text">{formErrors.confirm}</div>
              )}
            </label>
          </div>

          <label className="checkbox-field">
            <input
              type="checkbox"
              checked={form.is_active}
              onChange={(event) => handleFormChange("is_active", event.target.checked)}
            />
            Активен
          </label>

          <label className="form-field">
            <span className="form-label">Роли</span>
            <div className="checkbox-grid">
              {sortedGroups.length === 0 ? (
                <span className="status muted">Роли не найдены.</span>
              ) : (
                sortedGroups.map((group) => (
                  <label key={group.id} className="checkbox-field">
                    <input
                      type="checkbox"
                      checked={form.groups.includes(String(group.id))}
                      onChange={() => toggleGroup(group.id)}
                    />
                    <span>{group.name}</span>
                  </label>
                ))
              )}
            </div>
          </label>

          {formErrors.submit && (
            <div className="error-text">{formErrors.submit}</div>
          )}
        </form>
      </Modal>

      <Modal
        open={resetModal.open}
        onClose={resetModal.saving ? undefined : closeResetModal}
        title={
          resetModal.user
            ? `Сброс пароля: ${resetModal.user.username}`
            : "Сброс пароля"
        }
        footer={
          <div className="modal-actions">
            <button
              className="btn"
              type="button"
              onClick={closeResetModal}
              disabled={resetModal.saving}
            >
              Отменить
            </button>
            <button
              className="btn primary"
              type="submit"
              form="reset-password-form"
              disabled={resetModal.saving}
            >
              {resetModal.saving ? "Сохраняем…" : "Обновить пароль"}
            </button>
          </div>
        }
      >
        <form id="reset-password-form" className="detail-form" onSubmit={submitResetPassword}>
          <label>
            Новый пароль
            <input
              className="input"
              type="password"
              value={resetModal.password}
              onChange={(event) =>
                setResetModal((prev) => ({
                  ...prev,
                  password: event.target.value,
                  error: "",
                }))
              }
              placeholder="Введите новый пароль"
            />
          </label>
          <label>
            Повторите пароль
            <input
              className="input"
              type="password"
              value={resetModal.confirm}
              onChange={(event) =>
                setResetModal((prev) => ({
                  ...prev,
                  confirm: event.target.value,
                  error: "",
                }))
              }
              placeholder="Повторите пароль"
            />
          </label>
          {resetModal.error && (
            <div className="error-text">{resetModal.error}</div>
          )}
        </form>
      </Modal>
    </div>
  );
}
