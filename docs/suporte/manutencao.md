# Suporte: modo manutenção

Para upgrades do Supabase ou qualquer janela em que o banco fica fora do ar. Com a manutenção ligada,
toda página mostra a tela "Voltamos já" na própria URL (status 503), sem ler o banco nem a sessão. A API
fica fora: só abas já abertas a chamam, e essas mostram o erro de sempre. Código em `inMaintenance`, no
`proxy.ts`.

## Ligar e desligar

A chave é a variável `MAINTENANCE_MODE`. Ela só vale a partir do próximo deploy, então ligar ou desligar
leva o tempo de um build. Ligue antes de mexer no banco, não depois que ele cair.

1. Vercel → `rpg-world` → Settings → Environment Variables: crie `MAINTENANCE_MODE` com o valor `true`,
   só em Production.
2. Deployments → o deploy de produção atual → **⋯** → **Redeploy**.
3. Espere o deploy terminar e confira abrindo o site numa aba anônima, antes de mexer no banco.

Para desligar, apague a variável e repita os passos 2 e 3. Só `true` liga: qualquer outro valor deixa o
site no ar.

Antes era uma flag no Global Config da Vercel, que ligava em segundos sem deploy. Saiu porque o
`proxy.ts` lia o store a cada passagem, e uma página aberta passa umas 20 vezes por ele (o Next busca
antes cada link da tela): o plano grátis tem 50 mil leituras por mês. A variável não custa nada por
requisição.

Não rode `vercel env pull` para o `.env.local` com a manutenção ligada: ele traz o `MAINTENANCE_MODE`
de produção, e o `next dev` passa a mostrar a tela de manutenção.

Desligue só com o projeto saudável no dashboard do Supabase. Logo depois, teste o login e abrir uma
ficha numa aba anônima.

## Avisar

Poste no Discord antes de ligar e depois de desligar. A tela de manutenção aponta para lá.

## Saber que caiu (rota de saúde)

`GET /api/health` responde 200 (`{ "status": "ok" }`) quando o banco lê uma linha de verdade (o
projeto do Supabase não está pausado nem fora); senão, 503 (`{ "status": "unavailable" }`), sempre com
`Cache-Control: no-store`. O corpo não diz o que falhou; o motivo fica no log da função na Vercel. Ela é
pública e fica fora do `proxy.ts`, então continua respondendo com a manutenção ligada (e responde 503
se o banco estiver parado). Código em `app/api/health/route.ts`.

Falta a dona configurar (uma vez) um monitor externo gratuito, como o UptimeRobot ou o Better Stack:
checar `https://rpgworldapp.com/api/health` a cada 5 minutos e avisar no Discord (webhook de um canal
de alertas) uma vez quando cai e uma vez quando volta, não a cada checagem. Durante uma manutenção
planejada, pause o monitor antes de ligar a manutenção.

A rota não tem limite de requisições: o app só limita o login e os e-mails de autenticação (tabelas
`auth_login_throttle` e `auth_email_throttle`), não as rotas públicas da API em geral.

## Erros em produção

Erros inesperados do servidor vão para um canal privado do Discord: os que o Next pega (páginas,
Route Handlers, Server Actions e proxy, por `instrumentation.ts`), os que o código pega e responde
com o erro genérico (toda resposta 500 da API, as Server Actions de cadastro, link mágico, troca de
senha e contato, e as rotas `auth/callback`, `auth/confirm` e `auth/session`, por `errorToHttp` em
`shared/http/error-response.ts`) e a falha do cron dos avatares. Erros esperados (link vencido,
e-mail repetido, validação) não avisam.

O texto vai mascarado, não anonimizado: e-mails, ids, tokens, números longos e a query saem, mas
texto livre de uma mensagem de erro (o nome de um personagem, por exemplo) pode passar.

Limites, por instância: o mesmo erro avisa no máximo uma vez a cada 15 min; no máximo 10 avisos por
minuto no total, e os que passarem do teto são contados e aparecem no rodapé do próximo aviso. Se o Discord responder 429, o aviso perdido pode ser tentado de novo na
próxima ocorrência.

Para ligar, crie um webhook no canal e ponha a URL em `DISCORD_ALERTS_WEBHOOK_URL` na Vercel (só
Production). O envio só acontece com `VERCEL_ENV=production`: local, testes e previews não mandam
nada, mesmo com a variável. Sem ela os erros ficam só nos logs da Vercel. O digest que a tela de erro
mostra é o mesmo do aviso. Código em `instrumentation.ts`, `shared/http/error-response.ts` e
`src/backend/shared/infrastructure/alerts/error-alert.ts`.
