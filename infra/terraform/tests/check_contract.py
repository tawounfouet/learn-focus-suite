"""Vérifie que chaque module de calcul respecte le contrat commun (INFRA.md, section 6).

- mêmes entrées du contrat (un module peut en ajouter de propres à son fournisseur) ;
- exactement les mêmes sorties ;
- un test de contrat (`tests/contract.tftest.hcl`) qui utilise le module `inventory`.

    python3 infra/terraform/tests/check_contract.py
"""

import re
import sys
from pathlib import Path

MODULES = Path(__file__).resolve().parent.parent / "modules"

CONTRACT_INPUTS = {
    "environment",
    "location",
    "ssh_public_key",
    "ssh_allowed_cidrs",
    "app_size",
    "create_db_server",
    "db_size",
    "db_disk_gb",
    "protect",
}
CONTRACT_OUTPUTS = {
    "provider_name",
    "app_public_ipv4",
    "app_public_ipv6",
    "app_private_ip",
    "db_public_ipv4",
    "db_private_ip",
    "db_data_device",
    "private_cidr",
    "bootstrap_user",
    "ansible_inventory",
    "inventory",
}


def declared(module: Path, kind: str) -> set[str]:
    pattern = re.compile(rf'^{kind}\s+"([^"]+)"', re.MULTILINE)
    return {name for tf in module.glob("*.tf") for name in pattern.findall(tf.read_text())}


def main() -> int:
    modules = sorted(MODULES.glob("compute-*"))
    if not modules:
        print("Aucun module de calcul trouvé.")
        return 1
    errors: list[str] = []
    for module in modules:
        inputs, outputs = declared(module, "variable"), declared(module, "output")
        if missing := CONTRACT_INPUTS - inputs:
            errors.append(f"{module.name} : entrées manquantes {sorted(missing)}")
        if outputs != CONTRACT_OUTPUTS:
            errors.append(
                f"{module.name} : sorties différentes du contrat "
                f"(manquantes {sorted(CONTRACT_OUTPUTS - outputs)}, en trop {sorted(outputs - CONTRACT_OUTPUTS)})"
            )
        if not (module / "tests" / "contract.tftest.hcl").is_file():
            errors.append(f"{module.name} : tests/contract.tftest.hcl manquant")
        if 'source = "../inventory"' not in "".join(tf.read_text() for tf in module.glob("*.tf")):
            errors.append(f"{module.name} : l'inventaire doit être produit par le module ../inventory")
    for error in errors:
        print(f"ÉCHEC  {error}")
    if not errors:
        print(f"Contrat respecté par : {', '.join(m.name for m in modules)}")
    return 1 if errors else 0


if __name__ == "__main__":
    sys.exit(main())
