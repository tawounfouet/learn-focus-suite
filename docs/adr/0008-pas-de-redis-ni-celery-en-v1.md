# 0008. Pas de Redis ni de Celery en v1 : file de tâches dans PostgreSQL

- **Statut** : Accepté
- **Date** : 2026-12-08
- **Liens** : [`STACK.md`](../STACK.md) (Tâches de fond), ADR 0003, 0006

## Contexte

L'API a besoin de tâches de fond : e-mails, PDF de certificats, notifications. Le duo Celery et Redis est le choix le plus répandu en Python. La stack prévoyait procrastinate, une file de tâches stockée dans PostgreSQL. La question : Redis et Celery sont-ils nécessaires ?

## Décision

- **Pas de Redis ni de Celery en v1.** Les tâches de fond passent par **procrastinate**, dans PostgreSQL.
- Le code métier n'appelle jamais procrastinate directement, mais une **interface maison `tasks.enqueue(...)`**. Elle permet :
  - un mode **`inline`** (tâche exécutée dans la requête) pour l'environnement `preview` sur Vercel, sans worker ;
  - de changer d'outil plus tard sans toucher au code métier.
- Sessions et limites de requêtes restent dans PostgreSQL ou en mémoire (une seule instance d'API en v1).
- Si un magasin clé-valeur devient nécessaire, ce sera **Valkey** (licence BSD), pas Redis.

## Conséquences

- **Création transactionnelle** : la tâche est enregistrée dans la même transaction que l'action qui la déclenche ; pas de tâche perdue ou orpheline si la transaction échoue.
- **Un composant de moins** à sauvegarder, surveiller et déplacer : une bascule de fournisseur ne restaure que PostgreSQL (ADR 0003, 0005).
- **Async natif** : procrastinate accepte des tâches en coroutines, comme le reste du backend.
- Débit limité par PostgreSQL : largement suffisant pour notre volume (quelques tâches par minute à l'horizon v1).
- **Risque** : procrastinate cherche de nouveaux mainteneurs. L'interface `tasks.enqueue` limite le coût d'un changement d'outil.

## Options écartées

- **Celery avec Redis** : un broker et un stockage de résultats à exploiter, écriture à deux endroits, worker synchrone de base (l'async passe par des projets tiers).
- **Celery sur Vercel** (broker `vercel://` basé sur Vercel Queues) : ne vaut que pour `preview` et imposerait Celery et un broker sur nos VM.
- **arq, Dramatiq, Taskiq** : de bonnes options, mais toutes demandent un broker (Redis, Valkey, RabbitMQ) ; aucun gain à notre échelle.
- **Redis 8** quand un magasin clé-valeur sera utile : licences AGPLv3, RSALv2 ou SSPLv1 ; Valkey (BSD, fondation Linux) est plus simple à embarquer partout.

## Réviser cette décision si…

- Plusieurs instances de l'API rendent nécessaire une limite de requêtes partagée, et une table PostgreSQL ne suffit plus.
- Des lectures fréquentes deviennent le goulot d'étranglement de PostgreSQL (besoin de cache).
- Le temps réel arrive (notifications en direct par WebSocket, pub/sub).
- Le débit de tâches approche plusieurs centaines par seconde, ou procrastinate n'est plus maintenu.
