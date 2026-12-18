import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/preact';
import { afterEach, vi } from 'vitest';

const hooks = vi.hoisted(() => ({ failProfile: false }));
vi.mock('../../src/storage/db', async (orig) => {
  const m = await orig<typeof import('../../src/storage/db')>();
  return {
    ...m,
    openRepo: async (name?: string) => {
      const repo = await m.openRepo(name);
      const saveProfile = repo.saveProfile.bind(repo);
      repo.saveProfile = async (p) => {
        if (hooks.failProfile) throw new Error('disk full');
        return saveProfile(p);
      };
      return repo;
    },
  };
});
import { App } from '../../src/ui/App';
import { openRepo } from '../../src/storage/db';

let k = 0;
async function seeded() {
  const name = `toast-ui-${k++}`;
  const repo = await openRepo(name);
  await repo.load();
  await repo.setMeta({ onboarded: true, lastBackupAt: '2026-12-16T10:00:00.000Z' });
  return name;
}

afterEach(() => {
  cleanup();
  hooks.failProfile = false;
  vi.useRealTimers();
});

test('the tab bar has Treino, Secagem, Corpo, Análise, Ajustes', async () => {
  render(<App dbName={await seeded()} today="2026-12-17" />);
  for (const label of ['Treino', 'Secagem', 'Corpo', 'Análise', 'Ajustes']) {
    expect(await screen.findByRole('button', { name: label })).toBeTruthy();
  }
});

test('saving the profile shows "✓ Perfil salvo" and it disappears after 2.5 s', async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  render(<App dbName={await seeded()} today="2026-12-17" />);
  fireEvent.click(await screen.findByRole('button', { name: 'Ajustes' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Salvar perfil' }));
  expect((await screen.findByRole('status')).textContent).toBe('✓ Perfil salvo');
  await vi.advanceTimersByTimeAsync(2600);
  await waitFor(() => expect(screen.queryByRole('status')).toBeNull());
});

test('a failed save shows an error toast that stays until tapped', async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  render(<App dbName={await seeded()} today="2026-12-17" />);
  fireEvent.click(await screen.findByRole('button', { name: 'Ajustes' }));
  const save = await screen.findByRole('button', { name: 'Salvar perfil' });
  hooks.failProfile = true;
  fireEvent.click(save);
  const alert = await screen.findByRole('alert');
  expect(alert.textContent).toBe('Não foi possível salvar: tente de novo.');
  await vi.advanceTimersByTimeAsync(5000);
  expect(screen.getByRole('alert')).toBeTruthy();
  fireEvent.click(screen.getByRole('alert'));
  await waitFor(() => expect(screen.queryByRole('alert')).toBeNull());
});

test('saving measurements, check-in and workout shows its toast', async () => {
  render(<App dbName={await seeded()} today="2026-12-17" />);

  fireEvent.click(await screen.findByRole('button', { name: 'Corpo' }));
  const vals: Record<string, string> = { Ombro: '120', Peito: '105', Cintura: '80', Braço: '38', Coxa: '60', Panturrilha: '39' };
  for (const [label, v] of Object.entries(vals)) fireEvent.input(await screen.findByLabelText(`${label} (cm)`), { target: { value: v } });
  fireEvent.click(screen.getByRole('button', { name: 'Salvar medidas' }));
  expect((await screen.findByRole('status')).textContent).toBe('✓ Medidas salvas');
  fireEvent.click(screen.getByRole('status'));

  fireEvent.click(screen.getByRole('button', { name: 'Secagem' }));
  fireEvent.input(await screen.findByLabelText('Peso desta semana (kg)'), { target: { value: '88' } });
  fireEvent.click(screen.getByRole('button', { name: 'Salvar check-in' }));
  await waitFor(() => expect(screen.getByRole('status').textContent).toBe('✓ Check-in salvo'));
  fireEvent.click(screen.getByRole('status'));

  fireEvent.click(screen.getByRole('button', { name: 'Ajustes' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Abrir treino A' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Salvar treino' }));
  await waitFor(() => expect(screen.getByRole('status').textContent).toBe('✓ Treino salvo'));
});
