import { useState } from 'preact/hooks';
import './app.css';

export const TABS = ['Hoje', 'Secagem', 'Corpo', 'Histórico', 'Ajustes'] as const;
export type Tab = (typeof TABS)[number];

export function App() {
  const [tab, setTab] = useState<Tab>('Hoje');
  return (
    <div class="app">
      <main class="content">
        <h1>{tab}</h1>
      </main>
      <nav class="tabbar">
        {TABS.map((t) => (
          <button key={t} type="button" class={t === tab ? 'tab active' : 'tab'} aria-current={t === tab} onClick={() => setTab(t)}>
            {t}
          </button>
        ))}
      </nav>
    </div>
  );
}
