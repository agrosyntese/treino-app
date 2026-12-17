import type { CardioType, Session } from './types';

export function bmrMifflin(p: { sex: 'M' | 'F'; weightKg: number; heightCm: number; age: number }): number {
  return 10 * p.weightKg + 6.25 * p.heightCm - 5 * p.age + (p.sex === 'M' ? 5 : -161);
}

export const LIFTING_MET = 5;

export function liftingKcal(weightKg: number, minutes: number): number {
  return Math.round(LIFTING_MET * weightKg * (minutes / 60));
}

export const CARDIO_KCAL_PER_KG_KM: Record<CardioType, number> = {
  corrida: 1.0,
  caminhada: 0.55,
  caminhada_inclinada: 0.75,
};

/** Typical pace, used only to estimate cardio time when minutes were not logged. */
export const CARDIO_MIN_PER_KM: Record<CardioType, number> = { corrida: 6, caminhada: 10, caminhada_inclinada: 12 };

export function cardioKcal(type: CardioType, km: number, weightKg: number): number {
  return Math.round(CARDIO_KCAL_PER_KG_KM[type] * km * weightKg);
}

export function kmForKcal(type: CardioType, kcal: number, weightKg: number): number {
  return Math.round((kcal / (CARDIO_KCAL_PER_KG_KM[type] * weightKg)) * 10) / 10;
}

export function sessionKcal(s: Session, fallbackWeightKg: number): { lifting: number; cardio: number; total: number } {
  if (!s.endedAt) return { lifting: 0, cardio: 0, total: 0 };
  const w = s.bodyWeightKg ?? fallbackWeightKg;
  const totalMin = Math.max(0, (new Date(s.endedAt).getTime() - new Date(s.startedAt).getTime()) / 60_000);
  const cardioMin = s.cardio ? s.cardio.minutes ?? s.cardio.km * CARDIO_MIN_PER_KM[s.cardio.type] : 0;
  const lifting = liftingKcal(w, Math.max(0, totalMin - cardioMin));
  const cardio = s.cardio ? cardioKcal(s.cardio.type, s.cardio.km, w) : 0;
  return { lifting, cardio, total: lifting + cardio };
}
