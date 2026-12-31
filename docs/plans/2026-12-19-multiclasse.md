# Multiclasse na ficha

**Estado:** MULTI-D1 a D4 aprovadas pela Rebeca em 19/12/2026. Fases 1 e 2 entregues no mesmo dia (#470); fase 3 em 24/12/2026. Da fase 4, entrou em 24/12 a Magia de Pacto com os níveis separados; faltam a tabela combinada, a origem de cada magia e a CD por classe, no [plano da fase 4](2026-12-28-multiclasse-magias.md) (28/12, espera aprovação).

## O problema

A ficha tem um campo `class` de texto livre e um `level` só. "Ladino/Mago" é entendido assim:

- `matchClassId` pega a **primeira** classe do texto; `matchClassIds` acha todas e só serve para avisar (`multiclass: true`).
- `sheetRules` (`shared/systems/dnd5e/dice/sheet-roll.ts`) dá as características da primeira classe no **nível total**. Um "Ladino/Mago" de nível 11 ganha Talento Confiável (que pede Ladino 11 em 2014 e 7 em 2024), mesmo sendo Ladino 1 / Mago 10. Vale igual para Pau pra Toda Obra, Atleta e a faixa de crítico do Campeão.
- Caixinhas de recurso, dado de vida e proficiências também seguem só a primeira classe.
- A ficha **não tem como saber** o nível de cada classe. Nenhuma conta corrige isso; falta o dado.

O que já existe: `classes.json` com características por nível nas duas edições, `rules.json` com o texto e as tabelas da Multiclasse (SRD-D3), chaves de recurso com a classe no nome (`class:<classe>:<id>`) e escolhas com a classe na chave (`<edição>/<classe>/<escolha>`). Essas chaves já aguentam várias classes.

## O dado

Campo novo e opcional em `system_data`, sem coluna nova:

```ts
/** Só quando a pessoa separou os níveis. A primeira é a classe inicial. */
classLevels?: { classId: ClassId | `custom:${string}`; name?: string; level: number; subclass?: string }[];
```

- **Ausente = ficha de hoje**, igual em tudo. Nenhuma ficha é convertida sozinha e o texto de `class` não é reinterpretado.
- `level` continua sendo o nível total. Salvar `classLevels` grava `level` como a soma, na mesma escrita; mudar só o `level` numa ficha separada vira pendência ("em qual classe entrou o nível?"), nunca um chute.
- `class` continua sendo o texto mostrado e buscado. Com `classLevels`, o app o escreve ("Ladino 3 / Mago 5"), e quem lê a ficha sem conhecer o campo (mesa, combate, demo, app antigo durante o deploy) continua funcionando.
- Classe fora do SRD entra com `custom:` e nome: conta no nível total e não dá característica nenhuma.
- `subclass` sai do campo único só na ficha separada; o antigo fica como está.

**Por que não uma tabela ou coluna:** a ficha é salva inteira, com uma revisão só; uma tabela à parte pediria RLS, revisão e duplicação próprias sem nada em troca. **Por que não ler os níveis do texto** ("Ladino 3/Mago 5"): é adivinhar o que a pessoa digitou. Serve para **sugerir** os números no convite, nunca para aplicar.

## As regras, por parte

Uma função só, `classesOf(sheet)`, devolve `{ content, level, subclass }[]`. Sem `classLevels`, devolve uma entrada: a primeira classe no nível total, como hoje. Todo mundo que lê `classId` passa a ler dela.

| Parte                        | Com os níveis separados                                                                                                                                   |
| ---------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Bônus de proficiência        | nível total (não muda)                                                                                                                                    |
| Características por nível    | as de cada classe no nível **dela**; duas meias proficiências não se somam, vale a maior (já é assim)                                                     |
| Faixa de crítico do Campeão  | nível de Guerreiro                                                                                                                                        |
| Recursos                     | os de cada classe no nível dela. Canalizar Divindade: 2014 não soma usos, só um nível de classe que dá uso a mais; 2024 segue a descrição de cada classe  |
| Dados de vida                | um grupo por tipo de dado; gastos por tipo (`hitDice` ganha `spentByDie?`, o `spent` de hoje continua valendo na ficha não separada)                      |
| PV máximo                    | continua o número da pessoa; nível 1 cheio só na classe inicial                                                                                           |
| Salvaguardas                 | só da classe inicial                                                                                                                                      |
| Proficiências                | todas da inicial; das outras, só as da tabela "Multiclassing Proficiencies" (2014) ou da descrição da classe (2024). Precisa entrar como dado estruturado |
| Defesa sem Armadura, CA      | uma fórmula por vez: a maior, com a fonte à vista; em 2014 a Defesa sem Armadura não é ganha duas vezes                                                   |
| Ataque Extra                 | não se soma                                                                                                                                               |
| Pré-requisitos (atributo 13) | aviso, sem bloquear                                                                                                                                       |

### Magias

- **Uma classe conjuradora só:** a tabela dela, no nível dela.
- **Duas ou mais com Conjuração:** tabela combinada. Completas somam o nível inteiro; meias somam metade, **para baixo em 2014 e para cima em 2024**. A tabela e o arredondamento saem de `rules.json`, conferidos no PDF de cada edição.
- **Magia de Pacto fica fora da soma** e mantém os espaços próprios (decisão FICHA-5, branch `feat/magia-de-pacto`). Os dois tipos podem conjurar magias um do outro, então a lista de círculos disponíveis é a união dos dois: a mesma função de `castLevels` usada pelo seletor e pelo servidor.
- **Atributo e CD por classe.** Cada magia precisa dizer de que classe veio: coluna opcional `source_class` em `character_spells`, vazia = não sabe. Com mais de uma classe conjuradora e magia sem origem, vale o comportamento de hoje (atributo salvo na ficha, ou pergunta). É a mesma coluna que a FICHA-6 pede para as fontes adicionais.
- **Preparadas e conhecidas:** contagem por classe, cada uma como se fosse de classe única.

## Fases

1. **Leitura única** (feita em 19/12): `classesOf` e os leitores passando por ela, sem campo novo e sem mudar número nenhum. Testes de caracterização antes.
2. **Separar níveis** (feita em 19/12): o campo, o convite na ficha com mais de uma classe no texto, características, crítico e recursos por classe. Resolve o erro de hoje.
3. **Dados de vida por tipo e proficiências da segunda classe.**
4. **Magias:** tabela combinada, origem por magia, CD por classe. Depois da Magia de Pacto.
5. **Criação e subida de nível** com segunda classe.

## Como ficaram as fases 1 e 2 (decisões do Claude, a conferir)

- A leitura única está em `shared/systems/dnd5e/class-levels.ts` (`classesOf`, `mainClassOf`, `isMulticlass`). Salvaguardas, dado de vida, proficiências, escolhas e a busca de magias seguem a classe inicial; características, crítico, artes marciais do Monge, recursos e Canção do Descanso seguem cada classe no nível dela.
- O convite fica no cabeçalho da ficha e diz como ela conta hoje. A janela "Níveis por classe" sugere os números do texto só quando eles somam o nível da ficha. Vai para o rascunho e entra no Salvar, como qualquer edição.
- Desde 30/12, a ficha de uma classe só tem o botão "Adicionar classe" embaixo do campo Classe. A janela abre com a classe da ficha no nível dela e uma linha nova no nível 1: o nível total sobe um, como na regra, e aparece antes de aplicar. Antes, só dava para chegar à janela escrevendo duas classes no texto.
- De 2 a 6 classes, cada uma do SRD uma vez só, até 20 níveis somados.
- Se o nível total e a soma não batem (uma página antiga mudou só o nível), a ficha avisa e pede em qual classe está a diferença; as características seguem os níveis por classe já salvos.
- Pré-requisitos (MULTI-D2): a janela diz o atributo que falta e deixa aplicar.
- Canalizar Divindade em 2014 mostra uma caixinha só, a da classe com mais usos; em 2024, uma por classe.
- Um nome de classe que o app não reconhece no texto (sueco) é escrito em inglês ("Wizard 5"), para quem lê só o texto ainda achar a classe.
- **Ainda como antes, até o resto da fase 4:** Defesa sem Armadura só com a CA à mão em ficha de várias classes; espaços de magia comuns à mão (a tabela combinada não entrou). A Magia de Pacto já conta pelo nível de Bruxo quando os níveis estão separados (abaixo).

## Até lá

Uma ficha com duas classes no texto continua recebendo as características da primeira no nível total. Opção pequena, se a Rebeca quiser antes da fase 2 (**MULTI-D3**): quando `multiclass` é verdadeiro, mostrar na Batalha "níveis por classe não separados: as características contam como se tudo fosse Ladino".

## Compatibilidade e testes

- Sem migration até a fase 4 (a coluna de `character_spells`, só adição). `private.character_sheet_fields` já conta `system_data`, então `classLevels` sobe a revisão sozinho; `spentByDie` precisa entrar como estado de jogo, como foi com `spent`.
- Voltar a juntar os níveis apaga só `classLevels`; recursos e escolhas ficam guardados pelas chaves.
- **Caracterização:** todas as fichas da demo e as 12 classes × 20 níveis × 2 edições dão os mesmos números antes e depois da fase 1.
- **Tabela de casos** por edição, do texto do SRD: Guerreiro 3/Ladino 2 (+3), Paladino 5/Clérigo 5 (5d10 e 5d8), Clérigo 6/Paladino 4 (dois usos), Patrulheiro 4/Feiticeiro 3 (2024: nível 5 de conjurador), Ladino 1/Mago 10 (sem Talento Confiável).
- **Propriedade:** soma dos níveis = `level`; nenhuma classe dá característica acima do nível dela.
- Servidor e tela pela mesma função, como as rolagens já fazem.

## Decisões para a Rebeca

Aprovadas em 19/12/2026, com as recomendações. A Magia de Pacto já entrou (#445), então a MULTI-D4 está cumprida e as fases 1 e 2 são a próxima coisa da ficha: por isso o aviso da MULTI-D3 não entra.

| ID       | Pergunta                                                                   | Recomendação                                              |
| -------- | -------------------------------------------------------------------------- | --------------------------------------------------------- |
| MULTI-D1 | Guardar os níveis em `classLevels`, opcional, sem converter ficha nenhuma? | sim                                                       |
| MULTI-D2 | Pré-requisitos de atributo: bloquear ou avisar?                            | avisar                                                    |
| MULTI-D3 | Mostrar o aviso na Batalha antes da fase 2?                                | sim, se a fase 2 não for a próxima coisa da ficha         |
| MULTI-D4 | As fases 1 e 2 entram antes ou depois da Magia de Pacto?                   | depois: ela muda os mesmos arquivos da ficha e das magias |

## Fase 3, como ficou (24/12)

Sem migration: `hitDice` já é estado de jogo inteiro no banco, menos o dado. Decisões do Claude, a conferir:

- **Dados de vida:** uma linha por tipo de dado ("4/5 d10" e "3/3 d8"); classes com o mesmo dado somam numa linha só, como no livro. A ficha guarda `spentByDie` ao lado de `spent`, que continua sendo a soma: um app antigo lê o total certo, e a diferença que ele gravar é acertada na leitura (`hitDiceByPool`, em `hit-dice.ts`).
- **O dado trocado à mão** vale só para a classe inicial. Uma classe escrita pela pessoa usa esse mesmo dado. Enquanto o conteúdo das classes carrega, a linha fica só de leitura; se falhar, volta a ser uma linha só com o total.
- **Descanso longo de 2014:** volta metade do nível total, pelos dados maiores primeiro. O livro deixa a escolha para a pessoa, que pode ajustar na ficha.
- **Proficiências:** tabela escrita dos dois livros em `multiclass-proficiencies.ts` (5.1 p. 57; 5.2.1, "As a Multiclass Character" de cada classe). As características e o domínio de cada classe contam no nível dela.
- **Escolhas da segunda classe** (Bardo, Patrulheiro, Ladino) têm chaves próprias, `<edição>/<classe>/multiclass-skills` e `multiclass-tools`: o que foi escolhido quando a classe era a única continua guardado e não é relido. O aviso de escolhas em aberto as mostra só nas fichas que já guardam escolhas, com "Dispensar".
- **Fora:** o treino de armadura na CA calculada continua sem conferência em ficha de várias classes.

## Fase 4, a Magia de Pacto (24/12)

Sem migration: a chave e o formato do estado não mudam. Decisões do Claude, a conferir:

- **Com os níveis separados**, os espaços de Pacto são os da classe que os tem, no nível **dela**, seja ou não a inicial (Guerreiro 5 / Bruxo 5 tem dois de 3º círculo). Ficha, configurações, caixinhas, descanso, Batalha, rolagem no servidor e a proteção contra página antiga leem a mesma classe (`pactContentOf` e `pactClassLevel`, em `pact-slots.ts`). Com várias classes só no texto, sem separar, tudo fica à mão, como antes.
- **O convite automático** só aparece numa ficha separada quando não há linha comum no círculo do Pacto: o app não sabe de quem são os espaços dessa linha. Separar à mão continua nas configurações.
- **Separar à mão** numa ficha separada leva da linha no máximo a quantidade da classe (com os gastos até esse número); o resto da linha fica. Juntar de volta devolve os totais. Ficha de uma classe só leva a linha inteira, como antes.
- **O que devolve espaços** (Astúcia Mágica, Mestre Místico) conta o nível de Bruxo.
- **Fora:** o atributo e a CD de conjuração de um Bruxo que não é a classe inicial continuam como antes (o valor salvo na ficha, ou nenhum); é a CD por classe, que falta.
- **Limites conhecidos:** quem repôs os espaços de Pacto à mão nos espaços comuns, entre as fases 2 e 4, passa a ver essa linha e a do Pacto; o app não adivinha de quem são, e a pessoa tira a que sobra. Uma página aberta noutro aparelho desde antes de separar pode gravar a contagem antiga na linha que ficou; um toque corrige.
