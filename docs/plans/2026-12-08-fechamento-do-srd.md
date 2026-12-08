# Fechamento do SRD: GM, sentidos, referências e manifesto

> **Para agentes:** use superpowers:executing-plans, tarefa por tarefa. Os passos usam caixas (`- [ ]`). Os títulos das tarefas ficam como `### Task N` para o lote do `work-batch` contar as tarefas.

**Estado:** **aprovado pela Rebeca em 08/12** e entregue nesta branch (`feat/srd-fechamento`, em cima da #389). Só dados e testes; a ficha e as telas não mudam.

**Objetivo:** fechar o conteúdo do SRD das duas edições: nenhum texto em inglês diz "DM", os sentidos ficam em arquivo, toda tag de referência acha o seu verbete na mesma edição (ou está numa lista explícita de texto simples), e o manifesto do 5.1 credita cada tipo uma vez só.

**Por quê:** os planos de conteúdo trouxeram cada tipo do SRD para `content/`, mas sobraram pontas: "DM" e "Dungeon Master" que os PDFs não imprimem, referências a capítulos e livros pagos, tags que apontam para verbetes que não estão no arquivo, e um manifesto com linhas repetidas. Este plano fecha essas pontas com testes que impedem a volta.

**Arquitetura:** a dos importadores do 5etools (`scripts/content/`), sem arquivo gerado editado à mão.

- `toGm` em `5etools-common.ts`, aplicado depois dos `SRD_FIXES` de cada importador (regras, classes, magias, itens, criaturas, características opcionais).
- Sentidos: `senseDataSchema` em `rule.schema.ts`, `toSense` em `5etools-rules.ts`, `senses.json` escrito por `npm run content:rules`, tipo `sense` nos dois `source.json` e em `TYPE_NAME` (`scripts/content/notice.ts`).
- Correções de texto: tabelas `SRD_FIXES` nas classes (chave `<Classe>:<característica>` além do nome), nas magias (`description:<nome>`, `higherLevel:<nome>`) e nas características opcionais (`nome|fonte`), cada uma com `unusedSrdFixes` conferido pelo executor: uma troca que deixa de achar o texto, ou uma chave que a importação não viu, para a importação.
- Teste em `content/dnd5e/content.unit.test.ts` sobre os arquivos: toda tag de referência resolve na mesma edição ou está em `PLAIN_TEXT_TARGETS`; nenhum `{@book}` cita capítulo ou livro pago; todo id tem texto em inglês, sem repetição.

**Tecnologia:** TypeScript, zod, vitest. Fonte: o 5etools fixado (v2.38.0), conferido nos PDFs oficiais abaixo.

## Os PDFs do SRD (proveniência)

Baixados em 08/12/2026 da D&D Beyond (Wizards of the Coast); texto extraído com pypdf para a conferência.

| Edição    | URL                                                                     | sha256                                                             | Páginas | Data do PDF                                    |
| --------- | ----------------------------------------------------------------------- | ------------------------------------------------------------------ | ------- | ---------------------------------------------- |
| SRD 5.1   | https://media.dndbeyond.com/compendium-images/srd/5.1/SRD_CC_v5.1.pdf   | `2504d2a0abb0a4d491a939be4f17910a2dde0312570ab8d208080225ccf0a1f0` | 403     | —                                              |
| SRD 5.2.1 | https://media.dndbeyond.com/compendium-images/srd/5.2/SRD_CC_v5.2.1.pdf | `8974902d109d6e63672d7c490bde9ccf052410503d9cfa768237154fbc5e3d87` | 364     | criado em 23/04/2025, modificado em 29/04/2025 |

O PDF vale sobre o 5etools; nenhum texto fora do SRD entra, e nada é inventado.

## Decisões

1. **GM no lugar de DM em todo texto em inglês.** Os dois PDFs dizem "GM" (182 vezes no 5.1, 169 no 5.2.1) e nunca "DM". `toGm` troca `\bDM\b`, o que cobre "DM's" e deixa as fontes `DMG`/`XDMG` das tags. Antes: 74 "DM" no 5.1 (classes 68, ações 3, estados 3) e 52 no 5.2 (magias 26, regras 19, ações 4, classes 3). Depois: 0 e 0, com teste que falha em "DM" ou "Dungeon Master".
2. **Aumento de Atributo (5.1) sem a frase dos talentos.** "If your DM allows the use of feats, you may instead take a feat." não está no PDF do 5.1; sai das 63 características.
3. **Forma Selvagem (5.2)** diz "look in other sources for eligible Beasts if the Game Master permits", sem o Monster Manual. A tradução em espanhol troca "en el Manual de Monstruos o en otros lugares" por "en otras fuentes".
4. **Sentidos em arquivo, 4 por edição.** No 5.1, Visão no Escuro, Percepção às Cegas e Visão Verdadeira vêm da p. 86 e Sentido Sísmico da p. 257 (regras de monstro, "A monster with tremorsense"); a Visão no Escuro segue o texto de 2014 do PDF ("in darkness as if the darkness were dim light"), não a errata que o 5etools tem. No 5.2, o glossário, sem as frases "See also". Os ids são as chaves `senses` das criaturas.
5. **Chave `<Classe>:<característica>`** nas correções das classes, porque "Spellcasting" e "Pact Magic" repetem nome entre classes com textos diferentes.
6. **Referências a capítulos e livros pagos viram o nome da seção do SRD**, entre aspas curvas como o PDF imprime ("Spells", "Monsters", "Character Creation"). Onde o PDF troca o exemplo (Raio de Bruxa → Onda Trovejante no 5.1, Enfeitiçar Pessoa no 5.2; o Reencarnar sem Aasimar; a Dádiva da Corrente sem o Girino de Slaad; a Magia Gêmea sem Orbe Cromático), vale o PDF.
7. **Traduções:** nos arquivos em espanhol do 5.2 só as tags quebradas saem (`{@book X|XPHB|7}` vira X); o texto exibido não muda.
8. **Mosca Gigante no 5.1** (p. 222), que o 5etools guarda no DMG sem a flag do SRD: XP 0 e sem nível de desafio, como o PDF imprime (sem linha de ND). Não ganha "(see the accompanying stat block)", que o PDF do 5.1 não traz. O 5.1 passa de 322 para 323 criaturas.
9. **Itens:** "Succubus/Incubus" como o bloco do 5.1 se chama (Baralho de Ilusões, Frasco de Ferro); os Bodes de Marfim (5.2) ligam `{@item +1 Weapon|XDMG|+1 Lance}` e `{@item +2 Weapon|XDMG|+2 Longsword}`, com o texto exibido do PDF.
10. **Manifesto do 5.1:** cada tipo creditado uma vez por fornecedor, idioma e nota; a primeira linha do 5etools volta a `["spell"]` e a da comunidade em português a `["condition"]`, como eram antes de doenças, armadilhas e criaturas serem acrescentadas por engano. Teste novo.

## Matriz de completude (08/12)

| Tipo                      | SRD 5.1 | SRD 5.2.1 |
| ------------------------- | ------- | --------- |
| Magias                    | 319     | 339       |
| Itens                     | 625     | 601       |
| Condições                 | 15      | 15        |
| Classes                   | 12      | 12        |
| Raças / espécies          | 9       | 9         |
| Antecedentes              | 1       | 4         |
| Talentos                  | 1       | 17        |
| Características opcionais | 49      | 38        |
| Idiomas                   | 18      | 19        |
| Maestria de armas         | —       | 8         |
| Glossário de regras       | —       | 115       |
| Ações                     | 19      | 17        |
| Estados                   | 2       | 3         |
| Doenças                   | 3       | 3         |
| Armadilhas                | 8       | 8         |
| Perigos                   | —       | 14        |
| Criaturas                 | 323     | 336       |
| Sentidos                  | 4       | 4         |

**Tags de referência nos textos em inglês:** 5.1, 1988 tags, 1977 resolvem e 11 são texto simples da lista; 5.2.1, 5263 tags, 5216 resolvem e 47 são texto simples. Antes: 24 sem verbete de 1989 no 5.1, 87 de 5253 no 5.2. As 42 tags `{@sense}` (7 e 35) resolvem.

## Desvios conhecidos

- **Características de classe estruturais não se dividem nem se juntam.** Destruir Mortos-Vivos (uma característica com a tabela de ND), Arcano Místico 7/8/9 e a Metamagia do 5.2 ficam como estão, porque os ids (`class:warlock:mystic-arcanum-7`, por exemplo) podem estar salvos em fichas.
- **Texto simples por falta de verbete** (`PLAIN_TEXT_TARGETS`): o Observador no 5.1, e foco arcano, ferramentas de artesão, foco druídico, símbolo sagrado e instrumento musical nas duas edições; no 5.2 também Cinto de Força do Gigante, Estatueta de Poder Maravilhoso, conjunto de jogos, Pergaminho de Magia e a regra "weapon mastery properties". São grupos ou categorias que o SRD cita sem verbete próprio no arquivo; o teste falha se um deles passar a resolver.
- **As 80 frases "See also" do glossário de 2024 ficam fora**, e com elas pedaços do PDF ao lado de tags de texto simples ("(see “Feats”)", "(see “Equipment”)", o "See also" dos perigos, o Livro dos Segredos Antigos).
- **Traduções em espanhol e português** ainda dizem DM, Manual de Monstruos, capítulo 2 ou Dungeon Master em alguns textos. Fica para o Weblate; o espanhol não é servido.
- **A Visão no Escuro do 5.1** tem dois textos no PDF (p. 86 e p. 257); o arquivo segue a p. 86, e o Sentido Sísmico a p. 257.
- **`{@sense}` ainda não é clicável** na interface; é trabalho de tela.

## Fora deste PR

- Tradução dos sentidos (Weblate) e a tela que mostra os verbetes.
- Dividir ou juntar características de classe (precisa de migração das fichas).

## Tarefas

### Task 1: manifesto do 5.1

- [x] Tirar os tipos creditados duas vezes de `content/dnd5e/srd-5.1/source.json` e regenerar o NOTICE.
- [x] Teste: cada tipo uma vez por fornecedor, idioma e nota; cada tipo num arquivo só.

### Task 2: GM no lugar de DM

- [x] `toGm` em `5etools-common.ts`, aplicado em todos os importadores de texto.
- [x] Aumento de Atributo (5.1) e Forma Selvagem (5.2) pelo texto do PDF; o espanhol da Forma Selvagem.
- [x] Teste: nenhum texto em inglês com "DM" ou "Dungeon Master".

### Task 3: sentidos

- [x] `senses.json` nas duas fontes, conferido nas p. 86 e 257 do 5.1 e no glossário do 5.2.1.
- [x] Manifesto, NOTICE e índice; teste de carregamento e das chaves das criaturas.

### Task 4: Mosca Gigante do 5.1

- [x] Importar a Mosca Gigante (p. 222) com XP 0 e sem ND; 323 criaturas.

### Task 5: referências

- [x] Correções das classes, magias, características opcionais, itens e raças pelo texto do PDF, com `unusedSrdFixes`.
- [x] Tags quebradas fora das traduções em espanhol, sem mudar o texto exibido.

### Task 6: teste das referências

- [x] Toda tag resolve na mesma edição ou está na lista de texto simples; nenhum `{@book}` com capítulo ou livro pago; todo id com texto em inglês.

### Task 7: documentação

- [x] Este plano, o INDEX e as contagens de [srd-o-que-falta](2026-11-26-srd-o-que-falta.md) e [criaturas-em-arquivo](2026-12-08-criaturas-em-arquivo.md).
