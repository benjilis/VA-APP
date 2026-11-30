# Contrats du back-end — Planif

Réservé à l'orchestrateur. Les agents respectent ces contrats à la lettre ; un changement passe par l'orchestrateur.
Références : [PLAN-BACK-END.md](PLAN-BACK-END.md), [BACK-END-A-FAIRE.md](BACK-END-A-FAIRE.md), modèles du front `frontend/src/app/core/domain/*.model.ts` (source de vérité des champs), [CONTRATS.md](CONTRATS.md).

## 0. Décisions de lancement (2026-11-30, validées par l'utilisateur)

| # | Décision |
|---|---|
| R1 | Session par cookie : 8 h glissantes, déconnexion explicite. |
| R2 | Mots de passe : 12 caractères minimum ; le compte admin par défaut doit changer son mot de passe à la première connexion. |
| R3 | La maquette GitHub Pages (front en mode mocks) reste en ligne, inchangée. |
| R4 | Jeu de données initial = celui de la maquette. |
| R5 | Sauvegarde : script `pg_dump` documenté, planification laissée à l'hébergeur. |

## 1. Vague B0 — Socle

### 1.1 Infrastructure locale
- `docker-compose.dev.yml` à la racine du dépôt : un seul service `postgres` (`postgres:17-alpine`), volume nommé `planif-pgdata`, `healthcheck` `pg_isready`, variables `POSTGRES_DB=planif`, `POSTGRES_USER=planif`, `POSTGRES_PASSWORD` lu dans `.env`, port hôte `${POSTGRES_PORT:-5433}` → 5432 (5433 par défaut pour ne pas entrer en conflit avec un PostgreSQL local).
- `.env.exemple` versionné (valeurs factices) ; `.env` ignoré par git.
- L'API lit sa chaîne de connexion dans `ConnectionStrings:Default` (surchargée par la variable d'environnement `ConnectionStrings__Default`). `appsettings.Development.json` pointe vers `Host=localhost;Port=5433;Database=planif;Username=planif;Password=…` (mot de passe de développement factice, identique à `.env.exemple`).
- Aucune référence à SQLite ne subsiste (paquet, code, fichier `.db`).

### 1.2 Conventions de schéma
- Fournisseur Npgsql pour EF Core 10 ; noms de tables et colonnes en **snake_case** (paquet `EFCore.NamingConventions`).
- Clés primaires `uuid` (`Guid`), générées côté application.
- Dates métier : type `date` PostgreSQL ↔ `DateOnly` .NET (jamais d'heure, jamais de fuseau).
- Énumérations stockées en **texte** avec exactement les valeurs du front (`'provisoire'`, `'confirme'`, `'a_venir'`, `'conges_payes'`, …), via convertisseurs EF.
- Longueurs : noms ≤ 200 caractères, notes et descriptions ≤ 2000 (constantes `LONGUEUR_NOM_MAX`, `LONGUEUR_NOTE_MAX` du front).
- Montants et heures : `numeric(10,2)`.
- Clés étrangères avec index ; pas de suppression en cascade décidée en B0 (`Restrict` partout) : les règles de suppression seront tranchées côté métier en B1 (B5).

### 1.3 Entités (miroir des modèles du front)

| Entité .NET | Table | Champs particuliers |
|---|---|---|
| `Competence` | `competences` | nom unique (insensible à la casse : index sur `lower(nom)`) |
| `Profil` | `profils` | compétences associées via table de liaison `profil_competences (profil_id, competence_id)` |
| `Equipe` | `equipes` | |
| `Lieu` | `lieux` | |
| `JourFerie` | `jours_feries` | `lieu_id`, `date`, `libelle` ; unicité `(lieu_id, date)` |
| `Personne` | `personnes` | e-mail unique (insensible à la casse) ; `profil_id` ; `equipe_id`, `lieu_id` nullables ; `heures_par_jour`, `taux_horaire` nullable ; `type` texte ; `archive` booléen ; compétences via `personne_competences (personne_id, competence_id)` |
| `Projet` | `projets` | `chef_de_projet_id` nullable ; `statut`, `type_budget` texte ; `budget` ; `facturable` |
| `Phase` | `phases` | `projet_id`, `budget_heures` nullable |
| `Jalon` | `jalons` | `projet_id`, `date`, `statut` |
| `Tache` | `taches` | `projet_id`, `phase_id` et `personne_id` nullables ; dépendances via `tache_dependances (tache_id, predecesseur_id)` |
| `Baseline` | `baselines` | `projet_id`, `date_creation` ; `projet`, `phases`, `taches` en colonnes **jsonb** (mêmes formes que le front) |
| `RapportHebdo` | `rapports_hebdo` | `projet_id`, `semaine` ; unicité `(projet_id, semaine)` |
| `Affectation` | `affectations` | `personne_id`, `projet_id`, `phase_id`, `tache_id`, `libelle` nullables selon le front ; `heures_par_jour` ; `statut` |
| `Conge` | `conges` | `heures_par_jour` nullable (null = journée entière) ; `statut` ; `motif_refus` nullable |
| `SaisieTemps` | `saisies_temps` | `affectation_id` nullable ; `date` ; `heures` |
| `ModeleProjet` | `modeles_projet` | nom unique ; `phases`, `jalons`, `taches` en **jsonb** |
| `Parametres` | `parametres` | une seule ligne (id fixe) ; `jours_ouvres` en tableau `integer[]` ; `heures_par_jour_defaut` ; `taux_utilisation_cible` |

Les comptes utilisateurs (authentification) arrivent en B1 avec leur propre migration.

### 1.4 Migrations
- Migration initiale nommée `Initial`, versionnée dans `backend/src/ProjectManagement.Api/Data/Migrations/`.
- Option `Database:MigrerAuDemarrage` (booléen, `true` en développement) : si vrai, l'API applique les migrations au démarrage. `EnsureCreated` est supprimé.

### 1.5 Santé et erreurs
- `GET /api/health` (anonyme) : `200 { "status": "ok", "base": "ok" }` si la base répond ; `503 { "status": "degrade", "base": "injoignable" }` sinon.
- Exceptions non gérées → `500` au format ProblemDetails (`application/problem+json`), sans pile d'appels hors environnement Development.
- Route `/api/...` inconnue → `404` ProblemDetails.

### 1.6 Tests
- Nouveau projet `backend/tests/ProjectManagement.Api.IntegrationTests` : `WebApplicationFactory<Program>` + **Testcontainers.PostgreSql** (`postgres:17-alpine`), une base par classe de tests (fixture partagée), migrations appliquées au démarrage de la fixture.
- Les tests existants (`ProjectManagement.Api.Tests`, authentification simulée) restent verts ; l'authentification simulée est conservée en B0 (remplacée en B1).

### 1.7 Critères d'acceptation B0

| ID | Critère | Vérification |
|---|---|---|
| B0-C1 | `docker compose -f docker-compose.dev.yml up -d` démarre PostgreSQL 17 et le service devient `healthy` ; les données survivent à `down` puis `up` (volume). | auto |
| B0-C2 | Le projet API ne référence plus SQLite ; la chaîne de connexion vient de `ConnectionStrings:Default` et peut être surchargée par variable d'environnement. | auto |
| B0-C3 | Le schéma contient toutes les tables du §1.3, avec les conventions du §1.2 (snake_case, uuid, date, énumérations en texte, jsonb, `integer[]`, tables de liaison, index d'unicité). | auto |
| B0-C4 | Chaque entité fait un aller-retour complet (enregistrer puis relire) sur un vrai PostgreSQL, y compris `DateOnly`, valeurs nullables, énumérations, listes (liaisons), jsonb et tableau. | auto |
| B0-C5 | Les unicités du §1.3 sont imposées par la base (doublon → exception de mise à jour). | auto |
| B0-C6 | La migration `Initial` s'applique sur une base vide ; avec `Database:MigrerAuDemarrage=true`, l'API démarre sur une base vide et crée le schéma. | auto |
| B0-C7 | `GET /api/health` renvoie 200 `{status:"ok", base:"ok"}` base joignable, 503 `{status:"degrade", base:"injoignable"}` base injoignable. | auto |
| B0-C8 | Une exception non gérée renvoie un 500 ProblemDetails sans pile hors Development ; une route `/api` inconnue renvoie un 404 ProblemDetails. | auto |
| B0-C9 | `dotnet build` sans avertissement, `dotnet format --verify-no-changes` propre, `dotnet test` vert (tests unitaires et d'intégration). | auto |
