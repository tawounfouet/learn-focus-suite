# LearnHub - Feuille de route du backend v1

> Version du 8 décembre 2026. Document de référence : *LearnHub - Backend : architecture et spécifications v1* (décisions D1 à D14, règles R1 à R15). Stack technique : [`STACK.md`](./STACK.md). Modèle de données : [`DATA_MODEL.md`](./DATA_MODEL.md). API : [`API.md`](./API.md).

## En bref

- **6 jalons et 15 semaines** jusqu'à la mise en production, puis **2 semaines** pour la v1.1 (vidéos protégées par DRM).
- Estimation pour **deux développeurs**. Avec un seul développeur, compter environ 1,7 fois plus.
- Chaque jalon se termine par un **critère de sortie testable**. On ne passe pas au jalon suivant tant qu'il n'est pas atteint.
- Le paiement arrive volontairement tard : les parcours gratuits et le travail des formateurs sont testables dès la semaine 10, et un retard sur Stripe ne bloque pas le reste.

| # | Jalon | Semaines | Critère de sortie |
| --- | --- | --- | --- |
| J0 | Cadrage | S1 | Décisions D1 à D14 validées, comptes ouverts |
| J1 | Socle technique | S2 à S4 | Le front se connecte à l'API réelle ; une restauration de sauvegarde a réussi |
| J2 | Parcours apprenant | S5 à S7 | Parcours apprenant complet de bout en bout |
| J3 | Formateur et admin | S8 à S10 | Les trois rôles fonctionnent sans le mode démo |
| J4 | Paiement et médias | S11 et S12 | Achat, remboursement et lecture vidéo validés en recette |
| J5 | Durcissement | S13 à S15 | **Mise en production** |
| J6 | v1.1 : vidéos protégées | S16 et S17 | Lecture DRM validée sur Chrome et Safari |

## Calendrier indicatif

Les dates ci-dessous supposent un démarrage le **lundi 4 janvier 2027**, après les fêtes. Ce n'est qu'une hypothèse : on décale tout le calendrier si le démarrage change. Le lundi de Pâques (29 mars 2027) tombe pendant le jalon J5.

```mermaid
gantt
    title LearnHub backend v1 (démarrage supposé le 4 janvier 2027)
    dateFormat YYYY-MM-DD
    axisFormat %d/%m
    excludes weekends
    section Jusqu'à la production
    J0 Cadrage                :j0, 2027-01-04, 5d
    J1 Socle technique        :j1, after j0, 15d
    J2 Parcours apprenant     :j2, after j1, 15d
    J3 Formateur et admin     :j3, after j2, 15d
    J4 Paiement et médias     :j4, after j3, 10d
    J5 Durcissement           :j5, after j4, 15d
    Mise en production        :milestone, prod, after j5, 0d
    section Après la production
    J6 v1.1 Vidéos protégées  :j6, after j5, 10d
```

| Jalon | Début | Fin |
| --- | --- | --- |
| J0 Cadrage | 4 janv. 2027 | 8 janv. 2027 |
| J1 Socle technique | 11 janv. 2027 | 29 janv. 2027 |
| J2 Parcours apprenant | 1er févr. 2027 | 19 févr. 2027 |
| J3 Formateur et admin | 22 févr. 2027 | 12 mars 2027 |
| J4 Paiement et médias | 15 mars 2027 | 26 mars 2027 |
| J5 Durcissement | 29 mars 2027 | 16 avr. 2027 |
| **Mise en production** | | **16 avr. 2027** |
| J6 v1.1 Vidéos protégées | 19 avr. 2027 | 30 avr. 2027 |

---

## J0 - Cadrage (S1)

**Objectif** : figer les décisions et préparer les comptes, pour que le développement démarre sans blocage.

- [ ] Relire et valider les décisions D1 à D14 du document d'architecture
- [ ] Ouvrir les comptes : Hetzner Cloud, Cloudflare (R2), Neon, Stripe (mode test), Sentry, Resend (domaine d'envoi vérifié : SPF, DKIM, DMARC)
- [ ] Créer la chaîne YouTube LearnHub et définir qui y a accès (équipe LearnHub uniquement)
- [ ] Réserver le nom de domaine et définir les sous-domaines (`app.`, `api.`, `recette.`)
- [ ] Rédiger la politique de remboursement et les conditions de vente (brouillon à faire valider par un juriste)
- [ ] Découper les jalons J1 à J5 en tickets GitHub

**Critère de sortie** : décisions validées, comptes ouverts, tickets de J1 prêts.

## J1 - Socle technique (S2 à S4)

**Objectif** : une API réelle, déployée en recette et en production, à laquelle le front se connecte.

**Dépôt et outillage**
- [x] Dépôt `backend/` : FastAPI, SQLAlchemy 2 (async), Alembic, Pydantic v2, `ruff`, `mypy --strict`, `pytest`
- [x] Docker Compose local : API, `postgres:16`, Mailpit (MinIO arrivera avec les dépôts de fichiers, J4)
- [x] CI GitHub Actions : lint, types, tests, génération de `openapi.json` (`oasdiff` dès qu'une première version est publiée)

**Infrastructure** (tout est décrit dans [`infra/`](../infra/README.md) : Terraform et Ansible ; spécifications dans [`INFRA.md`](./INFRA.md), plan dans [`INFRA_PLAN.md`](./INFRA_PLAN.md))
- [x] Code d'infrastructure : Terraform pour Hetzner, Azure, AWS, GCP, DigitalOcean (contrat commun), Cloudflare (DNS, R2), Neon et Vercel ; Ansible pour la configuration des serveurs et le déploiement
- [x] Mode local natif (sans Docker), à côté du mode Docker
- [x] Bascule entre fournisseurs (`migrate.yml` : répétition, bascule, finalisation, annulation, reprise)
- [x] Variantes d'exécution : systemd sans Docker, Nginx à la place de Caddy (code et tests de rendu ; essai réel hebdomadaire)
- [x] Aperçus de pull request sur Vercel, une branche Neon par PR (code ; premier aperçu réel à faire)
- [x] Workflows GitHub Actions : contrôles de l'infrastructure, `plan` / `apply` à la demande, déploiement (recette à chaque fusion, production sur étiquette avec approbation), aperçus, variantes
- [ ] Comptes, jetons et coffres Ansible, puis création des deux environnements (`make apply`, `make bootstrap`, `make site`)
- [ ] VM de production chez le fournisseur actif (Hetzner) : PostgreSQL 16 sur réseau privé, pare-feu, accès SSH par clé, `unattended-upgrades` (décrit, à créer)
- [ ] Sauvegardes pgBackRest chiffrées vers R2 (juridiction UE), et **un test de restauration**
- [ ] Projets Neon de recette et des aperçus, projet Vercel (décrits, à créer)
- [ ] Première répétition de bascule réelle (`rehearsal`, Hetzner → Azure)

**Fonctionnel**
- [x] Schéma initial et migrations : `users`, `sessions`, `email_tokens`, `courses`, `modules`, `lessons`, `videos`, `quiz_questions`, `resources`, `media_uploads` (`audit_log` au J3)
- [x] Inscription publique (CAPTCHA, vérification d'e-mail), connexion, déconnexion, mot de passe oublié
- [x] Sessions serveur, cookie `HttpOnly`, protection CSRF, dépendances `current_user`, `require_role` (`require_owner` avec les premières routes de cours)
- [x] `GET /me`, `PATCH /me` (fuseau horaire compris), `PUT /me/preferences`, export et suppression du compte
- [x] Catalogue en lecture : `GET /courses`, `GET /courses/{idOrSlug}`
- [x] Script de fixtures repris du jeu de démonstration de la maquette (hors production)

**Front**
- [x] Client TypeScript généré depuis `openapi.json`
- [x] Variable `VITE_API=mock|http` : la maquette locale reste disponible en mode démonstration
- [x] Écrans de connexion et d'inscription branchés sur l'API (plus vérification d'e-mail, mot de passe oublié et suppression du compte)

**Critère de sortie** : inscription et connexion réelles depuis le front, catalogue lu depuis l'API, restauration de sauvegarde réussie.

## J2 - Parcours apprenant (S5 à S7)

**Objectif** : un apprenant peut tout faire sur un cours gratuit.

- [x] Leçons publiques consultables sans compte, avec vidéo YouTube chargée au clic (`youtube-nocookie.com`) - le visiteur lit la leçon et est invité à créer un compte ; les autres leçons demandent une connexion
- [x] Inscription aux cours gratuits (R2), statut d'inscription actif ou révoqué
- [x] Contenu des leçons, ressources, quiz corrigés côté serveur (`answer_index` jamais envoyé au navigateur)
- [x] Progression (`lesson_progress`), leçon à reprendre, minutes par jour local (`activity_daily`), séries de jours par fuseau (R4, R5, R7) - la série s'affichera avec le tableau de bord
- [x] Achèvement et certificats : numéro par séquence, code de vérification public, PDF (R6) - rendu à la demande ; génération par le worker et stockage R2 au jalon J4
- [x] Commentaires et réponses, suppression logique (auteur, formateur du cours ou admin)
- [x] Avis et notes : un avis par apprenant et par cours, moyenne affichée à partir de 3 avis (R12) - note du cours recalculée à chaque avis ; masquage des avis par l'admin au jalon J3
- [x] Notifications in-app et e-mails, qui respectent les préférences (R14) - inscription, certificat, réponses, questions et avis pour le formateur ; rappels d'apprentissage à 18 h locales (série en jeu, inactivité)
- [x] Tableau de bord apprenant : indicateurs, série de jours (R7), heures des 6 derniers mois
- [x] File de tâches procrastinate et worker (`python -m app.scripts.worker`) : outbox des e-mails, rappels chaque heure, nettoyage chaque nuit - à valider en recette avec l'infrastructure

**Critère de sortie** : le parcours apprenant de bout en bout passe (tests Playwright de la maquette rejoués contre l'API).

## J3 - Formateur et admin (S8 à S10)

**Objectif** : les trois rôles travaillent sans le mode démo.

**Formateur**
- [x] Éditeur de cours : création, mise à jour qui conserve les identifiants, duplication, archivage (R10) - couverture et fichiers des ressources avec le stockage des médias (J4)
- [x] Choix du niveau de chaque vidéo : Public (« à publier sur YouTube ») ou Inscrits - fait au J4, avec le dépôt des vidéos
- [x] Soumission à la modération, revue facultative d'un cours publié (R9, R11) - « Demander une revue » dans la liste des cours du formateur
- [x] Liste des apprenants avec statut actif, inactif ou terminé (R8), messages aux apprenants (in-app et e-mail)
- [x] Tableau de bord et statistiques du formateur (revenus avec les paiements, J4)

**Administrateur**
- [x] Modération des cours : publier, refuser avec motif, dépublier, valider une revue ; renseigner l'identifiant YouTube des vidéos publiques
- [x] Modération des avis (masquer avec motif, réafficher) - note du cours recalculée
- [x] Gestion des utilisateurs : création sur invitation, rôle, suspension avec révocation immédiate des sessions, dernier admin protégé
- [x] Rapports globaux et tableau de bord admin - base du reversement par formateur ajoutée au J4
- [x] Journal d'audit de toutes les actions d'administration : décisions de modération, comptes, avis ; écran de consultation filtrable (les remboursements s'y ajouteront au jalon J4)

**Critère de sortie** : les trois rôles travaillent sans le mode démo, vérifié par la suite Playwright contre l'API réelle (`e2e-live`, en CI à chaque PR) qui parcourt chaque écran en mode réel.

> **Décision (12 décembre 2026)** : le critère initial, « les 88 tests Playwright de la maquette passent contre l'API », est remplacé par la suite `e2e-live`. Les tests de la maquette vérifient l'interface sur des données fictives et restent en CI ; les faire tourner contre l'API aurait demandé de réécrire leurs données et leurs connexions sans réduire le risque réel, qui est le contrat entre le front et l'API. **J3 est atteint** : plus aucune fonction « Bientôt disponible » en mode réel (hors photo de profil et achat d'un cours payant, prévus au J4).

## J4 - Paiement et médias (S11 et S12)

**Objectif** : vendre un cours et héberger les médias réels.

- [x] Stripe Checkout avec Stripe Tax, prix saisis TTC (D9, R13) - paiement simulé sans clés en développement et en CI
- [x] Case obligatoire de renonciation au délai de rétractation ; date du consentement conservée
- [x] Webhook `checkout.session.completed` : paiement et inscription créés dans la même transaction, de façon idempotente (R3) ; signature vérifiée
- [x] Remboursement par un administrateur (page Paiements), webhook `charge.refunded` : accès retiré, certificat révoqué, avis masqué
- [x] Revenus hors taxes dans les tableaux de bord, statistiques et rapports ; paiements dans l'export RGPD
- [x] Rapports : détail mensuel (ventes, brut TTC, TVA, remboursements, net HT) et base du reversement par formateur, mois par mois, exports CSV
- [x] Dépôts dans Cloudflare R2 par URL pré-signée : images, PDF, vidéos MP4 (dépôt en plusieurs parties, 4 Go au plus) - photo de profil, couverture, vidéos et ressources des leçons (liens https, fichiers PDF ou ZIP) branchées dans l'éditeur ; s3rver en local et en CI
- [x] Suppression dans le stockage des fichiers remplacés ou retirés (ressources, couvertures, photos) : notés dans la même transaction, effacés par la tâche de nuit après 24 h, sauf s'ils servent encore (cours dupliqué)
- [x] Lecture des vidéos réservées aux inscrits par URL pré-signée de 2 h ; téléchargement par l'admin pendant la modération
- [x] Contrôle du type et de la taille des fichiers à la finalisation, purge des dépôts abandonnés
- [x] Choix du niveau de chaque vidéo (Inscrits, ou Public à publier sur YouTube) dans l'éditeur de cours

**Critère de sortie** : achat TTC, remboursement et lecture YouTube et R2 validés en recette avec Stripe en mode test.

**Ensuite, spécifiés le 12 décembre 2026** :

- [ ] Studio, espace d'administration des contenus à la WordPress (`docs/STUDIO.md`) : lots 1 à 3 (éditeur de leçon et quiz, coquille et listes, programme et publication) avant la recette, le reste selon les besoins - lot 1 (éditeur de leçon par blocs, quiz, aperçu, sauvegarde automatique) livré ; lot 2 (coquille `/studio`, barre latérale groupée, recherche globale, listes des cours et des leçons à onglets, actions groupées et options d'écran, redirections, édition par l'admin journalisée) livré ; lot 3 (programme en glisser-déposer, publication planifiée, corbeille à 30 jours, aperçu) livré
- [ ] Back-office technique en lecture seule, SQLAdmin (`docs/BACKOFFICE.md`) : socle juste avant la recette - lots 1 et 2 (accès par la session admin, lecture seule, journal des consultations, toutes les vues) et gabarits du lot 3 (variables Ansible, règle Caddy et Nginx) livrés ; reste la vérification en recette

## J5 - Durcissement (S13 à S15)

**Objectif** : une production sûre, supervisée et conforme.

- [ ] Test de charge k6 : p95 sous 300 ms en lecture et sous 500 ms en écriture - scénario et workflow « Charge » faits (`docs/operations/LOAD_TEST.md`) : en CI, p95 de 13 ms en lecture et 21 ms en écriture, aucune erreur ; à refaire en recette
- [ ] Revue de sécurité (OWASP ASVS niveau 2), en-têtes CSP et HSTS, `pip-audit` et `npm audit` - revue initiale (`docs/SECURITY.md`), CSP unique pour Caddy, Nginx et les tests de bout en bout, `npm audit` en CI, contrat OpenAPI masqué en production faits ; widget CAPTCHA de l'inscription (S-1) fait ; restent les constats S-2 à S-6 (second facteur pour les admins en tête)
- [ ] RGPD : export des données (`GET /me/export`, bouton « Télécharger mes données » fait au J3), suppression par anonymisation (faite), registre des traitements (projet technique : `docs/operations/GDPR_REGISTER.md`, à valider), purge des sessions et liens d'e-mail périmés (faite), accords de sous-traitance (Hetzner, Cloudflare, Neon, Stripe, Resend)
- [ ] Supervision : traces OpenTelemetry, Sentry, alertes (erreurs 5xx, file de tâches, disque de la base, échec de sauvegarde) - code et infrastructure faits (`docs/operations/MONITORING.md`) : journaux JSON avec identifiant de requête, Sentry et traces activés par configuration, sonde `/health/ready`, signaux de vie des sauvegardes et du disque ; restent les comptes (Sentry) et les règles d'alerte
- [ ] Exercice de reprise complet sur un VPS jetable, puis runbook de restauration - runbook écrit (`docs/operations/BACKUP_RESTORE_RUNBOOK.md` : perte d'hôte, restauration à un instant donné, Neon, exercice trimestriel) ; reste l'exercice réel
- [ ] Validation des conditions de vente par un juriste, configuration fiscale par l'expert-comptable
- [ ] Bascule du front en production, mode démo désactivé

**Critère de sortie** : **mise en production**.

## J6 - v1.1 : vidéos protégées (S16 et S17)

**Objectif** : protéger les quelques vidéos qui ne doivent pas circuler.

- [ ] Comparer une dernière fois Bunny Stream et Mux, selon le nombre de lectures prévu
- [ ] Activer Bunny Stream MediaCage Enterprise (environ 99 $ par mois plus les licences)
- [ ] Obtenir le certificat FairPlay auprès d'Apple (prévoir le délai dès J5)
- [ ] Dépôt et encodage des vidéos protégées, webhook d'encodage
- [ ] Jeton de lecture DRM de 2 h lié à l'utilisateur, refusé après un remboursement
- [ ] Niveau « Protégé » dans l'éditeur de cours

**Critère de sortie** : lecture DRM validée sur Chrome et Safari, téléchargement direct impossible.

---

## Dépendances à anticiper

| Élément | Délai | À lancer pendant |
| --- | --- | --- |
| Comptes Hetzner, Cloudflare, Neon, Stripe | Quelques jours (vérification d'identité) | J0 |
| Validation Stripe en mode réel (informations de l'entreprise, compte bancaire) | Jusqu'à une semaine | J3 |
| Avis du juriste sur les conditions de vente | 1 à 2 semaines | J3 |
| Configuration fiscale avec l'expert-comptable (OSS) | 1 à 2 semaines | J4 |
| Certificat FairPlay d'Apple | Plusieurs jours à quelques semaines | J5 |
| Activation de MediaCage Enterprise par Bunny | Quelques jours (contact commercial) | J5 |

## Principaux risques

| Risque | Parade |
| --- | --- |
| Estimation trop optimiste | Jalons indépendants ; le DRM est déjà hors du chemin critique |
| Exploitation de PostgreSQL par l'équipe en production | Sauvegardes testées chaque mois, alertes, runbook |
| Écarts entre Neon (recette) et PostgreSQL de production | Même version majeure ; connexion directe pour le worker et les migrations |
| Dérive entre l'API et le front | Client généré, `oasdiff` en CI, tests de la maquette rejoués contre l'API |
| Obligations de TVA mal configurées | Validation par l'expert-comptable avant la première vente |

## Après la v1

- Reversement automatique aux formateurs avec Stripe Connect
- Remboursement automatique selon la politique publiée
- Lecture adaptative (HLS) pour les vidéos R2 si le volume le justifie
