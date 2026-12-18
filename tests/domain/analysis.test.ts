import { analysisSummary, balance, doneWeeklySets, loadTrends, verdict, VERDICT_GROUPS } from '../../src/domain/analysis';
import { MUSCLE_GROUPS, type ExerciseTemplate, type MuscleGroup, type WorkoutTemplate } from '../../src/domain/types';
import { mkSession, mkSets } from '../helpers';

const zero = () => Object.fromEntries(MUSCLE_GROUPS.map((g) => [g, 0])) as Record<MuscleGroup, number>;
const ex = (id: string, o: Partial<ExerciseTemplate> = {}): ExerciseTemplate => ({
  id, name: `Ex ${id}`, kind: 'weighted', sets: 3, repMin: 8, repMax: 12, groups: ['peito'], incrementKg: 2, restSec: 60, ...o,
});
const wk = (id: string, exercises: ExerciseTemplate[]): WorkoutTemplate => ({ id, name: id, focus: '', kcalLabel: '', exercises, cardioNote: '' });

test('VERDICT_GROUPS lists the ten judged groups', () => {
  expect(VERDICT_GROUPS).toEqual(['peito', 'costas', 'ombro_lateral', 'ombro_posterior', 'biceps', 'triceps', 'quadriceps', 'posteriores', 'gluteos', 'panturrilha']);
});

test('verdict boundaries', () => {
  expect(verdict(9.99)).toBe('leve');
  expect(verdict(10)).toBe('adequado');
  expect(verdict(20)).toBe('adequado');
  expect(verdict(20.01)).toBe('pesado');
});

test('balance warns when the smaller side is under 70% of the larger', () => {
  expect(balance({ ...zero(), peito: 20, costas: 12 })).toEqual([{ weak: 'costas', strong: 'peito', pct: 60 }]);
  expect(balance({ ...zero(), quadriceps: 10, posteriores: 8 })).toEqual([]);
  expect(balance({ ...zero(), peito: 10, costas: 7 })).toEqual([]);
});
test('balance covers quadriceps x posteriores and ignores empty pairs', () => {
  expect(balance({ ...zero(), quadriceps: 6, posteriores: 12 })).toEqual([{ weak: 'quadriceps', strong: 'posteriores', pct: 50 }]);
  expect(balance(zero())).toEqual([]);
});

describe('loadTrends', () => {
  const w = [wk('A', [ex('a1')])];
  const run = (bests: [number, number][]) => loadTrends(w, bests.map(([kg, reps], i) => mkSession('A', `2026-12-0${i + 1}`, { sets: mkSets('a1', [[kg - 10, reps], [kg, reps]]) })));
  test('same best three times is parado', () => {
    expect(run([[40, 8], [40, 8], [40, 8]])).toEqual([{ exerciseId: 'a1', name: 'Ex a1', trend: 'parado' }]);
  });
  test('a later best that beats the first is subindo', () => {
    expect(run([[40, 8], [40, 9], [40, 9]])[0].trend).toBe('subindo');
  });
  test('two sessions are not enough', () => {
    expect(run([[40, 8], [40, 8]])).toEqual([]);
  });
  test('only the last 3 sessions count, unfinished ones are skipped', () => {
    const s = [
      mkSession('A', '2026-12-01', { sets: mkSets('a1', [[20, 8]]) }),
      mkSession('A', '2026-12-02', { sets: mkSets('a1', [[40, 8]]) }),
      mkSession('A', '2026-12-03', { sets: mkSets('a1', [[40, 8]]) }),
      mkSession('A', '2026-12-04', { sets: mkSets('a1', [[40, 8]]) }),
      mkSession('A', '2026-12-05', { endedAt: undefined, sets: mkSets('a1', [[60, 8]]) }),
    ];
    expect(loadTrends(w, s)[0].trend).toBe('parado');
  });
  test('weight tie is broken by reps; lower weight with more reps does not beat', () => {
    const s = [[40, 8], [35, 15], [40, 8]].map(([kg, r], i) => mkSession('A', `2026-12-0${i + 1}`, { sets: mkSets('a1', [[kg, r]]) }));
    expect(loadTrends(w, s)[0].trend).toBe('parado');
  });
  test('bodyweight compares reps and timed compares seconds', () => {
    const bw = [wk('A', [ex('b1', { kind: 'bodyweight' }), ex('t1', { kind: 'timed' })])];
    const s = [10, 10, 12].map((r, i) => mkSession('A', `2026-12-0${i + 1}`, {
      sets: [...mkSets('b1', [[null, r]]), { exerciseId: 't1', setIndex: 0, weightKg: null, reps: null, seconds: 30, doneAt: '2026-12-01T18:00:00' }],
    }));
    const r = loadTrends(bw, s);
    expect(r.find((x) => x.exerciseId === 'b1')?.trend).toBe('subindo');
    expect(r.find((x) => x.exerciseId === 't1')?.trend).toBe('parado');
  });
});

test('doneWeeklySets counts the last 7 days, primary 1 and secondary 0.5', () => {
  const w = [wk('A', [ex('a1', { groups: ['peito', 'triceps'] })])];
  const s = [
    mkSession('A', '2026-12-17', { sets: mkSets('a1', [[40, 8], [40, 8]]) }),
    mkSession('A', '2026-12-11', { sets: mkSets('a1', [[40, 8]]) }),
    mkSession('A', '2026-12-09', { sets: mkSets('a1', [[40, 8], [40, 8], [40, 8]]) }), // 8 days ago
  ];
  const r = doneWeeklySets(s, w, '2026-12-17');
  expect(r.peito).toBe(3);
  expect(r.triceps).toBe(1.5);
});

describe('analysisSummary', () => {
  const base = { weekly: { ...zero(), peito: 14, costas: 14, ombro_lateral: 14, ombro_posterior: 14, biceps: 14, triceps: 14, quadriceps: 14, posteriores: 14, gluteos: 14, panturrilha: 14 }, minutes: [], stalled: 0, cutActive: false };
  test('empty when nothing stands out', () => {
    expect(analysisSummary(base)).toEqual([]);
  });
  test('most extreme group first, then long workout, then stalled', () => {
    const out = analysisSummary({ ...base, weekly: { ...base.weekly, panturrilha: 5, peito: 24 }, minutes: [{ letter: 'A', minutes: 82 }, { letter: 'B', minutes: 60 }], stalled: 2 });
    expect(out).toEqual(['Panturrilha leve (5/semana)', 'Treino A longo (~82 min)', '2 exercícios parados']);
  });
  test('pesado, decimal comma and underscore label', () => {
    expect(analysisSummary({ ...base, weekly: { ...base.weekly, ombro_lateral: 25.5 } })).toEqual(['Ombro lateral pesado (25,5/semana)']);
  });
  test('limited to 3 and picks the longest workout', () => {
    const out = analysisSummary({ ...base, weekly: { ...base.weekly, costas: 2 }, minutes: [{ letter: 'A', minutes: 76 }, { letter: 'C', minutes: 90 }], stalled: 1 });
    expect(out).toHaveLength(3);
    expect(out[1]).toBe('Treino C longo (~90 min)');
  });
  test('stalled hidden while cutting; 75 min is not long', () => {
    expect(analysisSummary({ ...base, minutes: [{ letter: 'A', minutes: 75 }], stalled: 3, cutActive: true })).toEqual([]);
  });
});

describe('analysisSummary labels and balance', () => {
  const base = { weekly: { ...zero(), peito: 14, costas: 14, ombro_lateral: 14, ombro_posterior: 14, biceps: 14, triceps: 14, quadriceps: 14, posteriores: 14, gluteos: 14, panturrilha: 14 }, minutes: [], stalled: 0, cutActive: false };
  test('group names keep their accents, as in the rows', () => {
    expect(analysisSummary({ ...base, weekly: { ...base.weekly, biceps: 5 } })).toEqual(['Bíceps leve (5/semana)']);
    expect(analysisSummary({ ...base, weekly: { ...base.weekly, gluteos: 4 } })).toEqual(['Glúteos leve (4/semana)']);
    expect(analysisSummary({ ...base, weekly: { ...base.weekly, quadriceps: 3 } })[0]).toBe('Quadríceps leve (3/semana)');
  });
  test('an imbalance is listed, so the summary is not empty when Equilíbrio warns', () => {
    expect(analysisSummary({ ...base, weekly: { ...base.weekly, peito: 20, costas: 12 } })).toEqual(['Costas com 60% do trabalho de peito (mínimo 70%)']);
  });
  test('the imbalance line comes after the others and respects the 3-line limit', () => {
    const two = analysisSummary({ ...base, weekly: { ...base.weekly, peito: 20, costas: 12, panturrilha: 5 }, minutes: [{ letter: 'A', minutes: 90 }] });
    expect(two).toEqual(['Panturrilha leve (5/semana)', 'Treino A longo (~90 min)', 'Costas com 60% do trabalho de peito (mínimo 70%)']);
    const out = analysisSummary({ ...base, weekly: { ...base.weekly, peito: 20, costas: 12, panturrilha: 5 }, minutes: [{ letter: 'A', minutes: 90 }], stalled: 2 });
    expect(out).toEqual(['Panturrilha leve (5/semana)', 'Treino A longo (~90 min)', '2 exercícios parados']);
  });
});
