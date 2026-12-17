# App de treino — versão 2: visual novo, treinos flexíveis e análise — Design

Data: 2026-12-17 · Status: pronto para aprovação do usuário (revisado por um leitor independente)
Parte de: `docs/specs/2026-12-17-app-treino-design.md` (v1, publicada em https://agrosyntese.github.io/treino-app/). Tudo da v1 continua valendo, exceto o que este documento muda.
Rascunhos aprovados do visual: `.superpowers/brainstorm/rascunhos-v1.html` (5 telas, aprovado em 2026-12-17).

## 1. Intenção e porquê

O usuário começou a usar a v1 no Android e achou o visual feio e pouco intuitivo:
- salvar não dá retorno claro;
- a linha da série tem botões − e + demais, lado a lado;
- os treinos estão presos a A, B e C;
- a Secagem e as calorias não se explicam dentro do app;
- não há nenhuma avaliação do treino ("está leve? pesado? dá para melhorar?");
- ele não sabe o que o app faz com as medidas depois que ele salva.

A v2 deixa o app **claro e agradável de usar na academia**, **flexível** no número de treinos e de dias seguidos, e **explicativo**: toda conta e toda sugestão aparece onde o usuário está e diz o porquê.

## 2. Objetivos

1. **Série em foco:** só a série da vez fica grande, com − e + largos para peso e repetições. As feitas viram linha curta; as próximas ficam apagadas.
2. **Retorno ao salvar:** toda ação de salvar mostra um aviso claro.
3. **Treinos de A até F**, criados, renomeados, apagados e reordenados pelo usuário. A sequência segue a ordem da lista.
4. **Dias seguidos configuráveis** antes de 1 dia de folga.
5. **Seis objetivos de shape:** V, Perna, Equilibrado, Peitoral, Braços, Glúteo e posterior.
6. **"O que suas medidas dizem":** leitura das medidas logo depois de salvar, com o ajuste proposto ali mesmo.
7. **Análise do treino** pela quantidade de trabalho: séries por semana de cada músculo contra uma faixa de referência, duração estimada, equilíbrio entre músculos opostos e evolução das cargas.
8. **Secagem explicada** antes de começar, com os números do usuário.
9. **Calorias na tela Hoje.**

## 3. Não-objetivos

- Medir esforço por série (repetições na reserva, perto da falha). O usuário decidiu: a análise é só pela quantidade de trabalho.
- Montar treinos do zero pelo objetivo. O app parte dos treinos do usuário e sugere redistribuir séries.
- Tema claro, nuvem, login, conta.
- Biblioteca de componentes pronta (Ionic e similares). O usuário escolheu visual próprio.

## 4. Anti-objetivos (falha mesmo se "funcionar")

- Registrar uma série exigir mais que 1 toque no caso normal (valores sugeridos corretos → só "Concluir série").
- Perder ou corromper dados da v1 ao atualizar. Os dados atuais (treinos A/B/C, sessões, check-ins, medidas, backup v1) continuam funcionando.
- Mudar a estrutura do treino sem o usuário ver e aceitar (vale da v1).
- Apresentar as faixas da análise como medida do corpo do usuário. São referências gerais e o app diz isso.
- Salvar algo sem aviso, ou falhar ao salvar sem aviso.

## 5. Restrições

- Mesmo app e mesma tecnologia da v1 (Vite, Preact, TypeScript, IndexedDB). Offline, instalável, dados só no celular.
- Android, tela de 360 px de largura como referência; nada pode estourar nessa largura (ex.: "102,5" cabe no campo de peso dentro de um bi-set).
- Textos em pt-BR. Números com vírgula decimal.
- Publicação contínua: cada entrega vai para o GitHub Pages quando estiver pronta.
- Backups da v1 (version 1) continuam importáveis. O backup novo leva version 2.

## 6. Abordagens consideradas

| Abordagem | Ganho | Custo | Decisão |
|---|---|---|---|
| 1. Visual próprio no mesmo app (rascunhos aprovados antes) | Leve, offline, controle total; reaproveita cálculos, testes e dados | Resultado depende do desenho; mitigado pelos rascunhos | **Escolhida pelo usuário** |
| 2. Kit pronto estilo Android (Ionic) | Peças prontas | App mais pesado, troca a base da interface, risco de compatibilidade, preso ao estilo do kit | Descartada |
| 3. Refazer do zero | — | Joga fora cálculos, progressão e backup que funcionam | Descartada |

Ordem de entrega escolhida pelo usuário: **1 visual → 2 treinos → 3 explicações e análise**, publicando cada uma ao ficar pronta.

## 7. O que muda, por entrega

### Entrega 1 — Visual novo

**7.1 Linguagem visual** (rascunhos aprovados)
- Fundo escuro, cartões sem borda e com cantos de 18 px, mais espaço, números grandes.
- Uma cor de destaque (laranja, como hoje); verde para "feito/salvo"; roxo só para bi-set.
- Abas com ícone e texto: **Treino** (antes "Hoje"), **Secagem**, **Corpo**, **Análise** (antes "Histórico"; na entrega 1 ela só mostra o histórico de hoje, com o visual novo), **Ajustes**.
- Peças reutilizáveis: cartão, botão (principal, secundário, verde), seletor − valor +, aviso (toast), barra de progresso, etiqueta.

**7.2 Treino: série em foco**
- Topo fixo: nome do treino, "N de M séries", barra de progresso, relógio.
- Cada exercício é um cartão: número ("02 de 09"), nome, alvo (3 × 8–10), técnica, dica de carga, links **Trocar** e **Vídeo**.
- **Série em foco** = a primeira série não feita, na ordem do treino. Em bi-set a ordem alterna: 1ª do exercício 1, 1ª do exercício 2, 2ª do 1, 2ª do 2… As séries que sobram do exercício mais longo vêm no fim.
- A série em foco mostra **Peso** (− valor kg +) em cima e **Repetições** (− valor +) embaixo, com botões de 56 px, e um botão verde largo:
  - "Concluir série" no caso normal;
  - "Concluir e ir para ‹nome›" no 1º exercício do bi-set;
  - "Concluir e descansar" no 2º.
- Tocar no número abre o teclado numérico para digitar.
- O − e o + do peso andam o incremento do exercício (1 se o incremento for 0); o das repetições anda 1; em exercício de tempo (prancha), os segundos andam de 5 em 5. Nada fica abaixo de 0. Peso corporal mostra "+kg".
- Série feita = linha "1 · 42,5 kg × 10 ✓". Tocar nela a devolve ao foco para corrigir.
- Séries seguintes = linha apagada com o valor previsto. Tocar numa delas a coloca em foco (para pular a ordem).
- Depois de concluir, a tela rola até a nova série em foco.
- Descanso: barra laranja acima das abas, com −15, +15 e Pular (como hoje), apito e vibração no fim.
- Bi-set: bloco roxo com "BI-SET · Alterne 1 série de cada, sem descanso. Descanse depois do par.", etiquetas "1º do par" / "2º do par" e "⇅ sem descanso" entre os cartões.
- Cardio, extras (rest-pause/drop), Trocar exercício, Cancelar treino e Finalizar treino continuam, com o visual novo.

**7.3 Aviso ao salvar**
- Todo salvar mostra no topo um aviso verde "✓ ‹o que foi salvo›" por cerca de 2,5 s: perfil, medidas, check-in, treino, dias seguidos, objetivo, backup restaurado, sugestão aplicada.
- Uma falha mostra um aviso vermelho com o motivo e fica até ser tocado.
- O botão que salvou fica verde com "✓ Salvo" por um instante.

**7.4 Tela Treino (antes "Hoje") — parte visual**
- Data no topo.
- Cartão grande com o treino do dia: letra, nome, número de exercícios e de séries, duração estimada e "Começar treino".
- "Continuar treino" quando houver treino aberto.
- Escolher outro treino, sugestão de dia de folga e cartão de sugestão de ajuste continuam, com o visual novo.

### Entrega 2 — Treinos flexíveis

**7.5 Meus treinos (Ajustes)**
- Lista de cartões: letra, nome, número de exercícios e de séries. Tocar abre o editor daquele treino.
- **A letra segue a posição na lista** (1º = A, 2º = B…) *(decisão do Claude)*. Por baixo, cada treino tem um código interno fixo que nunca muda (ver 9). Reordenar troca as letras exibidas, nunca o código.
- "+ Novo treino" cria um treino no fim da lista (no máximo 6, então letras de A até F), com nome "Novo treino" e sem exercícios.
- Cada treino pode ser renomeado, reordenado (↑ ↓) e apagado.
- Apagar pede confirmação e exige que sobre pelo menos 1 treino.
- As sessões antigas de um treino apagado continuam no histórico com a letra e o nome que tinham quando foram feitas.
- A **sequência** segue a ordem da lista: o próximo treino é o seguinte ao último concluído, achado pelo código interno. Se o último concluído foi apagado, a sequência recomeça do primeiro da lista. Uma sugestão pendente que aponte para um treino apagado é descartada.
- Um treino sem exercícios não pode ser iniciado (o app pede para adicionar exercícios).
- O editor de exercícios atual vira a tela de um treino, com o visual novo: nome do treino, exercícios com séries, repetições, incremento, descanso, grupo e técnica, trocar, ↑ ↓, remover, "+ Adicionar exercício" e marcar bi-set com o próximo.

**7.6 Dias seguidos**
- Em Ajustes: "Dias seguidos antes de 1 dia de folga", com − e +, de 1 a 7. O padrão é 3, a regra de hoje. **7 significa treinar todos os dias** *(decisão do Claude)*: o app nunca sugere folga e conta 7 dias de treino por semana.
- Dias de treino por semana = 7 × D/(D+1) para D de 1 a 6, e 7 para D = 7.
- Afeta:
  - a sugestão de folga;
  - a divisão do cardio pelos treinos da semana;
  - o gasto médio da musculação na conta da secagem: dias de treino por semana ÷ 7, no lugar do 0,75 fixo;
  - a análise de séries por semana.

**7.7 Objetivos de shape**
- Seis opções em botões: **V (ombro/costas)**, **Perna**, **Equilibrado**, **Peitoral**, **Braços**, **Glúteo e posterior**.
- Os alvos de cada objetivo passam a ser **séries por semana** por músculo, na mesma conta da análise (8.1). Valores iniciais *(decisão do Claude)*:
  - os três antigos convertidos para semana pela configuração de hoje (3 treinos, 3 dias seguidos), para não mudar o comportamento atual;
  - Peitoral: peito no topo da faixa;
  - Braços: bíceps e tríceps no topo;
  - Glúteo e posterior: glúteos e posteriores no topo.

  - **Nenhum alvo passa de 20 séries por semana** *(decisão do Claude)*, o teto da faixa "adequado" da análise. Assim, aceitar a sugestão do objetivo nunca deixa um músculo "pesado".

  O construtor afina os números, seguindo esse padrão. Como a v2 passa a contar os grupos secundários (8.1), os objetivos antigos podem disparar um pouco diferente da v1; isso é aceito.
- **Músculo sem exercício principal** *(decisão do Claude)*: se o objetivo pede mais de um músculo que não é o grupo principal de nenhum exercício (ex.: glúteo nos treinos atuais), o app não inventa exercício (ver Não-objetivos). Em vez disso, mostra junto da proposta: "Nenhum exercício com ‹músculo› como foco nos seus treinos. Para crescer isso, adicione um em Meus treinos (ex.: ‹exemplo›)." O exemplo vem de uma lista curta e fixa por músculo.
- Trocar de objetivo continua gerando a proposta de redistribuição, agora mostrada logo abaixo do seletor, com Aplicar e Agora não.

### Entrega 3 — Explicações e análise

**7.8 Tela Treino com calorias e sequência**
- **Sequência:** os próximos dias pela regra dos dias seguidos (ex.: A ✓ · B hoje · C · folga), com a regra escrita acima.
- **Comer hoje:**
  - Com secagem ativa, a meta congelada da semana.
  - Sem secagem, "~X kcal para manter o peso". X é a base da v1: TMB × 1,2 + média da musculação.
- **Cardio da semana:** km feitos de km da meta, com barra.
- **Último treino:** data, duração, volume em kg e faixa de kcal.

**7.9 Secagem explicada**
- Antes de começar:
  - os 3 passos (comer um número fixo por dia; cardio com meta semanal; check-in semanal que ajusta sozinho);
  - o campo de peso meta;
  - uma prévia que muda enquanto ele digita: comer por dia, cardio por semana, ritmo e chegada prevista;
  - o botão "Começar secagem".
- Depois de começar: o painel da v1 com o visual novo e um "Como funciona" que abre e fecha com os mesmos 3 passos.
- O cartão de check-in explica onde achar a média do FatSecret e que o campo é opcional.

**7.10 "O que suas medidas dizem" (Corpo)**
- Logo depois de salvar medidas, aparece na própria tela Corpo um quadro com as leituras da v1 em frases simples. Exemplos: ombro se mantendo, cintura caindo, proporção do V parada, braço/coxa/panturrilha sem crescer.
- Com uma só medida: "Primeira medida salva. A comparação começa na próxima, daqui a ~1 mês."
- Se as leituras gerarem uma proposta de ajuste, ela aparece no próprio quadro, com Aplicar e Agora não. É a mesma sugestão que aparece na tela Treino; aceitar ou recusar num lugar vale para os dois.
- O quadro mostra a leitura mais recente sempre que o usuário abre Corpo.

**7.11 Aba Análise** (histórico + análise)
- **Histórico:** a lista de treinos da v1 (data, treino, duração, volume, kcal, Apagar) e a tonelagem por semana.
- **Séries por semana de cada músculo:** ver 8.1. Cada músculo ganha uma barra e um veredito:
  - **leve:** menos de 10;
  - **adequado:** de 10 a 20;
  - **pesado:** mais de 20.

  Tem uma nota fixa: "Referências gerais para ganho de músculo; na secagem, ficar dentro da faixa já preserva o músculo."
- **Planejado × feito:** mostra o planejado pelos treinos e o feito nos últimos 7 dias, pelas séries registradas.
- **Duração estimada de cada treino:** soma, para cada série, 45 s de execução (ou os segundos, em exercício de tempo) mais o descanso depois dela. Em bi-set não há descanso entre os dois exercícios. Acima de 75 min, o treino é marcado como "longo".
- **Equilíbrio:** peito × costas e quadríceps × posteriores, em séries por semana. Se um lado tiver menos de 70% do outro, o app avisa: "costas recebe 60% do trabalho de peito".
- **Evolução das cargas:** para cada exercício com 3 ou mais sessões, mostra se está **subindo** ou **parado**. Parado = 3 sessões seguidas sem aumentar peso nem repetições na melhor série. Para cada parado, o app sugere trocar a técnica, a faixa de repetições ou o exercício. Com secagem ativa, "parado" aparece como neutro ("manter a carga na secagem já é bom sinal").
- **Sugerir ajuste** *(decidido pelo usuário: a análise propõe, não só informa)*:
  - Onde houver músculo leve, músculo pesado ou desequilíbrio, aparece o botão "Sugerir ajuste".
  - Ele usa o mesmo mecanismo de redistribuição das sugestões por objetivo:
    - músculo leve recebe séries até chegar a 10 por semana;
    - músculo pesado cede séries até ficar em 20;
    - no desequilíbrio, o lado mais fraco recebe séries até ter pelo menos 70% do outro.
  - Valem os mesmos limites de hoje: no máximo 3 séries movidas por proposta, cada exercício entre 2 e 5 séries, e abdômen, lombar e glúteos nunca cedem.
  - A proposta aparece ali mesmo, com Aplicar e Agora não, e é a mesma sugestão pendente da tela Treino (só existe uma pendente por vez).
  - Se já houver uma pendente, o botão mostra essa em vez de criar outra.
  - Como foi o usuário que pediu, a pausa de 4 semanas após uma recusa não bloqueia esse botão.
  - Se não houver como mover séries dentro dos limites, o app diz o porquê (ex.: nenhum exercício com o músculo como foco; ver 7.7).
  - Exercício parado continua só como dica: trocar técnica ou exercício é decisão do usuário.
- **Resumo no topo:** de 1 a 3 frases com o que mais merece atenção, por exemplo "Panturrilha leve (6/semana)", "Treino A longo (~82 min)" e "3 exercícios parados".

## 8. Contas

**8.1 Séries por semana de um músculo**
- Por treino: cada exercício soma 1 por série ao seu grupo principal e 0,5 por série a cada grupo secundário *(decisão do Claude: prática comum; hoje o app conta só o principal)*.
- Frequência: com N treinos e D dias seguidos, cada treino acontece (dias de treino por semana, ver 7.6) / N vezes por semana.
- Séries por semana = soma, nos treinos, de (séries do músculo no treino × frequência do treino).
- Músculos com veredito: peito, costas, ombro lateral, ombro posterior, bíceps, tríceps, quadríceps, posteriores, glúteos, panturrilha. Ombro frontal, lombar e abdômen aparecem sem veredito, com a nota "recebe trabalho indireto".

**8.2 O que continua da v1:** TMB, meta de comida, cardio, recalibração, progressão de carga, sugestões estruturais, leituras de medidas. A única mudança nessas contas é trocar o 0,75 fixo e as 5,25 sessões por semana pela conta dos dias seguidos (7.6).

## 9. Dados

- Cada treino ganha um **código interno fixo** (texto). Os treinos da v1 mantêm 'A', 'B' e 'C' como código, então sessões, sugestões e backups antigos continuam apontando para o treino certo. Treinos novos recebem um código gerado.
- A **letra exibida** é calculada pela posição na lista e não é guardada como identidade.
- A lista de treinos guarda a ordem.
- A sessão guarda a letra e o nome do treino no momento em que foi feita, para o histórico de treinos apagados ou reordenados. Sessões antigas sem o nome usam o nome atual do treino ou "Treino ‹letra›".
- O perfil ganha `trainDaysInRow` (padrão 3). `ShapeGoal` ganha `peitoral`, `bracos` e `gluteo_posterior`.
- Ao abrir a v2 pela primeira vez, os dados da v1 são lidos sem perda: perfil sem os campos novos recebe os padrões, e os treinos A/B/C continuam como estão.
- Backup:
  - O backup novo leva version 2. O app importa version 1 e version 2.
  - A validação passa a exigir de 1 a 6 treinos com códigos únicos, em vez de exatamente A/B/C.

## 10. Deixado ao construtor

- Detalhes de espaçamento, ícones e animações, seguindo os rascunhos aprovados.
- A estrutura de componentes e de arquivos.
- O texto exato dos avisos e das frases da análise, no tom dos rascunhos: curto, direto, em pt-BR.
- Os números exatos dos alvos dos objetivos novos, seguindo o padrão de 7.7.
