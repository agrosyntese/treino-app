import { render, screen, fireEvent, waitFor } from '@testing-library/preact';
import { vi } from 'vitest';

vi.mock('../../src/ui/device', () => ({ restEndAlert: vi.fn(), primeAudio: vi.fn(), acquireWakeLock: vi.fn(async () => () => {}) }));
import { App } from '../../src/ui/App';
import { Session } from '../../src/ui/screens/Session';
import { SessionSummary } from '../../src/ui/components/SessionSummary';
import { openRepo } from '../../src/storage/db';
import { SEED_WORKOUTS } from '../../src/domain/seed';
import { mkSession } from '../helpers';

let k = 0;
async function seeded(cut: boolean) {
  const name = `cut-ui-${k++}`;
  const repo = await openRepo(name);
  const d = await repo.load();
  await repo.setMeta({ onboarded: true, lastBackupAt: '2026-12-16T10:00:00.000Z' });
  await repo.saveProfile({ ...d.profile, age: 30, heightCm: 175, goalWeightKg: 80, ...(cut ? { cutActive: true, foodDeficitKcal: 462, cardioWeeklyKcalTarget: 1848 } : {}) });
  return { name, repo };
}

test('activating the cut shows the daily intake target and weekly cardio', async () => {
  const { name, repo } = await seeded(false);
  await repo.upsertCheckin({ weekStart: '2026-12-14', weightKg: 88, avgIntakeKcal: null });
  render(<App dbName={name} today="2026-12-17" />);
  fireEvent.click(await screen.findByRole('button', { name: 'Secagem' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Começar secagem' }));
  expect(await screen.findByText('2.063 kcal')).toBeTruthy();
  expect(screen.getByText('1.848 kcal · ~21 km de corrida')).toBeTruthy();
  const p = (await repo.load()).profile;
  expect(p).toMatchObject({ cutActive: true, foodDeficitKcal: 462, cardioWeeklyKcalTarget: 1848 });
});

test('weekly check-in saves and shows the recalibration', async () => {
  const { name, repo } = await seeded(true);
  await repo.upsertCheckin({ weekStart: '2026-11-30', weightKg: 88.4, avgIntakeKcal: null });
  await repo.upsertCheckin({ weekStart: '2026-12-07', weightKg: 88.2, avgIntakeKcal: null });
  render(<App dbName={name} today="2026-12-17" />);
  fireEvent.click(await screen.findByRole('button', { name: 'Secagem' }));
  fireEvent.input(await screen.findByLabelText('Peso desta semana (kg)'), { target: { value: '88' } });
  fireEvent.input(screen.getByLabelText('Média de kcal por dia (FatSecret)'), { target: { value: '2000' } });
  fireEvent.click(screen.getByRole('button', { name: 'Salvar check-in' }));
  expect(await screen.findByText(/cardio 1\.848 → 2\.033 kcal\/sem/)).toBeTruthy();
  const d = await repo.load();
  expect(d.checkins.at(-1)).toEqual({ weekStart: '2026-12-14', weightKg: 88, avgIntakeKcal: 2000 });
  expect(d.profile.cardioWeeklyKcalTarget).toBe(2033);
});

test('the session summary shows calories as a range', () => {
  const s = mkSession('A', '2026-12-17', { startedAt: '2026-12-17T18:00:00', endedAt: '2026-12-17T19:00:00', bodyWeightKg: 88 });
  render(<SessionSummary session={s} weightKg={88} />);
  expect(screen.getByText('350–530 kcal')).toBeTruthy();
});

test('cardio row is prefilled with the suggested km for the chosen type', async () => {
  const repo = await openRepo(`cut-ui-${k++}`);
  const session = mkSession('A', '2026-12-17', { endedAt: undefined });
  const km = { corrida: 3.5, caminhada: 6.4, caminhada_inclinada: 4.7 };
  render(<Session repo={repo} session={session} workout={SEED_WORKOUTS[0]} history={[]} onFinish={() => {}} cardioSuggestKm={(t) => km[t]} />);
  const input = screen.getByLabelText('Distância km') as HTMLInputElement;
  expect(input.value).toBe('3,5');
  fireEvent.change(screen.getByLabelText('Tipo de cardio'), { target: { value: 'caminhada' } });
  await waitFor(() => expect((screen.getByLabelText('Distância km') as HTMLInputElement).value).toBe('6,4'));
});
