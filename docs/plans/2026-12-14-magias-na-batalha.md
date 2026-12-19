# Magias na Batalha: o ataque de magia

**Issue:** [#400](https://github.com/rebecamorais/rpg-world/issues/400) (épico de rolagens, #362)
**Data:** 2026-12-14
**Estado:** primeira fatia entregue no #417, depois das magias homebrew (#415). Decisões técnicas do Claude, a conferir; as da dona estão no fim.
**Liga:** [desenho de rolagens](../superpowers/specs/2026-12-05-rolagens-design.md), [interação de rolagem](../superpowers/specs/2026-12-10-interacao-de-rolagem-design.md) (D4: nada simulado vai para o produto), [mapa de classes](../class-sheet-map.md#decisões) (FICHA-4, 5 e 11), [magias homebrew](2026-12-13-homebrew-magias.md) (M1: a mesma execução para SRD e homebrew).

## O que os dados permitem hoje

Lido no código e nos arquivos de `content/` em 14/12:

- **Nenhuma magia tem ataque, salvaguarda ou dano estruturados**, nem no SRD 5.1, nem no 5.2.1, nem no homebrew. O schema (`shared/systems/dnd5e/content/spell.schema.ts`) tem só o tipo de dano (`damageType`, em 73 magias do 5.1 e 86 do 5.2); os dados e a escala por nível estão só no texto (no 5.2, como tags do 5etools: `{@damage 1d10}`, `{@scaledamage 8d6|3-9|1d6}`). `isScaling` é `false` em todas. O importador descarta os campos estruturados do 5etools (`spellAttack`, `savingThrow`, `scalingLevelDice`).
- **A ficha tem o atributo de conjuração, e a classe também.** `spellcastingAbility`, `spellAttackBonus` e `spellSaveDc` existem na ficha, mas nenhuma tela os escreve (só a demo); `classDefaults` dá o atributo da classe nas duas edições.
- **Gastar espaço não tem caso de uso no servidor.** O cliente manda o mapa inteiro de espaços no PATCH da ficha; dois gastos ao mesmo tempo perdem um. A Batalha é só leitura por decisão da dona (desenho de rolagens, §11).
- **Não há multiclasse**: `class` é uma só.

## O que foi feito

1. **Ataque de magia pelo servidor.** `POST /api/rolls` aceita `spell:<chave>:attack`. O servidor lê, como quem rola (RLS), se a ficha tem a magia (`character_spells`) e a magia (SRD pelos arquivos, homebrew pela ficha, como na mochila), e rola `1d20 + atributo + proficiência` pela ficha salva. Mesmas regras de destino, autorização, rolagem escondida e recibo das outras rolagens; mesma apresentação.
2. **Conjuração da ficha** (`spellcastingOf`, em `shared/systems/dnd5e/dice/spell-roll.ts`): o atributo salvo, ou o da classe; ataque = modificador + proficiência; CD = 8 + modificador + proficiência. Um ataque ou uma CD salvos na ficha valem como valor fixo (a recomendação da FICHA-11). Sem atributo (classe que não conjura, ou ficha sem edição, que não segue a classe pela decisão 9 do mapa), não há número automático: só rola um ataque definido à mão (#421).
3. **Grupo Magias na Batalha** (`SpellCards.tsx`): ataque, CD e atributo da ficha; as magias por nível, os truques e as preparadas à vista, as não preparadas atrás de uma dobra; quantos espaços sobram em cada nível (só leitura); um botão de ataque de magia por magia. As magias são lidas só quando o grupo abre.
4. **SRD e homebrew pelo mesmo caminho.** A homebrew arquivada continua rolando na ficha que a tem; a homebrew com dado estragado (`homebrew.invalid`) não rola e diz por quê.
5. **Privacidade.** A mesa vê o nome da magia; a do NPC do mestre vira só "ataque" (`action:undisclosed:attack`), sem a magia nem o NPC.

## O que não é automático, e por quê

| Mecânica                                                   | Por que não                                                                                               | O que a pessoa faz                                                                                    |
| ---------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| Dano e cura das magias                                     | Só existem no texto; ler o texto para rolar é o que o pedido proíbe                                       | Rola em Dados (fórmula livre)                                                                         |
| Saber se a magia pede ataque ou salvaguarda                | Idem: não há campo                                                                                        | Aperta o ataque quando a magia pede um                                                                |
| Gastar o espaço                                            | Sem caso de uso atômico no servidor; Batalha só leitura (dona); FICHA-4 e FICHA-5 em aberto               | Marca o espaço na ficha                                                                               |
| Escolher o nível do espaço (conjurar em nível maior)       | Só muda o dano, que não é rolado                                                                          | —                                                                                                     |
| Escala dos truques (5, 11, 17)                             | Idem                                                                                                      | —                                                                                                     |
| Magia de Pacto, pontos de magia                            | Pacto sem estado próprio (FICHA-5); pontos sem regra de custo                                             | Os espaços salvos aparecem como estão                                                                 |
| Multiclasse                                                | A ficha tem um campo de classe só; "Mago/Clérigo" é texto, e a ficha não diz de que classe vem cada magia | Com o atributo salvo na ficha, rola, sem aviso de preparar; sem ele, só um ataque definido à mão rola |
| Ritual, concentração                                       | Não mudam a rolagem; aparecem como rótulo                                                                 | —                                                                                                     |
| Crítico de magia na faixa do Campeão                       | A faixa é só para armas (2014 e 2024): o ataque de magia é crítico só no 20                               | —                                                                                                     |
| Bônus de subclasse (Evocação Potente, Afinidade Elemental) | FICHA-13                                                                                                  | —                                                                                                     |
| Aplicar dano ou condição nos alvos                         | Fora da #400                                                                                              | —                                                                                                     |

**Preparada × conhecida:** a classe diz (`spellcasting.prepared` no `classes.json`): em 2024 toda classe prepara; em 2014 clérigo, druida, paladino e mago preparam, e bardo, patrulheiro, feiticeiro e bruxo conjuram qualquer magia que conhecem. O servidor rola qualquer magia da ficha; numa classe que prepara, a de nível que não está marcada preparada rola com o aviso "não está marcada como preparada" e fica atrás de uma dobra no grupo; nas outras (e sem classe conhecida) todas ficam à vista, sem aviso.

## Decisões do Claude (a conferir)

1. **FICHA-11, aprovada pela dona em 14/12:** calcular; o valor salvo vence. O #417 cumpriu a parte da rolagem; a edição na ficha está em [FICHA-11 na ficha](#ficha-11-na-ficha-421). Antes: **aplicada como o mapa recomenda** (calcular; o valor salvo vale como fixo), porque a #400 precisa de um número e a recomendação é reversível. A tela diz "Manual" quando o número é o fixo.
2. **Um botão de ataque para toda magia da ficha**, porque os dados não dizem quais pedem ataque. O número é o ataque de magia da ficha, que é o mesmo para qualquer magia que peça um.
3. **Nenhum gasto de espaço.** Com a Batalha só leitura e sem um "gastar um" atômico no servidor, gastar daqui abriria a perda de espaço em dois toques ao mesmo tempo.
4. **Rótulo da rolagem:** o servidor manda o nome da magia como está salvo (o SRD em inglês, o homebrew como a autora escreveu); a ficha de quem rola mostra o nome no idioma da tela.
5. **Ficha sem edição não conjura** pela classe (decisão 9 do mapa); com o atributo salvo, conjura.
6. **Multiclasse no texto** (`matchClassIds` acha mais de uma classe): o atributo não vem da classe (pegar a primeira daria INT às magias de clérigo de um Mago/Clérigo) e nada se diz sobre preparar (preparar é por classe). Quem prepara vem do `classes.json` (`spellcasting.prepared`), nunca de uma lista de nomes; um teste confere as duas edições.

## Próximos passos

1. **Dados de magia estruturados** (entregue: M1 a M6 do [plano próprio](2026-12-14-dados-de-magia-estruturados.md); a M5 trouxe à Batalha o dano, a cura, a CD por magia e o espaço escolhido, e a tabela "O que não é automático" acima vale só para magias sem `mechanics`) (plano próprio, aprovação da dona): importar do 5etools fixado `spellAttack`, `savingThrow`, o dano e a escala, conferidos nos PDFs como os outros dados; um bloco opcional igual na magia homebrew (M1). Com eles, o botão de ataque aparece só nas magias de ataque, a CD só nas de salvaguarda, e o dano rola com o nível do espaço.
2. **Gastar o espaço** pelo servidor, com "gastar um" atômico (uma função no banco que decrementa e falha sem espaço), depois da FICHA-4 e da FICHA-5 e de a dona decidir se a Batalha pode escrever.

## Revisão independente de 14/12 (cabeça 01f6707f) e o que mudou

- **NPC do mestre:** a mesa já não via a magia, mas as partes da rolagem diziam (o ataque de magia salvo, ou a Inteligência num ataque). Agora as partes com nome viram um número só, com o mesmo total (`undisclosedParts`); os dados ficam.
- **Carregando:** enquanto a classe não chega, o grupo diz "Lendo a classe…" em vez de "sem atributo de conjuração"; enquanto a lista não chega, "Carregando suas magias…".
- **Ficha sem edição:** não segue a classe (decisão 9 do mapa), então também não dobra nem avisa de preparar, mesmo com o atributo salvo. As fichas da demonstração são assim.
- **"1 de 1 espaço":** plural certo nas duas línguas.
- **Aceitos, para depois** (o primeiro resolvido na #421): o paladino e o patrulheiro de 2014 no nível 1 mostram ataque e CD (a classe só conjura a partir do 2; os espaços salvos continuam 0); o bruxo vê "nenhum espaço de nível N" porque o Pacto não tem estado próprio (resolvido na FICHA-5, 2026-12-16: a Batalha diz o espaço de pacto, a Arcana Mística ou o espaço maior que serve).

## FICHA-11 na ficha (#421)

- **Onde:** grupo Conjuração no Status (`src/frontend/components/character/stats/dnd5e/SpellcastingNumbers.tsx`), com o ataque e a CD. Aparece em ficha que conjura, que acompanha magia (espaços ou pontos) ou que já tem um número salvo.
- **Automático ou manual:** cada número diz qual vale. Digitar um número o torna manual, e ele vence. "Usar o automático (+6)" apaga só aquele manual. O app nunca adivinha comparando os dois: um manual igual ao calculado continua manual, e digitar o mesmo número do automático também o torna manual.
- **Uma conta só:** tela, Batalha e servidor usam `spellcastingOf`. Na API, `null` em `spellAttackBonus` ou `spellSaveDc` apaga o manual; sem a chave, nada muda. Números já salvos continuam valendo, sem migração.
- **Sem número automático** (duas classes no campo, ficha sem edição, classe que não conjura): quem já configurou a magia da ficha usa "Definir à mão", que abre um campo vazio: nada é gravado até digitar um número. Se a classe não puder ser lida, o grupo não aparece, porque o servidor ainda calcula. O ataque rola com o número salvo, e nenhuma CD é inventada.
- **Paladino e patrulheiro de 2014 no nível 1:** não conjuram ainda (SRD 5.1: a partir do nível 2), então não há número automático. Atributo ou número salvo à mão continua valendo. Em 2024 conjuram desde o nível 1.
- **Bruxo:** ataque e CD saem do Carisma desde o nível 1, nas duas edições. Os espaços da Magia de Pacto têm linha própria desde 2026-12-16 ([FICHA-5](../class-sheet-map.md#magia-de-pacto-e-o-spellslots-antigo--entregue)).
- **Demonstração:** as fichas deixaram de ter ataque e CD salvos; o valor é o mesmo, agora automático.

## Decisões para a dona

| ID   | Pergunta                                       | Recomendação                                                                                                                                                                                                        |
| ---- | ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| R400 | Rolar uma magia gasta o espaço?                | **Aprovada pela dona (14/12):** não. Rolar e conjurar são operações diferentes; uma conjuração explícita no futuro pode gastar recursos, de forma atômica no servidor. A Batalha continua só leitura para recursos. |
| R401 | Abrir o plano dos dados de magia estruturados? | **Aprovada pela dona (14/12):** sim, só o plano (ataque, dano, cura, salvaguarda, escala, diferenças de edição; SRD e homebrew na mesma representação). Fica no PR de docs do homebrew; nada implementado aqui.     |
