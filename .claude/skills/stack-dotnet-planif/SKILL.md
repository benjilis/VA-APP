---
name: stack-dotnet-planif
description: Stack, commandes, structure et conventions du back Planif (.NET 10, EF Core, PostgreSQL) ; à charger avant de coder ou tester dans backend/.
---

# Stack back Planif (.NET 10 + PostgreSQL)

## Versions (vérifiées)
- .NET SDK 10.0.400, cible `net10.0`. EF Core 10.0.x (Design 10.0.15), `dotnet-ef` 10.0.15 (outil local).
- `Npgsql.EntityFrameworkCore.PostgreSQL` 10.0.4, `EFCore.NamingConventions` 10.0.1.
- Tests : xUnit 2.9.3, `Microsoft.AspNetCore.Mvc.Testing` 10.0.x, `Testcontainers.PostgreSql` 4.17.0 (image `postgres:17-alpine`).
- Aucune référence à SQLite (paquet, code, fichier `.db`).

## Commandes (depuis `backend/`, chemins entre guillemets : le dépôt contient un espace)
```bash
dotnet tool restore                      # une fois ; puis : dotnet ef --version  -> 10.0.15
dotnet build                             # doit rester à 0 avertissement
dotnet test                              # tous les tests (unitaires + intégration, Docker requis)
dotnet test tests/ProjectManagement.Api.Tests                    # unitaires seulement
dotnet test tests/ProjectManagement.Api.IntegrationTests         # intégration seulement
dotnet test --filter "FullyQualifiedName~HealthSmokeTests"       # un test / une classe
dotnet format ProjectManagement.slnx --verify-no-changes         # contrôle ; sans l'option : corrige
dotnet ef migrations add <Nom> --project src/ProjectManagement.Api --output-dir Data/Migrations
dotnet ef database update --project src/ProjectManagement.Api    # utilise ConnectionStrings:Default (Development si ASPNETCORE_ENVIRONMENT=Development)
dotnet run --project src/ProjectManagement.Api                   # http://localhost:5160 (profil http) ; GET /api/health
```
Pour `dotnet ef` et `dotnet run` avec la base locale : `ASPNETCORE_ENVIRONMENT=Development` (charge `appsettings.Development.json`).
Surcharge de la connexion : variable `ConnectionStrings__Default`.

## Base locale (depuis la racine du dépôt)
```bash
docker compose -f docker-compose.dev.yml --env-file .env.exemple up -d      # démarrer (ou --env-file .env)
docker compose -f docker-compose.dev.yml --env-file .env.exemple ps         # état : attendre "healthy"
docker compose -f docker-compose.dev.yml --env-file .env.exemple exec postgres psql -U planif -d planif -c "select version();"
docker compose -f docker-compose.dev.yml --env-file .env.exemple stop       # arrêter (garde les données)
docker compose -f docker-compose.dev.yml --env-file .env.exemple down -v    # RÉINITIALISER : supprime le volume planif-pgdata
```
Port hôte 5433, base/utilisateur `planif`, mot de passe de dev `planif_dev` (factice). `.env` est ignoré par git ; `.env.exemple` est versionné.

## Structure imposée (docs/PLAN-BACK-END.md §2)
```
docker-compose.yml          (prod : postgres + api + front)
docker-compose.dev.yml      (dev : postgres seul, l'API et le front tournent en local)
.env.exemple
backend/
  src/ProjectManagement.Api/
    Domain/                 entités (miroir des modèles du front)
    Data/                   AppDbContext, configurations EF, migrations, seed
    Auth/                   connexion par cookie, politiques F24, comptes
    Features/<module>/      contrôleur + DTO + règles par module
  tests/ProjectManagement.Api.Tests/        tests unitaires
  tests/ProjectManagement.Api.IntegrationTests/  WebApplicationFactory + Testcontainers PostgreSQL
  Dockerfile                image API (build multi-étapes, image runtime non root)
```

## Conventions de schéma (docs/CONTRATS-API.md §1.2)
- Tables et colonnes en **snake_case** : déjà activé par `.UseSnakeCaseNamingConvention()` dans `Program.cs` ; les tests d'intégration passent par le même `Program`.
- Clés primaires `uuid` (`Guid`), générées côté application. Dates métier : `DateOnly` ↔ `date` (jamais d'heure ni de fuseau).
- Énumérations en **texte** avec les valeurs exactes du front (`'provisoire'`, `'a_venir'`, `'conges_payes'`...) via convertisseurs EF (`HasConversion`), jamais en entier.
- Colonnes `jsonb` pour baselines et modèles de projet ; tableau `integer[]` pour `jours_ouvres`. Montants/heures `numeric(10,2)`.
- Noms <= 200 caractères, notes/descriptions <= 2000. FK avec index, `DeleteBehavior.Restrict` partout.
- Migrations dans `src/ProjectManagement.Api/Data/Migrations/`. `EnsureCreated` interdit.

## Écrire un test d'intégration (`tests/ProjectManagement.Api.IntegrationTests`)
`PostgresFixture` démarre un conteneur jetable (`ConnectionString`) ; `ApiFactory(connectionString)` est un `WebApplicationFactory<Program>` qui force `ConnectionStrings:Default` (environnement `Testing`).
```csharp
public sealed class MonTest(PostgresFixture postgres) : IClassFixture<PostgresFixture>
{
    [Fact]
    public async Task Health_repond_200()
    {
        await using var factory = new ApiFactory(postgres.ConnectionString);
        using var client = factory.CreateClient();
        var response = await client.GetAsync("/api/health");
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
    }
}
```
- Un conteneur par classe de tests (fixture de classe) : démarrage ~ quelques secondes ; ne pas en créer par test.
- Isolation entre tests d'une même classe : données propres à chaque test (Guid/e-mails/noms uniques générés), ou nettoyage explicite des tables touchées au début du test. Pour une isolation totale, une classe = une base.
- Accès direct à la base dans un test : `factory.Services.CreateScope()` puis `GetRequiredService<AppDbContext>()`.
- Quand les migrations existent : les appliquer dans la fixture/fabrique (`Database:MigrerAuDemarrage=true` ou `Database.MigrateAsync()`), jamais `EnsureCreated`.

## Pièges rencontrés
- `new PostgreSqlBuilder()` sans argument est obsolète (avertissement CS0618, donc build non propre) : utiliser `new PostgreSqlBuilder("postgres:17-alpine")`.
- Testcontainers 4.17 fonctionne avec Docker Desktop sous Windows sans configuration (Docker doit être démarré).
- `dotnet new tool-manifest` crée `backend/dotnet-tools.json` ; le manifeste attendu est `backend/.config/dotnet-tools.json` (déplacé).
- `.gitignore` ignorait `.env.*` : exception `!.env.exemple` ajoutée (orthographe française).
- Npgsql 6+ : `DateOnly` mappe nativement `date` ; `DateTime` avec `Kind` non UTC est refusé pour `timestamptz` : éviter `DateTime` pour les dates métier.
- Sans `UseEnvironment`, `Program` lit `appsettings.Development.json` seulement en Development ; les tests utilisent `Testing`, donc la chaîne locale n'est jamais utilisée.
- `docker compose` sans `--env-file` n'a pas `POSTGRES_PASSWORD` (avertissement, mot de passe vide) : toujours passer `--env-file`.
- `ps -W` (Git Bash) : le PID Windows est la 4e colonne (WINPID), c'est celui qu'attend `taskkill //PID`.
- Le préfixe des conteneurs vient du nom du dossier (`vicentapp-postgres-1`) ; passer par `docker compose ... exec postgres`.

## Règles d'environnement
- Ne tuer que les processus lancés soi-même, par PID (jamais `taskkill /IM dotnet.exe`).
- Ne pas arrêter ni supprimer le conteneur `postgres` de développement (ni `down -v`) sans le dire dans le rapport.
- Ne jamais commiter de secret réel : `.env` reste local, seules des valeurs factices dans `.env.exemple`.
- Ne pas modifier `docs/`, front, `TRACE.md`, `PROGRESS.md` hors périmètre de la tâche.

## Contrats
Schéma, routes, critères (IDs `Bx-Cy`) : `docs/CONTRATS-API.md`, à respecter à la lettre. Règles communes des agents : `docs/briefs/REGLES-COMMUNES.md` (les sections propres au front ne s’appliquent pas).
