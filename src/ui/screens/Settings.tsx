import { useState } from 'preact/hooks';
import { weekStart } from '../../domain/dates';
import { GOAL_LABEL, LABEL, missingFocus } from '../../domain/suggestions';
import { parseDecimal } from '../../domain/numbers';
import type { Profile, ShapeGoal } from '../../domain/types';
import { SuggestionCard } from '../components/SuggestionCard';
import { BackupCard } from '../components/BackupCard';
import { SaveButton } from '../components/SaveButton';
import { guarded, latestWeight, type Ctx } from '../ctx';
import { refreshSuggestion, supersedePending } from '../suggest';
import { DaysInRow, MyWorkouts } from './MyWorkouts';
import { toInput } from './sessionLogic';

export function ProfileForm({ ctx, onboarding }: { ctx: Ctx; onboarding?: boolean }) {
  const p = ctx.data.profile;
  const [f, setF] = useState({
    age: String(p.age), sex: p.sex, height: String(p.heightCm), weight: toInput(latestWeight(ctx.data)),
    goalWeight: toInput(p.goalWeightKg), shapeGoal: p.shapeGoal, vRatio: toInput(p.vRatioTarget),
  });
  const [msg, setMsg] = useState('');
  const set = (k: keyof typeof f) => (e: Event) => setF({ ...f, [k]: (e.target as HTMLInputElement).value });

  const save = async () => {
    const weight = parseDecimal(f.weight);
    if (onboarding && weight === null) { setMsg('Informe seu peso atual'); return false; }
    setMsg('');
    const profile: Profile = {
      ...p,
      age: parseDecimal(f.age) ?? p.age,
      sex: f.sex as Profile['sex'],
      heightCm: parseDecimal(f.height) ?? p.heightCm,
      goalWeightKg: parseDecimal(f.goalWeight),
      shapeGoal: onboarding ? (f.shapeGoal as ShapeGoal) : p.shapeGoal,
      vRatioTarget: parseDecimal(f.vRatio) ?? p.vRatioTarget,
    };
    const saved = await guarded(ctx, async () => {
      await ctx.repo.saveProfile(profile);
      if (onboarding && weight !== null) await ctx.repo.upsertCheckin({ weekStart: weekStart(ctx.today()), weightKg: weight, avgIntakeKcal: null });
      if (onboarding) await ctx.repo.setMeta({ onboarded: true });
    }, '✓ Perfil salvo');
    if (saved) await ctx.reload();
    return saved;
  };

  return (
    <section class="card">
      <h2>Seu perfil</h2>
      {onboarding && <p class="muted">Usado para calcular calorias, metas e sugestões. Dá para mudar depois em Ajustes.</p>}
      <label class="block">Idade<input inputMode="numeric" value={f.age} onInput={set('age')} /></label>
      <label class="block">Sexo
        <select value={f.sex} onChange={set('sex')}><option value="M">Masculino</option><option value="F">Feminino</option></select>
      </label>
      <label class="block">Altura (cm)<input inputMode="numeric" value={f.height} onInput={set('height')} /></label>
      {onboarding && <label class="block">Peso atual (kg)<input inputMode="decimal" value={f.weight} onInput={set('weight')} /></label>}
      <label class="block">Peso meta (kg)<input inputMode="decimal" placeholder="opcional" value={f.goalWeight} onInput={set('goalWeight')} /></label>
      {onboarding && (
        <label class="block">Objetivo de shape
          <select value={f.shapeGoal} onChange={set('shapeGoal')}>
            {(Object.keys(GOAL_LABEL) as ShapeGoal[]).map((g) => <option key={g} value={g}>{GOAL_LABEL[g]}</option>)}
          </select>
        </label>
      )}
      <label class="block">Meta da proporção ombro/cintura<input inputMode="decimal" value={f.vRatio} onInput={set('vRatio')} /></label>
      {msg && <p class="hint">{msg}</p>}
      <SaveButton label="Salvar perfil" onSave={save} />
    </section>
  );
}

/** Six goal chips; picking one saves right away and may raise a structural proposal, shown right below. */
export function GoalPicker({ ctx }: { ctx: Ctx }) {
  const current = ctx.data.profile.shapeGoal;
  const pending = ctx.data.suggestions.filter((x) => x.status === 'pending');
  const missing = missingFocus(ctx.data.workouts, current);
  const choose = async (g: ShapeGoal) => {
    if (g === current) return;
    const saved = await guarded(ctx, async () => {
      await ctx.repo.saveProfile({ ...ctx.data.profile, shapeGoal: g });
      await supersedePending(ctx.repo);
      await refreshSuggestion(ctx.repo);
    }, '✓ Objetivo salvo');
    if (saved) await ctx.reload();
  };
  return (
    <section class="card">
      <h2 id="goal-label">Objetivo de shape</h2>
      <div role="radiogroup" aria-labelledby="goal-label">
        {(Object.keys(GOAL_LABEL) as ShapeGoal[]).map((g) => (
          <button key={g} type="button" role="radio" aria-checked={g === current} class={`chip${g === current ? ' active' : ''}`} onClick={() => choose(g)}>
            {GOAL_LABEL[g]}
          </button>
        ))}
      </div>
      {pending.map((x) => <SuggestionCard key={x.id} ctx={ctx} s={x} />)}
      {missing.map((m) => (
        <p key={m.group} class="hint">
          {`Nenhum exercício com ${LABEL[m.group]} como foco nos seus treinos. Para crescer isso, adicione um em Meus treinos (ex.: ${m.example}).`}
        </p>
      ))}
    </section>
  );
}

export function Settings({ ctx }: { ctx: Ctx }) {
  return (
    <div>
      <h1>Ajustes</h1>
      <GoalPicker ctx={ctx} />
      <ProfileForm ctx={ctx} />
      <MyWorkouts ctx={ctx} />
      <DaysInRow ctx={ctx} />
      <BackupCard ctx={ctx} />
    </div>
  );
}
