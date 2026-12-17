# App de treino v2 — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Rebuild the app's look around a focused-set workout screen and add flexible workouts (A–F, days in a row), six shape goals, measurement read-outs, a training analysis with applicable proposals, an explained cut and calories on the Treino screen.

**Architecture:** Same Vite + Preact + TypeScript PWA with IndexedDB (`idb`). Pure rules live in `src/domain/` and are unit-tested; screens in `src/ui/` are tested with @testing-library/preact against a fake IndexedDB. Three deliveries, each ending with a published build on GitHub Pages.

**Tech Stack:** Vite 8, Preact 11, TypeScript 7 strict, Vitest 5 + jsdom, idb + fake-indexeddb, vite-plugin-pwa.

**Spec:** `docs/specs/2026-12-17-app-treino-v2-design.md` (v2, approved 2026-12-17), on top of `docs/specs/2026-12-17-app-treino-design.md` (v1). Approved mockups: `.superpowers/brainstorm/rascunhos-v1.html`.

## Global Constraints

- UI copy in pt-BR; decimals with comma (`formatNumber`, `toInput`, `parseDecimal`).
- Reference width 360 px: nothing overflows; "102,5" fits the weight value inside a bi-set.
- Data stays on the phone; offline; no new runtime dependencies.
- v1 data must keep working: workouts with ids 'A'/'B'/'C', sessions/suggestions pointing at them, profiles without the new fields, backups with `version: 1`.
- Structure (sets/exercises) never changes without the user tapping Aplicar.
- Every save shows a toast; every failed save shows an error toast.
- Registering a set with correct prefilled values = 1 tap ("Concluir série").
- Commits end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`; author is the repo-local noreply identity.
- Work on a branch `app-treino-v2`; merge to `main` and push only at each delivery's publish step (the user approved continuous publishing).

## Review Focus

1. A v1 database opened by v2: profile without `trainDaysInRow`, sessions without `workoutLetter/workoutName`, ids A/B/C → everything loads, the next workout and history are right; a v1 backup file imports. (Task 5)
2. 360 px width: "102,5" in a bi-set focus card, a 40-character exercise name, six workout cards, a toast over the session header. (Tasks 3, 7; checked in each publish step's browser check)
3. Reordering or deleting a workout while a session is open or a suggestion is pending → the open session finishes normally; a pending suggestion for a deleted workout is discarded. (Task 7)
4. Bi-set with unequal sets (4 + 3): focus order a1 b1 a2 b2 a3 b3 a4; correcting a done set then confirming returns focus to the first unfinished set. (Task 2)
5. Days in a row at the extremes (1 and 7): rest suggestion, cardio split and the cut's lifting average stay finite and sensible. (Task 6)

---

## Delivery 1 — Visual novo

### Task 1: Visual base, toasts and the new tab bar

**Files:**
- Modify: `src/ui/app.css` (rewrite with tokens from the mockups: `--bg #0e1115`, `--surface #171b21`, `--surface2 #1f242c`, `--line #262c35`, `--accent #ff6b2c`, `--ok #3ccf8e`, `--pair #8b7bff`; cards radius 18 px without border)
- Create: `src/ui/toast.tsx`, `src/ui/components/Icon.tsx`, `src/ui/components/SaveButton.tsx`
- Modify: `src/ui/ctx.ts`, `src/ui/App.tsx`, `src/ui/screens/Settings.tsx`, `src/ui/screens/Body.tsx`, `src/ui/screens/Cut.tsx`, `src/ui/components/BackupCard.tsx`, `src/ui/components/SuggestionCard.tsx`, `src/ui/screens/WorkoutEditor.tsx`
- Test: `tests/ui/toast.test.tsx`; update tab names in existing UI tests

**Interfaces:**
- Produces: `Ctx.notify(message: string, kind?: 'ok' | 'error'): void`; `<Toasts />` mounted once in `App`; `TABS = ['Treino', 'Secagem', 'Corpo', 'Análise', 'Ajustes']`; `<Icon name="treino" | "secagem" | "corpo" | "analise" | "ajustes" />`; `<SaveButton label onSave: () => Promise<void> />`, which shows "✓ Salvo" for 1.5 s after `onSave` resolves.

- [ ] **Step 1: Write the failing tests** in `tests/ui/toast.test.tsx`:
  - `saving the profile shows "✓ Perfil salvo" and it disappears after 2.5 s`: uses `vi.useFakeTimers({ shouldAdvanceTime: true })`; open Ajustes, click "Salvar perfil"; expect `screen.getByRole('status')` text "✓ Perfil salvo"; advance 2600 ms; expect no status.
  - `a failed save shows an error toast that stays until tapped`: `repo.saveProfile` is spied to reject; expect `role="alert"` to be visible after 5 s, and gone after clicking it.
  - `the tab bar has Treino, Secagem, Corpo, Análise, Ajustes`.
  - `saving measurements, check-in and workout shows its toast`: "✓ Medidas salvas", "✓ Check-in salvo", "✓ Treino salvo".
- [ ] **Step 2: Run** `npx vitest run tests/ui/toast.test.tsx`. Expected: FAIL (no status role; tab "Treino" not found).
- [ ] **Step 3: Implement.**
  - The toast store is a tiny signal-free module: a `useState` list in `App` passed through `Ctx.notify`. Success toasts use `role="status"` and auto-dismiss after 2500 ms; error toasts use `role="alert"` and stay until clicked.
  - Every save handler (profile, measurements, check-in, workout editor, backup restore, suggestion apply) calls `ctx.notify(...)` on success; a rejected promise goes to `ctx.notify(msg, 'error')` with "Não foi possível salvar: tente de novo.".
  - Rename the tabs and update `REMINDER_TAB`.
  - Replace `'Hoje'` → `'Treino'` and `'Histórico'` → `'Análise'` in the existing tests.
- [ ] **Step 4: Run** `npx vitest run`. Expected: all pass.
- [ ] **Step 5: Commit** `ui: visual base, toasts, new tab bar`.

### Task 2: Focus-set order (pure)

**Files:**
- Create: `src/domain/setOrder.ts`
- Test: `tests/domain/setOrder.test.ts`

**Interfaces:**
- Produces:
  - `export interface SetRef { exIndex: number; setIndex: number }`
  - `export function setOrder(w: WorkoutTemplate): SetRef[]`: workout order. A bi-set pair alternates a1 b1 a2 b2…, and the longer exercise's extra sets follow.
  - `export function focusSet(w: WorkoutTemplate, logged: SetLog[], pinned?: SetRef | null): SetRef | null`: returns `pinned` if given and not logged, else the first unlogged `SetRef` in `setOrder`, else `null`.

- [ ] **Step 1: Write the failing tests:**
  - `plain exercises keep their order`: two non-paired exercises with 2 sets each → `[0,0] [0,1] [1,0] [1,1]`.
  - `a bi-set with 4 + 3 sets alternates and the extra set comes last`: `[0,0] [1,0] [0,1] [1,1] [0,2] [1,2] [0,3]` (Review Focus 4).
  - `focus is the first unlogged set`: after logging `[0,0]` and `[1,0]` → `[0,1]`.
  - `a pinned set wins until it is logged`: pinned `[1,2]` → `[1,2]`. Once `[1,2]` is logged with pinned still `[1,2]` → the first unlogged set.
  - `null when everything is logged`.
- [ ] **Step 2: Run** `npx vitest run tests/domain/setOrder.test.ts`. Expected: FAIL (module not found).
- [ ] **Step 3: Implement** `setOrder` and `focusSet`. A `SetLog` matches a `SetRef` by `exerciseId === w.exercises[exIndex].id && setIndex`.
- [ ] **Step 4: Run** the same command. Expected: PASS.
- [ ] **Step 5: Commit** `domain: focus-set order`.

### Task 3: Workout screen with the focused set

**Files:**
- Modify: `src/ui/screens/Session.tsx`
- Replace: `src/ui/components/SetRow.tsx` → create `src/ui/components/SetFocus.tsx`, `src/ui/components/SetLine.tsx`
- Test: `tests/ui/SessionFocus.test.tsx`; update `tests/ui/Session.test.tsx`, `tests/ui/stepper-biset-swap.test.tsx`, `tests/ui/cancel-delete.test.tsx`, `tests/ui/review-fixes.test.tsx`, `tests/ui/Today.test.tsx` where they address a non-focused set

**Interfaces:**
- Consumes: `setOrder`, `focusSet` (Task 2); `restAfter` (existing).
- Produces, with accessible names kept from v1 so most tests survive:
  - The focused set renders inputs `Peso {name} série {n}` and `Reps {name} série {n}` (`Segundos …` for timed).
  - It renders the buttons `Diminuir/Aumentar peso|reps|segundos {name} série {n}`, plus a confirm button with aria-label `Confirmar {name} série {n}`. The confirm button's visible text is "Concluir série", "Concluir e ir para {partner name}" for the 1st exercise of a bi-set while the partner has that set, or "Concluir e descansar" for the 2nd.
  - A done set renders as a button `Corrigir {name} série {n}` with the text `{n} · {peso} kg × {reps} ✓`.
  - An upcoming set renders as a button `Ir para {name} série {n}`.
  - Header: workout letter · name, `{done} de {total} séries`, progress bar (`role="progressbar"`), clock.

- [ ] **Step 1: Write the failing tests** in `tests/ui/SessionFocus.test.tsx` (seed workout A, empty history):
  - `only the focused set has inputs`: `Peso Desenvolvimento Militar (Barra) série 1` exists; `… série 2` does not; `Ir para Desenvolvimento Militar (Barra) série 2` exists.
  - `confirming moves the focus and shows a done line`: type 40, confirm → `Corrigir Desenvolvimento Militar (Barra) série 1` with text `1 · 40 kg × 6 ✓`; inputs now belong to série 2, prefilled 40.
  - `tapping a done line lets you correct it`: click `Corrigir … série 1` → input `Peso … série 1` holds "40". Change it to 42,5 and confirm → the logged set is 42.5, and the focus returns to série 2.
  - `tapping an upcoming line jumps to it`: click `Ir para Supino Inclinado (Barra) série 1` → its inputs show.
  - `bi-set confirm labels`: in group "Bi-set: Supino Inclinado (Halter) + Elevação Lateral (Halter)", once focus reaches set 1 of the 1st exercise, the confirm text is "Concluir e ir para Elevação Lateral (Halter)"; after confirming, the partner's text is "Concluir e descansar" and no rest timer starts between them.
  - `progress header`: after one set, `screen.getByText('1 de 29 séries')` and progressbar `aria-valuenow="1"`.
- [ ] **Step 2: Run** `npx vitest run tests/ui/SessionFocus.test.tsx`. Expected: FAIL.
- [ ] **Step 3: Implement.**
  - `Session` keeps `pinned: SetRef | null` state. Clicking a line sets `pinned`, and confirming clears it.
  - After a confirm, `scrollIntoView({ behavior: 'smooth', block: 'center' })` the new focus card (guard with `typeof el.scrollIntoView === 'function'` for jsdom).
  - Keep cardio, extras, Trocar, Cancelar treino, Finalizar treino and the bi-set group from v1, restyled per the mockups (56 px stepper buttons, green confirm).
  - Update the older tests that confirmed a later set directly: they first click `Ir para … série {n}`.
- [ ] **Step 4: Run** `npx vitest run`. Expected: all pass.
- [ ] **Step 5: Commit** `ui: workout screen with focused set`.

### Task 4: Restyle the remaining screens, estimated duration, publish Delivery 1

**Files:**
- Create: `src/domain/workoutTime.ts` (move `restAfter` here; `sessionLogic.ts` re-exports it)
- Modify: `src/ui/screens/Today.tsx`, `Cut.tsx`, `Body.tsx`, `History.tsx`, `Settings.tsx`, `WorkoutEditor.tsx`, `src/ui/components/*.tsx`
- Test: `tests/domain/workoutTime.test.ts`, `tests/ui/TodayHero.test.tsx`

**Interfaces:**
- Produces: `export function workoutMinutes(w: WorkoutTemplate): number`. For each set in `setOrder`, it adds 45 s of work (or `seconds` for timed) plus `restAfter` for every set except the last one of the workout. Returns `Math.round(totalSeconds / 60)`.

- [ ] **Step 1: Write the failing tests.**
  - `workoutMinutes counts work, rest and bi-sets`: exercises `a` (weighted, 3 sets, rest 90, pairWithNext), `b` (weighted, 3 sets, rest 60), `c` (timed, 2 sets, seconds 45, rest 60) → `10`.
  - `seed workout A takes between 50 and 90 minutes` (sanity range).
  - `TodayHero`:
    - the Treino tab shows a card with "A · Push", "9 exercícios · 29 séries · ~N min" (N = `workoutMinutes(A)`) and a button "Começar treino";
    - with an open session, the button reads "Continuar treino A".
  - Rename `'Começar'` → `'Começar treino'` in the existing tests.
- [ ] **Step 2: Run** `npx vitest run tests/domain/workoutTime.test.ts tests/ui/TodayHero.test.tsx`. Expected: FAIL.
- [ ] **Step 3: Implement.**
  - Hero card per mockup 3, without the calorie/sequence widgets (those come in Task 12).
  - Restyle Secagem, Corpo, Análise (still the v1 history list), Ajustes and the editor with the Task 1 components.
  - Every Salvar uses `SaveButton`.
- [ ] **Step 4: Run** `npm test && npm run typecheck && npm run build`. Expected: all pass, build OK.
- [ ] **Step 5: Browser check.**
  - Run `npx vite preview --port 4173` (launch config `treino-preview`) at 375×812, reloading twice so the service worker serves the new build.
  - Start workout A, type 102,5 in the bi-set focus card, confirm two sets, open Ajustes and save the profile.
  - Expected: no overflow, the toast is visible, "102,5" fits.
- [ ] **Step 6: Publish.**
  - Commit `ui: restyle screens, workout duration`.
  - `git switch main && git merge --ff-only app-treino-v2 && git push origin main && git switch app-treino-v2`.
  - Wait for the Pages run: `gh run watch` → success.

---

## Delivery 2 — Treinos flexíveis

### Task 5: Data model and migration

**Files:**
- Modify: `src/domain/types.ts`, `src/storage/db.ts`, `src/storage/backup.ts`, `src/domain/seed.ts`
- Create: `src/domain/workouts.ts`
- Test: `tests/storage/migration.test.ts`, `tests/domain/workouts.test.ts`, update `tests/storage/backup.test.ts`

**Interfaces:**
- Produces:
  - `type WorkoutId = string` (an internal code; v1 keeps 'A'/'B'/'C').
  - `Session.workoutLetter?: string; Session.workoutName?: string` (a snapshot taken when the session starts).
  - `Profile.trainDaysInRow?: number`.
  - `ShapeGoal = 'V' | 'perna' | 'equilibrado' | 'peitoral' | 'bracos' | 'gluteo_posterior'`.
  - `export const MAX_WORKOUTS = 6`.
  - `export function workoutLetter(workouts: WorkoutTemplate[], id: WorkoutId): string | null`: 'A'… by position, `null` if the id is missing.
  - `export function sessionLabel(s: Session, workouts: WorkoutTemplate[]): string`: "B · Pull", taken from the snapshot, else the current letter and name, else `Treino ${s.workoutId}`.
  - `export function trainDaysInRow(p: Profile): number`: `p.trainDaysInRow ?? 3`.
  - `BackupFile.version: 2`; `parseBackup` accepts versions 1 and 2. Validation requires 1–6 workouts with unique non-empty string ids.

- [ ] **Step 1: Write the failing tests.**
  - `a v1 database loads with defaults`: write a v1-shaped profile (no `trainDaysInRow`) and a session without a snapshot straight into the store → `trainDaysInRow(profile) === 3`, `sessionLabel(session, SEED_WORKOUTS) === 'A · Push'`. (Review Focus 1)
  - `a v1 backup file still imports`: the current fixture with `version: 1` → `ok: true`.
  - `a backup with 7 workouts or duplicate ids is refused`.
  - `serializeBackup writes version 2`.
  - `workoutLetter follows position`: reorder `[C, A, B]` → letter of 'C' is 'A'.
  - `sessionLabel prefers the snapshot`: session `{workoutId:'x9', workoutLetter:'D', workoutName:'Core'}` on a list without 'x9' → 'D · Core'.
- [ ] **Step 2: Run** `npx vitest run tests/storage tests/domain/workouts.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement.**
  - The types change, and `GOAL_TARGETS` gets placeholder entries for the new goals (filled in Task 8).
  - The functions above.
  - `Today` writes `workoutLetter`/`workoutName` when it starts a session.
  - No IndexedDB schema bump is needed: the new fields are optional.
- [ ] **Step 4: Run** `npm test && npm run typecheck`. Expected: pass.
- [ ] **Step 5: Commit** `domain: flexible workout ids, snapshots, backup v2`.

### Task 6: Sequence by list order and days in a row

**Files:**
- Modify: `src/domain/rotation.ts`, `src/domain/cut.ts`, `src/domain/cardioPlan.ts`, `src/ui/cutView.ts`, `src/ui/screens/Today.tsx`, `src/ui/screens/Session.tsx`
- Test: update `tests/domain/rotation.test.ts`, `tests/domain/cut.test.ts`, `tests/domain/cardioPlan.test.ts`

**Interfaces:**
- Produces:
  - `export function trainingDaysPerWeek(daysInRow: number): number`: `7` when `daysInRow >= 7`, else `7 * d / (d + 1)`.
  - `nextWorkout(sessions: Session[], today: string, workouts: WorkoutTemplate[], daysInRow = 3): { workoutId: WorkoutId; restSuggested: boolean }`: the next workout after the last finished one, in list order. If that id is no longer in the list, it returns `workouts[0].id`. `restSuggested` is never true when `daysInRow >= 7`.
  - `planTrainingDays(sessions, from, to, daysInRow = 3): string[]`.
  - `avgLiftingKcalPerDay(sessions, today, weightKg, daysInRow = 3)`: the default with no history becomes `(trainingDaysPerWeek(d) / 7) * liftingKcal(w, 60)`.
  - `cardioForToday(sessions, weeklyTargetKcal, today, weightKg, daysInRow = 3)`: the per-session cap uses `trainingDaysPerWeek(d)` instead of 5.25.
  - `CutInputs` is unchanged; the cut functions read `trainDaysInRow(i.profile)`.

- [ ] **Step 1: Write the failing tests:**
  - `order follows the list`: workouts `[B, A, C]`, last done B → A.
  - `last done workout was deleted → first of the list`: last done 'Z' → `workouts[0]`.
  - `daysInRow 5 suggests rest after 5 trained days`; `daysInRow 1 after 1`; `daysInRow 7 never suggests rest` (Review Focus 5).
  - `trainingDaysPerWeek`: 1 → 3.5, 3 → 5.25, 6 → 6, 7 → 7.
  - `lifting average default scales with days in row`: 88 kg, no history, d=7 → `liftingKcal(88, 60)`; d=1 → half of that.
  - `cardio cap with daysInRow 7`: cap = 1.5 × 1848 / 7 = 396 kcal → corrida km = `kmForKcal('corrida', 396, 88)`.
  - Existing tests keep passing with the default 3.
- [ ] **Step 2: Run** `npx vitest run tests/domain`. Expected: FAIL on the new tests.
- [ ] **Step 3: Implement**, then pass `trainDaysInRow(profile)` and `data.workouts` from `Today`, `cutView` and `Session` (cardio hint).
- [ ] **Step 4: Run** `npm test && npm run typecheck`. Expected: pass.
- [ ] **Step 5: Commit** `domain: sequence by list order, days in a row`.

### Task 7: Meus treinos and the days-in-a-row setting

**Files:**
- Create: `src/ui/screens/MyWorkouts.tsx`
- Modify: `src/ui/screens/Settings.tsx`, `src/ui/screens/WorkoutEditor.tsx`, `src/ui/screens/Today.tsx`, `src/ui/screens/History.tsx`, `src/ui/suggest.ts`
- Test: `tests/ui/MyWorkouts.test.tsx`

**Interfaces:**
- Consumes: `workoutLetter`, `sessionLabel`, `MAX_WORKOUTS`, `trainDaysInRow` (Task 5), `nextWorkout` (Task 6).
- Produces:
  - Ajustes shows a "Meus treinos" card list: a `{letter}` badge, the name, `{n} exercícios · {s} séries`, and buttons `Abrir treino {letter}`, `Subir treino {letter}`, `Descer treino {letter}`, `Apagar treino {letter}`.
  - Below the list: `+ Novo treino ({next letter})`.
  - The editor screen has the name input `Nome do treino`, the button "Salvar treino", and per exercise a checkbox `Bi-set com o próximo {exercise name}`.
  - The stepper `Diminuir dias seguidos` / `Aumentar dias seguidos` shows the value, saves on change, and shows the toast "✓ Dias seguidos: {n}".

- [ ] **Step 1: Write the failing tests:**
  - `adds a workout D and caps at six`: click "+ Novo treino (D)" → card "D · Novo treino". Three more clicks reach F, and the button disappears.
  - `rename and save`: open D, set `Nome do treino` = "Core", Salvar → card "D · Core", toast "✓ Treino salvo".
  - `reorder changes letters, not history`: given a finished session of B, `Descer treino A` → the list reads A·Pull, B·Push, C·Legs, and the Análise row still says "B · Pull".
  - `delete asks, keeps one, drops a pending suggestion for it`: the confirm is mocked true → C is gone. A pending suggestion whose change points to C's id becomes `status: 'rejected'`. With one workout left, there is no `Apagar` button. (Review Focus 3)
  - `deleting while a session is open lets it finish`: open session of B, delete B, then Finalizar → the session is saved with snapshot "B · Pull".
  - `an empty workout cannot be started`: the next workout is an empty D → the Treino tab shows "Adicione exercícios ao treino D em Ajustes" and no "Começar treino".
  - `days in a row`: `Aumentar dias seguidos` twice → profile `trainDaysInRow` 5, toast "✓ Dias seguidos: 5".
  - `bi-set checkbox`: tick it on exercise 1 of D, save → `pairWithNext` true.
- [ ] **Step 2: Run** `npx vitest run tests/ui/MyWorkouts.test.tsx`. Expected: FAIL.
- [ ] **Step 3: Implement.**
  - New workout id: `w-${newId().slice(0, 8)}`; fields `{ name: 'Novo treino', focus: '', kcalLabel: '', exercises: [], cardioNote: '' }`.
  - In `refreshSuggestion` and on delete, mark a pending suggestion as rejected if any of its changes target a missing workout id.
- [ ] **Step 4: Run** `npm test && npm run typecheck`. Expected: pass.
- [ ] **Step 5: Commit** `ui: my workouts, days in a row`.

### Task 8: Weekly sets, six goals, missing-focus notice, publish Delivery 2

**Files:**
- Modify: `src/domain/volume.ts`, `src/domain/suggestions.ts`, `src/ui/screens/Settings.tsx`, `src/ui/suggest.ts`
- Test: update `tests/domain/suggestions.test.ts`, `tests/domain/volume.test.ts`, `tests/ui/Suggestions.test.tsx`

**Interfaces:**
- Produces:
  - `export function weeklySetsPerGroup(workouts: WorkoutTemplate[], daysInRow: number): Record<MuscleGroup, number>`: primary group 1 per set, each secondary group 0.5, × `trainingDaysPerWeek(d) / workouts.length`. Empty workouts count in N.
  - `GOAL_TARGETS` in weekly sets, each ≤ 20:
    - V: `{ costas: 18, ombro_lateral: 16, ombro_posterior: 12 }`
    - perna: `{ quadriceps: 20, posteriores: 20, panturrilha: 14 }`
    - equilibrado: `{ peito: 14, costas: 14, ombro_lateral: 14, quadriceps: 14, posteriores: 14, panturrilha: 9 }`
    - peitoral: `{ peito: 20, triceps: 12 }`
    - bracos: `{ biceps: 20, triceps: 20 }`
    - gluteo_posterior: `{ gluteos: 20, posteriores: 20 }`
  - `proposeSuggestion(workouts, goal, readings, now, daysInRow = 3)`. The gap is in weekly sets; the sets to move for a group are `Math.ceil(gap / freq)` with `freq = trainingDaysPerWeek(d) / N`. Limits are unchanged (3 moves, 2–5 sets, never-donors).
  - `export const FOCUS_EXAMPLES: Partial<Record<MuscleGroup, string>>`: `gluteos: 'Elevação pélvica'`, `biceps: 'Rosca direta'`, `triceps: 'Tríceps testa'`, `peito: 'Supino reto'`, `costas: 'Remada curvada'`, `quadriceps: 'Cadeira extensora'`, `posteriores: 'Mesa flexora'`, `panturrilha: 'Panturrilha em pé'`, `ombro_lateral: 'Elevação lateral'`, `ombro_posterior: 'Crucifixo inverso'`.
  - `export function missingFocus(workouts: WorkoutTemplate[], goal: ShapeGoal): { group: MuscleGroup; example: string }[]`: target groups that are no exercise's `groups[0]`.
  - Settings shows six goal chips (`role="radio"` in a radiogroup "Objetivo de shape"). A pending suggestion renders right below them, with any `missingFocus` notice: "Nenhum exercício com {glúteos} como foco nos seus treinos. Para crescer isso, adicione um em Meus treinos (ex.: Elevação pélvica)."

- [ ] **Step 1: Write the failing tests:**
  - `weeklySetsPerGroup counts secondary groups at half`: W1 has ex `['peito','triceps']` × 4 sets, W2 has ex `['costas','biceps']` × 3 sets, d=3 → peito 10.5, triceps 5.25, costas 7.875, biceps 3.9375 (`toBeCloseTo`).
  - `no goal target is above 20`.
  - `gluteo_posterior on the seed workouts reports glúteos as missing focus` → `[{ group: 'gluteos', example: 'Elevação pélvica' }]`.
  - `the bracos goal proposes moving sets to bíceps/tríceps exercises` (on the seed: changes have positive deltas only on exercises whose `groups[0]` is biceps or triceps).
  - UI: `choosing Glúteo e posterior shows the proposal and the missing-focus notice under the selector`.
  - Update the existing suggestion tests whose numbers change with weekly targets: recompute and assert the new expected moves (ledger a ruling per changed expectation).
- [ ] **Step 2: Run** `npx vitest run tests/domain/suggestions.test.ts tests/domain/volume.test.ts tests/ui/Suggestions.test.tsx`. Expected: FAIL.
- [ ] **Step 3: Implement.** `refreshSuggestion` passes `trainDaysInRow(profile)`.
- [ ] **Step 4: Run** `npm test && npm run typecheck && npm run build`. Expected: pass.
- [ ] **Step 5: Browser check** at 375×812: six workout cards, 40-character workout name, goal chips wrap without overflow.
- [ ] **Step 6: Publish** as in Task 4 Step 6. Commit message `domain: weekly sets, six shape goals`.

---

## Delivery 3 — Explicações e análise

### Task 9: Analysis rules (pure)

**Files:**
- Create: `src/domain/analysis.ts`
- Test: `tests/domain/analysis.test.ts`

**Interfaces:**
- Consumes: `weeklySetsPerGroup` (Task 8), `workoutMinutes` (Task 4), `trainingDaysPerWeek` (Task 6).
- Produces:
  - `export type Verdict = 'leve' | 'adequado' | 'pesado'`.
  - `export const VERDICT_GROUPS: MuscleGroup[]` = peito, costas, ombro_lateral, ombro_posterior, biceps, triceps, quadriceps, posteriores, gluteos, panturrilha.
  - `export function verdict(weeklySets: number): Verdict`: `< 10` leve, `> 20` pesado, else adequado.
  - `export interface BalanceWarning { weak: MuscleGroup; strong: MuscleGroup; pct: number }`.
  - `export function balance(weekly: Record<MuscleGroup, number>): BalanceWarning[]`: pairs peito×costas and quadriceps×posteriores. Warns when the smaller side is `< 70%` of the larger; `pct` is rounded.
  - `export type Trend = 'subindo' | 'parado'`.
  - `export function loadTrends(workouts: WorkoutTemplate[], sessions: Session[]): { exerciseId: string; name: string; trend: Trend }[]`. Only exercises with ≥ 3 finished sessions count. The best set of a session is the highest weight, with ties broken by more reps (reps only for bodyweight; seconds for timed). An exercise is `parado` when, in its last 3 sessions, neither later session's best beats the first one's best.
  - `export function doneWeeklySets(sessions: Session[], workouts: WorkoutTemplate[], today: string): Record<MuscleGroup, number>`: logged sets in `[today-6, today]`, primary 1, secondary 0.5.
  - `export function analysisSummary(input: { weekly: Record<MuscleGroup, number>; minutes: { letter: string; minutes: number }[]; stalled: number; cutActive: boolean }): string[]`: at most 3 items, in this priority:
    1. the most extreme leve/pesado group, e.g. "Panturrilha leve (6/semana)";
    2. the longest workout over 75 min, e.g. "Treino A longo (~82 min)";
    3. `"{n} exercícios parados"`, only when not `cutActive`.

- [ ] **Step 1: Write the failing tests** with those exact boundaries:
  - verdict: 9.99 → leve, 10 → adequado, 20 → adequado, 20.01 → pesado.
  - balance: peito 20 / costas 12 → `[{ weak: 'costas', strong: 'peito', pct: 60 }]`; quad 10 / post 8 → none.
  - loadTrends: bests 40×8, 40×8, 40×8 → parado; 40×8, 40×9, 40×9 → subindo; 2 sessions → absent.
  - doneWeeklySets: a set 8 days ago is ignored.
  - analysisSummary: the order and the 3-item cap; stalled hidden when `cutActive`.
- [ ] **Step 2: Run** `npx vitest run tests/domain/analysis.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** the same command. Expected: PASS.
- [ ] **Step 5: Commit** `domain: training analysis`.

### Task 10: Analysis proposals (pure)

**Files:**
- Modify: `src/domain/suggestions.ts`
- Test: `tests/domain/analysisProposal.test.ts`

**Interfaces:**
- Consumes: `verdict`, `VERDICT_GROUPS`, `balance` (Task 9); `weeklySetsPerGroup` (Task 8).
- Produces:
  - `export type AdjustFocus = { kind: 'leve' | 'pesado'; group: MuscleGroup } | { kind: 'balance'; weak: MuscleGroup; strong: MuscleGroup }`.
  - `export function proposeAdjustment(workouts: WorkoutTemplate[], focus: AdjustFocus, daysInRow: number, now: string): { suggestion: Suggestion | null; reason?: string }`.
    - leve: the group receives until 10/week.
    - pesado: the group donates until 20/week, and the sets go to the `VERDICT_GROUPS` with the lowest weekly sets that are below 20.
    - balance: weak receives until ≥ 70% of strong, and strong donates first.
    - Same limits as `proposeSuggestion` (extract the shared mover as `redistribute(workouts, need, preferredDonors, why, now)`).
    - When nothing can move, `reason` explains why (missing focus → the same sentence as Task 8; limits → "Os exercícios já estão no limite de 2 a 5 séries.").

- [ ] **Step 1: Write the failing tests:**
  - `leve panturrilha on seed proposes +sets on a panturrilha exercise`.
  - `pesado group gives sets away to the lightest group`: a fixture where peito is 24/week → peito delta < 0, and the receiver is the lowest group.
  - `balance moves from strong to weak`.
  - `gluteos leve on seed returns no suggestion and the missing-focus reason`.
  - `proposeSuggestion results are unchanged by the refactor`: the existing suggestion tests are still green.
- [ ] **Step 2: Run** `npx vitest run tests/domain/analysisProposal.test.ts tests/domain/suggestions.test.ts`. Expected: FAIL on the new tests.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** the same command. Expected: PASS.
- [ ] **Step 5: Commit** `domain: analysis proposals`.

### Task 11: Análise tab

**Files:**
- Create: `src/ui/screens/Analysis.tsx`
- Modify: `src/ui/screens/History.tsx` (becomes a section inside Análise), `src/ui/App.tsx`
- Test: `tests/ui/Analysis.test.tsx`

**Interfaces:**
- Consumes: Tasks 8–10; `SuggestionCard`.
- Produces:
  - Sections in order: resumo ("O que merece atenção"), "Séries por semana", "Duração dos treinos", "Equilíbrio", "Evolução das cargas", "Histórico".
  - Each muscle row has the label, `{planned}/semana · feito {done}`, a bar, and a verdict pill. Leve/pesado rows and balance warnings have a button `Sugerir ajuste {músculo}`.
  - A fixed note: "Referências gerais para ganho de músculo; na secagem, ficar dentro da faixa já preserva o músculo."
  - Ombro frontal, lombar and abdômen show "recebe trabalho indireto" instead of a verdict.

- [ ] **Step 1: Write the failing tests** (seed workouts, d=3):
  - `shows weekly sets with verdicts`: the row "Panturrilha" contains its value from `weeklySetsPerGroup` formatted with 1 decimal and the pill "leve" or "adequado" per `verdict`.
  - `Sugerir ajuste creates the pending suggestion inline and on Treino`: click `Sugerir ajuste panturrilha` → a SuggestionCard shows under the row; the Treino tab shows the same card; Aplicar on Análise → toast "✓ Ajuste aplicado".
  - `an existing pending suggestion is shown instead of a new one`.
  - `ignores the 4-week snooze when the user asks`: a rejected identical suggestion 3 days ago → the button still creates it.
  - `no-move reason is shown`: glúteos leve → the missing-focus sentence.
  - `history still lists sessions with Apagar`: the existing history assertions moved here.
- [ ] **Step 2: Run** `npx vitest run tests/ui/Analysis.test.tsx`. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `npm test && npm run typecheck`. Expected: pass.
- [ ] **Step 5: Commit** `ui: análise tab`.

### Task 12: Treino tab with sequence and calories

**Files:**
- Modify: `src/ui/screens/Today.tsx`, `src/domain/cut.ts`
- Test: `tests/ui/TodayPanels.test.tsx`, `tests/domain/cut.test.ts`

**Interfaces:**
- Produces:
  - `export function maintenanceKcal(i: CutInputs): number`: `Math.round(initialCutPlan(i).baseSpendExCardio)`.
  - Treino tab panels:
    - "Sequência · {d} dias seguidos, 1 de folga": the next 4 days, from `planTrainingDays` and the list order. The done workout today shows "✓", today is highlighted, and rest days show "folga".
    - "Comer hoje": with a cut, `profile.intakeTargetKcal` + "kcal · secagem"; without, `~{maintenanceKcal}` + "kcal para manter o peso".
    - "Cardio semana": `{done km} de {target km} km` + a bar, from `cardioForToday`.
    - "Último treino": `sessionLabel`, the date, the duration, the tonnage and the kcal range.

- [ ] **Step 1: Write the failing tests:**
  - `maintenanceKcal for the v1 example (88 kg, 30 y, 175 cm, M, no history) = round(1828.75 × 1.2 + default lifting)`: compute the expected value inside the test from `bmrMifflin` and `avgLiftingKcalPerDay`.
  - `cut active shows the frozen intake`: intakeTargetKcal 2100 → "2.100".
  - `no cut shows maintenance`.
  - `sequence with A done today and d=3`: "A ✓", then the next letters and "folga" in the right places.
  - `cardio panel shows done/target km`.
- [ ] **Step 2: Run** `npx vitest run tests/ui/TodayPanels.test.tsx tests/domain/cut.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `npm test && npm run typecheck`. Expected: pass.
- [ ] **Step 5: Commit** `ui: sequence and calories on Treino`.

### Task 13: Secagem explained

**Files:**
- Modify: `src/ui/screens/Cut.tsx`
- Test: `tests/ui/CutExplained.test.tsx`

**Interfaces:**
- Produces:
  - Before the cut: three steps (titles "Você come um número fixo por dia", "O cardio tem meta semanal", "Toda semana, um check-in") and the input `Peso meta (kg)`.
  - A live preview list, `role="list"` named "Prévia da secagem", with "Comer por dia", "Cardio por semana", "Ritmo" and "Chegada prevista", recomputed on every input from `initialCutPlan` with the typed goal.
  - The button "Começar secagem".
  - After the start: a `<details>` "Como funciona" with the same three steps.
  - The check-in card text: "Média de kcal por dia (opcional): no FatSecret, abra o Diário → Relatórios e copie a média da semana."

- [ ] **Step 1: Write the failing tests:**
  - `the preview updates as you type`: type 80 → "Comer por dia" shows the formatted `initialCutPlan(...).intakeTargetKcal` and "Chegada prevista" shows a month and year.
  - `empty goal shows no preview and the button is disabled`.
  - `Como funciona is available after starting`.
- [ ] **Step 2: Run** `npx vitest run tests/ui/CutExplained.test.tsx`. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `npm test && npm run typecheck`. Expected: pass.
- [ ] **Step 5: Commit** `ui: secagem explained`.

### Task 14: "O que suas medidas dizem", publish Delivery 3

**Files:**
- Modify: `src/ui/screens/Body.tsx`, `src/ui/suggest.ts`
- Test: `tests/ui/BodyReadings.test.tsx`

**Interfaces:**
- Consumes: `bodyReadings` (v1), `refreshSuggestion` (now returns the suggestion it created, or the pending one), `SuggestionCard`.
- Produces: a card "O que suas medidas dizem", always shown on Corpo when there are measurements.
  - With one measurement: "Primeira medida salva. A comparação começa na próxima, daqui a ~1 mês."
  - With two or more: one line per `BodyReading.text`, or "Sem mudanças que peçam ajuste." when there are none.
  - The pending suggestion appears inside the card.

- [ ] **Step 1: Write the failing tests:**
  - `first measurement message`.
  - `cut active, shoulder held, waist falling → both sentences`.
  - `v stalled outside the cut → the reading and a SuggestionCard with Aplicar inside the card`; Aplicar → toast, and the Treino tab shows no pending card.
- [ ] **Step 2: Run** `npx vitest run tests/ui/BodyReadings.test.tsx`. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `npm test && npm run typecheck && npm run build`. Expected: pass.
- [ ] **Step 5: Browser check** at 375×812:
  - Análise with the seed workouts.
  - Secagem preview typing 80.
  - Corpo after two measurements.
  - Treino panels.
  - Expected: no overflow, text readable.
- [ ] **Step 6: Publish** as in Task 4 Step 6. Commit message `ui: measurement read-outs`.

## Verificação final

- Run: `npm test && npm run typecheck && npm run build`. Expected: all tests pass, typecheck clean, build OK.
- Browser check of the published URL https://agrosyntese.github.io/treino-app/ at 375×812: the app loads, the tabs are Treino / Secagem / Corpo / Análise / Ajustes, and starting workout A shows the focused set.
