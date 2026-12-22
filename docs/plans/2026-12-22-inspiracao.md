# Inspiração na ficha: plano de implementação

> **Para agentes:** SUB-SKILL OBRIGATÓRIA: superpowers:subagent-driven-development, tarefa por tarefa. Os passos usam `- [ ]`.

**Estado:** aprovado pela Rebeca em 22/12/2026, com oito ajustes já incorporados aqui. Entregue e em produção em 22/12 (#477). O mestre dar Inspiração pela mesa ficou fora, e a #283 continua aberta por isso.

**Objetivo:** a ficha guarda se o personagem tem Inspiração, com o nome e o texto da edição dela, e o descanso longo lembra o Humano de 2024 de que ele ganha Inspiração Heroica.

**Arquitetura:** `inspiration?: boolean` no `system_data`, sem coluna nova. É estado de jogo, como os testes contra a morte: o toque salva na hora (`saveNow`) e não sobe a `revision`. Para isso, uma migration recria `private.character_sheet_fields` com `inspiration` entre as chaves ignoradas. O lembrete é um item a mais na checklist do descanso.

**Tecnologias:** Next.js, React, Zod, next-intl, Supabase/Postgres, Vitest, Playwright.

**Spec:** [issue #283](https://github.com/rebecamorais/rpg-world/issues/283) e [princípios de UX](../principios-de-ux.md).

## Regras para todas as tarefas

- Fora do escopo: o mestre dar Inspiração pela mesa, passar a Inspiração entre personagens e qualquer automação de rolagem.
- O controle manual vale para toda ficha, NPC inclusive. O lembrete racial é só de personagem jogador (`kind !== 'npc'`; ficha sem `kind` é de jogador).
- Só `edition === '2024'` é 2024. Ficha sem edição segue 2014, como em `editionSource`.
- Código, nomes e comentários em inglês; nomes de testes em português; textos do app só em `messages/en.json` e `messages/pt.json` (es e sv vêm do Weblate).
- Commits: Conventional Commits, assunto em português e inglês, com `(#283)`, sem linhas de atribuição.
- Teste primeiro: ver falhar, implementar, ver passar.
- Banco local é dividido com outras worktrees: nunca `db reset` nem `npm run clean`. Só `migration up`, e no banco de teste só com a trava livre (nenhum `rpg-world-test-db-*.lock` em `git rev-parse --git-common-dir`). Nenhuma função SQL é alterada à mão num banco dividido. Se o `migration up` recusar por causa de uma migration de outra branch, pare e avise o coordenador.
- Ninguém faz push. O PR sai só pelo front-ship, no fim.

## Foco da revisão

1. Marcar Inspiração com a ficha aberta e depois salvar a CA: salva, sem conflito falso (tarefa 1, integração; tarefa 4, e2e).
2. Desmarcar e recarregar: continua desmarcada (tarefa 1, unit; tarefa 4, e2e).
3. Marcar com a checklist do descanso aberta: o lembrete não troca de texto debaixo do dedo (tarefa 3).
4. Humano só pelo texto inteiro, em português ou inglês, em qualquer idioma da interface: "Humana" conta com a interface em inglês; "Humano Alado", "Meio-Humano", Humano de 2014, sem edição ou NPC não (tarefa 3).
5. Mestre lendo a ficha: vê se tem ou não, e não consegue mudar (tarefas 2 e 4).
6. Dois aparelhos, rascunho pendente, toques rápidos e falha ao salvar: nada se perde nem volta sozinho (tarefas 1, 2 e 4).

---

### Tarefa 1: guardar a Inspiração como estado de jogo

**Arquivos:**

- Criar: `database/migrations/20261222120000_inspiration_game_state.sql`
- Alterar: `shared/systems/dnd5e/types.ts`, `src/backend/contexts/characters/domain/entity/DnD5eCharacter.ts`, `.../infrastructure/repositories/sheet-mappers/dnd5e.ts`, `.../interfaces/characters.schemas.ts`, `.../application/update-character/update-character.use-case.ts`, `.../infrastructure/in-memory-character.repository.ts` (os quatro últimos em `src/backend/contexts/characters/`)
- Testes: `src/backend/shared/infrastructure/concurrent-writes.integration.test.ts`, `dnd5e.unit.test.ts` (mapper), `characters.schemas.unit.test.ts`, `update-character.use-case.unit.test.ts`

**Interfaces:**

- Produz: `DnD5eCharacter['inspiration']?: boolean`. Ausente ou qualquer valor que não seja `true` = não tem. O `PUT` aceita `{ updates: { inspiration: boolean } }`.

- [ ] **Passo 1: testes que falham**

Integração, em `characters.revision`: no teste "estado de jogo no system_data, avatar e fundo não sobem a revisão", acrescentar `inspiration: true` ao objeto `played` (a revisão esperada continua 1). E um teste novo:

```ts
it('ganhar e gastar Inspiração não sobe a revisão; a CA junto sobe', async () => {
  const id = await createCharacter(player.userId);
  const write = async (system_data: { ac: number; inspiration?: boolean }) => {
    const { error } = await player.client.from('characters').update({ system_data }).eq('id', id);
    if (error) throw error;
    return (await versionsOf(id)).revision;
  };
  const revision = await write({ ac: 12 });
  expect(await write({ ac: 12, inspiration: true })).toBe(revision);
  expect(await write({ ac: 12, inspiration: false })).toBe(revision);
  expect(await write({ ac: 12 })).toBe(revision);
  expect(await write({ ac: 15, inspiration: true })).toBe(revision + 1);
});
```

Unit:

```ts
// characters.schemas.unit.test.ts
expect(characterUpdatesSchema.parse({ inspiration: false }).inspiration).toBe(false);
expect(characterUpdatesSchema.safeParse({ inspiration: 'true' }).success).toBe(false);

// dnd5e.unit.test.ts (mapper): only `true` counts, and the key stays out of sheets without it
it.each([undefined, false, 'true', 1, null])('Inspiração: %s é não ter', (inspiration) => {
  expect(read({ inspiration }).inspiration).toBeUndefined();
});
it('Inspiração: `true` volta como estava', () => {
  expect(read({ inspiration: true }).inspiration).toBe(true);
});

// update-character.use-case.unit.test.ts, another row in 'estado de jogo não sobe a revisão'
['Inspiração', { inspiration: true }],
```

Ainda na integração, no mesmo `describe`: partindo de uma ficha com `deathSaves`, dois `UpdateCharacterUseCase` sobre o repositório do Supabase, ao mesmo tempo (`Promise.all`), um com `{ inspiration: true }` e outro com `{ deathSaves: { successes: 1, failures: 0 } }`, terminam com os dois valores salvos. Se já houver um teste assim com outros campos, siga a montagem dele.

No teste do use case, também: salvar `{ inspiration: true }` e depois `{ inspiration: false }` devolve `inspiration` `true` e depois `false`.

- [ ] **Passo 2: ver falhar**

```bash
npx vitest run --config ./test/vitest.config.unit.ts src/backend/contexts/characters
npx vitest run --config ./test/vitest.config.integration.ts src/backend/shared/infrastructure/concurrent-writes.integration.test.ts
```

Esperado: os testes novos falham; na integração, a revisão sobe com a Inspiração. **Rode a integração antes de aplicar a migration**: essa falha é a prova do defeito, sem mexer em função nenhuma à mão. Guarde a saída no relatório.

- [ ] **Passo 3: a migration**

Copiar inteira a função de `20261115132914_hit_dice_spent.sql` (é a versão em vigor) com `CREATE OR REPLACE FUNCTION`. A única diferença no corpo é o array:

```sql
SELECT (sd.v - ARRAY['hpTemp', 'deathSaves', 'inspiration', 'spellSlots', 'spellPoints',
  'hitDice', 'resources'])
```

O comentário do topo, em português, diz: o que muda, que nenhuma linha é reescrita e que o resto da função é igual ao de `20261115132914`. Aplicar nos dois bancos locais:

```bash
npm run infra sync
npx supabase migration up --workdir database/db-dev
npx supabase migration up --workdir database/db-test
```

- [ ] **Passo 4: o campo**

`types.ts`, entidade (opção, propriedade, construtor, `toJSON`), mapper (`dndData.inspiration === true ? true : undefined`), schema (`optional(z.boolean())`), `CharacterUpdates` e `SIMPLE_FIELDS`, seguindo `deathSaves` em cada arquivo. Em `in-memory-character.repository.ts`, `'inspiration'` entra em `GAME_STATE`.

- [ ] **Passo 5: ver passar** com os comandos do passo 2 e `npx tsc --noEmit`.

- [ ] **Passo 6: conferir que só o array mudou** (`diff` entre as duas migrations, sem os comentários) e fazer o commit: `feat(ficha): guarda a Inspiração como estado de jogo / store Inspiration as game state (#283)`.

---

### Tarefa 2: o card de Inspiração no Status

**Arquivos:**

- Criar: `src/frontend/components/character/stats/dnd5e/InspirationCard.tsx` e `InspirationCard.unit.test.tsx`
- Alterar: `src/frontend/components/character/StatusView.tsx`, `src/frontend/lib/character-sheet-updates.ts` (e o teste dele), `src/frontend/components/ui/icon.tsx` (ícone `Star`, do lucide), `messages/en.json`, `messages/pt.json`

**Interfaces:**

- Consome: `inspiration?: boolean` (tarefa 1).
- Produz: `setInspiration(has: boolean): Patch` → `{ inspiration: has }`; `<InspirationCard />`, com `id="sheet-inspiration"` no card e `data-rest-focus` na caixa; namespace `inspiration` nas mensagens.

**Como é:** um `SectionCard` de uma linha, só com o cabeçalho (`border-b-0`). À esquerda, o ícone com a ajuda no toque e o nome da edição. À direita, uma caixa de marcar nativa com o texto "Tenho". Fica na coluna `side`, logo depois dos testes contra a morte, em todas as telas. A área de toque tem 44px em tela de toque (`pointer-coarse:min-h-11`).

Textos exatos:

| Chave       | pt                                                                                                                                                                                                                        | en                                                                                                                                                                                                                                   |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `name2014`  | Inspiração                                                                                                                                                                                                                | Inspiration                                                                                                                                                                                                                          |
| `name2024`  | Inspiração Heroica                                                                                                                                                                                                        | Heroic Inspiration                                                                                                                                                                                                                   |
| `hint2014`  | Gaste ao fazer uma jogada de ataque, salvaguarda ou teste de atributo para ter vantagem nela. Ou ceda a sua a outro personagem jogador que fez algo marcante para a história. Não acumula: ou você tem, ou não tem.       | Spend it when you make an attack roll, saving throw or ability check to have advantage on that roll. Or give yours up to another player character who did something great for the story. It doesn't stack: you have it or you don't. |
| `hint2024`  | Gaste logo depois de rolar qualquer dado para rolar de novo; vale o novo resultado. Não acumula: se ganhar outra já tendo, ela se perde, a menos que você escolha dá-la a um personagem jogador do seu grupo que não tem. | Spend it right after rolling any die to reroll it; you must use the new roll. It doesn't stack: if you gain another while you have it, it's lost unless you choose to give it to a player character in your group who lacks it.      |
| `have`      | Tenho                                                                                                                                                                                                                     | I have it                                                                                                                                                                                                                            |
| `haveLabel` | Tenho {name}                                                                                                                                                                                                              | I have it: {name}                                                                                                                                                                                                                    |

`haveLabel` é o `aria-label` da caixa: o nome acessível contém o texto visível.

- [ ] **Passo 1: testes que falham** (`renderWithCharacter`, como em `DeathSavesCard.unit.test.tsx`)

```tsx
it.each([
  ['2014', 'Inspiration', /advantage on that roll/],
  [undefined, 'Inspiration', /advantage on that roll/],
  ['2024', 'Heroic Inspiration', /reroll it/],
] as const)('edição %s: nome e texto', async (edition, name, rule) => {
  renderCard({ edition });
  expect(screen.getByRole('heading', { name })).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: `What is ${name}?` }));
  expect((await screen.findAllByText(rule)).length).toBeGreaterThan(0);
});

it('marcar salva na hora, sem passar pelo rascunho', async () => {
  const { sentNow, isDirty } = renderCard({ edition: '2024' });
  const box = screen.getByRole('checkbox', { name: 'I have it: Heroic Inspiration' });
  expect(box).not.toBeChecked();
  await userEvent.click(box);
  expect(sentNow()).toEqual({ inspiration: true });
  expect(isDirty()).toBe(false);
});

it('gastar (desmarcar) manda false', async () => {
  const { sentNow } = renderCard({ inspiration: true });
  await userEvent.click(screen.getByRole('checkbox', { checked: true }));
  expect(sentNow()).toEqual({ inspiration: false });
});
```

E, com `useSheetSource` simulado como `readOnly: true` (como em `RestChecklist.unit.test.tsx`): a caixa aparece marcada e desabilitada.

Persistência, com o `CharacterProvider` de verdade e o `fetch` simulado, como em `CharacterContext.unit.test.tsx` e `useCharacter.unit.test.tsx` (no arquivo de teste do card, reaproveitando os helpers deles):

1. **Rascunho pendente:** com a CA editada e não salva, marcar manda um `PUT` só com `inspiration`, sem a CA e sem `revision`; a CA continua no rascunho e "não salvo" continua. Salvar depois manda a CA com a revisão original.
2. **Toques rápidos:** a caixa mostra cada toque na hora, e só um `PUT` sai por vez. Os toques feitos enquanto ele está a caminho viram um só, com o último valor (é o que o `SaveBatcher` faz com todo estado de jogo). Marcar, desmarcar e marcar manda `true`, `true` e termina marcada; marcar e desmarcar manda `true`, `false` e termina desmarcada, na tela e no servidor.
3. **Falha:** o `PUT` responde 500. A caixa volta a desmarcada, o erro aparece, o rascunho da CA fica, e "Tentar de novo" manda o mesmo `inspiration: true` e a caixa fica marcada.

- [ ] **Passo 2: ver falhar:** `npx vitest run --config ./test/vitest.config.unit.ts src/frontend/components/character/stats/dnd5e/InspirationCard.unit.test.tsx`
- [ ] **Passo 3: implementar** `setInspiration`, o card, as mensagens e o lugar no `StatusView`. Um erro do `saveNow` já é mostrado por ele: `.catch(ignore)`, como no `DeathSavesCard`.
- [ ] **Passo 4: ver passar** o teste novo, `src/frontend/lib`, `src/frontend/messages.unit.test.ts`, `src/frontend/styles`, `system-boundary.unit.test.ts`, `npx tsc --noEmit` e `npx eslint` nos arquivos tocados. A lista da catraca de sistemas não pode crescer.
- [ ] **Passo 5: commit:** `feat(ficha): Inspiração no Status, com o texto da edição / Inspiration on the Status tab, with the edition's text (#283)`.

---

### Tarefa 3: o lembrete no descanso longo

**Arquivos:**

- Alterar: `src/frontend/lib/character-choices.ts` (e o teste dele), `src/frontend/lib/rest-checklist.ts`, `src/frontend/components/character/rest/RestChecklist.tsx`, `messages/en.json`, `messages/pt.json`
- Testes: `rest-checklist.unit.test.ts`, `RestChecklist.unit.test.tsx`

**Interfaces:**

- Consome: `id="sheet-inspiration"`, `data-rest-focus` e `inspiration` (tarefas 1 e 2); `character.kind`.
- Produz: `isHumanSpecies(text: string | null | undefined): boolean` em `character-choices.ts`: o texto **inteiro**, sem acento, em minúsculas e sem espaços sobrando, é `human`, `humano` ou `humana`. Não usa os nomes da interface nem o `matchCharacterRace`, que aceita palavra solta ("Humano Alado" seria Humano).
- Produz: entrada `heroicInspiration?: 'gain' | 'already' | null` em `buildRestChecklist`; alvo `'sheet-inspiration'` em `RestTarget`; item de id `heroic-inspiration`, o último do descanso longo.

| Chave (`restChecklist`)    | pt                                                                                                                              | en                                                                                                                                  |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| `heroicInspirationGain`    | Humano: marque a Inspiração Heroica que você ganhou                                                                             | Human: mark the Heroic Inspiration you gained                                                                                       |
| `heroicInspirationAlready` | Humano: você já tem Inspiração Heroica. A nova se perde, a menos que você a dê a um personagem jogador do seu grupo que não tem | Human: you already have Heroic Inspiration. The new one is lost unless you give it to a player character in your group who lacks it |

- [ ] **Passo 1: testes que falham**

```ts
// rest-checklist.unit.test.ts
const long = { ...base, rest: 'long' as const, level: 1, hitDie: 10, boxes: [] };
const reminder = (input: Parameters<typeof buildRestChecklist>[0]) =>
  buildRestChecklist(input).find((item) => item.id === 'heroic-inspiration');

it('descanso longo: lembra a Inspiração Heroica', () => {
  expect(reminder({ ...long, heroicInspiration: 'gain' })).toEqual({
    id: 'heroic-inspiration',
    target: 'sheet-inspiration',
    message: 'heroicInspirationGain',
  });
  expect(reminder({ ...long, heroicInspiration: 'already' })?.message).toBe(
    'heroicInspirationAlready',
  );
  expect(reminder({ ...long, heroicInspiration: null })).toBeUndefined();
});

it('descanso curto nunca lembra a Inspiração Heroica', () => {
  expect(reminder({ ...long, rest: 'short', heroicInspiration: 'gain' })).toBeUndefined();
});
```

```ts
// character-choices.unit.test.ts
it.each(['human', 'Human', 'HUMAN', 'Humano', 'humana', '  Humano  ', 'Húmano'])(
  '%s é Humano',
  (text) => {
    expect(isHumanSpecies(text)).toBe(true);
  },
);
it.each([
  'half-elf',
  'Meio-Humano',
  'Half-Human',
  'Humano Alado',
  'Human (Variant)',
  'Humanoide',
  'Humano/Elfo',
  'Desumano',
  '',
  null,
  undefined,
])('%s não é Humano', (text) => {
  expect(isHumanSpecies(text)).toBe(false);
});
```

Em `RestChecklist.unit.test.tsx`, abrindo "Long rest" com o personagem de `monk()`:

| `edition` | `kind`         | `race`                                   | Lembrete |
| --------- | -------------- | ---------------------------------------- | -------- |
| `2024`    | `pc` e ausente | `human`, `Human`, `Humana`               | aparece  |
| `2024`    | `npc`          | `human`                                  | não      |
| `2024`    | `pc`           | `half-elf`, `Humano Alado`, `elf`, vazio | não      |
| `2014`    | `pc`           | `human`                                  | não      |
| ausente   | `pc`           | `human`                                  | não      |

O helper do teste usa a interface em inglês, então `Humana` prova que o idioma não importa.

E mais dois testes: "Recuperar" não manda `inspiration` nem marca o lembrete; com a checklist aberta e `inspiration` passando a `true` (pelo `update` do helper), o texto continua o de quem ganhou.

- [ ] **Passo 2: ver falhar:** `npx vitest run --config ./test/vitest.config.unit.ts src/frontend/lib/rest-checklist.unit.test.ts src/frontend/components/character/rest`
- [ ] **Passo 3: implementar.** O `RestChecklist` lê se já tinha Inspiração uma vez, ao abrir (`useState(() => character.inspiration === true)`), para o texto não mudar depois do toque. `rest-recovery.ts` não muda.
- [ ] **Passo 4: ver passar** com o comando do passo 2, `src/frontend/messages.unit.test.ts` e `npx tsc --noEmit`.
- [ ] **Passo 5: commit:** `feat(ficha): descanso longo lembra o Humano de 2024 da Inspiração Heroica / long rest reminds the 2024 Human of Heroic Inspiration (#283)`.

---

### Tarefa 4: prova no app inteiro e docs

**Arquivos:**

- Criar: `e2e/inspiration.e2e.test.ts`
- Alterar: `e2e/status-matrix.e2e.test.ts`, imagens de `e2e/visual/__screenshots__` que mudarem, `docs/INDEX.md` e este plano (estado e o que mudou na execução)

- [ ] **Passo 1: e2e novo**, com um Humano de 2024 (`race: 'human'`, `edition: '2024'`, `class: 'fighter'`):
  1. Abrir a ficha e marcar "I have it: Heroic Inspiration"; esperar o `PUT` responder ok.
  2. Sem recarregar, mudar a Iniciativa e tocar em Salvar: o `PUT` responde ok (não 409) e nenhum aviso de conflito aparece.
  3. Recarregar: a caixa continua marcada e a Iniciativa, salva.
  4. Desmarcar, esperar o `PUT`, recarregar: desmarcada.
  5. "Long rest": o lembrete aparece; o "ir" dele põe o foco na caixa de Inspiração.
- [ ] **Passo 2: dois aparelhos**, em `e2e/concurrent-writes.e2e.test.ts`, com os helpers dele (`written`, segunda aba):
  1. Duas abas abertas na mesma ficha. A marca Inspiração; B, ainda sem ver isso, muda a CA e salva: 200, sem aviso de conflito, e o servidor tem a CA nova **e** `inspiration: true`.
  2. A muda a CA e salva; B, com a CA antiga na tela e outro campo da ficha no rascunho, marca Inspiração: o toque salva, a CA de A fica, e o rascunho de B continua. O Salvar de B então recebe 409 de verdade (a mudança de A), e a Inspiração continua marcada.
  3. Sem conexão, em `e2e/offline-save.e2e.test.ts`: marcar offline mostra o erro e a caixa volta; ao reconectar nada é enviado sozinho, e "Tentar de novo" salva.
     A prova de que o teste pega o conflito falso é a falha da tarefa 1, passo 2: nenhuma função é trocada à mão.
- [ ] **Passo 3: matriz do Status.** Em `cards()`, `inspiration: document.querySelector('#sheet-inspiration')`; em `expectedOrder`, `side = [...deathSaves, 'inspiration', 'saves', 'attributes']`, para jogador e mestre. A matriz já confere axe nos dois temas, nada cortado na largura e nada editável para o mestre.
- [ ] **Passo 4: rodar**

```bash
npx playwright test e2e/inspiration.e2e.test.ts e2e/concurrent-writes.e2e.test.ts e2e/offline-save.e2e.test.ts e2e/status-matrix.e2e.test.ts e2e/status-first-screen.e2e.test.ts e2e/sheet-read-only.e2e.test.ts e2e/sheet-hints.e2e.test.ts
```

- [ ] **Passo 5: imagens.** Sozinho, sem outro Playwright rodando: `npm run test:visual -- --update-snapshots=all`. Abrir cada imagem que mudou e confirmar que a única diferença é o card novo; reverter as que mudaram por outro motivo.
- [ ] **Passo 6: docs.** Índice e estado deste plano; `npx vitest run --config ./test/vitest.config.unit.ts docs-index`.
- [ ] **Passo 7: commit:** `test(ficha): Inspiração de ponta a ponta e na matriz do Status / Inspiration end to end and in the Status matrix (#283)`.

## Depois das tarefas

1. O coordenador lê cada diff e roda os testes ele mesmo; cada tarefa tem um revisor próprio.
2. Revisão final da branch inteira.
3. `front-ship`, um PR só, `Closes #283`, com as paradas dele. O corpo do PR diz no topo: não aprovar antes da migration em produção.

## O que mudou na execução

- **Toques rápidos:** o `SaveBatcher` junta os toques feitos enquanto um save está a caminho. Sai um `PUT` por vez e vale o último toque. O plano esperava um `PUT` por toque e foi corrigido; o mecanismo não mudou.
- **Caixa do mestre:** o navegador pinta de cinza uma caixa desabilitada, e no tema claro mal dava para ver se estava marcada. Na ficha só de leitura o card desenha a caixa com a cor cheia, como os outros estados da ficha. No modo de cores forçadas do sistema, o visto usa a cor de texto do sistema.
- **Título na coluna estreita:** "Inspiração Heroica" e "Heroic Inspiration" cabem em uma linha na coluna de 280px. Nada mudou.
- **Dois aparelhos:** o app já fazia o esperado, sem mudança no código. O toque salva só a Inspiração, e o conflito só aparece no Salvar de uma ficha antiga.

## Deploy e rollback

**O que aconteceu em 22/12:** a migration já está em produção, então não rode os comandos abaixo de novo. Os passos manuais (2 e 3) não foram usados: o PR foi aprovado antes, e o `deploy-migrations.yml` aplicou a migration no merge, 29 segundos antes de o app novo ser publicado. Essa ordem não é garantida pelo workflow. A parte de rollback, abaixo, continua valendo.

O merge publica o app e aplica as migrations ao mesmo tempo, sem ordem. Aqui a ordem importa, então **a migration vai para produção antes do merge**. Ela pode ir sozinha: só acrescenta uma chave à lista das ignoradas, nenhum código no ar grava essa chave, e nenhuma linha é reescrita.

1. Revisão final limpa e branch em cima da `main`, com todos os checks do PR verdes. Daqui até o merge, nenhum outro PR com migration entra. Produção passa a ter uma versão que a `main` ainda não tem, e o `db push` do outro PR pode falhar por isso. Então faça os passos 2 a 4 em seguida, logo antes de aprovar.
2. Com o sim da Rebeca para esse passo, aplique a migration na máquina dela. É a receita de [backup e restauração](../suporte/backup-e-restauracao.md), com a CLI na versão do `package.json` (3.6.0), numa pasta vazia **fora** do repositório. O link usa as migrations que estão no disco: ele tem de apontar para o checkout **desta branch**.

   ```sh
   cd "$(mktemp -d)"
   npx supabase@3.6.0 login
   mkdir supabase
   ln -s <pasta do checkout desta branch>/database/migrations supabase/migrations
   read -rs SUPABASE_DB_PASSWORD; export SUPABASE_DB_PASSWORD   # cole a senha do banco; não fica no histórico
   npx supabase@3.6.0 link <ref do projeto de produção>
   npx supabase@3.6.0 db push --remote --dry-run
   ```

   O `--dry-run` só mostra o que faria, e tem de listar **só** `20261222120000_inspiration_game_state.sql`. Se listar outra, ou der erro, pare. Se estiver certo:

   ```sh
   npx supabase@3.6.0 db push --remote
   unset SUPABASE_DB_PASSWORD
   ```

   Sem `--remote`, o `db push` vai para o banco **local**. É o mesmo comando do `deploy-migrations.yml`, para o histórico guardar a mesma versão. Não use o `apply_migration` do MCP, que grava outra versão. Esta sequência não foi ensaiada num projeto hospedado.

3. Confira em produção, no SQL Editor do painel. É só leitura, e as duas colunas têm de dar `true`:

   ```sql
   SELECT
     pg_get_functiondef('private.character_sheet_fields(public.characters)'::regprocedure)
       LIKE '%''inspiration''%' AS funcao_ok,
     EXISTS (
       SELECT 1 FROM supabase_migrations.schema_migrations WHERE version = '20261222120000'
     ) AS versao_ok;
   ```

4. Só então aprove o PR, logo em seguida (a aprovação faz o merge sozinha). O `deploy-migrations.yml` roda no merge e não acha nada a aplicar.

**Rollback do app.** O backend anterior monta o `system_data` só com as chaves que conhece: qualquer save feito nele, até um toque de PV, **apaga a Inspiração daquela ficha**. O mesmo vale para os segundos da troca de versão. Nada além dela se perde. Antes de voltar a versão, guarde quem tem:

```sql
SELECT id FROM public.characters WHERE system_data->'inspiration' = 'true'::jsonb;
```

**Quando a versão nova voltar**, há dois jeitos de repor. O mais simples é cada pessoa marcar de novo. O outro é usar os ids guardados, logo depois da volta e antes que alguém gaste a sua, porque o comando marca todos da lista:

```sql
UPDATE public.characters
SET system_data = jsonb_set(system_data, '{inspiration}', 'true'::jsonb)
WHERE id IN ('<id guardado>', '<id guardado>');
```

Ele muda só a Inspiração: o resto da ficha fica como está agora e a `revision` não sobe. Conferido em 22/12 no banco de teste local, numa transação desfeita. Em produção ele não foi rodado.

A migration não é desfeita: com o app antigo ela não tem efeito. Prefira corrigir para a frente a voltar a versão.

## Decisões (aprovadas em 22/12)

1. **Lugar:** uma linha na coluna dos testes contra a morte, logo abaixo deles. No celular fica depois dos números de combate; subir mais empurraria os PV e as magias.
2. **"Recuperar" não marca a Inspiração.** A issue pede um lembrete, e a raça é texto livre: a pessoa confere e marca.
3. **O controle aparece em toda ficha D&D, inclusive a de NPC**; o lembrete racial, só na de jogador (Rebeca, 22/12).
4. **Texto curto próprio nas mensagens,** e não o do `rules.json`: o arquivo servido só tem essas regras em inglês, com tags que a tela ainda não abre.
