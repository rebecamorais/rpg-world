# Suporte: backup e restauração

O que existe de backup do banco de produção (Supabase) e como voltar os dados se algo der errado. Issue: #310.

Não anote neste repositório o ref do projeto, a senha do banco nem a string de conexão: o repositório é público.

## O que o Supabase guarda hoje

Conferido pela CLI em 2026-12-03 (`npx supabase backups list --project-ref <ref> -o json`, só leitura):

- **Nenhum backup listado** (`"backups": null`).
- **PITR desligado** (`"pitr_enabled": false`).
- O projeto está ativo.

O projeto está no plano **Free** (confirmado pela dona em 2026-12-03).

O que a documentação do Supabase descreve por plano, para o caso de um upgrade:

| Plano      | Backup diário                                 | Retenção    | PITR (recuperar até um instante)            |
| ---------- | --------------------------------------------- | ----------- | ------------------------------------------- |
| Free       | Sem backup que você possa restaurar no painel | —           | Não                                         |
| Pro        | Sim, automático                               | 7 dias      | Add-on pago, pede compute maior que o Micro |
| Team       | Sim, automático                               | 14 dias     | Add-on pago                                 |
| Enterprise | Sim, automático                               | até 30 dias | Add-on pago                                 |

Os backups do Supabase são do **banco**. Arquivos do Storage (imagens dos personagens) não entram neles nem no `db dump` abaixo.

**No Free, o único backup é o dump que a dona faz na máquina dela.** A restauração pelo painel (abaixo) só existe depois de um upgrade.

## Onde mora o risco

No merge, `deploy-migrations.yml` aplica as migrations em produção sozinho (`supabase db push`). Uma migration que apaga ou muda coluna, tabela ou dados vai direto para os dados reais, sem passo manual. Por isso a regra de que migration só adiciona e remover vai em PR próprio: [RULES_REFERENCE §9, expand/contract](../../.agents/rules/RULES_REFERENCE.md#compatibilidade-com-o-deploy-expandcontract).

Antes de aprovar um PR que remove ou renomeia algo no banco (o "contract"), faça um dump.

## O que um backup completo tem

| Parte                                                                  | Arquivo                              | Quem gera            |
| ---------------------------------------------------------------------- | ------------------------------------ | -------------------- |
| Papéis, tabelas, funções, permissões e políticas de `public`/`private` | `roles.sql`, `schema.sql`            | `dump.sh`            |
| Dados, com as contas (`auth`) e a lista de arquivos (`storage`)        | `data.sql`                           | `dump.sh`            |
| O que as nossas migrations criaram nos schemas do Supabase             | `managed-objects.sql`                | `dump.sh`            |
| Histórico das migrations                                               | `history-schema.sql`, `history.sql`  | `dump.sh`            |
| As imagens                                                             | `storage/` e `storage-manifest.json` | `storage-objects.ts` |

O `supabase db dump` sozinho não basta (#422). Ele deixa de fora, sem avisar:

- os gatilhos de `auth.users`: `on_auth_user_created` (sem ele, cadastro novo fica sem perfil) e `clear_feedback_email_before_user_delete`;
- as 4 políticas de `storage.objects` (sem elas, ninguém envia imagem);
- a política `party_channel_listen` de `realtime.messages` (sem ela, a mesa deixa de atualizar ao vivo).

**Dumps feitos antes destes scripts** (os de 15/12 incluídos) não têm `managed-objects.sql`. Os dados deles servem; gere o arquivo que falta a partir das migrations da mesma versão, como está em [Restaurar um dump antigo](#restaurar-um-dump-antigo).

## Fazer um dump (na máquina da dona)

Os dumps têm dados das pessoas: ficam **fora do repositório** (o script recusa uma pasta dentro de qualquer repositório) e **nunca** vão para artifacts do GitHub Actions (o repositório é público). Precisa do Docker ligado; o `psql` vem da imagem do stack local.

1. Pegue a string de conexão em Project Settings → Database → Connection string (use a do **Session pooler** se a rede não tiver IPv6). Da raiz do repositório:

   ```sh
   read -rs DB_URL; export DB_URL   # cole; não fica no histórico do shell
   scripts/backup/dump.sh ~/backups/rpg-world/AAAA-MM-DD
   unset DB_URL
   ```

   Se a senha tiver caractere especial (`/`, `%`, `@`…), escreva-o codificado (`%2F`, `%25`, `%40`). O script só lê o banco, não sobrescreve um dump que já existe, apaga a pasta se algo falhar no meio e grava as somas em `SHA256SUMS`. O esperado hoje são 2 gatilhos e 5 políticas.

2. Copie as imagens para a mesma pasta. A URL e a chave estão em Project Settings → API: a `service_role`, ou a secreta `sb_secret_…` nos projetos novos (a mesma da variável `SUPABASE_SECRET_KEY` do app). A chave passa por cima de todas as políticas, então nunca a salve em arquivo:

   ```sh
   read -r SUPABASE_URL; read -rs SUPABASE_SERVICE_ROLE_KEY; export SUPABASE_URL SUPABASE_SERVICE_ROLE_KEY
   npx tsx scripts/backup/storage-objects.ts backup ~/backups/rpg-world/AAAA-MM-DD
   unset SUPABASE_URL SUPABASE_SERVICE_ROLE_KEY
   ```

   O comando só lê. Ele baixa todos os arquivos, o que conta no tráfego de saída do plano Free.

3. Guarde a pasta cifrada. Ela tem e-mails, hashes de senha e tokens de sessão.

Cada arquivo do banco e as imagens são copiados em momentos diferentes: não faça merge de migration durante o dump, e uma imagem trocada no meio sai na versão nova. Para uma cópia exata, ligue antes o [modo manutenção](manutencao.md).

Quando fazer: antes de aprovar uma migration destrutiva, antes de upgrade do Supabase e, sem isso, de vez em quando (a frequência é decisão da dona).

## Restaurar

### Pelo painel (só em plano pago)

1. Ligue o [modo manutenção](manutencao.md) e avise no Discord.
2. Painel → Database → Backups → escolha o backup diário (ou o instante, com PITR) → Restore. O projeto fica fora do ar durante a restauração, e tudo o que foi gravado depois do backup se perde.
3. Confira login e abrir uma ficha numa aba anônima; desligue a manutenção.
4. As migrations aplicadas depois do backup voltam a valer no próximo `db push` (o próximo merge que mexer em `database/migrations/`); confira em `supabase_migrations.schema_migrations` se precisa rodar o workflow de novo.

### A partir de um dump

O jeito seguro é restaurar num **projeto novo** e trocar as variáveis na Vercel, em vez de escrever por cima do projeto que está no ar.

1. Ligue o modo manutenção e avise no Discord.
2. Crie um projeto novo no Supabase e pegue a string de conexão dele.
3. Restaure o banco. O script recusa um projeto que já tenha tabelas ou contas e faz tudo numa transação só (ou entra tudo, ou nada):

   ```sh
   read -rs NEW_DB_URL; export NEW_DB_URL
   scripts/backup/restore.sh ~/backups/rpg-world/AAAA-MM-DD
   unset NEW_DB_URL
   ```

4. Envie as imagens, com a URL e a chave `service_role` do projeto **novo**:

   ```sh
   read -r SUPABASE_URL; read -rs SUPABASE_SERVICE_ROLE_KEY; export SUPABASE_URL SUPABASE_SERVICE_ROLE_KEY
   npx tsx scripts/backup/storage-objects.ts restore ~/backups/rpg-world/AAAA-MM-DD <ref do projeto NOVO>.supabase.co
   unset SUPABASE_URL SUPABASE_SERVICE_ROLE_KEY
   ```

   O endereço no fim do comando é copiado do painel do projeto **novo**: se não for o mesmo da `SUPABASE_URL`, nada é enviado. O comando também para se o projeto já servir algum arquivo ou se o Storage não responder, para uma URL trocada não escrever por cima da produção. A exceção é o erro 500, que é o que o Storage responde para uma imagem listada sem arquivo, o normal logo depois de restaurar o banco: por isso o endereço é pedido duas vezes. Se um envio parou no meio, confira primeiro que o endereço é o do projeto **novo**; só então esvazie o bucket dele pelo painel e rode de novo. Cada arquivo é baixado de volta e conferido, e o que o banco lista mas não está na cópia aparece como falha. Até este passo a lista de arquivos existe, mas as imagens dão erro.

5. Refaça no projeto novo o que não está no banco: configurações de Auth (URLs de redirect, provedores, SMTP, modelos de e-mail), de Realtime (acesso público aos canais), da Data API e do Storage, e os secrets. O projeto novo nasce com os padrões: compare tela por tela com o antigo.
   Se o dump for anterior a alguma migration da `main`, aplique as que faltam antes do redeploy, senão o código novo roda num schema velho: o `deploy-migrations.yml` só roda num merge que mexa em `database/migrations/`. Sem `--remote`, o `db push` vai para o banco **local**; com `--dry-run` ele só mostra o que aplicaria. Com o repositório na `main` atualizada (o link abaixo usa as migrations que estiverem no disco), numa pasta vazia **fora** dele:

   ```sh
   npx supabase@3.5.0 login
   mkdir supabase
   ln -s ~/Github/rpg-world/database/migrations supabase/migrations
   npx supabase@3.5.0 link <ref do projeto NOVO>
   npx supabase@3.5.0 db push --remote --dry-run
   npx supabase@3.5.0 db push --remote
   ```

   Esses comandos seguem o `deploy-migrations.yml`, mas não foram ensaiados num projeto hospedado.

6. Troque na Vercel as variáveis do Supabase (URL e chaves) e os secrets do GitHub usados pelo `deploy-migrations.yml` (`SUPABASE_PROJECT_ID`, `SUPABASE_DB_PASSWORD`); faça um redeploy.
7. Confira login e abrir uma ficha numa aba anônima; desligue a manutenção.

#### A ordem, e por que ela importa

O `restore.sh` segue esta ordem, conferida no ensaio:

1. **Papéis.**
2. **Tirar as permissões padrão de `public`.** Um projeto novo dá a `anon` e `authenticated` acesso total a toda tabela e função criada, e o dump só lista o que cada papel **tem**. Sem este passo, as permissões que as nossas migrations tiraram voltam, sem erro nenhum na tela.
3. **Schema.** Os gatilhos dependem das funções dele.
4. **Dados, com os gatilhos desligados**, senão cada conta ganharia um segundo perfil.
5. **Gatilhos e políticas dos schemas do Supabase.**
6. **Histórico das migrations.** Sem ele, o próximo `db push` tenta aplicar todas de novo e quebra no primeiro `CREATE`.
7. **Imagens**, depois do banco.

#### Restaurar um dump antigo

Um dump sem `managed-objects.sql` e `SHA256SUMS` é recusado pelo `restore.sh`. Este caminho ainda não foi ensaiado; trabalhe numa cópia da pasta:

1. Gere o `managed-objects.sql` num stack local com as migrations **da versão do dump**. Aquela versão ainda não tem `scripts/backup/`, então use duas pastas: numa, a versão antiga (`git worktree add ../rpg-world-dump <commit que estava no ar>`) com o stack de desenvolvimento dela de pé; na outra, este repositório atual, de onde você roda o `dump.sh` com a `DB_URL` daquele stack (`postgresql://postgres:postgres@127.0.0.1:54322/postgres`) numa pasta temporária e copie só o `managed-objects.sql`.
2. No `data.sql`, apague os blocos `COPY "storage"."buckets_vectors"`, `COPY "storage"."vector_indexes"` e, se houver, `COPY "supabase_functions"."hooks"` (do `COPY` até a linha `\.`) e o `setval` de `hooks_id_seq`. São tabelas internas do Supabase: nas duas primeiras o papel `postgres` não pode gravar (`permission denied`), e a última pode não existir no projeto novo.
3. Gere as somas (`sha256sum *.sql > SHA256SUMS`) e siga os passos acima.

As imagens daquela data não voltam: o que existe é o que está no Storage hoje.

## Ensaiar

```sh
scripts/backup/rehearse.sh
```

Leva cerca de 1 minuto (com as imagens do Docker já baixadas) e só usa dados inventados: os da demonstração e uma conta criada na hora. Não rode junto com o e2e: criar e remover redes do Docker derruba requisições do navegador (`ERR_NETWORK_CHANGED`). Sobe dois stacks descartáveis nesta máquina (portas 574xx e 584xx), monta o primeiro com as migrations, faz o dump, restaura no segundo e apaga os dois no fim. Não encosta no banco de desenvolvimento, no de teste nem na produção. Passa só se:

- papéis, schema, permissões, histórico, sequências e os dados do app e das contas saírem **iguais** nos dois bancos;
- tudo o que existe em `auth`, `storage` e `realtime` (tabelas, funções, gatilhos, políticas, permissões) estiver **igual** no catálogo dos dois, também o que o dump não saiba exportar;
- uma segunda restauração de imagens, agora num projeto em uso, for recusada;
- a pessoa restaurada entrar com a senha antiga e a imagem dela voltar byte a byte;
- um cadastro novo ganhar perfil;
- cada pessoa conseguir enviar imagem só para a própria pasta.

Rode depois de uma migration que crie algo em `auth`, `storage` ou `realtime`, e depois de atualizar a CLI do Supabase.

## O que o ensaio local não prova

- **Projeto hospedado:** a restauração ainda não foi feita num projeto do Supabase na nuvem. Lá o papel `postgres` pode ter permissões um pouco diferentes do stack local, e o Postgres do projeto novo tem que ser da mesma versão maior (17) ou mais nova.
- **`realtime.messages`:** se um projeto recém-criado ainda não tiver essa tabela, a restauração para com erro e nada entra. Abra o Realtime no painel e rode de novo.
- **Sessões:** o projeto novo tem outro segredo de JWT. As senhas continuam valendo, mas todo mundo precisa entrar de novo.
- **Fora do banco:** configurações de Auth, SMTP, domínios e chaves são refeitas à mão.
- **Criado pelo painel:** event triggers, segredos do Vault, agendamentos do `cron` e um gatilho desligado não entram no dump. As migrations não usam nada disso; se um dia usarem, o script precisa mudar.
- **Senha à vista no próprio computador:** enquanto o dump ou a restauração rodam, a string de conexão aparece na lista de processos (`ps`). Rode num computador que só você usa.

**O que falta, e só a dona pode fazer:** um ensaio num projeto hospedado descartável. O Free permite dois projetos ativos, então não tem custo se houver vaga; apague o projeto logo depois, porque ele terá dados reais (ou use um dump do banco de desenvolvimento, que não tem).
