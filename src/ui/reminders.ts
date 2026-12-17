import { daysBetween, localDate, weekStart } from '../domain/dates';
import type { AppData } from '../storage/db';

export type Reminder = 'checkin' | 'measurements' | 'backup';

export const REMINDER_TEXT: Record<Reminder, string> = {
  checkin: 'Pesagem da semana pendente',
  measurements: 'Medidas do mês pendentes',
  backup: 'Faça um backup dos seus dados',
};

export function dueReminders(d: AppData, today: string): Reminder[] {
  const out: Reminder[] = [];
  if (!d.checkins.some((c) => c.weekStart === weekStart(today))) out.push('checkin');
  const lastM = d.measurements[d.measurements.length - 1];
  if (!lastM || daysBetween(lastM.date, today) >= 28) out.push('measurements');
  const b = d.meta.lastBackupAt;
  if (!b || daysBetween(localDate(new Date(b)), today) >= 7) out.push('backup');
  return out;
}
