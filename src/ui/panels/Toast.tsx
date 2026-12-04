import { useEffect, useState } from 'react';

export interface ToastMsg {
  id: number;
  text: string;
  icon?: string;
}

export function Toast({ toast }: { toast: ToastMsg | null }) {
  const [shown, setShown] = useState<ToastMsg | null>(null);
  useEffect(() => {
    if (!toast) return;
    setShown(toast);
    const t = setTimeout(() => setShown((s) => (s?.id === toast.id ? null : s)), 2600);
    return () => clearTimeout(t);
  }, [toast]);
  if (!shown) return null;
  return (
    <div className="toast" key={shown.id} role="status">
      {shown.icon && <span className="toast-icon">{shown.icon}</span>}
      {shown.text}
    </div>
  );
}
