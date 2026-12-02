"""Sidecar executable entry point shared by the local server and document parser."""

import os
import socket
import sys
from pathlib import Path
from threading import Thread


def serve() -> None:
    if not os.getenv("LEXSHIELD_LOCAL_DB") or not os.getenv("LEXSHIELD_DESKTOP_TOKEN"):
        raise SystemExit("Desktop storage and loopback authentication are required")

    import uvicorn
    from alembic import command
    from alembic.config import Config

    from app.main import app
    from app.worker import main as run_worker

    migration_root = Path(getattr(sys, "_MEIPASS", Path(__file__).resolve().parent))
    config = Config()
    config.set_main_option("script_location", str(migration_root / "migrations").replace("%", "%%"))
    command.upgrade(config, "head")

    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as listener:
        listener.bind(("127.0.0.1", 0))
        listener.listen()
        print(f"LEXSHIELD_API_PORT={listener.getsockname()[1]}", flush=True)
        Thread(target=run_worker, name="lexshield-worker", daemon=True).start()
        server = uvicorn.Server(
            uvicorn.Config(
                app,
                loop="asyncio",
                http="h11",
                ws="none",
                lifespan="on",
                access_log=False,
            )
        )
        server.run(sockets=[listener])


if __name__ == "__main__":
    if len(sys.argv) > 1 and sys.argv[1] == "extract":
        from app.extract import main as run_extraction

        sys.argv.pop(1)
        run_extraction()
    else:
        serve()
