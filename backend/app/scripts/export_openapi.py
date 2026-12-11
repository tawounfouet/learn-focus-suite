"""Écrit le contrat OpenAPI de l'API : `python -m app.scripts.export_openapi chemin/openapi.json`.

Le front en génère ses types (`npm run api:generate`) ; la CI vérifie que le fichier commité est à jour.
"""

import json
import sys
from pathlib import Path

from app.main import app


def main() -> None:
    target = Path(sys.argv[1]) if len(sys.argv) > 1 else Path("openapi.json")
    target.write_text(json.dumps(app.openapi(), ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"Contrat OpenAPI écrit dans {target}")


if __name__ == "__main__":
    main()
