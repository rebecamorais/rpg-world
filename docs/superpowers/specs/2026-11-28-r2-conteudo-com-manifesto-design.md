# R2: conteúdo com manifesto — desenho

> Segunda refatoração do caminho multissistema, depois da R1 (#298). Proposta de origem: artifact "RPGWorld Multissistema" (https://claude.ai/artifact/TdPYMoEp9sDR8Gb5yqwVJC), seções "D&D ou refatorar?" e "Conteúdo e licenças". Este doc é o que vale; quem executa não precisa abrir o artifact.

## Por quê

O conteúdo do SRD entra no app por quatro carregadores quase iguais, um para cada tipo: magias, itens, condições e classes. Cada um tem um `srd-<tipo>.ts` (≈40 linhas, 6 imports de JSON por caminho fixo) e um `file-<tipo>-catalog.ts` (90 a 175 linhas). Os `srd-*.ts` são cópias exatas. Os catálogos de magias, itens e condições repetem a mesma estrutura (chave, edição, escolha de idioma, volta ao inglês e o selo "Em inglês"), com pequenas diferenças de regra; o de classes segue outro modelo.

A fila de D&D vai criar seis tipos novos: espécies (#207), antecedentes (#278), talentos (#279), itens mágicos e venenos (#280, #281), glossário (#286) e criaturas (#287). Sem a R2, cada um copia mais ~170 linhas. Com ela, um tipo novo custa um schema, os JSON e uma linha no manifesto.

A atribuição do SRD também está desatualizada e incompleta (#289), e nada liga o `NOTICE.md` ao conteúdo que existe. O manifesto resolve as duas coisas.

## Objetivos

1. **Um `source.json` por fonte** (`content/dnd5e/srd-5.1/`, `content/dnd5e/srd-5.2/`), com o que hoje está espalhado ou em lugar nenhum: sistema, edição, revisão, licença, texto oficial de atribuição, tipos de conteúdo, idiomas servidos e créditos de quem forneceu os dados e as traduções.
2. **Um carregador e um catálogo genéricos** no lugar dos quatro pares atuais. Cada tipo entrega só o schema (dados, texto, tradução) e a conversão para o DTO. O catálogo de magias mantém a busca e os filtros dele por cima.
3. **NOTICE gerado.** Um script monta o `NOTICE.md` a partir dos manifestos e de um modelo com as partes que não são conteúdo (Game Icons, retratos da demo, cabeçalho). Um teste falha se o arquivo do repositório não bater com o gerado.
4. **Fechar a #289** inteira: texto do SRD 5.2.1, "Usado em" completo, caminho certo do 5etools, nota de adaptação da CC BY 4.0, seção "Marcas" à parte, origem dos nomes pt e es, e a página de termos corrigida.

## Não objetivos

- **Espanhol e sueco no conteúdo.** Os arquivos `i18n/es` e `i18n/sv` existem no disco, mas o app nunca os leu: os quatro carregadores só passam `pt`. A R2 mantém isso. **(dona, 28/11)** Ligar es e sv depois deve ser só mudar a lista de idiomas servidos no manifesto e conferir.
- Regra de tradução por licença (`translation.policy` da proposta). Com uma fonte e um sistema, só serve quando chegar o segundo sistema.
- Banco genérico, Daggerheart, mover componentes de lugar.
- Mudar as chaves de conteúdo, as fichas ou o banco.

## Anti-objetivos (falhou mesmo que funcione)

- Qualquer catálogo devolver algo diferente do que devolve hoje em `en` ou `pt`, em cada método público que ele já tem: ordem, nomes, selo "Em inglês", busca por chave, chave desconhecida. Para classes, o `resources()` de cada classe, edição e idioma.
- Ficha salva mudar ou ser reinterpretada. A R2 não tem migration.
- Conteúdo deixar de aparecer em produção porque um JSON não entrou no bundle.
- O NOTICE voltar a divergir do conteúdo sem nenhum teste falhar.

## Restrições

- Regras da R1 continuam: o núcleo não importa `@shared/systems/dnd5e` fora da lista da catraca (`system-boundary.allowlist.json`), e a lista só encolhe. Peças genéricas novas ficam fora de `shared/systems/dnd5e`; schemas do 5e ficam dentro.
- Baselines visuais (`npm run test:visual`) passam sem `--update-snapshots`. A página de termos pode mudar de texto; se o baseline dela mudar, só por isso.
- `messages/es.json` e `messages/sv.json` vêm do Weblate e não são editados à mão. Só `en` e `pt` mudam no PR.
- Código e nomes em inglês; este doc e o plano em português; commits `tipo(escopo): português / english`.
- O conteúdo é lido no servidor (`server-only`), uma vez por instância, como hoje.

## O que foi decidido

| Decisão                                                     | Quem                         |
| ----------------------------------------------------------- | ---------------------------- |
| Só `en` e `pt` servidos na R2; es e sv ficam para depois    | dona, 28/11                  |
| A R2 inclui a #289 (NOTICE, termos, 5.2.1)                  | dona, 28/11                  |
| Critério: catálogos idênticos antes e depois em `en` e `pt` | proposta (artifact), mantido |

## Como fica

```
content/dnd5e/srd-5.1/
  source.json              ← novo
  spells.json items.json conditions.json classes.json
  i18n/{en,pt,es,sv}/<tipo>.json
content/dnd5e/srd-5.2/     ← igual
```

**Manifesto.** Esboço; os nomes dos campos são do builder:

```json
{
  "id": "srd-5.2",
  "system": "dnd5e",
  "title": "System Reference Document 5.2.1",
  "edition": "2024",
  "revision": "5.2.1",
  "license": "CC-BY-4.0",
  "attributions": {
    "en": "This work includes material from the System Reference Document 5.2.1 (\"SRD 5.2.1\") by Wizards of the Coast LLC, available at https://www.dndbeyond.com/srd. The SRD 5.2.1 is licensed under the Creative Commons Attribution 4.0 International License, available at https://creativecommons.org/licenses/by/4.0/legalcode."
  },
  "adapted": "…nota de adaptação (tags {@…}, estrutura)…",
  "types": ["spell", "item", "condition", "class"],
  "servedLocales": ["en", "pt"],
  "credits": [
    { "provider": "5etools", "types": ["spell", "item", "condition", "class"], "locale": "en" },
    {
      "provider": "foundry-brasil",
      "types": ["spell", "class"],
      "locale": "pt",
      "note": "só nomes cujo original não mudou do 5.1"
    },
    {
      "provider": "decito",
      "types": ["class"],
      "locale": "pt",
      "note": "nomes de classe, subclasse e característica"
    }
  ]
}
```

- **Atribuições oficiais por idioma** (escolha do Claude). O 5.1 tem a frase oficial em inglês e a em espanhol (a dos arquivos `i18n/es` do 5.1, que já estão no NOTICE e no item 3 dos termos). A frase oficial em espanhol do 5.2.1 fica de fora, porque o es não é servido.
- **Fornecedores à parte** (escolha do Claude). Um `content/dnd5e/providers.json` guarda cada fornecedor uma vez, com nome, URL, licença e texto longo da licença quando houver (MIT, OGL 1.0a, CC BY). Hoje são a 5e SRD API, o 5etools, o Foundry VTT Brasil, a decito e o foundryvtt-sinregistrar. O `credits` de cada fonte só aponta para eles. Assim o NOTICE continua organizado como hoje: as atribuições do SRD por fonte, depois um bloco por fornecedor com o "Usado em" das duas fontes juntas, sem duplicar.
- **A 5e SRD API continua creditada** (escolha do Claude). As magias do 5.1 vieram dela primeiro (ids, nível, escola, textos), e o importador do 5etools só completou o que faltava. Nenhum crédito que existe hoje sai.
- **`SOURCE_EDITION`** (`shared/systems/dnd5e/content/editions.ts`) continua sendo uma constante, porque componentes do cliente a importam (`ConditionBadge`, `ConditionsPicker`, `NewCharacterForm`…) e ela não pode puxar o índice de conteúdo, que é `server-only`. Um teste confere que ela bate com a `edition` dos manifestos (escolha do Claude).
- A chave das entradas continua `srd-5.2` mesmo com a revisão 5.2.1: a revisão é só dado.

**Carregador e catálogo.**

- ~~Um registro de tipos de conteúdo do 5e liga cada tipo ao seu trio de schemas (dados, texto, tradução) e à função que gera a chave.~~ **(execução, decisão do Claude)** Não há registro separado: cada `srd-*.ts` passa os seus três schemas (dados, texto, tradução) direto para `loadSources`. Os schemas já existiam em `shared/systems/dnd5e/content/*.schema.ts`.
- O carregador junta, por fonte e tipo, os dados, o texto em inglês e as traduções dos idiomas de `servedLocales`, e valida tudo com os schemas do tipo, como os `srd-*.ts` fazem hoje.
- O catálogo genérico guarda as entradas, o índice por chave e os idiomas, e faz a escolha de idioma e a volta ao inglês. **A regra de mistura e de `untranslated` vem do tipo**, porque hoje elas diferem:
  - **magias e condições** misturam todos os campos traduzidos não vazios, e o selo aparece só quando falta a descrição;
  - **itens** traduzem só `name` e `description`, e o selo aparece quando falta o nome, ou quando falta a descrição e o inglês tem uma.
- Magias, itens e condições usam o catálogo genérico. Cada contexto continua dono do seu repositório, do DTO e dos métodos que já tem (`findAll`/`findByKeys` em magias, `list`/`find` nos outros); a R2 não acrescenta métodos.
- **Classes usam só o carregador genérico** (escolha do Claude). O catálogo de classes segue outro modelo, indexado por edição, com `resources(edition, classId, locale)` e `untranslated` por recurso. Forçá-lo no catálogo genérico seria reescrevê-lo. Ele mantém a lógica própria. ~~Ele perde o `srd-classes.ts`.~~ **(execução, decisão do Claude)** O `srd-classes.ts` (e os outros `srd-*.ts`) ficaram como getters singleton finos (cerca de 25 linhas), para preservar os nomes dos getters para os 7 chamadores.
- `getSpellCatalog()`, `getItemCatalog()`, `getConditionCatalog()` e `getClassCatalog()` continuam existindo com o mesmo nome; os 7 arquivos que os chamam (os `index.ts` dos contextos, `src/frontend/demo/data/build.ts` e `app/[locale]/dev/grimoire/page.tsx`) não mudam. O tipo de retorno pode deixar de ser a classe `File<Tipo>Catalog` se ninguém de fora depender dela.

**JSON no bundle** (escolha do Claude). Os JSON entram por um índice de imports estáticos gerado por script (`content/dnd5e/index.generated.ts` ou parecido), não por leitura do disco na hora. Imports estáticos são o que o app já usa, e garantem que a Vercel empacote os arquivos. Um teste falha se o índice gerado não bater com o que existe nas pastas e nos manifestos.

**NOTICE gerado.**

- `npm run content:notice` escreve `NOTICE.md` a partir de um modelo (`NOTICE.template.md` ou parecido, com cabeçalho, Game Icons, retratos da demo e as licenças MIT/OGL longas) e das seções de cada manifesto: atribuição oficial, nota de adaptação, "Usado em" montado de `types` e dos idiomas que existem no disco, e `credits`.
- O "Usado em" descreve o que está no repositório, inclusive `i18n/es` e `i18n/sv`, que continuam creditados mesmo sem serem servidos.
- Teste: o `NOTICE.md` do repositório é igual ao que o script gera. Tipo novo no manifesto sem crédito correspondente falha.

**Página de termos** (escolha do Claude, a conferir). As frases oficiais de atribuição do SRD (itens 1 a 3 de `terms.sections.gameContent.items`: 5.1 em inglês, 5.2.1 em inglês e 5.1 em espanhol) passam a sair do manifesto, sem tradução, porque precisam ser reproduzidas exatamente. Os outros itens continuam em `messages`, corrigidos em `en` e `pt` segundo o que está no `providers.json`:

- as magias de 2014 vêm da 5e SRD API, completadas pelo 5etools;
- o 5etools fornece itens, condições e classes nas duas edições, e as magias de 2024;
- o módulo es fornece magias, itens, condições e classes de 2024;
- a frase de marcas vira item próprio.

es e sv recebem a mudança pelo Weblate.

## Fica para o builder

- Nomes de arquivos, tipos e campos do manifesto, desde que o conteúdo acima caiba neles.
- Onde moram as peças genéricas (`shared/content/` ou `src/backend/shared/`), respeitando a catraca.
- Se o modelo do NOTICE é Markdown com marcadores ou código.
- Como o teste de igualdade dos catálogos é escrito: snapshot dos métodos públicos dos quatro em `en` e `pt` tirado **antes** da troca, ou comparação direta com a implementação antiga mantida só no teste durante o PR.
- A ordem das tarefas, contanto que cada passo deixe a suíte verde.

## Pontos para conferir

- **Traduções sem fornecedor externo** (pt de 2024: condições, itens, magias; es do 5.1: itens e nomes; sv), que entraram pelo Crowdin e pelo Weblate (#98, #102, #136, #139, #224). **(dona, 28/11)** Foram feitas pela própria Rebeca, por amigos voluntários e com tradução por IA, de várias fontes. No `providers.json` elas viram um fornecedor "comunidade do RPG World" (equipe e voluntários, com apoio de tradução automática, revisada no Weblate). O NOTICE diz que são adaptações do SRD feitas pelo projeto, sob a CC BY 4.0 do original. Não declara licença nova para elas (escolha do Claude: escolher uma licença própria para as traduções é decisão à parte).

- **es e sv não servidos:** é um achado, não uma mudança da R2. Hoje quem usa o app em es ou sv vê o conteúdo em inglês com o selo, mesmo com 319 magias traduzidas no disco. Há dois PRs em rascunho sobre isso, fora da R2.
- **Fichas existentes:** nenhuma é tocada. As chaves não mudam e não há migration.
