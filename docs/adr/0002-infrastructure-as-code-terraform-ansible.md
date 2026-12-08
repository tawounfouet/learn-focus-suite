# 0002. Infrastructure entièrement en code : Terraform et Ansible

- **Statut** : Accepté (remplace le choix « Kamal » de `STACK.md`)
- **Date** : 2026-12-08
- **Liens** : [`infra/README.md`](../../infra/README.md), [`INFRA.md`](../INFRA.md), commit `bde4013`

## Contexte

Le premier plan de déploiement reposait sur Kamal : un outil de déploiement de conteneurs, qui suppose des serveurs déjà créés et configurés à la main. Le porteur du projet veut une infrastructure **entièrement décrite en code** : création des ressources, configuration des serveurs et déploiement, reproductibles et relus en pull request.

## Décision

- **Terraform** (fichiers compatibles OpenTofu, OpenTofu en CI) crée les ressources : serveurs, réseau, pare-feux, disques, DNS, compartiments. L'état est stocké dans un compartiment R2.
- **Ansible** configure les serveurs (durcissement, Docker, PostgreSQL, pgBackRest, Caddy) et déploie chaque version (image de l'API, front, migrations, contrôle de santé, retour arrière automatique).
- **GitHub Actions** enchaîne les deux : contrôles à chaque modification de `infra/`, `plan` / `apply` à la demande, déploiement de la recette à chaque fusion et de la production sur étiquette.
- Contrat entre les deux : Terraform produit l'inventaire Ansible (`make inventory`).

## Conséquences

- Un environnement complet se recrée depuis le dépôt ; c'est la base de la portabilité entre fournisseurs (ADR 0003).
- Deux outils à connaître au lieu d'un ; Ansible demande de la rigueur sur l'idempotence (vérifiée par `ansible-lint` en profil *production*).
- Les secrets applicatifs vivent dans un coffre Ansible chiffré, committé ; la CI refuse un coffre en clair.

## Options écartées

- **Kamal** : ne crée ni ne configure les serveurs ; il faudrait de toute façon un autre outil pour cela.
- **Scripts shell** : non idempotents, difficiles à relire et à tester.
- **Kubernetes** : disproportionné pour une VM applicative et une VM de base ; coût d'exploitation élevé.
- **Pulumi** : comparable à Terraform, mais écosystème de fournisseurs et compétences plus rares.

## Réviser cette décision si…

L'application dépasse quelques VM par environnement, ou a besoin de déploiements progressifs sur de nombreuses instances : un orchestrateur redeviendrait pertinent.
