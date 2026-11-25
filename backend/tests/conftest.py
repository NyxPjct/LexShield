import os
import tempfile
from pathlib import Path

# Dedicated database only. Never connect integration tests to the development database.
scratch = tempfile.TemporaryDirectory(prefix="lex-test-db-")
os.environ["DATABASE_URL"] = os.getenv(
    "TEST_DATABASE_URL", f"sqlite:///{Path(scratch.name) / 'test.db'}"
)
os.environ["AI_ENABLED"] = "false"
