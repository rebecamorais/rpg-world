# Edição da mesma ficha em dois aparelhos

**Estado:** CONC-D1 aprovada pela Rebeca em 19/12/2026. A CONC-D2 (o mesmo campo da Lore) e a CONC-D3 (passar a vez repetido) são propostas de 28/12 e esperam a decisão dela. Feitos: o rascunho depois do conflito (#455) e os toques que mandam só o que mudam. Detectar antes de salvar continua só ideia.

## Como é hoje

- **Botão Salvar:** manda só os campos mudados e a `revision` que a ficha tinha. Se outro aparelho salvou no meio, o servidor responde 409, a barra mostra "Recarregar" e o rascunho fica por cima da cópia nova.
- **Toques de jogo** (PV, espaço gasto, dado de vida, recurso): salvam na hora, sem `revision`, porque dano do mestre não pode virar conflito.
- **No servidor** (`update-character.use-case.ts`): `attributes`, `skills`, `resources` e `classChoices` são juntados chave por chave; `savingThrowProficiencies`, `proficiencies`, `spellSlots`, `spellPoints`, `hitDice`, `deathSaves`, `actions`, `hiddenActions` e `dismissedChoices` chegam inteiros e substituem.
- **No banco:** `row_version` é o compare-and-set da linha inteira, com até três tentativas. Uma escrita nunca apaga em silêncio outra que entrou entre a leitura e a gravação; o que pode se perder é o que o próprio pedido traz velho.

## O que estava errado

1. **Rascunho depois do "Recarregar" (corrigido).** A edição de um mapa guardava o mapa inteiro da cópia antiga. Comparada com a cópia nova, parecia que a pessoa tinha mudado também o que o outro aparelho salvou, e o Salvar seguinte desfazia isso, sem novo conflito. Agora o `useDraft` guarda a cópia em que a edição foi feita e junta em três vias (`mergeEdit`): o que a pessoa não mudou vem do servidor. Mudado dos dois lados, vale a edição que está na tela, que a pessoa vê antes de salvar.
2. **Toques levavam junto valores digitados à mão (corrigido).** Gastar um espaço manda `spellSlots` inteiro, com o `max` de todos os círculos; gastar um dado manda `hitDice` com o `die`; gastar um recurso manda a entrada toda, com `overrides` e `custom`. Se o outro aparelho mudou o máximo e esta tela não recarregou, o toque volta o máximo antigo, sem conflito.

## Os toques

Um pedido de jogo diz **só o que o toque muda**, e o servidor aplica na cópia salva:

```ts
// PUT /api/characters/:id, ao lado de `updates`
play?: {
  spellSlotsUsed?: Record<string, number>; // círculo → gastos
  hitDiceSpent?: number;
  resourcesUsed?: Record<string, number>;  // chave → usos
  spellPointsCurrent?: number;
}
```

- **Valor final, não soma.** Repetir o mesmo pedido dá o mesmo resultado, como hoje. Somar (`+1`) pediria chave de idempotência, como nas moedas.
- **Limite na exibição.** O servidor guarda o número pedido entre 0 e o limite do schema; o máximo continua limitando só o que aparece (`effectiveState`).
- **Círculo ou recurso que não existe mais:** círculo sem entrada cria `{ max: 0, used }`? Não: é ignorado, e a resposta traz a ficha para a tela se corrigir. Recurso de classe sem entrada cria `{ used }`, como hoje; `custom:` apagado no outro aparelho não volta.
- **Compatibilidade:** `updates` continua aceitando os mapas inteiros, porque páginas abertas durante o deploy ainda mandam assim. Sem migration.
- **Magia de Pacto:** os espaços próprios (branch `feat/magia-de-pacto`) mexem nos mesmos arquivos e têm uma proteção própria contra escrita velha. Esta parte vem **depois** dela, e o gasto de pacto entra em `resourcesUsed`.

### E os mapas que o Salvar manda inteiros

`savingThrowProficiencies`, `proficiencies` e `spellSlots` podem continuar inteiros: o Salvar leva a `revision`, e qualquer mudança neles no outro aparelho dá 409. Com a correção 1, o "Recarregar" já junta certo. Listas (`actions`, `hiddenActions`) continuam valendo por inteiro a do rascunho; juntar por `id` fica para quando alguém perder uma ação de verdade.

### Detectar antes de salvar

Opcional, depois: mandar `revision` também na resposta dos toques (já vem) e, se ela subiu, mostrar "a ficha mudou em outro aparelho" antes do Salvar. Hoje isso só aparece no 409.

## Testes que a proposta pede

| Caso                                                                    | Nível                    |
| ----------------------------------------------------------------------- | ------------------------ |
| A muda o máximo do círculo 1, B (tela velha) gasta um: o máximo fica    | integração               |
| A troca o dado de vida, B gasta um dado: o dado novo fica               | integração               |
| A edita os usos de um recurso, B gasta: a edição fica                   | integração               |
| A apaga um recurso próprio, B toca nele: não volta                      | integração               |
| O mesmo pedido duas vezes dá o mesmo número                             | unit                     |
| Cliente antigo com o mapa inteiro continua salvando                     | unit                     |
| Toque falha sem rede: volta ao que o servidor tem, com "Tentar de novo" | unit (já existe, manter) |
| Dois navegadores: 409, Recarregar, Salvar, e os dois valores ficam      | e2e                      |

## Decisão para a Rebeca

**CONC-D1 (aprovada em 19/12):** implementar `play` depois da Magia de Pacto.

## Como ficou (decisões do Claude)

- **Quem decide o que é toque:** `splitPlay` (`shared/systems/dnd5e/play-changes.ts`) compara a mudança com a cópia da tela. Só o gasto mudou, vai em `play`; mudou mais alguma coisa no campo, vai inteiro em `updates`, como antes. Nenhum botão precisou mudar. O servidor aplica com `applyPlay`, a mesma função que a tela usa para mostrar na hora.
- **Descanso longo** manda todos os círculos, também os que parecem inteiros nesta tela: senão um espaço gasto no outro aparelho continuaria gasto depois do descanso.
- **Limite conhecido:** pontos de magia, dados de vida e recursos de um descanso são calculados com o máximo e o nível que a tela tem. Se o outro aparelho aumentou o máximo e esta tela não recarregou, o descanso devolve até o máximo antigo. Antes, ele também desfazia o máximo novo.
- **Espaço de Pacto** que voltou para os comuns no outro aparelho fica de fora, como o recurso próprio apagado.
- **A resposta de um toque traz os gastos e os máximos salvos.** A tela já esperava isso para dizer "a ficha mudou em outro aparelho" quando um toque nos espaços de Pacto era ignorado (#445), mas a API só respondia a revisão, então o aviso nunca aparecia fora dos testes. Agora aparece.
- **Se a versão do app no servidor não conhecer `play`** (volta de versão com a página aberta), a resposta vem sem esses campos: a tela lê a ficha de novo e avisa, em vez de mostrar um gasto que não foi salvo.

## Proposta de 28/12: o mesmo campo da Lore em dois aparelhos (CONC-D2)

A Lore já manda só os campos editados (#487), então mexer em campos diferentes não perde nada. Sobra um caso: os dois aparelhos editam **o mesmo** campo. Quem salva por último substitui o texto inteiro, sem aviso, e numa história de várias páginas isso pode ser muita coisa. A gravação (`supabase-lore.repository.ts`) não compara nada.

| Opção                                                                | O que a pessoa vê                                                                      | Custo                                       |
| -------------------------------------------------------------------- | -------------------------------------------------------------------------------------- | ------------------------------------------- |
| **A. Avisar e mostrar os dois textos** (recomendada, também pelo PM) | o Salvar para, e o campo mostra embaixo o texto do outro aparelho, para copiar ou usar | um PR, sem migration                        |
| B. Só avisar, como na ficha                                          | "Recarregar" na barra; o rascunho continua no campo e substitui no próximo Salvar      | menor, mas a pessoa não vê o que vai apagar |
| C. Juntar os textos sozinho                                          | nada                                                                                   | pode misturar frases; difícil de explicar   |

**Desenho da A:**

- **O pedido leva o valor que o campo tinha quando a edição começou.** O servidor responde 409 só se aquele campo mudou. Uma versão da linha inteira daria conflito também quando o outro aparelho mexeu em outro campo.
- **A gravação é condicional:** lê a linha, compara os campos do pedido e grava só se `updated_at` ainda for o que leu, com até três tentativas, como na ficha. A primeira gravação de uma ficha sem Lore vira inserção, e a colisão da inserção é lida de novo.
- **Página antiga aberta durante o deploy** não manda o valor anterior e continua salvando como hoje: até ser recarregada, ela ainda pode substituir o texto.
- **O mesmo texto dos dois lados** não é conflito.

### Tarefa 1: o servidor recusa por campo

- **Arquivos:** `lore.schemas.ts`, `update-lore.use-case.ts`, `LoreError.ts`, `supabase-lore.repository.ts` e as mensagens de erro.
- **Testes:** o mesmo campo dá 409, com o texto salvo na resposta; campos diferentes passam; sem o valor anterior, passa; duas gravações ao mesmo tempo não se perdem (integração).

### Tarefa 2: a tela mostra os dois textos

- **Arquivos:** `useCharacterLore.ts`, `LoreTab.tsx`, `LoreSection.tsx` e as mensagens. O lugar do texto do outro aparelho é decisão visual da Rebeca, com protótipo.
- **Testes:** o rascunho não some; "Usar este texto" troca o campo; salvar depois de ver substitui de propósito; os outros campos editados são salvos normalmente; e2e com dois navegadores.

## Proposta de 28/12: "passar a vez" repetido (CONC-D3)

`end_turn` confere se a vez ainda é de quem pede, e isso já barra quase toda repetição. Escapa um caso: com **um participante ativo só**, a vez volta para ele mesmo. Se a resposta se perde e a pessoa toca de novo, a rodada avança duas vezes.

**Correção:** a tela manda também a rodada que está vendo, e a função recusa se ela já passou. É um parâmetro opcional numa função do banco, então pede migration. **Recomendação:** fazer junto da próxima migration de combate, e não num PR próprio: o caso é raro, e o mestre corrige a rodada em um toque.
