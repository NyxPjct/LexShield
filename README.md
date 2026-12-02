# LexShield AI

**Know before you sign.** · Nyx Project R

LexShield AI provides private PDF, PNG, JPEG and text imports, accounts, asynchronous processing, OCR for scanned pages, rule-based screening, coverage reporting, cited findings and deletion. The responsive interface offers light and dark themes. Brazilian Portuguese is the default, and English is available under **Configurações → Idioma da interface** (Settings → Interface language).

## Download for Windows

[Download LexShield AI v0.1.0 for Windows x64](https://github.com/NyxPjct/LexShield/releases/download/v0.1.0/LexShield-AI-Setup-0.1.0-x64.exe). The [GitHub release](https://github.com/NyxPjct/LexShield/releases/tag/v0.1.0) also includes a sample PDF and SHA-256 checksums. See the [Windows setup guide](docs/WINDOWS.md) for installation and testing.

## International contracts

LexShield can read searchable PDFs and pasted text in any language the extractor can preserve. Docker images and Windows 0.1.0 ship with OCR and local screening for **Portuguese, English, Spanish, French, German and Italian**.

- In **Idioma do documento** (Document language), select the language to guide rule-based screening and OCR. Use **Multilíngue** (Multilingual) for mixed-language documents. This setting searches all six vocabularies and uses the configured OCR models.
- Select **Outro** (Other) for a language outside the built-in catalog. Install the relevant Tesseract model and set `OCR_LANG` for image or scanned PDF input. With per-document consent, the optional OpenAI adapter can analyze extracted text in additional languages.
- Rule-based explanations follow the interface language and citations stay in the document's original language. AI-generated findings and legal source excerpts are shown as saved. Select **Fora do Brasil** (Outside Brazil) under **Jurisdição** (Jurisdiction) for contracts governed elsewhere. The reviewed legal source catalog covers Brazil and is consulted only when Brazil is selected. For other jurisdictions, the analysis is based on the contract's wording.

## Run with Docker

Install Docker Engine and Compose v2, and make sure package and image registries are reachable. Copy `.env.example` to `.env` and set your own PostgreSQL password in `POSTGRES_PASSWORD`.

```sh
docker compose up --build
```

Open `http://localhost:3000`. The API and database run on the Compose network. Compose waits for the migration before starting the API and worker. The worker image includes Tesseract and six OCR models. API documentation is at `/api/v1/docs` and `/api/v1/health` checks connectivity and the core database schema.

For a corporate proxy, configure Docker's proxy and mount your trusted CA bundle in each build as the BuildKit secret `proxy_ca`. The Dockerfiles use that bundle during the build.

## Run without Docker

Install Python 3.12, uv, Node 22 and npm. For OCR, install Tesseract 5 and the language data you need. On Debian or Ubuntu, the packages are `tesseract-ocr-por`, `tesseract-ocr-eng`, `tesseract-ocr-spa`, `tesseract-ocr-fra`, `tesseract-ocr-deu` and `tesseract-ocr-ita`. For Multilingual and Other, set `OCR_LANG` to one or more installed Tesseract codes separated by `+`, such as `por+eng` or `jpn`. Results report when OCR is unavailable or unreliable. Searchable PDFs can still be read.

```sh
cd backend
uv sync --locked
uv run alembic upgrade head
uv run uvicorn app.main:app --host 127.0.0.1 --port 8010 --no-access-log
```

In another terminal, from the same directory and with the same database configuration:

```sh
uv run python -m app.worker
```

Start the frontend from the repository root:

```sh
cd apps/web
npm ci
npm run dev
```

The default SQLite database is `backend/lexshield.db`. Use `DATABASE_URL=postgresql+psycopg://...` for PostgreSQL, or `DB_HOST` and `DB_PASSWORD` for the Compose defaults. The web build evaluates `API_BASE_URL` to find the private API. Compose loads the root `.env` file. When running services directly, export the relevant variables for each process.

## First run

1. Click **Entrar** (Sign in) and register with a password of at least 12 characters.
2. Select **Importar arquivo** (Import file) or **Colar texto** (Paste text). Start with the [fictitious PDF](apps/web/tests/fixtures/contrato-ficticio.pdf).
3. Choose the document language, type and jurisdiction if known. Choose whether to save the analysis in history. Temporary analyses expire after 24 hours by default.
4. Follow the progress and select a finding to see the page and highlighted excerpt.
5. Click **Excluir** (Delete) to remove the analysis and associated data.

Rules flag clauses for review and the overall result remains inconclusive in this version. Scanned pages are shown as private previews. Highlights appear in the extracted text. The original upload is discarded after processing. See the [technical retention policy](docs/PRIVACY_AND_SECURITY.md).

## AI and legal sources

Local screening works without credentials. To use OpenAI, set `AI_ENABLED=true` on the API and configure `OPENAI_API_KEY` and `OPENAI_MODEL` on the worker. Authorize each document in the form. The worker uses the Responses API over HTTPS at `api.openai.com` and records the model. The interface reports failures, missing configuration and limits. See [provider setup and source review](docs/PROVIDERS.md).

## Checks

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

Browser tests expect the frontend, API and worker to be running in a test environment. Configure `E2E_BASE_URL` for a different address and `PLAYWRIGHT_CHROMIUM_EXECUTABLE` for an existing Chromium installation. API tests use an isolated SQLite database by default. To test PostgreSQL, set `TEST_DATABASE_URL` to a fresh disposable database. Test fixtures are fictitious.

After changing the API, export `app.openapi()` as JSON and run `npx openapi-typescript /path/to/openapi.json -o app/lib/contracts.ts` from `apps/web`. CI checks the generated contract.

## Documentation

- [Implementation plan](docs/IMPLEMENTATION_PLAN.md)
- [Architecture](docs/ARCHITECTURE.md)
- [Roadmap](docs/ROADMAP.md)
- [Threat model and retention](docs/PRIVACY_AND_SECURITY.md)
- [Providers and deployment](docs/PROVIDERS.md)
- [Implementation and validation report](docs/VALIDATION.md)
- [Windows setup](docs/WINDOWS.md)
