# Sauvegarde et restauration PostgreSQL (LFS-RM-009)

> Guide de recette. **Aucune sauvegarde ni restauration réelle n'est attestée ici.**

## Prérequis

Environnement de test jetable, accès pgBackRest en lecture au compartiment R2 de l'environnement source, clé de chiffrement disponible dans un coffre autorisé, version PostgreSQL compatible. Définir les objectifs RPO et RTO avec le responsable de service avant le test.

## Sauvegarde

1. Vérifier l'état `pgbackrest --stanza=learnhub check` sur l'hôte DB autorisé.
2. Lister les sauvegardes via `pgbackrest --stanza=learnhub info`.
3. Déclencher une sauvegarde de recette selon le calendrier autorisé.
4. Consigner heure UTC de début et fin, ID de backup et état du WAL sans afficher les secrets.

## Restauration isolée

1. Provisionner un hôte jetable indépendant, non raccordé aux réseaux de production.
2. Arrêter PostgreSQL sur cet hôte de test uniquement ; préparer un répertoire de données vide.
3. Fournir l'accès R2 strictement nécessaire et restaurer la sauvegarde autorisée vers la cible isolée avec pgBackRest.
4. Redémarrer PostgreSQL de test et exécuter contrôles de schéma, intégrité, comptage métier et quelques appels API d'identité/catalogue.
5. Révoquer les accès temporaires et détruire la cible jetable après validation et conservation des preuves expurgées.

## Preuves

Backup ID, point de restauration, horodatage RTO mesuré, perte RPO mesurée, contrôles SQL, état API, anomalies, valideur.
Ne jamais déposer d'archives contenant des données personnelles ou clés dans le dépôt GitHub.
