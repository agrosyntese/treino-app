import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import { DEFAULT_PROFILE, SEED_WORKOUTS } from '../domain/seed';
import type { Measurement, Profile, Session, Suggestion, WeeklyCheckin, WorkoutTemplate } from '../domain/types';

export interface AppMeta { lastBackupAt: string | null; onboarded: boolean; }
export interface AppData {
  version: 1 | 2;
  profile: Profile;
  workouts: WorkoutTemplate[];
  sessions: Session[];
  checkins: WeeklyCheckin[];
  measurements: Measurement[];
  suggestions: Suggestion[];
  meta: AppMeta;
}

export interface Repo {
  load(): Promise<AppData>;
  saveProfile(p: Profile): Promise<void>;
  saveWorkouts(w: WorkoutTemplate[]): Promise<void>;
  upsertSession(s: Session): Promise<void>;
  deleteSession(id: string): Promise<void>;
  activeSession(): Promise<Session | null>;
  upsertCheckin(c: WeeklyCheckin): Promise<void>;
  addMeasurement(m: Measurement): Promise<void>;
  upsertSuggestion(s: Suggestion): Promise<void>;
  setMeta(m: Partial<AppMeta>): Promise<void>;
  replaceAll(d: AppData): Promise<void>;
}

interface Schema extends DBSchema {
  kv: { key: string; value: unknown };
  sessions: { key: string; value: Session };
  checkins: { key: string; value: WeeklyCheckin };
  measurements: { key: string; value: Measurement };
  suggestions: { key: string; value: Suggestion };
}

const STORES = ['kv', 'sessions', 'checkins', 'measurements', 'suggestions'] as const;
const DEFAULT_META: AppMeta = { lastBackupAt: null, onboarded: false };
const clone = <T>(x: T): T => structuredClone(x);

export async function openRepo(dbName = 'treino'): Promise<Repo> {
  const db: IDBPDatabase<Schema> = await openDB<Schema>(dbName, 1, {
    upgrade(d) {
      d.createObjectStore('kv');
      d.createObjectStore('sessions', { keyPath: 'id' });
      d.createObjectStore('checkins', { keyPath: 'weekStart' });
      d.createObjectStore('measurements', { keyPath: 'date' });
      d.createObjectStore('suggestions', { keyPath: 'id' });
    },
  });
  try {
    await navigator.storage?.persist?.();
  } catch {
    /* best effort */
  }

  const getKv = async <T>(key: string, fallback: T): Promise<T> => ((await db.get('kv', key)) as T | undefined) ?? fallback;
  const meta = () => getKv<AppMeta>('meta', DEFAULT_META);

  return {
    async load() {
      const workouts = await db.get('kv', 'workouts');
      if (!workouts) {
        await db.put('kv', clone(SEED_WORKOUTS), 'workouts');
        await db.put('kv', clone(DEFAULT_PROFILE), 'profile');
        await db.put('kv', clone(DEFAULT_META), 'meta');
      }
      return {
        version: 2,
        profile: await getKv('profile', clone(DEFAULT_PROFILE)),
        workouts: await getKv('workouts', clone(SEED_WORKOUTS)),
        sessions: (await db.getAll('sessions')).sort((a, b) => (a.date + a.startedAt).localeCompare(b.date + b.startedAt)),
        checkins: (await db.getAll('checkins')).sort((a, b) => a.weekStart.localeCompare(b.weekStart)),
        measurements: (await db.getAll('measurements')).sort((a, b) => a.date.localeCompare(b.date)),
        suggestions: (await db.getAll('suggestions')).sort((a, b) => a.createdAt.localeCompare(b.createdAt)),
        meta: { ...DEFAULT_META, ...(await meta()) },
      };
    },
    async saveProfile(p) { await db.put('kv', clone(p), 'profile'); },
    async saveWorkouts(w) { await db.put('kv', clone(w), 'workouts'); },
    async upsertSession(s) { await db.put('sessions', clone(s)); },
    async deleteSession(id) { await db.delete('sessions', id); },
    async activeSession() {
      const open = (await db.getAll('sessions')).filter((s) => !s.endedAt);
      open.sort((a, b) => b.startedAt.localeCompare(a.startedAt));
      return open[0] ?? null;
    },
    async upsertCheckin(c) { await db.put('checkins', clone(c)); },
    async addMeasurement(m) { await db.put('measurements', clone(m)); },
    async upsertSuggestion(s) { await db.put('suggestions', clone(s)); },
    async setMeta(m) { await db.put('kv', { ...DEFAULT_META, ...(await meta()), ...m }, 'meta'); },
    async replaceAll(d) {
      const tx = db.transaction(STORES, 'readwrite');
      try {
        await Promise.all(STORES.map((s) => tx.objectStore(s).clear()));
        const kv = tx.objectStore('kv');
        await kv.put(clone(d.profile), 'profile');
        await kv.put(clone(d.workouts), 'workouts');
        await kv.put(clone(d.meta), 'meta');
        for (const s of d.sessions) await tx.objectStore('sessions').put(clone(s));
        for (const c of d.checkins) await tx.objectStore('checkins').put(clone(c));
        for (const m of d.measurements) await tx.objectStore('measurements').put(clone(m));
        for (const s of d.suggestions) await tx.objectStore('suggestions').put(clone(s));
        await tx.done;
      } catch (e) {
        try { tx.abort(); } catch { /* already aborted */ }
        await tx.done.catch(() => {});
        throw e;
      }
    },
  };
}
