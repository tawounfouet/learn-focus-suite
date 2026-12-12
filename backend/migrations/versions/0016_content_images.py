"""Studio, lot 1 : images du contenu des leçons (usage « image » des dépôts).

Révision : 0016_content_images
Précédente : 0015_storage_garbage
"""

from collections.abc import Sequence

from alembic import op

revision: str = "0016_content_images"
down_revision: str | None = "0015_storage_garbage"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.drop_constraint(op.f("ck_media_uploads_purpose_known"), "media_uploads", type_="check")
    op.create_check_constraint(
        op.f("ck_media_uploads_purpose_known"),
        "media_uploads",
        "purpose IN ('avatar', 'cover', 'image', 'resource', 'video')",
    )


def downgrade() -> None:
    op.execute("DELETE FROM media_uploads WHERE purpose = 'image'")
    op.drop_constraint(op.f("ck_media_uploads_purpose_known"), "media_uploads", type_="check")
    op.create_check_constraint(
        op.f("ck_media_uploads_purpose_known"),
        "media_uploads",
        "purpose IN ('avatar', 'cover', 'resource', 'video')",
    )
