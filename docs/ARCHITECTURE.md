# Arquitetura

- Next.js e TypeScript entregam a web. O navegador usa a API FastAPI no mesmo domínio pelo proxy do Next.
- Python concentra autorização, extração, regras e validação das evidências. A API publica OpenAPI.
- SQLAlchemy e Alembic suportam SQLite para desenvolvimento e PostgreSQL no Compose. O banco guarda sessões, arquivos privados e resultados com exclusão transacional. Isso simplifica a primeira fatia, mas exige medir I/O e tamanho antes de migrar arquivos para storage privado.
- Um worker separado usa a fila SQL persistente, com limites, lease, progresso por etapa, tentativas limitadas e cancelamento cooperativo. Resultado e extração são persistidos somente se o worker ainda possuir o lease. Cada extração roda em um subprocesso com prazo e limites de recursos.
- Autenticação local com scrypt e sessão opaca em cookie HttpOnly. Autenticação externa e MFA ficam para uma etapa posterior.
- Regras identificam cláusulas para leitura. A recuperação inicial usa busca lexical em catálogo local e só inclui fontes explicitamente revisadas para a jurisdição e o tema confirmados. O catálogo de distribuição começa vazio até revisão especializada. OpenAI é um adaptador opcional, com JSON Schema e validação de evidências no servidor.
