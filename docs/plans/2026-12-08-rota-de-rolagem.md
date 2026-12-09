# Rota de rolagem, autorização por mesa e evento da mesa (#364, etapa 2 de 8 do épico #362)

> **Para agentes:** use superpowers:executing-plans, tarefa por tarefa. Os passos usam caixas (`- [ ]`). Os títulos das tarefas ficam como `### Task N` para o lote do `work-batch` contar as tarefas.

**Estado:** tarefas 1 a 6 feitas em 08/12 (branch `feat/rota-de-rolagem`, sem PR), sob a aprovação da dona do épico #362 e do desenho. Fonte de verdade: o [desenho de rolagens](../superpowers/specs/2026-12-05-rolagens-design.md), seções 7 e 8 (e 1 a 4 para o motor da #363, já na `main`), e o aceite da #364. Decisões de arquitetura do desenho estão encerradas; este plano só decide o que o desenho deixou para a implementação (decisões de rotina do agente, que a dona pode rever no PR, marcadas **decisão do Claude**).

**Objetivo:** `POST /api/rolls`. O servidor lê a ficha salva, monta a fórmula com o motor da #363, rola, não grava nada, confere junto ator, personagem, mesa e papel (tabela da seção 7), e, com destino `party:<id>` e sem `hidden`, publica no canal `party:<id>` um evento `roll` com a forma pública do resultado. Nesta etapa o `what` é só `save:`, `skill:`, `check:`, `initiative` e `free:<fórmula>`; as ações são da #365.

**Por quê:** a aba Batalha (#366), o mestre (#367) e o bot (#370) rolam por esta rota. Ela vem antes das telas.

**Arquitetura:**

- Contexto novo `src/backend/contexts/rolls/`, no padrão dos outros (domínio, casos de uso, infraestrutura, interface). O domínio não sabe de D&D: a autorização, o limite de uso, as duas formas do resultado e o caso de uso são genéricos.
- O que é de D&D (ler `save:DEX`, montar as partes pela ficha e pela edição, as condições que afetam cada rolagem) fica em `src/backend/contexts/rolls/dnd5e/`, dentro da catraca de sistema (`system-boundary.unit.test.ts` isenta a pasta `dnd5e`). O caso de uso recebe um "rolador" por sistema (`SystemRoller`), escolhido pelo `system` da ficha.
- A rota usa `withAuth` (`shared/http/route-handler.ts`), como as outras: a identidade vem da sessão do servidor.

**Tecnologia:** Next 16 (route handler `POST`, nunca em cache), supabase-js 2.119 (`channel.httpSend`, Realtime v2.177 no banco local), vitest. Sem dependência nova, sem migration, sem variável de ambiente nova.

## O que existe hoje (levantamento de 08/12, `origin/main` em `ec867573`)

- **Motor:** `evaluate`, `parse`, `DiceError` em `shared/dice/`; `checkBonus`, `ROLL_TAGS`, `resolveTag`, `displayTotal` em `shared/systems/dnd5e/dice/` (#363).
- **Ficha:** `SupabaseCharacterRepository.findById` lê pelo cliente da pessoa (RLS): a dona lê a própria; o mestre lê um personagem levado a uma mesa dele (`private.gm_reads_character`, só `pc`, dono ainda membro ativo, ficha não apagada). Salvaguardas pela classe: `effectiveSavingThrows` + `classDefaults`; características da classe e da subclasse do SRD pelo `ClassCatalog` e `matchSubclass`.
- **Mesa:** `parties.gm_id` (o mestre não é linha de `party_members`), `party_members.status = 'active'`, `party_characters` (só `pc`; sair da mesa apaga as linhas do membro). NPCs do mestre nunca estão em `party_characters`: entram só no combate (`encounter_participants`).
- **Combate:** `encounters` (uma linha por mesa, `round` 0 = preparando) e `encounter_participants.conditions` (`[{ key: 'dnd5e:srd-5.2:condition:prone', level }]`). Só o mestre lê a tabela; o jogador vê pela função `encounter_turns`, que não diz qual personagem é qual.
- **Canal:** `party:<id>` privado; escuta pela política `party_channel_listen` (mestre e membros ativos); **não há política de INSERT em `realtime.messages`** (`20261115220000_party_realtime.sql`), e um teste já prova que o broadcast de um jogador não chega ao mestre (`encounter-realtime.integration.test.ts`).
- **Service role no servidor:** o container já registra o `adminClient` (`SUPABASE_SECRET_KEY`), usado pela autenticação, pela exclusão de conta e pelo feedback. Nenhum segredo novo.

## Decisões de implementação (decisões do Claude)

1. **Como o servidor publica.** Pelo `adminClient` que o container já tem, com `channel('party:<id>', { private: true }).httpSend('roll', payload)` (REST do Realtime, sem abrir socket), e o canal é removido depois. O service role ignora o RLS de `realtime.messages`, então **nenhuma política nova** e nenhuma chave nova. Alternativas descartadas: uma função `SECURITY DEFINER` que chama `realtime.send` (precisaria de migration e qualquer cliente autenticado poderia chamá-la, o que quebra "o cliente nunca publica"); publicar pelo cliente da pessoa (exigiria política de INSERT).
2. **Leitura das condições pelo service role, depois da autorização.** O jogador não lê `encounter_participants`, e `encounter_turns` não diz de qual personagem é cada linha (dois personagens da mesma pessoa no combate ficariam iguais). Por isso a leitura é feita pelo `adminClient`, **só depois** de a rota autorizar aquele ator para aquele personagem naquela mesa, filtrada por `party_id = X` e `character_id = C`, e o resultado só vai para a resposta privada. Tudo o mais (ficha, mesa, vínculo) é lido pelo cliente da pessoa, com RLS.
3. **"Na mesma consulta".** O desenho pede que a rota confira tudo junto antes de rolar. Sem migration (sem RPC nova), a rota lê os fatos em paralelo, no mesmo passo e antes de rolar: a ficha, o mestre da mesa, o vínculo ativo de quem pede e se o personagem está em `party_characters` de X. A decisão é uma função pura (`authorizeRoll`) sobre esses fatos, testada linha por linha, e a integração prova cada linha da tabela com o banco real.
4. **NPC "levado a X".** NPCs não entram em `party_characters`. Conta como levado a X o NPC (`kind = 'npc'`) cujo dono é o mestre de X: as fichas de NPC são do mestre, para as mesas dele. Um NPC de outra pessoa nunca é levado a X.
5. **Mestre com destino `self`.** Permitido quando a ficha é dele ou quando ele é mestre de alguma mesa em que o personagem está levado (o mesmo que o RLS já deixa ler). Como `self` não fala de mesa, não há mesa errada; a linha "mestre de X, personagem só em Y, qualquer destino" é recusada com destino `party:X`.
6. **Códigos e status.** Ficha que quem pede não pode ler (ou que não existe, ou foi apagada): 404 `roll_error_character_not_found`, como as outras leituras de ficha. Ficha lida, mas destino não permitido: 403 `roll_error_forbidden`. `hidden` fora de "mestre de X com destino `party:X`": 403 `roll_error_hidden_forbidden`, antes de ler a ficha quando o destino é `self`. Fórmula, modo ou tag recusados pelo motor: 400 `roll_error_invalid_roll` com `reason` (o `code` do `DiceError`) e os detalhes. `what` desconhecido: 400 `roll_error_unknown_roll`; `action:` (etapa 3): 400 `roll_error_unsupported`; `save:`/`skill:`/`check:`/`initiative` sem personagem: 400 `roll_error_character_required`. Limite: 429 `roll_error_rate_limited` com `retryAfter` em segundos. Todos com texto em `messages/{en,pt}.json` (`common.errors`), como exige `error-codes.unit.test.ts`.
7. **Limite de uso.** Janela deslizante em memória, por instância do servidor: 60 rolagens por minuto por pessoa (desenho, seção 7). Conta todo pedido autenticado que passa pelo limite, mesmo que depois seja recusado pela autorização ou pela fórmula, e é a primeira coisa conferida (antes de qualquer leitura); o pedido recusado pelo próprio limite não conta, para quem insiste não ficar bloqueado para sempre. O mapa apaga as chaves vazias a cada uso, para não crescer. É o único estado fora do container por requisição (RULES §4), de propósito: um limite por requisição não limitaria nada. Relógio injetado nos testes.
8. **Resposta privada** (`toPrivateRoll`): `rollId` (uuid do servidor), `actorId`, `characterId`, `target` (`self` ou `party:<id>`), `hidden`, `what` normalizado, `type`, `mode`, `parts` e `markers` do motor, `total` do motor, `displayTotal` (o dano mostra no mínimo 0), `warnings` (regras e condições não aplicadas) e `published`.
9. **Evento público** (`toPublicRoll`, outra função, outro tipo): `rollId`, `actorId`, `characterId`, `what`, `type`, `mode`, `parts`, `markers`, `total`, `displayTotal`. **Sem** `warnings`, sem `target`, sem `hidden`, sem o nome do personagem (os clientes têm o nome dos personagens da mesa pelo roster; um NPC pode estar anônimo no combate). Um teste compara as duas formas pelas chaves.
10. **`published`.** `true` só quando o Realtime aceitou o evento (`202`). Com destino `self` e com `hidden` é sempre `false`, porque nada é enviado de propósito; o `target` e o `hidden` da resposta dizem por quê. Falha ou exceção ao publicar: `published: false`, sem rolar de novo (o resultado já está pronto antes da publicação; um teste prova que o gerador não é chamado de novo).
11. **Rolagem escondida nesta etapa.** Só autoriza (mestre de X, destino `party:X`) e nunca publica. A resposta é a privada completa, com `hidden: true` e `published: false`, **sem recibo**: o recibo assinado e o revelar são da #367 (etapa 5), que acrescenta o campo `receipt` a esta resposta.
12. **O `what` desta etapa.** `save:<ATR>`, `check:<ATR>` (teste de atributo puro), `skill:<perícia>` (em `kebab-case`, como no desenho: `skill:stealth`, `skill:sleight-of-hand`; a resposta devolve a forma normalizada), `initiative` e `free:<fórmula>` com a fórmula canônica (o cliente troca os aliases antes de mandar, desenho seção 1). A fórmula livre com personagem resolve as tags pela ficha; sem personagem, qualquer tag é `unknown-tag` (nunca 0). A fórmula livre não tem faixa de crítico.
13. **Partes intrínsecas pelo motor.** A soma de `save/skill/check` é montada como uma fórmula `1d20 + <tags>`, em que cada parte de `checkBonus` vira uma tag com o próprio valor e rótulo: o atributo (`DEX`, `attributes.DEX`), `PROF` (`characterHeader.proficiencyBonus`), `EXPERTISE` (`skills.expertise`), `JACK_OF_ALL_TRADES` e `REMARKABLE_ATHLETE` (rótulos novos `rolls.parts.*`). A iniciativa é `1d20 + INITIATIVE`, com o rótulo novo `rolls.parts.sheetInitiative` ("iniciativa da ficha", R3). Assim o motor faz vantagem, Talento Confiável (`minPrincipal`) e os marcadores, e as partes saem com nome.
14. **Edição e características.** A edição é a da ficha; sem edição, 2014 (`editionSource`, como na #363). As características são as da classe da ficha no SRD daquela edição, mais as da subclasse do SRD quando `matchSubclass` reconhece a subclasse escrita. As salvaguardas seguem `effectiveSavingThrows` com `classDefaults` (sem edição, só as marcadas à mão, como a ficha mostra).
15. **Condições: "combate ativo".** Vale o combate da mesa X enquanto ele existe (preparando ou em andamento): uma condição marcada já na preparação também afeta a rolagem. Um NPC pode ser vários participantes (três goblins, uma ficha): avisam as condições de todos, cada uma uma vez (o maior nível da exaustão).
16. **Condições: o que afeta cada rolagem.** Tabela por edição em `dnd5e/condition-effects.ts`, conferida no texto de `conditions.json` de cada fonte. A edição é a da chave da condição (`srd-5.1` ou `srd-5.2`), não a da ficha. O aviso é `{ code: 'condition-not-applied', condition, level?, effect }`, com `effect` em `disadvantage`, `advantage`, `auto-fail`, `may-fail` (testes que dependem de ver ou ouvir) ou `penalty` (com `value`, a Exaustão de 2024: −2 por nível em todo teste de d20). A fórmula livre com d20 principal lista toda condição que afeta algum d20 (`effect: 'may-affect'`), porque não se sabe o que ela é; sem d20 principal, nenhuma.

    | Condição                                         | 2014                                                              | 2024                                          |
    | ------------------------------------------------ | ----------------------------------------------------------------- | --------------------------------------------- |
    | Cego                                             | teste de atributo: pode falhar (visão)                            | igual                                         |
    | Surdo                                            | teste de atributo: pode falhar (audição)                          | igual                                         |
    | Exaustão                                         | nível 1+: desvantagem em teste (e iniciativa); 3+: em salvaguarda | −2 × nível em teste, salvaguarda e iniciativa |
    | Amedrontado                                      | desvantagem em teste e iniciativa                                 | igual                                         |
    | Envenenado                                       | desvantagem em teste e iniciativa                                 | igual                                         |
    | Paralisado, Petrificado, Atordoado, Inconsciente | falha automática em salvaguarda de FOR e DES                      | igual                                         |
    | Contido                                          | desvantagem em salvaguarda de DES                                 | igual                                         |
    | Incapacitado                                     | nada nesta etapa                                                  | desvantagem na iniciativa                     |
    | Invisível                                        | nada nesta etapa                                                  | vantagem na iniciativa                        |
    | Enfeitiçado, Agarrado, Caído                     | nada nesta etapa (afetam ataque ou outra criatura)                | igual                                         |

    Os efeitos em ataque (Cego, Caído, Contido, Agarrado, Invisível…) entram com as ações, na #365.

17. **Avisos das regras.** Os códigos de `checkBonus` (`jack-of-all-trades-initiative`, `remarkable-athlete-initiative`, `remarkable-athlete-advantage`) vão como estão para `warnings`. O texto é da #366.

## Fora desta issue

- Recibo e revelar (#367). Telas, histórico e rolagem local (#366). Ações, itens equipados e ataque/dano (#365).
- Repetir a publicação de um resultado (desenho, seção 7: fora da v1).
- Ouvir o evento `roll` no cliente: `usePartyChannel` não muda; a #366 assina o evento e deduplica pelo `rollId`.

## Aceite da #364 → tarefa

| Aceite                                                                                   | Onde                                                                                                  |
| ---------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| Cliente continua sem publicar no canal (sem INSERT em `realtime.messages`)               | Task 5: integração (um membro manda `roll` por socket e por REST; ninguém recebe). Nenhuma migration. |
| Cada linha da tabela de autorização tem teste, inclusive quem saiu e personagem retirado | Task 2 (função pura, linha por linha) e Task 5 (rota com o banco real, linha por linha)               |
| Rolagem escondida nunca aparece no canal                                                 | Task 4 (o publicador não é chamado) e Task 5 (quem escuta não recebe)                                 |
| O evento público não leva avisos de condições                                            | Task 3 (comparação das duas formas) e Task 5 (evento recebido sem `warnings`, resposta com o aviso)   |
| Falha ao publicar não gera nova rolagem                                                  | Task 4 (gerador consumido uma vez, `published: false`)                                                |

## Tarefas

A issue é um PR (regra do épico); as tarefas são commits dentro dele, cada uma com os testes primeiro (TDD).

### Task 1: limite de uso e pedido da rota

- [x] Teste primeiro (`rate-limit.unit.test.ts`): 60 passam, o 61º na mesma janela é recusado com `retryAfter`; depois de um minuto do primeiro, volta a passar; pessoas diferentes não se afetam; chaves vazias somem do mapa.
- [x] `domain/rate-limit.ts`: `SlidingWindowLimiter`, relógio injetado.
- [x] `domain/RollError.ts` com os códigos da decisão 6 e as mensagens em `en` e `pt`; `error-codes.unit.test.ts` passa a listá-los.
- [x] `interfaces/rolls.schemas.ts`: corpo `{ characterId?, target, what, mode, hidden? }` com teste do que é recusado.

### Task 2: autorização (função pura)

- [x] Teste primeiro (`roll-authorization.unit.test.ts`): uma linha de teste por linha da tabela da seção 7, mais membro que saiu, personagem retirado, NPC do mestre, NPC de outra pessoa, `hidden` em cada combinação.
- [x] `domain/roll-authorization.ts`: `authorizeRoll(request, facts)`.

### Task 3: as duas formas do resultado

- [x] Teste primeiro (`roll-views.unit.test.ts`): a resposta privada leva os avisos; o evento público não leva `warnings`, `target`, `hidden` nem nome; as partes e o total são os mesmos nas duas.
- [x] `domain/roll-views.ts`: `toPrivateRoll` e `toPublicRoll`, funções separadas com tipos separados.

### Task 4: rolador de D&D e caso de uso

- [x] Teste primeiro (`dnd5e-roller.unit.test.ts`): `save:DEX` com e sem proficiência da classe; `skill:stealth` com especialização; `check:STR`; Talento Confiável; Bardo 2014 com meia proficiência; iniciativa da ficha com o aviso do Pau para Toda Obra de 2014; fórmula livre com e sem tags; `what` desconhecido e `action:`; condições por edição (tabela da decisão 16).
- [x] `dnd5e/condition-effects.ts`, `dnd5e/dnd5e-roller.ts`.
- [x] Teste primeiro (`roll.use-case.unit.test.ts`, com portas falsas): ordem limite → `hidden` → fatos → autorização → condições (só com mesa e personagem) → rolar → publicar; `hidden` nunca chama o publicador; falha do publicador dá `published: false` e o gerador não é consumido de novo; `DiceError` vira `roll_error_invalid_roll`.
- [x] `application/roll.use-case.ts`, portas em `domain/`, infraestrutura Supabase (`supabase-roll-facts.repository.ts`, `supabase-party-conditions.repository.ts`, `supabase-roll-publisher.ts`), `index.ts`, `interfaces/rolls.api.ts`, registro no container e em `getApi`, `app/api/rolls/route.ts` com teste de rota (`route.unit.test.ts`, `@api` falso).

### Task 5: integração com o banco real

- [x] `app/api/rolls/route.integration.test.ts`: chama a rota de verdade com a sessão de cada pessoa (cookies de um cliente logado; `next/headers` já é falso no setup), banco de teste e Realtime:
  - uma linha por linha da tabela da seção 7, mais membro que saiu e personagem retirado da mesa;
  - `hidden` do mestre: 200, `published: false`, quem escuta não recebe; `hidden` de jogador: 403;
  - evento recebido por um membro com a forma pública, sem `warnings`, e a resposta de quem rolou com o aviso da condição;
  - um membro tenta publicar `roll` pelo socket e por REST: ninguém recebe.
- [x] `test/helpers/signed-in-client.ts` devolve também os cookies da sessão (só acréscimo).

### Task 6: docs e conferência

- [x] `docs/INDEX.md`: este plano na tabela e a linha "Dados e rolagens" com a rota.
- [x] `npm run lint`, `npx tsc --noEmit`, `npm run knip`, unitários completos, integração pela fila.
- [x] Revisão independente; achados conferidos e corrigidos aqui.

## Na execução (08/12)

- **Quem não lê a ficha recebe 404, não 403** (decisão 6, confirmada no banco): a ficha é lida pelo cliente da pessoa (RLS), então o colega de mesa, quem é de fora, o jogador com o NPC do mestre, o mestre de outra mesa e o mestre depois que o personagem saiu da mesa dele não "veem" a ficha e recebem `roll_error_character_not_found`. O 403 `roll_error_forbidden` fica para quem lê a ficha mas não pode rolar ali (o dono com a ficha não trazida, o dono que saiu da mesa ou ainda não é membro ativo, a fórmula livre de quem é de fora). Assim a rota não confirma que uma ficha existe para quem não a lê. Cada caso tem teste em `route.integration.test.ts`.
- **Classe lida pelo id** (decisão do Claude): o rolador procura a classe da ficha pelo id (sem espaços, em minúsculas), como `update-character`. Uma ficha antiga com a classe em texto livre ("Bardo") fica sem as salvaguardas e as características da classe na rolagem, como já fica na ficha.
- **Falha ao publicar** é testada no caso de uso (`roll.use-case.unit.test.ts`): o publicador falso falha, a resposta volta com `published: false` e o gerador não é consumido de novo. No banco real não há como derrubar só o Realtime sem derrubar o teste.

## Revisão de segurança (08/12)

Revisão independente pedida pela dona, só de segurança, sobre os 21 pontos dela (autenticação antes de tudo, tabela da seção 7 inteira, membro que saiu, personagem retirado, mestre × jogador, `hidden`, as duas formas, condições, service role, nada mecânico vindo do cliente, publicação só pelo servidor, limites, falha ao publicar, nada gravado, mudanças durante a rolagem). Sem defeito crítico.

- **Corrigido:** o evento público levava o id da ficha do NPC do mestre, que os jogadores não leem (para eles a ficha não existe, 404). Agora o evento leva `characterId: null` quando a ficha é NPC; a resposta privada continua com o id. Testes: `roll-views.unit.test.ts` e "NPC do mestre em público" na integração.
- **Aceito e registrado (plataforma):** o Realtime confere a política `party_channel_listen` quando o socket entra no canal. Quem sai ou é tirado da mesa e deixa a aba aberta continua ouvindo os eventos `roll` públicos até reconectar ou renovar o token. Antes desta etapa o canal só levava avisos vazios; agora leva o resultado público (quem, o que, dados e total, nunca avisos nem rolagem escondida). Desconectar o socket de outra pessoa ao tirá-la da mesa fica como melhoria para a #366, que assina o evento no cliente.
- **Aceito e registrado (janela entre ler e publicar):** a rota lê os fatos, rola e publica sem transação. Uma mudança de vínculo nesse intervalo de milissegundos deixa sair uma rolagem pública a mais. Impacto baixo; nada é gravado.
- **Sem efeito hoje:** as condições são lidas sem olhar a `visibility` do participante. O participante de jogador é sempre `visible` (restrição `encounter_participants_player_plain`), e NPC oculto só é rolado pelo mestre, que vê tudo; então o aviso privado não revela nada escondido.
- **Limite de uso:** por instância e de melhor esforço (decisão 7); o cadastro é aberto, então não segura abuso distribuído.

## Riscos para as próximas etapas

- **#366:** o cliente precisa assinar o evento `roll` no `usePartyChannel` (hoje só `party`, `chest`, `encounter`), deduplicar pelo `rollId` e traduzir os rótulos `rolls.parts.*` e os códigos de aviso.
- **#367:** o recibo entra na resposta privada da rolagem escondida (decisão 11); o revelar publica pelo mesmo publicador.
- **Várias instâncias:** o limite é por instância (decisão 7); se aparecer abuso, um limite com armazenamento vira trabalho próprio (desenho, seção 7).
