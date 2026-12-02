"""Store the document language separately from the legal jurisdiction."""

import sqlalchemy as sa
from alembic import op

revision = "4d95fe8acc69"
down_revision = "ae1188d2c8f5"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column(
        "documents", sa.Column("language", sa.String(length=10), nullable=False, server_default="auto")
    )


def downgrade():
    op.drop_column("documents", "language")
