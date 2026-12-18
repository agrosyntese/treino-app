import { render, screen, fireEvent, waitFor } from '@testing-library/preact';
import { vi } from 'vitest';

vi.mock('../../src/ui/device', () => ({ restEndAlert: vi.fn(), primeAudio: vi.fn(), acquireWakeLock: vi.fn(async () => () => {}) }));
import { App } from '../../src/ui/App';
import { openRepo } from '../../src/storage/db';
import { mkSession, mkSets } from '../helpers';

let k = 0;
const db = () => `today-ui-${k++}`;

async function onboarded(name: string) {
  const repo = await openRepo(name);
  await repo.load();
  await repo.setMeta({ onboarded: true });
  return repo;
}

test('first open shows the profile form', async () => {
  render(<App dbName={db()} today="2026-12-17" />);
  expect(await screen.findByText('Seu perfil')).toBeTruthy();
});

test('after onboarding with no history it suggests Treino A and saves the first weigh-in', async () => {
  const name = db();
  render(<App dbName={name} today="2026-12-17" />);
  fireEvent.input(await screen.findByLabelText('Peso atual (kg)'), { target: { value: '88,4' } });
  fireEvent.click(screen.getByRole('button', { name: 'Salvar perfil' }));
  expect(await screen.findByText('A · Push')).toBeTruthy();
  const d = await (await openRepo(name)).load();
  expect(d.meta.onboarded).toBe(true);
  expect(d.checkins).toEqual([{ weekStart: '2026-12-14', weightKg: 88.4, avgIntakeKcal: null }]);
});

test('an unfinished session shows "Continuar treino" and reopens with its saved sets', async () => {
  const name = db();
  const repo = await onboarded(name);
  await repo.upsertSession(mkSession('B', '2026-12-17', { endedAt: undefined, sets: mkSets('b1', [[100, 6]]) }));
  render(<App dbName={name} today="2026-12-17" />);
  fireEvent.click(await screen.findByRole('button', { name: 'Continuar treino B' }));
  const w = (await screen.findByLabelText('Peso Levantamento Terra série 2')) as HTMLInputElement;
  expect(w.value).toBe('100'); // série 1 is already logged, the focus is on série 2
  expect(screen.getByRole('button', { name: 'Corrigir Levantamento Terra série 1' }).textContent).toBe('1 · 100 kg × 6 ✓');
});

test('after three consecutive days it says today is a rest day', async () => {
  const name = db();
  const repo = await onboarded(name);
  for (const [w, d] of [['A', '2026-12-14'], ['B', '2026-12-15'], ['C', '2026-12-16']] as const) await repo.upsertSession(mkSession(w, d));
  render(<App dbName={name} today="2026-12-17" />);
  expect(await screen.findByText('Hoje é dia de descanso')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Treinar mesmo assim' })).toBeTruthy();
});

test('starting a workout creates a session with the latest body weight', async () => {
  const name = db();
  const repo = await onboarded(name);
  await repo.upsertCheckin({ weekStart: '2026-12-14', weightKg: 87.2, avgIntakeKcal: null });
  render(<App dbName={name} today="2026-12-17" />);
  fireEvent.click(await screen.findByRole('button', { name: 'Começar treino' }));
  await screen.findByRole('button', { name: 'Finalizar treino' });
  const s = await repo.activeSession();
  expect(s).toMatchObject({ workoutId: 'A', date: '2026-12-17', bodyWeightKg: 87.2 });
});

test('a workout suggests today\'s cardio km and shows a summary when finished', async () => {
  const name = db();
  const repo = await onboarded(name);
  await repo.upsertCheckin({ weekStart: '2026-12-14', weightKg: 88, avgIntakeKcal: null });
  render(<App dbName={name} today="2026-12-14" />);
  fireEvent.click(await screen.findByRole('button', { name: 'Começar treino' }));
  const km = (await screen.findByLabelText('Distância km')) as HTMLInputElement;
  expect(km.value).toBe('3,5'); // 21 km/week over 6 training days
  vi.spyOn(window, 'confirm').mockReturnValue(true);
  fireEvent.click(screen.getByRole('button', { name: 'Finalizar treino' }));
  expect(await screen.findByText('Resumo do treino A')).toBeTruthy();
});
