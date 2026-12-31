# Multiclasse, fase 4: as magias

**Estado:** proposta de 28/12/2026, espera a aprovação da Rebeca. Nada implementado. Completa a fase 4 do [plano de multiclasse](2026-12-19-multiclasse.md) (MULTI-D1 a D4 aprovadas); a Magia de Pacto já entrou. O recorte e a ordem foram conferidos com o PM (GPT, no Codex) em 28/12.

**Objetivo:** numa ficha de várias classes, a pessoa vê quantos espaços de magia tem pelo livro, diz de que classe veio cada magia, e a CD e o ataque saem certos para cada uma.

## Como é hoje

- **Espaços comuns:** sempre digitados à mão, em qualquer ficha. `slotMaximums` (`class-progression.ts`) tem a tabela, e nenhuma ficha a usa.
- **CD e ataque:** numa ficha de várias classes, só existem se a pessoa salvou o atributo ou o número (`spellcastingOf`, em `dice/spell-roll.ts`). Vale até para Guerreiro 5 / Mago 5, em que não há dúvida: só o Mago conjura.
- **Origem da magia:** `character_spells` guarda a ficha, a chave da magia e a marca de preparada. Não diz a classe.

## A regra

SRD 5.1 e 5.2.1, "Multiclassing" (em `rules.json`):

- **Uma classe só com Conjuração:** a tabela dela, no nível dela. Patrulheiro 5 / Guerreiro 5 em 2014 usa a do Patrulheiro (4 e 2), não a combinada.
- **Duas ou mais:** somam-se os níveis das classes completas e metade dos de Paladino e Patrulheiro, para baixo em 2014 e para cima em 2024. O total é lido na tabela, que é a de um conjurador completo.
- **Bruxo** fica fora da soma. Os espaços dele já são separados.
- **Atributo:** cada magia usa o da classe a que pertence.

| Ficha                        | 2014                | 2024                |
| ---------------------------- | ------------------- | ------------------- |
| Paladino 5 / Clérigo 5       | nível 7: 4, 3, 3, 1 | nível 8: 4, 3, 3, 2 |
| Patrulheiro 4 / Feiticeiro 3 | nível 5: 4, 3, 2    | nível 5: 4, 3, 2    |
| Paladino 1 / Mago 5          | só o Mago: 4, 3, 2  | nível 6: 4, 3, 3    |
| Mago 5 / Bruxo 3             | só o Mago: 4, 3, 2  | só o Mago: 4, 3, 2  |
| Paladino 3 / Patrulheiro 3   | nível 3 (veja o D6) | nível 3 (veja o D6) |

## Decisões para a Rebeca

| ID       | Pergunta                                                                                                                                                                                                        | Recomendação                                                                            | Custo de errar                                                                                             |
| -------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| MULTI-D5 | Guardar uma classe por magia, sem mexer nas magias antigas? É uma migration: a coluna opcional `source_class`.                                                                                                  | sim                                                                                     | uma classe por magia não cobre a mesma magia aprendida por duas classes; mudar depois pede outra migration |
| MULTI-D6 | Paladino e Patrulheiro na mesma ficha: somar os níveis e depois dividir, ou dividir cada um? Paladino 3 / Patrulheiro 3 dá nível 3 nas duas edições somando antes; dividindo cada um, dá 2 em 2014 e 4 em 2024. | somar antes: o livro diz "metade dos seus níveis nas classes de paladino e patrulheiro" | um nível de conjurador a mais ou a menos, e só numa sugestão                                               |
| MULTI-D7 | Mostrar no Status uma CD por classe, uma linha para cada, no grupo "Conjuração"? Você aprova a direção agora e confere o protótipo depois.                                                                      | sim                                                                                     | visual, fácil de desfazer                                                                                  |

Só a tarefa 1 (e a 2, que a usa) depende do D6. A 3 não depende de nada. As 4 a 6 esperam o D5, e a 8 espera o D7. A FICHA-4 e a FICHA-6 continuam abertas e não seguram nada daqui.

**Já decidido por você (FICHA-11):** o número salvo à mão vence para todas as magias, a CD e o ataque cada um por si.

## Escolhas do PM e do Claude, a conferir

- **Os espaços são sugeridos, não aplicados sozinhos.** Um toque põe os máximos no rascunho, e a pessoa salva. Os gastos não mudam. Se a FICHA-4 for aprovada depois, usa a mesma função.
- **Uma origem por magia, trocável.** Trocar mantém a magia e a marca de preparada.
- **A origem entra ao aprender ou depois.** Na busca, vem a classe do filtro, se ela for da ficha. Nas magias antigas o app só sugere, porque uma magia pode vir de talento ou item.
- **Sem número salvo à mão, vale o atributo da classe de origem.** O atributo salvo na ficha fica para as magias sem origem.
- **Origem de uma classe que saiu da ficha** continua guardada e conta como sem origem.
- **Só com os níveis separados.** Ficha com as classes apenas no texto fica como está.

## Entregas

Três PRs, nesta ordem. Cada um funciona sem o seguinte. O PM recomenda o PR 1 primeiro (corrige um erro de jogo, sem migration), depois o [mesmo campo da Lore](2026-12-19-edicao-concorrente.md) e então os PRs 2 e 3.

### PR 1: espaços e a classe que conjura sozinha (sem migration)

#### Tarefa 1: a conta dos espaços

- **Arquivos:** `shared/systems/dnd5e/class-progression.ts`, com o teste ao lado.
- **Produz:** `suggestedSlots(classes)`, de `{ spellcasting, level }[]` para os máximos por círculo. Uma classe que ainda não conjura naquele nível (`castsAtLevel`) não conta.
- **Testes:** a tabela acima, nas duas edições; Patrulheiro 5 / Guerreiro 5; uma ficha de uma classe só dá o mesmo que `slotMaximums`, nas classes e nos 20 níveis; sem conjurador, vazio.

#### Tarefa 2: a sugestão nas configurações de magia

- **Arquivos:** a janela da engrenagem (`CombatStatsDialog.tsx` e as partes em `magic-system/dnd5e/`), `messages/en.json` e `messages/pt.json`.
- **Comportamento:** quando os máximos da ficha diferem dos do livro, a janela mostra os dois e um botão que leva os do livro para o rascunho. O botão não mexe nos gastos. Num círculo com mais gastos do que a sugestão, ele mantém o máximo atual, e a janela diz por quê.
- **Outro aviso na janela:** uma classe escrita pela pessoa, que o app não sabe se conjura.
- **Não aparece:** em ficha por pontos, sem edição, sem classe do SRD, ou com várias classes só no texto. Os espaços de Pacto que ainda estão junto dos comuns pedem um aviso próprio: a sugestão não os inclui.
- **Testes:** aplicar guarda os gastos; um círculo gasto além da sugestão mantém o máximo; os máximos iguais não mostram nada; pontos não mostram nada; o rascunho descartado volta tudo.

#### Tarefa 3: a única classe que conjura dá o atributo

- **Arquivos:** `shared/systems/dnd5e/dice/spell-roll.ts` e `sheet-roll.ts`, com os testes.
- **Comportamento:** com os níveis separados e uma classe conjuradora só (Bruxo conta), a CD, o ataque e o aviso de "não preparada" seguem essa classe, seja ou não a inicial. Com duas ou mais, fica como hoje.
- **Testes:** Guerreiro 5 / Mago 5 usa INT; Guerreiro 5 / Bruxo 5 usa CAR; Mago 5 / Clérigo 5 não muda; o atributo e os números salvos continuam vencendo; a tela e o servidor dão o mesmo número.

### PR 2: a origem de cada magia (MULTI-D5)

#### Tarefa 4: a coluna

- **Migration, só adição:** `ALTER TABLE public.character_spells ADD COLUMN source_class TEXT`, com um `CHECK` do formato. Nada é preenchido, e a chave primária não muda.
- **A função que duplica a ficha** (`duplicate_character`, a versão de `20261217120000_inventory_item_base.sql`) copia `spell_ref` e `is_prepared`. Precisa copiar também a origem, senão a cópia a perde em silêncio.
- **Arquivos:** a migration, os tipos do banco, `supabase-character-spell.repository.ts` e o `CharacterSpellLink`.
- **Testes de integração:** a duplicata leva a origem; o dono grava; o mestre lê e não grava; um texto fora do formato é recusado; aprender sem origem funciona, como faz uma página aberta durante o deploy.

#### Tarefa 5: a API

- **Arquivos:** `characters.schemas.ts` (`toggleSpellSchema`), o caso de uso das magias e a rota `spells`.
- **Comportamento:** `learn` aceita `sourceClass` opcional, e a ação nova `set-source` troca ou apaga. Só entram classes do SRD que conjuram. Uma magia que saiu da ficha responde 404, como em `prepare`.
- **Testes:** trocar a origem mantém a marca de preparada; o "Desfazer" de esquecer devolve a origem; uma classe inválida responde 400.

#### Tarefa 6: escolher na tela

- **Arquivos:** `SpellSearchDialog.tsx`, o cartão da magia no Grimório, `useCharacterSpells.ts` e as mensagens.
- **Comportamento:** só em ficha com duas ou mais classes que conjuram. A busca mostra a classe que vai ser salva, a do filtro, e deixa trocar ou tirar antes de aprender. No cartão, a pessoa escolhe, troca ou deixa "sem classe". Nas antigas, aparece a sugestão quando só uma classe da ficha tem a magia na lista.
- **Testes:** ficha de uma classe não ganha nada novo na tela; recusar a classe sugerida ao aprender; tirar a origem mantém a marca de preparada; a escolha continua depois de recarregar; teclado e leitor de tela; a ficha aberta pelo mestre só mostra.

### PR 3: a CD e o ataque de cada magia

#### Tarefa 7: a conta por origem

- **Arquivos:** `spell-roll.ts` e `supabase-roll-facts.repository.ts`, que passa a ler a origem.
- **Comportamento:** `spellcastingOf` recebe a classe de origem. A ordem é: número salvo, atributo da classe de origem, atributo salvo na ficha. O dano e a cura que somam o atributo seguem a mesma ordem. "Preparada" segue a classe e a edição.
- **Testes:** Mago/Clérigo usa INT ou SAB conforme a magia; com Bruxo, CAR; sem origem não muda nada; CD à mão com ataque automático, e o contrário; origem de uma classe que saiu da ficha; o aviso de "não preparada" não impede a rolagem; a rota e a tela dão o mesmo resultado, com um teste de integração da rota.

#### Tarefa 8: Status, Batalha e Grimório (MULTI-D7)

- **Arquivos:** `SpellcastingNumbers.tsx`, `SpellCards.tsx`, `useSheetRolls.ts` e as mensagens.
- **Comportamento:** os números de cada classe no Status, na Batalha a CD e o ataque de cada magia, e no cartão da magia do Grimório a classe com a CD e o ataque dela. Um valor salvo à mão diz que vale para todas e deixa voltar ao automático.
- **Testes:** e2e com um Mago/Clérigo, que rola uma magia de cada classe; imagens novas do Status e da Batalha, no claro e no escuro.

## Fora

- As contagens de conhecidas e preparadas (FICHA-6), a criação e a subida de nível com segunda classe (fase 5) e o preenchimento automático dos espaços (FICHA-4).
- A mesma magia aprendida por duas classes ao mesmo tempo, com preparações separadas.
- Subclasses que conjuram e não estão no SRD.
