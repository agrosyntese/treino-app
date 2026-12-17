import { useEffect, useState } from 'preact/hooks';
import { localDate } from '../domain/dates';
import { openRepo, type AppData, type Repo } from '../storage/db';
import type { Ctx } from './ctx';
import { Settings } from './screens/Settings';
import { Today } from './screens/Today';
import './app.css';

export const TABS = ['Hoje', 'Secagem', 'Corpo', 'Histórico', 'Ajustes'] as const;
export type Tab = (typeof TABS)[number];

export function App({ dbName, today }: { dbName?: string; today?: string }) {
  const [tab, setTab] = useState<Tab>('Hoje');
  const [repo, setRepo] = useState<Repo | null>(null);
  const [data, setData] = useState<AppData | null>(null);

  useEffect(() => {
    void openRepo(dbName).then(async (r) => {
      setRepo(r);
      setData(await r.load());
    });
  }, []);

  const ctx: Ctx | null =
    repo && data
      ? { repo, data, reload: async () => setData(await repo.load()), today: () => today ?? localDate(new Date()) }
      : null;

  return (
    <div class="app">
      <main class="content">
        {!ctx ? (
          <p class="muted">Carregando…</p>
        ) : tab === 'Hoje' ? (
          <Today ctx={ctx} />
        ) : tab === 'Ajustes' ? (
          <Settings ctx={ctx} />
        ) : (
          <h1>{tab}</h1>
        )}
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
