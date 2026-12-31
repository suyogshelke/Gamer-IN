import { createContext, useContext, useState, useCallback, useRef } from 'react';
import Icon from '../components/Icon.jsx';

const ToastContext = createContext(null);

let idCounter = 0;

const TOAST_ICON = {
  success: 'check',
  error: 'alert',
  info: 'info',
  achievement: 'trophy',
};

/**
 * 3D-animated frosted glass notification popups with smooth exit motion
 * and live duration indicator.
 */
export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const timers = useRef(new Map());

  const removeNow = useCallback((id) => {
    const t = timers.current.get(id);
    if (t) {
      clearTimeout(t);
      timers.current.delete(id);
    }
    setToasts((list) => list.filter((item) => item.id !== id));
  }, []);

  const dismiss = useCallback(
    (id) => {
      setToasts((list) =>
        list.map((item) => (item.id === id ? { ...item, exiting: true } : item))
      );
      setTimeout(() => removeNow(id), 260);
    },
    [removeNow]
  );

  const push = useCallback(
    (message, type = 'info', options = {}) => {
      const id = ++idCounter;
      const duration = options.duration ?? (type === 'achievement' ? 5600 : 3400);
      setToasts((list) => [
        ...list.slice(-3),
        { id, message, type, duration, icon: options.icon, exiting: false },
      ]);
      if (duration > 0) {
        const timer = setTimeout(() => dismiss(id), duration);
        timers.current.set(id, timer);
      }
      return id;
    },
    [dismiss]
  );

  const toast = {
    show: push,
    success: (m, o) => push(m, 'success', o),
    error: (m, o) => push(m, 'error', o),
    info: (m, o) => push(m, 'info', o),
    achievement: (m, o) => push(m, 'achievement', o),
  };

  return (
    <ToastContext.Provider value={toast}>
      {children}
      <div className="toast-wrap" role="status" aria-live="polite">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`toast toast-${t.type} ${t.exiting ? 'toast-exit' : ''}`}
            style={{ '--toast-duration': `${t.duration}ms` }}
            onClick={() => dismiss(t.id)}
          >
            <span className="toast-badge">
              <Icon name={t.icon || TOAST_ICON[t.type] || 'info'} size={16} />
            </span>
            <span className="toast-msg">{t.message}</span>
            <button
              type="button"
              className="toast-close"
              aria-label="Dismiss notification"
              onClick={(e) => {
                e.stopPropagation();
                dismiss(t.id);
              }}
            >
              <Icon name="close" size={14} />
            </button>
            {t.duration > 0 && <span className="toast-progress" />}
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used inside ToastProvider');
  return ctx;
}

export default ToastContext;
