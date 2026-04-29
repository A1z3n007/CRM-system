import { useMemo, useState } from "react";

export default function QuickHelp({
  title = "\u041f\u043e\u0434\u0441\u043a\u0430\u0437\u043a\u0438",
  items = [],
  className = "",
}) {
  const [open, setOpen] = useState(false);

  const normalized = useMemo(
    () =>
      items.map((item) => {
        if (typeof item === "string") {
          return { text: item };
        }
        return item || {};
      }),
    [items]
  );

  return (
    <div className={`quick-help ${className}`}>
      <button
        className="quick-help-toggle"
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
      >
        Подсказка
      </button>
      {open && (
        <div className="quick-help-panel" role="dialog" aria-label={title}>
          <div className="quick-help-header">
            <span>{title}</span>
            <button
              className="quick-help-close"
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Закрыть подсказку"
            >
              \u00d7
            </button>
          </div>
          <ul>
            {normalized.map((item, index) => (
              <li key={`${item.text || "help"}-${index}`}>
                {item.title && <strong>{item.title}:</strong>} {item.text || ""}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
