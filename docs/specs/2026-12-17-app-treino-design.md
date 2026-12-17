# App de Treino Pessoal — Design

Data: 2026-12-17 · Status: aprovado pelo usuário em 2026-12-17

## 1. Intenção e porquê

Hoje o treino vive numa planilha fixa (`TREINO 2026.xlsx`): 3 treinos (A Push, B Pull, C Legs) com cardio, que precisa ser reajustada na mão. O objetivo é um app **só do usuário**, usado **no celular durante o treino**, que:

- registra o que foi feito de verdade (carga e repetições por série);
- faz o treino **evoluir sozinho** (progressão de carga) e sugere mudanças de ênfase conforme o objetivo de shape e as medidas;
- coloca o treino **em função de uma meta de calorias para secar**: a meta semanal de gasto manda no cardio, e o app calcula taxa basal, meta de comida e previsão de chegada ao peso meta, corrigindo tudo pelo resultado real da balança.

Um amigo publicou uma versão visual da planilha (otavio-agt.github.io/treino). Aquele projeto é dele. Este app é novo, do zero, e pode aproveitar ideias (cronômetro de descanso, marcar série, link de vídeo), mas não o código.

## 2. Objetivos

1. **Treino do dia sem pensar:** o app sabe se hoje é A, B, C ou descanso e já abre no treino certo.
2. **Registro em 1 toque por série:** peso e repetições vêm preenchidos com a sugestão do dia; o usuário só confirma ou corrige.
3. **Progressão automática de carga** (dupla progressão).
4. **Sugestões estruturais com motivo** (foco no V, foco em perna, grupo atrasado), aplicadas só se o usuário aceitar.
5. **Secagem guiada por calorias:** TMB, gasto diário, meta de ingestão, meta semanal de gasto que ajusta os km de cardio, previsão de data, recalibração semanal pelo peso real.
6. **Acompanhamento corporal:** pesagem semanal, medidas com fita mensais, proporção ombro/cintura, gráficos.
7. **Volume/trabalho visível:** tonelagem por exercício, sessão, semana e grupo muscular.

## 3. Não-objetivos

- Vários usuários, login, servidor ou sincronização na nuvem.
- Registro de alimentação dentro do app (isso fica no FatSecret; aqui entra só a média semanal de kcal ingeridas).
- Gerar um programa de treino do zero. O app **ajusta** o treino A/B/C existente.
- App nativo de loja, integração com Google Fit/Apple Saúde/relógio.
- Ilustrações próprias de cada exercício (o link de vídeo basta).

## 4. Anti-objetivos (falha mesmo se "funcionar")

- Registrar uma série exigir mais que ~1 toque no caso normal, ou o app travar/depender de internet na academia.
- Perder dados sem aviso.
- Mudar a estrutura do treino (séries, exercícios, ênfase) sem o usuário ver e aceitar.
- Aumentar volume de musculação para "queimar mais calorias" durante a secagem.
- Apresentar estimativas de calorias como se fossem exatas.
- Propor déficit agressivo: meta de ingestão nunca abaixo da TMB; ritmo de perda limitado a 0,5–1% do peso por semana.

## 5. Restrições

- Uso principal: celular **Android** (Chrome), na academia, possivelmente sem sinal → precisa funcionar **offline**.
- **Sem servidor = sem notificação agendada.** Lembretes (pesagem semanal, medidas mensais, backup) aparecem **ao abrir o app** *(decisão do Claude)*.
- **Cronômetro de descanso:** durante a sessão o app **mantém a tela acesa** (Wake Lock), e ao fim do descanso **apita e vibra** *(decisão do Claude; evita depender de alarme com tela bloqueada, que não é confiável num app web)*.
- Um único usuário, homem (fórmulas e textos assumem isso; sexo fica no perfil mesmo assim).
- Idioma pt-BR, unidades kg, cm, km, kcal.
- Custo zero de hospedagem.

## 6. Abordagens consideradas

| Abordagem | Prós | Contras |
|---|---|---|
| **1. App web instalável (PWA), dados no celular + backup** ✅ escolhida | Grátis, offline, rápido de usar e construir; sem login | Dados podem se perder se o navegador for limpo/celular trocado → mitigado com backup |
| 2. PWA + banco na nuvem (ex.: Supabase) | Nunca perde dado; dá para ver no computador | Login, mais peças, sincronização offline complexa |
| 3. PWA gravando numa planilha Google | Dados continuam em formato planilha | Depende de internet a cada série; lento; login Google |
| (descartada) App nativo de loja | — | Conta de desenvolvedor, revisão de loja, muito mais lento; sem ganho para um usuário |

**Escolha do usuário: 1.** Motivo: só ele usa, o momento crítico é a academia (sinal ruim), e o backup cobre o risco. Evolução futura para 2 fica possível sem refazer o app.

## 7. O que foi decidido

### 7.1 Perfil
Sexo, idade, altura (uma vez), peso (atualizado pela pesagem semanal), peso meta, objetivo de shape (ver 7.5), incrementos de carga disponíveis na academia (editáveis).

### 7.2 Rotação do treino
Sequência A → B → C → A… Regra da planilha: **3 dias de treino seguidos, 1 de descanso, e volta de onde parou**. O app sugere o treino do dia como o próximo da sequência após o último concluído; depois de 3 dias seguidos treinados sugere descanso. Se o usuário faltar um dia, não pula treino: retoma do próximo da sequência. O usuário pode sempre escolher outro treino manualmente.

### 7.3 Tela de treino e registro
- Dados iniciais: exercícios da planilha (séries, faixa de reps, técnica, protocolo, bi-sets, cardio), editáveis no app (editar, trocar exercício, adicionar/remover).
- Cada série mostra **peso e reps pré-preenchidos com a sugestão do dia** e a referência da última vez. Um toque confirma, salva e inicia o descanso.
- Cronômetro de descanso: padrão 1:30, ±15s, pular. Em bi-set não há descanso entre os dois exercícios do par.
- Exercícios de peso corporal (paralelas, elevação de pernas, rodinha) registram reps; carga extra opcional. Prancha registra tempo.
- Cardio registra km (e tipo: corrida, caminhada rápida, caminhada inclinada) e opcionalmente o tempo.
- Cronômetro da sessão (duração total) — usado no cálculo de calorias.
- Link "Vídeo" abre busca no YouTube pelo nome do exercício.

### 7.4 Progressão de carga (automática)
Dupla progressão por exercício:
- Se **todas as séries de trabalho** atingiram o **topo da faixa** de reps com a mesma carga → próxima sessão sugere **+ incremento** (padrão: +2,5 kg compostos de tronco; +5 kg agachamento, terra, leg press; menor incremento disponível em isoladores).
- Se ficou **abaixo do mínimo da faixa em 2 sessões seguidas** → sugere manter ou reduzir ~5–10%.
- Senão → mantém a carga, meta é ganhar reps.
- A sugestão só aparece como valor pré-preenchido (com aviso "↑ +2,5 kg porque…"); o usuário confirma ao registrar.

### 7.5 Sugestões estruturais (com aprovação)
- Objetivos de shape: **V (ombro/costas)**, **foco em perna**, **equilibrado**.
- Entradas: medidas mensais, proporção ombro/cintura (meta padrão 1,6, editável), volume semanal por grupo muscular.
- Regra geral: **redistribui séries** entre grupos (tira de onde está sobrando, põe no foco) mantendo a duração da sessão próxima da atual; **durante a secagem não aumenta o volume total**.
- **Gatilhos** *(decisão do Claude)*:
  - **Sinal principal = séries semanais por grupo muscular** comparadas com a distribuição-alvo do objetivo escolhido (ex.: V → costas e deltoide lateral/posterior acima da média; perna → quadríceps/posteriores/panturrilha acima da média; equilibrado → distribuição uniforme). Trocar de objetivo gera uma proposta de redistribuição; desvio relevante do alvo por 2+ semanas também.
  - **Sinal secundário = medidas**, lidas de forma diferente conforme a fase:
    - **Fora da secagem:** proporção ombro/cintura parada ou caindo em 2 check-ins → reforça o volume do V; braço/coxa/panturrilha estagnados por 2 check-ins enquanto os outros crescem → "grupo atrasado".
    - **Durante a secagem:** quase todas as medidas caem e a proporção ombro/cintura sobe só porque a cintura diminui, então **os gatilhos por medida ficam desligados**. O app apenas mostra se o **contorno do ombro está se mantendo**, como sinal de que o músculo está sendo preservado, e se a cintura está caindo.
- Exemplo (fora da secagem): proporção do V parada/caindo em 2 check-ins → "+3 séries de costas/deltoide lateral, −3 de X".
- Cada sugestão mostra o motivo; aplicar/recusar; o histórico de mudanças fica registrado.

### 7.6 Calorias e secagem
- **TMB (Mifflin-St Jeor, homem):** 10×peso + 6,25×altura(cm) − 5×idade + 5.
- **Gasto do dia:** TMB × 1,2 + gasto do treino do dia (sem contar o treino duas vezes).
- **Gasto do treino (estimativa, exibida como faixa):**
  - musculação: MET × peso × horas da sessão (MET padrão ~5);
  - corrida ≈ 1,0 kcal/kg/km; caminhada rápida ≈ 0,55 kcal/kg/km; caminhada inclinada um valor intermediário.
- **Plano de secagem:** peso atual → peso meta; 1 kg ≈ 7.700 kcal; o déficit total limitado para que a perda fique em 0,5–1% do peso/semana; mostra previsão de data.
- **O déficit tem duas partes** *(decisão do Claude, para que o cardio realmente acelere a secagem em vez de só liberar mais comida)*:
  - **Parte da comida:** meta de ingestão diária = (TMB × 1,2 + média diária do gasto da musculação) − déficit de comida (padrão 300–500 kcal/dia). O **cardio não entra** nessa conta. É **um número fixo por dia**, igual em dia de treino e de descanso, e **congelado para a semana**; só muda no check-in semanal. Nunca abaixo da TMB.
  - **Parte do cardio:** meta semanal de gasto **em kcal de cardio** (não km). O gasto da musculação não conta para essa meta. O app converte a meta em km conforme o tipo (caminhada precisa de ~2× os km da corrida) e distribui nas sessões restantes da semana. Valor inicial: os 21 km/semana atuais de corrida convertidos em kcal.
  - Déficit semanal total = déficit de comida × 7 + kcal de cardio.
- **Limites do cardio:** sobe no máximo ~10% por semana; **piso = 21 km/semana** (o hábito atual não é reduzido); **teto absoluto = 30 km/semana** (definido pelo usuário; o equivalente em kcal quando houver caminhada).
- **Check-in semanal:** peso (manhã, em jejum) + média diária de kcal ingeridas (copiada do FatSecret).
- **Recalibração:** usa a tendência do peso (média móvel), não a pesagem isolada. Com 2–3 semanas de dados, o gasto real ≈ ingestão média + (perda de peso × 7.700 ÷ dias), e esse valor substitui a fórmula na parte da comida. Se a perda está **lenta**: sobe a meta de cardio (passo de até 10%) até o teto; no teto, sugere reduzir a ingestão em 100–200 kcal (nunca abaixo da TMB). Se está **rápida demais**: primeiro sobe a ingestão em 100–200 kcal; o cardio só desce até o piso.

### 7.7 Medidas
- Check-in mensal (com lembrete): ombro (contorno, parte mais larga), peito, cintura (umbigo), braço, coxa, panturrilha.
- Derivados: proporção ombro/cintura; leitura conjunta de peso × cintura (peso subindo e cintura estável = bom sinal; os dois subindo = alerta).
- Gráficos por medida ao longo do tempo.

### 7.8 Volume
Tonelagem (peso × reps) por exercício, sessão, semana e grupo muscular; séries por grupo por semana. Visível no resumo da sessão e no histórico.

### 7.9 Dados e backup
- Tudo guardado no próprio celular, funcionando offline após a primeira abertura; app instalável na tela inicial.
- **Backup:** exportar um arquivo (para Drive/WhatsApp) e restaurar a partir dele. Lembrete de backup junto com o check-in semanal; aviso se o último backup for antigo.

### 7.10 Hospedagem
Hospedagem estática gratuita (GitHub Pages ou equivalente).

## 8. Deixado para quem for construir

- Tecnologia exata do front-end, estrutura de arquivos, armazenamento local (IndexedDB etc.), service worker.
- Layout e visual das telas (rascunhos de texto nesta conversa servem de direção, não de especificação).
- Definição da semana (seg–dom é o padrão razoável).
- Como registrar rest-pause e dropset (ex.: campos de "mini-série" / "drops" na última série).
- Mapeamento de cada exercício para grupo muscular e incremento padrão.
- Formato do arquivo de backup.
- Testes das regras de cálculo (TMB, progressão, recalibração, distribuição de cardio).
