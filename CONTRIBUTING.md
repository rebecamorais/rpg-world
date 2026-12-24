# Guia de Contribuição - RPG World

Bem-vindo ao projeto **RPG World**! Este documento detalha os padrões, processos e regras de ouro necessários para contribuir com excelência para a nossa base de código.

Dúvidas, ideias e conversa sobre o projeto ficam no [Discord](https://discord.gg/7u6guShqhQ), o canal oficial. Ao participar,
você concorda com o [Código de Conduta](CODE_OF_CONDUCT.md).

---

## 🛠️ 1. Configuração do Ambiente

Para garantir a consistência entre os desenvolvedores, seguimos um ambiente rigoroso:

### Pré-requisitos

- **Sistema Operacional**: WSL2 (Ubuntu).
- **Node.js**: 26 LTS, a versão do `.nvmrc` (use o [NVM](https://github.com/nvm-sh/nvm) para gerenciar).
- **Docker**: Necessário para rodar o Supabase localmente.

### Setup Inicial

1.  **Clone o repositório** e entre na pasta.
2.  **Versão do Node**:
    ```bash
    nvm use
    ```
3.  **Instalação**:
    ```bash
    npm install
    ```
4.  **Infraestrutura**:
    ```bash
    npm run infra up
    ```
    _Este comando orquestra o Docker, gera tipos do banco e aplica migrations._

---

## 🚀 2. Fluxo de Desenvolvimento

### O que fazer agora

- **Roadmap:** o [Project Roadmap](https://github.com/users/rebecamorais/projects/1) mostra o
  estado (Idea → Planned → In progress → Done) e a prioridade (Now, Next, Later, Someday) de cada
  issue. Comece pelo que está em **Now**, ou pergunte no Discord antes de pegar outra coisa.
- **Issues:** toda funcionalidade tem uma issue; as grandes têm uma issue-mãe com sub-issues. O
  PR fecha a issue com `Closes #N`.
- **Planos:** o porquê de cada decisão fica em `docs/plans/` e `docs/superpowers/specs/`, com o
  link da issue no topo. O processo completo por feature está em
  [`docs/plans/2026-10-20-roadmap.md`](docs/plans/2026-10-20-roadmap.md).

### Comandos de Operação

| Comando            | Função                                                                                                                       |
| :----------------- | :--------------------------------------------------------------------------------------------------------------------------- |
| `npm run dev`      | Inicia o servidor Next.js.                                                                                                   |
| `npm run infra up` | Sobe Docker, Sync de pastas e gera tipos.                                                                                    |
| `npm run test`     | Pipeline completo (Unit + Integração).                                                                                       |
| `npm run clean`    | **Botão de Pânico**: apaga os bancos locais deste projeto (Dev e Test) e sobe de novo; não mexe em outros volumes do Docker. |

### Padronização de Commits

Utilizamos **Conventional Commits** para manter um histórico legível:

- `feat: ...` (Nova funcionalidade)
- `fix: ...` (Correção de bug)
- `chore(deps): ...` (Atualização de dependências)
- `docs: ...` (Melhorias na documentação)

---

## 🏗️ 3. Regras da Arquitetura

### Clean Architecture & SOLID

- **Isolamento Total**: O Frontend comunica-se exclusivamente com a API layer e desconhece detalhes do Supabase.
- **Inversão de Dependência**: Casos de uso dependem de interfaces (abstrações), nunca de implementações concretas.
- **Request-Scoped Container**: O container de DI é instanciado via `React.cache()` por requisição.

### Server-First Mindset

- **Default**: Todo componente é um Server Component por padrão.
- **'use client'**: Empurre a interatividade o máximo possível para as extremidades da árvore (leaf components).
- **Data Fetching**: Sempre no servidor via `async/await` no componente. Proibido `useEffect` para dados iniciais.

### Internacionalização (i18n)

- **Obrigatoriedade**: Nenhuma string "hardcoded" é permitida. Use `next-intl` e o hook `useTranslations`.
- **Dicionários**: Arquivos JSON em `messages/`. Chaves em `camelCase`.

---

## 🎨 4. Design System (Tailwind v4)

- **Cores Dinâmicas**: Use variáveis proxy do personagem (ex: `text-character-flare`, `bg-character-surface`).
- **Tokens**: só as cores de `app/globals.css` (o tema escuro é o `:root`, o claro é `[data-theme='light']`). O teste `src/frontend/styles/design-tokens.unit.test.ts` barra cor crua e cor arbitrária nos componentes.
- **Tipografia por papel**: `text-display`, `text-title`, `text-heading`, `text-body`, `text-label` e `text-caption`, definidas em `app/globals.css`. `text-label` (caixa alta) é só para rótulos curtos; frase de ajuda vai em `text-caption`.
- **Superfícies**: painéis sólidos, sem glassmorphism.
- **Regras completas**: [componentes-e-design-system.md](docs/revisao-telas/componentes-e-design-system.md) (cores, tipografia, alinhamento) e [acoes-destrutivas.md](docs/revisao-telas/acoes-destrutivas.md).

---

## 🧪 5. Estratégia de Testes

- **Colocation**: Testes unitários (`.unit.test.ts`) e de integração (`.integration.test.ts`) ficam na mesma pasta do arquivo alvo, onde quer que ele esteja. O sufixo decide o runner, não a pasta: `.unit.test` no `test:unit`, `.integration.test` no `test:integration` e `.e2e.test` no Playwright.
- **Frontend**: Testes de hooks, contexts e componentes usam a extensão `.unit.test.tsx` e rodam em jsdom com Testing Library (`test/helpers/render.tsx` monta os providers do app). Teste comportamento visível, sem snapshots.
- **Ponta a ponta**: Fluxos completos ficam em `e2e/` (Playwright). `npm run test:e2e` gera um build de produção na porta 3100 (se ela estiver ocupada, a execução para com um aviso, sem usar o servidor que está lá), abre no máximo 3 navegadores fora do CI (`-- --workers=N` muda isso) e usa o Supabase de teste, que é limpo no início de cada execução. Cada teste cria o próprio usuário, e qualquer erro no console do navegador (CSP, hidratação) faz o teste falhar.
- **Um banco de teste, uma execução por vez**: integração e e2e começam apagando todas as tabelas do Supabase de teste (`database/db-test`), que é um só na máquina, para todas as worktrees. Duas execuções juntas (dois terminais, duas worktrees, dois agentes) apagam os dados uma da outra e falham ao acaso. Por isso a segunda execução não começa: ela para com uma mensagem que diz qual suíte usa o banco, o processo, desde quando e de que pasta, e o que fazer (esperar ou parar aquele processo). A trava é um arquivo na pasta git que todas as worktrees dividem (`.git/rpg-world-test-db-<porta>.lock`, em `test/test-db-lock.ts`), um por porta: `localhost`, `127.0.0.1` e `::1` são o mesmo banco. Não fica na pasta temporária do sistema porque ela muda com `TMPDIR` (shells e sandboxes diferentes não se veriam). Dois clones separados do repositório não dividem a trava: rode cada suíte de um clone só. Ela sai no fim da execução, também quando os testes falham ou com Ctrl-C. Antes de apagar qualquer coisa, a suíte confere o banco: só o deste computador, na porta da API do `database/db-test/supabase/config.toml` (54421); o de desenvolvimento (54321), também local, é recusado. O `truncate_all_tables` só existe no schema `test_helpers`, semeado só no stack de teste, o que barra de novo um banco errado. **Trava velha:** uma execução morta de vez (`kill -9`, computador desligado, terminal fechado à força) deixa o arquivo. A próxima não o toma sozinha: para sem apagar nada e diz qual processo deixou a trava e qual arquivo apagar. Confira que nenhuma suíte está rodando (`ps aux | grep -E 'vitest|playwright'`), apague o arquivo e rode de novo. O e2e só pede a trava depois de montar o app (`npm run build`): um segundo e2e gasta o build e então para, sem apagar nada. Para rodar em paralelo: testes unitários, typecheck e lint à vontade (não usam banco); integração e e2e um depois do outro. `npx supabase db reset` não passa pela trava: rode só quando nenhuma suíte estiver rodando.
- **E2E instável**: No CI, um teste que falha e passa na nova tentativa reprova a execução (`failOnFlakyTests`), para o instável aparecer no PR que o criou. Toda segunda-feira o workflow `e2e-flake-hunt.yml` roda a suíte da main 3 vezes, sem nova tentativa, e posta no Discord o que falhou alguma vez. Para reproduzir uma falha que só acontece no CI, use `npm run test:e2e:ci-like -- e2e/<arquivo>.e2e.test.ts:<linha> --repeat-each=10 --retries=0`: ele prende os testes em 2 CPUs, como na máquina do CI. Rode o mesmo na `main` antes de culpar a sua branch.
- **E-mails no E2E**: O stack de teste tem o Inbucket (Mailpit) ligado, com SMTP na porta 54425 e interface em http://localhost:54424. Os testes de cadastro e de recuperação de senha leem os e-mails por lá.
- **Cache do CI**: O CI só roda em PR, e um PR lê o cache da `main`, mas não o de outro PR. O workflow `ci-cache.yml` salva na `main`, a cada push, o cache do npm e o do Chromium do Playwright, e apaga os caches de um PR quando ele fecha. Os passos de cache do `test.yml`, do `e2e-flake-hunt.yml` e do `ci-cache.yml` têm que ser iguais (mesmo caminho e mesma chave), senão os PRs voltam a baixar tudo.
- **Cobertura**: `npm run test:coverage` roda os unitários com um piso de cobertura, definido em `test/vitest.config.unit.ts`. O CI falha se a cobertura cair abaixo dele; suba o piso quando a cobertura crescer.
- **Mutation testing**: `npm run test:mutation` (Stryker) altera o domínio, os use cases e as regras de D&D de propósito e verifica se algum teste falha. Um mutante que sobrevive aponta uma asserção que falta. Roda com o runner de Vitest: cada mutante roda só os testes que passam por ele. Medido em 2026-12-03: 2.149 mutantes em cerca de 1 minuto e meio (87 s com 4 processos). O relatório fica em `reports/mutation/index.html`. `npm run test:mutation:baseline` roda o mesmo e regrava `test/mutation-baseline.json`, a nota por módulo que fica no git. No CI, todo PR roda `npm run test:mutation:check` (job `mutation`, parte do gate `test`): ele falha se um módulo cair mais de 2 pontos em relação ao `test/mutation-baseline.json` ou se um módulo novo ainda não estiver nele. Para passar, escreva o teste que mata o mutante sobrevivente; se a queda for esperada (código removido, módulo dividido), rode `npm run test:mutation:baseline` e commite o arquivo no mesmo PR, onde o diff mostra cada nota que mudou.
- **Código morto**: `npm run knip` acusa arquivos, exports e dependências sem uso (config em `knip.json`) e roda no CI. Exports dos componentes shadcn em `ui/` são ignorados de propósito.
- **Pipeline**: Antes de submeter um PR, garanta que `npm run test` passe localmente.

### O que rodar, e quando

O rigor é de produção. O que muda é onde cada suíte roda, para não repetir na máquina o que o CI já faz.

- **Durante o trabalho:** typecheck e lint do que mudou, os testes unitários e de integração da área tocada e só os arquivos de E2E do fluxo alterado (`npm run test:e2e -- e2e/<arquivo>.e2e.test.ts`).
- **Sempre com teste próprio e rigoroso, mesmo numa mudança pequena:** regras de D&D, autenticação, RLS, migrations e integridade dos dados. Nesses casos, rode também a integração relacionada antes de cada commit que mexa neles.
- **Suíte inteira de E2E e mutação:** no CI do PR e uma vez no fechamento da frente. A visual não roda no CI: rode no fechamento quando a frente muda telas. O CI não roda em PR rascunho: enquanto o PR for rascunho, ele não validou nada.
- **Não repita localmente** uma suíte inteira que o CI já aprovou no mesmo commit. Se o código mudou, ou se a `main` nova entrou na branch, a aprovação antiga não vale.
- **Uma falha no CI** se investiga pelo teste que falhou, não rodando tudo de novo.

---

## 🤝 6. Processo de Pull Request

1. Crie uma branch a partir da `main` (ex: `feat-nome-da-feature`).
2. Implemente sua mudança seguindo as **Regras de Ouro**.
3. Adicione testes para sua lógica.
4. Certifique-se de que o lint e testes passam.
5. Abra o PR com uma descrição clara do que foi feito.
6. Teste o caminho feliz, os erros e o celular e, se der, anexe uma gravação de tela ao PR.

---

_Este guia é mantido pela Rebs Tech Studio. Em caso de dúvida, consulte o `RULES_REFERENCE.md`._
