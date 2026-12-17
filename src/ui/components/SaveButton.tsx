import { useEffect, useRef, useState } from 'preact/hooks';

export const SAVED_MS = 1500;

/** Primary button that flashes "✓ Salvo" for 1.5 s once `onSave` resolves (resolve `false` for "nothing was saved"). */
export function SaveButton({ label, onSave }: { label: string; onSave: () => Promise<void | boolean> }) {
  const [state, setState] = useState<'idle' | 'busy' | 'saved'>('idle');
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  const click = async () => {
    if (state === 'busy') return;
    setState('busy');
    let ok = false;
    try {
      ok = (await onSave()) !== false;
    } catch {
      ok = false;
    }
    if (!ok) return setState('idle');
    setState('saved');
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setState('idle'), SAVED_MS);
  };

  return (
    <button type="button" class={state === 'saved' ? 'primary wide saved' : 'primary wide'} disabled={state === 'busy'} onClick={click}>
      {state === 'saved' ? '✓ Salvo' : label}
    </button>
  );
}
