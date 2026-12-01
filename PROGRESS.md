# PROGRESS — mémoire de session

Réservé à l'orchestrateur.

## État courant
- Phase : 7 (compte rendu final, validation humaine).
- Toutes les vagues (0, 1, 2, 2b, 3, 4) fusionnées dans main. 1150 tests verts, lint propre, build sans avertissement. Contrôle Haiku final propre.
- TRACE : 109 critères auto vérifiés, 12 critères manuels « à valider par l'utilisateur » (docs/CHECKLIST-MANUELLE.md).
- En attente : validation manuelle de l'utilisateur et réponse à Q1 (rôles et droits).

## Plan validé par l'utilisateur (2026-11-26)
- 5 vagues (0, 1, 2 + 2b, 3, 4), au plus 4 duos en parallèle (dev Sonnet + testeur Sonnet), contrôleur Haiku. Détail dans LOTS.md.
- Front uniquement. Tous les services réseau sont mockés côté front. Jeu de données de démonstration cohérent.
- Skill `frontend-design` installé dans `.claude/skills/frontend-design/` et imposé aux développeurs qui font de l'UI.
- Questions à l'utilisateur regroupées par vague, pas par feature. Les agents remontent leurs doutes à l'orchestrateur, qui tranche ou les met dans la liste de questions de fin de vague.

## Décisions
| Date | Décision | Raison |
|---|---|---|
| 2026-11-26 | Réponses par défaut retenues pour Q1 à Q10 (H1 à H6) tant que l'utilisateur ne dit pas autre chose | L'utilisateur ne veut pas trancher feature par feature |
| 2026-11-26 | Q11 : H7 retenue (4 profils) | Décision utilisateur |
| 2026-11-26 | Pas d'agents nommés dans `.claude/agents/` : agents génériques avec modèle imposé et skill de rôle à charger | Fichiers d'agents absents ; on ne les crée pas sans accord |
| 2026-11-26 | Vague 0 dans le dépôt principal (1 seul duo) ; vagues suivantes dans des worktrees `../VICENT-APP-wt/<vague>-<duo>` créés par l'orchestrateur | Le testeur et le développeur d'un duo doivent partager le même worktree |
| 2026-11-26 | Interprétations F08 : congé partiel réduit la capacité sans neutraliser le planifié ; taux null → normal ; seuil comparé au taux arrondi ; budget = affectations confirmées seules | Proposées par le testeur D3, cohérentes avec le CDC |
| 2026-11-26 | D3 fusionné dans main dès sa fin (16955b3) puis main reporté dans v1-d2-projets | F05-C4 (D2) dépend du calcul de budget |
| 2026-11-26 | Vagues 1 et 2 en parallèle (demande utilisateur), plafond de 4 duos conservé ; contrat grille ↔ dialogue figé dans CONTRATS §6 ter | La vague 2 ne dépend que des services et de la capacité, déjà dans main |
| 2026-11-26 | Specs D2 vague 1 : regex `norm` corrigée par l'orchestrateur (séquences \u perdues), correction mécanique sans changer ce que testent les specs | Bug prouvé (od -c), 52 tests passaient avec la correction |
| 2026-11-26 | Budget initial relevé de 500 à 700 kB (avertissement) | Le bundle partagé grossit avec Material à chaque feature ; maquette interne |
| 2026-11-26 | Suppression d'une compétence liée seulement à des profils : confirmation exigée aussi | Plus prudent (choix du dev D1, validé) |
| 2026-11-26 | Vague 3 duo Congés lancé en avance (F17-C5 branché sur la grille en 2b) | Indépendant de la grille, slot libre |
| 2026-11-26 | Passe Haiku : une par vague sur main après fusion, plus une passe par duo si le duo touche des zones à risque | Limiter le surcoût sur des duos courts déjà vérifiés par relance des tests |

## Blocages
Aucun.

## Évolutions de périmètre
Aucune depuis le plan validé.

## Questions pour la fin de vague
(vide)

## Sous-agents
| Vague | Tâche | Modèle | Tokens | Actions | Durée | Résultat | Allers-retours |
|---|---|---|---|---|---|---|---|
| — | Collecte des guides Float | Haiku | 95 281 | 14 | 2 min 15 | terminé | 0 |
| 0 | Scout de stack | Sonnet | 71 597 | 10 | 4 min | terminé | 0 |
| 0 | Testeur socle F01-F03 | Sonnet | 134 287 | 26 | 5 min 25 | terminé (rouge) | 0 |
| 0 | Développeur socle F01-F03 | Sonnet | 220 548 | 57 | 12 min 15 | terminé | 0 |
| 0 | Contrôle mécanique | Haiku | 73 390 | 10 | 1 min 30 | terminé | 0 |
| 1 | D3 testeur capacité (F08, F05-C4 calcul) | Sonnet | 112 227 | 9 | 3 min 30 | terminé (82 rouges) | 0 |
| 1 | D3 développeur capacité | Sonnet | 81 440 | 11 | 1 min 30 | terminé (82/82, fusionné) | 0 |
| 1 | D1 testeur profils/personnes (F23, F04) | Sonnet | 153 043 | 20 | 7 min 30 | terminé (rouge) | 0 |
| 1 | D2 testeur projets/paramètres (F05, F06) | Sonnet | 151 109 | 26 | 8 min | terminé (rouge) | 0 |
| 1 | D2 développeur projets/paramètres | Sonnet | 215 024 | 37 | 12 min 30 | partiel → vert après correction des specs | 1 |
| 1 | D1 développeur profils/personnes | Sonnet | 239 628 | 53 | 17 min | terminé | 0 |
| 2 | D2 testeur dialogue d'affectation (F09) | Sonnet | 140 411 | 18 | 5 min | terminé (rouge) | 0 |
| 2 | D1 testeur grille (F07, F10) | Sonnet | 140 671 | 14 | 5 min | terminé (rouge) | 0 |
| 2 | D2 développeur dialogue d'affectation | Sonnet | 148 691 | 23 | 8 min 30 | partiel → vert (2 specs corrigées : comptages relatifs) | 1 |
| 2 | D1 développeur grille | Sonnet | 181 142 | 28 | 10 min | terminé | 0 |
| 2 | D3 testeur déplacement/filtres | Sonnet | 119 123 | 18 | 4 min | terminé (rouge) | 0 |
| 2 | D3 développeur déplacement/filtres | Sonnet | 142 936 | 31 | 8 min 40 | terminé | 0 |
| 3 | D3 testeur congés | Sonnet | 128 444 | 18 | 5 min | terminé (rouge) | 0 |
| 3 | D3 développeur congés | Sonnet | 157 717 | 27 | 5 min | terminé (1 spec stabilisée) | 0 |
| 3 | D2 testeur tâches/baseline | Sonnet | 164 804 | 28 | 8 min 30 | terminé (rouge) | 0 |
| 3 | D2 développeur tâches/baseline | Sonnet | 185 665 | 34 | 10 min | terminé | 0 |
| 3 | D4 testeur temps/utilisation | Sonnet | 137 061 | 21 | 7 min | terminé (rouge) | 0 |
| 3 | D4 développeur temps/utilisation | Sonnet | 173 053 | 30 | 8 min 40 | terminé | 0 |
| 2b | Testeur intégration planning | Sonnet | 128 701 | 20 | 4 min 20 | terminé (rouge) | 0 |
| 2b | Développeur intégration planning | Sonnet | 151 794 | 25 | 9 min 25 | terminé | 0 |
| 3 | D1 testeur phases/vue Plan | Sonnet | 145 436 | 26 | 7 min | terminé (rouge) | 0 |
| 3 | D1 développeur phases/vue Plan | Sonnet | 208 193 | 58 | 11 min 30 | partiel → vert (2 specs corrigées : budget du projet entier) | 1 |
| 4 | Testeur rapports budget/hebdo | Sonnet | 141 764 | 24 | 8 min | terminé (rouge) | 0 |
| 4 | Développeur rapports budget/hebdo | Sonnet | 172 505 | 27 | 7 min | terminé | 0 |
| 1 | Contrôle mécanique vague 1 | Haiku | 68 208 | 9 | 1 min 50 | terminé | 0 |
| final | Contrôle mécanique final | Haiku | 72 262 | 13 | 2 min | terminé | 0 |

---

# Lot 2 de la maquette (CDC v0.2, F24 à F29) — démarré le 2026-11-27

## État courant
- Socle posé par l'orchestrateur : DroitsService et matrice H8, 3e compte simulé (Camille, cheffe de projet), modèle et service ModeleProjet (mock + migration localStorage), routes /projets/:id/gantt et /modeles, onglet Gantt. 1156 tests verts.
- Vague 5 (lot 7, F24) : 3 duos (v5-d1-planning, v5-d2-projets, v5-d3-transverse).

## Décisions lot 2
| Date | Décision | Raison |
|---|---|---|
| 2026-11-27 | Q12, Q13, Q14 : réponses par défaut appliquées (cascade sans les affectations ; matrice H8 ; seuil 10 %) | L'utilisateur a demandé de lancer avec les réponses par défaut |
| 2026-11-27 | Q15 : Resource management et Capacity planning ch. 1-5 non collectés | Décision utilisateur |
| 2026-11-27 | Socle des droits écrit par l'orchestrateur avant la vague 5 | 3 duos parallèles doivent partager la même API de droits |
| 2026-11-27 | Collection « modeles » : migration douce (état enregistré sans « modeles » → []) au lieu d'une réinitialisation | Ne pas effacer les données de démo des visiteurs du site déployé |

## Sous-agents lot 2
| Vague | Tâche | Modèle | Tokens | Actions | Durée | Résultat | Allers-retours |
|---|---|---|---|---|---|---|---|
| — | Collecte Resource planning + tracking | Haiku | 164 628 | 17 | 4 min 25 | terminé | 0 |
| — | Collecte Project scheduling | Haiku | 116 380 | 9 | 3 min | terminé | 0 |

## Bilan lot 2 (2026-11-27)
- F24 à F29 fusionnés dans main : 1511 tests front verts, back 3/3, lint propre, build sans avertissement.
- TRACE : 147 critères auto vérifiés, 16 critères manuels « à valider par l'utilisateur » (docs/CHECKLIST-MANUELLE.md, points 1 à 16).
- Contrôle Haiku final : 3 règles d'accès codées en dur relevées (planning, formulaire projet, rapport réalisé) → ramenées dans `core/auth/droits.ts` (actions `creer_affectation`, `voir_donnees_equipe`, fonction `devientChefALaCreation`) par l'orchestrateur, tests ajoutés.
- Branchement F27 sur le Gantt (`appliquerModificationTache` → `CascadeService`) fait par l'orchestrateur.
- Conflits de fusion résolus : `constantes.ts` (MODELE_NOM_MAX + ECART_REALISE_ALERTE_PCT).
- Décisions : F28-C6 membre = ses seules données ; « Enregistrer comme modèle » = droit global gerer_modeles ; phases du Gantt triées par date ; specs existants basculés de Bob vers Alice uniquement là où l'action est désormais réservée (liste dans les commits v5).

| Vague | Tâche | Modèle | Tokens | Résultat | Allers-retours |
|---|---|---|---|---|---|
| 5 | Testeurs droits planning / projets / transverses | Sonnet ×3 | 133 878 / 185 360 / 141 222 | terminé (rouge) | 0 |
| 5 | Développeurs droits planning / projets / transverses | Sonnet ×3 | 121 725 / 141 471 / 147 136 | terminé | 0 |
| 6 | Testeur + dev chemin critique (logique) | Sonnet ×2 | 110 945 / 91 366 | terminé | 0 |
| 6 | Testeur + dev Gantt | Sonnet ×2 | 147 495 / 186 518 | terminé | 0 |
| 6 | Testeur + dev planifié vs réalisé | Sonnet ×2 | 135 344 / 153 950 | terminé | 0 |
| 6 | Testeur + dev modèles | Sonnet ×2 | 147 007 / 164 900 | terminé | 0 |
| 6b | Testeur + dev cascade | Sonnet ×2 | 112 642 / 90 223 | terminé | 0 |
| final | Contrôle mécanique | Haiku | 71 027 | terminé (3 écarts corrigés) | 0 |

---

# Back-end — démarré le 2026-11-30

## État courant
- Plan : docs/PLAN-BACK-END.md (vagues B0 à B3). Contrats : docs/CONTRATS-API.md. R1 à R5 validés par l'utilisateur (réponses par défaut).
- Vague B0 (socle) : scout de stack .NET puis duo testeur + développeur, dans le dépôt principal (un seul duo).

## Décisions back
| Date | Décision | Raison |
|---|---|---|
| 2026-11-30 | PostgreSQL en conteneur partout (dev, tests via Testcontainers, prod) | Demande utilisateur ; Docker 25 + Compose v2 présents |
| 2026-11-30 | snake_case (EFCore.NamingConventions), énumérations en texte, jsonb pour baselines et modèles, `integer[]` pour les jours ouvrés | Lisibilité de la base, fidélité au front |
| 2026-11-30 | Suppressions en `Restrict` en B0 | Règles de suppression à décider côté métier (B5) |

## Vague B0 terminée (2026-11-30)
- 17 entités, configuration EF (snake_case, énumérations en texte, jsonb, integer[], liaisons), migration `Initial`, `Database:MigrerAuDemarrage`, `/api/health` avec contrôle de la base, ProblemDetails (500/404), endpoint `/api/test/erreur` en environnement Testing seulement.
- Vérifié par l'orchestrateur : `dotnet build` 0 avertissement, `dotnet format` propre, `dotnet test` vert (3 unitaires + 75 intégration) **avec le conteneur de dev arrêté** ; B0-C1 vérifié à la main (données conservées après down/up).
- Décisions : index `lower(email)` / `lower(nom)` ajoutés à la main dans la migration (EF ne modélise pas les index d'expression, à remettre si la migration est régénérée) ; `HistoriqueMigrationsRepository` (API interne Npgsql, EF1001) pour garder les colonnes `MigrationId`/`ProductVersion` malgré le snake_case ; tests unitaires d'authentification passés en environnement Testing (orchestrateur) pour ne plus dépendre de la base de dev.

| Vague | Tâche | Modèle | Tokens | Résultat | Allers-retours |
|---|---|---|---|---|---|
| B0 | Scout stack .NET + PostgreSQL | Sonnet | 89 802 | terminé | 0 |
| B0 | Testeur socle | Sonnet | 151 165 | terminé (rouge) | 0 |
| B0 | Développeur socle | Sonnet | 171 916 | terminé | 0 |

## Vague B1 terminée (2026-11-30)
- Socle orchestrateur (droits, cookie, identité de test, base de contrôleur), puis 4 duos en parallèle dans des worktrees : D1 auth/comptes, D2 référentiels, D3 projets, D4 planning. Fusion sans conflit ; retouches : retrait de `[Produces]` sur la base (erreurs en `application/problem+json`, repéré par D4), suppression du contournement de D4, nom d'entité `Parametres` qualifié, un test D1 contradictoire corrigé.
- Contrôle Haiku : build 0 avertissement, format propre, 541/541 verts sur 2 passages, 0 paquet vulnérable, aucun rôle en dur, tous les contrôleurs héritent de `ControleurPlanif`.
- Vérifié en réel sur la base de dev : migration `Comptes`, admin par défaut haché, 403 avant changement de mot de passe, 200 après.
- Choix retenus : compte créé par l'admin sans changement obligatoire (seule la réinitialisation l'impose) ; FK `comptes.personne_id` en `Restrict` ; un chef peut céder son projet ; suppression d'un projet non vide → 409.
- Incident : coupure réseau, 3 développeurs relancés depuis leur transcript sans perte.

| Vague | Agent | Modèle | Tokens | Statut | Relances |
|---|---|---|---|---|---|
| B1 | Testeur D1 auth | Sonnet | 128 201 | terminé (rouge) | 0 |
| B1 | Testeur D2 référentiels | Sonnet | 138 928 | terminé (rouge) | 0 |
| B1 | Testeur D3 projets | Sonnet | 161 245 | terminé (rouge) | 0 |
| B1 | Testeur D4 planning | Sonnet | 136 306 | terminé (rouge) | 0 |
| B1 | Développeur D1 | Sonnet | 201 808 | terminé | 1 (réseau) |
| B1 | Développeur D2 | Sonnet | 179 276 | terminé | 1 (réseau) |
| B1 | Développeur D3 | Sonnet | 186 042 | terminé | 1 (réseau) |
| B1 | Développeur D4 | Sonnet | 151 888 | terminé | 0 |
| B1 | Contrôle mécanique | Haiku | 73 089 | terminé | 0 |

## Vague B2 terminée et B3 presque terminée (2026-11-30, fin de journée)

### Où on en est
- **B2 (front branché sur l'API)** : fusionné. Mode `mocks` par défaut (GitHub Pages inchangé), mode `api` via `npm run start:api` (relais `/api` → `127.0.0.1:5099`). 18 services HTTP, connexion par formulaire, mot de passe obligatoire, écran Comptes (admin), redirection sur 401 / 403. 1757 tests front verts.
- **Parcours réel vérifié dans le navigateur** (front `api` + API + PostgreSQL de dev avec jeu de démo) : connexion admin, planning, projets, fiche projet (Plan, Gantt), modification de projet, approbation de congé, saisie des temps, rapports, comptes (lier une fiche, créer un compte), connexion en membre (menus et montants masqués). Bug corrigé : Temps, formulaire de congé et « Mon planning » cherchaient la fiche par e-mail (ad3c9e9).
- **B3** :
  - jeu de démo chargé par le serveur au premier démarrage (12 personnes, 6 projets, dates relatives ; comptes `camille` / `bob` si `MOT_DE_PASSE_COMPTES_DEMO`) — fusionné ;
  - conteneurs (`backend/Dockerfile`, `frontend/Dockerfile`, `frontend/nginx.conf`, `docker-compose.yml`, `docs/INSTALLATION.md`) — fusionnés, essai `compose up` fait par l'agent (sans jeu de démo à ce moment-là) ;
  - revue de sécurité : 0 critique, 4 élevés + 1 moyen corrigés (sessions invalidées au changement de compte, limitation par IP, bornes d'entrée, énumérations, congé modifié → repasse en attente, journaux de sécurité, en-têtes) — **fusion en cours** (conflit `Program.cs` résolu, tests back en cours, merge pas encore commité).

### Base de dev (conteneur `vicentapp-postgres-1`)
- Compte `admin` (mot de passe de dev de `appsettings.Development.json`), lié à la fiche « Alice Admin » ; compte membre `bob` créé pendant le parcours.

### Reste à faire
1. Finir la fusion sécurité : tests back verts → commit du merge.
2. Contrôle Haiku final (front + back).
3. Essai complet `docker compose up -d` sur base vierge avec jeu de démo (B3-C3), puis `down -v`.
4. TRACE : critères B2-C1..C8 et B3-C1..C5.
5. Décisions métier laissées ouvertes : périmètre des chefs (congés maladie visibles), auto-approbation d'un chef, CSRF « même site », compte créé par l'admin sans changement obligatoire.
6. Pousser sur GitHub (déclenche le déploiement Pages, qui reste en mode maquette).

| Vague | Agent | Modèle | Tokens | Statut |
|---|---|---|---|---|
| B2 | Testeur auth front | Sonnet | 159 549 | terminé |
| B2 | Développeur auth front | Sonnet | 180 993 | terminé |
| B2 | Testeur services HTTP | Sonnet | 118 330 | terminé |
| B2 | Développeur services HTTP | Sonnet | 102 866 | terminé |
| B3 | Testeur jeu de démo | Sonnet | 146 526 | terminé |
| B3 | Développeur jeu de démo | Sonnet | 157 055 | terminé (2 tests corrigés par l'orchestrateur) |
| B3 | Conteneurisation | Sonnet | 119 270 | terminé |
| B3 | Revue de sécurité | Sonnet | 160 150 | terminé |
| B3 | Correctifs de sécurité | Sonnet | 266 293 | terminé |

## Vagues B2 et B3 terminées (2026-12-01)
- Fusion des correctifs de sécurité (65eb6aa) : 617 + 10 tests back verts (deux échecs nocturnes dus à la mise en veille de la machine, verts à la relance).
- Essai `docker compose up -d --build` complet (projet `planif-essai`, base vierge) : jeu de démo chargé, comptes de démo créés, accueil et `/api/health` via Nginx, en-têtes de sécurité, connexion admin → changement imposé → planning rempli ; puis `down -v`.
- Contrôle Haiku : lint OK, builds maquette et api-production OK, 1757 tests front et 627 back verts, 0 vulnérabilité npm et NuGet, aucun `.env` versionné.
- TRACE : B2-C1..C8 et B3-C1..C5 vérifiés.
- Reste : décisions métier ouvertes (périmètre des chefs, auto-approbation, CSRF même site, changement de mot de passe des comptes créés par l'admin), validation par l'utilisateur, push (déploie la maquette Pages, inchangée).
