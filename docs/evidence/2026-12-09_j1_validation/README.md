# Registre de qualification du jalon J1

> État : **NON QUALIFIÉ / NO-GO production** au 9 décembre 2026.

## Baseline de l'audit

SHA audité : `d357fb1663d4bc32687bb9144a6c689f7662b826`.
Les résultats suivants sont historiques, non des preuves de déploiement : 64 tests backend, 75 frontend, 88 E2E démo et 6 E2E réels selon la CI auditée.

## Chantiers correctifs

- [ ] LFS-RM-001 : CAPTCHA, PR #8
- [ ] LFS-RM-002 : outbox, PR #11
- [ ] LFS-RM-003 : ports, PR #7
- [ ] LFS-RM-004 : releases, PR #9
- [ ] LFS-RM-005 : rate limiting PostgreSQL, PR #23 (empilée sur PR #11), issue #17
- [ ] LFS-RM-006 : pagination keyset, PR #24, issue #18
- [ ] LFS-RM-007 : RGPD et admin, PR #10
- [ ] LFS-RM-008 : supply chain/build, PR #12 (empilée sur PR #9)
- [ ] LFS-RM-009 : recette infra, issue #21

Une PR créée ne coche pas le critère tant que les tests et preuves de son DoD sont absents.

## Scénarios de sortie OPS-01..06

| ID | Preuve | État |
| --- | --- | --- |
| OPS-01 | Inventaire réel, déploiement et SHA conforme | Non exécuté |
| OPS-02 | Resend réel et lien consommé | Non exécuté |
| OPS-03 | Backup pgBackRest et restauration indépendante | Non exécuté |
| OPS-04 | Rollback applicatif sur erreur volontaire | Non exécuté |
| OPS-05 | Alertes déclenchées et reçues | Non exécuté |
| OPS-06 | Faux succès empêché si inventaire vide | Code proposé, test dynamique à faire |

## Fiche de preuve (à dupliquer)

Date UTC : ...
Environnement : ...
SHA/artefact : ...
Scénario : ...
Préconditions : ...
Commande/méthode : ...
Résultat attendu : ...
Résultat observé : ...
Run : ...
Écart/Risques : ...
Validateur : ...
Décision : ...

## Dépendances d'intégration

```text
feat/backend-socle (PR #2)
  |- RM-001 : PR #8
  |- RM-002 : PR #11
  |    '- RM-005 : PR #23 (migration Alembic 0004)
  |- RM-003 : PR #7
  |- RM-004 : PR #9
  |    '- RM-008 : PR #12 (workflow CI/déploiement)
  |- RM-006 : PR #24
  |- RM-007 : PR #10
  '- RM-009 : PR #22 (runbooks, sans infrastructure)
```

**Important :** ne pas fusionner les branches empilées hors ordre, et réévaluer les migrations et workflows à chaque rebase. Les tests CI de PR isolées ne qualifient pas encore l'assemblage global. Les PR sont ouvertes en brouillon et les accès de recette ne sont pas provisionnés.
