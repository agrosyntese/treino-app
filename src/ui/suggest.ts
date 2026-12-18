import { bodyReadings } from '../domain/body';
import { daysBetween, localDate } from '../domain/dates';
import { trainDaysInRow } from '../domain/workouts';
import { proposeSuggestion } from '../domain/suggestions';
import type { Suggestion } from '../domain/types';
import type { AppData, Repo } from '../storage/db';

const key = (s: Suggestion) => s.changes.map((c) => `${c.exerciseId}:${c.deltaSets}`).sort().join('|');
const SNOOZE_DAYS = 28;

/** A pending proposal that touches a workout which no longer exists is turned down (and `d` updated in place). */
export async function discardStale(repo: Repo, d: AppData): Promise<void> {
  const ids = new Set(d.workouts.map((w) => w.id));
  for (const s of d.suggestions) {
    if (s.status === 'pending' && s.changes.some((c) => !ids.has(c.workoutId))) {
      s.status = 'rejected';
      await repo.upsertSuggestion(s);
    }
  }
}

/** The goal changed: pending proposals were made for the old goal. They are dropped without counting toward the snooze (only an explicit "Agora não" does). */
export async function supersedePending(repo: Repo): Promise<void> {
  const d = await repo.load();
  for (const s of d.suggestions) if (s.status === 'pending') await repo.upsertSuggestion({ ...s, status: 'superseded' });
}

/**
 * Proposes a structural change if none is pending; returns the pending one, the new one, or null. A proposal identical to one
 * the user turned down in the last 4 weeks is not repeated.
 */
export async function refreshSuggestion(repo: Repo, now = new Date()): Promise<Suggestion | null> {
  const d = await repo.load();
  await discardStale(repo, d);
  const pending = d.suggestions.find((s) => s.status === 'pending');
  if (pending) return pending;
  const readings = bodyReadings(d.measurements, d.checkins, d.profile.cutActive, d.profile.vRatioTarget);
  const s = proposeSuggestion(d.workouts, d.profile.shapeGoal, readings, now.toISOString(), trainDaysInRow(d.profile));
  if (!s) return null;
  const today = localDate(now);
  const recentlyRejected = d.suggestions.some(
    (x) => x.status === 'rejected' && key(x) === key(s) && daysBetween(localDate(new Date(x.createdAt)), today) < SNOOZE_DAYS,
  );
  if (recentlyRejected) return null;
  await repo.upsertSuggestion(s);
  return s;
}
