import { useEffect, useRef, useState } from 'preact/hooks';
import { restEndAlert } from '../device';

export const mmss = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

export function RestTimer({ seconds, onDone }: { seconds: number; onDone: () => void }) {
  const endAt = useRef(Date.now() + seconds * 1000);
  const [left, setLeft] = useState(seconds);
  const done = useRef(false);

  const finish = (alert: boolean) => {
    if (done.current) return;
    done.current = true;
    if (alert) restEndAlert();
    onDone();
  };

  useEffect(() => {
    const id = setInterval(() => {
      const l = Math.max(0, Math.ceil((endAt.current - Date.now()) / 1000));
      setLeft(l);
      if (l === 0) {
        clearInterval(id);
        finish(true);
      }
    }, 250);
    return () => clearInterval(id);
  }, []);

  const adjust = (d: number) => {
    const l = Math.max(0, left + d);
    endAt.current = Date.now() + l * 1000;
    setLeft(l);
  };

  return (
    <div class="rest" role="timer">
      <span class="rest-label">Descanso</span>
      <span class="rest-time">{mmss(left)}</span>
      <button type="button" onClick={() => adjust(-15)}>−15s</button>
      <button type="button" onClick={() => adjust(15)}>+15s</button>
      <button type="button" onClick={() => finish(false)}>Pular</button>
    </div>
  );
}
