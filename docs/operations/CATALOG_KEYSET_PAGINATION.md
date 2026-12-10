# LFS-RM-006 - Pagination serveur du catalogue

En mode API réelle, le catalogue n'est plus téléchargé intégralement par le navigateur : chaque requête affiche au plus 20 cours, puis l'utilisateur sélectionne « Charger plus de cours ». Les filtres de recherche, catégorie, prix, niveau et tri sélectionné sont transmis à l'API ; les pages sont mises en cache par combinaison de paramètres.

La base utilise désormais une pagination **keyset** sur les clés réelles de tri (popularité, date, note et prix), avec l'identifiant UUID comme départage stable. Le curseur opaque contient la dernière clé, l'identifiant du dernier élément et l'empreinte des filtres. Un HMAC le signe avec `LH_SECRET_KEY` et refuse sa modification ou son réemploi après un changement de filtres.

### Limites explicites

- L'API J1 ne filtre qu'un niveau par requête : l'interface live n'autorise qu'un seul niveau à la fois, contrairement à la maquette. La sélection multiple est reportée à l'évolution API dédiée.
- Le tri « Les plus courts » n'existe pas encore côté API : il reste disponible en mode démo mais est masqué en live.
- Le résultat de recherche plein texte Postgres correspond principalement au titre, sous-titre et tags ; il n'est pas identique au filtre local de la maquette.
- La pagination keyset résiste à l'ajout d'un cours avant le dernier élément chargé, mais elle ne garantit pas une photographie transactionnelle immuable lorsque les attributs de tri changent entre deux requêtes.
- Un test de performance avec un catalogue significatif (par exemple 10 000 cours) et un plan EXPLAIN est encore nécessaire. Les index actuels doivent être confrontés aux nouveaux tris.

### Critères

- CAT-01 : les cinq tris parcourent le catalogue sans doublons.
- CAT-02 : changer le filtre ou modifier un curseur entraîne 422.
- CAT-03 : un nouvel élément avant la position courante ne duplique pas les pages suivantes.
- CAT-04 : la version live utilise seulement la pagination serveur.
- CAT-05 : test 10 000 lignes et EXPLAIN ANALYZE **à exécuter** avant production.
