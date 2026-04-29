import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Modal from "../components/Modal.jsx";
import { Companies, Contacts } from "../api/client";

const EMPTY_COMPANY = {
  name: "",
  bin_iin: "",
  email: "",
  phone: "",
};

const EMPTY_CONTACT = {
  company: "",
  full_name: "",
  position: "",
  email: "",
  phone: "",
  notes: "",
};

const FORM_IDS = {
  company: "company-form",
  contact: "contact-form",
};

const SELECT_PAGE_SIZE = 25;

function parseApiError(error, fallback) {
  if (!error) return fallback;
  if (typeof error === "string") return error;
  if (error.detail) return error.detail;
  if (error.message) return error.message;
  return fallback;
}

function CompanyForm({ formId, values, onChange, onSubmit, error }) {
  const handleChange = (field) => (event) => {
    onChange((prev) => ({
      ...prev,
      [field]: event.target.value,
    }));
  };

  return (
    <form id={formId} className="detail-form" onSubmit={onSubmit}>
      {error && <div className="error-banner">{error}</div>}

      <label>
        Название компании *
        <input
          className="input"
          value={values.name}
          onChange={handleChange("name")}
          placeholder="Например, ТОО «ТехноСервис»"
          required
        />
      </label>

      <div className="form-row">
        <label>
          БИН / ИИН
          <input
            className="input"
            value={values.bin_iin}
            onChange={handleChange("bin_iin")}
            placeholder="123456789012"
            maxLength={12}
          />
        </label>
        <label>
          Email
          <input
            className="input"
            type="email"
            value={values.email}
            onChange={handleChange("email")}
            placeholder="info@company.kz"
          />
        </label>
      </div>

      <label>
        Телефон
        <input
          className="input"
          value={values.phone}
          onChange={handleChange("phone")}
          placeholder="+7 (701) 000-00-00"
        />
      </label>
    </form>
  );
}

function ContactForm({
  formId,
  values,
  onChange,
  onSubmit,
  companyOptions,
  companySearch,
  onCompanySearch,
  onCompanyLoadMore,
  companyHasMore,
  companyLoading,
  error,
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

      <label>
        Компания *
        <div className="lookup-control">
          <input
            className="input"
            value={companySearch}
            onChange={(event) => onCompanySearch(event.target.value)}
            placeholder="Поиск по названию..."
          />
          {companyLoading && <span className="status muted">Загрузка...</span>}
        </div>
        <select
          className="select"
          value={values.company}
          onChange={handleChange("company")}
          required
        >
          <option value="">Выберите компанию</option>
          {companyOptions.map((company) => (
            <option key={company.value} value={company.value}>
              {company.label}
            </option>
          ))}
        </select>
        {companyHasMore && (
          <button
            className="btn link"
            type="button"
            onClick={onCompanyLoadMore}
            disabled={companyLoading}
          >
            Показать ещё
          </button>
        )}
      </label>

      <label>
        ФИО *
        <input
          className="input"
          value={values.full_name}
          onChange={handleChange("full_name")}
          placeholder="Например, Иванов Иван"
          required
        />
      </label>

      <div className="form-row">
        <label>
          Должность
          <input
            className="input"
            value={values.position}
            onChange={handleChange("position")}
            placeholder="Руководитель проекта"
          />
        </label>
        <label>
          Email
          <input
            className="input"
            type="email"
            value={values.email}
            onChange={handleChange("email")}
            placeholder="manager@company.kz"
          />
        </label>
      </div>

      <div className="form-row">
        <label>
          Телефон
          <input
            className="input"
            value={values.phone}
            onChange={handleChange("phone")}
            placeholder="+7 (777) 000-00-00"
          />
        </label>
      </div>

      <label>
        Комментарий
        <textarea
          className="textarea"
          rows={3}
          value={values.notes}
          onChange={handleChange("notes")}
          placeholder="Дополнительная информация"
        />
      </label>
    </form>
  );
}

export default function CustomersPage() {
  const [activeTab, setActiveTab] = useState("companies");

  const [companies, setCompanies] = useState([]);
  const [contacts, setContacts] = useState([]);

  const [loading, setLoading] = useState({ companies: false, contacts: false });
  const [error, setError] = useState("");

  const [companyForm, setCompanyForm] = useState(EMPTY_COMPANY);
  const [companyModal, setCompanyModal] = useState({ open: false, editingId: null });
  const [companySaving, setCompanySaving] = useState(false);
  const [companyError, setCompanyError] = useState("");

  const [contactForm, setContactForm] = useState(EMPTY_CONTACT);
  const [contactModal, setContactModal] = useState({ open: false, editingId: null });
  const [contactSaving, setContactSaving] = useState(false);
  const [contactError, setContactError] = useState("");

  const [pendingDelete, setPendingDelete] = useState(null);
  const [deleteConfirm, setDeleteConfirm] = useState("");

  const [companyLookup, setCompanyLookup] = useState([]);
  const [companyLookupSearch, setCompanyLookupSearch] = useState("");
  const [companyLookupTotal, setCompanyLookupTotal] = useState();
  const [companyLookupLoading, setCompanyLookupLoading] = useState(false);

  const companyLookupLengthRef = useRef(0);

  useEffect(() => {
    companyLookupLengthRef.current = companyLookup.length;
  }, [companyLookup.length]);

  const loadCompanies = useCallback(async () => {
    setLoading((prev) => ({ ...prev, companies: true }));
    try {
      const { rows } = await Companies.list({ ordering: "name" });
      setCompanies(rows);
    } catch (err) {
      console.error(err);
      setError("Не удалось загрузить список компаний.");
    } finally {
      setLoading((prev) => ({ ...prev, companies: false }));
    }
  }, []);

  const loadContacts = useCallback(async () => {
    setLoading((prev) => ({ ...prev, contacts: true }));
    try {
      const { rows } = await Contacts.list({ ordering: "full_name" });
      setContacts(rows);
    } catch (err) {
      console.error(err);
      setError("Не удалось загрузить список контактов.");
    } finally {
      setLoading((prev) => ({ ...prev, contacts: false }));
    }
  }, []);

  const loadCompanyLookup = useCallback(
    async ({ search = "", append = false } = {}) => {
      setCompanyLookupLoading(true);
      try {
        const params = {
          ordering: "name",
          limit: SELECT_PAGE_SIZE,
        };
        if (search) {
          params.search = search;
        }
        if (append) {
          params.offset = companyLookupLengthRef.current;
        }
        const { rows, count } = await Companies.list(params);
        setCompanyLookup((prev) => (append ? [...prev, ...rows] : rows));
        if (typeof count === "number") {
          setCompanyLookupTotal(count);
        } else if (!append) {
          setCompanyLookupTotal(rows.length);
        }
      } catch (err) {
        console.error(err);
      } finally {
        setCompanyLookupLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    loadCompanies();
    loadContacts();
    loadCompanyLookup({ search: "" });
  }, [loadCompanies, loadContacts, loadCompanyLookup]);

  useEffect(() => {
    const timer = setTimeout(() => {
      loadCompanyLookup({ search: companyLookupSearch });
    }, 300);
    return () => clearTimeout(timer);
  }, [companyLookupSearch, loadCompanyLookup]);

  const companySelectOptions = useMemo(
    () =>
      companyLookup.map((company) => ({
        value: company.id,
        label: company.name,
      })),
    [companyLookup]
  );

  const companyHasMore =
    typeof companyLookupTotal === "number"
      ? companyLookup.length < companyLookupTotal
      : false;

  const statCards = useMemo(
    () => [
      {
        label: "Компаний",
        icon: "🏢",
        value: companies.length,
      },
      {
        label: "Контактов",
        icon: "🤝",
        value: contacts.length,
      },
    ],
    [companies.length, contacts.length]
  );

  function ensureCompanyOption(option) {
    if (!option?.id) return;
    setCompanyLookup((prev) => {
      if (prev.some((item) => item.id === option.id)) {
        return prev;
      }
      return [...prev, option];
    });
  }

  function openCompanyModal(company) {
    setCompanyError("");
    if (company) {
      setCompanyForm({
        name: company.name || "",
        bin_iin: company.bin_iin || "",
        email: company.email || "",
        phone: company.phone || "",
      });
      setCompanyModal({ open: true, editingId: company.id });
    } else {
      setCompanyForm(EMPTY_COMPANY);
      setCompanyModal({ open: true, editingId: null });
    }
  }

  function closeCompanyModal() {
    setCompanyModal({ open: false, editingId: null });
    setCompanyError("");
  }

  function openContactModal(contact) {
    setContactError("");
    if (contact) {
      ensureCompanyOption(contact.company);
      setContactForm({
        company: contact.company?.id ? String(contact.company.id) : "",
        full_name: contact.full_name || "",
        position: contact.position || "",
        email: contact.email || "",
        phone: contact.phone || "",
        notes: contact.notes || "",
      });
      setContactModal({ open: true, editingId: contact.id });
    } else {
      setContactForm(EMPTY_CONTACT);
      setContactModal({ open: true, editingId: null });
    }
  }

  function closeContactModal() {
    setContactModal({ open: false, editingId: null });
    setContactError("");
  }

  async function submitCompany(event) {
    event.preventDefault();
    if (!companyForm.name.trim()) {
      setCompanyError("Укажите наименование компании.");
      return;
    }
    setCompanySaving(true);
    try {
      const payload = {
        ...companyForm,
        bin_iin: companyForm.bin_iin || null,
        email: companyForm.email || null,
        phone: companyForm.phone || null,
      };
      if (companyModal.editingId) {
        await Companies.update(companyModal.editingId, payload);
      } else {
        await Companies.create(payload);
      }
      closeCompanyModal();
      await loadCompanies();
      await loadCompanyLookup({ search: companyLookupSearch });
    } catch (err) {
      console.error(err);
      setCompanyError(
        parseApiError(
          err,
          "Не удалось сохранить компанию. Проверьте заполненные данные."
        )
      );
    } finally {
      setCompanySaving(false);
    }
  }

  async function submitContact(event) {
    event.preventDefault();
    if (!contactForm.company) {
      setContactError("Выберите компанию.");
      return;
    }
    if (!contactForm.full_name.trim()) {
      setContactError("Укажите ФИО контактного лица.");
      return;
    }
    setContactSaving(true);
    try {
      const payload = {
        company: Number(contactForm.company),
        full_name: contactForm.full_name,
        position: contactForm.position || null,
        email: contactForm.email || null,
        phone: contactForm.phone || null,
        notes: contactForm.notes || "",
      };
      if (contactModal.editingId) {
        await Contacts.update(contactModal.editingId, payload);
      } else {
        await Contacts.create(payload);
      }
      closeContactModal();
      await loadContacts();
    } catch (err) {
      console.error(err);
      setContactError(
        parseApiError(
          err,
          "Не удалось сохранить контакт. Проверьте заполненные данные."
        )
      );
    } finally {
      setContactSaving(false);
    }
  }

  const openDeleteModal = (entity, type) => {
    setDeleteConfirm("");
    setPendingDelete({ entity, type });
  };

  async function handleDeleteConfirm() {
    if (!pendingDelete) return;
    if (deleteConfirm.trim().toLowerCase() !== "удалить") {
      setError("Введите слово «Удалить», чтобы подтвердить действие.");
      return;
    }
    try {
      if (pendingDelete.type === "company") {
        await Companies.delete(pendingDelete.entity.id);
        await loadCompanies();
        await loadContacts();
        await loadCompanyLookup({ search: companyLookupSearch });
      } else if (pendingDelete.type === "contact") {
        await Contacts.delete(pendingDelete.entity.id);
        await loadContacts();
      }
    } catch (err) {
      console.error(err);
      setError(parseApiError(err, "Не удалось удалить запись."));
    } finally {
      setPendingDelete(null);
    }
  }

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h1 className="page-title">Заказчики и контакты</h1>
          <p className="page-subtitle">
            Управляйте базой компаний и контактных лиц в едином месте.
          </p>
        </div>
        <div className="page-actions">
          {activeTab === "companies" ? (
            <button className="btn primary" type="button" onClick={() => openCompanyModal()}>
              Новая компания
            </button>
          ) : (
            <button className="btn primary" type="button" onClick={() => openContactModal()}>
              Новый контакт
            </button>
          )}
        </div>
      </div>

      <div className="tab-strip">
        <button
          type="button"
          className={`tab-chip${activeTab === "companies" ? " tab-chip--active" : ""}`}
          onClick={() => setActiveTab("companies")}
        >
          🏢 Компании
        </button>
        <button
          type="button"
          className={`tab-chip${activeTab === "contacts" ? " tab-chip--active" : ""}`}
          onClick={() => setActiveTab("contacts")}
        >
          🤝 Контакты
        </button>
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

      {error && <div className="error-banner">{error}</div>}

      {activeTab === "companies" ? (
        <div className="card table-card">
          <div className="table-meta">
            <span>Компаний: {loading.companies ? "…" : companies.length}</span>
            <button
              className="btn link"
              type="button"
              onClick={loadCompanies}
              disabled={loading.companies}
            >
              Обновить
            </button>
          </div>
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Наименование</th>
                  <th>БИН / ИИН</th>
                  <th>Email</th>
                  <th>Телефон</th>
                  <th>Действия</th>
                </tr>
              </thead>
              <tbody>
                {loading.companies ? (
                  <tr>
                    <td colSpan={5} className="table-placeholder">
                      Загружаем компании…
                    </td>
                  </tr>
                ) : companies.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="table-placeholder">
                      Пока нет компаний. Добавьте первую, чтобы начать вести базу.
                    </td>
                  </tr>
                ) : (
                  companies.map((company) => (
                    <tr key={company.id}>
                      <td>{company.name}</td>
                      <td>{company.bin_iin || "—"}</td>
                      <td>{company.email || "—"}</td>
                      <td>{company.phone || "—"}</td>
                      <td>
                        <div className="table-actions">
                          <button
                            className="btn link"
                            type="button"
                            onClick={() => openCompanyModal(company)}
                          >
                            ✏️ Редактировать
                          </button>
                          <button
                            className="btn link danger"
                            type="button"
                            onClick={() => openDeleteModal(company, "company")}
                          >
                            🗑 Удалить
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="card table-card">
          <div className="table-meta">
            <span>Контактов: {loading.contacts ? "…" : contacts.length}</span>
            <button
              className="btn link"
              type="button"
              onClick={loadContacts}
              disabled={loading.contacts}
            >
              Обновить
            </button>
          </div>
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>ФИО</th>
                  <th>Компания</th>
                  <th>Должность</th>
                  <th>Email</th>
                  <th>Телефон</th>
                  <th>Действия</th>
                </tr>
              </thead>
              <tbody>
                {loading.contacts ? (
                  <tr>
                    <td colSpan={6} className="table-placeholder">
                      Загружаем контакты…
                    </td>
                  </tr>
                ) : contacts.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="table-placeholder">
                      Пока нет контактов. Добавьте менеджеров или закупщиков.
                    </td>
                  </tr>
                ) : (
                  contacts.map((contact) => (
                    <tr key={contact.id}>
                      <td>{contact.full_name}</td>
                      <td>{contact.company?.name || "—"}</td>
                      <td>{contact.position || "—"}</td>
                      <td>{contact.email || "—"}</td>
                      <td>{contact.phone || "—"}</td>
                      <td>
                        <div className="table-actions">
                          <button
                            className="btn link"
                            type="button"
                            onClick={() => openContactModal(contact)}
                          >
                            ✏️ Редактировать
                          </button>
                          <button
                            className="btn link danger"
                            type="button"
                            onClick={() => openDeleteModal(contact, "contact")}
                          >
                            🗑 Удалить
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Modal
        open={companyModal.open}
        onClose={closeCompanyModal}
        title={
          companyModal.editingId ? "Редактирование компании" : "Новая компания"
        }
        subtitle="Укажите основные данные компании, чтобы использовать её в сделках."
        footer={
          <>
            <button className="btn" type="button" onClick={closeCompanyModal}>
              Отмена
            </button>
            <button
              className="btn primary"
              type="submit"
              form={FORM_IDS.company}
              disabled={companySaving}
            >
              {companySaving ? "Сохраняем…" : "Сохранить"}
            </button>
          </>
        }
      >
        <CompanyForm
          formId={FORM_IDS.company}
          values={companyForm}
          onChange={setCompanyForm}
          onSubmit={submitCompany}
          error={companyError}
        />
      </Modal>

      <Modal
        open={contactModal.open}
        onClose={closeContactModal}
        title={
          contactModal.editingId ? "Редактирование контакта" : "Новый контакт"
        }
        subtitle="Добавьте ответственных лиц заказчика и их контактные данные."
        footer={
          <>
            <button className="btn" type="button" onClick={closeContactModal}>
              Отмена
            </button>
            <button
              className="btn primary"
              type="submit"
              form={FORM_IDS.contact}
              disabled={contactSaving}
            >
              {contactSaving ? "Сохраняем…" : "Сохранить"}
            </button>
          </>
        }
      >
        <ContactForm
          formId={FORM_IDS.contact}
          values={contactForm}
          onChange={setContactForm}
          onSubmit={submitContact}
          companyOptions={companySelectOptions}
          companySearch={companyLookupSearch}
          onCompanySearch={setCompanyLookupSearch}
          onCompanyLoadMore={() =>
            loadCompanyLookup({ search: companyLookupSearch, append: true })
          }
          companyHasMore={companyHasMore}
          companyLoading={companyLookupLoading}
          error={contactError}
        />
      </Modal>

      <Modal
        open={Boolean(pendingDelete)}
        onClose={() => setPendingDelete(null)}
        title="Удалить запись?"
        subtitle={
          pendingDelete
            ? pendingDelete.type === "company"
              ? `Компания «${pendingDelete.entity.name}» будет удалена безвозвратно.`
              : `Контакт «${pendingDelete.entity.full_name}» будет удалён.`
            : ""
        }
        footer={
          <>
            <button className="btn" type="button" onClick={() => setPendingDelete(null)}>
              Отмена
            </button>
            <button className="btn danger" type="button" onClick={handleDeleteConfirm}>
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
