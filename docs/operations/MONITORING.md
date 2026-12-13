# Supervision

Trois sources d'information : les **journaux** (toujours actifs), les **erreurs** (Sentry) et les **traces** (OpenTelemetry). S'y ajoutent des **sondes** surveillées de l'extérieur. Sentry, les traces et les signaux de vie sont facultatifs : sans configuration, rien n'est envoyé et rien n'est chargé.

## Journaux

- Une ligne JSON par événement en aperçu, en recette et en production (`LH_LOG_FORMAT=text` pour revenir au texte). En développement, c'est du texte. Le niveau se règle par `LH_LOG_LEVEL`, `INFO` par défaut.
- Champs : `time`, `level`, `component` (`api` ou `worker`), `logger`, `message`, et `request_id` pendant une requête. Avec les traces actives, `trace_id` s'ajoute.
- **Identifiant de requête** : il est repris de l'en-tête `X-Request-ID` du proxy s'il est sage, sinon généré. Il est renvoyé dans la réponse, présent dans les journaux et attaché aux erreurs Sentry : un utilisateur qui le signale permet de retrouver sa requête.
- **Journal d'accès** (`learnhub.access`) : méthode, **chemin modèle** de la route (`/api/v1/courses/{id_or_slug}`), statut et durée en millisecondes. Ni l'URL réelle ni la chaîne de requête n'y figurent : pas de jeton, pas d'adresse, pas de recherche. Les sondes de santé sont journalisées au niveau `DEBUG`. Ce journal remplace celui d'uvicorn.
- Les journaux vont à journald (systemd) ou à Docker. Rétention visée : 90 jours (`docs/STACK.md`).

## Erreurs : Sentry

Deux projets, de préférence dans la région UE de Sentry :

| Projet | Variable (coffre Ansible) | Contenu |
| --- | --- | --- |
| API et worker | `vault_sentry_dsn` → `LH_SENTRY_DSN` | Exceptions non gérées (500), erreurs journalisées au niveau `ERROR` (tâches de fond, file des e-mails) |
| Front | `vault_sentry_frontend_dsn` → `LH_SENTRY_FRONTEND_DSN` | Erreurs JavaScript et erreurs de rendu des pages |

- **Pas de données personnelles.** Côté serveur : `send_default_pii` désactivé, aucun corps de requête, et un filtre retire cookies, en-têtes d'authentification, jeton CSRF, adresse IP transmise et chaîne de requête. Côté navigateur : ni utilisateur, ni cookies, ni chaîne de requête (URL tronquée avant `?`, fil d'Ariane compris).
- **Le front** reçoit son DSN par `GET /api/v1/telemetry` : un même build sert la recette et la production. Sans DSN, le SDK n'est pas téléchargé. Le DSN d'un front est public par nature ; l'origine d'ingestion est ajoutée à la CSP (`connect-src`).
- **Version** : chaque événement porte le SHA déployé (fichier `RELEASE` écrit dans l'image ou par Ansible, ou `LH_RELEASE`).
- Traces de performance Sentry désactivées par défaut (`app_sentry_traces_sample_rate: 0`) : OpenTelemetry s'en charge.
- La page d'erreur des routes signale l'erreur et propose de recharger. Elle ne signale pas l'erreur quand une ancienne version de page a disparu après une mise en production : elle propose alors simplement de recharger.

## Traces : OpenTelemetry

Elles sont actives dès que `OTEL_EXPORTER_OTLP_ENDPOINT` est défini (`vault_otel_exporter_endpoint`), avec export OTLP en HTTP vers n'importe quel collecteur : Grafana Cloud, Honeycomb, un collecteur maison… L'authentification passe par `OTEL_EXPORTER_OTLP_HEADERS` (`vault_otel_exporter_headers`).

Sont tracés les requêtes FastAPI (hors sondes de santé), les appels HTTP sortants (Stripe, Resend, Friendly Captcha, R2) et les requêtes SQL (texte paramétré, sans les valeurs). Services : `learnhub-api` et `learnhub-worker`. Les autres réglages suivent les variables standard d'OpenTelemetry, par exemple l'échantillonnage avec `OTEL_TRACES_SAMPLER=parentbased_traceidratio` et `OTEL_TRACES_SAMPLER_ARG=0.1`.

## Sondes

| Sonde | Usage | Réponse |
| --- | --- | --- |
| `GET /api/v1/health` | Vivacité : déploiement, Docker | 200 si l'API joint la base |
| `GET /api/v1/health/ready` | Disponibilité, pour la surveillance externe | 200, ou 503 si un contrôle échoue ; état par contrôle, sans chiffres |

Contrôles de `/health/ready` :

- `database` : la base répond ;
- `worker` : le worker a planifié `publish_scheduled` (toutes les 5 minutes) dans les 15 dernières minutes ;
- `mail` : aucun e-mail prêt à partir n'attend depuis plus de 15 minutes.

## Alertes

| Alerte (`docs/STACK.md`) | Mécanisme | Réglage |
| --- | --- | --- |
| Erreurs 5xx | Sentry, projet API : alerte sur tout nouveau problème, et sur plus de 10 événements en 5 minutes | Dans Sentry |
| Erreurs du front | Sentry, projet front : nouveau problème | Dans Sentry |
| Site ou API injoignable | Moniteur HTTP sur `https://<domaine>/api/v1/health/ready` toutes les minutes, alerte après 2 échecs | Sentry Uptime ou tout service équivalent |
| File de tâches arrêtée, e-mails bloqués | Le même moniteur : `/health/ready` répond 503 | — |
| Échec de sauvegarde | Signal de vie après chaque sauvegarde pgBackRest réussie ; moniteur « cron » quotidien (marge de 2 h) | `vault_backup_checkin_url` (base auto-hébergée) |
| Disque de la base | Signal de vie horaire tant que le disque des données est rempli à moins de 85 % ; moniteur « cron » horaire | `vault_disk_checkin_url` (base auto-hébergée) |

Avec Neon (recette), le disque et les sauvegardes sont gérés par le fournisseur : on règle les alertes de stockage dans sa console.

Destinataires : l'équipe d'astreinte, par e-mail, et par notification mobile pour les pannes (moniteur HTTP, sauvegarde).

## En cas d'alerte

1. **Retrouver la requête** : `request_id` de l'événement Sentry → `journalctl -u learnhub-api | grep <id>` (systemd) ou `docker compose logs api | grep <id>`.
2. **Worker en retard** : `systemctl status learnhub-worker` ou `docker compose ps`, puis le journal du worker ; état des tâches dans le back-office, page « Tâches de fond ».
3. **E-mails bloqués** : `docs/operations/EMAIL_DELIVERY_RUNBOOK.md`.
4. **Sauvegarde manquée** : `pgbackrest --stanza=learnhub info` sur l'hôte de la base, puis `journalctl -u pgbackrest-diff` ; `docs/operations/BACKUP_RESTORE_RUNBOOK.md`.
