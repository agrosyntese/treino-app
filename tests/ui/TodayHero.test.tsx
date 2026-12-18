import { render, screen, fireEvent, within, waitFor } from '@testing-library/preact';
import { vi } from 'vitest';

vi.mock('../../src/ui/device', () => ({ restEndAlert: vi.fn(), primeAudio: vi.fn(), acquireWakeLock: vi.fn(async () => () => {}) }));
import { App } from '../../src/ui/App';
import { Session } from '../../src/ui/screens/Session';
import { BackupCard } from '../../src/ui/components/BackupCard';
import { openRepo } from '../../src/storage/db';
import { SEED_WORKOUTS } from '../../src/domain/seed';
import { workoutMinutes } from '../../src/domain/workoutTime';
import { mkSession } from '../helpers';

let k = 0;
const A = SEED_WORKOUTS.find((w) => w.id === 'A')!;

async function onboarded() {
  const name = `hero-${k++}`;
  const repo = await openRepo(name);
  await repo.load();
  await repo.setMeta({ onboarded: true, lastBackupAt: '2026-12-16T10:00:00.000Z' });
  return { name, repo };
}

afterEach(() => vi.restoreAllMocks());

test('the Treino tab shows the hero card with the estimate and "Começar treino"', async () => {
  const { name } = await onboarded();
  render(<App dbName={name} today="2026-12-17" />);
  expect(await screen.findByText('A · Push')).toBeTruthy();
  expect(screen.getByText(`9 exercícios · 29 séries · ~${workoutMinutes(A)} min`)).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Começar treino' })).toBeTruthy();
});

test('with an open session the hero button reads "Continuar treino A"', async () => {
  const { name, repo } = await onboarded();
  await repo.upsertSession(mkSession('A', '2026-12-17', { endedAt: undefined }));
  render(<App dbName={name} today="2026-12-17" />);
  expect(await screen.findByRole('button', { name: 'Continuar treino A' })).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Começar treino' })).toBeNull();
});

async function sessionOfA(extra: Partial<Parameters<typeof Session>[0]> = {}) {
  const repo = await openRepo(`hero-s-${k++}`);
  const session = mkSession('A', '2026-12-17', { endedAt: undefined, sets: [] });
  await repo.upsertSession(session);
  const utils = render(<Session repo={repo} session={session} workout={A} history={[]} onFinish={vi.fn()} {...extra} />);
  return { repo, session, ...utils };
}

test('bi-set: new header copy, target on the focus card and the pair color', async () => {
  await sessionOfA();
  fireEvent.click(screen.getByRole('button', { name: 'Ir para Supino Inclinado (Halter) série 1' }));
  const g = screen.getByRole('group', { name: 'Bi-set: Supino Inclinado (Halter) + Elevação Lateral (Halter)' });
  expect(within(g).getByText('Alterne 1 série de cada, sem descanso. Descanse depois do par.')).toBeTruthy();
  const focus = g.querySelector('.focus-card') as HTMLElement;
  expect(focus.classList.contains('pair')).toBe(true);
  expect(within(focus).getByText('meta 10–12 reps')).toBeTruthy();
});

test('a focus card outside a bi-set keeps the accent color and shows its target', async () => {
  const { container } = await sessionOfA();
  const focus = container.querySelector('.focus-card') as HTMLElement;
  expect(focus.classList.contains('pair')).toBe(false);
  expect(within(focus).getByText('meta 6–8 reps')).toBeTruthy();
});

test('the weight value is followed by a "kg" unit without changing the input name', async () => {
  const { container } = await sessionOfA();
  const focus = container.querySelector('.focus-card') as HTMLElement;
  expect(within(focus).getByLabelText('Peso Desenvolvimento Militar (Barra) série 1')).toBeTruthy();
  expect(focus.querySelector('.funit')?.textContent).toBe('kg');
});

test('a failed cancel shows an error toast and stays on the workout', async () => {
  const notify = vi.fn();
  const { repo } = await sessionOfA({ notify });
  vi.spyOn(repo, 'deleteSession').mockRejectedValue(new Error('disk'));
  fireEvent.click(screen.getByRole('button', { name: 'Cancelar treino' }));
  await waitFor(() => expect(notify).toHaveBeenCalledWith('Não foi possível cancelar: tente de novo.', 'error'));
  expect(screen.getByRole('button', { name: 'Finalizar treino' })).toBeTruthy();
});

async function backupCtx(share: () => Promise<void>) {
  vi.resetModules();
  vi.doMock('../../src/storage/backup', async (orig) => ({ ...(await orig<object>()), shareOrDownload: share }));
  const { BackupCard: Card } = await import('../../src/ui/components/BackupCard');
  const { repo } = await onboarded();
  const data = await repo.load();
  const notify = vi.fn();
  render(<Card ctx={{ repo, data, reload: async () => {}, today: () => '2026-12-17', notify }} />);
  return notify;
}

test('dismissing the share sheet is not an error', async () => {
  const notify = await backupCtx(async () => { throw new DOMException('dismissed', 'AbortError'); });
  fireEvent.click(screen.getByRole('button', { name: 'Exportar backup' }));
  await new Promise((r) => setTimeout(r, 20));
  expect(notify).not.toHaveBeenCalled();
});

test('a real backup failure is still an error toast', async () => {
  const notify = await backupCtx(async () => { throw new Error('boom'); });
  fireEvent.click(screen.getByRole('button', { name: 'Exportar backup' }));
  await waitFor(() => expect(notify).toHaveBeenCalledWith(expect.any(String), 'error'));
});

void BackupCard;
