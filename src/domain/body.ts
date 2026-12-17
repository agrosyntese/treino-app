import { formatNumber } from './numbers';
import type { Measurement, WeeklyCheckin } from './types';

export type BodyReading = {
  kind: 'v_stalled' | 'lagging' | 'weight_waist_good' | 'weight_waist_alert' | 'shoulder_held' | 'shoulder_dropping' | 'waist_falling';
  text: string;
  group?: 'braco' | 'coxa' | 'panturrilha';
};

const GROUP_LABEL = { braco: 'Braço', coxa: 'Coxa', panturrilha: 'Panturrilha' } as const;

export function vRatio(m: Measurement): number {
  return Math.round((m.ombro / m.cintura) * 100) / 100;
}

const cm = (n: number) => `${n > 0 ? '+' : ''}${formatNumber(n, 1)} cm`;

function weightAt(checkins: WeeklyCheckin[], date: string): number | null {
  const before = checkins.filter((c) => c.weekStart <= date).sort((a, b) => a.weekStart.localeCompare(b.weekStart));
  return before.length ? before[before.length - 1].weightKg : null;
}

export function bodyReadings(measurements: Measurement[], checkins: WeeklyCheckin[], cutActive: boolean, vTarget: number): BodyReading[] {
  const ms = [...measurements].sort((a, b) => a.date.localeCompare(b.date));
  const n = ms.length;
  const out: BodyReading[] = [];
  if (n < 2) return out;
  const [prev, last] = [ms[n - 2], ms[n - 1]];

  if (cutActive) {
    const dS = last.ombro - prev.ombro;
    out.push(
      dS >= -0.5
        ? { kind: 'shoulder_held', text: `Ombro se mantendo (${cm(dS)}): sinal de músculo preservado.` }
        : { kind: 'shoulder_dropping', text: `Ombro caiu ${cm(dS)}: confira proteína e se a carga do treino está se mantendo.` },
    );
    const dW = last.cintura - prev.cintura;
    if (dW < 0) out.push({ kind: 'waist_falling', text: `Cintura caindo (${cm(dW)}).` });
  } else if (n >= 3) {
    const first = ms[n - 3];
    if (vRatio(last) <= vRatio(first) + 0.01 && vRatio(last) < vTarget) {
      out.push({
        kind: 'v_stalled',
        text: `Proporção do V parada: ${formatNumber(vRatio(first), 2)} → ${formatNumber(vRatio(last), 2)} (meta ${formatNumber(vTarget, 2)}).`,
      });
    }
    const upperGrew = last.ombro > first.ombro || last.peito > first.peito;
    for (const g of ['braco', 'coxa', 'panturrilha'] as const) {
      if (upperGrew && prev[g] - first[g] <= 0 && last[g] - prev[g] <= 0) {
        out.push({ kind: 'lagging', group: g, text: `${GROUP_LABEL[g]} sem crescer há 2 medições enquanto ombro/peito cresceram.` });
      }
    }
  }

  const w0 = weightAt(checkins, prev.date);
  const w1 = weightAt(checkins, last.date);
  if (w0 !== null && w1 !== null && w1 > w0) {
    const dW = last.cintura - prev.cintura;
    if (Math.abs(dW) <= 0.5) out.push({ kind: 'weight_waist_good', text: 'Peso subindo com cintura estável: bom sinal de ganho de massa.' });
    else if (dW > 0.5) out.push({ kind: 'weight_waist_alert', text: `Peso e cintura subindo juntos (${cm(dW)}): atenção, pode ser gordura.` });
  }
  return out;
}
