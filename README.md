# LexShield AI

**Know before you sign.** · Nyx Project R

A primeira entrega do MVP 0.1 reúne cadastro, importação privada de PDF/PNG/JPEG ou texto, processamento assíncrono, OCR para páginas rasterizadas, triagem por regras, resumo com cobertura, revisão de trechos e exclusão. A interface é responsiva, em português brasileiro, com temas escuro e claro.

## Rodar com Docker

Requisitos: Docker Engine, Compose v2 e acesso aos registries de imagens e pacotes. Copie `.env.example` para `.env` e defina uma senha própria para o PostgreSQL em `POSTGRES_PASSWORD`.

```sh
docker compose up --build
```

Abra `http://localhost:3000`. A API e o banco ficam na rede do Compose. O Compose espera a migração antes de iniciar a API e o worker. A imagem do worker inclui Tesseract e o modelo de português. A página `/api/v1/docs` documenta a API e `/api/v1/health` verifica conectividade e existência do esquema básico.

Se o build usar proxy corporativo, use a configuração de proxy do Docker e monte o bundle de CAs confiáveis como segredo BuildKit `proxy_ca` em cada serviço que compila. Os Dockerfiles usam o bundle durante o build, sem gravá-lo na imagem.

## Rodar sem Docker

Requisitos: Python 3.12, uv, Node 22 e npm. Para OCR, instale o Tesseract 5 e o pacote de português (`tesseract-ocr-por` no Debian/Ubuntu). Sem o modelo de OCR, imagens e PDFs digitalizados recebem resultado parcial ou inconclusivo. O PDF com camada textual continua disponível.

```sh
cd backend
uv sync --locked
uv run alembic upgrade head
uv run uvicorn app.main:app --host 127.0.0.1 --port 8010 --no-access-log
```

Em outro terminal, na mesma pasta e com a mesma configuração de banco:

```sh
uv run python -m app.worker
```

No frontend:

```sh
cd apps/web
npm ci
npm run dev
```

O SQLite local é criado em `backend/lexshield.db`. Use `DATABASE_URL=postgresql+psycopg://...` para um PostgreSQL acessível, ou `DB_HOST` e `DB_PASSWORD` para o perfil padrão do Compose. `API_BASE_URL` é avaliada no build da web e aponta para a API privada. As variáveis da raiz são carregadas pelo Compose. Para execução direta, exporte as variáveis no processo que as utiliza.

## Primeiro uso

1. Clique em **Entrar** e crie uma conta com uma senha de pelo menos 12 caracteres.
2. Escolha **Importar arquivo** ou **Colar texto**. Para experimentar, use o [PDF fictício](apps/web/tests/fixtures/contrato-ficticio.pdf).
3. Informe o tipo e a jurisdição quando conhecidos. Escolha se quer manter o resultado no histórico. O modo temporário tem TTL padrão de 24 horas.
4. Acompanhe as etapas e selecione um trecho sinalizado para ver a página e o texto destacado.
5. Use **Excluir** no resultado para remover a análise e os dados associados.

As regras sinalizam categorias contratuais para conferência. A leitura informa cobertura e sempre mantém a conclusão geral inconclusiva nesta versão. Páginas rasterizadas aparecem como prévias privadas e o destaque é aplicado ao texto extraído. O upload original é descartado após o processamento. Consulte a [política técnica de retenção](docs/PRIVACY_AND_SECURITY.md).

## IA e fontes jurídicas

A triagem local funciona sem credenciais. Para complementar com OpenAI, habilite `AI_ENABLED=true` na API e configure `OPENAI_API_KEY` e `OPENAI_MODEL` no worker. Autorize o envio para cada documento pelo formulário. O worker usa a Responses API em `api.openai.com`, requer acesso HTTPS a esse domínio e registra o modelo retornado. Falhas, ausência de configuração e limites aparecem na interface. Veja [configuração e revisão de fornecedores](docs/PROVIDERS.md).

## Verificações

```sh
cd backend
uv run ruff check .
uv run ruff format --check .
uv run pyright app
uv run pytest -q
```

```sh
cd apps/web
npm run lint
npm run typecheck
npm run build
npx playwright install chromium
npx playwright test
```

Os testes de navegador esperam a web, a API e o worker em execução em um ambiente de teste. `E2E_BASE_URL` troca o endereço e `PLAYWRIGHT_CHROMIUM_EXECUTABLE` usa um Chromium local. Os testes da API criam SQLite isolado por padrão. Para exercitar PostgreSQL, aponte `TEST_DATABASE_URL` para um banco novo e descartável. Todas as fixtures são fictícias.

Para atualizar os tipos após mudar a API, exporte `app.openapi()` em JSON e execute `npx openapi-typescript /caminho/openapi.json -o app/lib/contracts.ts` dentro de `apps/web`. O CI verifica o contrato gerado.

## Documentação

- [Plano de implementação](docs/IMPLEMENTATION_PLAN.md)
- [Arquitetura](docs/ARCHITECTURE.md)
- [Roadmap](docs/ROADMAP.md)
- [Modelo de ameaças e retenção](docs/PRIVACY_AND_SECURITY.md)
- [Fornecedores e implantação](docs/PROVIDERS.md)
- [Relatório de implementação e validação](docs/VALIDATION.md)

- [Beta para Windows](docs/WINDOWS.md)
