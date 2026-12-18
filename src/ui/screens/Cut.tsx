import { useState } from 'preact/hooks';
import { cardioForToday } from '../../domain/cardioPlan';
import { currentCutPlan, initialCutPlan, recalibrate } from '../../domain/cut';
import { weekStart } from '../../domain/dates';
import { kmForKcal } from '../../domain/energy';
import { formatNumber, parseDecimal } from '../../domain/numbers';
import { trainDaysInRow } from '../../domain/workouts';
import { LineChart } from '../components/LineChart';
import { SaveButton } from '../components/SaveButton';
import { guarded, type Ctx } from '../ctx';
import { cutInputs } from '../cutView';
import { refreshSuggestion } from '../suggest';
import { toInput } from './sessionLogic';

const fmtDate = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}`;
const MONTHS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const monthYear = (d: string) => `${MONTHS[Number(d.slice(5, 7)) - 1]} de ${d.slice(0, 4)}`;

function Steps() {
  return (
    <>
      <div class="step"><div class="num">1</div><div><b>Você come um número fixo por dia</b><p>Quanto comer por dia para perder peso. Já conta o treino de musculação; o cardio é gasto extra, além disso. Só muda na próxima pesagem semanal.</p></div></div>
      <div class="step"><div class="num">2</div><div><b>O cardio tem meta semanal</b><p>O app divide os km da semana pelos seus dias de treino e mostra na tela do treino. Outros cardios entram convertidos em km de corrida.</p></div></div>
      <div class="step"><div class="num">3</div><div><b>Toda semana, um check-in</b><p>Peso de manhã, em jejum. Se estiver perdendo devagar ou rápido demais, o app ajusta a comida ou o cardio sozinho.</p></div></div>
    </>
  );
}

export function Cut({ ctx }: { ctx: Ctx }) {
  const { data, repo } = ctx;
  const today = ctx.today();
  const p = data.profile;
  const inputs = cutInputs(data, today);
  const [goal, setGoal] = useState(toInput(p.goalWeightKg));
  const [msgs, setMsgs] = useState<string[]>([]);
  const goalKg = parseDecimal(goal);
  const preview = goalKg !== null && goalKg > 0 ? initialCutPlan({ ...inputs, profile: { ...p, goalWeightKg: goalKg } }) : null;

  const start = async () => {
    const goalWeightKg = goalKg;
    if (!preview) return;
    const profile = { ...p, goalWeightKg };
    const plan = initialCutPlan({ ...inputs, profile });
    const saved = await guarded(ctx, () => repo.saveProfile({
      ...profile, cutActive: true, foodDeficitKcal: plan.foodDeficitKcal, cardioWeeklyKcalTarget: plan.cardioWeeklyKcal,
      intakeTargetKcal: plan.intakeTargetKcal, cutBaseline: null,
    }), '✓ Secagem iniciada');
    if (saved) await ctx.reload();
  };

  const stop = async () => {
    if (!window.confirm('Encerrar a secagem? As metas de comida e cardio deixam de ser ajustadas.')) return;
    if (await guarded(ctx, () => repo.saveProfile({ ...p, cutActive: false }), '✓ Secagem encerrada')) await ctx.reload();
  };

  const saveCheckin = async (weightKg: number, avgIntakeKcal: number | null) => {
    const ws = weekStart(today);
    const c = { weekStart: ws, weightKg, avgIntakeKcal };
    let notes: string[] = [];
    const saved = await guarded(ctx, async () => {
      await repo.upsertCheckin(c);
      const checkins = [...data.checkins.filter((x) => x.weekStart !== ws), c];
      if (p.cutActive) {
        // re-saving this week's check-in starts again from the targets the week began with
        const baseline =
          p.cutBaseline?.weekStart === ws
            ? p.cutBaseline
            : { weekStart: ws, foodDeficitKcal: p.foodDeficitKcal, cardioWeeklyKcalTarget: p.cardioWeeklyKcalTarget ?? currentCutPlan(cutInputs(data, today)).cardioWeeklyKcal };
        const i = cutInputs({ ...data, profile: { ...p, foodDeficitKcal: baseline.foodDeficitKcal, cardioWeeklyKcalTarget: baseline.cardioWeeklyKcalTarget } }, today, checkins);
        const r = recalibrate(i, currentCutPlan(i));
        await repo.saveProfile({
          ...p, foodDeficitKcal: r.plan.foodDeficitKcal, cardioWeeklyKcalTarget: r.plan.cardioWeeklyKcal,
          intakeTargetKcal: r.plan.intakeTargetKcal, cutBaseline: baseline,
        });
        notes = r.changes.length
          ? r.changes
          : [r.status === 'insufficient_data' ? 'Check-in salvo. A recalibração começa com 3 pesagens.' : 'Check-in salvo. Você está no ritmo: metas mantidas.'];
      } else {
        notes = ['Check-in salvo.'];
      }
      await refreshSuggestion(repo);
    }, '✓ Check-in salvo');
    if (!saved) return false;
    setMsgs(notes);
    await ctx.reload();
    return true;
  };

  const weights = data.checkins.map((c) => ({ x: c.weekStart, y: c.weightKg }));

  return (
    <div>
      <h1>Secagem</h1>
      <p class="muted lead">Perder gordura mantendo o músculo, no seu ritmo.</p>
      {msgs.length > 0 && <section class="card">{msgs.map((m) => <p key={m} class="hint">{m}</p>)}</section>}
      {p.cutActive ? <CutDashboard ctx={ctx} /> : (
        <section class="card">
          <h2>Começar a secar</h2>
          <p class="muted">O app calcula sua meta de comida por dia e ajusta o cardio da semana para você perder entre 0,5% e 1% do peso por semana.</p>
          <Steps />
          <label class="block">Peso meta (kg)<input inputMode="decimal" value={goal} onInput={(e) => setGoal((e.target as HTMLInputElement).value)} /></label>
          {preview && (
            <ul class="preview" role="list" aria-label="Prévia da secagem">
              <li><span>Comer por dia</span><b>{`${formatNumber(preview.intakeTargetKcal)} kcal`}</b></li>
              <li><span>Cardio por semana</span><b>{`${formatNumber(preview.cardioWeeklyKcal)} kcal · ~${formatNumber(kmForKcal('corrida', preview.cardioWeeklyKcal, inputs.weightKg), 0)} km de corrida`}</b></li>
              <li><span>Ritmo</span><b>{`${formatNumber(preview.expectedLossKgPerWeek, 2)} kg por semana`}</b></li>
              <li><span>Chegada prevista</span><b>{preview.goalDate ? monthYear(preview.goalDate) : 'meta acima do peso atual'}</b></li>
            </ul>
          )}
          <button type="button" class="primary wide" disabled={!preview} onClick={start}>Começar secagem</button>
        </section>
      )}
      {p.cutActive && (
        <details class="card">
          <summary>Como funciona</summary>
          <Steps />
        </details>
      )}
      <CheckinCard key={data.checkins.length} ctx={ctx} onSave={saveCheckin} />
      <section class="card">
        <h3>Peso por semana</h3>
        <LineChart points={weights} unit="kg" target={p.goalWeightKg} />
      </section>
      {p.cutActive && <button type="button" class="link danger" onClick={stop}>Encerrar secagem</button>}
    </div>
  );

  function CutDashboard({ ctx }: { ctx: Ctx }) {
    const plan = currentCutPlan(inputs);
    const week = cardioForToday(ctx.data.sessions, plan.cardioWeeklyKcal, today, inputs.weightKg, trainDaysInRow(inputs.profile));
    const pct = Math.min(100, Math.round((week.doneKcal / Math.max(1, plan.cardioWeeklyKcal)) * 100));
    return (
      <>
        <section class="card">
          <p class="eyebrow">Comer por dia</p>
          <div class="big">{`${formatNumber(p.intakeTargetKcal ?? plan.intakeTargetKcal)} kcal`}</div>
          <p class="muted">
            {plan.source === 'measured' ? 'Calculado pelo seu histórico (peso + o que você comeu).' : 'Estimativa pela fórmula; fica mais precisa com os check-ins.'} Taxa basal {formatNumber(plan.bmr)} kcal.
          </p>
        </section>
        <section class="card">
          <p class="eyebrow">Cardio da semana</p>
          <div class="big-sm">{`${formatNumber(plan.cardioWeeklyKcal)} kcal · ~${formatNumber(kmForKcal('corrida', plan.cardioWeeklyKcal, inputs.weightKg), 0)} km de corrida`}</div>
          <div class="bar"><div style={{ width: `${pct}%` }} /></div>
          <p class="muted">Feito: {formatNumber(week.doneKcal)} kcal ({pct}%). {week.met ? 'Meta batida ✓' : `Próximo treino: ~${formatNumber(week.kmByType.corrida, 1)} km de corrida.`}</p>
        </section>
        <section class="card">
          <p class="eyebrow">Previsão</p>
          <p>{formatNumber(inputs.weightKg, 1)} kg → {p.goalWeightKg !== null ? `${formatNumber(p.goalWeightKg, 1)} kg` : 'defina um peso meta'}</p>
          <p class="muted">Ritmo esperado: {formatNumber(plan.expectedLossKgPerWeek, 2)} kg/semana.</p>
          {plan.goalDate && <p>Chegada prevista: <strong>{fmtDate(plan.goalDate)}</strong> (~{Math.ceil(plan.weeksToGoal!)} semanas)</p>}
        </section>
      </>
    );
  }
}

function CheckinCard({ ctx, onSave }: { ctx: Ctx; onSave: (w: number, intake: number | null) => Promise<boolean> }) {
  const ws = weekStart(ctx.today());
  const existing = ctx.data.checkins.find((c) => c.weekStart === ws);
  const [w, setW] = useState(toInput(existing?.weightKg));
  const [kcal, setKcal] = useState(toInput(existing?.avgIntakeKcal));
  const [err, setErr] = useState('');
  return (
    <section class="card">
      <h2>Check-in da semana</h2>
      <p class="muted">Peso de manhã, em jejum.</p>
      <label class="block">Peso desta semana (kg)<input inputMode="decimal" value={w} onInput={(e) => setW((e.target as HTMLInputElement).value)} /></label>
      <label class="block">Média de kcal por dia (FatSecret)<input inputMode="numeric" placeholder="opcional" value={kcal} onInput={(e) => setKcal((e.target as HTMLInputElement).value)} /></label>
      <p class="muted">Média de kcal por dia (opcional): no FatSecret, abra o Diário → Relatórios e copie a média da semana.</p>
      {err && <p class="hint down">{err}</p>}
      <SaveButton
        label="Salvar check-in"
        onSave={async () => {
          const weight = parseDecimal(w);
          if (weight === null) { setErr('Informe o peso'); return false; }
          setErr('');
          return onSave(weight, parseDecimal(kcal));
        }}
      />
    </section>
  );
}
