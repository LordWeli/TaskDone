# GymWork — módulo de academia do TaskDone

> Design aprovado pelo dono (Wesley) em 2026-12-01. O mockup navegável (telas 7–13 e a paleta) está em https://claude.ai/artifact/Jj8gMopA47fewTDPuLL3K3. Este documento é a fonte da verdade do módulo; se algo aqui conflitar com o mockup, este documento vence. Interface em **inglês**, código/commits/comentários em inglês.

## 1. Objetivo

O TaskDone deixa de ser só um dashboard de tarefas e passa a ser um app pessoal de uso geral, organizado em **módulos**. O primeiro módulo novo é o **GymWork**: cadastrar treinos (divisões A, B, C, D...) e exercícios, executar o treino registrando carga e repetições **por série**, e acompanhar a **evolução de carga** ao longo do tempo, com sugestão de carga por IA.

Usuário: só o dono (uso pessoal), principalmente no iPhone, instalado como PWA, muitas vezes com a mão ocupada na academia.

## 2. Decisões do dono

| Tema            | Decisão                                                                                                                                 |
| --------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| Navegação       | Barra de abas fixa embaixo: **Tasks \| GymWork**. Módulos futuros entram como novas abas.                                               |
| Gamificação     | O treino **não** entra em XP, streak ou badges (o dono já treina de forma recorrente). Fica fora das regras de `features/gamification`. |
| Registro        | Por série: carga × reps de cada série.                                                                                                  |
| IA              | Gemini via **Firebase AI Logic** (camada gratuita, projeto no plano Spark, sem cartão). Sem assinatura paga de IA.                      |
| Histórico       | **Não** existe tela de histórico de treinos. As sessões ficam salvas apenas como base de dados da evolução.                             |
| Paleta e fonte  | Aplicadas ao app inteiro (Tasks também). Ver seção 9.                                                                                   |
| Troca de treino | Pode fazer qualquer treino no dia, independente do sugerido.                                                                            |
| Ordem           | Os exercícios podem ser feitos em qualquer ordem (disponibilidade de aparelho).                                                         |

## 3. Navegação e arquitetura

```
src/
  app/
    modules.ts          registro de módulos: { id, label, icon, route }
    ModuleNav.tsx       barra de abas inferior, lê o registro
    router.ts           rota por hash (#/, #/gym/...), sem biblioteca
  features/
    gym/
      model.ts          tipos + validações puras (Exercise, Workout, Session, SetLog)
      store.ts          interface GymStore (getSnapshot, subscribe, commit atômico)
      localStore.ts     implementação em localStorage (dev e testes)
      firestoreStore.ts implementação em Firestore (cache persistente)
      StoreProvider.tsx
      planning.ts       treino sugerido, prefill de séries, estado do exercício (puro)
      evolution.ts      métricas de evolução por exercício (puro)
      suggestion/
        local.ts        dupla progressão (puro)
        gemini.ts       chamada ao Firebase AI Logic
      screens/          HubScreen, EvolutionScreen, EvolutionDetailScreen,
                        WorkoutsScreen, ExerciseScreen, ExercisesScreen,
                        FocusScreen, ExercisePicker
  config/
    gym.ts              passos de carga, limites, prompt/objetivo da IA, nome do modelo
```

- O `GymStore` segue o padrão do `TaskStore` (UI otimista, mutações atômicas, notificação síncrona), mas é um store **separado**: o `TaskStore` continua acoplado às regras de XP e não é alterado.
- Rotas: `#/` (Tasks), `#/gym`, `#/gym/evolution`, `#/gym/evolution/:exerciseId`, `#/gym/workouts`, `#/gym/exercises`, `#/gym/exercises/:id`, `#/gym/session/:sessionId`. O botão voltar do celular e do navegador funciona porque a rota é o estado.
- Sem lógica de negócio nos componentes: telas renderizam estado de hooks; regras ficam em `planning.ts`, `evolution.ts` e `suggestion/`.
- Valores de regra (passo de carga, limites) só em `config/gym.ts`.

## 4. Telas

Referência visual: mockup, telas 7 a 13. Todas com alvos de toque ≥ 44 px e o checklist de acessibilidade do `CLAUDE.md`.

1. **Hub (tela inicial do GymWork).** Card "Workout today" com as letras dos treinos existentes (A, B, C, D...), o sugerido já selecionado. Tocar em outra letra troca o card (título, resumo, botão "Start Workout X"). Abaixo, três entradas: **Evolution**, **Workouts**, **Exercises**. Sem lista de sessões passadas.
2. **Evolution.** Filtro por treino (All, A, B...). Uma linha por exercício: nome, grupo muscular, mini gráfico, valor atual e ganho desde o início ("+7.5 kg"). Toque abre o detalhe.
3. **Evolution detail.** Gráfico de linha em SVG feito à mão (sem biblioteca), alternando **Top weight**, **Volume** e **Est. 1RM**. PR destacado. Tiles Start / Now / Gain. Para exercício por tempo, só a métrica de duração.
4. **Workouts.** Abas das divisões + botão "+" para criar a próxima letra. Edita nome, lista de exercícios com reordenação, "sets × reps" por exercício, remover da divisão, "Add exercise", "Delete workout" (com Undo, sem diálogo de confirmação).
5. **Edit exercise.** Nome, grupo muscular, "Rest between sets" (Off a 5 min, padrão 90 s), "Used in" (A, B, C, D), links de vídeo (rótulo + URL, adicionar/remover; **só YouTube**, decisão do dono em 2026-12-02; tocar no link toca o vídeo dentro do app), notas, "Archive exercise".
6. **Exercises (lista).** _Sem mockup._ Lista simples dos exercícios ativos, busca por nome, botão "Add exercise", mesmo estilo de cards do Workouts. Toque abre Edit exercise.
7. **Add exercise (dentro de Workouts).** _Sem mockup._ Folha inferior que lista os exercícios ativos fora da divisão atual, com opção "Create new exercise", que abre Edit exercise.
8. **Focus mode.** Um exercício por vez. **Timer de descanso** (decisão do dono, 2026-12-02): ao registrar uma série (não ao editar), começa a contagem regressiva com o descanso do exercício, fixa acima de "All exercises", com −15 / +15 / Skip; ao zerar vibra, toca um bipe curto e mostra "Rest over" por 10 s. Continua ao trocar de exercício ou recarregar (fim salvo no `localStorage`). Com o app em segundo plano não há aviso; o aviso vem ao voltar. Carga e reps em números grandes com botões − / +, botão **Log set N**, chips das séries já registradas (tocar edita ou remove), "Form video" (abre um painel com o player do YouTube embutido, `youtube-nocookie.com`, com "Open in YouTube" de reserva; links antigos que não são do YouTube abrem fora do app), botões "Suggest" e "Alternatives", painéis de sugestão, botão "All exercises".
9. **Exercise picker (folha inferior).** Todos os exercícios do treino com estado (feito, atual, aberto) e meta. Tocar em qualquer um leva a ele, em qualquer ordem. Rodapé: "Switch workout" e "Finish workout".

A aba **Tasks** mantém a tela atual, só recebendo a nova paleta e fonte pelos tokens. _Não há mockup dela na paleta nova_: durante a implementação ela deve ser conferida visualmente e ajustada sem mudar o fluxo (o campo de nova tarefa continua sendo o elemento principal).

## 5. Dados (Firestore, sob `users/{uid}/`)

**`exercises/{id}`**

- `name` (1–80), `muscleGroup` (≤ 40, pode ser vazio), `kind` (`'weight'` | `'time'`), `videoLinks` (lista ≤ 10 de `{label (≤ 60), url}`, url `http(s)://` ≤ 500), `notes` (≤ 500), `restSeconds` (inteiro 0–600, opcional nos docs antigos, padrão 90), `archived` (bool), `createdAt` (número).

**`workouts/{id}`**

- `name` (1–60), `letter` (1 letra A–Z, única por usuário), `order` (número), `items` (lista ≤ 30 de `{exerciseId, sets (1–10), target (1–999)}`; `target` é reps, ou segundos se o exercício for `time`), `createdAt`.

**`sessions/{id}`**

- `workoutId`, `workoutName` (cópia), `day` (`YYYY-MM-DD` local), `startedAt`, `finishedAt` (número | null), `entries` (lista ≤ 30 de `{exerciseId, exerciseName (cópia), kind, done (bool), sets (lista ≤ 20 de {weight (≥ 0, kg), reps (≥ 0)})}`).
- Para exercício `time`: `weight` = 0 e `reps` guarda **segundos**.
- Cópias de nome mantêm o gráfico coerente se o exercício for renomeado.

Regras (`firestore.rules`): só o dono lê e escreve `users/{uid}/**`; cada coleção ganha um validador com `hasOnly`/`hasAll`, tipos, limites acima e URLs `http(s)`. Tudo o mais continua negado. Teste das regras no emulador.

Escritas atômicas: finalizar sessão, reordenar itens e arquivar exercício são uma mutação só. Exercício nunca é apagado, só **arquivado** (some dos seletores, mas a evolução dele continua).

## 6. Regras de negócio (puras, com testes)

- **Treino sugerido.** A próxima letra, em ordem, depois do treino da última sessão **finalizada**; volta para a primeira ao fim da lista. Sem sessões: o primeiro treino.
- **Troca de treino.** No hub, qualquer letra pode ser escolhida antes de iniciar. Em sessão, "Switch workout" abre outra divisão: as séries já registradas **continuam contando** para a evolução (a sessão guarda as entradas dos exercícios feitos de qualquer treino).
- **Sessão.** Criada ao tocar em "Start". Existe no máximo uma aberta; reabrir o app retoma a aberta do dia. Uma sessão aberta de dia anterior é finalizada automaticamente (com `finishedAt` = última série registrada) ao abrir o hub.
- **Ordem livre.** Qualquer exercício pode ser aberto a qualquer momento pelo picker. A ordem do treino é só a ordem de exibição.
- **Prefill de série.** Carga/reps iniciais = mesma série da última sessão que teve o exercício; senão a série anterior desta sessão; senão 0. Passo de carga 2,5 kg, passo de tempo 5 s (em `config/gym.ts`).
- **Estado do exercício.** `done` liga sozinho quando as séries registradas atingem as séries da meta, e o dono pode ligar/desligar manualmente ("Mark done"). Registrar mais séries que a meta é permitido.
- **Finish workout.** Permitido com exercícios abertos. A sessão guarda só o que foi registrado. Sessão **sem nenhuma série** é descartada.
- **Evolução (por sessão e por exercício).** _Top weight_ = maior carga entre as séries com reps ≥ 1. _Volume_ = Σ carga × reps. _Est. 1RM_ = maior valor de `carga × (1 + reps / 30)` (Epley). Exercício `time`: maior duração. _PR_ = maior valor histórico da métrica selecionada. _Gain_ = valor atual − valor da primeira sessão com o exercício.
- Datas sempre via `lib/date.ts` (dia local).

## 7. IA (sugestão de carga)

- Acionada **somente** ao tocar em "Suggest" (por exercício). Nada é enviado automaticamente.
- Biblioteca: `firebase/ai` (Firebase AI Logic) com provedor Gemini Developer API, usando o app Firebase que já existe. A chave não fica no navegador. O nome do modelo fica em `config/gym.ts`; na implementação, usar um modelo da família Flash disponível na camada gratuita no momento.
- Entrada enviada: nome do exercício, tipo, meta (séries × reps) e as últimas ~6 sessões desse exercício (carga e reps por série), mais o objetivo fixo do dono (`config/gym.ts`: ganhar força, progressão tipo powerlifting). Nenhum dado pessoal além disso.
- Saída: JSON com schema fixo `{ weight, reps, reason }` (`reason` curto, em inglês).
- **Séries de hoje e sem histórico** (decisão do dono, 2026-12-02): as séries já registradas no treino em andamento também vão no prompt (pede a carga das séries restantes). Se o exercício não tem nenhuma série registrada, nem hoje nem antes, "Suggest" não chama a IA e mostra só a sugestão local.
- **Modelo reserva:** o modelo principal tem até 8 s; se falhar ou demorar, o modelo reserva (`fallbackModel` em `config/gym.ts`, mais leve) recebe o resto dos 20 s.
- **Alternatives** (decisão do dono, 2026-12-02): botão próprio no modo foco, disponível sempre (com ou sem histórico). A IA sugere até 3 exercícios que substituem o atual (mesmos músculos, movimento parecido, comuns em academia), com um motivo curto cada. Entrada: nome, grupo muscular e tipo do exercício, mais os nomes dos outros exercícios ativos do mesmo grupo no catálogo (preferidos quando servem). Saída: `{ alternatives: [{ name, reason }] }`. Só exibe; trocar o exercício no treino fica para depois. Sem plano B local: se a IA falhar ou estiver offline, o painel diz isso.
- **Sugestão local (plano B e padrão offline):** dupla progressão. Se todas as séries da última sessão atingiram as reps da meta na carga atual, sugere +2,5 kg com reps no início da faixa; senão mantém a carga e sugere atingir a meta. O painel mostra a sugestão local imediatamente; a da IA substitui quando chega. Se a IA falhar, estourar a cota ou estiver offline, o painel mantém a local com o rótulo "Rule-based suggestion".
- Recomendado no README: ativar **App Check** no projeto para ninguém consumir a cota fora do app, e limitar `maxOutputTokens`.
- Teste: a chamada à IA fica atrás de uma interface injetável, com fake nos testes. Sem teste que bata na API real.

## 8. Offline e sincronização

Mesmo modelo do TaskDone: Firestore com cache persistente, UI otimista, sincroniza ao voltar a conexão. Sem Firebase configurado, o app usa o `localStore` (dev e testes). Registrar séries, trocar de treino e editar treinos funcionam offline. Só "Suggest" com IA exige conexão; a sugestão local não.

## 9. Marca (tokens)

Paleta e tipografia novas valem para o app todo, definidas como variáveis em `styles/tokens.css` (nenhuma cor fixa em componente). Tema **claro** (o SPEC continua sem tema escuro na v1).

| Token                   | Valor     | Uso                                                                |
| ----------------------- | --------- | ------------------------------------------------------------------ |
| `--color-bg`            | `#F2EBE7` | fundo                                                              |
| `--color-surface`       | `#FFFFFF` | cards                                                              |
| `--color-text`          | `#262626` | texto, barra de abas                                               |
| `--color-text-muted`    | `#6B5F5C` | texto secundário                                                   |
| `--color-brand`         | `#591F28` | card principal, texto de destaque                                  |
| `--color-accent`        | `#CF3147` | ação principal, estado ativo e concluído (sempre com texto branco) |
| `--color-border`        | `#DCCFC9` | bordas de cards                                                    |
| `--color-control-edge`  | `#8A7A74` | bordas de campos e botões (≥ 3:1)                                  |
| `--color-accent-soft`   | `#F7DFE2` | chips e destaques suaves                                           |
| `--color-surface-muted` | `#E4D8D2` | trilhos, chips neutros                                             |
| `--color-danger`        | `#A3182D` | "Delete", "Archive"                                                |

- Contraste verificado: texto ≥ 4,5:1 e componentes ≥ 3:1. Re-medir com `better-colors` ao migrar os tokens.
- **Fonte:** pilha do sistema `-apple-system, BlinkMacSystemFont, 'Inter', system-ui, sans-serif`. No iPhone resulta em SF Pro (a fonte da marca de referência); fora da Apple cai na Inter. Títulos peso 800 com `letter-spacing: -0.02em`. As fontes `@fontsource-variable/bricolage-grotesque` e `figtree` saem do projeto; entra `@fontsource-variable/inter` como fallback.
- Estados nunca só por cor: concluído = ícone de check; atual = anel com ponto; aberto = anel vazio.

## 10. Testes e acessibilidade

- Vitest: `planning.ts`, `evolution.ts`, `suggestion/local.ts`, validações de `model.ts`, `localStore` e `firestoreStore` (mapeamento), reducers de sessão (registrar, editar, remover série, trocar de treino, finalizar, descartar vazia, retomar).
- Testing Library: Focus mode (registrar série, estepper, abrir exercício fora de ordem pelo picker, "Mark done"), Hub (trocar letra atualiza card e botão).
- Playwright: um fluxo de fumaça — criar exercício e treino, iniciar, registrar séries fora de ordem, finalizar, ver o gráfico mudar.
- Regras do Firestore no emulador (acesso do dono, bloqueio de outro usuário, limites).
- Checklist WCAG 2.2 AA do `CLAUDE.md`: foco visível, regiões vivas ao registrar/editar série, alvos 44 px, zoom 200%, `prefers-reduced-motion`, gráfico com `role="img"` e descrição textual.

## 11. Fases

Cada fase deixa o app rodando e passa em lint, typecheck e testes. Ao final de cada uma, resumo em 3–5 linhas do que mudou e o que olhar.

0. **Marca e casca de módulos.** Tokens novos, fonte, barra de abas, `modules.ts`, rota por hash. A aba GymWork começa com um hub vazio. Tasks segue funcionando com a nova aparência.
1. **Treinar.** `GymStore` (local + Firestore + regras), Exercises, Workouts, Hub com troca de letra, Focus mode, picker, finalizar sessão.
2. **Evolução.** `evolution.ts`, lista com mini gráficos, detalhe com os três modos e PR.
3. **IA.** Sugestão local, integração Firebase AI Logic, App Check no README.

## 12. Fora do escopo (vai para `IDEAS.md`)

Cronômetro de descanso entre séries; peso corporal e medidas; XP/streak/badges de treino (o dono decidiu não agora); importar/exportar dados; telas de histórico de treinos (decisão do dono).

## 13. Suposições registradas

- "Plank" e similares são exercícios `time`; os demais são `weight`.
- O sample do mockup (cargas, nomes) é ilustrativo; o app começa vazio e o dono cadastra os treinos.
- Troca de treino durante a sessão preserva as séries já registradas (decisão confirmada no design).
