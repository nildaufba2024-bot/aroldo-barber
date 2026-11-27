# Aroldo Barber — sistema isolado

Projeto local da TR Design. A home segue a referência em `design/referencia-home-aprovada.png`. Não há agendamento nem deploy. O site publicado e o Oxente permanecem separados.

## Prévia Supabase

Requer Node.js 24. Copie `.env.example` para `.env`, preencha **somente a chave publicável deste projeto** e gere um segredo aleatório novo para `AROLDO_SESSION_SECRET`. O ref deve continuar `zzdtiaodcepzrfsiemmm`. A chave privilegiada nunca entra em `.env`, no frontend ou no pacote de build.

```powershell
$env:NODE_USE_SYSTEM_CA = '1'  # necessário neste computador por causa do filtro TLS local
npm run dev
```

A prévia usa `http://127.0.0.1:5182/` e o painel `/painel`. O modo Supabase não abre o SQLite de agendamentos. Os dados comerciais públicos e as alterações do painel passam pelo Supabase Auth, RLS e Storage do projeto exclusivo.

## Verificação

```powershell
npm run m05:check-target
npm run test:m05:local
npm run test:m05:gateway
npm run test:m04
npm run check
npm run build
```

`scripts/m05/capture-live.mjs` verifica responsividade e PWA no Chromium. `scripts/m05/test-vercel-adapter.mjs` testa a função preparada para publicação. Backups, credenciais e scripts administrativos de homologação ficam apenas na cópia local e não entram no repositório público.

## Estrutura

- `dist/`: páginas públicas, painel, imagens originais, manifesto e service worker.
- `app-server.mjs`, `supabase-gateway.mjs`, `supabase-routes.mjs`: servidor e integração remota.
- `supabase/migrations/`: schema comercial, RLS, Storage e RPCs versionados.
- `api/index.mjs`, `vercel.json`, `.env.example`: preparação para Vercel, sem publicação.
- `archive/`: código legado apenas para consulta; não é servido.
- `data/`: snapshots, arquivos temporários e `.env`: ignorados no controle de versão.

O modo local anterior existe para regressão. O painel publicado deverá usar `AROLDO_DATA_MODE=supabase`. A ativação das contas definitivas e o domínio dependem da etapa de publicação autorizada; não envie senhas por chat.
