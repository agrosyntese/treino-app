import type { AppData, Repo } from '../storage/db';

export interface Ctx {
  repo: Repo;
  data: AppData;
  reload: () => Promise<void>;
  /** today's local date (YYYY-MM-DD) */
  today: () => string;
}

export const latestWeight = (data: AppData): number | null =>
  data.checkins.length ? data.checkins[data.checkins.length - 1].weightKg : null;

export const newId = () => (globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`);
