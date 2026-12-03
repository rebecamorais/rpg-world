# Suporte: modo manutenção

Para upgrades do Supabase ou qualquer janela em que o banco fica fora do ar. Com a flag ligada, toda
página mostra a tela "Voltamos já" na própria URL (status 503), sem ler o banco nem a sessão. A API
fica fora: só abas já abertas a chamam, e essas mostram o erro de sempre. Código em `shared/flags.ts` e
`proxy.ts`.

## Preparar (uma vez)

1. Vercel → Storage → **Create** → Global Config (o antigo Edge Config), nome `rpg-world-flags`.
2. No store, **Connect Project** → `rpg-world`, nos ambientes Production e Preview. A Vercel cria a
   variável `GLOBAL_CONFIG` (`EDGE_CONFIG` em stores conectados antes da troca de nome; as duas
   valem); ela só vale a partir do próximo deploy.
3. Em **Items**, crie a chave `flags` com:

   ```json
   { "maintenance": false }
   ```

Sem o store, sem a chave `flags` ou sem `maintenance` dentro dela, a flag fica desligada: um erro na
flag nunca derruba o site.

Não rode `vercel env pull` para o `.env.local`: ele traz o `GLOBAL_CONFIG` de produção, e o `next dev`
passa a seguir a manutenção de produção.

## Ligar e desligar

Em Items, edite `flags` para `{ "maintenance": true }` e salve. Vale em segundos, sem deploy. Confira
abrindo o site numa aba anônima. Para desligar, volte para `false`.

Desligue só com o projeto saudável no dashboard do Supabase. Logo depois, teste o login e abrir uma
ficha numa aba anônima.

## Avisar

Poste no Discord antes de ligar e depois de desligar. A tela de manutenção aponta para lá.

## Saber que caiu (rota de saúde)

`GET /api/health` responde 200 (`{ "status": "ok" }`) quando o banco lê uma linha de verdade (o
projeto do Supabase não está pausado nem fora) e o store da flag responde com `maintenance` booleano;
senão, 503 (`{ "status": "unavailable" }`), sempre com `Cache-Control: no-store`. O corpo não diz o que
falhou; o motivo fica no log da função na Vercel. Ela é pública e fica fora do `proxy.ts`, então
continua respondendo com a manutenção ligada (e responde 503 se o banco estiver parado). O store fora
do ar, sem o item `flags` ou com `maintenance` em texto dá 503, porque nesses casos a flag cai em
desligada sem avisar e não daria para ligar a manutenção. Sem store conectado (dev, CI), só o banco
conta. Código em `app/api/health/route.ts`.

Falta a dona configurar (uma vez) um monitor externo gratuito, como o UptimeRobot ou o Better Stack:
checar `https://rpgworldapp.com/api/health` a cada 5 minutos e avisar no Discord (webhook de um canal
de alertas) uma vez quando cai e uma vez quando volta, não a cada checagem. Durante uma manutenção
planejada, pause o monitor antes de ligar a flag. Antes de ligar o monitor, confira que o store de
produção tem o item `flags` com `{ "maintenance": false }`: sem ele a rota responde 503 desde a
primeira checagem. Em produção, sem store conectado a rota também responde 503.

A rota não tem limite de requisições: o app só limita o login e os e-mails de autenticação (tabelas
`auth_login_throttle` e `auth_email_throttle`), não as rotas públicas da API em geral.

## Erros em produção

Erros do servidor (páginas, API que responde 500, Server Actions, proxy e o cron dos avatares) vão
para um canal privado do Discord, sem e-mail, id ou query. Erros iguais em 60 s viram um aviso só, por
instância. Para ligar, crie um webhook no canal e ponha a URL em `DISCORD_ALERTS_WEBHOOK_URL` na Vercel
(só Production). Sem ela nada é enviado e os erros ficam só nos logs da Vercel. O digest que a tela de
erro mostra é o mesmo do aviso. Código em `instrumentation.ts` e
`src/backend/shared/infrastructure/alerts/error-alert.ts`.
