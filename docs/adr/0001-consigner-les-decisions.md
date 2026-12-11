# 0001. Consigner les décisions d'architecture dans des ADR

- **Statut** : Accepté
- **Date** : 2026-12-08
- **Liens** : [`STACK.md`](../STACK.md), [`INFRA.md`](../INFRA.md)

## Contexte

Les choix de LearnHub se prennent au fil des discussions et se retrouvent éparpillés dans `STACK.md`, `INFRA.md` et les descriptions de pull request. Ces documents disent *quoi*, rarement *pourquoi*, ni ce qui a été écarté. Six mois plus tard, on risque de rouvrir une question déjà tranchée, ou de défaire un choix sans en voir les raisons.

## Décision

Nous consignons chaque décision d'architecture importante dans un ADR court, numéroté, dans `docs/adr/`, selon le modèle [`modele.md`](./modele.md) : contexte, décision, conséquences, options écartées, signaux de révision.

Est « importante » une décision coûteuse à défaire : choix d'un composant ou d'un fournisseur, forme des environnements, structure du code, sécurité, données.

`STACK.md` et `INFRA.md` restent les références de l'état courant et renvoient aux ADR pour les justifications.

## Conséquences

- Les raisons d'un choix restent lisibles par toute personne qui rejoint le projet.
- Un ADR accepté n'est pas réécrit : on en écrit un nouveau qui le remplace. L'historique des raisonnements est conservé.
- Un peu d'écriture en plus à chaque décision ; le modèle la limite à une page.

## Options écartées

- **Tout garder dans `STACK.md`** : le document grossit et mélange l'état courant avec l'historique des raisonnements.
- **Wiki externe** : se désynchronise du code ; les ADR dans le dépôt sont relus dans les mêmes pull requests que le code.
