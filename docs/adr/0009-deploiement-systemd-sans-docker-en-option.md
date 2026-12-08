# 0009. Déploiement systemd sans Docker, en option

- **Statut** : Accepté (option ; Docker reste le mode par défaut)
- **Date** : 2026-12-08
- **Liens** : [`INFRA.md`](../INFRA.md), section 7.1 ; ADR 0002, 0003, 0007

## Contexte

En recette et en production, l'API tourne dans un conteneur Docker, à côté de Caddy, le tout lancé par Docker Compose (ADR 0002). Le porteur du projet veut aussi pouvoir déployer « à la main », sans Docker : l'API lancée par systemd, Caddy installé en paquet. C'est le pendant serveur du mode local natif (ADR 0007).

## Décision

- **Docker reste le mode par défaut** pour la recette et la production.
- Un mode **`systemd`** est proposé en option, choisi par la variable Ansible `app_runtime` (`docker` ou `systemd`), réglable par environnement.
- Pas de dossier `infra/systemd` : les fichiers d'unité sont des modèles du rôle Ansible `app` (`templates/systemd/`), seule source de vérité.
- Fonctionnement du mode `systemd` :
  - une version par dossier `/srv/learnhub/releases/<sha>`, avec son environnement Python créé par `uv sync --frozen` à partir du même `uv.lock` ; `uv` installe Python 3.12, indépendamment de la version d'Ubuntu ;
  - un lien `current` désigne la version en service ; déploiement : migrations, bascule du lien, redémarrage ; retour arrière : lien vers la version précédente, redémarrage ;
  - services `learnhub-api` et `learnhub-worker`, durcis par systemd (utilisateur dédié, `ProtectSystem=strict`, `NoNewPrivileges`, `PrivateTmp`, adresses réseau limitées) ; l'API écoute sur `127.0.0.1:8000` ;
  - Caddy installé depuis son dépôt apt officiel, avec le même Caddyfile ;
  - sauvegardes, PostgreSQL et procédure de bascule inchangés.

## Conséquences

- Une couche de moins (ni démon Docker ni registre), diagnostic direct avec `systemctl` et `journalctl`, un peu moins de mémoire utilisée.
- Moins reproductible qu'une image : les bibliothèques système (par exemple celles de WeasyPrint au jalon J3) s'installent sur la VM et doivent être listées dans le rôle.
- Deux chemins de déploiement à maintenir. Pour que l'option reste fonctionnelle, un **test de fumée hebdomadaire** la déploie sur une VM temporaire (avec l'ADR 0010).

## Options écartées

- **Dossier `infra/systemd` autonome** : deuxième copie des fichiers d'unité, qui divergerait de celle d'Ansible.
- **Paquet `.deb` de l'application** : propre, mais demande une chaîne de construction et un dépôt de paquets en plus.
- **Supervisor ou PM2** : systemd est déjà présent partout et offre l'isolation.

## Réviser cette décision si…

L'option n'est jamais utilisée au bout de deux trimestres (la retirer), ou si elle devient le mode principal (en faire le défaut par un nouvel ADR).
