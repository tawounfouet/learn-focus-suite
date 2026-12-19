# Studio - administration des contenus d'apprentissage

Statut : validé le 12 décembre 2026, décisions en section 11. Lot 1 livré le 12 décembre 2026. Inspiration : l'administration de WordPress et de ses extensions LMS (LearnDash, Tutor LMS), adaptée à LearnHub.

## 1. Objet

Donner aux formateurs et aux administrateurs un espace de travail complet pour **créer, organiser et faire vivre les formations**, avec les repères de WordPress : barre latérale, listes avec onglets de statut et actions groupées, éditeur avec panneau « Publier », médiathèque, commentaires à modérer, taxonomies, réglages.

Le Studio remplace et étend les pages actuelles `/instructor/*` et la partie « contenus » de `/admin/*`. Les écrans d'exploitation déjà en place (comptes, paiements, avis, journal d'audit, rapports) y sont intégrés tels quels.

Le back-office technique (`docs/BACKOFFICE.md`, SQLAdmin en lecture seule) reste un outil distinct, pour le diagnostic.

## 2. Constat

| Besoin « à la WordPress » | Aujourd'hui |
| --- | --- |
| Éditeur du contenu des leçons (blocs) | **Absent du front.** L'API accepte `content` (titre, paragraphe, liste, code, encadré) mais seul le contenu par défaut est créé. |
| Constructeur de quiz | **Absent du front.** L'API accepte `quiz`. |
| Programme du cours (modules, leçons) | Présent : ajout, ordre par boutons haut/bas, type, durée, vidéo, ressources. |
| Panneau « Publier » (statut, aperçu, planification) | Fait au lot 3 : brouillon, soumission, date souhaitée, planification, aperçu, corbeille. Révisions à venir. |
| Révisions et sauvegarde automatique | Absentes. |
| Médiathèque | Absente : les fichiers sont déposés depuis chaque champ et ne se retrouvent pas. |
| Taxonomies | Catégories figées dans le code (`CATEGORIES`) ; mots-clés libres, non gérés. |
| Apprenants et inscriptions | Liste et messages côté formateur. Ni inscription manuelle, ni retrait d'accès, ni remise à zéro de la progression. |
| Commentaires des leçons | L'auteur peut supprimer le sien. Ni modération, ni réponse mise en avant du formateur. |
| Annonces à tous les inscrits d'un cours | Absentes (messages un par un seulement). |
| Codes promo | Absents. |
| Modèle de certificat | Fixe. |
| Pages du site (mentions légales, CGV, FAQ) et réglages | Dans le code du front. |
| Un admin qui modifie le cours d'un formateur | Impossible : seul le propriétaire édite. |

## 3. Utilisateurs et droits

Un seul Studio, comme `wp-admin` : chaque rôle n'y voit que ce que ses droits permettent.

| Capacité | Formateur | Admin |
| --- | --- | --- |
| Créer et éditer ses cours, leçons, quiz | oui | oui |
| Éditer le cours d'un autre formateur | non | oui (journalisé) |
| Publier sans modération | non (soumet ; option « formateur de confiance » plus tard) | oui |
| Planifier une publication | après validation | oui |
| Mettre à la corbeille, restaurer | ses brouillons | tout |
| Médiathèque | ses fichiers | tous |
| Inscrire ou retirer un apprenant | sur ses cours (gratuit, ou accès offert) | tout |
| Annonces aux inscrits | ses cours | tout |
| Modérer les commentaires | ses cours | tout |
| Codes promo | non | oui |
| Taxonomies, pages, réglages, modèle de certificat | non | oui |
| Comptes, paiements, avis, journal, rapports | non | oui (écrans existants) |

Les droits sont vérifiés côté API ; le front masque seulement ce qui n'est pas permis. Pas de rôle « éditeur » en v1 ; il pourra s'ajouter plus tard (contenus de tous les cours, sans argent ni comptes) sans changer cette grille.

## 4. Organisation de l'interface

### 4.1 Coquille

- Adresse `/studio` ; `/instructor/*` et `/admin/*` redirigent vers les écrans équivalents.
- Barre latérale groupée : **Tableau de bord**, **Cours**, **Médiathèque**, **Apprenants**, **Commentaires**, **Annonces** ; pour l'admin en plus : **Modération**, **Codes promo**, **Catégories**, **Comptes**, **Paiements**, **Avis**, **Rapports**, **Journal**, **État du système**, **Réglages** (puis **Pages**, reporté).
- Barre supérieure : recherche globale (cours, leçon, apprenant, e-mail, code de certificat, identifiant Stripe), « + Nouveau » (cours, leçon, code promo), notifications, menu du compte.
- Sur mobile, la barre latérale devient un tiroir. Toutes les listes restent utilisables au clavier et au lecteur d'écran (mêmes exigences et mêmes tests d'accessibilité que le reste du front).

### 4.2 Listes « à la WordPress »

Modèle commun à Cours, Leçons, Médiathèque, Apprenants, Commentaires, Codes promo et Pages :

- onglets de statut avec compteurs (« Tous (42) · Publiés (30) · Brouillons (8) · En révision (2) · Planifiés (1) · Corbeille (1) ») ;
- recherche, filtres (catégorie, formateur, type, période), tri par colonne ;
- cases à cocher et **actions groupées** (mettre à la corbeille, restaurer, archiver, changer de catégorie, approuver, exporter en CSV) ;
- actions au survol de la ligne (Modifier, Aperçu, Dupliquer, Corbeille) ;
- « Options de l'écran » : colonnes visibles et nombre de lignes, mémorisés par utilisateur ;
- pagination par curseur (déjà utilisée par l'API).

**Livré au lot 2** (cours et leçons) :

- adresses : `/studio`, `/studio/courses`, `/studio/courses/new`, `/studio/courses/:id/edit`, `/studio/lessons`, `/studio/lessons/:id`, `/studio/students`, `/studio/analytics` ; pour l'admin `/studio/moderation`, `/studio/users`, `/studio/reviews`, `/studio/payments`, `/studio/reports`, `/studio/audit`. Les anciennes adresses redirigent en gardant les paramètres ;
- barre latérale en groupes (formateur : Studio, Suivi ; admin : Studio, Communauté, Ventes, Système) ;
- recherche globale dans la palette (Ctrl + K, ou le champ du bandeau) : cours et leçons du périmètre, apprenants du formateur ou tous les comptes pour l'admin, certificats par début de code et paiements par identifiant Stripe (`cs_`, `pi_`) pour l'admin ; « + Nouveau » (cours ; utilisateur pour l'admin) ;
- liste des cours : onglets de statut avec compteurs, recherche, filtres catégorie et formateur (admin), tri par titre, apprenants et date de modification, actions de ligne (Modifier, Voir ou Aperçu, Dupliquer, Demander une revue, Archiver ou Restaurer), actions groupées (archiver, restaurer en brouillon, changer de catégorie), motif du dernier refus visible sur la ligne ;
- liste des leçons : onglets par type, filtres cours et accès, action groupée sur l'accès (aperçu gratuit ou inscrits) ;
- options d'écran (colonnes, 10, 25, 50 ou 100 lignes) gardées dans le navigateur ; état des filtres dans l'adresse ;
- pagination par numéro de page (l'API renvoie le total et les compteurs), et non par curseur : les volumes d'un catalogue de formation le permettent ;
- l'admin modifie le cours d'un formateur dans les mêmes écrans ; le cours reste au formateur, et chaque modification (cours, leçon, archivage, action groupée) est inscrite au journal d'audit (`course.edit`, `course.archive`, `course.unarchive`).

**Livré au lot 3** (programme, planification, corbeille) :

- programme en glisser-déposer (dnd-kit) : modules entre eux, leçons dans un module et d'un module à l'autre (avec leur vidéo, leurs ressources et leur contenu) ; au clavier, Espace sur la poignée puis les flèches, avec des annonces en français ; boutons « Monter » et « Descendre » gardés, et « Déplacer vers… » pour changer une leçon de module. L'ordre est enregistré avec le cours ;
- planification : le formateur indique une date de publication souhaitée (5 minutes à un an à l'avance, heure du navigateur). La modération reste obligatoire : à la validation, un cours dont la date est future passe au statut **Planifié** (hors catalogue) et la tâche `publish_scheduled` (toutes les 5 minutes) le publie à l'heure et prévient le formateur. Un cours planifié se modifie comme un cours publié, sa date peut changer ; « Publier maintenant » ou « Annuler la planification » (retour en brouillon, à resoumettre). L'admin peut aussi le dépublier ;
- corbeille : un brouillon ou un cours archivé (un cours publié s'archive d'abord). Lecture seule tant qu'il n'est pas restauré ; onglet Corbeille de la liste, actions de ligne et groupées (mettre à la corbeille, restaurer, supprimer définitivement). Après 30 jours, la tâche de nuit supprime un cours qui n'a jamais eu d'inscrit, de paiement ni de certificat (fichiers confiés à la collecte), et archive les autres. Suppression définitive immédiate possible aux mêmes conditions ;
- aperçu : le bouton « Aperçu » de l'éditeur ouvre la fiche du cours dans un nouvel onglet (visible par le formateur et les admins, bandeau « non publié »). Le lien d'aperçu signé à partager reste à faire ;
- journal d'audit : `course.schedule`, `course.unschedule`, `course.publish` (acteur vide pour la tâche de fond), `course.trash`, `course.restore`, `course.delete`.

### 4.3 Écran d'édition d'un cours

- **Colonne principale** : titre, sous-titre, description, objectifs, puis le **programme** (modules et leçons) en glisser-déposer, avec une alternative au clavier (déplacer avec les flèches, ou boutons « Monter » et « Descendre »).
- **Panneau latéral** (repliable) :
  - **Publier** : statut, visibilité, « Aperçu », « Enregistrer le brouillon », « Soumettre » ou « Publier », planification, « Mettre à la corbeille », révisions (« 12 révisions · Parcourir ») ;
  - **Prix** : gratuit ou payant (TTC) ;
  - **Catégorie** et **Mots-clés** (saisie avec suggestions) ;
  - **Image de couverture** : choisie dans la médiathèque ou déposée ;
  - **Certificat** : activé ou non, seuil de complétion.
- Sauvegarde automatique du brouillon toutes les 30 secondes et à la sortie du champ ; avertissement si l'on quitte la page avec des modifications non enregistrées.

### 4.4 Éditeur de leçon

Une leçon s'ouvre dans son propre écran (`/studio/lessons/:lessonId`), avec le fil d'Ariane du cours et les boutons « Leçon précédente » et « Leçon suivante » (qui enregistrent d'abord).

- **Éditeur de blocs** : insertion depuis la barre d'outils (motif ARIA « toolbar » : un arrêt de tabulation, puis les flèches), annulation et rétablissement. La commande « / » et le glisser-déposer des blocs restent à faire. Blocs :
  - existants : titre (niveaux 2 et 3), paragraphe, liste (à puces ou numérotée), code (avec langage), encadré (info, astuce, attention) ;
  - nouveaux : image (déposée depuis l'éditeur en attendant la médiathèque ; texte alternatif **obligatoire**), citation, tableau simple, séparateur, vidéo YouTube (chargée au clic chez l'apprenant). Le bloc « fichier » est abandonné : les ressources ont déjà leur onglet.
  - Mise en forme dans le texte : gras, italique, code, lien. Le texte est stocké en balisage restreint (`**gras**`, `*italique*`, `` `code` ``, `[lien](https://…)`), validé côté API (liens https et mailto seulement) et affiché en éléments React ; jamais de HTML stocké.
- **Panneau latéral** : type, durée, accès (aperçu gratuit ou inscrits), vidéo, ressources, résumé.
- **Quiz** (leçons de type quiz) : questions à choix unique, 2 à 6 réponses, bonne réponse, explication, ordre par boutons « Monter » et « Descendre » ; seuil de réussite fixe (70 %) ; introduction facultative au-dessus des questions ; aperçu tel que l'apprenant le verra.
- **Aperçu** : la leçon rendue par le lecteur réel (`LessonPlayer`), dans un nouvel onglet, avec le bandeau « Aperçu - non publié ».

### 4.5 Médiathèque

- Vue en grille ou en liste ; filtres par type (image, PDF, ZIP, vidéo), par propriétaire (admin) et par date ; recherche par nom.
- Dépôt par glisser-déposer, plusieurs fichiers à la fois, avec progression (même mécanique que les dépôts actuels).
- Fiche d'un fichier : aperçu, nom, texte alternatif (images), taille, dimensions, date, **« Utilisé dans »** (cours, leçons, ressources, profils).
- Suppression autorisée seulement si le fichier n'est utilisé nulle part ; l'effacement passe par le nettoyage déjà en place (`storage_garbage`).
- La même médiathèque s'ouvre en fenêtre depuis l'éditeur (couverture, bloc image, ressource, vidéo).

### 4.6 Apprenants

- Liste par cours ou tous cours confondus : apprenant, cours, inscrit le, progression, dernière activité, terminé, certificat, mode d'accès (payé, gratuit, offert).
- Fiche d'un apprenant dans un cours : progression leçon par leçon, résultats aux quiz, temps passé, commentaires.
- Actions :
  - **Inscrire** un apprenant existant (gratuit) ou lui **offrir l'accès** (payant, sans paiement, noté « offert ») ;
  - **Retirer l'accès** (motif obligatoire ; pour un cours payé, renvoi vers le remboursement) ;
  - **Remettre la progression à zéro** (confirmation, certificat révoqué) ;
  - **Envoyer un message** (existant).
- Export CSV de la liste filtrée (formateur : ses cours seulement).

### 4.7 Commentaires

- File comme dans WordPress : « Tous · En attente · Approuvés · Masqués », par cours et par leçon.
- Actions : approuver, masquer (motif), supprimer, répondre en tant que formateur (réponse mise en avant dans la discussion).
- Réglage par cours : commentaires publiés directement, ou après approbation ; commentaires fermés.
- Notification au formateur pour chaque nouveau commentaire (préférence existante).

### 4.8 Annonces

- Message à tous les inscrits d'un cours (ou à un groupe filtré : non terminés, inactifs depuis 14 jours) : notification dans l'application, et e-mail selon les préférences de chacun.
- Brouillon, envoi immédiat ou planifié ; historique avec le nombre de destinataires.
- Limites : 3 annonces par cours et par semaine ; texte au même éditeur de blocs, réduit (paragraphe, liste, lien).

### 4.9 Administration (admin)

- **Codes promo** : pourcentage ou montant, cours concernés ou tous, dates, nombre d'utilisations, code unique ou série. Appliqués par Stripe Checkout (coupons et codes promotionnels Stripe), le prix restant saisi TTC.
- **Catégories** : création, renommage, ordre, icône, description ; fusion de deux catégories ; une catégorie utilisée ne se supprime pas.
- **Mots-clés** : liste avec nombre de cours, renommage, fusion, suppression.
- **Pages** (reporté après la v1) : mentions légales, CGV, confidentialité, FAQ, à propos ; même éditeur de blocs ; brouillon, publication, révisions ; adresse `/p/:slug`. En v1, ces textes restent dans le code du front, relus comme le reste.
- **Modèle de certificat** : logo, couleur, signataire (nom, fonction, signature en image), mentions ; aperçu PDF.
- **Réglages** : nom du site, logo, couleurs principales, e-mail de contact, durée de la corbeille, seuil de certificat par défaut. La modération des cours reste obligatoire en v1 (pas de réglage pour la couper).
- **Fiche utilisateur complète** (depuis Comptes ou la recherche globale) : inscriptions, paiements, certificats, avis, commentaires, sessions actives (avec « Révoquer »), e-mails récents et leur état.
- **État du système** : e-mails en erreur, tâches de fond en échec, dépôts abandonnés, fichiers à effacer, sessions de paiement en attente, avec compteurs. Actions, chacune confirmée et journalisée (`system.<action>`) :

  | Action | Effet | Garde-fous |
  | --- | --- | --- |
  | Relancer l'envoi | Remet un e-mail `failed` ou `dead` en file, à envoyer tout de suite | Refusé si son contenu a expiré (`expires_at`) |
  | Remettre en file | Relance une tâche de fond en échec | Tâches `failed` seulement |
  | Effacer maintenant | Lance le nettoyage du stockage pour les fichiers choisis | Délai de grâce de 24 h et fichiers encore utilisés respectés |
  | Révoquer la session | Révoque une session active (support, compte compromis) | Pas sur la session courante de l'admin |

## 5. Règles transverses

- **Révisions** : une révision à chaque enregistrement manuel, à la publication et toutes les 10 minutes de sauvegarde automatique ; 50 révisions conservées par cours ou par page. Comparaison côte à côte, restauration (qui crée une nouvelle révision).
- **Édition simultanée** : verrou souple comme dans WordPress. Si quelqu'un d'autre a ouvert l'écran depuis moins de 2 minutes : « Camille modifie ce cours » avec « Prendre la main ». À l'enregistrement, un conflit de version (`409`) propose de recharger ou d'écraser.
- **Planification** : date et heure de publication (fuseau de l'auteur) ; la tâche de fond publie à l'heure, notifie le formateur et les abonnés du catalogue.
- **Corbeille** : un cours ou une page à la corbeille disparaît du catalogue, se restaure pendant 30 jours, puis est supprimé définitivement s'il n'a jamais eu d'inscrit ; sinon il reste archivé (paiements et certificats conservés).
- **Cours publiés** : en v1, édition directe avec révisions, comme aujourd'hui (les modifications structurantes passent par la demande de révision existante). La « version de travail », où les apprenants gardent la version publiée tant que la nouvelle n'est pas validée, viendra après la v1.
- **Journal d'audit** : publication, planification, corbeille, restauration, édition d'un cours d'autrui par un admin, inscription manuelle, retrait d'accès, remise à zéro, modération de commentaire, annonce, code promo, modification des réglages.
- **Accessibilité** : glisser-déposer toujours doublé d'une commande au clavier ; éditeur de blocs utilisable au clavier et annoncé au lecteur d'écran ; texte alternatif obligatoire pour les images.

## 6. Modèle de données (ajouts)

| Table ou colonne | Rôle |
| --- | --- |
| `categories` (`id`, `slug`, `name`, `description`, `icon`, `position`) | Remplace la liste `CATEGORIES` ; `courses.category` devient une clé étrangère (migration des valeurs existantes) |
| `tags` et `course_tags` | Mots-clés gérés, à la place du tableau `courses.tags` |
| `courses.scheduled_at`, `courses.trashed_at`, `courses.comments_mode` | Planification, corbeille, mode des commentaires |
| `users.trusted_instructor` (plus tard) | Publication sans modération pour les formateurs de confiance |
| `course_revisions`, `page_revisions` (`id`, cible, auteur, `snapshot` JSON, `reason`, `created_at`) | Révisions et restauration |
| `edit_locks` (cible, utilisateur, `heartbeat_at`) | Verrou souple d'édition |
| `media_uploads.alt_text`, `media_uploads.width`, `media_uploads.height`, `media_uploads.deleted_at` | Médiathèque |
| `enrollments.access_mode` (`paid`, `free`, `gifted`), `enrollments.granted_by` | Inscriptions manuelles et accès offerts |
| `comments.hidden_at`, `comments.hidden_by`, `comments.hidden_reason`, `comments.approved_at`, `comments.is_instructor_reply` | Modération des commentaires |
| `announcements` et `announcement_deliveries` | Annonces et leur envoi |
| `coupons` (`code`, type, valeur, cours, dates, limite, `stripe_promotion_code_id`) et `payments.coupon_id`, `payments.discount_cents` | Codes promo |
| `pages` (`slug`, `title`, `content`, `status`, `published_at`) | Pages du site (reporté) |
| `site_settings` (clé, valeur JSON) | Réglages, modèle de certificat |
| `lessons.content` : nouveaux types de blocs (`image`, `quote`, `table`, `divider`, `embed`, `file`) et balisage dans le texte | Éditeur de blocs |

## 7. API (ajouts principaux)

Sous `/api/v1/studio/*`, protégés par les droits de la section 3.

- **Cours** : liste avec compteurs par statut, actions groupées (`POST /studio/courses/bulk`), planification, corbeille et restauration, révisions (liste, comparaison, restauration), verrou (`PUT /studio/locks/{type}/{id}`), aperçu signé (`GET /studio/courses/{id}/preview`).
- **Leçons** : lecture et écriture d'une leçon seule (`GET`/`PUT /studio/lessons/{id}`), avec contenu et quiz, sans renvoyer tout le cours ; ordre du programme (`PUT /studio/courses/{id}/outline`).
- **Médiathèque** : liste filtrée, fiche avec « Utilisé dans », modification (nom, texte alternatif), suppression si inutilisé.
- **Apprenants** : liste filtrée et export, inscription manuelle et accès offert, retrait d'accès, remise à zéro.
- **Commentaires** : file de modération, actions, réponse du formateur.
- **Annonces**, **codes promo**, **catégories**, **mots-clés**, **réglages** : listes et écritures classiques.
- **Fiche utilisateur** (`GET /studio/users/{id}/overview`), **état du système** (`GET /studio/system`) et ses actions (`POST /studio/system/{action}`), **recherche globale** (`GET /studio/search?q=`).
- Plus tard : **pages** (`GET /pages/{slug}` sans connexion).

L'actuel `PUT /instructor/courses/{id}` reste disponible pendant la transition, puis est retiré.

## 8. Choix techniques

- **Éditeur de blocs** : TipTap 3 (cœur sous licence MIT, sur ProseMirror), configuré avec nos seuls types de blocs et de mise en forme, et converti vers notre format JSON à l'enregistrement (`src/lib/content/tiptap.ts`, aller-retour testé sur tous les types). Essai du 12 décembre 2026 : saisie et raccourcis au clavier, structure annoncée au lecteur d'écran (zone de texte, titres, listes, gras), aucune violation axe ; environ 150 Ko compressés, chargés seulement dans l'éditeur. Tab quitte l'éditeur (pas de liste imbriquée, pas de Tab dans les tableaux) : aucun piège au clavier.
- **Glisser-déposer** : dnd-kit, qui prend en charge le clavier et les annonces au lecteur d'écran.
- **Listes** : tableau HTML natif et petites briques maison (`src/pages/studio/list/`) pour les onglets, la sélection, le tri, les options d'écran et la pagination ; TanStack Table n'a pas été nécessaire au lot 2 (tri et pagination faits par l'API).
- **Nettoyage du texte riche** : liste blanche côté API (`nh3`), jamais de HTML libre stocké.
- **Codes promo** : objets Stripe `Coupon` et `PromotionCode`, créés par l'API ; `allow_promotion_codes` ou réduction appliquée à la session Checkout.

## 9. Découpage et estimation

| Lot | Contenu | Estimation | Quand |
| --- | --- | --- | --- |
| 1. Éditeur de leçon | Essai TipTap, écran de leçon, éditeur de blocs (blocs existants et nouveaux), constructeur de quiz, aperçu, API leçon seule, sauvegarde automatique | 6 jours | **livré** |
| 2. Coquille du Studio et listes | Barre latérale, recherche globale, listes à onglets et actions groupées (cours, leçons), options de l'écran, redirections depuis `/instructor` et `/admin`, édition d'un cours par un admin | 4 jours | **livré** |
| 3. Programme et panneau Publier | Glisser-déposer des modules et leçons, planification, corbeille, aperçu du cours | 3 jours | **livré** |
| - | **Recette du J4** (comptes à fournir), avec le socle du back-office SQLAdmin (`docs/BACKOFFICE.md`) | - | après le lot 3 |
| 4. Médiathèque | Liste, fiche, « Utilisé dans », fenêtre de sélection depuis l'éditeur, suppression contrôlée | 3 jours | v1 |
| 5. Révisions et verrou | Révisions des cours, comparaison, restauration, verrou souple, conflits de version | 3 jours | v1 |
| 6. Apprenants et fiche utilisateur | Liste et fiche de progression, inscription manuelle, accès offert, retrait, remise à zéro, export ; fiche utilisateur complète | 4 jours | v1 |
| 7. Commentaires et annonces | File de modération, réponse du formateur, modes par cours ; annonces et leur envoi | 4 jours | v1 |
| 8. État du système | Écran, compteurs et les quatre actions de la section 4.9 | 2 jours | v1 |
| 9. Taxonomies | Catégories en table (migration), mots-clés gérés, fusion | 2 jours | selon les besoins |
| 10. Codes promo | Modèle, Stripe, application au paiement, rapports (admin seulement) | 3 jours | selon les besoins |
| 11. Réglages et certificat | Réglages du site, modèle de certificat | 2 jours | selon les besoins |
| Plus tard | Pages du site, version de travail des cours publiés, formateurs de confiance, rôle « éditeur » | - | après la v1 |

Total des lots 1 à 11 : environ **36 jours** de développement, tests compris (unitaires, API, e2e démo et réel, accessibilité). Chaque lot est livrable seul ; les lots 1 à 3 donnent déjà un Studio utilisable pour produire de vrais cours. Après la recette, l'ordre des lots 4 à 11 suit les besoins constatés sur les premiers cours.

## 10. Critères d'acceptation communs

1. Chaque écran fonctionne en mode démo (maquette) et en mode réel, avec les mêmes tests e2e quand c'est possible.
2. Aucun droit n'est accordé par le seul front : chaque action refusée par l'API renvoie 403 et ne change rien.
3. Les actions de la section 5 sont au journal d'audit.
4. Les tests d'accessibilité automatiques passent sur tous les écrans du Studio ; le glisser-déposer et l'éditeur de blocs sont utilisables au clavier.
5. Un contenu enregistré dans l'éditeur s'affiche à l'identique dans le lecteur de leçon (test d'aller-retour sur tous les types de blocs).
6. Aucune régression des parcours apprenant, formateur et admin existants (suites e2e actuelles vertes).

## 11. Décisions

Prises le 12 décembre 2026.

| Sujet | Décision | Raison |
| --- | --- | --- |
| Modération des cours | Obligatoire pour tous en v1 ; option « formateur de confiance » après la v1 | Qualité et responsabilité au lancement ; l'option coûte peu à ajouter |
| Rôle « éditeur » | Pas en v1 | Admin et formateur suffisent ; la grille de droits permet de l'ajouter |
| Pages légales (CGV, mentions, confidentialité) | Dans le code du front en v1 ; lot « Pages » après la v1 | Textes rarement modifiés, à relire avant publication |
| Codes promo | Admin seulement | Évite des prix incohérents ; ouverture aux formateurs possible ensuite |
| Cours publiés | Édition directe avec révisions ; version de travail après la v1 | La version de travail est la partie la plus complexe ; les révisions permettent déjà de revenir en arrière |
| Éditeur de blocs | TipTap, configuré à notre format, après un essai d'accessibilité | Contrôle du schéma et de l'accessibilité ; repli prévu |
| Actions de support (relancer un e-mail, une tâche, révoquer une session) | Dans le Studio (État du système, fiche utilisateur), pas dans le back-office SQLAdmin | Mêmes droits, même journal, même interface que le reste de l'admin |
| Ordre | Lots 1 à 3, puis recette du J4, puis le reste selon les besoins | Produire de vrais cours vite, valider paiements et stockage en conditions réelles sans attendre |
