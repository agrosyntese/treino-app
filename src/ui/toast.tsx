import { useCallback, useRef, useState } from 'preact/hooks';

export type ToastKind = 'ok' | 'error';
export interface ToastItem { id: number; message: string; kind: ToastKind }

export const TOAST_MS = 2500;

/** Toast list state: success toasts vanish after 2.5 s, error toasts stay until tapped. */
export function useToasts() {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const next = useRef(1);
  const dismiss = useCallback((id: number) => setToasts((l) => l.filter((t) => t.id !== id)), []);
  const notify = useCallback((message: string, kind: ToastKind = 'ok') => {
    const id = next.current++;
    setToasts((l) => [...l, { id, message, kind }]);
    if (kind === 'ok') setTimeout(() => dismiss(id), TOAST_MS);
  }, [dismiss]);
  return { toasts, notify, dismiss };
}

export function Toasts({ toasts, dismiss }: { toasts: ToastItem[]; dismiss: (id: number) => void }) {
  return (
    <div class="toasts">
      {toasts.map((t) => (
        <div
          key={t.id}
          tabIndex={0}
          class={t.kind === 'error' ? 'toast error' : 'toast'}
          role={t.kind === 'error' ? 'alert' : 'status'}
          onClick={() => dismiss(t.id)}
          onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && dismiss(t.id)}
        >
          {t.message}
        </div>
      ))}
    </div>
  );
}
