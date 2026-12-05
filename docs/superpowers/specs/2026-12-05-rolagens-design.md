# Rolagens: motor de dados, aba Batalha, mestre e bot do Discord

**Estado:** desenho de 05/12, **a aprovar**. Nada implementado, nenhum PR de código. Substitui a proposta [rolagens-na-ficha](../../plans/2026-12-05-rolagens-na-ficha.md), que rolava só no navegador. Pesquisa: [síntese de 05/12](../../research/2026-12-05-srd-ux-crescimento/README.md). Revisado por um revisor independente em 05/12 (achados F1 a F11, abaixo).

Quem decidiu cada ponto vem marcado: **(dona)** é decisão da Rebeca; **(Claude)** é escolha técnica que ela pode rever; **(revisão)** veio da revisão independente e foi aceita pela dona.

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
- Automação completa de condições (Exaustão, Envenenado, Bênção…) **(dona)**: na v1 elas aparecem como "não aplicadas" (seção 7).
- Sincronizar o histórico entre aparelhos **(dona)**.
- Publicar no Discord a rolagem feita no app **(dona)**.
- Outras formas de revelar além do total **(dona)**.
- Aplicar a CA da armadura equipada: fica com a decisão FICHA-12 **(dona)**.
- Botões de rolar no Status: depois que a Batalha estiver testada **(dona)**.

## Anti-objetivos

- Nada que a pessoa salvou pode se perder ou ser reinterpretado (fórmulas salvas incluídas).
- Nenhuma regra ou condição que não foi aplicada pode ficar implícita para quem joga.
- O cliente nunca publica no canal da mesa.
- O bot nunca lê com mais permissão do que a pessoa teria no app.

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

- **Gramática:** `expr := termo (('+' | '-') termo)*`; `termo := dado | número | TAG`; `dado := [quantidade] 'd' faces`. Espaços são ignorados.
- **Tags:** maiúsculas ASCII canônicas (`DEX`, `PROF`). O motor não sabe o que são: recebe uma função `resolve(tag) → { valor, rótulo } | desconhecida`, que o sistema fornece.
- **Modos da rolagem,** fora da fórmula escrita:
  - `vantagem`/`desvantagem`: o d20 principal vira dois d20, e vale o maior ou o menor.
  - `crítico`: dobra a quantidade de dados, não os números fixos.
  - `mínimo do d20` (Talento Confiável): o d20 abaixo do mínimo vale o mínimo, e a soma mostra os dois ("d20 7→10").
- **Resultado:** cada parte com nome (dado com os valores tirados, tag com rótulo, número da fórmula), o total, e os marcadores de 20 e 1 naturais.
- **Dado:** `crypto.getRandomValues`, por rejeição, sem viés de módulo. O gerador pode ser injetado nos testes.
- **Limites (Claude):** fórmula de até 120 caracteres e 12 termos; até 100 dados por termo e 100 no total; faces 2, 3, 4, 6, 8, 10, 12, 20 e 100; números de −999 a 999. Fora disso o motor recusa com erro tipado, e a tela mostra o motivo.
- **Versão da sintaxe:** toda fórmula salva leva `v: 1` **(revisão, F7)**.

## 2. Tags de D&D 5e (`shared/systems/dnd5e/`)

O sistema fornece o `resolve` a partir da ficha salva e da edição.

- **Tags da v1:** `STR DEX CON INT WIS CHA` (modificador), `PROF`, `LEVEL`. Os nomes na tela são traduzidos (`DES`, `prof`…), mas o que se salva é sempre a tag canônica **(revisão, F7)**.
- **Tag desconhecida:** o servidor recusa ao salvar, nunca soma 0 **(revisão, F7)**.
- **Catraca das tags salvas:** um teste, como o das chaves de conteúdo (`content.unit.test.ts`), lista as tags já aceitas; uma tag não pode sumir nem mudar de sentido **(revisão, F7)**.

## 3. Modificadores: intrínsecos, explícitos e situacionais (Claude)

A soma explicada separa três grupos, sempre com nome:

1. **Intrínsecos:** vêm da ficha e da regra, calculados pelo servidor. Modificador do atributo, proficiência, especialização, meia proficiência do Bardo, Talento Confiável. Mudam sozinhos quando a ficha muda.
2. **Explícitos:** o que a pessoa escreveu na fórmula da ação (`+ 2`, `+ 1d4`). Aparecem como "da fórmula".
3. **Situacionais:** escolhidos na hora (vantagem, desvantagem, crítico) ou listados como **não aplicados** (seção 7). Na v1 não há campo de bônus avulso na hora da rolagem, salvo no rolador livre.

A tela do resultado mostra o total grande e, ao tocar em "ver a soma", os três grupos.

## 4. Regras por edição

Todas conferidas no texto de `content/dnd5e/srd-5.1` e `srd-5.2` antes de implementar; o construtor confirma níveis e redação no `classes.json` de cada fonte.

- **Pau para Toda Obra (Bardo) (revisão, F5):**
  - 2014: metade da proficiência, arredondada para baixo, em **qualquer teste de atributo** sem proficiência: perícia, atributo puro e ferramenta.
  - 2024: só em teste de **perícia** sem proficiência.
  - O código de hoje (`HALF_PROFICIENCY_FEATURES`, `class-progression.ts:120-124`) só conhece 2014. Ganha `appliesTo: 'any-check' | 'skill-check'` por edição, com testes de atributo puro, perícia e passiva nas duas.
- **Atleta Extraordinário (Campeão, 2014):** o mesmo mecanismo, já descrito em `HALF_PROFICIENCY_FEATURES`.
- **Exibição do Bardo (dona):** a ficha mostra `(+2) 0`: entre parênteses a meia proficiência, depois o valor sem ela, com uma dica ao passar o mouse ou tocar.
  - A ficha do Bardo tem a opção "aplicar meia proficiência", ligada por padrão **(Claude)**. Fica em `system_data.settings.halfProficiency` (`true`/`false`); a ausência vale ligada, então nenhuma ficha existente muda. Vale para o Pau para Toda Obra e para o Atleta Extraordinário, e também para a passiva se R4 for sim.
  - Na v1 o `(+2) 0` aparece só na Batalha; o Status ganha junto com os botões de dado, depois **(dona, ordem da Batalha)**.
  - Ligada, a rolagem soma a meia proficiência como parte com nome; desligada, some o `(+2)` e a rolagem não soma.
  - É valor calculado: nada salvo muda.
- **Percepção passiva:** em 2014 a passiva inclui a meia proficiência; hoje ela é 10 + o valor mostrado (`calculations.ts:55-62`), sem o `(+2)` **(revisão, F9)**. Ver decisão R4.
- **Talento Confiável (Ladino):**
  - 2014, nível 11: teste de atributo em que você soma a proficiência.
  - 2024, nível 7: teste de atributo que usa uma proficiência de perícia ou de ferramenta.
  - Em ambos, o d20 de 9 ou menos vale 10 (modo `mínimo do d20`), e a soma mostra o valor tirado e o usado.
- **Acuidade (dona):** o ataque usa o maior entre FOR e DES por padrão. A ação permite escolher FOR ou DES.
  - Arma à distância usa DES.
  - Arma de arremesso sem acuidade usa FOR.
- **Proficiência na arma:** vem das proficiências calculadas da ficha (`effectiveProficiencies`), não do item **(revisão, F8)**.
- **Crítico:** num 20 natural no ataque, o dano dobra os dados, não os números fixos, nas duas edições.

## 5. Itens equipados

- **Campo novo:** `inventory_items.equipped boolean NOT NULL DEFAULT false`, migration só de adição (`RULES_REFERENCE.md` §9). Nenhuma entrada existente muda.
- **Booleano, não quantidade (Claude, decisão R1):** a mochila guarda pilhas (`UNIQUE (container_id, item_ref)` com `quantity`). "Equipado" quer dizer "esta pilha está à mão". Duas espadas curtas para lutar com duas armas são uma pilha de 2, equipada.
- **O que se equipa (dona):** armas, armaduras e escudos. A CA não muda sozinha (FICHA-12).
- **Onde:** só nos containers do personagem (`backpack`, `chest`). O baú da mesa (`party_chest`) não tem a opção, e mover uma pilha para lá a desequipa.
- **Onde se edita:** na Mochila. A Batalha só mostra.

## 6. Ações

Uma ação é algo que se rola com nome: "Ataque Adaga", com acerto e dano.

- **Ação padrão, sem salvar nada (Claude):** toda arma equipada gera na hora uma ação padrão a partir do item.
  - Acerto: `d20 + PROF + <atributo>`, com o atributo pela regra de acuidade, distância e arremesso.
  - Dano: `<dados do item> + <atributo>`, com o tipo de dano.
  - Dano versátil: segunda linha de dano.
  - Correções do SRD chegam sozinhas às ações padrão.
- **Itens:** `inventory_items.item_ref` é sempre uma chave de conteúdo do SRD hoje (não há item próprio). Quando o homebrew existir (`homebrew:<uuid>`), o mesmo caminho vale: a ação padrão sai dos dados do item se ele tiver dano.
- **Ação salva:** só quando a pessoa ajusta uma ação padrão ou cria uma do zero (Ataque Desarmado, um truque, "Fúria + ataque").
  - Fica em `characters.system_data.actions`, uma lista em JSON. É a mesma coluna da ficha: segue o RLS da ficha e já é copiada por `duplicate_character` (`inventory.sql:449-451`) **(Claude)**.
  - Campos: `id`, `name`, `itemRef?` (a chave do conteúdo, `dnd5e:<fonte>:item:<id>`), `attack?: { v, formula, ability: 'auto' | 'STR' | 'DEX' }`, `damage?: [{ v, formula, type }]`.
  - Validada no servidor ao salvar (sintaxe, limites, tags conhecidas).
- **Ciclo de vida da ação ligada a item (revisão, F4):** a ligação é pela chave do item (`itemRef`), não pela linha da mochila, porque desfazer uma remoção recria a linha.

  | O que acontece                                          | Ação salva                                                                                   |
  | ------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
  | Item removido da mochila                                | Fica salva e sai da Batalha. Na Mochila, numa lista "ações sem item", com a opção de apagar. |
  | Desfazer a remoção                                      | Volta à Batalha, porque a chave é a mesma.                                                   |
  | Item movido para o baú da mesa ou para outro personagem | Fica com o personagem original, fora da Batalha. Quem recebe ganha a ação padrão do item.    |
  | Duplicar o personagem                                   | Copiada junto com `system_data`.                                                             |
  | Item desequipado                                        | Fica salva e sai da Batalha até equipar de novo.                                             |
  | Mesmo item em dois containers do personagem             | Aparece uma vez se qualquer pilha estiver equipada.                                          |

## 7. Nada implícito: o "não aplicado" (dona, revisão F6)

Toda soma que poderia ser afetada por algo que o app não aplica diz isso, com nome:

- **Condições do combate ativo:** o servidor lê as condições do personagem no combate em andamento (`encounter_participants.conditions`), se houver, e lista as que afetam a rolagem, por exemplo "Exaustão nível 2: não aplicada". Na v1 nada é aplicado sozinho (decisão R2).
- **Iniciativa:** é um campo que a pessoa digita (`types.ts:31`). Rolar iniciativa usa o campo como está, e a soma diz "iniciativa da ficha". Em 2014, quando o Pau para Toda Obra valeria, a soma avisa que ele não foi somado, porque o campo pode já incluí-lo (decisão R3).
- **Rolagem local** (seção 10): marcada "local, não verificada".

## 8. A rota de rolagem e a mesa

- **`POST /api/rolls`:**
  - Entrada: `{ characterId?, partyId?, what, mode?, hidden? }`, em que `what` é `save:DEX`, `skill:stealth`, `check:STR`, `initiative`, `action:<id>:attack` (ou `:damage:<n>`) ou `free:<fórmula>`.
  - O servidor lê a ficha, monta a fórmula, rola e devolve o resultado com as partes.
  - **Não grava nada** **(Claude)**.
- **Quem pode rolar por um personagem:** a dona do personagem e o mestre de uma mesa em que o personagem está **(dona)**. A permissão de ler a ficha é a de hoje (`20261031155739_party_gm_reads_characters.sql`), e rolar não dá permissão de editar.
- **O resultado registra separado** quem rolou e por qual personagem: "Mestre rolou Furtividade por Ana: 17" **(dona)**.
- **Limite de uso (Claude):** na v1, um limite por instância do servidor, em memória, de melhor esforço (o construtor escolhe; 60 por minuto por pessoa é um bom começo). Ele não segura um abuso distribuído entre instâncias; aceito porque a rota não grava nada e não custa banco. Se aparecer abuso, um limite com armazenamento vira trabalho próprio.
- **A mesa (revisão, F3):**
  - Hoje ninguém publica pelo cliente: não há política de INSERT em `realtime.messages` (`20261115220000_party_realtime.sql:7-9`). Isso continua.
  - Quando a rolagem é numa mesa e não é escondida, **a própria rota publica** no tópico `party:<id>` um evento novo, `roll`, com o resultado público: `rollId`, quem rolou, por qual personagem, o que rolou, as partes e o total.
  - É a primeira mensagem com conteúdo nesse canal. É segura porque é pública para todos que escutam (a mesma política `party_channel_listen`) e só sai do servidor. Fica registrado no comentário da migration ou da rota.
  - Rolagem escondida **nunca** vai para o canal.
  - Quem está com o canal fora do ar perde as rolagens desse intervalo. A tela usa o indicador `live` (`usePartyChannel.ts:112`) para mostrar que pode estar faltando algo.
  - Os clientes descartam um `rollId` repetido.

## 9. Rolagem escondida do mestre e o recibo assinado (revisão, F1)

- **O mestre sempre vê a conta inteira.** A rolagem escondida fica só no histórico do aparelho dele **(dona)**.
- **Recibo:** a rota devolve um recibo só nas rolagens escondidas de mesa.
  - Conteúdo: versão, `kid` (qual chave assinou), `rollId` (gerado pelo servidor), quem rolou, `partyId`, `characterId` ou nenhum, visibilidade `hidden`, total, emitido em e válido até.
  - Assinado com HMAC-SHA256, com uma chave que só o servidor tem (`ROLL_RECEIPT_SECRET`, trocável pelo `kid`).
- **Validade:** 12 horas, o bastante para uma sessão **(Claude, decisão R5)**.
- **Revelar: `POST /api/parties/<id>/rolls/reveal { receipt }`.** O servidor:
  1. confere a assinatura e a validade;
  2. confere que a mesa do recibo é a do endereço;
  3. confere que quem pede é quem rolou;
  4. confere que essa pessoa **ainda é** mestre da mesa agora, não só quando rolou.

  Então publica no canal um `roll` com `rollId`, "Mestre" e **só o total** **(dona)**.

- **Repetição aceita:** sem banco, o servidor não sabe se um recibo já foi revelado. O mesmo recibo pode ser revelado de novo até vencer.
  - Isso é aceito, porque o total é sempre o mesmo e só o mestre tem o recibo.
  - Os clientes deduplicam pelo `rollId`, e o aparelho do mestre marca a rolagem como revelada e esconde o botão.

## 10. Histórico e rolagem local

- **Histórico (dona):** as últimas 100 rolagens, no `localStorage`, numa chave por conta (`rpgworld:rolls:<userId>`).
  - Vencem em 7 dias e são apagadas ao sair da conta.
  - É do navegador, não da pessoa: o celular e o computador não dividem.
  - Guarda as rolagens próprias e as da mesa recebidas pelo canal.
  - Toda leitura e escrita vai em `try/catch`; sem `localStorage`, o app funciona sem histórico.
- **Rolagem local (dona):** sem internet, e no `/demo` (que não tem login), rola no aparelho com o mesmo motor e os valores da tela.
  - Aparece marcada "local, não verificada".
  - Nunca vai para a mesa e nunca gera recibo.

## 11. Aba Batalha

- Uma aba nova na ficha, ao lado de Status, Lore, Magias e Mochila **(dona)**.
- No celular, a barra passa a ter 5 abas; o ícone não pode repetir o `Sword`, que a Mochila já usa (`useSheetTabs.ts:25-35`) **(revisão, F10)**.
- Só leitura **(dona)**. Mostra:
  - PV, CA, iniciativa e deslocamento;
  - ataques (ações das armas equipadas e ações salvas), cada um com o botão de acerto e o de dano;
  - salvaguardas e perícias com o botão de dado;
  - testes de atributo;
  - o rolador livre (d4, d6, d8, d10, d12, d20, d100, ou uma fórmula);
  - o histórico.
- **Botão de dado:** alvo de 44 px no mínimo, separado do nome e do valor, com rótulo para leitor de tela ("Rolar Furtividade").
- **Resultado:** um painel perto da linha (no celular, uma folha que sobe de baixo) com o total grande e "ver a soma".
  - Vantagem e desvantagem ficam no resultado, depois da rolagem: rolam o segundo d20 e marcam o que vale.
  - Um 20 ou 1 natural tem destaque discreto.
  - O resultado é anunciado com `aria-live="polite"`, sem animação com "reduzir movimento", e as cores vêm dos tokens.
- **Dano (dona):** acerto e dano são rolagens separadas.
  - Depois de um acerto com 20 natural, o botão de dano já vem marcado "crítico", e a pessoa pode desmarcar.
  - A pessoa também pode marcar "crítico" sozinha.
- **Iniciativa (dona):** quando o personagem está num combate ativo da mesa, o resultado tem "aplicar ao combate", que usa a função que já existe, `set_my_initiative` (`20261109130000_encounter_player_initiative.sql`). Nunca aplica sem esse toque.
- **Textos** em `messages/en.json` e `messages/pt.json` (es e sv vêm do Weblate).

## 12. Mestre na mesa

- Rolador livre na tela da mesa, com o botão "escondida" ligado ou desligado **(Claude)**.
- O mestre também rola pelos personagens da mesa, os dos jogadores e os NPCs, com os mesmos botões da Batalha, em modo leitura **(dona)**.
- O NPC do mestre que é ficha (`kind`) segue a mesma regra. Monstro sem ficha usa o rolador livre até as criaturas entrarem em arquivo (#287).

## 13. Discord: login, conexão e bot

- **Login com Discord e conexão de conta:** provedor Discord no Supabase Auth.
  - Quem já tem conta liga o Discord numa tela de "contas conectadas" (ligação manual de identidades, que precisa ser ligada na configuração do Supabase Auth).
  - Pede o escopo de e-mail: a exclusão de conta é por link no e-mail (`delete-account.use-case.ts`) **(revisão, F10)**.
  - Conta nova pelo Discord ganha o nome de usuário gerado de hoje (`mandatory_username.sql`).
  - Entra antes do bot, com teste de permissão próprio **(revisão)**.
- **Rota de interações (`POST /api/discord/interactions`):**
  - Confere a assinatura Ed25519 no corpo cru (`req.text()`) antes de ler o JSON, e responde ao PING (tipo 1).
  - Para comandos, responde "pensando…" (tipo 5) e completa depois com `after()` do Next (ver `node_modules/next/dist/docs/` antes de usar).
- **Mesmas permissões do app (revisão, F2):**
  - O bot descobre a pessoa do RPG World pela identidade Discord ligada e chama **os mesmos casos de uso** da API do app.
  - A leitura da ficha tem que valer o mesmo que o RLS: a dona e o mestre da mesa.
  - Os repositórios hoje usam o cliente da sessão por cookie (`get-container.ts:19`), que o Discord não tem. O construtor escolhe entre:
    - um cliente com um token de curta duração da própria pessoa, para o RLS valer de verdade (preferido);
    - funções `SECURITY DEFINER` que recebem o id da pessoa, sem acesso público e só para a função do servidor.
  - Em qualquer dos dois, testes de integração repetem os casos do RLS de leitura de ficha.
- **Comandos em inglês (dona):**
  - `/roll formula:<texto> hidden:<sim/não>`.
  - `/check what:<perícia, salvaguarda ou atributo> character:<nome> advantage:<normal/vantagem/desvantagem>`.
  - `/sheet character:<nome>`.
  - O personagem tem autocompletar com os personagens da pessoa.
  - As respostas seguem o idioma que o Discord manda em cada interação (`locale`), com inglês quando não for en nem pt. O app não guarda idioma por conta (só o cookie `NEXT_LOCALE`), e isso evita uma migration **(Claude)**.
  - O mestre usa `/check` e `/sheet` pelos personagens da mesa dele, como no app: o autocompletar lista os personagens que a pessoa pode ler, pelas mesmas permissões **(dona, seção 8)**.
- **Visibilidade no Discord:** `/sheet` responde só para quem pediu. `/roll` e `/check` respondem no canal, e com `hidden` só para quem pediu.
- **O que o bot não faz na v1:** gravar no histórico do app; ligar canal do Discord a mesa; publicar o que acontece no app.

## Ordem de entrega

1. Motor (`shared/dice/`) e tags de D&D, com as regras por edição da seção 4.
2. Rota de rolagem (sem banco), limite de uso e o evento `roll` da mesa.
3. Modelo de ações e itens equipados (migration de adição, `system_data.actions`, validação no servidor).
4. Aba Batalha, histórico e rolagem local.
5. Mestre na mesa: rolagem escondida, recibo e revelar.
6. Login e conexão pelo Discord.
7. Bot: rota de interações e comandos.

Cada entrega tem seu plano, seu PR e seu "conferir no app".

## Decisões restantes

Da dona (a recomendação do Claude vem primeiro):

- **R0. Para qual mesa vai a rolagem da Batalha?** Um personagem pode estar em várias mesas (`party_characters`). Recomendado: um seletor na Batalha, visível só quando o personagem está em alguma mesa, que vem marcado na mesa com combate ativo e senão em "só para mim"; quem joga também tem "só para mim" a qualquer momento, sem recibo (não é escondida, só não publica).
- **R00. Onde o bot funciona?** Recomendado: instalável em qualquer servidor e também pela própria pessoa (instalação de usuário), com `/sheet` sempre só para quem pede. A outra opção é só no servidor da comunidade. Instalar em qualquer servidor significa que os valores de uma ficha podem aparecer em qualquer canal onde a pessoa rolar.

- **R1. Equipado:** booleano por pilha (recomendado) ou quantidade equipada? A quantidade só faz diferença para quem carrega muitas da mesma arma e quer distinguir quantas estão à mão.
- **R2. Condições do combate na v1:** só avisar "não aplicada" (recomendado) ou já aplicar a Exaustão (desvantagem em 2014, −2 por nível em 2024)?
- **R3. Iniciativa:** usar o campo digitado e avisar (recomendado), ou passar a calcular a iniciativa (DES + Pau para Toda Obra em 2014 + bônus)? Calcular muda o número que a ficha mostra hoje.
- **R4. Percepção passiva do Bardo em 2014:** passar a incluir a meia proficiência (recomendado, é a regra) ou manter como está? Incluir muda o número mostrado (valor calculado, nada salvo muda).
- **R5. Validade do recibo:** 12 horas (recomendado) ou até o fim do dia?

O que fica com o construtor: os nomes exatos das rotas e dos tipos, o limite de rolagens por minuto, como ligar o cliente com token curto ao RLS, e o ícone da aba.
