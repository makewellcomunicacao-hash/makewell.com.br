# CLAUDE.md — Makewell Comunicação

Instruções e contexto para os assistentes de IA neste projeto (Claude Code, Codex e outros). O `AGENTS.md` é um atalho
para este arquivo: edite só o `CLAUDE.md`.

## Sobre o Projeto

Site institucional da **Makewell Comunicação** — agência de marketing digital.
- **Domínios:** makewell.com.br (PT-BR) e makewell.agency (EN/ES/PT-PT), gerados deste mesmo código
- **Stack (nov/2026):** Astro 7, site 100% estático (HTML + CSS inline + JS inline mínimo). Sem frameworks de UI
- **Deploy:** push na `main` → GitHub Actions (`.github/workflows/deploy.yml`): `dist/br` vai para o GitHub Pages
  deste repositório e `dist/agency` é enviado à `main` do repositório `makewell-agency` (deploy key `AGENCY_DEPLOY_KEY`)
- **Sem dependências externas no site** (exceto GTM e Meta Pixel, só após consentimento LGPD/GDPR; o chat fala com
  chat.makewell.agency e carrega o Turnstile só quando o visitante abre a janela; e o Web Analytics da Cloudflare, sem cookies,
  que a própria Cloudflare injeta na borda e está citado nas 4 políticas)

## Estrutura
- `src/views/<página>.astro` + `src/content/<página>.ts`: layout e textos de cada página nos 4 idiomas
- `src/layouts/Page.astro`, `src/components/{Nav,Footer,VideoModal,LegalPage}.astro`, `src/styles/global.css`: compartilhados
- `src/lib/site.ts`: rotas e textos fixos por idioma (BR em .com.br; `/en/`, `/es/`, `/pt/` em .agency)
- `src/legacy/<site>/<rota>.json`: **fonte do `<head>` de SEO de cada página** (title, metas, canonical, hreflang,
  JSON-LD) e do bloco de consentimento. Mudança de SEO = editar esse JSON
- `public-br/`, `public-agency/`: arquivos copiados como estão (imagens, ícones, robots, sitemap, CNAME, cascas de redirect)
- `scripts/verify.mjs`: prova que nenhuma URL, SEO ou frase sumiu em relação ao site anterior; `scripts/qa.mjs`: QA no celular; `scripts/scroll-trace.mjs`: medição da rolagem

## Comandos
```bash
npm ci && npm run build          # gera dist/br e dist/agency
node scripts/verify.mjs          # tem que terminar em "OK: nada se perdeu"
```

## Chat de vendas (Maia)
Botão flutuante com IA que qualifica o visitante e o encaminha ao WhatsApp do time (+55 82 99910-3246).
- **Liga/desliga:** `const MAIA` em `src/layouts/Page.astro` (false = botão volta a ser o link direto do WhatsApp).
  Janela, balão de iniciativa (30s) e anti-robô no navegador: `src/components/ChatWidget.astro`
- **Servidor:** Worker `maiaconnect` (até 27/11/2026 chamava `makewell-chat`; renomeado pelo painel; o produto Maia Connect fica em outra conta
  Cloudflare, o nome aqui só indica que a Maia está no site) em `chat/` (chat.makewell.agency), conta Cloudflare "Makewell Agency". Publica à
  parte do site: `cd chat && npx wrangler deploy` (o push na main NÃO publica o Worker). Checagem: `./node_modules/.bin/tsc --noEmit`
- **Arquivos:** `chat/src/index.ts` (rota /chat, limites, gasto, Turnstile, encaminhamento), `chat/src/prompt.ts` (roteiro,
  preços e regras da Maia: mudar preço ou tom é aqui), `chat/src/leads.ts` (banco, aviso por e-mail e WhatsApp, painel),
  `chat/schema.sql`, `chat/wrangler.jsonc` (configurações e IDs)
- **IA:** API direta da Anthropic desde 14/11/2026 (`PROVIDER` = "anthropic", chave `ANTHROPIC_API_KEY` no Secrets Store),
  `MODEL` = `claude-haiku-5-5` (escolhido em 02/11/2026 contra Grok 4.7 e Gemini 3.8 Flash: melhor em vendas). Medido: 1ª palavra em
  1 a 2,3 s (pela kie.ai eram 18 a 22 s). A kie.ai fica de reserva: `PROVIDER` = "kie" volta para ela (aceita `grok-*`, `claude-*`,
  `gemini-*`). Sem crédito na Anthropic a API responde 400 "credit balance is too low" e a Maia mostra erro: recarga em
  console.anthropic.com → Billing. Teto de gasto diário `DAILY_CAP_USD`, somado no D1 (tabela `spend`); log `[maia] tempo`
- **Resposta estratégica (Opus):** o Haiku conduz; quando a mensagem pede estratégia para converter o lead (plano, canais, orçamento
  a partir do Sales, várias unidades, objeção de preço, "vou pensar", comparação com agência, pronto para decidir), ele responde só
  `[[ESTRATEGIA]]` e o `STRATEGY_MODEL` (`claude-opus-5-5`) escreve aquela resposta; a seguinte volta ao Haiku. Até 3 por conversa.
  Medido: Opus 1ª palavra ~4 a 6 s (Haiku ~1 s). `STRATEGY_MODEL` = "" desliga. Log `[maia] estrategia →`
- **Idioma:** a Maia responde na língua de quem escreve; os textos fixos (erro, fim, saudação do WhatsApp) seguem o palpite de
  `chat/src/lang.ts` pela 1ª mensagem (sem sinal claro, o idioma do site)
- **Dados:** conversa no KV `makewell-site-chat-conversas` (binding `CHAT`) por 90 dias; lead (resumo + avaliação quente/morno/frio) no D1 `makewell-leads` por 2 anos
  (limpeza diária às 6h UTC). O visitante leva ao WhatsApp só a saudação e "Ref. XXXXXXXX"; o resumo vai só para o time
- **Painel:** chat.makewell.agency/leads (filtros, conversa completa, planilha), atrás do Cloudflare Access (política
  "Equipe Makewell", login por código no e-mail); o Worker também confere o token do Access (`ACCESS_TEAM`, `ACCESS_AUD`)
- **Avisos:** e-mail para `NOTIFY_TO` (Email Routing do makewell.agency) e WhatsApp (modelo `novo_lead_site` da Meta, número
  `META_PHONE_ID`, destinos em `NOTIFY_WA`). Só avisa conversa com 2+ mensagens e nome/empresa; teto de 40 avisos/dia
  Estado em 08/12/2026: o e-mail chega na caixa de entrada; o WhatsApp NÃO chega. O modelo está ativo na conta de teste da BM da Maia Connect
  (remetente +1 555 675 1191, grátis até ~31/01/2027) e a Meta responde `accepted`, mas não entrega em nenhum aparelho: nem no 82 99910-3246 nem num celular particular de São Paulo,
  nem com o `hello_world` do painel, nem depois de o aparelho mandar "oi". **Causa (retorno da Meta lido em 08/12/2026): erro 130497, "Business account is
  restricted from messaging users in this country"**: a conta de teste não pode enviar para números do Brasil. O mesmo erro saiu no número de teste do app novo
  "Makewell Marketing Inteligente" da BM Makewell (+1 555 185 3780, id `1536873849504827`, conta `1835864597631562`, app `1487199380181671`), então número de teste não serve
  para este aviso, de nenhum app. O defeito não é do destino, do modelo nem do chat. **Decisão de 08/12/2026: o caminho é a coexistência** (o 82 99910-3246 segue no aplicativo WhatsApp Business e também envia pela API; os avisos
  vão para os celulares particulares do time, porque um número não envia para ele mesmo). A coexistência só se ativa pelo cadastro de um provedor de tecnologia
  (a Kommo fazia isso; a Maia Connect está montando o dela). Ordem combinada: primeiro terminar a Maia Connect, depois conectar o 3246 por ela; até lá
  o aviso segue só por e-mail e nada mais se mexe aqui. Estado do 3246 na Meta (histórico da conta lido em 08/12/2026): a plataforma parceira (app `1022173854571346`)
  foi instalada em 20/01/2026 e desinstalada em 26/11/2026; desde então o número é só do aplicativo (conta do tipo "Aplicativo WhatsApp Business", id
  `1509766706894582`, empresa verificada, conta aprovada, sem forma de pagamento) e aparece "Offline" no painel, o que é normal e não indica defeito.
  **O 3246 é o número de vendas e não pode ser perdido:** qualquer mudança nele só com backup das conversas, confirmação em duas etapas ativa e ok explícito. NUNCA cadastrar o 3246 na API pelo caminho comum ("Adicionar número"/"Registrar"): isso o tira do
  aplicativo. Plano anterior, que fica como alternativa: migrar para a BM Makewell Comunicação com um segundo número remetente dedicado (chip novo; o 99910-3246 é o destino e o (11) está em uso no
  aplicativo; a Kommo, que estava ligada ao 99910-3246, foi removida em 08/12/2026) e forma de pagamento na conta, recriar o modelo lá, trocar `META_WA_TOKEN` e `META_PHONE_ID`
- **Retorno da Meta (diagnóstico do aviso por WhatsApp):** `chat.makewell.agency/wa-hook` (`waHook` em `chat/src/leads.ts`) recebe o webhook do
  app da Meta e só registra no log o status de cada aviso: `[leads] whatsapp status <id> <final do número> <sent|delivered|read|failed> <erro>`.
  Só aceita corpo assinado pela Meta (segredo do app no Secrets Store como `MAKEWELL_SITE_META_APP_SECRET`, binding `META_APP_SECRET`); o texto de
  verificação que se cola no painel é a variável `META_HOOK_VERIFY`. Não grava nada nem registra o texto de mensagens recebidas. Um app da Meta tem um
  único endereço de retorno: antes de cadastrar em outro app, conferir se o campo está vazio. Trocou de app? Trocar o segredo.
  Estado em 08/12/2026: a rota está publicada mas **não está cadastrada em nenhum app da Meta** (fica de prontidão). O app da Maia Connect tem o retorno
  próprio do produto e usa o número de teste dele: nunca cadastrar esta rota nesse app nem desviar esse número. O segredo foi apagado do cofre e o binding
  desligado em `chat/wrangler.jsonc` em 08/12/2026 (sem ele a rota recusa todo POST com 401). Para usar: criar `MAKEWELL_SITE_META_APP_SECRET` com a chave do
  app que vai enviar (ex.: "Makewell Marketing Inteligente"), religar o binding, publicar o Worker e cadastrar o retorno nesse app.
  Este repositório é público: não escrever aqui telefone pessoal, nome de pessoas nem nada além de IDs que não são segredo
- **Anti-robô:** Turnstile "Chat Maia" rodando em chat.makewell.agency/verify (iframe na janela). `TURNSTILE_ENFORCE`:
  "0" só registra, qualquer outro valor bloqueia conversa nova sem token válido
- **Segredos (Secrets Store, nunca no código nem no chat):** `ANTHROPIC_API_KEY`, `KIE_API_KEY` (reserva), `META_WA_TOKEN`, `TURNSTILE_SECRET`. Trocar:
  `npx wrangler secrets-store secret update 20d5e4dd865a460e85d9c002af65c49f --secret-id <id> --remote` (o dono digita)
- **Lentidão:** se a Maia ficar lenta, ver o log `[maia] tempo` (`cabeçalho` = espera do provedor). O Worker leva 0,1 a 0,4 s; o resto é espera do provedor (se passar de ~5 s, conferir o status da Anthropic e, em último caso, voltar à kie.ai)
- **Logs ao vivo:** `cd chat && npx wrangler tail` (prefixos `[maia]` e `[leads]`)
- **Nunca** apagar `conv:*` em massa no KV (são conversas reais); teste se apaga pela referência
- **Privacidade:** o chat, os fornecedores (Cloudflare, Anthropic, Meta; desde 14/11/2026 sem "provedor intermediário", porque a chamada é direta. Se voltar à kie.ai, recolocar a menção sem citar o nome) e os prazos estão nas 4 políticas
  (`src/legacy/**/*privacy*.json`). Mudou o que o chat coleta ou para onde envia? Atualize as 4 e o aviso do widget

## Indexação no Google (manutenção)
- **Nunca redirecionar automaticamente por idioma** (`navigator.language`). O Googlebot renderiza em en-US e passou a ver o .com.br
  inteiro como redirecionamento para o .agency; até 09/11/2026 só 2 páginas estavam indexadas. O visitante estrangeiro é atendido pela
  faixa `#en-bar` (`src/layouts/Page.astro`), que só sugere o inglês, e pelo seletor de idioma
- **Favicon:** o Google o busca na home de cada domínio, inclusive na casca `public-agency/index.html`. O ícone declarado precisa ter
  tamanho múltiplo de 48px (`icon-192.png`) ou ser SVG. Trocou o ícone? Atualize a casca também
- **Checagem depois de mudança estrutural:** no Search Console, Inspeção de URL → "Testar URL publicado" na home de cada domínio. O
  "canônico declarado" tem de ser `https://makewell.com.br/` e `https://makewell.agency/en/`
- **Raiz do makewell.agency (22/12/2026):** regra de redirecionamento na Cloudflare, zona makewell.agency, nome `makewell-site: raiz para /en/`
  (Regras → Regras de redirecionamento): `(http.host eq "makewell.agency" and http.request.uri.path eq "/")` → `https://makewell.agency/en/`, 301,
  preservando a string de consulta. Só o host exato e o caminho `/`: subdomínios e pastas não são tocados. A casca `public-agency/index.html` segue
  publicada como reserva (se a regra for desligada, ela volta a encaminhar). No Search Console a raiz aparece como "Página com redirecionamento": é o esperado
- **Subdomínio do chat:** `chat.makewell.agency/robots.txt` bloqueia tudo (não é para busca). A propriedade do .agency no Search Console
  é de domínio e inclui o subdomínio
- **Relatório "Páginas":** são normais os grupos de redirecionamento (cascas, http/www), robots.txt (spam `?r=` herdado do WordPress
  e `/docs/`), noindex e 404. Indexadas caindo, ou 403 em páginas reais, é alerta
- **Nunca bloquear "Treinamento" de IA na Cloudflare** (Segurança → Configurações → Políticas de acesso de rastreador de IA e agente). A regra
  "Block AI training crawlers" barrava o próprio Googlebot (e o Bing) com 403 no makewell.com.br: o site chegou a 0 páginas indexadas em
  nov/2026. Desligada em 27/11/2026. Um curl com o nome do Googlebot e o "Testar URL publicado" passam mesmo com o bloqueio ativo; a prova
  é a coluna "Último rastreamento" do grupo 403 no Search Console e Segurança → Eventos na Cloudflare (IPs 66.249.x = Google)

## Rolagem e fluidez (manutenção)
- **Medir antes de mexer:** `HEADFUL=1 node scripts/scroll-trace.mjs https://makewell.com.br/` (abre um Chrome visível por alguns segundos). Em
  08/12/2026, no site ao vivo e rolando logo após abrir: 60 fps, nenhuma parada ≥ 0,1 s (pior 0,056 s), ~10% de quadros perdidos
- **Sem janela (headless) não vale como prova:** já mostrou uma parada falsa de 0,9 s que é do próprio Chrome de teste, não do site
- **Nunca publicar "correção" de rolagem sem antes/depois medido** (3+ rodadas de cada lado). Já foram duas tentativas por palpite. O `reveal()` do
  `src/layouts/Page.astro` intercala leitura e escrita, mas custa poucos ms e não explica travada
- Queixa de travada só no navegador do dia a dia: comparar com aba anônima (extensões e muitas abas pesam num Mac de 8 GB)

## Segurança (manutenção)
- **E-mail (DMARC):** makewell.com.br em `p=reject` (não mexer, nem no SPF). makewell.agency em `p=quarantine; sp=none` desde 08/12/2026 (antes
  `p=none`); o `sp=none` deixa de fora os subdomínios, que são de outros projetos (`reports.`, `trip.`). No relatório (Cloudflare → E-mail → DMARC
  Management) os envios pela Amazon SES passavam 100% por DKIM; "SPF alinhado 0%" é normal na SES. Só subir para `reject` depois de ver o aviso de
  lead do chat (enviado pela Cloudflare) aprovado no relatório
- **Web Analytics da Cloudflare:** a Cloudflare injeta `static.cloudflareinsights.com/beacon.min.js` no makewell.com.br para navegadores (no
  .agency está em "Configuração automática", mas sem injeção vista em 08/12/2026; um curl simples não mostra). Decisão de 08/12/2026: manter. Está
  citado nas 4 políticas (seções 3 a 8: dados, base legal, cookies, fornecedores, transferência e prazo de 6 meses), com base em legítimo interesse. Se desligar no painel, tirar das políticas
- **Criptografia e computação quântica (08/12/2026):** a troca de chaves dos 3 hosts já é pós-quântica (X25519MLKEM768). O certificado é ECDSA P-256,
  emitido pela Cloudflare; a alternativa seria RSA, quebrável do mesmo jeito. No código não há P-256 (o `/leads` confere RS256 do Access; a chave
  de deploy é Ed25519). Conferir: `openssl s_client -connect makewell.com.br:443 -servername makewell.com.br`
- **Cabeçalhos (painel da Cloudflare, 14/11/2026):** regra "Cabeçalhos de segurança" (Regras → Modificação do cabeçalho de resposta)
  nas duas zonas, com `X-Frame-Options: SAMEORIGIN` e `Referrer-Policy: strict-origin-when-cross-origin`. **No makewell.agency a regra
  filtra Nome do host = `makewell.agency`**: sem o filtro, ela pegaria chat.makewell.agency e quebraria a janela anti-robô (iframe).
  HSTS e nosniff já vêm da Cloudflare/GitHub. O painel `/leads` tem cabeçalhos próprios (CSP, DENY) em `chat/src/leads.ts` (`page()`)
- **Ligar o anti-robô (`TURNSTILE_ENFORCE` = "1"):** antes, `cd chat && npx wrangler tail --format json`, e uma pessoa real manda a 1ª
  mensagem numa aba anônima nova (a verificação só roda em conversa nova). Só ligar se o log mostrar `[maia] turnstile ok`; Chrome
  automatizado sempre dá "sem token". Deu problema depois de ligar: voltar para "0" e `npx wrangler deploy`
- **Auditoria de 14/11/2026:** sem segredo no código nem no histórico; `.env`, `.git` e código-fonte dão 404 nos 3 hosts; SQL só com
  parâmetro; XSS escapado no painel e no e-mail; limites por IP/global, teto diário e 30 turnos. Refazer com `/auditar-seguranca`
- **Teste do chat ao vivo:** um lead de teste dispara aviso real ao time (e-mail/WhatsApp). Apagar depois só pela referência/sid:
  `npx wrangler d1 execute makewell-leads --remote --command "DELETE FROM leads WHERE ref='X' AND sid='Y'"` e
  `npx wrangler kv key delete "conv:<sid>" --binding CHAT --remote`

## Regras Obrigatórias

### A cada publicação (git push):
1. **Sempre atualizar `public-br/sitemap.xml` e `public-agency/sitemap.xml`** com `<lastmod>` do dia atual
2. Incluir os sitemaps no mesmo commit das alterações
3. Rodar `npm run build` e `node scripts/verify.mjs` antes do push

### Nunca fazer:
- Adicionar bibliotecas externas sem aprovação explícita do usuário
- Usar `!important` desnecessariamente
- Criar arquivos novos sem necessidade
- Quebrar SEO ou Lighthouse score

## Rastreamento Instalado

- **Google Tag Manager:** GTM-NFGD8X8
- **Meta Pixel:** ID `2571294026447618` — eventos `Lead` nos botões de CTA
- **Schema.org JSON-LD:** MarketingAgency
- **Nome do site x nome da empresa (22/12/2026):** no makewell.com.br o nome do site para o Google (`og:site_name`, `WebSite.name`,
  `manifest.json`) é "Makewell Marketing Inteligente"; o nome da empresa (Organization/MarketingAgency, rodapé, logotipo) segue
  "Makewell Comunicação". `og:site_name` e `WebSite.name` têm de ser iguais entre si em todas as páginas, senão o Google escolhe o que aparece mais. O .agency não mudou

## Decisões de Design

- **Fontes:** System fonts (`'Segoe UI', system-ui, -apple-system`) — sem Google Fonts para performance
- **Cores:** `--gold: #F07820`, `--gold-light: #F5A623`, `--dark: #080808`
- **Hero h1:** `clamp(38px, 5vw, 72px)` desktop / `clamp(36px, 9vw, 52px)` mobile
- **Hero h1 em:** `display: block`, `padding-bottom: 0.15em` (evita corte nos descenders)
- **Hero-left:** `overflow: hidden; min-width: 0` (evita overflow em Windows/Segoe UI)
- **Grain texture:** `body::after` com SVG noise, `will-change: transform` (sem `mix-blend-mode` — causa scroll lag)
- **Hero card:** glassmorphism com `backdrop-filter: blur(24px)`
- **Menu mobile:** `justify-content: flex-start; padding-top: 100px`

## Endereço

R. Prof. Lourenço Peixoto, 36, Sala 04, Jatiúca, Maceió, AL.

## Informações da Empresa

- CNPJ: 27.238.877/0001-71
- WhatsApp: +55 82 99910-3246
- E-mail: contato@makewell.com.br
- Fundação: 2017 (São Paulo/SP). Expansão para o Nordeste em 2020, com sede em Maceió (AL) e operação estratégica em São Paulo (SP).

## Deploy

```bash
git add -A && git commit -m "mensagem" && git push origin main
```
O GitHub Actions publica os dois domínios em poucos minutos (aba Actions do repositório).
