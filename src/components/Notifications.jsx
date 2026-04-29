import { createContext, useCallback, useContext, useMemo, useState } from "react";

const DEFAULT_TITLES = {
  success: "Готово",
  error: "Ошибка",
  warning: "Предупреждение",
  info: "Уведомление",
};
const TYPE_ICONS = {
  success: "\u2705",
  error: "\u26a0",
  warning: "\u26a0",
  info: "\u2139",
};

export const NotificationContext = createContext({
  notify: () => {},
});

export function NotificationProvider({ children }) {
  const [items, setItems] = useState([]);

  const remove = useCallback((id) => {
    setItems((prev) => {
      const found = prev.find((item) => item.id === id);
      if (found?.timeoutId) {
        clearTimeout(found.timeoutId);
      }
      return prev.filter((item) => item.id !== id);
    });
  }, []);

  const notify = useCallback(
    ({ title, message, type = "info", timeout = 4500 } = {}) => {
      const id =
        (typeof crypto !== "undefined" && crypto.randomUUID?.()) ||
        `toast-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      const toast = {
        id,
        type,
        title: title || DEFAULT_TITLES[type] || DEFAULT_TITLES.info,
        message,
      };
      if (timeout > 0 && typeof window !== "undefined") {
        toast.timeoutId = window.setTimeout(() => remove(id), timeout);
      }
      setItems((prev) => [...prev.slice(-3), toast]);
      return id;
    },
    [remove]
  );

  const value = useMemo(
    () => ({
      notify,
    }),
    [notify]
  );

  return (
    <NotificationContext.Provider value={value}>
      {children}
      <div className="toast-stack" role="status" aria-live="polite">
        {items.map((toast) => (
          <div key={toast.id} className={`toast ${toast.type}`} role="alert">
            <div className="toast-header">
              <span className="toast-title">
                <span className="toast-icon" aria-hidden="true">
                  {TYPE_ICONS[toast.type] || TYPE_ICONS.info}
                </span>
                {toast.title}
              </span>
              <button
                className="toast-close"
                type="button"
                aria-label="Закрыть уведомление"
                onClick={() => remove(toast.id)}
              >
                ×
              </button>
            </div>
            {toast.message && <div className="toast-body">{toast.message}</div>}
          </div>
        ))}
      </div>
    </NotificationContext.Provider>
  );
}

export function useNotifications() {
  const context = useContext(NotificationContext);
  if (!context) {
    throw new Error("useNotifications должен вызываться внутри NotificationProvider");
  }
  return context;
}
