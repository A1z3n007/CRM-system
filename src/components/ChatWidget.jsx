import { useEffect, useMemo, useRef, useState } from "react";
import { Chat, Reference, Profile } from "../api/client";
import { useNotifications } from "./Notifications.jsx";

const POLL_INTERVAL = 8000;
const MAX_MESSAGES = 200;

const getInitials = (value = "") => {
  if (!value.trim()) return "?";
  const parts = value.trim().split(/\s+/);
  if (parts.length === 1) {
    return parts[0].slice(0, 2).toUpperCase();
  }
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
};

function formatTime(value) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" });
}

export default function ChatWidget() {
  const { notify } = useNotifications();
  const [open, setOpen] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [threads, setThreads] = useState([]);
  const [threadSearch, setThreadSearch] = useState("");
  const [messages, setMessages] = useState([]);
  const [content, setContent] = useState("");
  const [file, setFile] = useState(null);
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [users, setUsers] = useState([]);
  const [mode, setMode] = useState("global");
  const [threadId, setThreadId] = useState(null);
  const [targetUser, setTargetUser] = useState("");
  const userId = Number(localStorage.getItem("user_id") || localStorage.getItem("id") || 0);
  const username = localStorage.getItem("username") || "techservice";

  const pollRef = useRef(null);
  const listRef = useRef(null);
  const seenIds = useRef(new Set());

  useEffect(() => {
    const handleExternalOpen = () => setOpen(true);
    window.addEventListener("open-chat", handleExternalOpen);
    return () => window.removeEventListener("open-chat", handleExternalOpen);
  }, []);

  const latestId = useMemo(() => {
    if (!messages.length) return null;
    return messages[messages.length - 1]?.id || null;
  }, [messages]);

  const filteredThreads = useMemo(() => {
    if (!threadSearch.trim()) return threads;
    const q = threadSearch.trim().toLowerCase();
    return threads.filter((thread) => {
      const title = (thread.title || "").toLowerCase();
      const participants = (thread.participant_names || []).join(" ").toLowerCase();
      return title.includes(q) || participants.includes(q);
    });
  }, [threads, threadSearch]);

  const currentThread = useMemo(() => {
    if (threadId === null) {
      return {
        title: "Общий чат",
        subtitle: "Командный канал",
      };
    }
    const thread = threads.find((t) => t.id === threadId);
    if (!thread) return null;
    return {
      title: thread.title || (thread.is_direct ? "Личный диалог" : "Канал"),
      subtitle: (thread.participant_names || []).join(", ") || "Без участников",
    };
  }, [threadId, threads]);

  const scrollToBottom = () => {
    const node = listRef.current;
    if (node) node.scrollTop = node.scrollHeight;
  };

  const mergeMessages = (incoming) => {
    setMessages((prev) => {
      const map = new Map();
      prev.forEach((m) => map.set(m.id, m));
      incoming.forEach((m) => map.set(m.id, m));
      const merged = Array.from(map.values()).sort((a, b) => a.id - b.id);
      return merged.slice(-MAX_MESSAGES);
    });
  };

  const handleNotify = (incoming, skip = false) => {
    if (skip) {
      incoming.forEach((msg) => seenIds.current.add(msg.id));
      return;
    }
    incoming.forEach((msg) => {
      if (seenIds.current.has(msg.id)) return;
      seenIds.current.add(msg.id);
      if (msg.author_id && Number(msg.author_id) === userId) {
        return;
      }
      if (!msg.author_name) {
        return;
      }
      const preview = msg.content?.slice(0, 80) || "Новое вложение";
      notify({ title: "Новое сообщение", message: `${msg.author_name}: ${preview}`, type: "info" });
    });
  };

  const loadThreads = async () => {
    try {
      const data = await Chat.listThreads();
      const list = Array.isArray(data) ? data : data?.results || [];
      setThreads(list);
      return list;
    } catch (err) {
      console.warn("Не удалось получить список чатов", err);
      return [];
    }
  };

  const ensureDirectThread = async (user) => {
    const existing = threads.find(
      (thread) =>
        thread.is_direct &&
        Array.isArray(thread.participant_ids) &&
        thread.participant_ids.includes(Number(user))
    );
    if (existing) {
      setThreadId(existing.id);
      return existing.id;
    }
    const created = await Chat.createThread(user);
    await loadThreads();
    if (created?.id) {
      setThreadId(created.id);
      return created.id;
    }
    return null;
  };

  const loadMessages = async ({ reset = false, thread = null } = {}) => {
    setError("");
    const params = { limit: 100 };
    const effectiveThread = thread !== null ? thread : threadId;
    if (effectiveThread) params.thread = effectiveThread;
    if (!reset && latestId) params.after_id = latestId;
    if (reset) {
      setLoading(true);
      seenIds.current = new Set();
    }
    try {
      const payload = await Chat.listMessages(params);
      const incoming = Array.isArray(payload) ? payload : payload?.results || [];
      if (incoming.length === 0 && !reset) return;
      handleNotify(incoming, reset);
      mergeMessages(incoming);
    } catch (err) {
      console.warn("Не удалось загрузить сообщения", err);
      setError("Не получилось подключиться к чату. Попробуйте обновить страницу.");
    } finally {
      if (reset) setLoading(false);
    }
  };

  const openThreadWithUser = async () => {
    if (!targetUser) return;
    setMode("direct");
    setMessages([]);
    try {
      const id = await ensureDirectThread(targetUser);
      if (id) {
        await loadMessages({ reset: true, thread: id });
      }
    } catch (err) {
      console.error("Не удалось открыть личный чат", err);
      setError("Не удалось открыть личный чат. Попробуйте позже.");
    }
  };

  const selectThread = (thread) => {
    if (!thread) {
      setMode("global");
      setThreadId(null);
      setMessages([]);
      loadMessages({ reset: true, thread: null });
      return;
    }
    setMode(thread.is_direct ? "direct" : "global");
    setThreadId(thread.id);
    setTargetUser("");
    setMessages([]);
    loadMessages({ reset: true, thread: thread.id });
  };

  useEffect(() => {
    Reference.users()
      .then((list) => setUsers(list || []))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!open) return undefined;
    loadThreads();
    loadMessages({ reset: true }).then(scrollToBottom).catch(() => {});
    pollRef.current = setInterval(() => {
      loadMessages().catch(() => {});
    }, POLL_INTERVAL);
    return () => {
      if (pollRef.current) clearInterval(pollRef.current);
    };
  }, [open, threadId]);

  useEffect(() => {
    if (open) {
      scrollToBottom();
      Profile.markChatRead()
        .then(() => {
          window.dispatchEvent(new Event("notifications-updated"));
        })
        .catch(() => {});
    }
  }, [open]);

  const handleSend = async (event) => {
    event.preventDefault();
    if (!content.trim() && !file) return;
    setSending(true);
    setError("");
    try {
      await Chat.send({ content: content.trim(), file, thread: threadId || undefined });
      setContent("");
      setFile(null);
      await loadMessages({ reset: false });
      scrollToBottom();
    } catch (err) {
      console.error("Ошибка отправки", err);
      setError("Не удалось отправить сообщение.");
    } finally {
      setSending(false);
    }
  };

  const handleDelete = async (id) => {
    try {
      await Chat.deleteMessage(id);
      setMessages((prev) => prev.filter((m) => m.id !== id));
    } catch (err) {
      console.error("Ошибка удаления", err);
      setError("Сообщение нельзя удалить.");
    }
  };

  const canDelete = (msg) => {
    if (!msg || !msg.author_id || !userId) return false;
    if (msg.author_id !== userId) return false;
    const created = new Date(msg.created_at);
    if (Number.isNaN(created.getTime())) return false;
    const diffHours = (Date.now() - created.getTime()) / 36e5;
    return diffHours <= 24;
  };

  const headerTitle = currentThread?.title || (mode === "global" ? "Общий чат" : "Диалог");
  const headerSubtitle =
    currentThread?.subtitle ||
    (mode === "global" ? "Сообщения для всей команды" : "Общение один на один");

  const renderThreadAvatar = (thread) => {
    if (thread.preview_avatar_url) {
      return <img src={thread.preview_avatar_url} alt="Аватар" />;
    }
    const label = thread.title || (thread.participant_names || [])[0] || "Чат";
    return getInitials(label);
  };

  const renderMessageAvatar = (msg) => {
    if (msg.author_avatar_url) {
      return <img src={msg.author_avatar_url} alt={msg.author_name || "Пользователь"} />;
    }
    return getInitials(msg.author_name || "");
  };

  return (
    <>
      <button
        className="chat-launcher"
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-label="Открыть чат"
      >
        💬
      </button>

      {open && (
        <div className={`chat-window${expanded ? " chat-window--expanded" : ""}`} role="dialog" aria-label="Чат">
          <div className="chat-header">
            <div className="chat-header-info">
              <div className="chat-title">{headerTitle}</div>
              <div className="chat-subtitle">{headerSubtitle}</div>
            </div>
            <div className="chat-actions-inline">
              <button className="btn ghost" type="button" onClick={() => setExpanded((prev) => !prev)}>
                {expanded ? "Компактный режим" : "Развернуть"}
              </button>
              <button className="chat-close" type="button" onClick={() => setOpen(false)}>
                ×
              </button>
            </div>
          </div>

          <div className="chat-layout">
            <div className="chat-sidebar">
              <div className="chat-sidebar-header">
                <div>
                  <div className="chat-sidebar-title">Переписки</div>
                  <p className="chat-sidebar-subtitle">Быстрый доступ к каналам</p>
                </div>
                <input
                  className="input chat-thread-search"
                  placeholder="Поиск по участникам"
                  value={threadSearch}
                  onChange={(e) => setThreadSearch(e.target.value)}
                />
              </div>

              <button
                type="button"
                className={`chat-thread-card ${threadId === null ? "active" : ""}`}
                onClick={() => selectThread(null)}
              >
                <div className="chat-thread-avatar">◎</div>
                <div className="chat-thread-body">
                  <div className="chat-thread-title">Общий чат</div>
                  <div className="chat-thread-subtitle">Сообщения для всех</div>
                </div>
              </button>

              {filteredThreads.map((thread) => (
                <button
                  key={thread.id}
                  type="button"
                  className={`chat-thread-card ${threadId === thread.id ? "active" : ""}`}
                  onClick={() => selectThread(thread)}
                >
                  <div className="chat-thread-avatar">
                    {renderThreadAvatar(thread)}
                  </div>
                  <div className="chat-thread-body">
                    <div className="chat-thread-title">{thread.title || (thread.is_direct ? "Личный чат" : "Канал")}</div>
                    <div className="chat-thread-subtitle">
                      {(thread.participant_names || []).join(", ") || "Без участников"}
                    </div>
                  </div>
                </button>
              ))}

              <div className="chat-direct-start">
                <p>Начать личный чат</p>
                <select className="select" value={targetUser} onChange={(e) => setTargetUser(e.target.value)}>
                  <option value="">Выберите пользователя</option>
                  {users.map((u) => {
                    const displayName =
                      u.full_name || `${u.last_name || ""} ${u.first_name || ""}`.trim() || u.username;
                    return (
                      <option key={u.id} value={u.id}>
                        {displayName}
                      </option>
                    );
                  })}
                </select>
                <button className="btn primary" type="button" onClick={openThreadWithUser} disabled={!targetUser}>
                  Открыть чат
                </button>
              </div>
            </div>

            <div className="chat-main">
              <div className="chat-body" ref={listRef}>
                {loading ? (
                  <div className="chat-empty">Загружаем историю…</div>
                ) : messages.length === 0 ? (
                  <div className="chat-empty">
                    Напишите первое сообщение, чтобы начать диалог.
                  </div>
                ) : (
                  messages.map((msg) => {
                    const mine = msg.author_id === userId;
                    return (
                      <div
                        key={msg.id}
                        className={`chat-message ${mine ? "chat-message--mine" : "chat-message--others"}`}
                      >
                        <div className="chat-message-avatar">{renderMessageAvatar(msg)}</div>
                        <div className="chat-message-content">
                          <div className="chat-meta">
                            <span className="chat-author">{msg.author_name || "Без имени"}</span>
                            <span className="chat-time">{formatTime(msg.created_at)}</span>
                            {canDelete(msg) && (
                              <button className="chat-delete" type="button" onClick={() => handleDelete(msg.id)}>
                                Удалить
                              </button>
                            )}
                          </div>
                          {msg.content && <div className="chat-text">{msg.content}</div>}
                          {msg.attachment_url && (
                            <a
                              className="chat-attachment"
                              href={msg.attachment_url}
                              target="_blank"
                              rel="noreferrer"
                              download={msg.attachment_name || "file"}
                            >
                              📎 {msg.attachment_name || "Вложение"}
                            </a>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              {error && <div className="error-banner">{error}</div>}

              <form className="chat-form" onSubmit={handleSend}>
                <textarea
                  className="input"
                  rows={2}
                  placeholder="Введите сообщение…"
                  value={content}
                  onChange={(e) => setContent(e.target.value)}
                  disabled={sending}
                />
                <div className="chat-actions">
                  <label className="chat-upload">
                    <input type="file" onChange={(e) => setFile(e.target.files?.[0] || null)} disabled={sending} />
                    <span>Прикрепить файл</span>
                  </label>
                  <button className="btn primary" type="submit" disabled={sending}>
                    {sending ? "Отправляем…" : "Отправить"}
                  </button>
                </div>
                {file && (
                  <div className="chat-file">
                    <span>{file.name}</span>
                    <button type="button" className="btn link" onClick={() => setFile(null)}>
                      Удалить
                    </button>
                  </div>
                )}
                <div className="chat-user">Вы: {username}</div>
              </form>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
