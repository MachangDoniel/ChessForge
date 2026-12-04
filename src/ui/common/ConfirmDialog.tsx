import type { ReactNode } from 'react';
import { Modal } from './Modal';

export function ConfirmDialog({ open, title, body, confirmLabel, danger, onConfirm, onCancel, cancelLabel = 'Cancel' }: {
  open: boolean; title: string; body?: ReactNode; confirmLabel: string; danger?: boolean; cancelLabel?: string;
  onConfirm: () => void; onCancel: () => void;
}) {
  return (
    <Modal open={open} onClose={onCancel} title={title} className="confirm">
      {body && <p className="confirm-body">{body}</p>}
      <div className="confirm-actions">
        <button className="btn" onClick={onCancel}>{cancelLabel}</button>
        <button className={`btn ${danger ? 'danger' : 'primary'}`} onClick={onConfirm} autoFocus>{confirmLabel}</button>
      </div>
    </Modal>
  );
}
