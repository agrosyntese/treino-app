import { render, screen, fireEvent, waitFor, within } from '@testing-library/preact';
import { vi } from 'vitest';

vi.mock('../../src/ui/device', () => ({ restEndAlert: vi.fn(), primeAudio: vi.fn(), acquireWakeLock: vi.fn(async () => () => {}) }));
import { App } from '../../src/ui/App';
import { Session } from '../../src/ui/screens/Session';
import { openRepo } from '../../src/storage/db';
import { SEED_WORKOUTS } from '../../src/domain/seed';
import { mkSession } from '../helpers';

let k = 0;
async function sessionOf(workoutIndex: number) {
  const w = SEED_WORKOUTS[workoutIndex];
  const repo = await openRepo(`stepper-${k++}`);
  const session = mkSession(w.id, '2026-12-17', { endedAt: undefined, sets: [] });
  await repo.upsertSession(session);
  render(<Session repo={repo} session={session} workout={w} history={[]} onFinish={vi.fn()} />);
  return { repo, session };
}
const val = (label: string) => (screen.getByLabelText(label) as HTMLInputElement).value;

test('+ and − change the weight by the exercise increment', async () => {
  await sessionOf(0);
  const w = 'Peso Desenvolvimento Militar (Barra) série 1';
  fireEvent.click(screen.getByRole('button', { name: 'Aumentar peso Desenvolvimento Militar (Barra) série 1' }));
  expect(val(w)).toBe('2,5'); // empty starts from 0
  fireEvent.input(screen.getByLabelText(w), { target: { value: '40' } });
  fireEvent.click(screen.getByRole('button', { name: 'Aumentar peso Desenvolvimento Militar (Barra) série 1' }));
  expect(val(w)).toBe('42,5');
  fireEvent.click(screen.getByRole('button', { name: 'Diminuir peso Desenvolvimento Militar (Barra) série 1' }));
  fireEvent.click(screen.getByRole('button', { name: 'Diminuir peso Desenvolvimento Militar (Barra) série 1' }));
  expect(val(w)).toBe('37,5');
});

test('+ and − change reps by 1 and never go below 0', async () => {
  await sessionOf(0);
  const r = 'Reps Desenvolvimento Militar (Barra) série 1';
  expect(val(r)).toBe('6');
  fireEvent.click(screen.getByRole('button', { name: 'Aumentar reps Desenvolvimento Militar (Barra) série 1' }));
  expect(val(r)).toBe('7');
  fireEvent.input(screen.getByLabelText(r), { target: { value: '0' } });
  fireEvent.click(screen.getByRole('button', { name: 'Diminuir reps Desenvolvimento Militar (Barra) série 1' }));
  expect(val(r)).toBe('0');
});

test('confirming after using the buttons saves the stepped values', async () => {
  const { repo, session } = await sessionOf(0);
  fireEvent.input(screen.getByLabelText('Peso Desenvolvimento Militar (Barra) série 1'), { target: { value: '40' } });
  fireEvent.click(screen.getByRole('button', { name: 'Aumentar peso Desenvolvimento Militar (Barra) série 1' }));
  fireEvent.click(screen.getByRole('button', { name: 'Aumentar reps Desenvolvimento Militar (Barra) série 1' }));
  fireEvent.click(screen.getByRole('button', { name: 'Confirmar Desenvolvimento Militar (Barra) série 1' }));
  await waitFor(async () => {
    const s = (await repo.load()).sessions.find((x) => x.id === session.id)!;
    expect(s.sets[0]).toMatchObject({ weightKg: 42.5, reps: 7 });
  });
});

test('timed exercises step seconds by 5', async () => {
  await sessionOf(1);
  fireEvent.click(screen.getByRole('button', { name: 'Ir para Prancha série 1' }));
  fireEvent.click(screen.getByRole('button', { name: 'Aumentar segundos Prancha série 1' }));
  expect(val('Segundos Prancha série 1')).toBe('65');
});

test('a bi-set is shown as one group with both exercises and the instruction', async () => {
  await sessionOf(0);
  const g = screen.getByRole('group', { name: 'Bi-set: Supino Inclinado (Halter) + Elevação Lateral (Halter)' });
  expect(within(g).getByText(/Alterne 1 série de cada, sem descanso\. Descanse depois do par\./)).toBeTruthy();
  expect(within(g).getByRole('heading', { name: /Supino Inclinado \(Halter\)/ })).toBeTruthy();
  expect(within(g).getByRole('heading', { name: /Elevação Lateral \(Halter\)/ })).toBeTruthy();
  expect(within(g).queryByRole('heading', { name: /Desenvolvimento Militar/ })).toBeNull();
});

async function appInWorkoutA() {
  const name = `swap-${k++}`;
  const repo = await openRepo(name);
  const d = await repo.load();
  await repo.setMeta({ onboarded: true, lastBackupAt: '2026-12-16T10:00:00.000Z' });
  await repo.saveProfile({ ...d.profile, age: 30, heightCm: 175 });
  await repo.upsertCheckin({ weekStart: '2026-12-14', weightKg: 88, avgIntakeKcal: null });
  render(<App dbName={name} today="2026-12-17" />);
  fireEvent.click(await screen.findByRole('button', { name: 'Começar treino' }));
  await screen.findByRole('button', { name: 'Finalizar treino' });
  return repo;
}

test('an exercise can be swapped for another one from inside the workout', async () => {
  const repo = await appInWorkoutA();
  fireEvent.click(screen.getByRole('button', { name: 'Trocar Supino Inclinado (Barra)' }));
  fireEvent.input(screen.getByLabelText('Novo exercício no lugar de Supino Inclinado (Barra)'), { target: { value: 'Supino Inclinado (Smith)' } });
  fireEvent.click(screen.getByRole('button', { name: 'Confirmar troca' }));
  expect(await screen.findByRole('heading', { name: /Supino Inclinado \(Smith\)/ })).toBeTruthy();
  expect(screen.queryByRole('heading', { name: /Supino Inclinado \(Barra\)/ })).toBeNull();
  const a = (await repo.load()).workouts.find((w) => w.id === 'A')!;
  expect(a.exercises[1].name).toBe('Supino Inclinado (Smith)');
  expect(a.exercises[1].id).not.toBe('a2');
  expect(a.exercises[1].groups).toEqual(['peito', 'ombro_frontal', 'triceps']);
  expect(a.exercises[1].sets).toBe(3);
});

test('an exercise that already has sets logged in this workout cannot be swapped', async () => {
  await appInWorkoutA();
  fireEvent.input(screen.getByLabelText('Peso Desenvolvimento Militar (Barra) série 1'), { target: { value: '40' } });
  fireEvent.click(screen.getByRole('button', { name: 'Confirmar Desenvolvimento Militar (Barra) série 1' }));
  await screen.findByRole('timer');
  expect(screen.queryByRole('button', { name: 'Trocar Desenvolvimento Militar (Barra)' })).toBeNull();
  expect(screen.getByRole('button', { name: 'Trocar Supino Inclinado (Barra)' })).toBeTruthy();
});
