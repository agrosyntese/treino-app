import { render, screen, fireEvent, waitFor } from '@testing-library/preact';
import { vi } from 'vitest';

vi.mock('../../src/ui/device', () => ({ restEndAlert: vi.fn(), primeAudio: vi.fn(), acquireWakeLock: vi.fn(async () => () => {}) }));
import { Session } from '../../src/ui/screens/Session';
import { restAfter } from '../../src/ui/screens/sessionLogic';
import { openRepo } from '../../src/storage/db';
import { SEED_WORKOUTS } from '../../src/domain/seed';
import { mkSession, mkSets } from '../helpers';

const A = SEED_WORKOUTS[0];
let k = 0;
async function setup(history = [mkSession('A', '2026-12-10', { sets: mkSets('a1', [[40, 8], [40, 8], [40, 8]]) })]) {
  const repo = await openRepo(`session-ui-${k++}`);
  const session = mkSession('A', '2026-12-17', { endedAt: undefined, sets: [] });
  await repo.upsertSession(session);
  const onFinish = vi.fn();
  render(<Session repo={repo} session={session} workout={A} history={history} onFinish={onFinish} />);
  return { repo, session, onFinish };
}

test('restAfter: bi-set first exercise rests 0, uneven extra set rests normally', () => {
  expect(restAfter(A, 2, 0)).toBe(0);   // a3 set 1 → straight to a4
  expect(restAfter(A, 3, 0)).toBe(90);  // a4 set 1 → rest
  expect(restAfter(A, 2, 3)).toBe(90);  // a3 set 4, a4 has only 3
  expect(restAfter(SEED_WORKOUTS[2], 5, 0)).toBe(30); // calf raise
});

test('prefills the weight with the suggestion', async () => {
  await setup();
  const w = screen.getByLabelText('Peso Desenvolvimento Militar (Barra) série 1') as HTMLInputElement;
  expect(w.value).toBe('42,5');
  expect(screen.getByText('↑ +2,5 kg: fechou 8 reps em todas as séries')).toBeTruthy();
});

test('confirming a set saves it and starts the 1:30 rest', async () => {
  const { repo } = await setup();
  fireEvent.click(screen.getByRole('button', { name: 'Confirmar Desenvolvimento Militar (Barra) série 1' }));
  await waitFor(async () => expect((await repo.activeSession())?.sets).toHaveLength(1));
  const saved = (await repo.activeSession())!.sets[0];
  expect(saved).toMatchObject({ exerciseId: 'a1', setIndex: 0, weightKg: 42.5, reps: 6 });
  expect(screen.getByText('1:30')).toBeTruthy();
});

test('bi-set: confirming a3 set 1 starts no rest and focuses a4 set 1', async () => {
  await setup([]);
  fireEvent.click(screen.getByRole('button', { name: 'Ir para Supino Inclinado (Halter) série 1' }));
  fireEvent.input(screen.getByLabelText('Peso Supino Inclinado (Halter) série 1'), { target: { value: '24' } });
  fireEvent.click(screen.getByRole('button', { name: 'Confirmar Supino Inclinado (Halter) série 1' }));
  // the partner's card gets the focus, not its input: no soft keyboard over the steppers and Concluir
  const partner = () => screen.getByLabelText('Peso Elevação Lateral (Halter) série 1').closest('.focus-card') as HTMLElement;
  await waitFor(() => expect(document.activeElement).toBe(partner()));
  expect(partner().getAttribute('tabindex')).toBe('-1');
  expect(document.activeElement?.tagName).not.toBe('INPUT');
  expect(screen.queryByText('1:30')).toBeNull();
});

test('typing "37,5" saves 37.5', async () => {
  const { repo } = await setup();
  fireEvent.input(screen.getByLabelText('Peso Desenvolvimento Militar (Barra) série 1'), { target: { value: '37,5' } });
  fireEvent.click(screen.getByRole('button', { name: 'Confirmar Desenvolvimento Militar (Barra) série 1' }));
  await waitFor(async () => expect((await repo.activeSession())?.sets[0]?.weightKg).toBe(37.5));
});

test('finishing stores endedAt and calls onFinish', async () => {
  vi.spyOn(window, 'confirm').mockReturnValue(true);
  const { repo, onFinish } = await setup();
  fireEvent.click(screen.getByRole('button', { name: 'Finalizar treino' }));
  await waitFor(() => expect(onFinish).toHaveBeenCalled());
  expect(await repo.activeSession()).toBeNull();
});

import { clock } from '../../src/ui/screens/sessionLogic';
test('session clock formats elapsed seconds', () => {
  expect(clock(65)).toBe('01:05');
  expect(clock(3725)).toBe('1:02:05');
});

test('after confirming a set, the next unconfirmed sets repeat its weight', async () => {
  await setup([]);
  fireEvent.input(screen.getByLabelText('Peso Desenvolvimento Militar (Barra) série 1'), { target: { value: '40' } });
  fireEvent.click(screen.getByRole('button', { name: 'Confirmar Desenvolvimento Militar (Barra) série 1' }));
  await waitFor(() =>
    expect((screen.getByLabelText('Peso Desenvolvimento Militar (Barra) série 2') as HTMLInputElement).value).toBe('40'),
  );
  fireEvent.click(screen.getByRole('button', { name: 'Confirmar Desenvolvimento Militar (Barra) série 2' }));
  await waitFor(() =>
    expect((screen.getByLabelText('Peso Desenvolvimento Militar (Barra) série 3') as HTMLInputElement).value).toBe('40'),
  );
});
