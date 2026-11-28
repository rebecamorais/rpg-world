# 10 — Plano de experimentos

**Data:** 2026-11-28 (revisado depois da [revisão adversarial](research/adversarial-review.md) e da [revisão do PR #312](research/pr-312-review-response.md)). Seis experimentos pequenos, na ordem em que reduzem mais incerteza. **PoC 0, PoC 1, PoC 3 e as etapas A e A2 do PoC 2 já foram executados; os resultados estão em [research/poc-results.md](research/poc-results.md).** A etapa B do PoC 2 e os PoCs 4 e 5, não. Todos usam o notebook e o repositório; nenhum cria conta nem recurso pago.

**Precisa de autorização da Rebeca antes de rodar:**

- PoC 1, 2 e 3: instalar llama.cpp (ou Ollama) e baixar modelos (5 a 7 GB cada).
- PoC 0 e 5: mexer na configuração e enviar sugestões de teste ao projeto no Weblate hospedado.

Tempo de engenharia: 14 a 26 horas, mais 12 a 20 horas da tela de revisão local ([07](07-architecture-options.md)), que a etapa B exige. A avaliação humana do PoC 2 é à parte: 27 a 67 horas pela projeção (não medido), das quais o que for aprovado é tradução aproveitada.

## Antes de tudo: backup do Weblate (15 min)

Exportar o backup do projeto `rpgworldapp` no Weblate hospedado e guardar fora dele. Sugestões pendentes, memória e configuração só existem lá. Se o período de teste de 14 dias começou em 2026-11-15, ele acaba por volta de 2026-11-29 (data com baixa confiança; o que acontece depois não foi verificado).

## PoC 0 — O Weblate sozinho já resolve? (1–2 h)

> **Resultado (27/11): falha, como esperado.** O projeto pode configurar um endpoint próprio, mas ele precisa ser alcançável pelo servidor do Weblate, e não há controle documentado do raciocínio do modelo. O script de lote continua no plano.

- **Hipótese:** o Weblate hospedado deixa configurar um serviço de tradução com URL própria e gerar sugestões com o complemento de tradução automática, sem script nenhum.
- **Preparo:** ler a tela de serviços de tradução do projeto no Weblate hospedado; conferir se o plano Libre permite URL própria. **Não** abrir túnel nem expor o notebook nesta etapa.
- **Medir:** a opção existe? Aceita endpoint compatível com OpenAI? Dá para controlar o prompt (glossário, desligar o raciocínio do modelo)? Exige endpoint público sempre ligado?
- **Sucesso:** existe, com controle de prompt, e funciona com o notebook ligado só durante o lote. Nesse caso o script de lote deixa de ser necessário e sobra só o validador.
- **Falha:** exige endpoint público permanente, ou não dá controle de prompt. É o resultado esperado (o notebook não aceita conexão de entrada), mas custa uma hora conferir antes de escrever código.
- **Limpeza:** desfazer qualquer configuração de teste no projeto.

## PoC 1 — O modelo cabe e rende no notebook? (2–3 h)

> **Resultado (27/11): sucesso.** Qwen3.5-9B Q4_K_M: 6,7 GB de VRAM, projeção de 0,81 h por 160 mil palavras com 4 fluxos (1,7 h com 1). Achado extra: o prompt simples traduziu identificadores de tags `{@…}` em 20 de 52 strings; as tags precisam ser mascaradas antes de ir ao modelo.

- **Hipótese:** um modelo de ~9B em Q4 roda inteiro nos 8 GB de VRAM sob WSL2 e traduz 158 mil palavras em menos de 4 horas.
- **Preparo:** llama.cpp com CUDA no WSL2; Qwen3.5-9B Q4_K_M com o raciocínio desligado (vem ligado por padrão); 200 strings sorteadas com semente fixa (50 de interface, 150 de regras).
- **Medir:** tokens por segundo com 1 e com 4 fluxos; VRAM no pico e potência (`nvidia-smi`); RAM; tempo total.
- **Sucesso:** sem descarregar camadas para a CPU; projeção de até 4 h para 158 mil palavras.
- **Falha:** falta de VRAM, ou projeção acima de 12 h. Testar então o modelo menor da lista de [04](04-translation-engines.md).
- **Limpeza:** apagar os arquivos de modelo.

## PoC 2 — A qualidade serve para regra de RPG? (o decisivo)

> **Etapas A e A2 feitas em 27/11: vai condicional para a etapa B, nenhum motor aprovado para produção.** Nenhum dos dois melhores cumpriu todos os limiares automáticos sozinho (Qwen traduziu um placeholder; Gemma errou um dado e recusou uma string na interface); o validador barrou todos esses casos. Com conserto determinístico de marcadores, 99 (Gemma) e 100 (Qwen) de 100 regras saem válidas. Mascarar números e medidas não trouxe ganho e não entra. Uma falha do validador foi achada e tem correção definida. EuroLLM-9B fora. Detalhes em [resultados](research/poc-results.md). **A etapa B (avaliação humana) é a que decide.**

- **Hipótese:** com glossário no prompt e validação, um modelo local gera rascunho de regra que uma pessoa aprova com poucos ajustes.
- **Preparo (4–6 h):**
  - Limpar a referência: tirar das descrições pt do SRD 5.1 as sobras em inglês entre colchetes (`6 metros [20-foot-radius sphere]`, em 69 a 78 descrições) antes de usá-las como gabarito ou como exemplo no prompt.
  - Escrever a convenção de unidades do pt (pés para metros, como o 5.1 já faz).
  - Glossário inicial de 30 a 50 termos tirado do pt do SRD 5.1.
  - Mascarar as tags `{@…}` antes de enviar ao modelo (o PoC 1 mostrou que a instrução no prompt não basta).
  - Motores: Qwen3.5-9B e mais um ou dois de [04](04-translation-engines.md). O Seed-X-PPO-7B não aceita glossário no prompt (não tem modelo de conversa); entra como comparação, não como favorito.
- **Etapa A, automática, todos os motores:** paridade de placeholders e ICU, de dados, de marcação; conversão de unidades correta; acerto de glossário; chrF contra a referência limpa. Escolhe **um** motor.
- **Etapa B, humana:** redesenhada em 27/11, na seção seguinte. O desenho antigo (300 segmentos de uma vez, um motor, três notas) foi substituído.

### Etapa B — protocolo (redesenhado em 27/11, ainda não executado)

**Pergunta:** o pipeline local gera tradução mecanicamente correta a um custo de revisão que uma pessoa sozinha sustenta?

**Amostra (manifesto v2, 28/11).** Sorteada com semente fixa por [`scripts/stage-b-sample.mjs`](scripts/stage-b-sample.mjs) e gravada em [`stage-b/manifest.json`](stage-b/manifest.json) (chave, categoria, palavras, tags, hash da fonte e semelhança com o 5.1 de cada segmento). População: 977 textos distintos do SRD 5.2 ainda sem português, 69,0 mil palavras (**medido**); 859 são elegíveis. Segmento é o campo inteiro (uma descrição), não uma frase.

| Etapa         |                                                                                                                                                                                                                                                                                                                                                                                            Segmentos | Palavras de fonte | Com conversão de unidade | Com tags | Para quê                                                     |
| ------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------: | ----------------: | -----------------------: | -------: | ------------------------------------------------------------ |
| B0            |                                                                                                                                                                                                                                                                                                                                                                                                   30 |             2.355 |                       12 |       25 | Calibrar a rubrica, medir o ritmo, achar defeito do pipeline |
| B1, cobertura |                                                                                    **Antes de comparar qualidade:** cada motor precisa entregar saída válida em pelo menos 63 dos 70 segmentos (90%). Quem não chega sai da comparação. Se só um chega, é ele, desde que passe no critério de B0. Se nenhum chega, volta ao pipeline. O que cada motor não entregou é listado à parte, por categoria |
| B1, escolha   | Entre os que passaram na cobertura, em ordem: (1) menos P0; (2) menos P0 + P1; (3) mais segmentos entregues válidos; (4) menos tempo de correção por palavra; (5) o preferido mais vezes; (6) Gemma (menos VRAM). Diferença de 1 segmento num critério é empate **operacional** e passa ao seguinte: 70 segmentos não separam 1 de 2, e empate aqui não quer dizer que os motores sejam equivalentes |
| B2            |                                                                                                                                                                                                                                                                                                                                                                                                  200 |            18.717 |                       63 |      169 | Validar o pipeline escolhido, congelado                      |

- **Estratos:** descrições de magia (41%), efeitos em nível superior, material e gatilho, características de classe (31%), itens (13%), condições. Dentro de cada estrato o sorteio alterna três tipos: com conversão de unidade, carregado de tags ou longo, simples.
- **O que não entra, porque o produto não tem:** regras de combate e habilidades de monstro. O conteúdo do repositório hoje é magias, itens, condições e classes. As condições e as características de classe são o texto mais próximo de "regra geral".
- **B0 e B1 só usam segmentos de até 400 palavras**, para a sessão de revisão caber numa sentada. B2 não tem teto.
- **Custo (projeção, não medido):** com 400 a 1.000 palavras por hora, B0 leva 2 a 6 h; B1, 6 a 14 h (são duas saídas por segmento, lidas juntas); B2, 19 a 47 h. É mais de um terço do português que falta. O que for aprovado em B1 e B2 é tradução aproveitada, não descarte.

**Contra vazamento e ajuste ao conjunto de teste.** O script falha em vez de adivinhar:

| Regra                                                                | Como é garantida                                                                                                                                                                                                                                                                                   |
| -------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Segmento já visto no PoC 1 fica fora                                 | `--exclude` é obrigatório; arquivo ausente ou em formato inesperado interrompe o script. A exclusão é por chave **e** por texto normalizado: 76 textos fora                                                                                                                                        |
| Texto do 5.2 igual a um do 5.1 fica fora                             | A etapa A e os exemplos do prompt vieram do 5.1. São 42 textos, que além disso já têm português aprovado para reaproveitar                                                                                                                                                                         |
| Texto repetido conta uma vez                                         | A mesma característica aparece em várias classes (136 repetições). Sem isso, o mesmo texto podia cair em duas etapas                                                                                                                                                                               |
| Tamanhos, cotas, chaves únicas, etapas sem interseção, hash da fonte | Conferidos antes de gravar. Cota que não fecha interrompe o script; redistribuir exige mudar a tabela de cotas no código                                                                                                                                                                           |
| Manifesto congelado                                                  | Um manifesto salvo só é trocado com `--regenerate "motivo"`, e os motivos ficam gravados em ordem. Rodar de novo com tudo igual não grava nada. `--verify` confere segmentos, procedência, população e configuração do sorteio. `--self-test` prova que as conferências recusam amostra adulterada |
| Procedência                                                          | O manifesto guarda o commit do conteúdo, o hash de cada arquivo de fonte e o hash do arquivo de exclusão                                                                                                                                                                                           |

- **Exposição conhecida que fica:** 28 dos 300 segmentos (5 em B0, 8 em B1, 15 em B2) têm texto **parecido** com o do 5.1 na mesma chave (80% ou mais das palavras em comum). Eles ficam, marcados no manifesto com `similarity51`, porque são parte real do trabalho; o resultado da etapa B é reportado com e sem eles.
- **Por que o manifesto foi trocado:** a v1 excluía só por chave. Conferido em 28/11: ela continha 13 segmentos cujo texto já tinha passado pelo PoC 1 sob outra chave, e 4 iguais a textos do 5.1. Nenhuma saída de modelo tinha sido gerada para a v1.
- Glossário, exemplos do prompt e ajustes do pipeline só usam o SRD 5.1 (etapas A e A2).
- O pipeline é congelado antes de cada etapa: commit do script, hash do arquivo do modelo, versão do glossário e da política de unidades, e parâmetros gravados junto da saída.
- **B0 é o único lugar onde o pipeline e a rubrica podem mudar.** Seus segmentos ficam "gastos": não entram nas métricas de decisão.
- Depois de B1 escolhe-se o motor e nada mais muda. B2 é gerado uma vez só; nenhuma saída é regerada depois de vista.

**Requisitos do executor da etapa B** (os scripts da etapa A são exploratórios e não cumprem todos; ver [limites](research/poc-results.md)):

- Usa a política de unidades aprovada ([`scripts/localization/adapters/rpgworld/units.pt-BR.ts`](../../../scripts/localization/adapters/rpgworld/units.pt-BR.ts), versão `pt-BR/0.3`) e o glossário com decisões. As tabelas antigas dos scripts da etapa A não são reaproveitadas.
- Confere a identidade do modelo antes de rodar: nome devolvido pelo servidor e hash do arquivo. Grava o digest da imagem do servidor e os parâmetros de inferência.
- Valida a forma da resposta. Recusa resposta cortada (`finish_reason` diferente de `stop`) e trata tempo esgotado como falha de transporte, não de tradução.
- Guarda a resposta bruta de cada tentativa e o motivo de término.
- **Nada some do denominador.** Para cada etapa reporta: pedidos, respostas recebidas, falhas de transporte, respostas cortadas, reprovadas pelo validador, entregues. A taxa de ponta a ponta é sobre os pedidos.

**Comparação cega (B1).** As duas saídas aparecem lado a lado como "A" e "B", em ordem sorteada por segmento; o mapa fica num arquivo que a tela não mostra. Saídas idênticas aparecem uma vez só. Segmento que um motor não conseguiu entregar válido aparece como "sem saída", sem dizer de quem, **e conta contra esse motor** (abaixo).

**Rubrica.** Em cada saída: a pior severidade encontrada, o veredito e o texto corrigido.

| Severidade   | O que é                                                | Exemplo                                              |
| ------------ | ------------------------------------------------------ | ---------------------------------------------------- |
| P0 crítico   | Muda regra, condição, efeito, número ou alvo           | "desvantagem" por "vantagem"; "metade do dano" sumiu |
| P1 grave     | Omite informação ou erra o sentido, sem mudar mecânica | frase de ambientação cortada                         |
| P2 moderado  | Termo fora do glossário                                | "feitiço" por "magia"                                |
| P3 leve      | Frase pouco natural                                    | "dura durante a duração"                             |
| P4 cosmético | Pontuação, preferência de estilo                       |                                                      |

Vereditos: **aprovo como está**, **aprovo com ajuste** (texto corrigido na hora), **refiz**, **rejeito** (fica vazio, traduzir depois).

**Medidas** (sempre sobre todos os segmentos pedidos; "sem saída" é um resultado, não uma ausência): P0 e P1 por etapa; taxa de cada veredito; tempo por segmento e por palavra de fonte (cronometrado pela tela); distância de edição entre a saída e o texto aprovado; preferência em B1; taxa de rejeição pelo validador; quanto o segundo motor recupera do que o primeiro não entregou.

**Limiares, definidos antes de ver qualquer saída:**

| Momento     | Regra                                                                                                                                                                                                                                                                            |
| ----------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| B0          | Não decide qualidade. **Para e volta ao pipeline** se houver 3 ou mais P0 em 30                                                                                                                                                                                                  |
| B1          | Em ordem: (1) menos P0; (2) menos P0 + P1; (3) mais segmentos entregues válidos; (4) menos tempo de correção por palavra; (5) o preferido mais vezes; (6) Gemma (menos VRAM). Diferença de 1 segmento num critério é empate e passa ao seguinte: 70 segmentos não separam 1 de 2 |
| B2, vai     | No máximo 2 P0 em 200 **e** no máximo 10 com P0 ou P1 **e** ≥ 80% dos 200 em "como está" ou "com ajuste" (segmento sem saída conta como não aproveitável)                                                                                                                        |
| B2, não vai | 6 ou mais P0 nos primeiros 100, ou menos de 60% aproveitável. Pode parar ali                                                                                                                                                                                                     |
| Custo       | O ritmo medido, projetado para as 69 mil palavras, dá o total de horas. Se o total cabe ou não na vida dela é decisão da Rebeca; a proposta é "vai" até 150 h                                                                                                                    |

**O que a amostra permite afirmar, e o que não:** com 0 P0 em 200, o limite superior é de cerca de 1,5%; com 2 em 200, cerca de 3,2% (binomial, unilateral, 95%). São **referências aproximadas, não garantia para o corpus**:

- A conta supõe sorteio simples e segmentos independentes. A amostra tem cotas por categoria, alterna tipos de complexidade, exclui textos já vistos e conta texto repetido uma vez. Ela representa bem a mistura que foi desenhada, não necessariamente a proporção real dos 977 textos.
- B0 e B1 têm teto de 400 palavras; só B2 inclui os textos mais longos.
- Erros não são independentes: um defeito do pipeline se repete em todos os textos com a mesma construção.
- Por isso o resultado é reportado também por categoria, e a decisão que ele sustenta é só "vale seguir revisando com rascunho de máquina", nunca "o resto está certo".

**A revisão antes de publicar continua, qualquer que seja o resultado.**

**Cada P0 e P1 encontrado vira pergunta:** uma verificação determinística pegaria? Se sim, entra no validador com teste de regressão.

**Limites do método:** uma avaliadora só, que é também a mantenedora. A comparação cega esconde o motor, não o viés de quem quer que o projeto dê certo. Uma segunda pessoa revisando 30 dos mesmos segmentos mostraria quanto as notas concordam.

**Economia da revisão, medida em B0 (não supor que rascunho de máquina é mais rápido):**

| Braço                                                                                         |                                           Segmentos | O que mede                                                           |
| --------------------------------------------------------------------------------------------- | --------------------------------------------------: | -------------------------------------------------------------------- |
| Revisar a saída do modelo local                                                               |                                           30 (o B0) | Palavras por hora, tempo de correção                                 |
| Traduzir do zero                                                                              | 6, sorteados fora do manifesto, dos mesmos estratos | Palavras por hora sem rascunho                                       |
| Revisar rascunho feito com o Claude Code numa sessão interativa (opcional, decisão da Rebeca) |                                      6 dos 30 do B0 | Se um modelo maior muda o tempo de correção a ponto de valer o custo |

- Os braços são intercalados na mesma sessão, para o cansaço não favorecer um deles.
- O braço do Claude Code é só referência de qualidade. Não vira backend: não se supõe acesso programático na assinatura dela. Se o ganho for grande, a pergunta "vale pagar por um modelo maior?" passa a ter número.
- Amostra pequena: serve para ver diferença grande (o dobro), não diferença fina.

## PoC 3 — Dá para usar uma ferramenta pronta em vez de escrever o script? (2–4 h)

> **Resultado (27/11): falha.** `i18n-ai-translate` 5.4.0 roda com o modelo local, mas pulou 3 de 8 descrições de magia e 2 de 8 mensagens ICU, quebrou ou inventou tags `{@…}` em 7 de 22 campos, reordenou o JSON e apagou uma edição humana ao rodar de novo. Vale o script próprio.

- **Hipótese:** `i18n-ai-translate` (GPL-3.0, Ollama, modo `diff`, `--glossary`) traduz incrementalmente os arquivos do projeto sem adaptação, ou com pouca.
- **Preparo:** cópia de `messages/` e de um `content/**/i18n/en/spells.json` numa pasta temporária; rodar contra o modelo do PoC 1; mudar 5 strings de fonte e rodar de novo.
- **Medir:** só as 5 mudaram? A forma e a ordem do JSON ficaram iguais? Preserva ICU e as tags `{@…}`? Respeita o glossário? Deixa em paz o que já está traduzido?
- **Sucesso:** os cinco. O trabalho próprio se reduz ao validador.
- **Sucesso parcial:** falha em um ponto que um ajuste pequeno resolve. Como o app é GPL-3.0-or-later, adaptar ou embutir o código dele no repositório é permitido.
- **Falha:** estraga o JSON das regras ou sobrescreve tradução existente sem jeito simples de corrigir. Aí vale o script próprio (8 a 16 h).
- **Limpeza:** apagar a pasta temporária e os pacotes instalados.

## PoC 4 — O validador pega os erros que importam? (3–5 h)

- **Hipótese:** as verificações que faltam (ICU pela árvore da mensagem, dados, números com unidades, glossário, tamanho e eco de instrução) barram erro de forma sem barrar tradução boa.
- **Casos de regressão:** a lista de falhas observadas nos PoCs 1, 2 e 3 está em [resultados](research/poc-results.md#testes-de-regressão-plano-cada-falha-observada-vira-um-caso). Cada uma vira um teste.
- **ICU:** usar `@formatjs/icu-messageformat-parser`, que já vem com o `next-intl`. Conferir nomes de argumento, tipo, chaves de `plural` e `select` e tags; o texto literal pode mudar.
- **Preparo:** protótipo ao lado dos testes que já existem (`content/dnd5e/content.unit.test.ts` já confere tags e marcação). Rodar em três conjuntos: o pt atual, a saída do PoC 2 e 30 erros plantados à mão.
- **Medir:** erros plantados detectados; falsos positivos no pt aprovado; tempo.
- **Sucesso**, em duas partes. O que o validador **declara garantir** não tem tolerância; o limite agregado vale só para heurística:

  | Categoria                                                             | Critério                     |
  | --------------------------------------------------------------------- | ---------------------------- |
  | Identificador de tag e de entidade alterado, tag inventada ou perdida | 100% dos casos plantados     |
  | Placeholder ou argumento ICU removido, renomeado ou com tipo trocado  | 100%                         |
  | Sintaxe ICU inválida                                                  | 100%                         |
  | Estrutura e ordem do JSON                                             | 100%                         |
  | Sobrescrita de tradução existente                                     | Zero ocorrências             |
  | Conversão de unidade suportada: errada, dupla ou ausente              | 100% dos casos especificados |
  | Dados e números fora de medida diferentes da fonte                    | 100%                         |
  | Resposta cortada, eco de instrução, recusa                            | 100% dos casos plantados     |
  | Heurísticas (glossário contextual, tamanho, sobra em inglês)          | ≥ 28 de 30 no agregado       |

  Mais: falsos positivos em menos de 1% das strings aprovadas; menos de 30 s.

- **Casos obrigatórios do conserto de marcadores** (ele conserta a forma, não o sentido; por isso cada caso diz se conserta ou barra):

  | Caso                                                       | Esperado                                                                      |
  | ---------------------------------------------------------- | ----------------------------------------------------------------------------- |
  | Marcador de número que a fonte não tem, envolvendo texto   | Tira o invólucro, mantém o texto; depois o tamanho e os números decidem       |
  | Mesmo marcador duas vezes com o **mesmo** texto            | Mantém o primeiro                                                             |
  | Mesmo marcador duas vezes com textos **diferentes**        | **Barra** (não dá para saber qual é o termo)                                  |
  | Marcadores cruzados (`<t0>…<t1>…</t0>…</t1>`) ou aninhados | **Barra**                                                                     |
  | Marcador movido para outra frase                           | Não detectável por código; fica para a revisão, com o termo destacado na tela |
  | Texto de exibição com `                                    | `ou`}`                                                                        | **Barra** antes de remontar a tag |
  | Depois de remontar as tags                                 | Roda de novo a paridade de tags do projeto sobre o texto final                |
  | Marcador opaco perdido, repetido ou sem fechar             | **Barra**, nunca conserta                                                     |

  O conserto da etapa A2 mantinha o primeiro de dois marcadores repetidos sem comparar o texto; a regra acima é mais estrita e vale para a implementação.

- **Falha:** falsos positivos acima de 5%. Aviso: a verificação ingênua "números iguais" falha em 58% das magias pt do 5.1 por causa da conversão de unidades; o teste só faz sentido com a convenção de unidades implementada.
- **Limpeza:** nenhum estado; o protótipo vira o começo da implementação.

## PoC 5 — Qual forma de revisar rende mais? (2–3 h)

- **Hipótese:** a tela de revisão local é mais rápida que revisar sugestões no Weblate e que revisar uma fatia num PR.
- **Preparo:** 60 strings do PoC 2, em três partes iguais: tela local; sugestão no Weblate (o script que já existe envia); branch de rascunho revisada no editor. A parte da tela local sai de graça da etapa B0.
- **Medir:** minutos por string em cada caminho; o PR do Weblate com as aceitas chegou sem conflito? Conferir de passagem se o envio "precisa de edição" grava texto no JSON.
- **Sucesso:** um dos caminhos é claramente mais rápido; vira o padrão. Se a tela local não ganhar do PR por fatia, ela não se paga e a arquitetura volta para a mínima.
- **Falha:** conflito de rebase recorrente no PR do Weblate. Nesse caso, revisão por fatia em PR.
- **Limpeza:** apagar as sugestões de teste e a branch.

## Fora do plano, de propósito

- Subir Weblate auto-hospedado: só se o plano Libre for negado **e** houver tradutores esperando.
- Testar hospedagem no Oracle: o risco é de política, não técnico.
- Traduzir sueco: não há quem avalie. Sem revisor, não gerar.
- Traduzir as regras em espanhol por máquina antes de confirmar se existe SRD 5.2.1 oficial em espanhol para importar.

## Ir ou não ir

| Resultado                                   | Decisão                                                                                                                                            |
| ------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| PoC 0 passa                                 | Não escrever script de lote; só o validador                                                                                                        |
| PoC 2 B0 com 3 ou mais erros críticos em 30 | Voltar ao pipeline antes de gastar mais revisão                                                                                                    |
| PoC 1 e 2 passam                            | Gerar o pt do SRD 5.2 em lote e revisar tudo antes de publicar                                                                                     |
| PoC 2 fica no meio                          | Máquina só nas categorias que passaram nos limiares, medidas em B2 por categoria, tamanho e complexidade. Nenhuma categoria é escolhida de antemão |
| PoC 2 falha                                 | Não gerar. Fazer só o validador e seguir com tradução humana                                                                                       |
| PoC 3 passa                                 | Usar a ferramenta pronta                                                                                                                           |
| PoC 4 passa                                 | Ligar o validador no CI, com ou sem máquina                                                                                                        |
