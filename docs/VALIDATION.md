# Relatório da primeira entrega 0.1

## Alterações

- `apps/web`: interface pt-BR, identidade visual, formulários, sessão, histórico, progresso e leitor com evidências. Tipos TypeScript gerados a partir de OpenAPI.
- `backend/app`: FastAPI, sessões opacas, armazenamento privado, fila durável, extração PDF, OCR, triagem, integração opcional OpenAI e verificação de evidências. `backend/migrations` estabelece o esquema em SQLite e PostgreSQL.
- `backend/tests` e `apps/web/tests`: testes com documentos e contas fictícios. `docker-compose.yml`, Dockerfiles, lockfiles e workflow GitHub Actions dão suporte ao desenvolvimento reproduzível.
- `README.md`, `.env.example` e `docs/`: configuração, arquitetura, roadmap, retenção e requisitos externos.

## Verificações executadas

| Verificação | Resultado |
| --- | --- |
| `uv run ruff check .`, `ruff format --check .`, `pyright app` e `compileall` | Aprovadas |
| `uv run pytest -q` com SQLite | 8 aprovados |
| `uv run pytest -q` com PostgreSQL 16 isolado | 8 aprovados |
| `npm run lint`, `npm run typecheck` e `npm run build` | Aprovadas |
| `npx playwright test` contra o Compose | 3 aprovados, cobrindo texto, PDF, evidência, exclusão, teclado e viewport mobile |
| Importação e exclusão de imagem com texto fictício, OCR `por` no Compose | Aprovada |
| Build e inicialização do Compose, migração e `/api/v1/health` | Aprovados. Na nuvem, foi necessário montar o bundle de CAs do proxy via segredo de build |
| `npm audit --omit=dev` e `pip-audit` das dependências Python de runtime fixadas | Sem vulnerabilidades conhecidas nas versões finais auditadas |

A suíte Python emite um aviso de depreciação do transporte HTTP utilizado pelo TestClient. Os testes executaram até o fim. O workflow está no repositório. A execução remota do GitHub Actions aguarda uma submissão do código.

## Pendências

- A OpenAI requer uma chave de projeto no worker, modelo compatível e saída HTTPS para `api.openai.com`. O adaptador foi exercitado com transporte de teste. A integração ao vivo aguarda credenciais.
- O catálogo jurídico inicial aguarda curadoria e revisão especializada. A recuperação lexical foi verificada com fixture. Busca vetorial, coordenadas de destaque no PDF, corpus autorizado e revisão de precisão continuam no roadmap.
- Antes de receber dados reais em produção, concluir o isolamento do parser, RLS, quotas de produção, revisão LGPD, políticas de backup e recuperação de acesso. Nenhum ambiente de produção foi publicado.
