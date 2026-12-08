# 0003. VM gérées par nous, portables entre fournisseurs ; Cloudflare en couche commune

- **Statut** : Accepté (les choix détaillés D1 à D7 de `INFRA.md` restent à confirmer)
- **Date** : 2026-12-08
- **Liens** : [`INFRA.md`](../INFRA.md), ADR 0002, 0005

## Contexte

Une infrastructure tout Azure (Container Apps, base managée, Key Vault, Blob Storage) a été étudiée. Elle lie l'application aux services d'un seul fournisseur. Le porteur du projet veut pouvoir **déconnecter et reconnecter** l'application d'un fournisseur à l'autre, et garder la main sur les serveurs.

## Décision

- L'application (Caddy, API, worker, PostgreSQL) tourne sur **des VM Ubuntu 24.04 que nous gérons**, installées par Ansible.
- Un fournisseur ne doit fournir que le **plus petit dénominateur commun** : VM, IP publique, réseau privé, pare-feu, disque, clé SSH.
- Un module Terraform par fournisseur — **Hetzner, Azure, AWS, GCP, DigitalOcean** — respecte un **contrat commun** (mêmes entrées, même inventaire Ansible). Les tailles sont abstraites (`small`, `medium`). Les rôles Ansible ne mentionnent aucun fournisseur.
- **Cloudflare est la couche commune**, hors fournisseur de VM : DNS et stockage R2 (API S3). Avec GHCR (images), Resend, Stripe et le coffre Ansible, ce sont les « ancres » qui ne bougent pas lors d'une bascule.
- Le DNS désigne le fournisseur actif (`active_provider`). Changer de fournisseur = restaurer la dernière sauvegarde (ADR 0005) chez le nouveau, puis basculer le DNS (procédure de `INFRA.md`, section 8).
- Mode v1 : **secours froid** (seul le fournisseur actif a des VM).

## Conséquences

- Pas de dépendance aux services managés d'un fournisseur ; une bascule planifiée vise 30 minutes d'interruption et aucune perte de données.
- Nous assurons nous-mêmes correctifs, sauvegardes, supervision ; pas de haute disponibilité de la base en v1.
- Cloudflare devient un point fixe ; risque limité, car R2 parle l'API S3 et le DNS est standard.
- Cinq modules à maintenir ; Hetzner et Azure sont prioritaires (bascule répétée), les autres passent un test de fumée.

## Options écartées

- **Tout Azure en services managés** (Container Apps, Azure Database for PostgreSQL, Key Vault, Blob Storage) : verrouillage fort, coût plus élevé ; Blob Storage n'est pas compatible S3.
- **Un seul fournisseur de VM** (Hetzner seul) : plus simple, mais aucune issue en cas de problème avec ce fournisseur.
- **Cloudflare comme fournisseur de calcul** : Workers et Containers sont des conteneurs éphémères pilotés par des Workers, sans VM ni disque persistant pour PostgreSQL.
- **Kubernetes multi-cloud** : portable, mais coût d'exploitation sans commune mesure avec le besoin.

## Réviser cette décision si…

La disponibilité attendue impose une base hautement disponible (secours tiède ou réplication continue), ou si le coût d'exploitation des VM dépasse celui de services managés équivalents.
