# 0004. Caddy sur la VM applicative, sans répartiteur de charge

- **Statut** : Accepté
- **Date** : 2026-12-08
- **Liens** : [`infra/README.md`](../../infra/README.md), ADR 0003

## Contexte

`STACK.md` prévoyait un répartiteur de charge Hetzner devant l'API. En v1, il n'y a qu'une VM applicative par environnement. Il faut aussi servir le front statique et obtenir des certificats TLS, idéalement de la même façon chez tous les fournisseurs (ADR 0003).

## Décision

Caddy tourne sur la VM applicative, dans Docker Compose : certificats Let's Encrypt automatiques, front statique (repli SPA, cache long des fichiers versionnés), `/api/*` transmis à l'API. Front et API partagent la même origine. L'API ne publie aucun port.

## Conséquences

- Aucun coût ni service propre à un fournisseur ; configuration identique partout.
- Même origine : cookie de session sans CORS ni cookie tiers.
- Pas de répartition sur plusieurs VM applicatives : une VM indisponible rend le site indisponible (accepté en v1).

## Options écartées

- **Répartiteur de charge du fournisseur** : coût mensuel, configuration différente pour chaque fournisseur, inutile avec une seule VM.
- **Nginx et Certbot** : deux outils et un renouvellement à orchestrer, là où Caddy fait les deux.
- **Traefik** : pertinent avec de nombreux conteneurs découverts dynamiquement ; plus complexe ici.
- **Proxy Cloudflare devant la VM** : possible plus tard (`proxied = true`, chiffrement *Full (strict)*), pas nécessaire au lancement.

## Réviser cette décision si…

Un deuxième VM applicative devient nécessaire (charge, disponibilité) : ajouter un répartiteur (celui du fournisseur ou le proxy Cloudflare).
