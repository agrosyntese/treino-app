# App de Treino Pessoal — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Um app web instalável (PWA), offline, para um único usuário em Android, que conduz o treino A/B/C da planilha, registra carga/reps por série com 1 toque, progride carga sozinho, guia a secagem por meta de calorias (comida fixa + cardio ajustável) e acompanha peso/medidas com sugestões estruturais aprováveis.

**Architecture:** Regras de negócio puras e testadas em `src/domain/` (sem DOM, sem storage). Persistência local em IndexedDB atrás de um repositório único em `src/storage/`. UI em Preact em `src/ui/`, que só chama domínio + repositório. Hospedagem estática no GitHub Pages; service worker gerado pelo vite-plugin-pwa.

**Tech Stack:** Vite 6 + TypeScript (strict) + Preact 10 + Vitest + @testing-library/preact + `idb` + `fake-indexeddb` (testes) + `vite-plugin-pwa`. Node 24 (instalado). Sem backend.

**Spec:** `docs/specs/2026-12-17-app-treino-design.md` (ler junto com este plano).

## Global Constraints

- Idioma da UI: pt-BR. Unidades: kg, cm, km, kcal. Números exibidos com vírgula decimal.
- Funciona **offline** após a primeira abertura; nenhuma chamada de rede em runtime (exceto o link de vídeo, que abre o YouTube fora do app).
- Um usuário, sem login, sem servidor. Todos os dados no IndexedDB do aparelho.
- Alvo: Android Chrome. Durante a sessão: Wake Lock ativo; fim do descanso = bipe (WebAudio) + `navigator.vibrate([300,100,300])`.
- Lembretes só ao abrir o app (sem notificação agendada).
- Descanso padrão 90 s, ajuste ±15 s, pular. Bi-set: sem descanso entre os dois exercícios do par.
- Datas em **horário local**; semana = segunda a domingo.
- Cardio: piso 21 km/semana, teto 30 km/semana (de corrida, convertidos em kcal), passo máximo +10%/semana.
- Meta de ingestão nunca abaixo da TMB; perda planejada entre 0,5% e 1% do peso por semana.
- Estimativas de kcal sempre exibidas como faixa (±20%), nunca como número exato.
- Mudanças estruturais (séries/exercícios) só com aprovação explícita; progressão de carga e metas de cardio/comida são automáticas e mostradas com o motivo.
- A planilha `TREINO 2026.xlsx` não vai para o repositório (`.gitignore`).

## Review Focus

1. **App fechado ou recarregado no meio do treino** → a sessão em andamento reabre exatamente onde estava (cada série confirmada já está salva). Teste na Task 5 e Task 7.
2. **Primeiro uso, sem histórico** → séries sem carga anterior vêm com campo de peso vazio e motivo "primeira vez"; sem check-ins, a secagem usa a fórmula e não recalibra. Testes nas Tasks 4 e 10.
3. **Backup inválido ou de outra versão** → importação recusada com mensagem; dados atuais intactos. Teste na Task 8.
4. **Teclado Android pt-BR com vírgula ("42,5")** → interpretado como 42.5; vazio/lixo → `null`, nunca `NaN` salvo. Teste na Task 2.
5. **Treino que cruza meia-noite / domingo→segunda** → a sessão pertence ao dia e à semana de **início**, em horário local. Teste nas Tasks 2 e 3.

---

## File Structure

```
index.html
vite.config.ts                 # base '/treino-app/', plugin PWA, vitest config
.github/workflows/deploy.yml   # build + publish no GitHub Pages
public/icon.svg, icon-192.png, icon-512.png
src/
  main.tsx                     # monta <App/>
  domain/
    types.ts                   # todos os tipos de dados (Task 2)
    dates.ts                   # localDate, weekStart, addDays (Task 2)
    numbers.ts                 # parseDecimal, formatKg, formatRange (Task 2)
    seed.ts                    # treinos A/B/C da planilha (Task 2)
    rotation.ts                # treino do dia / descanso (Task 3)
    progression.ts             # sugestão de carga (Task 4)
    energy.ts                  # TMB, kcal musculação/cardio, km↔kcal (Task 9)
    weightTrend.ts             # tendência do peso semanal (Task 10)
    cut.ts                     # plano de secagem e recalibração (Task 10)
    cardioPlan.ts              # distribuição de km na semana (Task 11)
    volume.ts                  # tonelagem e séries por grupo (Task 13)
    body.ts                    # proporção do V e leituras das medidas (Task 14)
    suggestions.ts             # sugestões estruturais (Task 15)
  storage/
    db.ts                      # repositório IndexedDB (Task 5)
    backup.ts                  # exportar/importar (Task 8)
  ui/
    App.tsx                    # abas: Hoje · Secagem · Corpo · Histórico · Ajustes
    reminders.ts               # lembretes ao abrir (Task 8)
    device.ts                  # wakeLock, beep, vibrate (Task 6)
    screens/Today.tsx, Session.tsx, Cut.tsx, Body.tsx, History.tsx, Settings.tsx, WorkoutEditor.tsx
    components/SetRow.tsx, RestTimer.tsx, CardioRow.tsx, LineChart.tsx, SuggestionCard.tsx
tests/ (espelha src/: tests/domain/*.test.ts, tests/storage/*.test.ts, tests/ui/*.test.tsx)
```

---

# Marco 1 — Usável na academia (Tasks 1–8)

### Task 1: Projeto, git e esqueleto do app

**Files:**
- Create: `package.json`, `tsconfig.json`, `vite.config.ts`, `index.html`, `src/main.tsx`, `src/ui/App.tsx`, `.gitignore`, `tests/ui/App.test.tsx`

**Interfaces:**
- Produces: `App` (componente Preact) com 5 abas: `Hoje`, `Secagem`, `Corpo`, `Histórico`, `Ajustes` (conteúdo placeholder por enquanto). Scripts npm: `dev`, `build`, `test` (`vitest run`), `typecheck` (`tsc --noEmit`).

- [ ] **Step 1:** `git init` na raiz `TREINO-ACADEMIA`; `.gitignore` com `node_modules`, `dist`, `*.xlsx`. Instalar: `preact`, `idb`; dev: `vite`, `@preact/preset-vite`, `typescript`, `vitest`, `jsdom`, `@testing-library/preact`, `fake-indexeddb`, `vite-plugin-pwa`. Vitest com `environment: 'jsdom'`, setup importando `fake-indexeddb/auto`.
- [ ] **Step 2: Write the failing test** — `tests/ui/App.test.tsx`: `renders the five tabs` → render `<App/>`, espera encontrar os textos `Hoje`, `Secagem`, `Corpo`, `Histórico`, `Ajustes`.
- [ ] **Step 3:** Run `npm test` → FAIL (App não existe).
- [ ] **Step 4:** Implementar `App` com barra de abas inferior (estado local da aba ativa).
- [ ] **Step 5:** Run `npm test && npm run typecheck && npm run build` → tudo passa.
- [ ] **Step 6: Commit** — `git add -A && git commit -m "scaffold: Vite + Preact + Vitest app shell"` (também adiciona `docs/`).

### Task 2: Tipos, utilitários de data/número e dados da planilha

**Files:**
- Create: `src/domain/types.ts`, `src/domain/dates.ts`, `src/domain/numbers.ts`, `src/domain/seed.ts`
- Test: `tests/domain/dates.test.ts`, `tests/domain/numbers.test.ts`, `tests/domain/seed.test.ts`

**Interfaces:**
- Produces (`types.ts`):
```ts
export type WorkoutId = 'A' | 'B' | 'C';
export type MuscleGroup = 'peito' | 'costas' | 'ombro_frontal' | 'ombro_lateral' | 'ombro_posterior'
  | 'biceps' | 'triceps' | 'quadriceps' | 'posteriores' | 'gluteos' | 'panturrilha' | 'lombar' | 'abdomen';
export type ExerciseKind = 'weighted' | 'bodyweight' | 'timed';
export type CardioType = 'corrida' | 'caminhada' | 'caminhada_inclinada';
export interface ExerciseTemplate {
  id: string; name: string; kind: ExerciseKind;
  sets: number; repMin: number | null; repMax: number | null;   // null/null = "até a falha"
  seconds?: number;                                               // kind 'timed'
  groups: MuscleGroup[];                                          // groups[0] = principal
  incrementKg: number; restSec: number;
  pairWithNext?: boolean;                                         // bi-set com o exercício seguinte
  technique?: string; protocol?: string; note?: string;
}
export interface WorkoutTemplate { id: WorkoutId; name: string; focus: string; kcalLabel: string;
  exercises: ExerciseTemplate[]; cardioNote: string; }
export interface SetLog { exerciseId: string; setIndex: number; weightKg: number | null;
  reps: number | null; seconds?: number; extras?: { weightKg: number | null; reps: number }[]; doneAt: string; }
export interface CardioLog { type: CardioType; km: number; minutes?: number; }
export interface Session { id: string; workoutId: WorkoutId; date: string /* YYYY-MM-DD local */;
  startedAt: string; endedAt?: string; bodyWeightKg: number | null; sets: SetLog[]; cardio?: CardioLog; }
export type ShapeGoal = 'V' | 'perna' | 'equilibrado';
export interface Profile { sex: 'M' | 'F'; age: number; heightCm: number; goalWeightKg: number | null;
  shapeGoal: ShapeGoal; vRatioTarget: number; cutActive: boolean;
  foodDeficitKcal: number; cardioWeeklyKcalTarget: number | null; }
export interface WeeklyCheckin { weekStart: string; weightKg: number; avgIntakeKcal: number | null; }
export interface Measurement { date: string; ombro: number; peito: number; cintura: number;
  braco: number; coxa: number; panturrilha: number; }
export interface StructuralChange { workoutId: WorkoutId; exerciseId: string; deltaSets: number; }
export interface Suggestion { id: string; createdAt: string; reason: string; changes: StructuralChange[];
  status: 'pending' | 'applied' | 'rejected'; }
```
- Produces (`dates.ts`): `localDate(d: Date): string` (YYYY-MM-DD em horário local), `weekStart(date: string): string` (segunda-feira), `addDays(date: string, n: number): string`, `daysBetween(a: string, b: string): number`.
- Produces (`numbers.ts`): `parseDecimal(s: string): number | null`, `formatNumber(n: number, decimals?: number): string` (vírgula), `kcalRange(kcal: number): [number, number]` (±20%, arredondado a 10).
- Produces (`seed.ts`): `SEED_WORKOUTS: WorkoutTemplate[]`, `DEFAULT_PROFILE: Profile`, `TRAINING_TIPS: string[]`.

- [ ] **Step 1: Write the failing tests**
```ts
// dates.test.ts
expect(localDate(new Date(2026, 11, 20, 23, 50))).toBe('2026-12-20');     // domingo 23:50 local
expect(weekStart('2026-12-20')).toBe('2026-12-14');                          // domingo → segunda anterior
expect(weekStart('2026-12-21')).toBe('2026-12-21');                          // segunda
expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
expect(daysBetween('2026-12-14', '2026-12-21')).toBe(7);
// numbers.test.ts
expect(parseDecimal('42,5')).toBe(42.5); expect(parseDecimal(' 40 ')).toBe(40);
expect(parseDecimal('')).toBeNull(); expect(parseDecimal('abc')).toBeNull();
expect(formatNumber(42.5, 1)).toBe('42,5');
expect(kcalRange(650)).toEqual([520, 780]);
// seed.test.ts
expect(SEED_WORKOUTS.map(w => w.id)).toEqual(['A', 'B', 'C']);
expect(SEED_WORKOUTS.map(w => w.exercises.length)).toEqual([9, 10, 8]);
expect(new Set(SEED_WORKOUTS.flatMap(w => w.exercises.map(e => e.id))).size).toBe(27); // ids únicos
const militar = SEED_WORKOUTS[0].exercises[0];
expect(militar).toMatchObject({ name: 'Desenvolvimento Militar (Barra)', sets: 3, repMin: 6, repMax: 8, incrementKg: 2.5, restSec: 90 });
expect(SEED_WORKOUTS[2].exercises.find(e => e.name === 'Panturrilha em Pé')!.restSec).toBe(30);
expect(DEFAULT_PROFILE).toMatchObject({ vRatioTarget: 1.6, shapeGoal: 'V', foodDeficitKcal: 500, cutActive: false });
```
- [ ] **Step 2:** Run `npx vitest run tests/domain` → FAIL.
- [ ] **Step 3:** Implementar os três utilitários e o seed com **exatamente** esta tabela (técnicas/protocolos copiados da planilha; ids `a1…`, `b1…`, `c1…`; `restSec` 90 salvo indicação; `pairWithNext` = bi-set com o próximo):

| id | Nome | kind | séries × reps | grupos (1º = principal) | inc kg | obs |
|---|---|---|---|---|---|---|
| a1 | Desenvolvimento Militar (Barra) | weighted | 3 × 6–8 | ombro_frontal, ombro_lateral, triceps | 2.5 | técnica "+1 série de Rest-Pause", protocolo da planilha, nota "Foco: largura e densidade frontal." |
| a2 | Supino Inclinado (Barra) | weighted | 3 × 8–10 | peito, ombro_frontal, triceps | 2.5 | "Excêntrica lenta (3s)" |
| a3 | Supino Inclinado (Halter) | weighted | 4 × 10–12 | peito, ombro_frontal | 2 | pairWithNext; "Sem descanso entre o supino e a elevação…" |
| a4 | Elevação Lateral (Halter) | weighted | 3 × 12–15 | ombro_lateral | 1 | |
| a5 | Elevação Lateral (Cabo) | weighted | 3 × 10–12 | ombro_lateral | 2.5 | "Dropset triplo na última série" + protocolo 20%/20% |
| a6 | Crucifixo Inclinado (Cabo) | weighted | 3 × 12–15 | peito | 2.5 | "Pico de contração 2s" |
| a7 | Paralelas | bodyweight | 3 × falha | triceps, peito | 2.5 | pairWithNext; "Foco em exaustão" |
| a8 | Tríceps Corda | weighted | 3 × 15–15 | triceps | 2.5 | |
| a9 | Elevação de Pernas (Suspenso) | bodyweight | 4 × 15–20 | abdomen | 2.5 | "Foco em abdômen infra" |
| b1 | Levantamento Terra | weighted | 3 × 5–8 | posteriores, lombar, costas, gluteos | 5 | "Carga máxima / Explosão" |
| b2 | Puxada Alta | weighted | 3 × 10–12 | costas, biceps | 2.5 | "+1 série de Rest-Pause" |
| b3 | Remada Curvada (Barra) | weighted | 4 × 8–10 | costas, ombro_posterior, biceps | 2.5 | pairWithNext; "Pegada pronada" |
| b4 | Face Pull (Corda) | weighted | 4 × 15–15 | ombro_posterior | 2.5 | |
| b5 | Crucifixo Inverso (Máq/Halter) | weighted | 3 × 15–15 | ombro_posterior | 1 | |
| b6 | Elevação Lateral (Halter) | weighted | 3 × 15–20 | ombro_lateral | 1 | "\"Pump\" final de ombro" |
| b7 | Rosca Direta | weighted | 3 × 10–10 | biceps | 2 | pairWithNext |
| b8 | Rosca Martelo | weighted | 3 × 12–12 | biceps | 1 | |
| b9 | Abdominal Supra (Cabo) | weighted | 4 × 15–15 | abdomen | 2.5 | |
| b10 | Prancha | timed | 3 × 60 s | abdomen | 0 | repMin/repMax null, seconds 60 |
| c1 | Agachamento Livre (Barra) | weighted | 4 × 6–8 | quadriceps, gluteos, posteriores | 5 | "Pesado, foco em técnica" |
| c2 | Leg Press 45° | weighted | 3 × 12–15 | quadriceps, gluteos | 5 | "+1 série de Rest-Pause" |
| c3 | Stiff (Halteres) | weighted | 4 × 10–10 | posteriores, gluteos | 2 | pairWithNext |
| c4 | Mesa Flexora | weighted | 4 × 12–12 | posteriores | 2.5 | |
| c5 | Cadeira Extensora | weighted | 3 × 15–15 | quadriceps | 2.5 | "Dropset final" |
| c6 | Panturrilha em Pé | weighted | 5 × 15–20 | panturrilha | 2.5 | restSec 30 |
| c7 | Abdominal Rodinha (Ab Wheel) | bodyweight | 3 × falha | abdomen | 0 | |
| c8 | Prancha Abdominal | timed | 3 × 60 s | abdomen | 0 | |

Cabeçalhos: A "PUSH" / foco "Ombros 3D, peito superior e infra" / "580–680 kcal"; B "PULL" / "Largura das costas (V-Taper) e densidade de posterior de ombro" / "650–750 kcal"; C "LEGS" / "Força bruta de membros inferiores e estabilidade central" / "700–850 kcal". `cardioNote` de A e B: "Corrida moderada ou caminhada rápida"; de C: "Se as pernas estiverem muito fadigadas, faça caminhada inclinada." `TRAINING_TIPS`: as 3 dicas do rodapé da planilha. `DEFAULT_PROFILE`: sex 'M', age 30, heightCm 175, goalWeightKg null, shapeGoal 'V', vRatioTarget 1.6, cutActive false, foodDeficitKcal 500, cardioWeeklyKcalTarget null (preenchidos no onboarding, Task 7).
- [ ] **Step 4:** Run `npx vitest run tests/domain` → PASS.
- [ ] **Step 5: Commit** — `git commit -am "domain: types, dates, numbers, seed from spreadsheet"` (adicione os novos arquivos).

### Task 3: Rotação — treino do dia e descanso

**Files:** Create `src/domain/rotation.ts`; Test `tests/domain/rotation.test.ts`

**Interfaces:**
- Consumes: `Session`, `WorkoutId`, `addDays`.
- Produces: `nextWorkout(sessions: Session[], today: string): { workoutId: WorkoutId; restSuggested: boolean }` e `planTrainingDays(sessions: Session[], from: string, to: string): string[]` (dias, de `from` a `to` inclusive, em que o usuário treinaria seguindo a regra; usado na Task 11).

Regras: só sessões com `endedAt` contam. Próximo treino = sucessor (A→B→C→A) do treino da sessão concluída mais recente; sem sessões → A. `restSuggested` = existe sessão concluída em cada um dos 3 dias imediatamente anteriores a `today` e nenhuma em `today`. Falta não pula treino. `planTrainingDays` simula dia a dia a partir da sequência real: treina se a sequência atual de dias consecutivos treinados < 3, senão descansa (zera a sequência); um dia que já tem sessão concluída conta como treinado.

- [ ] **Step 1: Write the failing tests** — `no history → A, no rest`; `after A → B`; `after C → A`; `three consecutive days (A,B,C on 14,15,16) → today 17: A with restSuggested true`; `gap day resets: A(14), B(16) → 17: C, rest false`; `session started 23:50 on 20th counts for the 20th (uses session.date)`; `unfinished session (no endedAt) is ignored`; `planTrainingDays continues the streak and inserts the rest day` (asserte as datas exatas: sessões em 2026-12-14 e 15, `from` 2026-12-16, `to` 2026-12-20 → `['2026-12-16','2026-12-18','2026-12-19','2026-12-20']`).
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implementar as duas funções.
- [ ] **Step 4:** Run → PASS.
- [ ] **Step 5: Commit** — `"domain: workout rotation (3 on, 1 off, resume)"`.

### Task 4: Progressão de carga

**Files:** Create `src/domain/progression.ts`; Test `tests/domain/progression.test.ts`

**Interfaces:**
- Consumes: `ExerciseTemplate`, `Session`.
- Produces:
```ts
export type LoadReason = 'first' | 'up' | 'hold' | 'down' | 'bodyweight';
export interface LoadSuggestion { weightKg: number | null; targetReps: number | null; reason: LoadReason; message: string;
  last?: { weightKg: number | null; reps: (number | null)[] } }
export function suggestLoad(ex: ExerciseTemplate, history: Session[]): LoadSuggestion;
```
`history` = sessões concluídas, qualquer ordem; a função usa as duas mais recentes que contêm `ex.id`.

Regras (só `kind 'weighted'` com `repMax` definido progride):
- Sem histórico → `first`, `weightKg null`, mensagem "Primeira vez: escolha a carga".
- Última sessão: todas as `ex.sets` séries de trabalho (setIndex < ex.sets; `extras` ignorados) com `reps ≥ repMax` na **mesma** carga → `up`, carga + `incrementKg`, mensagem `"↑ +2,5 kg: fechou 8 reps em todas as séries"`.
- Duas últimas sessões, cada uma com alguma série de trabalho `< repMin` (na carga daquela sessão) → `down`, carga = `round(carga×0,9 / inc) × inc`, mas no mínimo um incremento abaixo da atual.
- Senão → `hold`, carga da última vez, `targetReps` = menor rep feita + 1 (limitado a repMax).
- `bodyweight`/`timed`/sem repMax → `bodyweight`, `weightKg` = carga extra usada da última vez (ou null), `targetReps` = melhor rep da última vez.

- [ ] **Step 1: Write the failing tests** — `first time → reason first, weight null`; `all sets hit top (40kg 8/8/8, 6–8) → up to 42.5`; `one set short (8/8/7) → hold 40, targetReps 8`; `two sessions with a set below min (40kg 6/5/5 then 40kg 6/5/4, min 6) → down to 35` (40×0,9=36 → 35); `down never returns same weight (inc 5, 50kg → 45)`; `extras (rest-pause) ignored for the decision`; `bodyweight Paralelas → reason bodyweight, targetReps = best last reps`; `uses most recent session even if array unordered`.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** Run → PASS.
- [ ] **Step 5: Commit** — `"domain: double-progression load suggestions"`.

### Task 5: Repositório local (IndexedDB)

**Files:** Create `src/storage/db.ts`; Test `tests/storage/db.test.ts`

**Interfaces:**
- Consumes: tipos da Task 2, `SEED_WORKOUTS`, `DEFAULT_PROFILE`.
- Produces:
```ts
export interface AppData { version: 1; profile: Profile; workouts: WorkoutTemplate[]; sessions: Session[];
  checkins: WeeklyCheckin[]; measurements: Measurement[]; suggestions: Suggestion[];
  meta: { lastBackupAt: string | null; onboarded: boolean } }
export interface Repo {
  load(): Promise<AppData>;                       // primeira vez: semeia com SEED_WORKOUTS/DEFAULT_PROFILE
  saveProfile(p: Profile): Promise<void>;
  saveWorkouts(w: WorkoutTemplate[]): Promise<void>;
  upsertSession(s: Session): Promise<void>;       // chamado a CADA série confirmada
  activeSession(): Promise<Session | null>;       // sessão sem endedAt mais recente
  upsertCheckin(c: WeeklyCheckin): Promise<void>; // chave = weekStart
  addMeasurement(m: Measurement): Promise<void>;  // chave = date
  upsertSuggestion(s: Suggestion): Promise<void>;
  setMeta(m: Partial<AppData['meta']>): Promise<void>;
  replaceAll(d: AppData): Promise<void>;          // usado pelo restore (transação única)
}
export function openRepo(dbName?: string): Promise<Repo>;
```
Um object store por coleção; `profile`, `workouts`, `meta` num store `kv`. Em `openRepo`, chamar `navigator.storage?.persist?.()` (ignorar falha).

- [ ] **Step 1: Write the failing tests** (cada teste com `dbName` único): `first load seeds A/B/C and default profile`; `session saved after each set survives reopening the repo` (upsert com 2 sets, novo `openRepo` mesmo nome, `activeSession()` retorna 2 sets — Review Focus 1); `finished session is not active`; `checkin upsert replaces same week`; `replaceAll swaps everything atomically`.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement com `idb`. **Step 4:** Run → PASS.
- [ ] **Step 5: Commit** — `"storage: IndexedDB repository"`.

### Task 6: Tela de treino — séries, bi-set e descanso

**Files:**
- Create: `src/ui/device.ts`, `src/ui/components/SetRow.tsx`, `src/ui/components/RestTimer.tsx`, `src/ui/components/CardioRow.tsx`, `src/ui/screens/Session.tsx`
- Test: `tests/ui/Session.test.tsx`, `tests/ui/RestTimer.test.tsx`

**Interfaces:**
- Consumes: `Repo`, `suggestLoad`, `parseDecimal`, `formatNumber`.
- Produces: `device.ts`: `acquireWakeLock(): Promise<() => void>` (no-op se não suportado), `restEndAlert(): void` (bipe 880 Hz 200 ms ×2 via WebAudio + `navigator.vibrate([300,100,300])`). `<Session repo session workout onFinish/>`; `restAfter(workout: WorkoutTemplate, exIndex: number, setIndex: number): number` (exportada de `Session.tsx` ou de um módulo puro) — segundos de descanso após aquela série: 0 se o exercício tem `pairWithNext` e o par ainda tem essa série; senão `restSec` do exercício (no par, o do segundo).

Comportamento:
- Cada exercício: nome, `séries × reps`, técnica/protocolo, "Última vez: 40 kg · 8/8/7", mensagem da sugestão, link "Vídeo" → `https://www.youtube.com/results?search_query=` + nome + " execução" (abre fora do app).
- `SetRow`: campos peso e reps **pré-preenchidos** com `suggestLoad` (inputs `inputmode="decimal"`, valor lido com `parseDecimal`); um toque em ✓ salva (`upsertSession`) e inicia o descanso de `restAfter(...)` s. Na última série de exercício com técnica de rest-pause/dropset, botão "+ extra" adiciona linhas em `extras`.
- `timed` mostra segundos; `bodyweight` mostra reps e carga extra opcional.
- `RestTimer`: contagem regressiva, `−15s`, `+15s`, `Pular`; ao chegar a 0 chama `restEndAlert()`.
- `CardioRow`: tipo (corrida/caminhada/caminhada inclinada) + km (padrão 4,0 até a Task 12) + minutos opcionais.
- Topo da sessão: cronômetro da sessão (tempo desde `startedAt`) e "X de Y séries".
- Ao abrir a sessão: `acquireWakeLock()`; ao finalizar: libera, grava `endedAt`, chama `onFinish`.

- [ ] **Step 1: Write the failing tests** — `prefills weight with suggestion (history 40kg 8/8/8 → field shows 42,5)`; `tapping confirm saves the set via repo and shows rest timer 1:30`; `bi-set: confirming a3 set 1 starts no rest and focuses a4`; `bi-set uneven sets: a3 set 4 (a4 has only 3) rests 90s`; `typing "37,5" saves 37.5`; `RestTimer: +15s from 90 shows 1:45; reaching 0 calls restEndAlert` (fake timers, mock de `device.ts`).
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** Run → PASS.
- [ ] **Step 5: Commit** — `"ui: session screen with prefilled sets, bi-sets, rest timer"`.

### Task 7: Hoje, onboarding de perfil e retomada da sessão

**Files:** Create `src/ui/screens/Today.tsx`, `src/ui/screens/Settings.tsx` (perfil); Modify `src/ui/App.tsx`; Test `tests/ui/Today.test.tsx`

**Interfaces:**
- Consumes: `Repo`, `nextWorkout`, `Session`.
- Produces: `Today` mostra: se houver `activeSession()` → card "Continuar treino X"; senão o treino sugerido (`nextWorkout`) com botão "Começar", ou "Hoje é dia de descanso" (com opção "Treinar mesmo assim"), e seletor manual A/B/C. `Settings` (perfil): idade, sexo, altura, peso meta, objetivo de shape, meta da proporção do V. Onboarding: se `meta.onboarded` false, `Today` abre o formulário de perfil primeiro (inclui o peso atual, salvo como o primeiro `WeeklyCheckin` da semana com `avgIntakeKcal null`). "Começar" cria a `Session` com `date = localDate(agora)` e `bodyWeightKg` = peso do check-in mais recente.

- [ ] **Step 1: Write the failing tests** — `first open shows profile form`; `after onboarding with no history suggests Treino A`; `with an unfinished session shows "Continuar treino" and opens it with saved sets` (Review Focus 1); `after 3 consecutive days shows rest day message`.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** Run → PASS.
- [ ] **Step 5: Commit** — `"ui: today screen, profile onboarding, resume session"`.

### Task 8: Backup, lembretes e PWA instalável + deploy

**Files:**
- Create: `src/storage/backup.ts`, `src/ui/reminders.ts`, `public/icon.svg`, `public/icon-192.png`, `public/icon-512.png`, `.github/workflows/deploy.yml`
- Modify: `vite.config.ts` (VitePWA), `src/ui/screens/Settings.tsx` (exportar/restaurar), `src/ui/App.tsx` (faixa de lembretes)
- Test: `tests/storage/backup.test.ts`, `tests/ui/reminders.test.ts`

**Interfaces:**
- Consumes: `Repo`, `AppData`.
- Produces:
```ts
export function serializeBackup(d: AppData, now: Date): { filename: string; json: string }; // treino-backup-YYYY-MM-DD.json
export function parseBackup(json: string): { ok: true; data: AppData } | { ok: false; error: string };
export async function shareOrDownload(file: { filename: string; json: string }): Promise<void>; // navigator.share({files}) → fallback <a download>
export type Reminder = 'checkin' | 'measurements' | 'backup';
export function dueReminders(d: AppData, today: string): Reminder[];
```
`dueReminders`: `checkin` se não há check-in para `weekStart(today)` **ou** o último tem 7+ dias; `measurements` se a última medida tem 28+ dias (ou não existe); `backup` se `lastBackupAt` null ou 7+ dias. Exportar atualiza `lastBackupAt`. Restaurar pede confirmação ("isso substitui todos os dados atuais") e usa `replaceAll`.
PWA: `registerType 'autoUpdate'`, manifest `name "Treino"`, `short_name "Treino"`, `lang 'pt-BR'`, `display 'standalone'`, `start_url` e `scope` = base, ícones 192/512 (gerados a partir de `icon.svg`), precache de todos os assets. `vite.config.ts` `base: '/treino-app/'`.

- [ ] **Step 1: Write the failing tests** — `serialize → parse round-trip equals data`; `parseBackup rejects invalid JSON with message` ; `parseBackup rejects version 2 / missing sessions` (Review Focus 3); `failed import leaves repo data untouched` (com repo fake-indexeddb); `dueReminders: fresh install → all three`; `backup 3 days ago, checkin this week, measurement 10 days ago → []`; `measurement 28 days ago → ['measurements']`.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement backup, lembretes, UI e config PWA. **Step 4:** Run `npm test && npm run typecheck && npm run build` → PASS; `dist/` contém `manifest.webmanifest` e `sw.js`.
- [ ] **Step 5:** `npx vite preview` e, no navegador, verificar: app carrega, aba Application mostra service worker ativo, recarregar com rede desligada continua funcionando.
- [ ] **Step 6: Commit** — `"backup/restore, reminders, installable offline PWA"`.
- [ ] **Step 7 (precisa do OK do usuário — é publicar):** perguntar o nome do repositório (padrão `treino-app`) e lembrar que no GitHub grátis o repositório do Pages é **público** (código e `docs/` ficam visíveis; os dados de treino não, pois ficam só no celular). Com o OK: `gh repo create treino-app --public --source . --push`, workflow `deploy.yml` (actions/configure-pages, upload-pages-artifact de `dist`, deploy-pages; trigger push na `main`), habilitar Pages via `gh api` (build_type workflow). Verificar a URL `https://<usuário>.github.io/treino-app/` abrindo e instalando no Android ("Adicionar à tela inicial").

**Marco 1 pronto:** o app já substitui a planilha na academia.

---

# Marco 2 — Secagem guiada por calorias (Tasks 9–12)

### Task 9: Energia — TMB e gasto do treino

**Files:** Create `src/domain/energy.ts`; Test `tests/domain/energy.test.ts`

**Interfaces:**
- Produces:
```ts
export function bmrMifflin(p: { sex: 'M' | 'F'; weightKg: number; heightCm: number; age: number }): number; // M: +5, F: −161
export const LIFTING_MET = 5;
export function liftingKcal(weightKg: number, minutes: number): number;            // MET × kg × h
export const CARDIO_KCAL_PER_KG_KM: Record<CardioType, number>;                   // corrida 1.0, caminhada 0.55, caminhada_inclinada 0.75
export function cardioKcal(type: CardioType, km: number, weightKg: number): number;
export function kmForKcal(type: CardioType, kcal: number, weightKg: number): number; // 1 casa decimal
export function sessionKcal(s: Session, fallbackWeightKg: number): { lifting: number; cardio: number; total: number }; // duração = endedAt − startedAt; peso = s.bodyWeightKg ?? fallback
```
- [ ] **Step 1: Write the failing tests** — `bmr man 88kg 175cm 30y = 1828.75` (880 + 1093,75 − 150 + 5); `liftingKcal(88, 60) = 440`; `cardioKcal('corrida', 21, 88) = 1848`; `cardioKcal('caminhada', 10, 80) = 440`; `kmForKcal('caminhada', 440, 80) = 10`; `sessionKcal: 75 min, 4 km corrida, 88 kg → lifting 550, cardio 352`.
- [ ] **Step 2:** FAIL. **Step 3:** Implement. **Step 4:** PASS. **Step 5: Commit** — `"domain: BMR and training energy estimates"`.

### Task 10: Plano de secagem, tendência do peso e recalibração

**Files:** Create `src/domain/weightTrend.ts`, `src/domain/cut.ts`; Test `tests/domain/weightTrend.test.ts`, `tests/domain/cut.test.ts`

**Interfaces:**
- Consumes: Task 9, `WeeklyCheckin`, `Session`, `Profile`.
- Produces:
```ts
// weightTrend.ts
export function weeklyLossRate(checkins: WeeklyCheckin[]): number | null; // kg/semana (positivo = perdendo); regressão linear nos últimos 4 check-ins; null se < 3
// cut.ts
export const KCAL_PER_KG = 7700;
export const CARDIO_FLOOR_KM = 21, CARDIO_CEIL_KM = 30, CARDIO_STEP = 1.10;
export interface CutInputs { profile: Profile; weightKg: number; sessions: Session[]; checkins: WeeklyCheckin[]; today: string }
export interface CutPlan {
  bmr: number; baseSpendExCardio: number; source: 'formula' | 'measured';
  foodDeficitKcal: number; intakeTargetKcal: number;
  cardioWeeklyKcal: number; cardioFloorKcal: number; cardioCeilKcal: number;
  expectedLossKgPerWeek: number; weeksToGoal: number | null; goalDate: string | null;
}
export function avgLiftingKcalPerDay(sessions: Session[], today: string, weightKg: number): number;
export function initialCutPlan(i: CutInputs): CutPlan;
export interface Recalibration { plan: CutPlan; status: 'insufficient_data' | 'on_track' | 'slow' | 'fast'; changes: string[] }
export function recalibrate(i: CutInputs, current: CutPlan): Recalibration;
```
Regras (copiadas do spec §7.6 + decisões deste plano):
- `avgLiftingKcalPerDay`: soma de `sessionKcal(..).lifting` das sessões concluídas nos 14 dias antes de `today` ÷ 14; sem sessões → `0.75 × liftingKcal(weightKg, 60)` (rotação 3+1 = 0,75 treino/dia).
- `baseSpendExCardio` = fórmula `bmr × 1.2 + avgLifting` (source `formula`), ou, quando há ≥ 2 check-ins com `avgIntakeKcal` e `weeklyLossRate` ≠ null: `média(avgIntake) + rate × 7700 / 7 − média diária de kcal de cardio dos últimos 14 dias` (source `measured`).
- Cardio: inicial = `cardioKcal('corrida', 21, peso)`; piso/teto = corrida 21/30 km no peso atual.
- `foodDeficitKcal` inicial = `clamp(round((0.0075 × peso × 7700 − cardioWeekly) / 7), 300, 500)`.
- `intakeTargetKcal` = `max(bmr, round(baseSpendExCardio − foodDeficit))`.
- `expectedLossKgPerWeek` = `(foodDeficit × 7 + cardioWeekly) / 7700`; se > 1% do peso, reduzir `foodDeficit` até caber (mín. 0).
- `weeksToGoal` = `(peso − meta) / expectedLoss` (null sem meta ou meta ≥ peso); `goalDate` = `today + weeks × 7` dias.
- `recalibrate`: `rate = weeklyLossRate`; null → `insufficient_data` (plano inalterado, mas com base recalculada). `rate/peso < 0.5%` → `slow`: se cardio < teto, cardio = `min(teto, cardio × 1.10)`; senão `foodDeficit += 150`, respeitando intake ≥ TMB. `> 1%` → `fast`: `foodDeficit = max(0, foodDeficit − 150)`; se já era 0, cardio = `max(piso, cardio / 1.10)`. Senão `on_track`. `changes` = frases pt-BR do que mudou e por quê (ex.: "Perda de 0,3 kg/sem (0,34%) abaixo de 0,5% → cardio 1.848 → 2.033 kcal/sem").

- [ ] **Step 1: Write the failing tests** — weightTrend: `fewer than 3 checkins → null`; `88, 87.5, 87.0, 86.5 → 0.5`; `noisy 88, 88.6, 87.2, 87.4 → 0.32 (toBeCloseTo 2)`. cut: `initial plan 88kg man 175/30, no sessions → bmr 1828.75, cardio 1848, foodDeficit 462 (= round((5082 − 1848)/7)), intake = round(1828.75×1.2 + 330 − 462) = 2063, expectedLoss ≈ 0.66 kg/sem`; `foodDeficit clamps to 300 and 500 at the edges`; `intake never below BMR` (deficit enorme); `expected loss capped at 1%/week`; `goalDate for 88→80`; `no checkins → insufficient_data, formula source` (Review Focus 2); `slow loss raises cardio by 10% up to ceiling`; `at ceiling slow loss lowers intake by 150 but not below BMR`; `fast loss raises intake first; cardio only drops when deficit is 0 and never below floor`; `2 checkins with intake + rate → measured source, base = intake + rate×1100 − cardio/day`.
- [ ] **Step 2:** FAIL. **Step 3:** Implement. **Step 4:** PASS. **Step 5: Commit** — `"domain: cut plan, weight trend, weekly recalibration"`.

### Task 11: Distribuição do cardio na semana

**Files:** Create `src/domain/cardioPlan.ts`; Test `tests/domain/cardioPlan.test.ts`

**Interfaces:**
- Consumes: `planTrainingDays` (Task 3), `cardioKcal`, `kmForKcal`, `weekStart`, `addDays`.
- Produces:
```ts
export interface CardioToday { doneKcal: number; targetKcal: number; remainingKcal: number; sessionsLeft: number;
  kmByType: Record<CardioType, number>; met: boolean }
export function cardioForToday(sessions: Session[], weeklyTargetKcal: number, today: string, weightKg: number): CardioToday;
```
`doneKcal` = cardio das sessões concluídas desta semana (seg–dom) antes de `today`; `sessionsLeft` = `planTrainingDays(sessions, today, domingo).length`; `kmByType[t] = kmForKcal(t, remaining / sessionsLeft, peso)`; `met` quando `remaining ≤ 0` (aí km = 0). Sem sessões restantes e meta não batida → km = restante inteiro (um dia só).

- [ ] **Step 1: Write the failing tests** — `monday, nothing done, 88kg, target 1848, 6 training days left (fresh week) → corrida ≈ 3.5 km`; `thursday with 1056 kcal done, 3 sessions left → remaining 792, corrida 3.0`; `walking needs ~1.8× running km`; `target already met → met true, 0 km`; `session started Sunday 23:50 counts in that week` (Review Focus 5).
- [ ] **Step 2:** FAIL. **Step 3:** Implement. **Step 4:** PASS. **Step 5: Commit** — `"domain: weekly cardio distribution"`.

### Task 12: Telas da secagem e integração no treino

**Files:** Create `src/ui/screens/Cut.tsx`, `src/ui/components/LineChart.tsx`; Modify `Session.tsx` (CardioRow com km sugerido + resumo final), `App.tsx`, `Settings.tsx` (ativar secagem); Test `tests/ui/Cut.test.tsx`, `tests/ui/LineChart.test.tsx`

**Interfaces:**
- Consumes: Tasks 9–11, `Repo`.
- Produces:
  - `LineChart({ points: {x: string; y: number}[]; unit: string; target?: number })` — SVG simples, responsivo, sem biblioteca.
  - **Cut**:
    - Ativar secagem: chama `initialCutPlan` e salva `foodDeficitKcal`/`cardioWeeklyKcalTarget` no perfil.
    - Painel: meta de comida/dia, meta de cardio da semana (kcal e km de corrida), gasto já feito na semana (barra), peso atual → meta, previsão de data, origem do cálculo ("pela fórmula" / "pelo seu histórico").
    - Check-in semanal: peso + média de kcal do FatSecret (texto de ajuda: "No FatSecret: Diário → Relatórios → média diária da semana"). Ao salvar, roda `recalibrate`, aplica e mostra `changes`.
    - Gráfico do peso semanal com a linha da meta.
  - **Session**:
    - `CardioRow` passa a sugerir km por `cardioForToday` (por tipo escolhido).
    - Ao finalizar a sessão, mostra o resumo: duração, faixa de kcal (`kcalRange`) de musculação + cardio e progresso da meta semanal.
- [ ] **Step 1: Write the failing tests** — `activating cut shows intake target and cardio km`; `checkin saves and shows recalibration message`; `kcal displayed as range "520–780 kcal"`; `cardio row prefilled with suggested km for chosen type`; `LineChart renders one point per entry and a target line`.
- [ ] **Step 2:** FAIL. **Step 3:** Implement. **Step 4:** PASS + `npm run build`. **Step 5: Commit** — `"ui: cut dashboard, weekly check-in, cardio suggestions"`. Push (deploy automático, se a Task 8 Step 7 foi feita).

---

# Marco 3 — Medidas, volume e sugestões estruturais (Tasks 13–16)

### Task 13: Volume

**Files:** Create `src/domain/volume.ts`; Test `tests/domain/volume.test.ts`

**Interfaces:**
- Produces:
```ts
export function tonnage(sets: SetLog[]): number;                         // Σ peso×reps (+ extras); null contam 0
export function sessionTonnage(s: Session): number;
export function weeklyTonnage(sessions: Session[], weekStart: string): number;
export function plannedSetsPerGroup(workouts: WorkoutTemplate[]): Record<MuscleGroup, number>; // só groups[0], 1 ciclo A+B+C
export function doneSetsPerGroup(sessions: Session[], workouts: WorkoutTemplate[], from: string, to: string): Record<MuscleGroup, number>;
```
- [ ] **Step 1: Write the failing tests** — `tonnage 40×8 + 40×8 + 40×7 = 920`; `extras counted`; `planned sets from SEED: peito 10, costas 7, ombro_lateral 9, ombro_posterior 7, quadriceps 10, posteriores 11, panturrilha 5, biceps 6, triceps 6, abdomen 17`; `weeklyTonnage uses Monday-based week`.
- [ ] **Step 2–4:** FAIL → implement → PASS. **Step 5: Commit** — `"domain: volume and sets per muscle group"`.

### Task 14: Medidas e leituras do corpo

**Files:** Create `src/domain/body.ts`, `src/ui/screens/Body.tsx`; Test `tests/domain/body.test.ts`, `tests/ui/Body.test.tsx`

**Interfaces:**
- Produces:
```ts
export function vRatio(m: Measurement): number;                          // ombro / cintura, 2 casas
export type BodyReading = { kind: 'v_stalled' | 'lagging' | 'weight_waist_good' | 'weight_waist_alert' | 'shoulder_held' | 'shoulder_dropping' | 'waist_falling'; text: string; group?: 'braco' | 'coxa' | 'panturrilha' };
export function bodyReadings(ms: Measurement[], checkins: WeeklyCheckin[], cutActive: boolean, vTarget: number): BodyReading[];
```
Regras (ordenar medidas por data; precisa de ≥ 3 para leituras de tendência):
- Fora da secagem: `v_stalled` se `vRatio(último) ≤ vRatio(antepenúltimo) + 0.01` e abaixo da meta; `lagging` para braço/coxa/panturrilha com variação ≤ 0 nos 2 últimos intervalos enquanto ombro ou peito subiram.
- Sempre (≥ 2 medidas + check-ins): peso subindo e cintura estável (|Δ| ≤ 0,5 cm) → `weight_waist_good`; ambos subindo → `weight_waist_alert`.
- Na secagem: **nenhum** `v_stalled`/`lagging`; `shoulder_held` se Δombro ≥ −0,5 cm entre as 2 últimas, senão `shoulder_dropping`; `waist_falling` se Δcintura < 0.
- `Body.tsx`: formulário mensal (6 medidas, `parseDecimal`), proporção do V atual vs meta, leituras, `LineChart` por medida.
- [ ] **Step 1: Write the failing tests** — `vRatio 120/80 = 1.5`; `cut active never yields v_stalled even if ratio flat` ; `cut: shoulder 120→119.8 → shoulder_held; waist 85→83 → waist_falling`; `off-cut flat ratio over 3 measures below target → v_stalled`; `arm flat while shoulder grows → lagging braco`; `fewer than 3 measures → no trend readings`; UI: `saving the monthly form stores measurement and shows ratio "1,50 (meta 1,60)"`.
- [ ] **Step 2–4:** FAIL → implement → PASS. **Step 5: Commit** — `"body measurements, V ratio, readings"`.

### Task 15: Motor de sugestões estruturais

**Files:** Create `src/domain/suggestions.ts`; Test `tests/domain/suggestions.test.ts`

**Interfaces:**
- Consumes: `plannedSetsPerGroup`, `BodyReading`, tipos.
- Produces:
```ts
export const GOAL_TARGETS: Record<ShapeGoal, Partial<Record<MuscleGroup, number>>>;
export const DONOR_FLOORS: Partial<Record<MuscleGroup, number>>;
export function proposeSuggestion(workouts: WorkoutTemplate[], goal: ShapeGoal, readings: BodyReading[], now: string): Suggestion | null;
export function applySuggestion(workouts: WorkoutTemplate[], s: Suggestion): WorkoutTemplate[];
```
Valores (séries por ciclo A+B+C, grupo principal):
- `GOAL_TARGETS.V = { costas: 10, ombro_lateral: 9, ombro_posterior: 7 }`; `perna = { quadriceps: 13, posteriores: 12, panturrilha: 8 }`; `equilibrado = { peito: 8, costas: 8, ombro_lateral: 8, quadriceps: 8, posteriores: 8, panturrilha: 5 }`.
- `DONOR_FLOORS = { peito: 6, costas: 6, ombro_frontal: 2, ombro_lateral: 4, ombro_posterior: 4, biceps: 4, triceps: 4, quadriceps: 6, posteriores: 6, panturrilha: 4 }`. `abdomen`, `lombar`, `gluteos` nunca doam.
Algoritmo: necessidade = soma dos déficits do alvo do objetivo; leitura `v_stalled` soma +3 a costas/ombro_lateral (repartido) e `lagging` soma +2 ao grupo (braço→biceps+triceps 1+1, coxa→quadriceps+posteriores 1+1, panturrilha→panturrilha). Mover **no máximo 3 séries** por sugestão, uma por vez: doador = grupo fora do foco com maior excedente sobre o piso; dentro dele, o exercício com mais séries (nunca abaixo de 2); receptor = exercício do grupo carente com menos séries (nunca acima de 5). Total de séries não muda. Sem necessidade ou sem doador → `null`. `reason` em pt-BR com os números (ex.: "Objetivo V: costas 7 de 10 séries/ciclo → +3 em costas, −3 em peito").
Empates: doador → ordem de declaração de `MuscleGroup`; exercício → ordem no treino (A, B, C, depois posição).
- [ ] **Step 1: Write the failing tests** — `goal V on seed → changes exactly c3 −1, a3 −1, c1 −1, b2 +2, b3 +1` (costas 7→10; doadores pela regra: posteriores 5 de excedente, depois peito e quadriceps empatados em 4; soma zero); `goal perna on seed → quadriceps/posteriores/panturrilha receive, upper body donates`; `never drops an exercise below 2 sets or raises above 5`; `abdomen never donates`; `already meeting targets and no readings → null`; `v_stalled reading adds need even when targets met`; `applySuggestion changes only listed sets and keeps total equal`.
- [ ] **Step 2–4:** FAIL → implement → PASS. **Step 5: Commit** — `"domain: structural suggestions engine"`.

### Task 16: Sugestões na UI, editor de treino e histórico

**Files:** Create `src/ui/components/SuggestionCard.tsx`, `src/ui/screens/WorkoutEditor.tsx`, `src/ui/screens/History.tsx`; Modify `Today.tsx`, `Settings.tsx`, `Cut.tsx` (rodar `proposeSuggestion` após check-in), `Body.tsx` (idem após medida); Test `tests/ui/SuggestionCard.test.tsx`, `tests/ui/WorkoutEditor.test.tsx`, `tests/ui/History.test.tsx`

**Interfaces:**
- Consumes: Tasks 13–15, `Repo`.
- Produces:
  - `SuggestionCard`: motivo + lista "Remada Curvada 4 → 5 séries" + botões **Aplicar** / **Agora não**. Grava o status com `upsertSuggestion`; Aplicar chama `applySuggestion` e `saveWorkouts`.
  - Gatilhos (no máximo uma pendente por vez): trocar o objetivo em Ajustes, salvar check-in, salvar medida, salvar edição de treino.
  - `WorkoutEditor`: por treino, editar nome/séries/faixa de reps/técnica/incremento/descanso, trocar exercício (novo nome; os grupos vêm do exercício original e são editáveis), adicionar, remover e reordenar.
  - `History`:
    - lista de sessões (data, treino, duração, tonelagem, faixa de kcal);
    - gráfico de tonelagem semanal;
    - histórico de sugestões aplicadas e recusadas.
- [ ] **Step 1: Write the failing tests** — `pending suggestion shows on Today with Apply/Not now`; `Apply updates workouts in repo and marks applied`; `Not now marks rejected and hides card`; `changing goal to perna creates a suggestion`; `editor: changing sets of a2 to 4 persists`; `editor: swapped exercise keeps its id history separate (new id)`; `History lists sessions newest first with tonnage`.
- [ ] **Step 2–4:** FAIL → implement → PASS + `npm run typecheck && npm run build`. **Step 5: Commit** — `"ui: suggestions, workout editor, history"`. Push.

---

## Verificação final

- [ ] `npm test && npm run typecheck && npm run build` limpos.
- [ ] No Android (URL do Pages, app instalado): abrir offline, fazer um treino completo com bi-set e descanso (tela acesa, bipe + vibração), fechar o app no meio e retomar, exportar backup pelo WhatsApp/Drive e restaurar, ativar a secagem e fazer um check-in.
