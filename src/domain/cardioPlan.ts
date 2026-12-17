import { addDays, weekStart } from './dates';
import { cardioKcal, kmForKcal } from './energy';
import { planTrainingDays } from './rotation';
import type { CardioType, Session } from './types';

export interface CardioToday {
  doneKcal: number;
  targetKcal: number;
  remainingKcal: number;
  sessionsLeft: number;
  kmByType: Record<CardioType, number>;
  met: boolean;
}

const TYPES: CardioType[] = ['corrida', 'caminhada', 'caminhada_inclinada'];

/** How much cardio to do today so the week (Mon–Sun) reaches the target. */
export function cardioForToday(sessions: Session[], weeklyTargetKcal: number, today: string, weightKg: number): CardioToday {
  const monday = weekStart(today);
  const sunday = addDays(monday, 6);
  const finished = sessions.filter((s) => s.endedAt && s.date >= monday && s.date <= today);
  const doneKcal = finished.reduce((n, s) => n + (s.cardio ? cardioKcal(s.cardio.type, s.cardio.km, s.bodyWeightKg ?? weightKg) : 0), 0);
  const remainingKcal = Math.max(0, weeklyTargetKcal - doneKcal);
  const trainedToday = finished.some((s) => s.date === today);
  const from = trainedToday ? addDays(today, 1) : today;
  const sessionsLeft = from > sunday ? 0 : planTrainingDays(sessions, from, sunday).length;
  const perSession = remainingKcal / Math.max(1, sessionsLeft);
  const kmByType = Object.fromEntries(TYPES.map((t) => [t, remainingKcal === 0 ? 0 : kmForKcal(t, perSession, weightKg)])) as Record<CardioType, number>;
  return { doneKcal, targetKcal: weeklyTargetKcal, remainingKcal, sessionsLeft, kmByType, met: remainingKcal === 0 };
}
