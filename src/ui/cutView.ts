import { CARDIO_FLOOR_KM, currentCutPlan, type CutInputs } from '../domain/cut';
import { cardioKcal } from '../domain/energy';
import type { WeeklyCheckin } from '../domain/types';
import type { AppData } from '../storage/db';
import { latestWeight } from './ctx';

export const FALLBACK_WEIGHT = 80;

export function cutInputs(data: AppData, today: string, checkins: WeeklyCheckin[] = data.checkins): CutInputs {
  const sorted = [...checkins].sort((a, b) => a.weekStart.localeCompare(b.weekStart));
  const weightKg = sorted.length ? sorted[sorted.length - 1].weightKg : latestWeight(data) ?? FALLBACK_WEIGHT;
  return { profile: data.profile, weightKg, sessions: data.sessions, checkins: sorted, today };
}

/** Weekly cardio target in kcal: the cut plan's when cutting, otherwise the spreadsheet's 21 km of running. */
export function weeklyCardioTargetKcal(data: AppData, today: string): number {
  const i = cutInputs(data, today);
  return data.profile.cutActive ? currentCutPlan(i).cardioWeeklyKcal : cardioKcal('corrida', CARDIO_FLOOR_KM, i.weightKg);
}
