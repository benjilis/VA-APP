# Plan de développement du back-end

> Version 0.1 du 2026-11-30. Plan de travail, pas encore un cahier des charges : les règles métier fines seront précisées au cadrage de chaque vague (voir [BACK-END-A-FAIRE.md](BACK-END-A-FAIRE.md) pour les décisions et les réponses de cadrage).
> Objectif rappel : démontrer une application complète produite en une semaine ; privilégier ce qui fonctionne de bout en bout.

## 1. Principes

| Sujet | Choix |
|---|---|
| Base de données | **PostgreSQL en conteneur Docker partout** : en développement (`docker compose`), dans les tests d'intégration (conteneur jetable), en production sur la machine du collègue. SQLite est retiré du squelette. |
| Image PostgreSQL | `postgres:17-alpine` (légère), volume nommé pour les données, `healthcheck` `pg_isready`. Version ajustable si la machine hôte l'impose (B7). |
| Accès aux données | EF Core 10 + fournisseur Npgsql, migrations EF versionnées dans le dépôt, appliquées au démarrage de l'API (option de configuration). |
| Style d'API | Contrôleurs ASP.NET Core (cohérent avec le squelette), routes `/api/<ressource>`, erreurs au format ProblemDetails (RFC 9457), validation des entrées. |
| Authentification | Locale par **cookie** HttpOnly, Secure, SameSite=Strict ; mots de passe hachés (`PasswordHasher` d'ASP.NET Core Identity, PBKDF2) ; compte administrateur par défaut créé au premier démarrage à partir de la configuration. Plus d'Entra ID simulé. |
| Droits | La matrice F24 (Administrateur, Chef de projet, Membre) est appliquée **côté serveur** par des politiques d'autorisation, sur chaque endpoint, refus par défaut. |
| Front | Chaque contrat `core/services/*` reçoit une implémentation HTTP. Un réglage de build choisit **mocks** (maquette GitHub Pages, inchangée) ou **API** (déploiement Docker). Aucun écran n'est modifié. |
| Tests | Tests unitaires des règles + tests d'intégration de l'API (`WebApplicationFactory` + PostgreSQL via Testcontainers) ; les 1511 tests front restent verts en mode mocks. |
| Configuration et secrets | Variables d'environnement (`.env` non versionné, `.env.exemple` versionné) : chaîne de connexion, mot de passe initial de l'admin, origines CORS. |

## 2. Architecture cible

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
frontend/
  src/app/core/http/        implémentations HTTP des contrats (une par service)
  Dockerfile + nginx.conf   fichiers statiques + relais /api vers l'API (même origine : pas de CORS en prod)
```

Le front et l'API sont servis sous la **même origine** par Nginx (`/` → front, `/api` → API) : le cookie de session reste `SameSite=Strict` et aucun CORS n'est nécessaire en production.

## 3. Vagues de développement

Même workflow que la maquette : l'orchestrateur écrit les contrats (DTO, routes, schéma) avant chaque vague ; chaque duo = testeur Sonnet puis développeur Sonnet, dans son propre worktree ; contrôle Haiku ; au plus 4 duos en parallèle.

| Vague | Contenu | Duos en parallèle | Livrable vérifiable |
|---|---|---|---|
| **B0 — Socle** | Npgsql à la place de SQLite, `docker-compose.dev.yml` (PostgreSQL + volume + healthcheck), configuration par variables d'environnement, `AppDbContext` avec toutes les entités et la migration initiale, ProblemDetails, validation, journalisation, `/api/health` qui vérifie la base, fixture de tests d'intégration Testcontainers. Contrats d'API rédigés par l'orchestrateur (`docs/CONTRATS-API.md` + OpenAPI). | 1 | `docker compose -f docker-compose.dev.yml up -d` puis `dotnet test` : base créée, migration appliquée, tests d'intégration verts sur un vrai PostgreSQL. |
| **B1 — Auth, comptes et CRUD** | **D1** authentification par cookie (`/api/auth/connexion`, `/api/auth/deconnexion`, `/api/auth/moi`), compte admin par défaut, limitation des tentatives de connexion, gestion des comptes par l'admin (créer, désactiver, réinitialiser le mot de passe, rôle), politiques F24. **D2** référentiels : compétences, profils, équipes, lieux, jours fériés, paramètres, personnes. **D3** projets : projets, phases, jalons, tâches et dépendances, baselines, rapports hebdomadaires, modèles. **D4** planning : affectations, congés (et approbation), saisies de temps. | 4 | Chaque endpoint : CRUD, validations serveur (unicités, dates, cycles de dépendances, chevauchements de congés), droits F24 appliqués, tests d'intégration verts. |
| **B2 — Branchement du front** | Implémentations HTTP endpoint par endpoint, rafraîchissement après écriture (cache par service pour `watchAll()`), gestion des erreurs réseau et de l'expiration de session. **D1** auth front : vraie page de connexion (identifiant, mot de passe), garde de routes, déconnexion, écran de gestion des comptes (admin). **D2** référentiels. **D3** projets. **D4** planning. Réglage mocks / API. | 4 | En mode API, toute la maquette fonctionne sur la vraie base ; en mode mocks, les 1511 tests front restent verts et GitHub Pages est inchangé. |
| **B3 — Données, conteneurs, sécurité** | **D1** jeu de données initial côté serveur (port du jeu de démo du front), chargé si la base est vide. **D2** conteneurisation : Dockerfile API (multi-étapes, non root), Dockerfile front + `nginx.conf` (relais `/api`, en-têtes de sécurité), `docker-compose.yml` de production, migrations au démarrage, `.env.exemple`, procédure d'installation et de mise à jour pour le collègue. **D3** passe sécurité : revue des endpoints (droits, validation), CSP et en-têtes, journaux sans données sensibles, dépendances à jour. | 3 | `docker compose up -d` sur une machine vierge : application accessible, données de démo présentes, connexion avec le compte admin. |
| **Final** | Contrôle Haiku, revue de sécurité, scénario de démonstration complet de bout en bout dans les conteneurs, documentation. | — | Checklist de démonstration validée par l'utilisateur. |

Pic : 4 duos (B1 et B2). B1 ne démarre qu'après B0 fusionné ; B2 après B1 ; B3-D1 (seed) et B3-D2 (conteneurs) peuvent démarrer pendant B2.

## 4. Estimation

| Vague | Durée indicative (workflow d'agents) |
|---|---|
| B0 Socle | 1 à 2 h |
| B1 Auth et CRUD | 3 à 4 h |
| B2 Branchement du front | 3 à 4 h |
| B3 Données, conteneurs, sécurité | 2 à 3 h |
| Final | 1 h |
| **Total** | **environ 1,5 à 2 jours**, hors installation sur la machine du collègue |

## 5. Risques et parades

| Risque | Parade |
|---|---|
| Testcontainers et Docker Desktop sous Windows | Docker 25 et Compose v2 sont présents ; si les tests d'intégration posent problème, repli sur la base de `docker-compose.dev.yml` dédiée aux tests. |
| Dates et fuseaux | Dates métier en `date` PostgreSQL (`DateOnly` côté .NET), aucune heure stockée ; format ISO `AAAA-MM-JJ` dans l'API, comme dans le front. |
| Écart entre les règles du front et du serveur | Les règles pures du front (`*.regles.ts`) servent de référence ; les tests serveur reprennent leurs cas. |
| `watchAll()` (flux vivant) sans temps réel côté serveur | Cache par service côté front, rafraîchi après chaque écriture ; pas de WebSocket pour la démonstration. |
| Machine hôte inconnue (B7) | Image PostgreSQL alpine, ports et ressources configurables dans `.env` ; pas d'autre dépendance. |
| HTTPS reporté (B3) | Le cookie `Secure` exige HTTPS en production : prévoir un réglage pour accepter HTTP le temps de la démonstration locale, à désactiver dès que le certificat est en place. |

## 6. À décider avant de lancer B0 (Definition of Ready)

| # | Sujet | Proposition par défaut |
|---|---|---|
| R1 | Durée de session (cookie) | 8 h glissantes, déconnexion explicite possible |
| R2 | Politique de mot de passe | 12 caractères minimum ; changement obligatoire à la première connexion du compte admin par défaut |
| R3 | La maquette GitHub Pages (mocks) reste en ligne (B8) | Oui, inchangée |
| R4 | Jeu de données initial (B6) | Celui de la maquette |
| R5 | Sauvegarde de la base (B4) | Script `pg_dump` documenté, planification laissée au collègue |
