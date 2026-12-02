#!/usr/bin/env bash
set -euo pipefail
root="$(cd "$(dirname "$0")/../../.." && pwd)"
cd "$root/backend"
output="$root/apps/desktop/stage"
uv run --locked --no-dev --with pyinstaller==6.22.3 pyinstaller \
  --name lexshield-engine --onedir --noconfirm --clean \
  --distpath "$output/.build-engine" --workpath "$output/.work-engine" --specpath "$output" \
  --add-data "migrations:migrations" \
  --collect-all pypdfium2 --collect-all pypdfium2_raw --collect-data certifi \
  --hidden-import sqlalchemy.dialects.sqlite.pysqlite \
  --hidden-import uvicorn.loops.asyncio --hidden-import uvicorn.protocols.http.h11_impl \
  --hidden-import uvicorn.lifespan.on desktop_entry.py
mv "$output/.build-engine/lexshield-engine" "$output/backend"
rm -rf "$output/.build-engine" "$output/.work-engine" "$output/lexshield-engine.spec"
