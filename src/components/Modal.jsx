import { useEffect } from "react";
import { createPortal } from "react-dom";

function useBodyLock(active) {
  useEffect(() => {
    if (!active) return;
    const { body } = document;
    const previousOverflow = body.style.overflow;
    body.style.overflow = "hidden";
    return () => {
      body.style.overflow = previousOverflow;
    };
  }, [active]);
}

export default function Modal({
  open,
  title,
  subtitle,
  onClose,
  children,
  footer,
  size = "md",
  closeOnBackdrop = true,
}) {
  useBodyLock(open);

  useEffect(() => {
    if (!open) return undefined;
    function onKeyDown(event) {
      if (event.key === "Escape") {
        onClose?.();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) {
    return null;
  }

  const handleBackdropClick = () => {
    if (closeOnBackdrop) {
      onClose?.();
    }
  };

  const modal = (
    <div className="modal-overlay" onMouseDown={handleBackdropClick}>
      <div
        className={`modal modal-${size}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby={title ? "modal-title" : undefined}
        onMouseDown={(event) => {
          event.stopPropagation();
        }}
      >
        <header className="modal-header">
          <div>
            {title && (
              <h2 className="modal-title" id="modal-title">
                {title}
              </h2>
            )}
            {subtitle && <p className="modal-subtitle">{subtitle}</p>}
          </div>
          <button
            className="modal-close"
            type="button"
            onClick={() => onClose?.()}
            aria-label="Закрыть окно"
          >
            ×
          </button>
        </header>

        <div className="modal-body">{children}</div>

        {footer && <footer className="modal-footer">{footer}</footer>}
      </div>
    </div>
  );

  return createPortal(modal, document.body);
}
