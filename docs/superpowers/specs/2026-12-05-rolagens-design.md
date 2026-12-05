# Rolagens: motor de dados, aba Batalha, mestre e bot do Discord

**Estado:** **arquitetura aprovada** pela revisão independente final de 05/12 (sobre o commit `d4de9b24`), com as correções F12 a F17 incorporadas abaixo, sem mudança de arquitetura. **Aprovado pela dona em 05/12** (R0 a R5, R00 e o desenho). A aprovação da arquitetura não autoriza implementar: a ordem segue depois do conteúdo do SRD. Nada implementado, nenhum PR de código. Substitui a proposta [rolagens-na-ficha](../../plans/2026-12-05-rolagens-na-ficha.md), que rolava só no navegador. Pesquisa: [síntese de 05/12](../../research/2026-12-05-srd-ux-crescimento/README.md).

Revisões: primeira revisão independente (achados F1 a F11), leitura de construtor e segunda revisão independente (bloqueios B1 a B3, maiores M1 a M8, menores), terceira leitura (botão "mostrar no canal", chave do item no id, confirmação de R0 a R5, etapa de segurança) e revisão final (F12 a F17, arquitetura aprovada), todas em 05/12. Cada achado foi conferido no código e no texto do SRD em `content/`; todos procederam (evidência na seção "Conferência da segunda revisão", no fim).

Quem decidiu cada ponto vem marcado: **(dona)** é decisão da Rebeca; **(Claude)** é escolha técnica que ela pode rever; **(revisão)** veio de uma revisão e foi aceita pela dona.

## Por quê

Hoje o app não rola dados: a ficha mostra só o total (`+5`) e quem joga rola fora e faz a conta de cabeça. O objetivo é rolar tudo pelo RPG World, no app e no Discord, com a soma explicada parte por parte ("17 = d20 12 + Destreza 3 + proficiência 2"), e com fórmulas que quem joga entende e ajusta sem a complexidade das macros do Foundry.

## Objetivos

- Rolar salvaguarda, perícia, teste de atributo, ataque, dano, iniciativa e o rolador livre (d4 a d100), com vantagem e desvantagem **(dona)**.
- Fórmulas com tags (`d20 + PROF + DEX + 2`); o item traz a fórmula pronta e quem joga ajusta **(dona)**.
- Aba **Batalha** na ficha, só leitura, com os botões de rolar; os ataques saem dos itens **equipados** **(dona)**.
- Mestre rola escondido e revela só o total **(dona)**.
- Bot do RPG World no Discord, com login e conexão de conta pelo Discord **(dona)**.

## Fora do escopo

- MCP **(dona)**.
- Automação completa de condições (Exaustão, Envenenado, Bênção…) **(dona)**: na v1 elas são detectadas e avisadas como "não aplicadas" (seção 8).
- Histórico persistente ou sincronizado entre aparelhos **(dona)**.
- Publicar no Discord a rolagem feita no app **(dona)**.
- Outras formas de revelar além do total **(dona)**.
- Slots de equipamento e aplicar a CA da armadura equipada (FICHA-12) **(dona)**.
- Botões de rolar no Status: depois que a Batalha estiver testada **(dona)**.

## Anti-objetivos

- Nada que a pessoa salvou pode se perder ou ser reinterpretado (fórmulas, ações e opções salvas incluídas).
- Nenhuma regra ou condição que não foi aplicada pode ficar implícita para quem joga.
- O cliente nunca publica no canal da mesa.
- O bot nunca lê nem rola com mais permissão do que a pessoa teria no app.
- Uma rolagem oficial que falhou nunca vira rolagem local sem aviso e sem o consentimento de quem rolou.

## Quando

Depois do conteúdo do SRD, junto com as outras mudanças de ficha **(dona, 05/12)**.

## Abordagens (escolhidas pela dona: A, A, A)

| Escolha | A (escolhida)                                                                      | B (descartada)                                       | Por quê A                                                                                             |
| ------- | ---------------------------------------------------------------------------------- | ---------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| Motor   | Próprio e pequeno, em `shared/dice/`, sem regra de D&D                             | Biblioteca (ex.: `rpg-dice-roller`)                  | Partes com nome, limites nossos, `crypto`; a sintaxe enorme da biblioteca ficaria exposta a quem joga |
| Valores | O servidor lê a ficha salva; app e bot mandam só "o quê" ("Furtividade", "ação X") | O cliente manda os números                           | Só A impede forjar valores e só A serve ao bot, que não tem tela                                      |
| Bot     | Rota de interações HTTP do Discord dentro do Next                                  | Bot sempre conectado (`discord.js`) num host à parte | Sem servidor novo; o pedido só precisa de comandos                                                    |

## 1. O motor (`shared/dice/`)

Genérico, sem nenhuma regra de D&D **(revisão)**. A catraca `system-boundary.unit.test.ts` garante que `shared/dice/` não importa `@shared/systems/dnd5e`.

### Gramática (fechada) (revisão)

```
expr   := termo (op termo)*
op     := '+' | '-'
termo  := dado | número | tag
dado   := [quantidade] 'd' faces          quantidade: 1..100 (omitida = 1)
faces  := 2 | 3 | 4 | 6 | 8 | 10 | 12 | 20 | 100
número := 0..999
tag    := [A-Z]+                           só as tags que o sistema declara
```

- Espaços são ignorados. Nada além disso: sem parênteses, multiplicação, divisão, explosão ou rerrolagem.
- O primeiro termo pode vir com `-`.
- **O motor não sabe o que é uma tag:** recebe do sistema a lista de tags válidas e uma função `resolve(tag) → { valor, rótulo }`.
- **Entrada localizada:** a tela aceita aliases traduzidos (`DES`, `SAB`, `prof`, em qualquer caixa), e o parser do sistema os troca pela tag canônica **antes** de salvar ou mandar ao servidor. O que se salva e trafega é sempre canônico (`DEX`, `WIS`, `PROF`). A tela mostra traduzido.
- **Versão da sintaxe:** toda fórmula salva leva `v: 1`.

### O dado principal e as transformações (revisão, M3)

- **O dado principal** é o único termo `1d20` com sinal `+` de um teste (teste de atributo, perícia, salvaguarda, iniciativa, acerto de ataque).
  - Uma fórmula de teste que não tenha exatamente um `1d20` positivo é recusada ao salvar.
  - Na fórmula livre, vantagem e desvantagem só ficam disponíveis quando ela tem exatamente um `1d20` positivo.
- **Vantagem e desvantagem:** o dado principal vira dois d20, e vale o maior ou o menor. A soma mostra os dois, com o que vale marcado. Nada mais muda.
- **Mínimo do d20 (Talento Confiável):** só no dado principal, depois de vantagem ou desvantagem: o d20 que vale, se for 9 ou menos, passa a 10. A soma mostra "d20 7→10 (Talento Confiável)".
- **Crítico:** só em rolagem de dano. Dobra a quantidade de todos os termos de dado da fórmula de dano; os números e as tags não dobram.
- **Limites depois das transformações (revisão):** o motor confere os limites (até 100 dados por termo e 100 no total) **depois** de aplicar crítico e vantagem. Um dano com 60 dados que vira 120 no crítico é recusado com erro tipado, e a tela mostra o motivo.
- **Outros limites:** fórmula de até 120 caracteres e 12 termos.

### Resultado e dado

- **Resultado:** cada parte com nome (dado com os valores tirados, tag com rótulo, número da fórmula), o total, e os marcadores de 20 e 1 naturais no dado principal.
- **Dado:** `crypto.getRandomValues`, por rejeição, sem viés de módulo. O gerador pode ser injetado nos testes.

## 2. Tags de D&D 5e (`shared/systems/dnd5e/`)

O sistema fornece a lista de tags e o `resolve` a partir da ficha salva e da edição.

- **Tags da v1:** `STR DEX CON INT WIS CHA` (modificador), `PROF`, `LEVEL`.
- **Tag desconhecida:** o servidor recusa ao salvar e ao rolar; nunca soma 0 **(revisão, F7)**.
- **Catraca das tags salvas:** um teste, como o das chaves de conteúdo (`content.unit.test.ts`), lista as tags já aceitas; uma tag não pode sumir nem mudar de sentido **(revisão, F7)**.

## 3. Modificadores: intrínsecos, explícitos e situacionais

A soma explicada separa três grupos, sempre com nome **(Claude)**:

1. **Intrínsecos:** vêm da ficha e da regra, calculados pelo servidor. Modificador do atributo, proficiência, especialização, meia proficiência, Talento Confiável. Mudam sozinhos quando a ficha muda.
2. **Explícitos:** o que está escrito na fórmula de uma ação (`+ 2`, `+ 1d4`), aparecem como "da fórmula".
3. **Situacionais:** escolhidos antes de rolar (vantagem, desvantagem, crítico) ou listados como **não aplicados** (seção 8). Na v1 não há campo de bônus avulso, salvo no rolador livre.

**Fórmula padrão e fórmula personalizada não se somam (revisão, M2):**

- **Testes da ficha** (salvaguarda, perícia, atributo, iniciativa) não têm fórmula editável na v1: o servidor monta tudo pelos intrínsecos.
- **Ação padrão:** a fórmula é montada pelo servidor (seção 6), com os intrínsecos como partes com nome.
- **Ação personalizada:** a fórmula escrita **substitui** a padrão por inteiro. O servidor só resolve as tags que estão nela e não acrescenta nenhum intrínseco por fora: se a pessoa tirou o `PROF`, não há `PROF`.
  - Ao criar uma personalizada a partir da padrão, a tela copia a fórmula padrão atual como ponto de partida, para a pessoa ver o que está mudando.
  - A única exceção são as regras do dado principal (vantagem, Talento Confiável), que não são somas.

## 4. Regras por edição

Conferidas no texto do SRD em `content/dnd5e/srd-5.1/i18n/en/classes.json` e `srd-5.2/i18n/en/classes.json` (níveis em `classes.json` de cada fonte).

### Meia proficiência: duas regras distintas (revisão, F5 e M6)

| Regra                           | Edição | Nível | Em quê                                                                                                                                                                         | Arredonda  |
| ------------------------------- | ------ | ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------- |
| Pau para Toda Obra (Bardo)      | 2014   | 2     | Qualquer teste de atributo que ainda não some a proficiência (perícia, atributo puro, ferramenta, iniciativa)                                                                  | Para baixo |
| Pau para Toda Obra (Bardo)      | 2024   | 2     | Teste de atributo que usa uma proficiência de perícia que a pessoa não tem                                                                                                     | Para baixo |
| Atleta Extraordinário (Campeão) | 2014   | 7     | Teste de FOR, DES ou CON que ainda não some a proficiência                                                                                                                     | Para cima  |
| Atleta Extraordinário (Campeão) | 2024   | 3     | **Não é meia proficiência:** dá vantagem na iniciativa e nos testes de FOR (Atletismo), e movimento depois de um crítico (`srd-5.2/i18n/en/classes.json`, no texto do Campeão) |            |

- **Código de hoje:** `HALF_PROFICIENCY_FEATURES` (`class-progression.ts:120-124`) já distingue o arredondamento e os atributos do Atleta, mas só conhece a regra de 2014 e é chaveado só pelo id. Passa a ser por edição, com `appliesTo: 'any-check' | 'skill-check'` e os atributos, e com testes de perícia, atributo puro, ferramenta, iniciativa e passiva nas duas edições.
- **A meia proficiência do Atleta Extraordinário é só de 2014 (revisão, F12):** em 2024 a característica existe com outro efeito (vantagem). A v1 não a aplica: na iniciativa e no Atletismo de um Campeão de 2024, a soma avisa "Atleta Extraordinário: vantagem não aplicada" (seção 8), e a pessoa escolhe vantagem antes de rolar.
- **Nunca se somam:** se duas regras valem no mesmo teste (Bardo multiclasse Campeão em 2014), vale a maior. Nenhuma das duas entra num teste que já soma a proficiência.
- **Exibição (dona):** a ficha mostra `(+2) 0`, com a meia proficiência entre parênteses e o valor sem ela, e uma dica ao passar o mouse ou tocar com o nome da regra. Na v1 isso só aparece na Batalha; o Status ganha junto com os botões de dado.
- **Opção na ficha (dona):** uma opção por regra, ligada por padrão **(Claude)**.
  - Fica em `system_data.settings.halfProficiency`, um objeto pelo id da regra (`{ "jack-of-all-trades": false }`). Sem a chave, vale ligada, então nenhuma ficha existente muda.
  - Desligada, some o `(+2)`, e a rolagem e a passiva não somam aquela regra.
- **Percepção passiva (dona, R4):** passa a ser 10 + o modificador do teste de Percepção pela regra da edição, incluindo a meia proficiência quando ela vale. Hoje é 10 + o valor mostrado, sem ela (`calculations.ts:55-62`).
  - Muda o número mostrado para Bardos (e Campeões não valem: Percepção é SAB).
  - É valor calculado: nada salvo muda.

### Talento Confiável (Ladino)

- 2014, nível 11: teste de atributo em que a pessoa soma a proficiência.
- 2024, nível 7: teste de atributo que usa uma proficiência de perícia ou de ferramenta.
- Em ambos, o d20 de 9 ou menos vale 10 (seção 1). O texto diz "pode tratar", mas na prática nunca se quer menos, então o app aplica sempre e mostra na soma **(Claude)**.

### Ataque

- **Atributo (dona):** o ataque com acuidade usa o maior entre FOR e DES por padrão, e a ação permite escolher FOR ou DES. Arma à distância usa DES. Arma de arremesso sem acuidade usa FOR, também quando arremessada.
- **Proficiência (revisão, M1):** a fórmula padrão só inclui `PROF` quando a ficha tem proficiência na arma, pelas proficiências calculadas (`effectiveProficiencies`), não pelo item. Sem proficiência, a soma mostra "sem proficiência nesta arma".
- **Crítico:** num 20 natural no acerto, o dano dobra os dados, nas duas edições (seção 1).

## 5. Itens equipados

- **Campo novo:** `inventory_items.equipped boolean NOT NULL DEFAULT false`, migration só de adição (`RULES_REFERENCE.md` §9). Nenhuma entrada existente muda.
- **Booleano por pilha (dona, R1):** a mochila guarda pilhas (`UNIQUE (container_id, item_ref)` com `quantity`, `inventory.sql:66-70`). "Equipado" quer dizer "esta pilha está à mão".
- **O que se equipa (dona):** armas, armaduras e escudos. A CA não muda sozinha (FICHA-12); não há slots.
- **Onde:** só nos containers do personagem (`backpack`, `chest`). O baú da mesa (`party_chest`) não tem a opção, e mover uma pilha para lá a desequipa.
- **Onde se edita:** na Mochila. A Batalha só mostra.
- **Ciclo de vida do `equipped` (revisão, F14):**

  | O que acontece                                                                                               | `equipped`                                                                                                                                                                                            |
  | ------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
  | Mover para outro container do mesmo personagem                                                               | Mantém                                                                                                                                                                                                |
  | Mover para o baú da mesa ou para outro personagem                                                            | Vira `false`                                                                                                                                                                                          |
  | Mover parte da pilha (nova linha no destino)                                                                 | A nova linha segue a regra acima pelo destino; a de origem mantém                                                                                                                                     |
  | Mover para um container que já tem a mesma pilha (as duas viram uma, pela `UNIQUE (container_id, item_ref)`) | `true` se qualquer uma das duas estava equipada e o destino é do mesmo personagem; senão `false`                                                                                                      |
  | Remover e desfazer                                                                                           | Volta como estava: o desfazer (`add_inventory_item_once`, `concurrent_writes.sql:199-220`) passa a receber o `equipped`, numa versão nova da função com o parâmetro opcional (migration só de adição) |
  | Duplicar o personagem                                                                                        | Copiado: `duplicate_character` passa a copiar `equipped` junto com `item_ref` e `quantity`, na mesma migration                                                                                        |

  Cada linha tem teste de integração.

- **Itens de hoje:** `item_ref` é sempre uma chave de conteúdo do SRD; não existe item próprio. O homebrew futuro (`homebrew:<uuid>`) segue o mesmo caminho.

## 6. Ações

Uma ação é algo que se rola com nome: "Ataque Adaga", com acerto e dano.

### Ações geradas

Toda arma equipada gera na hora as suas ações padrão, sem salvar nada **(Claude)**:

- **Uma por forma de uso (revisão, M5):**
  - corpo a corpo: `melee`;
  - à distância: `ranged`;
  - arremesso de arma corpo a corpo com a propriedade arremesso: `thrown`;
  - o dano versátil é uma segunda linha de dano da ação `melee`.
- **Id estável (revisão, M4):** `gen:<itemRef>:<forma>`, em que `itemRef` é a chave canônica completa do item, com sistema, fonte e tipo (`dnd5e:<fonte>:item:<id>`), por exemplo `gen:dnd5e:srd-5.1:item:dagger:thrown`. A adaga de 2014 e a de 2024 têm ids diferentes. O mesmo item gera sempre os mesmos ids, também depois de desfazer uma remoção.
- **Fórmulas padrão:**
  - Acerto: `1d20 + [PROF] + <atributo>` (seção 4).
  - Dano: `<dados do item> + <atributo>`, com o tipo de dano.
- Correções do SRD chegam sozinhas às ações geradas.

### Ações salvas

- **Onde:** `characters.system_data.actions`, uma lista em JSON. É a mesma coluna da ficha: segue o RLS da ficha e já é copiada por `duplicate_character` (`inventory.sql:449-451`) **(Claude)**.
- **Campos:**
  - `id`: uuid.
  - `name`.
  - `itemRef?`: a chave do item, se a ação é ligada a um.
  - `replaces?`: o id de uma ação gerada que esta substitui.
  - `attack?: { v, formula, ability?: 'auto' | 'STR' | 'DEX' }`. O `ability` só existe nas ações geradas e nas salvas que não reescreveram a fórmula.
  - **A fórmula escrita manda (revisão, F13):** numa ação com fórmula personalizada, o servidor avalia só a fórmula; o `ability` não entra na conta. No editor, o seletor FOR/DES troca a tag do atributo **dentro do texto da fórmula**, à vista; ele nunca muda a avaliação por fora.
  - `damage?: [{ v, formula, type }]`.
- **Ocultar uma gerada:** `system_data.hiddenActions`, uma lista de ids `gen:…`, para quem não quer, por exemplo, o arremesso da adaga.
- **Validação:** no servidor, ao salvar (sintaxe, limites, tags, dado principal, `replaces` apontando para um id `gen:` bem formado).
- **Várias por arma (revisão, M5):** uma arma pode ter quantas ações salvas a pessoa quiser ("Adaga envenenada", "Adaga com Ataque Furtivo"), além das geradas.

### O que a Batalha mostra

Para cada arma equipada:

- as geradas, menos as substituídas por uma salva (`replaces`) e as ocultas;
- as salvas ligadas a ela.

Mais as salvas sem `itemRef` (Ataque Desarmado, um truque).

### Ao rolar, o servidor resolve de novo (revisão, M4)

O cliente manda só o id. O servidor:

- **Ação gerada:** confere na mochila salva que o item está equipado num container do personagem, e remonta a fórmula.
- **Ação salva com `itemRef`:** confere o mesmo; se o item não está equipado, recusa ("item não equipado").
- **Id desconhecido:** recusa, sem rolar.

### Ciclo de vida (revisão, F4 e M5)

A ligação é pela chave do item (`itemRef`), não pela linha da mochila, porque desfazer uma remoção recria a linha.

| O que acontece                                           | Ações geradas                                       | Ações salvas ligadas ao item                                                                   |
| -------------------------------------------------------- | --------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| Item removido                                            | Somem                                               | Ficam salvas, saem da Batalha e aparecem na Mochila em "ações sem item", com a opção de apagar |
| Desfazer a remoção                                       | Voltam com os mesmos ids                            | Voltam à Batalha                                                                               |
| Item desequipado                                         | Somem até equipar de novo                           | Saem da Batalha até equipar de novo                                                            |
| Movido para o baú da mesa ou outro personagem            | Saem deste; quem recebe ganha as suas               | Ficam com o personagem original, fora da Batalha; não vão junto                                |
| Duplicar o personagem                                    | Recalculadas                                        | Copiadas com `system_data`                                                                     |
| Mesmo item em dois containers do personagem              | Aparecem uma vez se qualquer pilha estiver equipada | Idem                                                                                           |
| `itemRef` que não existe mais no conteúdo                | Não geram nada                                      | Ficam salvas, em "ações sem item" com "item desconhecido"; nunca são apagadas sozinhas         |
| `replaces` apontando para uma gerada que não existe mais |                                                     | A salva continua valendo como ação própria                                                     |

**Teste de ida e volta:** `actions`, `hiddenActions` e `settings` entram nos testes que salvam e releem a ficha, para provar que nada se perde **(revisão)**.

## 7. A rota de rolagem e a mesa

### `POST /api/rolls`

- **Entrada:** `{ characterId?, target, what, mode, hidden? }`.
  - `target`: `self` ou `party:<id>`.
  - `what`: `save:DEX`, `skill:stealth`, `check:STR`, `initiative`, `action:<id>:attack`, `action:<id>:damage:<n>` ou `free:<fórmula>`.
  - `mode`: `normal`, `advantage` ou `disadvantage`, escolhido **antes** de rolar; em dano, `normal` ou `critical` **(revisão, B1)**.
- **O servidor:** lê a ficha salva, monta a fórmula, rola e devolve o resultado com as partes. Não grava nada **(Claude)**.
- **Ler a ficha custa uma consulta ao banco por rolagem:** "não grava" não quer dizer "não usa o banco" **(revisão)**.

### Autorização: ator, personagem, mesa e papel juntos (revisão, B2)

A rota confere tudo junto, na mesma consulta, antes de rolar:

| Ator               | Personagem                             | Destino   | Permitido                                                        |
| ------------------ | -------------------------------------- | --------- | ---------------------------------------------------------------- |
| Dona do personagem | o dela                                 | `self`    | Sim                                                              |
| Dona do personagem | o dela                                 | `party:X` | Só se ela é membro ativo de X **e** o personagem está levado a X |
| Mestre de X        | personagem levado a X (jogador ou NPC) | `party:X` | Sim                                                              |
| Mestre de X        | personagem levado a X                  | `self`    | Sim (só o mestre vê)                                             |
| Mestre de X        | personagem levado só a outra mesa Y    | qualquer  | Não, mesmo que ele leia a ficha por Y                            |
| Qualquer um        | sem personagem (rolador livre)         | `self`    | Sim                                                              |
| Qualquer um        | sem personagem                         | `party:X` | Só membro ativo ou mestre de X                                   |

- **`hidden`:** só o mestre de X, com destino `party:X`. Para qualquer outro, a rota recusa (403), em vez de ignorar **(revisão)**.
- **Rolar não dá permissão de editar a ficha** **(dona)**.
- **O resultado registra separado** quem rolou e por qual personagem: "Mestre rolou Furtividade por Ana: 17" **(dona)**.
- **Testes de integração** cobrem cada linha da tabela, mais a de membro que saiu da mesa e a de personagem retirado da mesa.

### Para qual mesa (dona, R0)

- **Seletor de destino na Batalha:** aparece só quando o personagem está em alguma mesa.
- **Escolha inicial:**
  - Se a ficha foi aberta de dentro de uma mesa (pela aba Mesa), vem marcada essa mesa, se a rota autorizar.
  - Senão, se exatamente uma mesa do personagem tem combate ativo, vem marcada essa.
  - Senão (nenhuma ou mais de uma), vem "só para mim" até a pessoa escolher.
- **Precedência (revisão, F17),** da mais forte para a mais fraca:
  1. a escolha feita agora, nesta página;
  2. o contexto de navegação (ficha aberta pela aba de uma mesa), se a rota autorizar;
  3. o destino seguro da escolha inicial acima.
- **Preferência salva:** a última escolha fica no `localStorage` por personagem, mas **só como sugestão visual**: o seletor mostra "última vez: Mesa X", sem marcar. Ela nunca vira destino sozinha, então uma preferência antiga não publica em outra mesa.
- O destino marcado aparece sempre ao lado do botão de rolar ("para: Mesa X" ou "só para mim").

### Publicar na mesa (revisão, F3)

- Hoje ninguém publica pelo cliente: não há política de INSERT em `realtime.messages` (`20261115220000_party_realtime.sql:7-9`). Isso continua.
- Com destino `party:X` e sem `hidden`, **a própria rota publica** no tópico `party:X` um evento novo, `roll`, com o resultado público: `rollId`, quem rolou, por qual personagem, o que rolou, as partes e o total.
- **Duas formas do resultado (revisão, F16):** a resposta da rota a quem rolou e o evento público da mesa são montados separados, por funções diferentes, com testes que conferem o que cada uma leva.
  - **A quem rolou:** tudo, incluindo os avisos de "não aplicado".
  - **Ao evento público:** só o que todos na mesa podem ver: quem, por qual personagem, o que rolou, os dados, as partes vindas da fórmula e da ficha que já são visíveis na mesa, e o total. **Sem** os avisos de condições e regras não aplicadas: as condições de um participante seguem a visibilidade do combate (`combate-identificacao-e-visibilidade`), e o aviso podia vazá-las.
  - Na dúvida sobre uma parte, ela fica só na resposta privada.
  - É a primeira mensagem com conteúdo nesse canal. É segura porque é pública para todos que escutam (a mesma política `party_channel_listen`) e só sai do servidor. Fica registrado no comentário da rota.
- **Rolagem escondida nunca vai para o canal.**
- **Falha ao publicar (revisão):**
  - A rota devolve o resultado com `published: false`, e a tela mostra "rolado, mas não chegou à mesa". Não rola de novo.
  - Repetir a publicação daquele resultado fica fora da v1: sem banco, o servidor não pode provar que o resultado é dele sem um recibo (seção 9). A pessoa pode copiar o texto.
- **Canal fora do ar:** quem está com o canal fora do ar perde as rolagens desse intervalo. A tela usa o indicador `live` (`usePartyChannel.ts:112`) para mostrar que pode estar faltando algo.
- **Deduplicação:** os clientes descartam um `rollId` repetido.
- **Limite de uso (Claude):** na v1, um limite por instância do servidor, em memória, de melhor esforço (60 por minuto por pessoa é um bom começo). Não segura um abuso distribuído entre instâncias. É aceito porque cada rolagem só lê; se aparecer abuso, um limite com armazenamento vira trabalho próprio.

## 8. Nada implícito: o "não aplicado" (dona, revisão F6)

Toda soma que poderia ser afetada por algo que o app não aplica diz isso, com nome.

- **Condições (dona, R2):** com destino `party:X`, o servidor lê as condições do personagem no combate ativo de X (`encounter_participants.conditions`), e só de X, e lista as que afetam aquela rolagem, por exemplo "Exaustão nível 2: não aplicada". Com destino `self`, não há contexto de mesa e nada é lido. Na v1 nada é aplicado sozinho.
- **Iniciativa (dona, R3):** usa a iniciativa salva na ficha (`types.ts:31`), que a pessoa digita, sem somar nada de novo. A soma diz "iniciativa da ficha".
  - Em 2014, quando o Pau para Toda Obra valeria, ela avisa que ele não foi somado, porque o campo pode já incluí-lo.
- **Rolagem local** (seção 10): marcada "local, não verificada".

## 9. Rolagem escondida do mestre e o recibo assinado (revisão, F1)

- **O mestre sempre vê a conta inteira.** A rolagem escondida fica só no histórico do aparelho dele **(dona)**.
- **Recibo:** a rota devolve um recibo só nas rolagens escondidas, que só o mestre pode fazer (seção 7).
  - Conteúdo: versão, `kid` (qual chave assinou), `rollId` (gerado pelo servidor), quem rolou, `partyId`, `characterId` ou nenhum, visibilidade `hidden`, total, emitido em e válido até.
  - Assinado com HMAC-SHA256.
- **Chaves e rotação (revisão):**
  - A chave fica só no servidor, em variáveis de ambiente: `ROLL_RECEIPT_KEYS`, uma lista `kid:segredo`. A primeira assina; todas verificam.
  - Para trocar: põe a nova na frente, mantém a antiga por 12 horas (a validade do recibo) e depois a remove.
  - Recibo com `kid` desconhecido é recusado.
- **Validade (dona, R5):** 12 horas desde a emissão.
- **Revelar: `POST /api/parties/<id>/rolls/reveal { receipt }`.** O servidor:
  1. confere a assinatura e a validade;
  2. confere que a mesa do recibo é a do endereço;
  3. confere que quem pede é quem rolou;
  4. confere que essa pessoa **ainda é** mestre da mesa agora, não só quando rolou.

  Então publica no canal um `roll` com `rollId`, "Mestre" e **só o total** **(dona)**.

- **Repetição aceita:** sem banco, o servidor não sabe se um recibo já foi revelado, e o mesmo recibo pode ser revelado de novo até vencer.
  - Aceito, porque o total é sempre o mesmo e só o mestre tem o recibo.
  - Os clientes deduplicam pelo `rollId`, e o aparelho do mestre marca a rolagem como revelada e esconde o botão.

## 10. Histórico e rolagem local

### Histórico (dona)

- As últimas 100 rolagens, no `localStorage`, numa chave por conta: `rpgworld:rolls:<userId>`. É isolado por conta e por perfil do navegador; o celular e o computador não dividem.
- **Expiração:** cada entrada vence 7 dias depois de rolada; as vencidas são apagadas ao ler e ao gravar.
- **Logout:** a chave da conta é apagada.
- **Deduplicação:** pelo `rollId`, que vem do servidor. Guarda as rolagens próprias e as da mesa recebidas pelo canal.
- Toda leitura e escrita vai em `try/catch`; sem `localStorage`, o app funciona sem histórico.

### Rolagem local (dona)

- **Quando:** sem internet, e no `/demo` (que não tem login). Rola no aparelho com o mesmo motor e os valores da tela.
- **Marcação:** "local, não verificada". Nunca vai para a mesa e nunca gera recibo.
- **Histórico do demo:** isolado numa chave própria, `rpgworld:rolls:demo`, apagada ao sair do demo **(revisão)**.
- **Falha da rolagem oficial (revisão):** quando a rota falha (sem rede, erro do servidor), a tela diz o que falhou e oferece "rolar localmente", que só acontece com esse toque. Nunca troca sozinha.

## 11. Aba Batalha

- **Onde:** uma aba nova na ficha, ao lado de Status, Lore, Magias e Mochila **(dona)**.
- **Celular:** a barra passa a ter 5 abas; o ícone não pode repetir o `Sword`, que a Mochila já usa (`useSheetTabs.ts:25-35`) **(revisão, F10)**.
- **Só leitura (dona).** Mostra:
  - o seletor de destino (seção 7);
  - PV, CA, iniciativa e deslocamento;
  - os ataques, cada um com o botão de acerto e o de dano;
  - as salvaguardas, as perícias e os testes de atributo, com o botão de dado;
  - o rolador livre (d4, d6, d8, d10, d12, d20, d100, ou uma fórmula);
  - o histórico.
- **Antes de rolar (revisão, B1):** um seletor normal, vantagem ou desvantagem, que vale para a próxima rolagem e volta para normal depois. O mestre pode dizer "com vantagem" antes de alguém rolar.
- **Botão de dado:** alvo de 44 px no mínimo, separado do nome e do valor, com rótulo para leitor de tela ("Rolar Furtividade com vantagem").
- **Resultado:** um painel perto da linha (no celular, uma folha que sobe de baixo) com o total grande e "ver a soma".
  - Um 20 ou 1 natural tem destaque discreto.
  - O resultado é anunciado com `aria-live="polite"`, sem animação com "reduzir movimento", e as cores vêm dos tokens.
- **Dano (dona):** acerto e dano são rolagens separadas.
  - Depois de um acerto com 20 natural, o botão de dano daquela ação já vem com "crítico" marcado, e a pessoa pode desmarcar.
  - A pessoa também pode marcar "crítico" sozinha antes de rolar o dano.
- **Iniciativa (dona; caminhos pela revisão M8):** quando o destino é `party:X` e o personagem está no combate ativo de X, o resultado tem "aplicar ao combate", que só acontece com esse toque. São dois caminhos, cada um com a permissão que já existe:
  - **Jogador, no próprio personagem:** `set_my_initiative` (`20261109130000_encounter_player_initiative.sql`), que exige ser o dono do personagem jogador, membro ativo, com o personagem levado à mesa. Aceita de −10 a 99.
  - **Mestre:** a atualização da coluna `initiative` do participante, que a política de UPDATE reserva ao mestre do combate.
  - O participante é sempre o do personagem no combate ativo **daquela** mesa; nunca outro combate.
- **Textos** em `messages/en.json` e `messages/pt.json` (es e sv vêm do Weblate).

## 12. Mestre na mesa

- Rolador livre na tela da mesa, com o botão "escondida" ligado ou desligado **(Claude)**.
- O mestre também rola pelos personagens levados àquela mesa, os dos jogadores e os NPCs, com os mesmos botões da Batalha, em modo leitura **(dona)**. A autorização é a da seção 7.
- Monstro sem ficha usa o rolador livre até as criaturas entrarem em arquivo (#287).

## 13. Discord: login, conexão e bot

### Login e conexão

- Provedor Discord no Supabase Auth.
- Quem já tem conta liga o Discord numa tela de "contas conectadas" (ligação manual de identidades, que precisa ser ligada na configuração do Supabase Auth).
- **Escopo de e-mail:** obrigatório, porque a exclusão de conta é por link no e-mail (`delete-account.use-case.ts`) **(revisão, F10)**.
- Conta nova pelo Discord ganha o nome de usuário gerado de hoje (`mandatory_username.sql`).
- Entra antes do bot, com teste de permissão próprio **(revisão)**.

### Segurança do bot: desenho próprio antes da fase do bot (revisão, B3)

**Itens que o desenho de segurança tem que fechar (revisão, F15):** o tamanho e o conteúdo do identificador do botão "mostrar no canal" (o `custom_id` do Discord tem limite de tamanho, então o recibo pode não caber nele); o vínculo do recibo ao contexto de publicação (canal, servidor, interação de origem); recibos do Discord separados dos da web (chaves ou `kid` distintos, e um recibo de um nunca aceito pelo outro); e o que acontece num segundo clique no mesmo botão.

Este desenho **não** decide como o bot age em nome da pessoa. **Etapa formal:** antes de qualquer código do bot, um desenho de segurança próprio escolhe e justifica o caminho e precisa de **aprovação independente** (revisão independente aprovando, depois a dona). Sem essa aprovação a fase do bot não começa. Ela não bloqueia as fases 1 a 6. O que já fica fixado:

- **Os mesmos casos de uso:** o bot chama os mesmos casos de uso da API do app, com as mesmas permissões, incluindo a tabela da seção 7 **(dona)**.
- **Hoje:** os repositórios usam o cliente da sessão por cookie (`get-container.ts:19`), que o Discord não tem. O outro cliente que existe é o de serviço, sem RLS (`lib/supabase.ts:24-31`), e ler fichas com ele está proibido.
- **Candidatos para o desenho de segurança:**
  - um token de curta duração da própria pessoa, para o RLS valer de verdade;
  - funções `SECURITY DEFINER` que recebem o id da pessoa, sem acesso público e só para a função do servidor.
- **Testes de integração** repetem os casos do RLS de leitura de ficha e a tabela da seção 7.

### A rota de interações (`POST /api/discord/interactions`)

- Confere a assinatura Ed25519 no corpo cru (`req.text()`) antes de ler o JSON, e responde ao PING (tipo 1).
- **Visibilidade decidida antes de responder (revisão, M7):** a resposta adiada (tipo 5) já carrega se a mensagem final é pública ou privada (a marca de efêmera vai na própria resposta adiada), e isso não muda depois. Por isso a rota decide a visibilidade só com o que chega no comando: o nome do comando, as opções e quem pede.
  - Quando a visibilidade depende de algo que só se sabe depois de ler a ficha (por exemplo, se quem pede é a dona do personagem), a rota adia como **privada**.
  - Na resposta final, se a regra permitir público, oferece um botão "mostrar no canal", que manda uma mensagem nova.
  - **O clique revalida tudo (revisão):** o clique é uma interação nova. A rota confere de novo a assinatura, quem clicou (tem que ser quem rolou), e a regra de visibilidade da tabela abaixo com a ficha e as permissões **daquele momento**. O botão não carrega o resultado, e o total publicado nunca vem do cliente; como ele carrega a prova (recibo próprio do Discord, válido por no máximo 15 minutos, o prazo do token de resposta) fica para o desenho de segurança (F15). Rolagem do mestre pela ficha de outra pessoa nunca ganha o botão e, se o clique chegar mesmo assim, é recusada.
- A resposta completa sai depois com `after()` do Next (ver `node_modules/next/dist/docs/` antes de usar).

### Comandos, em inglês (dona)

- `/roll formula:<texto> public:<sim/não>`
- `/check what:<perícia, salvaguarda ou atributo> character:<personagem> mode:<normal/advantage/disadvantage> public:<sim/não>`
- `/sheet character:<personagem>`

**Visibilidade (dona, R00):**

| Comando  | Padrão  | Pode mudar?                                                                                                               |
| -------- | ------- | ------------------------------------------------------------------------------------------------------------------------- |
| `/roll`  | Público | Sim, `public:no` responde só para quem pediu                                                                              |
| `/check` | Privado | `public:yes` só para a dona da ficha; para o mestre rolando pela ficha de outra pessoa, a resposta é sempre privada na v1 |
| `/sheet` | Privado | Não                                                                                                                       |

- **Autocompletar (revisão):** o valor é o id estável do personagem e o rótulo é o nome, e a lista traz só os personagens que a pessoa pode ler pelas mesmas permissões. O mestre vê os da mesa dele.
- **Idioma:** as respostas seguem o idioma que o Discord manda em cada interação (`locale`), com inglês quando não for en nem pt. O app não guarda idioma por conta (só o cookie `NEXT_LOCALE`), e assim não precisa de migration **(Claude)**.
- **Instalação (dona, R00):**
  - em qualquer servidor e também como app pessoal (instalação de usuário);
  - os comandos são registrados globalmente, nos dois contextos;
  - não há canal ligado a mesa: o bot não publica nada sozinho, só responde a comandos.
- **O que o bot não faz na v1:** gravar no histórico do app; ligar canal do Discord a mesa; publicar o que acontece no app; rolar escondido para uma mesa (o `hidden` da mesa é só no app).

## Ordem de entrega

1. Motor (`shared/dice/`), gramática, tags de D&D e as regras por edição da seção 4.
2. Rota de rolagem (sem gravar), autorização da seção 7, limite de uso e o evento `roll` da mesa.
3. Modelo de ações e itens equipados (migration de adição, `system_data.actions`, validação no servidor, testes de ida e volta).
4. Aba Batalha, histórico e rolagem local.
5. Mestre na mesa: rolagem escondida, recibo e revelar.
6. Login e conexão pelo Discord.
7. Desenho de segurança do bot, com aprovação independente formal.
8. Bot: rota de interações e comandos, só depois do passo 7 aprovado.

Cada entrega tem seu plano, seu PR e seu "conferir no app".

## Decisões R0 a R5 e R00 (dona, 05/12)

Vieram da segunda revisão independente como recomendação e foram **confirmadas pela dona em 05/12**.

- **R0. Destino:** seletor; uma única mesa com combate ativo vem marcada; com mais de uma, "só para mim" até escolher; ficha aberta de dentro de uma mesa usa essa mesa, se autorizado.
- **R00. Bot:** em qualquer servidor e instalação pessoal; `/roll` público por padrão; `/check` privado por padrão, com público explícito só para a dona da ficha; `/sheet` sempre privado; mestre pela ficha de outra pessoa no Discord recebe resposta privada.
- **R1. Equipado:** booleano por pilha.
- **R2. Condições:** detectar e avisar as não aplicadas, só no contexto da mesa escolhida.
- **R3. Iniciativa:** a salva, sem somar bônus de novo.
- **R4. Percepção passiva:** pela regra de cada edição.
- **R5. Recibo:** 12 horas desde a emissão.

## Aprovações

- **Arquitetura:** aprovada pela revisão independente final de 05/12, sobre `d4de9b24`, com correções pontuais (F12 a F17) incorporadas sem mudança de arquitetura.
- **Revisão independente encerrada** em 05/12, sobre `fc46db38`: 0 bloqueios, 0 achados pendentes, sem novo ciclo de arquitetura. As próximas revisões avaliam os planos e os PRs de cada fase, sem reabrir decisões encerradas salvo evidência concreta de erro, incompatibilidade ou risco. Aprovar o desenho não aprova código futuro.
- **Acompanhamento:** épico #362, com as oito etapas nas sub-issues #363 a #370 (Planned / Later). Os commits citados acima são da revisão local antes do PR; no GitHub o desenho entra num commit só.
- **Dona:** aprovado em 05/12: R0 a R5, R00 e o desenho completo (commit `fc46db38`), o épico com as oito sub-issues e a ordem depois do conteúdo do SRD.
- **Desenho de segurança do bot:** pendente; etapa formal antes da fase 8.

## O que fica com o construtor

Os nomes exatos das rotas, dos tipos e das funções; o limite de rolagens por minuto; o ícone da aba; como guardar a escolha de destino por personagem. O caminho de segurança do bot fica com o desenho próprio da fase 7, não com o construtor.

## Conferência das revisões

Cada achado foi conferido; nenhum foi recusado.

| Achado                 | Conferido em                                                                                                                                                                                                                                              | Resultado                                                                                                            |
| ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| B1 vantagem depois     | Desenho anterior (resultado com "rolar o segundo d20")                                                                                                                                                                                                    | Procede: com o servidor rolando, escolher depois permite rolar de novo só quando o primeiro foi ruim. Agora é antes. |
| B2 entre mesas         | `party_characters` (PK `(party_id, character_id)`) e leitura do mestre por mesa (`20261031155739_party_gm_reads_characters.sql`)                                                                                                                          | Procede: ler por uma mesa não pode autorizar publicar em outra. Tabela na seção 7.                                   |
| B3 Discord             | `get-container.ts:19`, `lib/supabase.ts:24-31`                                                                                                                                                                                                            | Procede: virou desenho próprio antes da fase 7.                                                                      |
| M1 PROF na arma        | Fórmula padrão anterior (`d20 + PROF + DEX` sempre)                                                                                                                                                                                                       | Procede.                                                                                                             |
| M2 personalizada       | Desenho anterior não dizia se somava                                                                                                                                                                                                                      | Procede: agora substitui.                                                                                            |
| M3 dado principal      | Desenho anterior                                                                                                                                                                                                                                          | Procede: seção 1.                                                                                                    |
| M4 ids                 | Desenho anterior não tinha id para geradas                                                                                                                                                                                                                | Procede: `gen:<itemRef>:<forma>`.                                                                                    |
| M5 várias ações        | Adaga no `srd-5.1/items.json`: propriedades `F`, `L`, `T` (acuidade, leve, arremesso), alcance `20/60`                                                                                                                                                    | Procede: uma ação por forma de uso, mais as salvas.                                                                  |
| M6 duas regras         | `srd-5.1/i18n/en/classes.json` (Pau para Toda Obra, "rounded down", qualquer teste; Atleta Extraordinário, "round up", FOR/DES/CON, nível 7); `srd-5.2` (Pau para Toda Obra só perícia sem proficiência; Atleta Extraordinário com outro efeito, ver F12) | Procede: tabela na seção 4.                                                                                          |
| M7 visibilidade adiada | Regra do Discord para resposta adiada                                                                                                                                                                                                                     | Procede: decidida antes de adiar.                                                                                    |
| M8 iniciativa          | `20261109130000_encounter_player_initiative.sql` (jogador por `set_my_initiative`; mestre pela coluna, política de UPDATE só dele)                                                                                                                        | Procede: dois caminhos na seção 11.                                                                                  |
| Talento Confiável      | `srd-5.1` nível 11, "ability check that lets you add your proficiency bonus"; `srd-5.2` nível 7, "skill or tool proficiencies"                                                                                                                            | Confirma a seção 4.                                                                                                  |
| F12 Atleta 2024        | `srd-5.2/i18n/en/classes.json`, texto do Campeão: "Remarkable Athlete… Advantage on Initiative rolls and Strength (Athletics) checks"                                                                                                                     | Procede: a característica existe em 2024 com outro efeito; o desenho dizia que não existia. Corrigido na seção 4.    |
| F13 a F17              | Desenho em `d4de9b24`                                                                                                                                                                                                                                     | Procedem: lacunas de contrato, fechadas nas seções 5, 6, 7 e 13.                                                     |
