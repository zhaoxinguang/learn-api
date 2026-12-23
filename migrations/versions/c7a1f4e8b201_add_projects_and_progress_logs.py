"""add projects and progress logs

Revision ID: c7a1f4e8b201
Revises: 9392d2d418b9
Create Date: 2026-12-23 16:05:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = "c7a1f4e8b201"
down_revision: Union[str, Sequence[str], None] = "9392d2d418b9"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Upgrade schema."""
    op.create_table(
        "projects",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("owner_id", sa.Integer(), nullable=False),
        sa.Column("name", sa.String(length=100), nullable=False),
        sa.Column("description", sa.Text(), server_default="", nullable=False),
        sa.Column("status", sa.String(length=20), server_default="active", nullable=False),
        sa.Column("repo_url", sa.String(length=255), nullable=True),
        sa.Column("target_date", sa.Date(), nullable=True),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("CURRENT_TIMESTAMP"),
            nullable=False,
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("CURRENT_TIMESTAMP"),
            nullable=False,
        ),
        sa.ForeignKeyConstraint(["owner_id"], ["users.id"], name="fk_projects_owner_id_users"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_projects_id", "projects", ["id"], unique=False)
    op.create_index("ix_projects_owner_updated", "projects", ["owner_id", "updated_at"], unique=False)

    op.create_table(
        "progress_logs",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("project_id", sa.Integer(), nullable=False),
        sa.Column("owner_id", sa.Integer(), nullable=False),
        sa.Column("title", sa.String(length=120), nullable=False),
        sa.Column("content", sa.Text(), server_default="", nullable=False),
        sa.Column("stage", sa.String(length=30), server_default="dev", nullable=False),
        sa.Column("progress_percent", sa.Integer(), server_default="0", nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("CURRENT_TIMESTAMP"),
            nullable=False,
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("CURRENT_TIMESTAMP"),
            nullable=False,
        ),
        sa.ForeignKeyConstraint(
            ["project_id"],
            ["projects.id"],
            name="fk_progress_logs_project_id_projects",
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(["owner_id"], ["users.id"], name="fk_progress_logs_owner_id_users"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_progress_logs_id", "progress_logs", ["id"], unique=False)
    op.create_index(
        "ix_progress_logs_project_created",
        "progress_logs",
        ["project_id", "created_at"],
        unique=False,
    )

    with op.batch_alter_table("todos", schema=None) as batch_op:
        batch_op.add_column(sa.Column("project_id", sa.Integer(), nullable=True))
        batch_op.create_index("ix_todos_project_id", ["project_id"], unique=False)
        batch_op.create_foreign_key(
            "fk_todos_project_id_projects",
            "projects",
            ["project_id"],
            ["id"],
            ondelete="SET NULL",
        )


def downgrade() -> None:
    """Downgrade schema."""
    with op.batch_alter_table("todos", schema=None) as batch_op:
        batch_op.drop_constraint("fk_todos_project_id_projects", type_="foreignkey")
        batch_op.drop_index("ix_todos_project_id")
        batch_op.drop_column("project_id")

    op.drop_index("ix_progress_logs_project_created", table_name="progress_logs")
    op.drop_index("ix_progress_logs_id", table_name="progress_logs")
    op.drop_table("progress_logs")

    op.drop_index("ix_projects_owner_updated", table_name="projects")
    op.drop_index("ix_projects_id", table_name="projects")
    op.drop_table("projects")
