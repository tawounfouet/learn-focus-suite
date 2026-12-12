"""Contenu des leçons : blocs typés, validés à l'écriture (docs/STUDIO.md, section 4.4).

Le texte des blocs accepte un balisage restreint, sans HTML : **gras**, *italique*, `code` et
[lien](https://…). Le front l'affiche en éléments React (jamais en HTML brut) ; l'API n'accepte que
des liens https ou mailto. Une image référence un fichier du stockage (`key`) : à l'écriture, un
nouveau fichier arrive par `uploadId` (usage « image »), un fichier déjà présent dans la leçon garde
sa clé ; à la lecture, la clé devient une URL signée.
"""

import json
import re
import uuid
from datetime import timedelta
from typing import Annotated, Any, Literal

from pydantic import (
    AfterValidator,
    BaseModel,
    ConfigDict,
    Field,
    StringConstraints,
    TypeAdapter,
    model_validator,
)
from pydantic.alias_generators import to_camel

from app.core.storage import media_url

CONTENT_MAX_BYTES = 100_000
MAX_BLOCKS = 200
IMAGE_TTL = timedelta(hours=24)

_LINK = re.compile(r"\]\(([^)\s]*)\)")


def _links_allowed(text: str) -> str:
    for target in _LINK.findall(text):
        if not target.startswith(("https://", "mailto:")):
            raise ValueError("Un lien doit commencer par https:// ou mailto:.")
    return text


def _str(max_length: int, min_length: int = 0) -> StringConstraints:
    return StringConstraints(strip_whitespace=True, min_length=min_length, max_length=max_length)


Short = Annotated[str, _str(300, 1)]
ShortOptional = Annotated[str, _str(300)]
LongText = Annotated[str, _str(5000), AfterValidator(_links_allowed)]
Item = Annotated[str, _str(1000, 1), AfterValidator(_links_allowed)]
BlockText = Annotated[str, _str(2000, 1), AfterValidator(_links_allowed)]
Cell = Annotated[str, _str(500), AfterValidator(_links_allowed)]


class _Block(BaseModel):
    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True, extra="forbid")


class Heading(_Block):
    type: Literal["heading"]
    text: Short
    level: Literal[2, 3] = 2


class Paragraph(_Block):
    type: Literal["paragraph"]
    text: LongText


class ListBlock(_Block):
    type: Literal["list"]
    items: list[Item] = Field(min_length=1, max_length=100)
    ordered: bool = False


class Code(_Block):
    type: Literal["code"]
    language: Annotated[str, StringConstraints(max_length=30, pattern=r"^[a-z0-9+#.-]*$")] = ""
    code: Annotated[str, StringConstraints(max_length=20_000)]


class Callout(_Block):
    type: Literal["callout"]
    text: BlockText
    variant: Literal["info", "tip", "warning"] = "info"


class Quote(_Block):
    type: Literal["quote"]
    text: BlockText


class Divider(_Block):
    type: Literal["divider"]


class Table(_Block):
    type: Literal["table"]
    header: bool = True
    rows: list[list[Cell]] = Field(min_length=1, max_length=30)

    @model_validator(mode="after")
    def _shape(self) -> "Table":
        width = len(self.rows[0])
        if not 1 <= width <= 8 or any(len(r) != width for r in self.rows):
            raise ValueError("Tableau : 1 à 8 colonnes, autant de cellules sur chaque ligne.")
        return self


class Image(_Block):
    type: Literal["image"]
    key: Annotated[str, StringConstraints(max_length=500)] | None = None
    upload_id: uuid.UUID | None = None
    alt: Short
    caption: ShortOptional = ""

    @model_validator(mode="after")
    def _source(self) -> "Image":
        if (self.key is None) == (self.upload_id is None):
            raise ValueError("Image : un fichier déposé (uploadId) ou existant (key), pas les deux.")
        return self


class Embed(_Block):
    type: Literal["embed"]
    provider: Literal["youtube"] = "youtube"
    video_id: Annotated[str, StringConstraints(pattern=r"^[A-Za-z0-9_-]{11}$")]


Block = Annotated[
    Heading | Paragraph | ListBlock | Code | Callout | Quote | Divider | Table | Image | Embed,
    Field(discriminator="type"),
]
BLOCKS = TypeAdapter(list[Block])


def validate_blocks(raw: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Valide et normalise (champs par défaut, espaces) ; renvoie des dictionnaires camelCase."""
    if len(raw) > MAX_BLOCKS:
        raise ValueError(f"{MAX_BLOCKS} blocs au plus par leçon.")
    blocks = BLOCKS.validate_python(raw)
    out = [b.model_dump(by_alias=True, exclude_none=True, mode="json") for b in blocks]
    if len(json.dumps(out, ensure_ascii=False).encode()) > CONTENT_MAX_BYTES:
        raise ValueError("Contenu trop long (100 Ko au plus).")
    return out


def image_keys(content: list[dict[str, Any]] | None) -> set[str]:
    return {b["key"] for b in content or [] if b.get("type") == "image" and b.get("key")}


def signed_content(content: list[dict[str, Any]] | None, *, keep_key: bool = False) -> list[dict[str, Any]]:
    """Contenu à renvoyer : chaque image reçoit son URL signée (24 h). La clé n'est gardée que pour
    l'éditeur, qui la renvoie telle quelle pour conserver l'image."""
    out: list[dict[str, Any]] = []
    for block in content or []:
        if block.get("type") == "image" and block.get("key"):
            signed = {**block, "url": media_url(block["key"], IMAGE_TTL)}
            if not keep_key:
                signed.pop("key")
            out.append(signed)
        else:
            out.append(block)
    return out
