# Rolagens na ficha: salvaguarda, perícia e atributo com a soma explicada

> **Para agentes:** use superpowers:executing-plans, tarefa por tarefa. Os passos usam caixas (`- [ ]`). Os títulos das tarefas ficam como `### Tarefa N` para o lote do `work-batch` contar as tarefas.

**Estado:** **substituído** em 05/12 pelo desenho [rolagens](../superpowers/specs/2026-12-05-rolagens-design.md) (servidor rola, aba Batalha, mestre, Discord). Fica pelo histórico. Decisão A (05/12, dona): depois do conteúdo do SRD. Saiu da pesquisa da noite de 05/12 ([síntese](../research/2026-12-05-srd-ux-crescimento/README.md)). Sem issue ainda.

**Objetivo:** quem joga rola uma salvaguarda, uma perícia ou um teste de atributo direto da ficha, com um toque, e entende de onde vem o número ("17 = d20 12 + Destreza 3 + proficiência 2").

**Por quê:** hoje o app não rola dados. A ficha mostra só o total (`+5`) e a pessoa rola fora (dado físico, outro app) e faz a conta de cabeça. Pesquisa: [estado atual](../research/2026-12-05-srd-ux-crescimento/02-ux-estado-atual.md), [padrões de outras ferramentas](../research/2026-12-05-srd-ux-crescimento/03-ux-padroes-de-rolagem.md), [revisão crítica](../research/2026-12-05-srd-ux-crescimento/05-revisao-critica.md).

**Fora deste plano:** log da mesa (fase 2, abaixo, só se uma mesa pedir), ataque, dano, iniciativa, magias, e qualquer bônus que a ficha ainda não calcula (Talento Confiável, Exaustão, Inspiração: entram na soma quando a ficha os ganhar).

## Desenho

- **Botão de dado próprio,** à direita de cada linha de salvaguarda e perícia e no cartão de atributo, com alvo de pelo menos 44 px. Não é o nome (que liga a proficiência, `SavingThrowsSection.tsx`, `SkillsSection.tsx`) nem o valor, nem o cartão (que abre a edição, `AttributeCard.tsx`). O rótulo para leitor de tela diz o que rola ("Rolar Furtividade").
- **Resultado:** um painel pequeno perto da linha (no celular, uma folha que sobe de baixo) com o total grande e, ao tocar em "ver a soma", cada parte com nome: `d20 12`, `Destreza +3`, `proficiência +2`. Um 20 ou um 1 natural ganham destaque discreto. Nada de dado 3D: a pesquisa mostra queixa forte contra animação que esconde o número.
- **Vantagem e desvantagem depois da rolagem:** dois botões no resultado. Rolam o segundo d20 e mostram os dois, com o que vale marcado. Assim ninguém escolhe antes e erra o toque.
- **Leitura e movimento:** o resultado é anunciado numa frase curta (`aria-live="polite"`: "Furtividade: 17"). Com "reduzir movimento", nada anima.
- **Histórico curto:** as últimas 10 rolagens da página, num botão discreto, só em memória. Recarregar a página limpa. Sem banco, sem `localStorage` (a revisão mostrou que um log no aparelho seria trocado pela fase 2).
- **Copiar:** o resultado tem "copiar" com o texto pronto para colar no Discord: "Ana — Furtividade: 17 (d20 12 + Des 3 + prof 2)".
- **Dado:** `crypto.getRandomValues`, sem viés de módulo, numa função pura testável em `shared/systems/dnd5e/` (ou `shared/dice/` se não for regra de D&D).
- **A soma vem do mesmo cálculo da ficha** (`calculations.ts`, `sheet-values.ts`): uma função devolve as partes com nome, e o total da ficha passa a ser a soma dessas partes. Assim a soma explicada nunca discorda do número da ficha.
- **Textos** em `messages/{en,pt}.json` (es e sv vêm do Weblate).

## Fase 2 (não planejada aqui): log da mesa

Só se uma mesa real pedir. O que a revisão já deixou claro:

- O **servidor** rola (rota da API), senão qualquer pessoa grava um 20 no log.
- Tabela própria com limite de linhas por mesa (apaga as mais velhas ao inserir), visível para todos ou só para o mestre.
- O canal `party:<id>` continua mandando aviso **vazio**; cada um relê pela API, que filtra o que pode ver. Mandar o resultado no canal vazaria a rolagem escondida do mestre.
- Migration só adiciona (`RULES_REFERENCE.md` §9); produção está no plano Free, sem backup.

## Decisões

Do Claude (conferir):

1. **Botão separado, não tocar no número,** porque o nome e o cartão já têm outra função e um toque errado no meio do combate abre a barra de salvar (revisão, A1).
2. **Vantagem depois da rolagem,** o padrão que funciona melhor no celular nas ferramentas pesquisadas (padrões, F2).
3. **Sem persistência na fase 1.** O histórico de 10 em memória cobre "o que eu tirei agora há pouco"; o log que fica é o da mesa, na fase 2.
4. **"Copiar rolagem" no lugar do webhook do Discord:** quase o mesmo ganho, sem guardar segredo por mesa (revisão, A6).
5. **Antes das rolagens, a soma da ficha passa a aplicar a meia proficiência do Pau para Toda Obra do Bardo,** que `calculations.ts` já tem (`getHalfProficiencyBonus`) e ninguém chama. Sem isso a soma explicada mostraria uma conta que o livro não faz. **Isto muda o número que a ficha mostra para Bardos** (não muda nada salvo: é valor calculado). Pede a aprovação dela, por causa da regra "dados da pessoa intocados".

Da Rebeca (pendente):

- ~~**A. Fazer agora ou depois do conteúdo do SRD?**~~ **Decidido em 05/12: depois do conteúdo do SRD**, junto com as outras mudanças de ficha (decisão de 30/11, "ficha por último").
- **B. Rolar atributo também, ou só salvaguarda e perícia na primeira entrega?**

## Tarefas

### Tarefa 1: a soma com partes nomeadas

- [ ] Testes em `calculations.unit.test.ts`: salvaguarda e perícia devolvem as partes (`ability`, `proficiency`, `half-proficiency`, `expertise`) e o total; total igual ao de hoje para quem não é Bardo; Bardo de nível 2+ ganha meia proficiência em perícia sem proficiência (2014 e 2024).
- [ ] Função que devolve as partes; o total da ficha passa a usá-la.
- [ ] Ligar a meia proficiência do Bardo (decisão 5, só depois do sim dela).

### Tarefa 2: o dado

- [ ] Testes: `rollD20()` sempre entre 1 e 20; com gerador injetado, vantagem pega o maior e desvantagem o menor; sem viés (rejeição acima do maior múltiplo de 20).
- [ ] Função pura com `crypto.getRandomValues` e gerador injetável para teste.

### Tarefa 3: botão e resultado

- [ ] Testes de componente: o botão de dado existe em cada linha, com rótulo acessível; tocar o nome continua ligando a proficiência; o resultado mostra o total, a soma com nomes ao tocar, vantagem e desvantagem, e o anúncio `aria-live`.
- [ ] Botão em `SavingThrowsSection.tsx` e `SkillsSection.tsx` (e `AttributeCard.tsx` se a decisão B disser sim).
- [ ] Painel de resultado (folha no celular), sem animação com "reduzir movimento", cores e tipografia pelos tokens (`componentes-e-design-system.md`).
- [ ] Textos em `messages/en.json` e `messages/pt.json`.

### Tarefa 4: histórico curto e copiar

- [ ] Testes: o histórico guarda as últimas 10 e some ao recarregar; "copiar" monta o texto com nome, total e partes.
- [ ] Histórico em memória e botão "copiar".

### Tarefa 5: conferir no app e docs

- [ ] Conferir no app, no celular e no desktop, tema escuro e claro; baselines visuais das telas que mudarem (com a do tema claro).
- [ ] e2e: rolar uma perícia, ver a soma, rolar com vantagem.
- [ ] Este plano (Estado) e `docs/INDEX.md`.
