import { useEffect, type ReactNode } from 'react';
import { Icon } from '../icons';

interface Props {
  open: boolean;
  onClose?: () => void;
  title?: ReactNode;
  children: ReactNode;
  className?: string;
  /** Prevent closing by clicking the backdrop / pressing Escape. */
  sticky?: boolean;
}

export function Modal({ open, onClose, title, children, className = '', sticky }: Props) {
  useEffect(() => {
    if (!open || sticky) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose?.();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, sticky, onClose]);
  if (!open) return null;
  return (
    <div className="modal-backdrop" onPointerDown={(e) => !sticky && e.target === e.currentTarget && onClose?.()}>
      <div className={`modal ${className}`} role="dialog" aria-modal="true">
        {(title || onClose) && (
          <div className="modal-head">
            {title && <h2>{title}</h2>}
            {onClose && !sticky && (
              <button className="icon-btn ghost" onClick={onClose} aria-label="Close">
                <Icon name="close" />
              </button>
            )}
          </div>
        )}
        {children}
      </div>
    </div>
  );
}
