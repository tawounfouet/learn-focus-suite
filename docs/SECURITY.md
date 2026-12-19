# Revue de sécurité - OWASP ASVS niveau 2

**Statut** : revue initiale du 13 décembre 2026 (préparation du jalon J5), à refaire avant la mise en production.
**Référentiel** : OWASP ASVS 5.0, niveau 2, chapitre par chapitre. Les exigences sans objet pour LearnHub (OAuth fournisseur, WebRTC, etc.) sont omises.
**Périmètre** : API FastAPI (`backend/`), front React (`src/`), back-office SQLAdmin, gabarits d'infrastructure (`infra/ansible`). Les services tiers (Stripe, Resend, Cloudflare R2, Neon, Friendly Captcha) sont hors périmètre, sauf leur intégration.

Légende : **Conforme** · **Partiel** (mesure en place, écart noté) · **À faire** (constat ouvert, voir § 3).

## 1. Synthèse

L'essentiel du niveau 2 est en place : mots de passe Argon2id, sessions opaques stockées hachées et révocables, CSRF à double protection, limitation de débit sur toutes les routes sensibles, contrôle d'accès côté serveur, journal d'audit, en-têtes de sécurité et CSP, chaîne de dépendances scannée en CI.

Constats, par priorité :

| N° | Constat | Priorité | Échéance |
| --- | --- | --- | --- |
| S-1 | ~~Widget Friendly Captcha absent du front~~ : corrigé (widget sur l'inscription) | - | Fait |
| S-2 | Pas de second facteur (MFA), même pour les administrateurs | Haute | J5 |
| S-3 | L'inscription révèle qu'une adresse a déjà un compte (409) | Moyenne | J5 (décision) |
| S-4 | Cookie de session sans préfixe `__Host-` | Basse | J5 |
| S-5 | Pas de changement de mot de passe en étant connecté (seulement par lien e-mail) | Basse | J5 |
| S-6 | HSTS sans `preload` | Basse | Après stabilisation du domaine |

Corrigés dans cette revue : contrat OpenAPI servi en production (désormais masqué en recette et en production), absence de CSP sur l'application, absence d'`npm audit` en CI.

## 2. Revue par chapitre

### V1 - Encodage et assainissement

| Contrôle | Statut | Mise en œuvre |
| --- | --- | --- |
| Requêtes SQL paramétrées | Conforme | SQLAlchemy 2 (expressions et paramètres liés), aucune concaténation SQL |
| Échappement HTML | Conforme | React échappe par défaut ; aucun `dangerouslySetInnerHTML` ; contenu riche des leçons en JSON TipTap rendu par composants |
| Gabarits serveur | Conforme | Jinja (e-mails, back-office) avec échappement automatique |

### V2 - Validation et logique métier

| Contrôle | Statut | Mise en œuvre |
| --- | --- | --- |
| Validation des entrées côté serveur | Conforme | Pydantic v2 (types, bornes, longueurs, énumérations) sur toutes les routes ; le front (zod) n'est qu'un confort |
| Limites anti-abus | Conforme | Limitation de débit : inscription, connexion, mot de passe oublié, renvoi de lien, confirmation du mot de passe, commentaires, avis, envois de fichiers, paiement, messages, vérification de certificat, recherche du Studio |
| Cohérence des transitions | Conforme | Statuts des cours (brouillon, revue, planifié, publié, archivé, corbeille) vérifiés côté serveur (409 sinon) |

### V3 - Sécurité du front web

| Contrôle | Statut | Mise en œuvre |
| --- | --- | --- |
| Content-Security-Policy | Conforme | Politique unique `security/csp.json` (§ 4), appliquée par Caddy et Nginx et par `vite preview` dans les tests de bout en bout ; aucun script en ligne |
| HSTS | Partiel | `max-age=31536000; includeSubDomains` ; `preload` différé (S-6) |
| Autres en-têtes | Conforme | `X-Content-Type-Options`, `X-Frame-Options: DENY` et `frame-ancestors 'none'`, `Referrer-Policy`, `Permissions-Policy` |
| Cookies | Partiel | `HttpOnly`, `Secure`, `SameSite=Lax` ; préfixe `__Host-` manquant (S-4) |
| Liens externes | Conforme | `rel="noopener noreferrer"` sur les liens sortants |

### V4 - API et services web

| Contrôle | Statut | Mise en œuvre |
| --- | --- | --- |
| Méthodes HTTP | Conforme | Routes typées par méthode ; le back-office refuse tout sauf GET/HEAD (405) |
| Erreurs normalisées | Conforme | RFC 9457 (`application/problem+json`), sans trace ni détail interne |
| Contrat et documentation | Conforme | `/api/v1/openapi.json` et `/api/v1/docs` servis en développement et en test seulement (corrigé) |

### V5 - Fichiers

| Contrôle | Statut | Mise en œuvre |
| --- | --- | --- |
| Type réel du fichier | Conforme | Signature (octets magiques) vérifiée, pas seulement l'extension ou le type annoncé |
| Taille et quotas | Conforme | Bornes par type de média, envoi direct vers R2 par URL signée à durée courte |
| Stockage hors racine web | Conforme | Objets privés sur R2, lecture par URL signée ; nettoyage des objets orphelins |

### V6 - Authentification

| Contrôle | Statut | Mise en œuvre |
| --- | --- | --- |
| Politique de mot de passe | Conforme | 12 caractères minimum, 128 maximum, liste de mots de passe courants, refus des mots de passe proches du nom ou de l'e-mail |
| Stockage | Conforme | Argon2id (paramètres par défaut d'argon2-cffi, conformes aux recommandations OWASP) |
| Anti-force brute | Conforme | 10 essais par minute et par IP, verrouillage du compte 15 min après 10 échecs |
| Anti-robots à l'inscription | Conforme | Friendly Captcha (sans cookie) : widget sur l'inscription, clé de site servie par `GET /auth/captcha`, jeton vérifié côté serveur en mode fermé, exigé en recette et en production (S-1 corrigé) |
| Réinitialisation | Conforme | Jeton à usage unique, aléatoire 256 bits, stocké haché, à durée limitée ; réponse identique que le compte existe ou non ; toutes les sessions révoquées |
| Énumération des comptes | Partiel | Mot de passe oublié neutre ; l'inscription répond 409 sur une adresse connue (S-3) |
| Second facteur | **À faire** | Aucun (S-2) ; ré-authentification déjà exigée pour les actions sensibles (`confirm-password`) |
| Changement de mot de passe | Partiel | Uniquement par lien e-mail (S-5) |

### V7 - Sessions

| Contrôle | Statut | Mise en œuvre |
| --- | --- | --- |
| Jetons | Conforme | Aléatoires 256 bits, stockés hachés (SHA-256), nouvelle session à chaque connexion |
| Expiration | Conforme | Inactivité 12 h (30 jours avec « rester connecté »), durée maximale 30 jours |
| Révocation | Conforme | Déconnexion, réinitialisation du mot de passe, suspension et anonymisation révoquent toutes les sessions ; pas encore de liste des sessions ni de déconnexion à distance dans le compte (amélioration possible, hors niveau 2) |

### V8 - Autorisations

| Contrôle | Statut | Mise en œuvre |
| --- | --- | --- |
| Contrôle côté serveur | Conforme | Dépendances FastAPI par rôle (apprenant, formateur, admin) et par propriété (un formateur ne voit que ses cours) ; tests d'accès croisés |
| Back-office | Conforme | Admins seulement, lecture seule (transaction `READ ONLY`), liste d'adresses IP au proxy, consultations journalisées |

### V9 et V11 - Jetons et cryptographie

| Contrôle | Statut | Mise en œuvre |
| --- | --- | --- |
| Aléa | Conforme | Module `secrets` partout |
| Clés dérivées | Conforme | HKDF depuis `LH_SECRET_KEY` (jeton CSRF lié à la session, secret du back-office) |
| Données chiffrées au repos | Conforme | Contenu de la file d'e-mails chiffré (`LH_OUTBOX_ENCRYPTION_KEY`) |

### V12 - Communications

| Contrôle | Statut | Mise en œuvre |
| --- | --- | --- |
| TLS | Conforme | TLS de bout en bout (Caddy ACME ou Nginx), base Neon en `sslmode=require`, API écoutant sur la boucle locale |

### V13 - Configuration

| Contrôle | Statut | Mise en œuvre |
| --- | --- | --- |
| Secrets | Conforme | Ansible Vault, jamais dans le dépôt (GitGuardian sur les PR) ; démarrage refusé en recette et en production sans clé secrète ni CAPTCHA |
| Mode debug | Conforme | Documentation interactive et contrat masqués hors développement |
| Dépendances | Conforme | `pip-audit` (dépendances figées), `npm audit` (toute vulnérabilité des dépendances livrées, HIGH et plus pour l'outillage), Trivy sur l'image (HIGH et CRITICAL), Dependabot |

### V14 - Protection des données

| Contrôle | Statut | Mise en œuvre |
| --- | --- | --- |
| Cache | Conforme | `Cache-Control: no-store` sur toutes les réponses de l'API |
| RGPD | Partiel | Export des données et suppression par anonymisation faits ; registre des traitements à rédiger (J5) |
| Journaux | Conforme | IP masquées dans le back-office ; aucun mot de passe ni jeton journalisé |

### V16 - Journalisation et erreurs

| Contrôle | Statut | Mise en œuvre |
| --- | --- | --- |
| Journal d'audit | Conforme | Actions d'administration et de modération, éditions par un admin, consultations du back-office |
| Supervision | **À faire** | OpenTelemetry, Sentry et alertes prévus au J5 |

## 3. Constats ouverts

**S-1 - Widget Friendly Captcha (corrigé).** L'API exige `captchaToken` à l'inscription dès que l'environnement est exposé. Le formulaire charge le SDK à la demande, avec la clé de site donnée par `GET /auth/captcha`. Il refuse l'envoi tant que le contrôle n'est pas terminé et relance le contrôle après chaque refus, car un jeton ne sert qu'une fois. La CSP autorise les cadres `*.frcapi.com`. À vérifier en recette avec la vraie clé : le widget ne peut pas être exercé hors ligne.

**S-2 - Second facteur.** Le niveau 2 attend une authentification multifacteur. Proposition : TOTP (application d'authentification) avec codes de secours, obligatoire pour les administrateurs, proposé aux formateurs et aux apprenants.

**S-3 - Énumération à l'inscription.** Le 409 « adresse déjà utilisée » confirme l'existence d'un compte. Atténué par la limitation de débit et le CAPTCHA. Option conforme : répondre toujours « vérifiez votre boîte » et envoyer au titulaire existant un e-mail « vous avez déjà un compte ». Coût : un parcours d'inscription moins direct. À décider.

**S-4 - Préfixe `__Host-`.** Renommer le cookie `__Host-lh_session` en production (sans `Domain`, `Path=/`, `Secure`) empêche un sous-domaine de l'écraser. Les sessions en cours seraient perdues une fois.

**S-5 - Changement de mot de passe connecté.** Ajouter `POST /me/password` (ancien et nouveau mot de passe, révocation des autres sessions, e-mail de notification).

**S-6 - HSTS `preload`.** À ajouter une fois le domaine de production stabilisé, en connaissance de cause : le retrait de la liste de préchargement prend des mois.

## 4. Politique CSP

Source unique : `security/csp.json`. `{media}` y devient l'origine du stockage des médias (schéma et hôte de `LH_S3_ENDPOINT`, URL signées en adressage par chemin).

| Directive | Valeur | Raison |
| --- | --- | --- |
| `script-src` | `'self'` | Aucun script en ligne : l'initialisation du thème est dans `public/theme-init.js` |
| `style-src` | `'self' 'unsafe-inline'` | Styles en ligne de Radix et des graphiques ; risque faible sans script en ligne |
| `img-src`, `media-src` | `'self' data: blob: {media}` | Images et médias signés, aperçus locaux avant envoi |
| `connect-src` | `'self' {media}` | API même origine, envoi direct vers R2 |
| `frame-src` | `https://www.youtube-nocookie.com https://*.frcapi.com` | Vidéos intégrées, widget Friendly Captcha |
| `object-src` | `'none'` | - |
| `frame-ancestors` | `'none'` | Anti-clickjacking |

Le back-office a sa propre politique, plus stricte (`backend/app/backoffice/__init__.py`).

Contrôles : `infra/ansible/tests/render.yml` vérifie la politique rendue pour Caddy et Nginx ; les tests de bout en bout (démo et API réelle) tournent sous la même politique (`LH_PREVIEW_CSP=1`), donc une violation casse les parcours testés.
