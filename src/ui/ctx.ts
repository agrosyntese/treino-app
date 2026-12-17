import type { AppData, Repo } from '../storage/db';

export interface Ctx {
  repo: Repo;
  data: AppData;
  reload: () => Promise<void>;
  /** today's local date (YYYY-MM-DD) */
  today: () => string;
  /** show a toast: success ones fade after 2.5 s, errors stay until tapped */
  notify: (message: string, kind?: 'ok' | 'error') => void;
}

export const SAVE_ERROR = 'Não foi possível salvar: tente de novo.';

/** Runs a save; on success shows `okMessage` (if any), on a rejected promise shows the error toast. Resolves true when saved. */
export async function guarded(ctx: Ctx, fn: () => Promise<unknown>, okMessage?: string): Promise<boolean> {
  try {
    await fn();
  } catch {
    ctx.notify(SAVE_ERROR, 'error');
    return false;
  }
  if (okMessage) ctx.notify(okMessage);
  return true;
}

export const latestWeight = (data: AppData): number | null =>
  data.checkins.length ? data.checkins[data.checkins.length - 1].weightKg : null;

export const newId = () => (globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`);
