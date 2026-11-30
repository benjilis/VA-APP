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

## 2. Vague B1 — Authentification, comptes, CRUD, règles et droits

### 2.1 Socle posé par l'orchestrateur (à utiliser tel quel)
- `Auth/Droits.cs` : `Role` (`admin`, `chef_de_projet`, `membre`), `UtilisateurCourant.Depuis(User)`, `Droits.Peut(u, ActionDroit, chefDeProjetId?)`, `Droits.PeutSaisirPour(u, personneId)`, `Droits.MessageInterdit`. **Aucune règle d'accès écrite dans un contrôleur** : toujours `Droits.Peut`.
- `Auth/AuthentificationPlanif.cs` : cookie `planif.session` (HttpOnly, SameSite=Strict, Secure selon `Auth:CookieSecurise`, 8 h glissantes), 401/403 au lieu de redirections. `app.MapControllers().RequireAuthorization()` : tout contrôleur exige un utilisateur connecté, sauf `[AllowAnonymous]`.
- Identité de test (environnement Testing uniquement) : en-têtes `X-Test-Role`, `X-Test-Personne`, `X-Test-Compte`, `X-Test-Doit-Changer`. Côté tests : `factory.ClientAdmin()`, `factory.ClientChef(personneId)`, `factory.ClientMembre(personneId)`, `factory.ClientAvec(...)` (`ClientsTest.cs`).
- Claims : `compte_id`, `personne_id` (fiche Personne liée au compte, facultative), rôle (`ClaimTypes.Role`), `doit_changer_mot_de_passe`.

### 2.2 Conventions d'API (tous les endpoints)
- JSON en **camelCase**, mêmes noms et formes que les modèles du front (`frontend/src/app/core/domain/*.model.ts`) : ids en chaîne GUID, dates `AAAA-MM-JJ`, énumérations avec les valeurs texte du front.
- `GET /api/<ressource>` (liste, filtres facultatifs en query), `GET /api/<ressource>/{id}`, `POST` → `201` + corps + en-tête `Location`, `PUT /api/<ressource>/{id}` (entité complète, id du corps = id de l'URL sinon 400) → `200` + corps, `DELETE /api/<ressource>/{id}` → `204`.
- Erreurs, toutes en ProblemDetails : `400` validation (`errors` : dictionnaire champ → messages), `401` non connecté, `403` droits (`detail` = `Droits.MessageInterdit` ou message dédié), `404` id inconnu, `409` conflit métier (unicité, règle) avec `detail` = message exact ci-dessous.
- Messages : ceux du CDC du front quand ils existent (ex. « La date de fin doit être postérieure ou égale à la date de début. », « Cet e-mail est déjà utilisé. »).
- Suppressions : refus en `409` tant que l'élément est référencé (règles fines décidées plus tard, B5), avec `detail` = « Cet élément est utilisé et ne peut pas être supprimé. » sauf message dédié.
- Montants masqués (F24-C4) : pour un **membre**, `personnes[].tauxHoraire` = `null` et, pour un projet de type `montant`, `projets[].budget` = `null`.

### 2.3 Groupe A — Authentification et comptes (duo D1)
- Nouvelle entité `Compte` (table `comptes`, migration `Comptes`) : `id`, `identifiant` (unique, insensible à la casse, ≤ 100), `hashMotDePasse` (`PasswordHasher` d'ASP.NET Core Identity), `role` (texte), `personneId` (nullable, FK `personnes`), `actif`, `doitChangerMotDePasse`, `creeLe`.
- Compte par défaut au démarrage si aucun compte n'existe : identifiant `ComptesParDefaut:Admin:Identifiant` (défaut `admin`), mot de passe `ComptesParDefaut:Admin:MotDePasse` (obligatoire hors Development/Testing : démarrage en erreur explicite s'il manque), rôle `admin`, `doitChangerMotDePasse = true` (R2).
- `POST /api/auth/connexion` (anonyme) `{ identifiant, motDePasse }` → `200 { id, identifiant, role, personneId, doitChangerMotDePasse }` + cookie ; échec ou compte inactif → `401` « Identifiant ou mot de passe incorrect. » ; plus de 5 échecs en 15 min pour un même identifiant → `429` « Trop de tentatives. Réessayez dans quelques minutes. ».
- `POST /api/auth/deconnexion` → `204`, cookie supprimé. `GET /api/auth/moi` → `200` (même forme) ou `401`.
- `POST /api/auth/mot-de-passe` `{ actuel, nouveau }` → `204` ; actuel faux → `400` « Mot de passe actuel incorrect. » ; nouveau < 12 caractères → `400` « Le mot de passe doit contenir au moins 12 caractères. » ; remet `doitChangerMotDePasse` à faux (et réémet le cookie).
- Tant que `doitChangerMotDePasse` est vrai, tout endpoint hors `/api/auth/*` et `/api/health` → `403` « Changement de mot de passe obligatoire. ».
- `/api/comptes` (Admin seulement, `GererComptes`) : `GET` liste (sans hash), `POST { identifiant, motDePasse, role, personneId? }`, `PUT /{id} { role, personneId, actif }`, `POST /{id}/reinitialiser-mot-de-passe { nouveau }` (→ `doitChangerMotDePasse = true`). Identifiant en double → `409` « Cet identifiant est déjà utilisé. » ; désactiver ou rétrograder le dernier admin actif → `409` « Il doit rester au moins un administrateur actif. ».

### 2.4 Groupe R — Référentiels (duo D2)
| Ressource | Routes | Lecture | Écriture | Règles serveur |
|---|---|---|---|---|
| Compétences | `/api/competences` | connecté | `GererReferentiels` | nom obligatoire ≤ 200, unique sans casse ni accents → 409 « Cette compétence existe déjà. » |
| Profils | `/api/profils` | connecté | `GererReferentiels` | idem « Ce profil existe déjà. » ; `competenceIds` existants ; supprimer un profil utilisé → 409 « Ce profil est utilisé par N personne(s). » |
| Équipes | `/api/equipes` | connecté | `GererReferentiels` | nom obligatoire |
| Lieux | `/api/lieux` | connecté | `GererReferentiels` | nom unique « Ce lieu existe déjà. » ; suppression d'un lieu utilisé → 409 « Ce lieu est utilisé par N personne(s). » |
| Jours fériés | `/api/jours-feries?lieuId=` | connecté | `GererReferentiels` | doublon (lieu, date) → 409 « Un jour férié existe déjà à cette date pour ce lieu. » |
| Paramètres | `GET /api/parametres`, `PUT /api/parametres` | connecté | `AccederParametres` | ≥ 1 jour ouvré (« Cochez au moins un jour ouvré. »), heures/jour 0,5–24, taux 1–100 ; ligne créée avec les valeurs par défaut si absente |
| Personnes | `/api/personnes?archives=true` | connecté (montants masqués pour un membre) | `GererReferentiels` | nom ≤ 200, e-mail valide et unique (« Cet e-mail est déjà utilisé. »), profil existant, heures/jour 0,5–24 (« Saisissez une valeur entre 0,5 et 24. »), taux ≥ 0 ; archivées exclues par défaut |

### 2.5 Groupe P — Projets (duo D3)
| Ressource | Routes | Lecture | Écriture | Règles serveur |
|---|---|---|---|---|
| Projets | `/api/projets?statut=` | connecté (budget montant masqué pour un membre) | création `CreerProjet` (un chef de projet devient chef : `chefDeProjetId` = sa fiche) ; modification/suppression `ModifierProjet` (chef du projet ou admin) | nom unique parmi les non archivés (« Un projet porte déjà ce nom. »), dates (message du CDC), budget ≥ 0, type « aucun » → budget 0 |
| Phases | `/api/phases?projetId=` | connecté | `ModifierProjet` du projet | dates ; supprimer une phase utilisée détache affectations et tâches (`phaseId` null) puis supprime (F13-C4) |
| Jalons | `/api/jalons?projetId=` | connecté | `ModifierProjet` du projet | nom et date obligatoires |
| Tâches | `/api/taches?projetId=` | connecté | `ModifierProjet` du projet | dates, heures ≥ 0, prédécesseurs du même projet, **cycle refusé** → 409 « Cette dépendance créerait une boucle. » ; suppression retire la tâche des prédécesseurs de ses successeurs |
| Baselines | `/api/baselines?projetId=` | connecté | `ModifierProjet` du projet | une seule par projet : `POST` remplace l'existante |
| Rapports hebdo | `/api/rapports-hebdo?projetId=&semaine=` | connecté | `ModifierProjet` du projet | `semaine` = un lundi, unique par projet (`POST` sur une semaine existante → met à jour) ; risques/actions ≤ 2000 |
| Modèles | `/api/modeles` | connecté | `GererModeles` | nom unique (« Un modèle porte déjà ce nom. »), ≤ 200 |

### 2.6 Groupe L — Planning (duo D4)
| Ressource | Routes | Lecture | Écriture | Règles serveur |
|---|---|---|---|---|
| Affectations | `/api/affectations?debut=&fin=&personneId=&projetId=` | connecté | `ModifierProjet` du projet de l'affectation (création : `CreerAffectation` + `ModifierProjet` du projet cible ; changement de projet : droit sur les deux) | dates, heures 0,25–24 par pas de 0,25 (« Saisissez une valeur entre 0,25 et 24 heures. »), personne et projet existants, projet non archivé |
| Congés | `/api/conges?personneId=&statut=` | connecté ; un **membre** ne voit que ses congés | création/modification/suppression : `PeutSaisirPour(personneId)` ; statut forcé à `en_attente` à la création ; `POST /api/conges/{id}/approuver`, `POST /api/conges/{id}/refuser { motif? }` : `ApprouverConges` | dates, chevauchement avec un congé non refusé de la même personne → 409 « Un congé existe déjà sur cette période. », période sans jour ouvré → 400 « Cette période ne contient aucun jour ouvré. », heures/jour ≤ heures/jour de la personne |
| Saisies de temps | `/api/saisies-temps?personneId=&debut=&fin=` | connecté ; un **membre** ne voit que les siennes | `PeutSaisirPour(personneId)` | heures 0–24 par pas de 0,25 ; total d'une journée > 24 h → 409 « Le total d'une journée ne peut pas dépasser 24 heures. » ; une seule saisie par (personne, affectation ou projet, date) : `POST` sur un doublon met à jour |

### 2.7 Critères d'acceptation B1
| ID | Critère | Vérification |
|---|---|---|
| B1-C1 | Connexion, déconnexion, `moi`, changement de mot de passe et blocage « changement obligatoire » conformes au §2.3, cookie HttpOnly + SameSite=Strict. | auto |
| B1-C2 | Compte admin par défaut créé au premier démarrage avec `doitChangerMotDePasse`, mot de passe haché (jamais en clair en base), démarrage refusé hors Development/Testing sans mot de passe configuré. | auto |
| B1-C3 | Limitation des tentatives de connexion (429 après 5 échecs en 15 min). | auto |
| B1-C4 | Gestion des comptes réservée à l'admin, avec les règles du §2.3 (identifiant unique, dernier admin). | auto |
| B1-C5 | Référentiels : CRUD, validations et messages du §2.4, droits (lecture pour tous les connectés, écriture admin), montants masqués pour un membre. | auto |
| B1-C6 | Projets, phases, jalons, tâches, baselines, rapports hebdo, modèles : CRUD, validations et règles du §2.5 (cycle, détachement de phase, baseline unique, rapport par semaine), droits (chef de projet limité à ses projets). | auto |
| B1-C7 | Affectations, congés (approbation), saisies de temps : CRUD, validations et règles du §2.6, droits (membre limité à lui-même). | auto |
| B1-C8 | Conventions du §2.2 sur tous les endpoints : JSON camelCase conforme aux modèles du front, 201 + Location, 400/401/403/404/409 en ProblemDetails, 401 sans connexion. | auto |
| B1-C9 | `dotnet build` 0 avertissement, `dotnet format` propre, `dotnet test` vert. | auto |

## 3. Vague B2 — Branchement du front sur l'API

### 3.1 Socle posé par l'orchestrateur (à utiliser tel quel)
- **Mode de données** : `core/config/mode-donnees.ts` (`MODE_DONNEES = 'mocks'`) remplacé par `mode-donnees.api.ts` (`'api'`) dans les configurations de build `api` (développement) et `api-production`. `npm start` et `npm run build` restent en mocks (GitHub Pages inchangé, R3). `npm run start:api` : `ng serve --configuration api` avec relais `/api` → `http://127.0.0.1:5099` (`proxy.conf.json`), même origine donc cookie `SameSite=Strict` accepté.
- **`core/http/http-crud.ts`** : `URL_API = '/api'` ; `HttpCrud<T>` (list, get → `undefined` sur 404, `watchAll` partagé, create = POST, update = PUT `/{id}`, delete = DELETE `/{id}`, méthode `ecrire(requete)` pour les écritures spécifiques) ; `RafraichissementDonnees` : toute écriture réussie relance la lecture de **tous** les flux `watchAll` observés (effets en cascade du serveur) ; `ErreurApi` (`message` = `detail` ProblemDetails ou premier message de `errors`, `statut`, `erreurs`) et `versErreurApi(e)` ; statut 0 → « Le serveur est injoignable. Vérifiez votre connexion et réessayez. ».
- **Contrat `AuthService`** étendu : `modeConnexion` (`selecteur` | `formulaire`), `doitChangerMotDePasse` (signal), `initialiser()` (restaure la session au démarrage, ne doit jamais échouer), `connecter(identifiant, motDePasse)`, `changerMotDePasse(actuel, nouveau)`, `oublierSession()` (401 : oublie l'utilisateur sans appel serveur). `AuthUser.personneId` (mode api) ; `ficheDe` utilise `personneId` quand il est défini, sinon l'e-mail (mode mocks).
- **Câblage** (`app.config.ts`) fait par l'orchestrateur à la fusion : `MODE_DONNEES === 'api'` → `provideHttpServices()` et `ApiAuthService`, sinon les mocks actuels ; `provideAppInitializer(() => inject(AuthService).initialiser())`.

### 3.2 Correspondances front ↔ API
- Rôles : `admin` → `['Admin']`, `chef_de_projet` → `['ProjectManager']`, `membre` → `['Member']`. `AuthUser` en mode api : `objectId` = id du compte, `name` = identifiant, `email` = '' , `tenantId` = '', `personneId` = celui du compte.
- Ressources (contrat B1 §2.4 à §2.6) : `competences`, `profils`, `equipes`, `lieux`, `jours-feries`, `personnes` (avec `?archives=true` pour avoir aussi les archivées : le front filtre lui-même), `projets`, `phases`, `jalons`, `taches`, `baselines`, `rapports-hebdo`, `modeles`, `affectations`, `conges`, `saisies-temps` ; `parametres` (GET / PUT, sans id).
- Congés : un `update` dont le statut passe à `approuve` appelle `POST /api/conges/{id}/approuver` ; à `refuse`, `POST /api/conges/{id}/refuser { motif }` ; sinon `PUT`.
- `DonneesDemoService` en mode api : `persistanceDisponible` = vrai ; `reinitialiser()` échoue avec « La réinitialisation des données n'est pas disponible sur le serveur. » (jeu initial côté serveur en B3).

### 3.3 Groupe F1 — Authentification et comptes (duo D1)
- `ApiAuthService` (`core/auth/api-auth.service.ts`) : `initialiser` (GET `/api/auth/moi`, 401 → non connecté), `connecter` (POST `/api/auth/connexion`), `logout` (POST `/api/auth/deconnexion` puis oubli local, même si l'appel échoue), `changerMotDePasse` (POST `/api/auth/mot-de-passe`, remet `doitChangerMotDePasse` à faux), `availableAccounts` = [], `login` = false, `getAccessToken` = null.
- Intercepteur : en mode api, pas d'en-têtes `Authorization` ni `X-Fake-User` ; réponse 401 hors `/api/auth/connexion` et `/api/auth/moi` → `oublierSession()` puis `/login?returnUrl=…` ; 403 « Changement de mot de passe obligatoire. » → `/mot-de-passe`. En mode mocks : comportement actuel inchangé.
- Page `/login` : mode `selecteur` inchangé ; mode `formulaire` : identifiant, mot de passe, bouton « Se connecter », erreurs du serveur affichées (401, 429), retour à `returnUrl`.
- Page `/mot-de-passe` (garde : connecté) : actuel, nouveau, confirmation ; ≥ 12 caractères, confirmation identique ; si `doitChangerMotDePasse`, message expliquant l'obligation et aucune autre navigation possible (garde sur les autres routes).
- Écran admin `/parametres/comptes` (garde droit admin) : liste (identifiant, rôle, fiche liée, actif), création (identifiant, mot de passe provisoire ≥ 12, rôle, fiche Personne facultative), modification (rôle, fiche, actif), réinitialisation du mot de passe ; erreurs du serveur (409) affichées. Service `CompteService` (`core/services/compte.service.ts` contrat + `core/http/compte.http-service.ts`) ; en mode mocks, l'entrée de menu est masquée.
- Menu : « Déconnexion » appelle `logout` ; « Changer mon mot de passe » en mode formulaire.

### 3.4 Groupe F2 — Services de données HTTP (duo D2)
- Un service HTTP par contrat de `core/services/*` (18), dans `core/http/<ressource>.http-service.ts`, délégant à `HttpCrud` ; `provideHttpServices()` dans `core/http/provide-http-services.ts` (mêmes contrats que `provideMockServices()`).
- Règles particulières du §3.2 (congés, paramètres, données de démo, personnes archivées).

### 3.5 Critères d'acceptation B2
| ID | Critère | Vérification |
|---|---|---|
| B2-C1 | En mode mocks, rien ne change : 1511 tests existants verts, `npm run build` identique (GitHub Pages). | auto |
| B2-C2 | `HttpCrud` et les 18 services HTTP appellent les routes et méthodes du contrat, rafraîchissent les flux après écriture et convertissent les erreurs en `ErreurApi`. | auto |
| B2-C3 | Congés : approbation et refus passent par les routes dédiées ; paramètres en GET/PUT ; données de démo en mode api conformes au §3.2. | auto |
| B2-C4 | `ApiAuthService` : session restaurée au démarrage, connexion, déconnexion, changement de mot de passe, rôles convertis. | auto |
| B2-C5 | Intercepteur : 401 → retour à la connexion, 403 changement obligatoire → page mot de passe ; mode mocks inchangé. | auto |
| B2-C6 | Pages connexion (formulaire), changement de mot de passe (obligation bloquante) et gestion des comptes (admin) conformes au §3.3. | auto |
| B2-C7 | Lint propre, build `api-production` sans erreur, tous les tests verts. | auto |
| B2-C8 | Démonstration réelle : front en mode api + API + PostgreSQL de dev : connexion admin, changement obligatoire, création d'un compte, puis parcours de chaque écran (création, modification, suppression) sans erreur console. | manuel (orchestrateur) |

## 4. Vague B3 — Données initiales, conteneurs, sécurité

### 4.1 Groupe S — Jeu de données initial côté serveur (duo D1)
- Port en C# du jeu de démonstration du front (`frontend/src/app/core/mock/seed/*`) : mêmes entités, mêmes noms, mêmes liens (référentiels, personnes, projets, phases, jalons, tâches, baseline, rapports, affectations, congés, saisies, modèles, paramètres). Les dates sont **relatives au jour du chargement**, avec la même logique que le front (mêmes décalages), pour que le planning de la semaine courante soit rempli.
- Code dans `Data/Seed/` (`DonneesDemo.cs` + classes par domaine si utile), appelé au démarrage après les migrations et le compte admin, **seulement si la table `personnes` est vide**, dans une transaction (tout ou rien). Réglage `Seed:DonneesDemo` (bool, défaut `true` ; `false` dans `appsettings` de Testing pour ne pas polluer les tests existants — l'environnement Testing ne charge jamais le jeu par défaut).
- Comptes de démonstration facultatifs : si `Seed:MotDePasseComptesDemo` est renseigné (≥ 12 caractères), création des comptes `camille` (chef de projet, fiche de Camille Lefèvre) et `bob` (membre, fiche du membre du jeu) avec ce mot de passe et `doitChangerMotDePasse = false`. Sinon aucun compte de démo.
- Journal : une ligne d'information « Jeu de données de démonstration chargé (N personnes, M projets). ».

### 4.2 Groupe C — Conteneurs (D2)
- `backend/Dockerfile` : multi-étapes (`mcr.microsoft.com/dotnet/sdk:10.0` → `aspnet:10.0`), utilisateur non root, port 8080, `ASPNETCORE_ENVIRONMENT=Production`.
- `frontend/Dockerfile` : build `npm ci` + `ng build --configuration api-production` puis `nginx:alpine` (non root si possible) ; `frontend/nginx.conf` : fichiers statiques avec repli `index.html`, relais `/api/` → `http://api:8080/api/`, en-têtes de sécurité (CSP adaptée à Angular et Material, `X-Content-Type-Options`, `Referrer-Policy`, `X-Frame-Options DENY`, `Permissions-Policy`), compression, cache long des fichiers hachés.
- `docker-compose.yml` (racine) : services `db` (postgres:17-alpine, volume nommé, sans port publié), `api` (dépend de `db` en bonne santé, migrations au démarrage), `web` (seul port publié, `${PLANIF_PORT:-8080}:8080`). Variables dans `.env` (modèle `.env.exemple` complété : `POSTGRES_PASSWORD`, `ADMIN_MOT_DE_PASSE`, `PLANIF_PORT`, `COOKIE_SECURISE` (défaut `false` tant que le HTTPS n'est pas en place), `MOT_DE_PASSE_COMPTES_DEMO` facultatif). Aucun secret dans les fichiers versionnés.
- `docs/INSTALLATION.md` : prérequis, installation, première connexion (admin + changement obligatoire), mise à jour, sauvegarde/restauration `pg_dump` (R5), passage en HTTPS (`COOKIE_SECURISE=true` derrière le proxy du collègue), dépannage.

### 4.3 Groupe Q — Revue de sécurité (D3, lecture seule)
- Revue des endpoints (droits, validation, fuite de données, énumération), de l'authentification (cookie, hachage, limitation), des en-têtes, des journaux, des dépendances. Rapport classé par gravité avec correctifs proposés ; aucune modification de code.

### 4.4 Critères d'acceptation B3
| ID | Critère | Vérification |
|---|---|---|
| B3-C1 | Base vide → jeu de démo chargé une seule fois, dates relatives, liens cohérents ; base non vide → rien ; `Seed:DonneesDemo=false` → rien ; comptes de démo selon le réglage. | auto |
| B3-C2 | `docker compose build` sans erreur ; images API et web non root. | auto |
| B3-C3 | `docker compose up -d` sur une base vierge : application servie sur le port publié, `/api/health` ok via Nginx, connexion admin, données de démo présentes. | manuel (orchestrateur) |
| B3-C4 | En-têtes de sécurité présents sur les réponses Nginx ; aucun secret versionné. | auto |
| B3-C5 | Revue de sécurité : aucun point critique ou élevé non traité. | manuel (orchestrateur) |
