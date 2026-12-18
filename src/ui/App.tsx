import { useEffect, useState } from 'preact/hooks';
import { localDate } from '../domain/dates';
import { openRepo, type AppData, type Repo } from '../storage/db';
import type { Ctx } from './ctx';
import { dueReminders, REMINDER_TEXT, type Reminder } from './reminders';
import { discardStale } from './suggest';
import { Body } from './screens/Body';
import { Cut } from './screens/Cut';
import { Analysis } from './screens/Analysis';
import { Settings } from './screens/Settings';
import { Today } from './screens/Today';
import { Icon, type IconName } from './components/Icon';
import { Toasts, useToasts } from './toast';
import './app.css';

export const TABS = ['Treino', 'Secagem', 'Corpo', 'Análise', 'Ajustes'] as const;
export type Tab = (typeof TABS)[number];

const TAB_ICON: Record<Tab, IconName> = { Treino: 'treino', Secagem: 'secagem', Corpo: 'corpo', Análise: 'analise', Ajustes: 'ajustes' };

const REMINDER_TAB: Record<Reminder, Tab> = { checkin: 'Secagem', measurements: 'Corpo', backup: 'Ajustes' };

export function App({ dbName, today }: { dbName?: string; today?: string }) {
  const [tab, setTab] = useState<Tab>('Treino');
  const [repo, setRepo] = useState<Repo | null>(null);
  const [data, setData] = useState<AppData | null>(null);
  const { toasts, notify, dismiss } = useToasts();

  useEffect(() => {
    void openRepo(dbName).then(async (r) => {
      setRepo(r);
      const d = await r.load();
      try {
        await discardStale(r, d); // a v1 or orphaned pending proposal is not shown
      } catch {
        // not saved: the app still opens, and the next refresh tries again
      }
      setData(d);
    });
  }, []);

  const ctx: Ctx | null =
    repo && data
      ? { repo, data, reload: async () => setData(await repo.load()), today: () => today ?? localDate(new Date()), notify }
      : null;

  return (
    <div class="app">
      <main class="content">
        {ctx && ctx.data.meta.onboarded && (
          <div class="reminders">
            {dueReminders(ctx.data, ctx.today()).map((r) => (
              <button key={r} type="button" class="reminder" onClick={() => setTab(REMINDER_TAB[r])}>{REMINDER_TEXT[r]} →</button>
            ))}
          </div>
        )}
        {ctx && (
          // kept mounted so an open workout (and its rest timer) survives tab switches
          <div hidden={tab !== 'Treino'}>
            <Today ctx={ctx} />
          </div>
        )}
        {!ctx ? (
          <p class="muted">Carregando…</p>
        ) : tab === 'Treino' ? null : tab === 'Secagem' ? (
          <Cut ctx={ctx} />
        ) : tab === 'Corpo' ? (
          <Body ctx={ctx} />
        ) : tab === 'Análise' ? (
          <Analysis ctx={ctx} />
        ) : tab === 'Ajustes' ? (
          <Settings ctx={ctx} />
        ) : (
          <h1>{tab}</h1>
        )}
      </main>
      <nav class="tabbar">
        {TABS.map((t) => (
          <button key={t} type="button" class={t === tab ? 'tab active' : 'tab'} aria-current={t === tab} onClick={() => setTab(t)}>
            <Icon name={TAB_ICON[t]} />
            {t}
          </button>
        ))}
      </nav>
      <Toasts toasts={toasts} dismiss={dismiss} />
    </div>
  );
}
