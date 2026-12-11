# 0010. Nginx en option à côté de Caddy ; Traefik écarté

- **Statut** : Accepté (option ; complète l'ADR 0004, qui reste valable : Caddy par défaut)
- **Date** : 2026-12-08
- **Liens** : ADR 0004, 0009 ; [`INFRA.md`](../INFRA.md), section 7.1

## Contexte

Caddy sert le front, transmet `/api` à l'API et gère les certificats (ADR 0004). Le porteur du projet souhaite pouvoir utiliser Nginx à la place, et s'est demandé s'il fallait aussi proposer Traefik. Depuis 2025, Nginx dispose d'un module officiel de gestion des certificats (`ngx_http_acme_module`, paquet `nginx-module-acme`), ce qui supprime son principal désavantage face à Caddy.

## Décision

- **Caddy reste le proxy par défaut**, avec Docker (combinaison testée en continu).
- **Nginx est proposé en option**, choisi par la variable Ansible `app_proxy` (`caddy` ou `nginx`). Il est installé depuis les paquets officiels de nginx.org (le Nginx d'Ubuntu est trop ancien pour le module ACME) ; certbot reste une solution de repli.
- Les deux configurations (`Caddyfile.j2`, `nginx.conf.j2`) doivent rester **équivalentes**. Points vérifiés par le test de fumée :
  - en-têtes de sécurité ;
  - repli vers `index.html` pour les routes du front ;
  - cache long des fichiers versionnés, `no-cache` pour les pages ;
  - transmission de `/api` avec l'adresse du client ;
  - compression ;
  - page de maintenance.
- **Traefik est écarté.**

## Conséquences

- Les règles du proxy s'écrivent en double ; toute modification touche les deux modèles dans la même pull request.
- Avec l'ADR 0009, quatre combinaisons existent (Docker ou systemd, Caddy ou Nginx). Seule Docker et Caddy est testée à chaque pull request ; les trois autres passent un **test de fumée hebdomadaire** sur une VM temporaire.
- HTTP/3 n'est garanti qu'avec Caddy (Nginx doit être construit avec QUIC).

## Options écartées

- **Traefik** :
  - il ne sert pas de fichiers : il faudrait un serveur de fichiers en plus pour le front, soit une couche de plus pour ce que Caddy fait seul ;
  - ses atouts (découverte des conteneurs par étiquettes Docker, routage dynamique, intégration Kubernetes) ne servent pas avec deux services à adresse fixe ;
  - il porterait le nombre de combinaisons à six.
- **Nginx avec certbot comme mode principal** : deux outils et un renouvellement à orchestrer, là où le module ACME ou Caddy suffisent.
- **HAProxy** : excellent répartiteur, mais ne sert pas non plus de fichiers.

## Réviser cette décision si…

- Pour Traefik : plusieurs applications partagent la même VM, de nombreux services sont découverts dynamiquement, ou l'infrastructure passe à Kubernetes.
- Pour Nginx : l'option n'est jamais utilisée au bout de deux trimestres (la retirer).
