# Sauvegarde et restauration de la base (LFS-RM-009)

> **Statut** : procédure écrite et outillée. **Aucune restauration réelle n'est encore attestée** : le premier exercice complet, sur un VPS jetable, est un critère du jalon J5 (§ 6). Les objectifs RPO et RTO sont proposés, à valider avec le responsable du service.

## 1. Ce qui est sauvegardé, et où

| Environnement | Base | Sauvegarde | Restauration |
| --- | --- | --- | --- |
| Production (et répétition) | PostgreSQL 16 auto-hébergé | pgBackRest vers R2 (juridiction UE), chiffré AES-256 avant l'envoi : complète le dimanche, différentielle les autres jours à 2 h 30, archivage continu des journaux (WAL) | pgBackRest (§ 3 et 4) |
| Recette | Neon | Historique de Neon (restauration à un instant donné), selon la durée de rétention de l'offre | Console Neon (§ 5) |

- **Rétention** : 5 sauvegardes complètes, soit au moins 30 jours de restauration possible à la minute près.
- **RPO visé : 5 minutes.** `archive_timeout = 300` force l'envoi d'un journal au moins toutes les 5 minutes.
- **RTO visé : 2 heures** pour une perte d'hôte (§ 3), 4 heures pour une restauration à un instant donné avec reprise sélective des données (§ 4).
- **Hors de la base** : les fichiers (couvertures, vidéos, ressources) sont dans R2, qui a sa propre durabilité. Une restauration de la base à un instant passé peut référencer des fichiers effacés depuis par la collecte nocturne (`storage_garbage`). Les pages concernées affichent alors une image manquante, sans erreur.
- **Secrets nécessaires** : la clé de chiffrement `vault_pgbackrest_cipher_pass` et les accès R2 des sauvegardes, dans le coffre Ansible. **Sans la clé de chiffrement, les sauvegardes sont illisibles** : la conserver aussi hors du coffre (gestionnaire de mots de passe de l'équipe).

## 2. Contrôles courants

Sur l'hôte de la base, en tant que `postgres` :

```sh
pgbackrest --stanza=learnhub check    # archivage des journaux opérationnel
pgbackrest --stanza=learnhub info     # sauvegardes disponibles, plage de restauration
systemctl list-timers 'pgbackrest-*'  # prochaines sauvegardes
journalctl -u pgbackrest-diff -n 50   # dernière sauvegarde différentielle
```

Une sauvegarde échouée se voit aussi à l'absence de son signal de vie (`docs/operations/MONITORING.md`).

## 3. Perte de l'hôte de la base (ou du fournisseur)

La bascule de fournisseur (`docs/INFRA.md`, section 8) le prévoit, phase `recover` : elle restaure sur une nouvelle cible la dernière sauvegarde de R2, sans toucher à la source.

1. Créer la cible avec le workflow « Infra » (Terraform, couche calcul), chez le même fournisseur ou un autre.
2. Restaurer et redéployer la version en service :

   ```sh
   cd infra/ansible
   ansible-playbook -i inventories/production/hosts.<source>.yml -i inventories/production/hosts.<cible>.yml \
     playbooks/migrate.yml -e migrate_from=<source> -e migrate_to=<cible> -e migrate_phase=recover \
     -e app_version=<sha en service> -e app_front_archive=<archive du front de ce sha>
   ```

3. Basculer le DNS (workflow « Infra », racine edge), puis lancer la phase `finalize`.
4. Contrôler (§ 7) et noter la perte de données réelle (heure du dernier journal archivé).

## 4. Erreur logique : restaurer à un instant donné

Exemples : suppression massive par erreur, migration défectueuse. On ne restaure **jamais** directement sur la production : on restaure sur un hôte jetable, puis on choisit.

1. **Figer** : mettre le site en maintenance (`-e app_maintenance=true`, `infra/README.md`). Noter l'heure exacte de l'incident, en UTC, d'après le journal d'audit ou les journaux de l'API.
2. **Hôte jetable** : créer un hôte de base de répétition (inventaire `rehearsal`), avec PostgreSQL et pgBackRest installés par le rôle `postgres`, archivage **désactivé**, et un accès en lecture au dépôt de production.
3. **Restaurer** juste avant l'incident :

   ```sh
   sudo systemctl stop postgresql@16-main
   sudo -u postgres pgbackrest --stanza=learnhub --repo1-path=/pgbackrest/production/<fournisseur> \
     --delta --type=time --target="2026-12-13 14:05:00+00" --target-action=promote \
     --archive-mode=off restore
   sudo systemctl start postgresql@16-main
   ```

4. **Choisir** :
   - **Reprise sélective** (cas courant) : extraire les lignes perdues de l'hôte jetable (`COPY … TO`), les réinsérer en production, consigner l'opération dans le journal d'audit ;
   - **Retour arrière complet** (dernier recours : toute écriture depuis l'incident est perdue) : restaurer la production elle-même avec la même commande, puis refaire une sauvegarde complète (`pgbackrest --type=full backup`).
5. **Contrôler** (§ 7), sortir de la maintenance, détruire l'hôte jetable.

## 5. Recette (Neon)

Dans la console Neon, projet de la recette, ouvrir la branche principale, puis « Restore ». Choisir l'instant, juste avant l'incident, en restaurant d'abord vers une **nouvelle branche** pour vérifier. Ensuite :

- reprise sélective depuis cette branche ;
- ou restauration de la branche principale elle-même. Neon garde l'état précédent dans une branche de sauvegarde.

L'adresse de connexion de la branche principale ne change pas : pas de redéploiement.

## 6. Exercice de reprise (J5, puis chaque trimestre)

Objectif : prouver qu'une sauvegarde de production se restaure, et mesurer le RTO réel.

1. Phase `rehearse` de `migrate.yml` vers un hôte jetable (même commande qu'au § 3, `-e migrate_phase=rehearse`). Elle restaure la dernière sauvegarde, déploie la même version et compare le nombre de lignes de chaque table à la source.
2. Sur la cible, `GET /api/v1/health/ready`, puis les contrôles du § 7.
3. Restauration à un instant donné (§ 4, étape 3) sur la même cible, à H − 1 h, pour valider aussi le rejeu des journaux.
4. Détruire la cible (workflow « Infra »). Consigner le tableau ci-dessous.

| Date | Type | Sauvegarde (ID) | Point restauré | RTO mesuré | Écart de données | Anomalies | Validé par |
| --- | --- | --- | --- | --- | --- | --- | --- |
| _à faire (J5)_ | Répétition complète | | | | | | |

## 7. Contrôles après restauration

- `alembic current` : la révision attendue pour la version déployée ;
- nombre de lignes par table : comparé à la source, ou à un comptage récent (`table_counts.yml`) ;
- `GET /api/v1/health/ready` : `ok` (sinon, le worker n'est pas relancé) ;
- connexion d'un compte de test, ouverture d'une leçon, d'un certificat (`/verify/<code>`) et d'un rapport admin ;
- `pgbackrest --stanza=learnhub check` sur la nouvelle production, puis une sauvegarde complète.

Ne jamais déposer d'archive ni d'extrait contenant des données personnelles ou des clés dans le dépôt GitHub ou dans un ticket.
