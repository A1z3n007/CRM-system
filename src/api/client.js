const API_URL =
  (typeof import.meta !== "undefined" && import.meta?.env?.VITE_API_URL) ||
  "/api";

class ApiError extends Error {
  constructor(message, options = {}) {
    super(message);
    this.name = "ApiError";
    this.status = options.status;
    this.details = options.details;
    this.cause = options.cause;
  }
}

function buildQuery(params = {}) {
  const entries = Object.entries(params)
    .filter(([, value]) => value !== undefined && value !== null && value !== "");
  if (entries.length === 0) {
    return "";
  }
  return new URLSearchParams(Object.fromEntries(entries)).toString();
}

function logoutLocal() {
  localStorage.removeItem("access");
  localStorage.removeItem("refresh");
  localStorage.removeItem("username");
  localStorage.removeItem("role");
  localStorage.removeItem("roles");
  localStorage.removeItem("user_id");
}

async function refreshToken() {
  const refresh = localStorage.getItem("refresh");
  if (!refresh) {
    logoutLocal();
    throw new Error("Unauthorized");
  }

  const response = await fetch(`${API_URL}/auth/token/refresh/`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ refresh }),
  });

  if (!response.ok) {
    logoutLocal();
    throw new Error("Unauthorized");
  }

  const data = await response.json();
  localStorage.setItem("access", data.access);
  if (data.refresh) {
    localStorage.setItem("refresh", data.refresh);
  }
}

function normalizeErrorMessage(status, body) {
  const trimmed = (body || "").trim();
  if (!trimmed) {
    return `Сервер вернул пустой ответ (HTTP ${status}). Повторите попытку или проверьте подключение.`;
  }

  if (trimmed.startsWith("{")) {
    try {
      const parsed = JSON.parse(trimmed);
      if (typeof parsed.detail === "string") return parsed.detail;
      if (typeof parsed.error === "string") return parsed.error;
    } catch {
      // fall through
    }
  }

  if (/<(html|!doctype)/i.test(trimmed)) {
    return status === 404
      ? "Страница не найдена (HTTP 404). Проверьте URL или туннель ngrok."
      : `Сервер вернул HTML (HTTP ${status}). Проверьте адрес backend или авторизацию.`;
  }

  return trimmed.length > 400 ? `${trimmed.slice(0, 400)}…` : trimmed;
}
async function apiFetch(path, opts = {}, retry = true) {
  const { parse = "json", ...fetchOpts } = opts;
  const access = localStorage.getItem("access");

  const isFormData =
    typeof FormData !== "undefined" && fetchOpts.body instanceof FormData;

  const headers = {
    ...(isFormData ? {} : { "Content-Type": "application/json" }),
    ...(access ? { Authorization: `Bearer ${access}` } : {}),
    ...(fetchOpts.headers || {}),
  };

  let response;
  try {
    response = await fetch(`${API_URL}${path}`, {
      ...fetchOpts,
      headers,
    });
  } catch (err) {
    throw new ApiError(
      "Не удалось подключиться к серверу. Проверьте интернет или запущен ли ngrok.",
      { cause: err }
    );
  }
  if (response.status === 401 && retry) {
    await refreshToken();
    return apiFetch(path, { ...fetchOpts, parse }, false);
  }

  if (!response.ok) {
    const body = await response.text();
    const message = normalizeErrorMessage(response.status, body);
    throw new ApiError(message, { status: response.status, details: body });
  }

  if (parse === "raw") {
    return response;
  }

  if (parse === "blob") {
    return response.blob();
  }

  if (parse === "text") {
    return response.text();
  }

  const text = await response.text();
  if (!text) {
    return {};
  }

  try {
    return JSON.parse(text);
  } catch {
    throw new ApiError(`Bad JSON from server: ${text.slice(0, 200)}`, {
      status: response.status,
      details: text,
    });
  }
}


function buildBudgetItemForm(payload = {}) {
  const form = new FormData();
  const appendIfSet = (key, value) => {
    if (value !== undefined && value !== null && value !== "") {
      form.append(key, value);
    }
  };

  appendIfSet("article", payload.article);
  appendIfSet("amount_plan", payload.amount_plan);
  appendIfSet("amount_fact", payload.amount_fact);
  appendIfSet("currency", payload.currency);
  if (payload.note !== undefined && payload.note !== null) {
    form.append("note", payload.note);
  }
  if (payload.attachment instanceof File || payload.attachment instanceof Blob) {
    form.append("attachment", payload.attachment);
  }
  return form;
}

function unwrapList(payload) {
  if (!payload) return [];
  if (Array.isArray(payload)) return payload;
  if (Array.isArray(payload.results)) return payload.results;
  return [];
}

export const Auth = {
  async login(username, password) {
    const data = await apiFetch("/auth/token/", {
      method: "POST",
      body: JSON.stringify({ username, password }),
    });

    localStorage.setItem("access", data.access);
    localStorage.setItem("refresh", data.refresh);
    localStorage.setItem("username", username);

    try {
      const me = await Me.getMe();
      if (me) {
        const roles = Array.isArray(me.roles) ? me.roles : [];
        if (roles.length > 0) {
          localStorage.setItem("role", roles[0]);
        }
        localStorage.setItem("roles", JSON.stringify(roles));
        if (me.id) {
          localStorage.setItem("user_id", String(me.id));
        } else {
          localStorage.removeItem("user_id");
        }
      }
    } catch (err) {
      console.warn("Unable to fetch user profile after login:", err);
    }

    return data;
  },

  logout() {
    logoutLocal();
  },
};

export const Me = {
  async getMe() {
    return apiFetch("/users/me/");
  },
};

export const Deals = {
  async list(params = {}) {
    const qs = buildQuery(params);
    const data = await apiFetch(`/deals/${qs ? `?${qs}` : ""}`);
    return {
      rows: unwrapList(data),
      count: data?.count ?? (Array.isArray(data) ? data.length : undefined),
    };
  },

  async detail(id) {
    return apiFetch(`/deals/${id}/`);
  },

  async create(payload) {
    return apiFetch("/deals/", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  async update(id, payload) {
    return apiFetch(`/deals/${id}/`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    });
  },

  async remove(id) {
    await apiFetch(`/deals/${id}/`, {
      method: "DELETE",
      parse: "text",
    });
  },

  async export(params = {}) {
    const qs = buildQuery(params);
    return apiFetch(`/deals/export/${qs ? `?${qs}` : ""}`, { parse: "blob" });
  },

  async getBudgetApproval(id) {
    return apiFetch(`/deals/${id}/budget-approval/`);
  },

  async startBudgetApproval(id, steps) {
    return apiFetch(`/deals/${id}/budget-approval/start/`, {
      method: "POST",
      body: JSON.stringify({ steps }),
    });
  },

  async decideBudgetStep(id, stepId, payload) {
    return apiFetch(`/deals/${id}/budget-approval/steps/${stepId}/decision/`, {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  async listBudgetItems(id) {
    return apiFetch(`/deals/${id}/budget-items/`);
  },

  async createBudgetItem(id, payload) {
    const form = buildBudgetItemForm(payload);
    return apiFetch(`/deals/${id}/budget-items/`, {
      method: "POST",
      body: form,
    });
  },

  async updateBudgetItem(id, itemId, payload) {
    const form = buildBudgetItemForm(payload);
    return apiFetch(`/deals/${id}/budget-items/${itemId}/`, {
      method: "PATCH",
      body: form,
    });
  },

  async deleteBudgetItem(id, itemId) {
    return apiFetch(`/deals/${id}/budget-items/${itemId}/`, {
      method: "DELETE",
      parse: "text",
    });
  },

  async listDocuments(id) {
    return apiFetch(`/deals/${id}/documents/`);
  },

  async uploadDocument(id, payload) {
    const form = new FormData();
    if (payload.title) form.append("title", payload.title);
    if (payload.description) form.append("description", payload.description);
    if (payload.file) form.append("file", payload.file);
    return apiFetch(`/deals/${id}/documents/`, {
      method: "POST",
      body: form,
    });
  },

  async updateDocument(id, documentId, payload) {
    const form = new FormData();
    if (payload.title !== undefined) form.append("title", payload.title);
    if (payload.description !== undefined) form.append("description", payload.description);
    if (payload.file) form.append("file", payload.file);
    return apiFetch(`/deals/${id}/documents/${documentId}/`, {
      method: "PATCH",
      body: form,
    });
  },

  async deleteDocument(id, documentId) {
    return apiFetch(`/deals/${id}/documents/${documentId}/`, {
      method: "DELETE",
      parse: "text",
    });
  },

  async close(id, payload) {
    return apiFetch(`/deals/${id}/close/`, {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  async returnToWork(id, payload) {
    return apiFetch(`/deals/${id}/return/`, {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  async getReports(id) {
    return apiFetch(`/deals/${id}/reports/`);
  },

  async createReport(id, payload) {
    return apiFetch(`/deals/${id}/reports/`, {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },
};

export const Users = {
  async list(params = {}) {
    const qs = buildQuery(params);
    const data = await apiFetch(`/users/${qs ? `?${qs}` : ""}`);
    return {
      rows: unwrapList(data),
      count: data?.count ?? (Array.isArray(data) ? data.length : undefined),
    };
  },
  async directory(params = {}) {
    const qs = buildQuery(params);
    return unwrapList(await apiFetch(`/users/directory/${qs ? `?${qs}` : ""}`));
  },

  async create(payload) {
    return apiFetch("/users/", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  async update(id, payload) {
    return apiFetch(`/users/${id}/`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    });
  },

  async remove(id) {
    await apiFetch(`/users/${id}/`, { method: "DELETE", parse: "text" });
  },

  async resetPassword(id, password) {
    return apiFetch(`/users/${id}/reset-password/`, {
      method: "POST",
      body: JSON.stringify({ password }),
    });
  },

  async groups() {
    return unwrapList(await apiFetch("/users/groups/"));
  },
};

export const Reference = {
  async companies(params = {}) {
    const qs = buildQuery(params);
    return unwrapList(await apiFetch(`/companies/${qs ? `?${qs}` : ""}`));
  },

  async typesOfWork(params = {}) {
    const qs = buildQuery(params);
    return unwrapList(await apiFetch(`/type-of-work/${qs ? `?${qs}` : ""}`));
  },

  async createTypeOfWork(payload) {
    return apiFetch("/type-of-work/", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  async updateTypeOfWork(id, payload) {
    return apiFetch(`/type-of-work/${id}/`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    });
  },

  async deleteTypeOfWork(id) {
    await apiFetch(`/type-of-work/${id}/`, { method: "DELETE", parse: "text" });
  },

  async stages() {
    return unwrapList(await apiFetch("/deal-stages/"));
  },

  async budgetArticles(params = {}) {
    const qs = buildQuery(params);
    return unwrapList(await apiFetch(`/budget-articles/${qs ? `?${qs}` : ""}`));
  },

  async createBudgetArticle(payload) {
    return apiFetch("/budget-articles/", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  async updateBudgetArticle(id, payload) {
    return apiFetch(`/budget-articles/${id}/`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    });
  },

  async deleteBudgetArticle(id) {
    await apiFetch(`/budget-articles/${id}/`, { method: "DELETE", parse: "text" });
  },

  async users(params = {}) {
    return Users.directory(params);
  },
};

export const Companies = {
  async list(params = {}) {
    const qs = buildQuery(params);
    const data = await apiFetch(`/companies/${qs ? `?${qs}` : ""}`);
    return {
      rows: unwrapList(data),
      count: data?.count ?? (Array.isArray(data) ? data.length : undefined),
    };
  },

  async create(payload) {
    return apiFetch("/companies/", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  async update(id, payload) {
    return apiFetch(`/companies/${id}/`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    });
  },

  async delete(id) {
    await apiFetch(`/companies/${id}/`, { method: "DELETE", parse: "text" });
  },
};

export const Contacts = {
  async list(params = {}) {
    const qs = buildQuery(params);
    const data = await apiFetch(`/contacts/${qs ? `?${qs}` : ""}`);
    return {
      rows: unwrapList(data),
      count: data?.count ?? (Array.isArray(data) ? data.length : undefined),
    };
  },

  async create(payload) {
    return apiFetch("/contacts/", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  async update(id, payload) {
    return apiFetch(`/contacts/${id}/`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    });
  },

  async delete(id) {
    await apiFetch(`/contacts/${id}/`, { method: "DELETE", parse: "text" });
  },
};

export const Interactions = {
  async list(params = {}) {
    const qs = buildQuery(params);
    return unwrapList(
      await apiFetch(`/interactions/${qs ? `?${qs}` : ""}`)
    );
  },

  async create(payload) {
    return apiFetch("/interactions/", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  async delete(id) {
    await apiFetch(`/interactions/${id}/`, {
      method: "DELETE",
      parse: "text",
    });
  },
};

export const Tasks = {
  async list(params = {}) {
    const qs = buildQuery(params);
    return unwrapList(await apiFetch(`/tasks/${qs ? `?${qs}` : ""}`));
  },

  async stats(params = {}) {
    const qs = buildQuery(params);
    return unwrapList(await apiFetch(`/tasks/stats/${qs ? `?${qs}` : ""}`));
  },

  async create(payload) {
    return apiFetch("/tasks/", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  async update(id, payload) {
    return apiFetch(`/tasks/${id}/`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    });
  },

  async delete(id) {
    await apiFetch(`/tasks/${id}/`, {
      method: "DELETE",
      parse: "text",
    });
  },
};

export const KPI = {
  async fetch(params = {}) {
    const qs = buildQuery(params);
    return apiFetch(`/deals/kpi/${qs ? `?${qs}` : ""}`);
  },
  async export(params = {}) {
    const qs = buildQuery({ ...params, export: 1 });
    return apiFetch(`/deals/kpi/${qs ? `?${qs}` : ""}`, {
      parse: "blob",
    });
  },
};

export const Reports = {
  async planFact(params = {}) {
    const qs = buildQuery(params);
    return apiFetch(`/deals/plan-fact/${qs ? `?${qs}` : ""}`);
  },
  async exportPlanFact(params = {}) {
    const qs = buildQuery({ ...params, export: 1 });
    return apiFetch(`/deals/plan-fact/${qs ? `?${qs}` : ""}`, {
      parse: "blob",
    });
  },
};

export const Chat = {
  async listMessages(params = {}) {
    const qs = buildQuery(params);
    return apiFetch(`/chat/messages/${qs ? `?${qs}` : ""}`);
  },
  async send({ content, file, thread } = {}) {
    const form = new FormData();
    if (content) {
      form.append("content", content);
    }
    if (thread) {
      form.append("thread", thread);
    }
    if (file) {
      form.append("attachment", file);
    }
    return apiFetch("/chat/messages/", {
      method: "POST",
      body: form,
    });
  },
  async deleteMessage(id) {
    return apiFetch(`/chat/messages/${id}/`, {
      method: "DELETE",
      parse: "text",
    });
  },
  async listThreads() {
    return apiFetch("/chat/threads/");
  },
  async createThread(targetUser) {
    const body = targetUser ? { target_user: targetUser } : {};
    return apiFetch("/chat/threads/", {
      method: "POST",
      body: JSON.stringify(body),
    });
  },
};

export const Profile = {
  async get() {
    return apiFetch("/profile/");
  },

  async update(payload) {
    let body = payload;
    if (!(payload instanceof FormData)) {
      body = new FormData();
      Object.entries(payload || {}).forEach(([key, value]) => {
        if (value !== undefined && value !== null) {
          body.append(key, value);
        }
      });
    }
    return apiFetch("/profile/", {
      method: "PATCH",
      body,
    });
  },

  async markChatRead() {
    return apiFetch("/profile/chat-read/", {
      method: "POST",
    });
  },
};

export const Notifications = {
  async summary() {
    return apiFetch("/notifications/summary/");
  },
};

export async function pingServer() {
  try {
    await apiFetch("/health/", { parse: "text" });
    return true;
  } catch (error) {
    return false;
  }
}

export const STATUS_LABELS = {
  open: "Открыта",
  in_progress: "В работе",
  closed_won: "Закрыта (успех)",
  closed_lost: "Закрыта (отказ)",
  canceled: "Отменена",
};
