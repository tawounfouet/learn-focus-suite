# LFS-RM-005 - Limitation de débit partagée

L'API utilise maintenant un compteur PostgreSQL par clé hachée. Le quota est enregistré dans une transaction indépendante avant toute exécution métier et reste donc compté même si les identifiants sont invalides ou si le corps est refusé.

Les `RateLimiter` de différents workers partagent le même état via un UPSERT atomique. Une tentative supplémentaire après la limite produit `429` et `Retry-After`. Le modèle utilise une **fenêtre fixe à partir de la première tentative**, pas une vraie fenêtre glissante ; cela offre une implémentation simple et atomique mais peut permettre un pic à la frontière entre deux fenêtres.

Le worker d'outbox nettoie régulièrement les compteurs expirés ; il doit être actif en recette et production. Le hachage SHA-256 de la clé empêche de conserver une adresse IP brute dans cette table, mais l'IP de session est toujours conservée séparément selon la politique de sécurité.

### Sécurité du proxy

L'API ne doit pas être directement accessible aux clients : uniquement via Caddy. La configuration Uvicorn `--forwarded-allow-ips *` est acceptable **uniquement** lorsque le réseau Docker interdit toute autre origine. Une revue réseau et tests de spoofing `X-Forwarded-For` sont obligatoires avant production.

### Recette

- RATE-01 : les tentatives de deux objets `RateLimiter` consomment un quota unique.
- RATE-02 : 12 tentatives concurrentes à limite 5 ne donnent que 5 succès.
- RATE-03 : un compteur expiré repart à 1.
- RATE-04 : la purge retire les anciennes fenêtres sans retirer les actives.
- RATE-05 : rejeter des identifiants erronés ne supprime pas le quota.
