# Suporte: backup e restauração

O que existe de backup do banco de produção (Supabase) e como voltar os dados se algo der errado. Issue: #310.

Não anote neste repositório o ref do projeto, a senha do banco nem a string de conexão: o repositório é público.

## O que o Supabase guarda hoje

Conferido pela CLI em 2026-12-03 (`npx supabase backups list --project-ref <ref> -o json`, só leitura):

- **Nenhum backup listado** (`"backups": null`).
- **PITR desligado** (`"pitr_enabled": false`).
- O projeto está ativo.

Isso bate com o plano Free, mas o plano em si **não foi conferido**: veja em Organization → Billing no painel.

O que a documentação do Supabase descreve por plano (**a conferir no painel** antes de contar com isso):

| Plano      | Backup diário                                 | Retenção    | PITR (recuperar até um instante)            |
| ---------- | --------------------------------------------- | ----------- | ------------------------------------------- |
| Free       | Sem backup que você possa restaurar no painel | —           | Não                                         |
| Pro        | Sim, automático                               | 7 dias      | Add-on pago, pede compute maior que o Micro |
| Team       | Sim, automático                               | 14 dias     | Add-on pago                                 |
| Enterprise | Sim, automático                               | até 30 dias | Add-on pago                                 |

Os backups do Supabase são do **banco**. Arquivos do Storage (imagens dos personagens) não entram neles nem no `db dump` abaixo.

**Enquanto o projeto estiver no Free, o único backup é o dump que a dona faz na máquina dela.**

## Onde mora o risco

No merge, `deploy-migrations.yml` aplica as migrations em produção sozinho (`supabase db push`). Uma migration que apaga ou muda coluna, tabela ou dados vai direto para os dados reais, sem passo manual. Por isso a regra de que migration só adiciona e remover vai em PR próprio: [RULES_REFERENCE §9, expand/contract](../../.agents/rules/RULES_REFERENCE.md#compatibilidade-com-o-deploy-expandcontract).

Antes de aprovar um PR que remove ou renomeia algo no banco (o "contract"), faça um dump.

## Fazer um dump (na máquina da dona)

Os dumps têm dados das pessoas: ficam **fora do repositório** e **nunca** vão para artifacts do GitHub Actions (o repositório é público).

1. Pegue a string de conexão em Project Settings → Database → Connection string (use a do **Session pooler** se a rede não tiver IPv6).
2. Numa pasta fora do repositório (por exemplo `~/backups/rpg-world/AAAA-MM-DD/`):

   ```sh
   read -s DB_URL   # cole a string de conexão; não fica no histórico do shell
   export DB_URL
   npx supabase db dump --db-url "$DB_URL" -f roles.sql --role-only
   npx supabase db dump --db-url "$DB_URL" -f schema.sql
   npx supabase db dump --db-url "$DB_URL" -f data.sql --use-copy --data-only
   npx supabase db dump --db-url "$DB_URL" -f history-schema.sql --schema supabase_migrations
   npx supabase db dump --db-url "$DB_URL" -f history.sql --use-copy --data-only --schema supabase_migrations
   unset DB_URL
   ```

3. Confira que os cinco arquivos não estão vazios. Os dois `history*.sql` são o histórico das migrations: os outros dumps deixam o schema `supabase_migrations` de fora.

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
3. Na pasta do dump:

   ```sh
   read -s NEW_DB_URL; export NEW_DB_URL
   psql --single-transaction --variable ON_ERROR_STOP=1 \
     --file roles.sql --file schema.sql \
     --command 'SET session_replication_role = replica' \
     --file data.sql \
     --dbname "$NEW_DB_URL"
   unset NEW_DB_URL
   ```

4. Ainda na pasta do dump, traga o histórico das migrations. Sem ele, o próximo `db push` do `deploy-migrations.yml` tenta aplicar todas as migrations de novo por cima do schema restaurado e quebra no primeiro `CREATE`:

   ```sh
   read -s NEW_DB_URL; export NEW_DB_URL
   psql --single-transaction --variable ON_ERROR_STOP=1 \
     --file history-schema.sql --file history.sql --dbname "$NEW_DB_URL"
   unset NEW_DB_URL
   ```

   Sem esses dois arquivos, o mesmo resultado sai de `npx supabase migration repair --status applied <versão>` para cada migration de `database/migrations/`, com o projeto novo linkado.

5. Refaça no projeto novo o que não está no banco: Storage (buckets e arquivos), configurações de Auth (URLs de redirect, provedores, SMTP) e os secrets.
6. Troque na Vercel as variáveis do Supabase (URL e chaves) e os secrets do GitHub usados pelo `deploy-migrations.yml` (`SUPABASE_PROJECT_ID`, `SUPABASE_DB_PASSWORD`); faça um redeploy.
7. Confira login e abrir uma ficha numa aba anônima; desligue a manutenção.

**Ainda não ensaiado:** nenhuma restauração foi testada de ponta a ponta. Os comandos seguem o guia "Backup and restore using the CLI" do Supabase; o primeiro uso deve ser um ensaio num projeto descartável.
