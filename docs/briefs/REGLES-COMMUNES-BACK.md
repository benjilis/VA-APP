# Règles communes aux agents du back-end (testeurs et développeurs)

1. **Contrats.** `docs/CONTRATS-API.md` s'applique à la lettre (dans ton worktree). Si un contrat manque ou te paraît faux : choix le plus simple, isolé dans ton périmètre, signalé dans DOUTES.
2. **Socle à réutiliser, jamais à réécrire** : `Auth/Droits.cs` (`Droits.Peut`, `Droits.PeutSaisirPour`, `UtilisateurCourant`), `Auth/AuthentificationPlanif.cs`, `Auth/TestAuthHandler.cs`, `Features/Commun/ControleurPlanif.cs` (`Utilisateur`, `Peut`, `Interdit`, `Conflit`, `Introuvable`, `Invalide`), JSON (camelCase, énumérations en texte du front), `Data/AppDbContext.cs` et les entités `Domain/*`.
3. **Fichiers réservés** (ne pas modifier sauf autorisation explicite du brief) : `Program.cs`, `Auth/*`, `Features/Commun/*`, `Domain/*`, `Data/AppDbContext.cs`, `Data/Configurations/*`, `Data/Migrations/*`, `appsettings*.json`, les tests de B0, `ApiFactory.cs`, `PostgresFixture.cs`, `ClientsTest.cs`, `docs/`, `TRACE.md`, `PROGRESS.md`, le front. Besoin d'un changement là : demande-le dans DOUTES.
4. **Organisation** : un dossier `Features/<Module>/` par ressource (contrôleur + DTO + règles). Les règles métier pures dans des classes statiques testables (`<Module>Regles.cs`), appelées par le contrôleur.
5. **Droits** : toujours via `Droits.Peut` / `Droits.PeutSaisirPour` (jamais de test de rôle en dur). Un membre ne voit pas les montants (§2.2).
6. **Tests** : testeur = tests d'abord, depuis le contrat, sans implémentation ; chaque test cite l'ID (`B1_C6_...`), en français ; tests d'intégration via `ApiFactory` + `PostgresFixture` (migrations appliquées : `new ApiFactory(cs, migrer: true)`) et clients `ClientAdmin()` / `ClientChef(id)` / `ClientMembre(id)`. Développeur = ne modifie jamais un test (s'il le juge faux : DOUTES avec fichier, ligne, raison, correctif).
7. **Données de test** : créées par les tests (via l'API ou `AppDbContext`), valeurs uniques (Guid, noms suffixés) pour l'isolation ; jamais de dépendance à un ordre d'exécution.
8. **Commandes** (depuis `<worktree>/backend/`) : `dotnet tool restore` (une fois), `dotnet build` (0 avertissement), `dotnet test`, `dotnet test --filter "FullyQualifiedName~<Classe>"`, `dotnet format ProjectManagement.slnx --verify-no-changes`.
9. **Environnement** : Docker Desktop doit tourner (Testcontainers). Ne pas arrêter le conteneur PostgreSQL de développement (`vicentapp-postgres-1`). Ne tuer que les processus lancés soi-même, par PID.
10. **Git** : travaille uniquement dans ton worktree, ne commite pas, ne change pas de branche.
11. **Limites** : 3 approches maximum pour un même problème ; deux échecs identiques de suite → `bloqué`.

## Rapport imposé
```
STATUT : terminé | partiel | bloqué
FAIT : par critère (ID → fichiers / tests).
FICHIERS : créés / modifiés.
COMMANDES LANCÉES : résultat brut tronqué aux lignes utiles (obligatoire).
DOUTES :
NON FAIT :
```
