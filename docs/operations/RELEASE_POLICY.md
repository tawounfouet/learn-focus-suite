# Politique de release LearnHub (LFS-RM-009)

> Statut : proposition de processus. Une recette réelle reste à exécuter.

## Admission

1. Vérifier que le SHA exact de la release est un ancêtre de `main` et dispose d'une CI réussie.
2. En production, obtenir l'approbation de l'environnement GitHub et consigner le valideur.
3. Vérifier les rapports de sécurité du build Python, Node et image.
4. Promouvoir une image immuable GHCR et un artefact frontend de mode `VITE_API=http`.
5. Refuser explicitement un inventaire non provisionné ; ne jamais confondre build et déploiement.
6. Après déploiement, consulter `/api/v1/health` et `/version.json`; vérifier le `commit_sha` et le `build_mode` attendus.
7. Si la vérification échoue, appliquer le rollback applicatif et vérifier la précédente version. Ne jamais annuler automatiquement une migration destructive.

## Trace obligatoire

Date UTC | environnement | demandeur | valideur | SHA | CI Run | image GHCR | version frontend | résultat des tests santé | rollback testé | décision.

LFS-RM-004 propose la partie automatique. La vérification du processus réel nécessite des hôtes et un déploiement de recette.
