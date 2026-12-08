# 0005. Sauvegardes pgBackRest chiffrées vers Cloudflare R2 (UE)

- **Statut** : Accepté (remplace « pgBackRest vers Hetzner Object Storage » de `STACK.md`)
- **Date** : 2026-12-08
- **Liens** : rôle Ansible `postgres`, ADR 0003

## Contexte

PostgreSQL est auto-géré sur une VM en production. Il faut des sauvegardes continues, restaurables à un instant précis, hors du fournisseur de la base, et utilisables pour changer de fournisseur.

## Décision

- **pgBackRest** : archivage continu des WAL, sauvegarde complète chaque dimanche, différentielle les autres jours, 5 complètes conservées (au moins 30 jours de restauration).
- Dépôt dans un compartiment **R2 de juridiction UE** (`learnhub-production-backups`), créé par Terraform.
- **Chiffrement par pgBackRest** avant l'envoi (`aes-256-cbc`) : R2 ne voit que des données chiffrées. La phrase de chiffrement est conservée dans le coffre Ansible et hors des serveurs.
- Un chemin de dépôt par fournisseur (`/pgbackrest/<env>/<fournisseur>`) : un serveur restauré lit l'ancien chemin et écrit dans le sien.
- Les sauvegardes propres aux fournisseurs (instantanés, Azure Backup…) ne sont pas utilisées : pgBackRest est la seule référence.

## Conséquences

- Les sauvegardes survivent à la perte du fournisseur de la base, et servent de chemin de migration (ADR 0003).
- Perdre la phrase de chiffrement rend les sauvegardes inutilisables : elle doit être conservée à deux endroits au moins.
- Un test de restauration régulier est obligatoire (mensuel, et à chaque répétition de bascule).

## Options écartées

- **Hetzner Object Storage** : pas de ressource dans le fournisseur Terraform `hcloud`, et sauvegardes chez le même fournisseur que la base.
- **Sauvegardes du fournisseur (instantanés de disque)** : non portables, pas de restauration à un instant précis.
- **`pg_dump` planifié** : pas d'archivage continu, perte possible de 24 heures.

## Réviser cette décision si…

La base dépasse quelques centaines de Go (durée de restauration), ou si une réplication continue vers un second fournisseur devient nécessaire (secours tiède).
