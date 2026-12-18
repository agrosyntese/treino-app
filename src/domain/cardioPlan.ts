import { addDays, daysBetween, weekStart } from './dates';
import { cardioKcal, kmForKcal } from './energy';
import { planTrainingDays, trainingDaysPerWeek } from './rotation';
import type { CardioType, Session } from './types';

export interface CardioToday {
  doneKcal: number;
  /** this week's target (prorated in the first week of use) */
  targetKcal: number;
  remainingKcal: number;
  sessionsLeft: number;
  kmByType: Record<CardioType, number>;
  met: boolean;
  /** today's suggestion hit the per-session cap */
  capped: boolean;
}

const TYPES: CardioType[] = ['corrida', 'caminhada', 'caminhada_inclinada'];
/** One session gets at most 1.5× its normal share (weekly target / training days per week). */
const SESSION_CAP = 1.5;

/** How much cardio to do today so the week (Mon–Sun) reaches the target. */
export function cardioForToday(sessions: Session[], weeklyTargetKcal: number, today: string, weightKg: number, daysInRow = 3): CardioToday {
  const monday = weekStart(today);
  const sunday = addDays(monday, 6);
  const finishedAll = sessions.filter((s) => s.endedAt);
  // first week of use: prorate by the days from the first activity (or today) to Sunday
  const firstEver = finishedAll.map((s) => s.date).sort()[0];
  const startDay = !firstEver ? today : firstEver >= monday ? firstEver : monday;
  const targetKcal = Math.round((weeklyTargetKcal * (daysBetween(startDay, sunday) + 1)) / 7);

  const finished = finishedAll.filter((s) => s.date >= monday && s.date <= today);
  const doneKcal = finished.reduce((n, s) => n + (s.cardio ? cardioKcal(s.cardio.type, s.cardio.km, s.bodyWeightKg ?? weightKg) : 0), 0);
  const remainingKcal = Math.max(0, targetKcal - doneKcal);
  const trainedToday = finished.some((s) => s.date === today);
  const from = trainedToday ? addDays(today, 1) : today;
  const sessionsLeft = from > sunday ? 0 : planTrainingDays(sessions, from, sunday, daysInRow).length;
  const share = remainingKcal / Math.max(1, sessionsLeft);
  const cap = (SESSION_CAP * weeklyTargetKcal) / trainingDaysPerWeek(daysInRow);
  const perSession = Math.min(share, cap);
  const kmByType = Object.fromEntries(TYPES.map((t) => [t, remainingKcal === 0 ? 0 : kmForKcal(t, perSession, weightKg)])) as Record<CardioType, number>;
  return { doneKcal, targetKcal, remainingKcal, sessionsLeft, kmByType, met: remainingKcal === 0, capped: share > cap };
}
