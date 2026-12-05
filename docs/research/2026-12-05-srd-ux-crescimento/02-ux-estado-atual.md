Stream: UX — estado atual do app · Date: 2026-12-05 · Model: sonnet

# UX — estado atual do app (rolagem, salvaguardas/perícias, telas, tempo real)

Medido do código na worktree `engineering-issues-1693aa` (branch `research/noite-srd-ux-crescimento`, HEAD `229fddfc`). Nada foi executado: só leitura de código, docs e `gh issue list`.

## Findings

### 1. Rolagem de dados: não existe

1. **Não há rolador de dados.** Busca por `dice|d20|roll|rolar|rolagem|advantage|vantagem|desvantagem` (com `\b`) em `src/`, `shared/`, `lib/`, `app/` só acha: dados de vida (`shared/systems/dnd5e/hit-dice.ts`, `RestChecklist.tsx:24`, `rest-recovery.ts`), o ícone `dice-fire` (`GlobalHeader.tsx:36`, `FooterContent.tsx:197`, só decoração), a string de dano de itens (`item.repo.ts:20` `damage: { dice: string; type }`; `ItemDetails.tsx:36` mostra `"1d6 piercing"` como texto) e o regex `DICE` do schema de item (`shared/systems/dnd5e/content/item.schema.ts:28-29`). Nenhum acha geração de número aleatório de jogo: o único `Math.random` fora de teste é a frase de loading (`src/frontend/hooks/useThematicLoading.ts:31`).
2. **Nada rola a partir da ficha**: salvaguarda, perícia, teste de atributo, ataque, dano e iniciativa são só números ou campos. Iniciativa é um campo numérico digitado à mão (`CombatStatsSection.tsx:101-110`, `onValueChange={(initiative) => update({ initiative })}`; schema `characters.schemas.ts:128`). Na mesa, o jogador também digita a iniciativa (`encounter-commands.ts:37` `setMyInitiative`, `combat.schemas.ts:18` aceita -10..99).
3. **Sem vantagem/desvantagem** e **sem breakdown de rolagem** (não há rolagem). Não há histórico, log por sessão ou por mesa, persistência nem envio em tempo real de rolagens: nenhuma tabela, rota `app/api/*` (account, auth, characters, conditions, content, cron, health, images, items, parties, profile, spells) ou evento de canal para isso.
4. **Ataque e dano também não existem como cálculo.** `spellAttackBonus` é um campo livre (`DnD5eCharacter.ts:51,90`; schema `characters.schemas.ts:156` int -100..100), não derivado. Nenhum componente calcula "bônus de ataque de arma" nem CD de magia (grep `spellSaveDC|saveDc` sem resultado em componentes). O dano de arma só existe como texto em itens.
5. **O texto de Combate Simplificado marca o campo "dados de NPC" como algo escondido do jogador, não como rolagem** (`docs/superpowers/specs/2026-11-09-combate-simplificado-design.md:32`). O único "rolar" do domínio é a morte de NPC a 0 PV (`Encounter.ts:12`, comentário "rolls death saves"), e é uma escolha do mestre, não uma rolagem do app.
6. **A vitrine pública não promete rolagem.** "Em breve" lista: Mecânicas de classe, Sessões e calendário, Mais sistemas e idiomas, Homebrew (`messages/pt.json`, `features.planned.*`). Rolagem/log não aparece nem como plano.

### 2. Como salvaguardas e perícias são mostradas

7. **O modificador é calculado só em `shared/systems/dnd5e/calculations.ts`**: `getModifier` = `floor((v-10)/2)` (`:3-5`), `getProficiencyBonus` = `2 + floor((nível-1)/4)` (`:10-12`), `calculateSkillValue` (`:30-43`, proficiência, e o dobro com especialização), `calculateSavingThrow` (`:45-53`). Chamados só por `SavingThrowsSection.tsx:58` e `SkillsSection.tsx:44`.
8. **Só dois termos entram na soma: modificador e proficiência.** Não há outros bônus (itens, magias, auras). Existe `getHalfProficiencyBonus` (`calculations.ts:19-28`, Pau-pra-toda-obra do Bardo etc.), mas **nenhum componente o chama** (grep fora de teste só acha a definição): o bônus de meia proficiência e o Talento Confiável (`class-sheet-coverage.md:238`, "informativo") não chegam à ficha.
9. **A UI mostra só o total, sem explicar a soma por linha.** Salvaguarda: `+N` em fonte mono (`SavingThrowsSection.tsx:101-109`); o comentário `:99-100` diz que se removeu o tooltip por linha porque só abria no hover e que o `hint` do título explica ("d20 + modificador do atributo + proficiência, se marcada", `messages/pt.json` `savingThrows.hint`). Perícia: o `Hint` por linha explica a perícia e o atributo usado, não a soma (`SkillsSection.tsx:94-100`); o total é `+N` (`:101-111`). Nenhuma linha mostra "mod +3, prof +2".
10. **Tocar no nome alterna proficiência** (salvaguarda: `:70-85`; perícia: nenhuma → proficiente → especialização → nenhuma, `SkillsSection.tsx:53-64`). Ou seja, o gesto principal da linha já é editar, não rolar: um rolador teria de ocupar o valor (`+N`) ou um botão novo.
11. **Mobile.** Salvaguardas: uma coluna, linha com alvo inteiro clicável "para ser fácil de acertar no celular" (`SavingThrowsSection.tsx:48,69`). Perícias: `grid-cols-1 sm:grid-cols-2` (`SkillsSection.tsx:124`), valor `w-6` fixo à direita. O `Hint` foi feito para toque (`hint.tsx:21`, "on hover or on tap: touch screens have no hover"). Sem medir em viewport real (ver Limitações).
12. **Salvaguarda segue a classe**: proficiência efetiva vem de `effectiveSavingThrows(...)` (`SavingThrowsSection.tsx:31`), com botão "voltar ao que a classe diz" (`:86-98`). Dados salvos por quem joga não são reinterpretados (regra da Rebeca, memória `existing-sheets-untouched`).

### 3. Modos de uso, telas e tempo real

13. **Rotas principais** (`find app/[locale] -name page.tsx`):

- Públicas: `/` , `/features`, `/login`, `/register`, `/forgot-password`, `/terms`, `/privacy`, `/support`, `/delete-account`, `/maintenance`.
- Demo sem conta (grupo `(demo)`): `/demo`, `/demo/npcs`, `/demo/inventory`, `/demo/characters/[id]` (+ `inventory`, `lore`, `spells`). A demo é um catálogo fixo (`usePartyChannel.ts:67-68`: "there is no channel to listen to").
- Logado `(app)/(dashboard)`: `/characters`, `/characters/new`, `/characters/npcs`, `/enemies`, `/settings`, `/settings/profile`, `/parties`, `/parties/join/[code]`.
- Ficha por sistema: `/system/[system_name]/character/[id]` com subrotas `inventory`, `lore`, `spells`, `appearance` (Grimório vive em `spells`; mochila em `inventory`).
- Mesa: `/parties/[partyId]` (visão geral), `/combat`, `/journal`, `/inventory` (baú da mesa), `/settings`; ficha de personagem dentro da mesa: `/parties/[partyId]/characters/[id]` (+ `inventory`, `lore`, `spells`).
- Dev: `/dev/grimoire` (laboratório de efeitos).

14. **Abas da mesa** (`PartyTabs.tsx:24-27`): `overview`, `combat`, `journal`, `chest`; barra superior em `md+` e barra inferior no celular (`:88`, `:115`).
15. **Papéis.** Jogador e mestre (GM) usam a mesma mesa: combate tem `GmCombatPanel.tsx` e `PlayerCombatPanel.tsx`; o mestre vê tudo e o jogador só o seu (`Encounter.ts:24`, "no initiative, HP or AC of anyone but their own"; regra de servidor em `2026-11-06-personalizacao-e-combate-decisoes.md:68`: dado oculto nunca chega ao navegador). A mesa tem eleição de mestre (`PartyGmClaim.tsx`, tabelas `party_gm_claims` e `party_gm_claim_votes` em `20261115220000_party_realtime.sql:69-73`). Ficha em modo leitura quando vista por outro (`useSheetSource.ts:13,46,57` `readOnly`).
16. **Diário** é um Google Docs embutido (`PartyJournal.tsx:17`, "embedded on a wide screen; on a narrow one, the button to open"), com link em `JournalSettings.tsx`; não há texto interno do app para reaproveitar como log.
17. **Tempo real existe e é o do Supabase Realtime, mas só como "aviso vazio".** O banco dispara `realtime.send('{}'::jsonb, 'party', 'party:<id>', true)` por gatilho (`database/migrations/20261115220000_party_realtime.sql:19-35`, `private.notify_party()`; e `20261101024852_encounter_realtime.sql` para o combate). O cliente (`usePartyChannel.ts:75-84`) assina o canal privado `party:${partyId}` com `setAuth()`, escuta 3 eventos (`encounter`, `party`, `chest`, `:20-31`) e **refaz o fetch pela API** ("nobody receives what they may not see", `:44-45`). Sem payload, reconexão refaz tudo (`:84-88`), `live` esconde estado desatualizado quando offline (`:96-108`).
18. **Consequência para um log de rolagem compartilhado:** o desenho existente favorece (a) uma tabela `party_rolls` + gatilho que chama `realtime.send` com um 4º evento (`roll`) no mesmo canal e entrada nova em `notices()` (`usePartyChannel.ts:16-27`), e refetch por API que filtra visibilidade (rolagem do mestre oculta, por exemplo); ou (b) `broadcast` com payload, que o código hoje evita de propósito. A opção (a) herda autorização, reconexão e offline já prontos. Não existe hoje nenhuma tabela de rolagem para migrar.
19. **Regra de migrations** (`docs/INDEX.md`, RULES_REFERENCE §9): só acrescentam; uma tabela nova de rolagens é compatível. O Supabase está no plano Free sem backup/PITR (memória `supabase-free-plan`, 03/12); o volume de um log precisa de retenção/limite.

### 4. Docs, planos e issues sobre rolagem, log e ações rápidas

20. **Nenhum doc planeja rolagem, log ou ação rápida.** `grep -riwE "roll|rolar|rolagem|dice|d20" docs` só dá falsos positivos (rolagem de tela, "dados" = data) e as menções de regra de classe que cabem a rolagem de mesa: Força Indomável "Piso em teste de FOR; rolagem de mesa" (`class-sheet-coverage.md:79`), Talento Confiável "d20 abaixo de 10 vira 10" (`:238`), Ki "+4 ao rolar iniciativa" (`:160`), "rolar ou média" de PV por nível como pendência (`:51`). Estas últimas são **precondições** de qualquer rolador: ele teria de conhecê-las.
21. **Issues** (`gh issue list --state all --search dado|rolagem|dice|log`): nenhuma é sobre rolador. Resultados são todos falsos positivos (#205 Descanso, #283 Inspiração/Inspiração Heroica na ficha, #297, #213, #175 Mecânicas de classe, #306 e2e). **#283 (Inspiração Heroica)** é a mais próxima: Inspiração dá vantagem/rerrolagem, hoje só como contador/estado na ficha, sem mecânica.
22. **"Ação rápida" só existe no Grimório**: `SpellQuickAction.tsx` (`src/frontend/components/character/spells/spell-card/parts/`), não na ficha de atributos. O sinal visual do tema inclui o ícone `dice-fire`, que a UI já usa como marca, então "dado" já é parte da identidade visual.
23. **O roadmap vive no GitHub Project 1, não nos docs** (`docs/INDEX.md`, "Processo"); status/prioridade não aparecem no repositório e não foram lidos aqui (ver Limitações).

## Sources

- Código: `shared/systems/dnd5e/calculations.ts`; `src/frontend/components/character/stats/{SavingThrowsSection,SkillsSection,CombatStatsSection}.tsx`; `src/frontend/hooks/usePartyChannel.ts`; `src/frontend/components/party/{PartyTabs,PartyJournal}.tsx`; `src/frontend/components/combat/*`; `src/backend/contexts/combat/{domain/Encounter.ts,application/encounter-commands.ts,interfaces/combat.schemas.ts}`; `src/backend/contexts/characters/{domain/entity/DnD5eCharacter.ts,interfaces/characters.schemas.ts}`; `database/migrations/20261115220000_party_realtime.sql`, `20261101024852_encounter_realtime.sql`, `20261103120000_party_journals.sql`; `app/[locale]/**/page.tsx`; `messages/pt.json`.
- Docs: `docs/INDEX.md`, `docs/class-sheet-coverage.md`, `docs/superpowers/specs/2026-11-09-combate-simplificado-design.md`, `docs/superpowers/specs/2026-11-06-personalizacao-e-combate-decisoes.md`.
- `gh issue list --state all --search` (somente leitura), 4 consultas: dado/roll/dice/rolagem, dice, rolagem, log.

## Limitations

- Só leitura estática: **não abri o app nem medi o layout mobile**; as afirmações de mobile (11) vêm de classes Tailwind e comentários, não de screenshot.
- Não li `.agents/rules/MAP_AND_STRUCTURE.md`, `docs/revisao-telas/README.md` e `componentes-e-design-system.md` por inteiro (o escopo era a lista de perguntas); a conformidade de um rolador com os tokens/tipografia (`text-label`, `text-caption`...) fica sem checar. `.codegraph/` não existe no repositório, então não usei `codegraph`.
- A busca por "roll" foi feita com `\b`/`-w` para filtrar `scroll`; grafias fora do padrão (ex.: `rollar`, `d6` sem nome) podem ter escapado, mas o regex de dado `DICE` achou o único uso de notação XdY.
- Não li o GitHub Project 1 (Status/Priority) nem issues fechadas além das da busca; uma issue intitulada sem as palavras buscadas pode existir. O servidor MCP do GitHub falhou na conexão; usei `gh` CLI.
- Não li as policies RLS do canal `party:*` nem o `encounter_realtime.sql` por inteiro; (18) assume que a autorização de canal por mesa pode ser reaproveitada.
- Não verifiquei o `AttributeCard`/`AttributesSection` por completo (só que o modificador vem de `getModifier`), nem a ficha em modo demo.

## Confidence per finding

| Finding                        | Confiança                     | Por quê                                                                       |
| ------------------------------ | ----------------------------- | ----------------------------------------------------------------------------- |
| 1, 2, 3 (sem rolador, sem log) | Alta                          | grep em todo o código de produção, mais lista de rotas e de APIs              |
| 4 (sem ataque/dano calculado)  | Média-alta                    | grep por nomes; um cálculo com outro nome poderia escapar                     |
| 5, 6                           | Alta                          | linhas citadas lidas                                                          |
| 7, 8, 9, 10                    | Alta                          | código lido por inteiro nas duas seções                                       |
| 11 (mobile)                    | Média                         | só classes CSS, sem render                                                    |
| 12                             | Alta                          |                                                                               |
| 13, 14, 15                     | Alta (rotas) / Média (papéis) | rotas por `find`; papéis inferidos de nomes de componentes e comentários      |
| 16                             | Alta                          |                                                                               |
| 17                             | Alta                          | hook e migration lidos                                                        |
| 18                             | Média                         | é uma inferência de desenho, não um fato do código; RLS do canal não foi lido |
| 19                             | Média                         | regra citada do INDEX e da memória do usuário, não revalidada                 |
| 20, 21                         | Média-alta                    | busca textual e `gh`; sem leitura do Project                                  |
| 22, 23                         | Média                         |                                                                               |

## Unresolved questions

1. **Prioridade de produto:** rolar dentro do app é objetivo, ou o app é "ficha + mesa" e a mesa rola em dados físicos/Discord? O Project 1 e a conversa com a Rebeca decidem; não há doc.
2. **Onde o resultado mora:** descartável na ficha, ou log por mesa (exigiria tabela, retenção e visibilidade GM/jogador, ver 18-19)? Rolagem de mestre oculta deve seguir a regra "dado oculto nunca chega ao navegador" (`personalizacao-e-combate-decisoes.md:68`).
3. **Bônus além de mod + proficiência:** o breakdown correto precisa de meia proficiência (existe `getHalfProficiencyBonus` sem uso), Talento Confiável, bônus de item, CA/condições (Exaustão: −2 por nível em 2024, hoje só dado, "A ficha e o combate ainda não o usam"). Quais entram numa primeira versão?
4. **Sem edição na ficha:** a ficha sem edição cai em 2014 (`INDEX.md`); o rolador e a Exaustão/Vantagem diferem por edição. Aceitar essa regra?
5. **Gesto no celular:** tocar no nome já alterna proficiência (finding 10). Rolar seria no valor `+N`, em botão, ou em modo "jogo" separado do modo "editar"?
6. **Sorteio:** aleatoriedade no cliente (`crypto.getRandomValues`) basta, ou o log compartilhado exige sorteio no servidor para ser confiável perante a mesa?
7. **Demo e leitura:** a ficha em `readOnly` e a demo (`/demo`) devem permitir rolar? A demo não tem canal, então só local.
