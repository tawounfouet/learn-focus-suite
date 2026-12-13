# Politique de rétention des données - état de cadrage (LFS-RM-007)

> **Statut : À valider** avec le responsable de traitement et le conseil juridique. Aucune durée légale n'est décrétée dans cette fiche. Durées proposées par traitement et écarts restants : `docs/operations/GDPR_REGISTER.md`.

## Inventaire J1

| Catégorie | Où | Finalité technique | Évolution proposée |
| --- | --- | --- | --- |
| Profil (email, nom, préférences) | `users` | Compte, communications | Suppression par anonymisation sur demande, vérifier données liées |
| Sessions, IP, user-agent | `sessions` | Authentification et sécurité | Export exhaustif dans `GET /me/export` ; purge nocturne 30 jours après expiration ou révocation (durée proposée) |
| Empreintes de jetons | `email_tokens` | Vérification et réinitialisation | Purge nocturne 7 jours après usage ou expiration (durée proposée) |
| Journaux applicatifs | Hébergement | Diagnostic / sécurité | Masquage des jetons et secrets, rétention fournisseur à auditer |

## Décisions ouvertes

1. Faire valider les durées de conservation, droits et base de traitement par catégorie.
2. Concevoir une purge mesurée et testée avant de la rendre automatique.
3. Enrichir l'export lors de l'arrivée des inscriptions, achats, avis, certificats et autres données des jalons J2-J5.
4. Ne jamais déposer d'export utilisateur dans des logs ou dans un artefact CI public.

## Validation

- PRIV-01 : plus de 100 sessions exportées sans troncature.
- ADMIN-01 : deux suppressions d'administrateurs concurrentes laissent un administrateur actif.
- PRIV-02 : purge des sessions et des liens d'e-mail en place (test `test_nightly_cleanup_purges_expired_sessions_and_email_links`) ; durées et autres purges **non validées**, en attente des arbitrages.
