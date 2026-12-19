# LFS-RM-006 - Pagination serveur du catalogue

En mode API réelle, le catalogue n'est plus téléchargé intégralement par le navigateur : chaque requête affiche au plus 20 cours, puis l'utilisateur sélectionne « Charger plus de cours ». Les filtres de recherche, catégorie, prix, niveau et tri sélectionné sont transmis à l'API ; les pages sont mises en cache par combinaison de paramètres.

La base utilise désormais une pagination **keyset** sur les clés réelles de tri (popularité, date, note et prix), avec l'identifiant UUID comme départage stable. Le curseur opaque contient la dernière clé, l'identifiant du dernier élément et l'empreinte des filtres. Un HMAC le signe avec `LH_SECRET_KEY` et refuse sa modification ou son réemploi après un changement de filtres.

### Limites explicites

- L'API J1 ne filtre qu'un niveau par requête : l'interface live n'autorise qu'un seul niveau à la fois, contrairement à la maquette. La sélection multiple est reportée à l'évolution API dédiée.
- Le tri « Les plus courts » n'existe pas encore côté API : il reste disponible en mode démo mais est masqué en live.
- Le résultat de recherche plein texte Postgres correspond principalement au titre, sous-titre et tags ; il n'est pas identique au filtre local de la maquette.
- La pagination keyset résiste à l'ajout d'un cours avant le dernier élément chargé, mais elle ne garantit pas une photographie transactionnelle immuable lorsque les attributs de tri changent entre deux requêtes.
- Au-delà d'environ 100 000 cours publiés, le tri de tous les cours correspondants à chaque page (voir CAT-05) demanderait des index propres à chaque tri.

### Critères

- CAT-01 : les cinq tris parcourent le catalogue sans doublons.
- CAT-02 : changer le filtre ou modifier un curseur entraîne 422.
- CAT-03 : un nouvel élément avant la position courante ne duplique pas les pages suivantes.
- CAT-04 : la version live utilise seulement la pagination serveur.
- CAT-05 : test 10 000 lignes et EXPLAIN ANALYZE : exécuté le 19 décembre 2026 (ci-dessous).

### CAT-05 : 10 000 cours publiés (19 décembre 2026)

Base PostgreSQL 16 locale : 10 008 cours publiés, 2 000 apprenants, 200 000 inscriptions. Mesures prises à travers l'API (un processus uvicorn), pages de 20 cours, puis plans relevés par `auto_explain` (`log_analyze`).

- **Exactitude** : le catalogue entier est parcouru (501 pages, 10 008 cours) **sans doublon ni oubli**. Les cinq tris, les filtres et la recherche ont été parcourus sur 20 à 50 pages chacun, sans doublon.
- **Constat corrigé** : les nombres de leçons et d'apprenants étaient obtenus en agrégeant les tables `lessons` et `enrollments` **entières** à chaque page. Le coût croissait avec le nombre d'inscriptions : environ 10 ms de plus par tranche de 200 000. La page est maintenant choisie d'abord, puis les compteurs sont calculés pour ses seuls cours, par les index `lessons(course_id)` et `enrollments(course_id, status)`. Un test vérifie qu'ils restent égaux à ceux de la fiche du cours.
- **Plan de la requête principale** : parcours par l'index `ix_courses_status_category` (statut publié, puis catégorie), jointure de l'auteur mise en cache (`Memoize`), puis tri partiel `top-N heapsort` en mémoire (moins de 100 ko), sans lecture disque (`shared hit` seulement).

| Requête (p50 / p95, 200 000 inscriptions) | Avant | Après |
| --- | --- | --- |
| Tri popularité, 50 pages | 29 / 33 ms | 18 / 22 ms |
| Tri date, 50 pages | 24 / 28 ms | 18 / 20 ms |
| Tri prix croissant, 50 pages | 27 / 29 ms | 18 / 19 ms |
| Catégorie « Cloud » | 19 / 22 ms | 8 / 9 ms |
| Recherche « python » | 21 / 24 ms | 11 / 13 ms |

Le coût restant des tris sans filtre est celui du tri des cours publiés correspondants. Il ne dépend plus des inscriptions et reste loin de l'objectif de 300 ms en lecture.
