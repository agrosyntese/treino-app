import { localDate } from '../domain/dates';
import { MAX_WORKOUTS } from '../domain/workouts';
import type { AppData, Repo } from './db';

export interface BackupFile { filename: string; json: string; }
export type ParseResult = { ok: true; data: AppData } | { ok: false; error: string };

const INVALID = 'Arquivo inválido: não é um backup do app.';

export function serializeBackup(d: AppData, now: Date): BackupFile {
  return { filename: `treino-backup-${localDate(now)}.json`, json: JSON.stringify({ ...d, version: 2 }) };
}

export function parseBackup(json: string): ParseResult {
  let x: unknown;
  try {
    x = JSON.parse(json);
  } catch {
    return { ok: false, error: INVALID };
  }
  const o = x as Partial<AppData> | null;
  if (!o || typeof o !== 'object') return { ok: false, error: INVALID };
  if (o.version !== 1 && o.version !== 2) return { ok: false, error: 'Backup de uma versão diferente do app.' };
  const arrays = ['workouts', 'sessions', 'checkins', 'measurements', 'suggestions'] as const;
  if (!o.profile || typeof o.profile !== 'object' || !o.meta || typeof o.meta !== 'object' || arrays.some((k) => !Array.isArray(o[k]))) {
    return { ok: false, error: 'Backup incompleto: faltam dados.' };
  }
  const str = (x: unknown) => typeof x === 'string' && x.length > 0;
  const num = (x: unknown) => typeof x === 'number' && Number.isFinite(x);
  const d = o as AppData;
  const ids = d.workouts.map((w) => (w as { id?: unknown })?.id);
  const valid =
    ids.length >= 1 && ids.length <= MAX_WORKOUTS && ids.every(str) && new Set(ids).size === ids.length &&
    d.workouts.every((w) => Array.isArray(w.exercises)) &&
    d.sessions.every((s) => s && str(s.id) && str(s.date) && str(s.startedAt) && Array.isArray(s.sets)) &&
    d.checkins.every((c) => c && str(c.weekStart) && num(c.weightKg)) &&
    d.measurements.every((m) => m && str(m.date)) &&
    d.suggestions.every((s) => s && str(s.id));
  if (!valid) return { ok: false, error: 'Backup com dados inválidos: nada foi alterado.' };
  return { ok: true, data: d };
}

/** Validates first; only replaces the data when the file is valid. */
export async function restoreBackup(repo: Repo, json: string): Promise<ParseResult> {
  const r = parseBackup(json);
  if (r.ok) await repo.replaceAll(r.data);
  return r;
}

/** Android: share sheet (Drive, WhatsApp…); fallback: download. */
export async function shareOrDownload(file: BackupFile): Promise<void> {
  const blob = new Blob([file.json], { type: 'application/json' });
  const f = new File([blob], file.filename, { type: 'application/json' });
  if (navigator.canShare?.({ files: [f] })) {
    try {
      await navigator.share({ files: [f], title: 'Backup do treino' });
      return;
    } catch (e) {
      if ((e as DOMException).name === 'AbortError') throw e;
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = file.filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
