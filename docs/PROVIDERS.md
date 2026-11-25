# Fornecedores e implantação

## OpenAI

Use uma chave de projeto com limites de custo. Configure `OPENAI_API_KEY` somente no worker, habilite `AI_ENABLED=true` na API e defina um modelo compatível com Structured Outputs em `OPENAI_MODEL`. O worker precisa de saída HTTPS para `api.openai.com`. O adaptador chama Responses com `store: false`, sem ferramentas e com um teto de entrada e saída. Esse parâmetro não substitui a revisão das condições de retenção do provedor.

A validação rejeita citações ausentes, ambíguas, com dados redigidos ou contendo IDs de fontes fora do contexto recuperado. O modo regras segue disponível em caso de falha do provedor. O teste automatizado usa respostas fictícias injetadas no transporte HTTP e o modo Web só usa resultados reais do pipeline configurado.

## Catálogo de fontes

As fontes legais começam desabilitadas. A recuperação lexical opcional lê somente entradas aprovadas de um catálogo JSON controlado pelo operador. Para usar, monte o catálogo em modo somente leitura no worker e aponte `REVIEWED_SOURCE_CATALOG` para o caminho no container. Cada item usa os campos `id` versionado, `title`, `authority`, `jurisdiction` (BR), `category` (rental, service, credit ou privacy), `url`, `excerpt`, `captured_at`, `content_sha256` (SHA-256 do trecho em UTF-8) e `review_status` (approved após revisão). O catálogo é recuperado apenas quando o usuário confirma Brasil e uma categoria específica e opta pela análise com IA. Antes de distribuir um catálogo, confira URL, vigência, aplicabilidade e revisão humana. Índice vetorial e atualização legal automatizada ainda estão pendentes.

## Implantação planejada no Railway

Use quatro serviços separados para PostgreSQL, migração, API e worker, e um quinto para Next.js. Construa API e worker com `backend/Dockerfile`. Rode `alembic upgrade head` em uma etapa separada, com backup e verificação de compatibilidade antes de iniciar a API e o worker. A API escuta a porta interna 8000 e usa `/api/v1/health` para health check. Configure o worker com `python -m app.worker`.

Para a web, construa com `apps/web/Dockerfile` e informe o `API_BASE_URL` privado como argumento de build; a web expõe a porta 3000. Configure o domínio HTTPS e `COOKIE_SECURE=true`. Segredos ficam no painel do provedor. Para rollback, preserve a imagem anterior e valide compatibilidade do esquema antes de restaurar código ou banco. Nenhum deploy Railway foi executado.
