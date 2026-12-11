# Runbook des emails transactionnels (LFS-RM-002 / RM-009)

> Procédure de recette, non exécutée sur Resend réel.

## Conditions préalables

- Domaine Resend vérifié et expéditeur autorisé ; SPF, DKIM et DMARC contrôlés.
- Identifiants récupérés depuis le coffre, jamais en clair dans le rapport.
- Environnement recette isolé, clé de chiffrement d'outbox conservée et sauvegardée selon la politique de secrets.
- Worker `python -m app.scripts.worker` (outbox et tâches planifiées) opérationnel et migrations à jour.

## Recette fonctionnelle

1. Inscrire un utilisateur test, puis relever l'identifiant non sensible de l'événement outbox.
2. Constater `pending` puis `sent` et la suppression du contenu chiffré après envoi.
3. Vérifier la réception, le clic du lien, et l'impossibilité de réutiliser le token.
4. Reproduire sur la réinitialisation du mot de passe.
5. Arrêter le worker avant un envoi, vérifier l'événement en base, le relancer et constater la reprise.
6. Simuler réponse 429/5xx et interruption du processus, contrôler tentatives et rejouabilité sans nouvelle clé d'idempotence.
7. Vérifier le traitement des événements expirés sans expédier de lien invalide.

## Confidentialité et observabilité

Ne jamais copier les URLs de reset, tokens, cookies, clés d'API ou emails intégraux dans un ticket.
Enregistrer seulement timestamp UTC, ID d'événement non secret, statut, code d'erreur, run, tests et décision.

## Points ouverts

- Alertes pour `pending` ancien, `failed`, délai de traitement.
- Rotation de la clé de chiffrement.
- Rejeu contrôlé des échecs définitifs et scénario d'invalidation de jetons concurrents.
