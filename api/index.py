"""Point d'entrée de l'API pour les aperçus Vercel (docs/INFRA.md, section 3.2).

Vercel expose ce fichier comme fonction Python ; vercel.preview.json y envoie /api/*. Le chemin
d'origine de la requête est conservé, donc les routes /api/v1/... de l'application s'appliquent
telles quelles. Dépendances : requirements.txt, produit par le workflow Aperçu depuis
backend/uv.lock (uv export).
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "backend"))

from app.main import app  # noqa: E402

__all__ = ["app"]
