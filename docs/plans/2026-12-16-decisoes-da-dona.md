# Decisões da dona para este ciclo

**Data da aprovação:** 2026-12-16, pela Rebeca
**Issues:** [#91](https://github.com/rebecamorais/rpg-world/issues/91), [#181](https://github.com/rebecamorais/rpg-world/issues/181), [#400](https://github.com/rebecamorais/rpg-world/issues/400), [#419](https://github.com/rebecamorais/rpg-world/issues/419)
**O que este doc é:** o registro do que foi decidido e por quê. O que já foi feito fica no plano de cada parte, no PR que a entrega; este doc não guarda andamento.

As sete valem sem nova pergunta. Aprovar o comportamento **não** aprova merge, deploy nem migration em produção: isso é pedido à parte, a cada entrega.

## FICHA-5: Magia de Pacto tem reserva própria

- **Decisão:** os espaços de Magia de Pacto do bruxo ficam numa reserva própria, separada dos espaços comuns.
- **Por quê:** misturar as duas reservas em `spellSlots` faz a Batalha dizer "sem espaços" para um bruxo que tem, e quebra no dia da multiclasse.
- **Onde:** [mapa de classes](../class-sheet-map.md#decisões), decisão 5.

**Como a implementação aplica** (escolhas de implementação e regras que já valiam; não são condições da decisão):

- A reserva guarda círculo, total e restantes.
- Aparece onde a ficha já mostra magia e nos descansos, sem aba nova.
- Progressão e recuperação seguem o SRD da edição da ficha (portão por edição, decisão 9 do mapa de classes).
- Ficha existente não perde nem muda dado nenhum sozinha (regra de compatibilidade do projeto).
- Ficam de fora a multiclasse calculada e a conjuração que gasta espaço (R400 continua: rolar um ataque de magia não gasta nada).

## HB-W1: arma corpo a corpo ou à distância é um campo

- **Decisão:** corpo a corpo ou à distância é uma classificação explícita da arma, que não depende de simples ou marcial, munição, arremesso, acuidade, alcance estendido nem distância.
- **Por quê:** hoje o app deduz "à distância" da munição, e o dardo é uma exceção escrita no código.
- **Onde:** a pendência está em [homebrew-gap-analysis.md](homebrew-gap-analysis.md) (em aberto: "uma arma à distância sem munição"); a decisão está registrada só aqui.

**Como a implementação aplica** (consequências e regras que já valiam; não são condições da decisão):

- Uma arma à distância sem munição (o dardo) passa a poder ser criada.
- Arma já salva, sem o campo, continua rolando exatamente como hoje; o app não a reinterpreta em silêncio (regra de compatibilidade do projeto).

## FICHA-12: a CA é calculada, e o número manual vence

- **Data:** aprovada pela dona em 14/12 ([armadura-homebrew-preparo.md](2026-12-14-armadura-homebrew-preparo.md#ficha-12-o-que-a-dona-decidiu-1412)); entra neste registro porque as três decisões da CA abaixo (AC-F, AC-E, AC-M) respondem ao que aquele plano deixava em aberto para a A4.
- A conta sai dos itens equipados e das mecânicas que a ficha conhece.
- **Toda CA já salva continua manual.** Nenhum dado salvo é reescrito, e nenhuma ficha muda de CA no deploy.
- A ficha mostra qual das duas vale, de onde vem o número, e deixa voltar ao automático.
- Sem dado para calcular, diz por quê e nunca inventa um valor plausível. Isso decorre da AC-M (sem base conhecida, o cálculo aparece como incompleto), não é condição nova.
- **Onde:** [armadura-homebrew-preparo.md](2026-12-14-armadura-homebrew-preparo.md) (A3 a A5).

## AC-F: fórmulas de classe

- **Decisão:** a CA calculada usa as fórmulas de classe que o SRD da edição confirma (Defesa sem Armadura do bárbaro e do monge, Resiliência Dracônica), uma fórmula base por vez; elas nunca se somam.

**Como a implementação aplica** (consequências e regras do SRD; não são condições da decisão):

- Um bônus à parte (o escudo, onde a regra deixa) entra separado da fórmula base.
- Classe, subclasse, equipamento e edição decidem quem pode usar cada fórmula, como o SRD da edição diz.
- A ficha diz qual fórmula está em uso (escolha de tela).

## AC-E: efeitos temporários continuam manuais

- Conhecer ou preparar uma magia nunca liga efeito nenhum. Armadura Arcana e parecidas são o valor manual da CA.
- **Por quê:** somar sozinho exigiria saber o que está ativo, e um motor de efeitos não está aprovado.

## AC-M: armadura mágica

- A armadura base e o bônus mágico viram dados. A conta é a mesma da armadura comum.
- Base e bônus nunca saem do nome, traduzido ou não. Sem base conhecida, o cálculo aparece como incompleto até a pessoa escolher.

## DEP-410: o PR de dependências

- Fechado em 16/12: a `main` já tinha versões mais novas dos três pacotes (Next 16.5.1, next-intl 4.17.2 e react-email 6.11.20, pelo #411 e pelo #413; o PR propunha 16.5.0, 4.16.3 e 6.11.19).
- `npm audit --omit=dev` na `main`: 0 vulnerabilidades. Nenhum alerta aberto do Dependabot. Nada foi descartado.

## O que continua valendo de antes

M1, M2, M3, HB-X, FICHA-11, R400 e R401: ver [homebrew-gap-analysis.md](homebrew-gap-analysis.md) e [magias-na-batalha.md](2026-12-14-magias-na-batalha.md).

## English

Owner decisions approved on December 16, 2026 (FICHA-12 itself was approved on December 14; its three AC follow-ups answer what the armor plan left open): Pact Magic gets its own slot pool, separate from ordinary slots; how the sheet shows it is an implementation choice (FICHA-5); weapons get an explicit melee or ranged field and saved ones keep their behaviour (HB-W1); AC is calculated, every AC already saved stays manual with no data rewrite, manual wins (FICHA-12); SRD class formulas, one base at a time, never stacked (AC-F); temporary effects stay manual (AC-E); magic armor uses a structured base and bonus, never the name (AC-M); Dependabot PR #410 was already superseded by newer versions on `main` and is closed (DEP-410). Approving behaviour doesn't approve a merge, a deploy or a production migration. Progress lives in each feature's plan, not here.
