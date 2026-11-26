# Planif — application de gestion de projet et de capacité

> Version 0.1 du 2026-11-26. Statut : brouillon à valider.
> Sources d'inspiration : [docs/sources-float/float-guides.md](docs/sources-float/float-guides.md) (guides publics de Float : Capacity planning ch. 6, Project planning ch. 1 à 5).

## 1. Vision

Les chefs de projet n'ont pas de vue fiable de qui travaille sur quoi, ni de qui est surchargé ou disponible dans les semaines à venir. Planif s'adresse aux équipes qui travaillent par projets (chefs de projet, responsables d'équipe, membres). Elle réunit au même endroit le planning de l'équipe en heures par jour, la capacité réelle de chacun (après congés et jours fériés) et l'avancement des projets (phases, jalons, budget).

Cette première version est une **maquette front Angular fonctionnelle** : tous les écrans fonctionnent sur des données simulées côté front. Il n'y a pas d'appel au back.

## 2. Périmètre

**Dans le périmètre de la version en cours (maquette front) :**
- Socle front : navigation, authentification Entra ID simulée (déjà en place), couche de services mockés.
- Référentiels : personnes, profils métier et compétences, projets, paramètres (semaine de travail, lieux, jours fériés).
- Planning d'équipe : grille personnes × jours, affectations confirmées et provisoires, capacité, taux d'utilisation, glisser-déposer, filtres.
- Projets détaillés : phases, jalons, tâches, dépendances, vue « Plan de projet », baseline.
- Congés (saisie et approbation) et saisie des temps réalisés.
- Rapports : utilisation, budget de projet, rapport d'avancement hebdomadaire.

**Hors périmètre (lot visé si connu) :**
- API .NET métier et persistance SQLite/PostgreSQL : lot ultérieur « Back-end », après la maquette.
- Vraie authentification Entra ID (MSAL) : lot ultérieur « Auth réelle ».
- Gestion fine des droits par rôle : en attente de décision (question Q1).
- Notifications (e-mail, Slack, mobile), synchronisation avec un agenda externe : non planifié.
- Modèles de plans réutilisables, registre des risques, matrice RACI, journal des changements : non planifié.
- Export PDF / Excel : non planifié.
- Planification Agile en sprints et story points : non planifié (l'unité retenue est l'heure par jour).
- Version mobile (largeur < `LARGEUR_MIN_PX`) et multilingue : non planifié.

## 3. Contraintes et stack

- **Front :** Angular 22 (composants standalone, signals), TypeScript 6, SCSS, Angular Material pour les composants génériques (formulaires, dialogues, tableaux, menus). La grille de planning est un composant maison.
- **Back (existant, hors périmètre de la maquette) :** .NET 10, EF Core SQLite (migration PostgreSQL prévue), authentification Entra ID simulée par l'en-tête `X-Fake-User`.
- **Services réseau :** chaque service métier est une classe abstraite (contrat) avec une implémentation mock en mémoire, fournie par injection de dépendances. Le remplacement par une implémentation HTTP ne doit modifier aucun composant.
- **Tests :** Vitest (déjà configuré, `ng test`). Lint : ESLint avec angular-eslint (à installer au lot 1). Tests de bout en bout : Playwright (à proposer, question Q8).
- **Contraintes non fonctionnelles :**
  - Navigateurs : 2 dernières versions de Chrome, Edge et Firefox.
  - Écran : desktop, largeur ≥ `LARGEUR_MIN_PX`.
  - Langue de l'interface : français. Dates au format `JJ/MM/AAAA`, semaine commençant le lundi.
  - Performance : le planning de `PERF_NB_PERSONNES` personnes sur `PERF_NB_JOURS` jours s'affiche en moins de `PERF_RENDU_MAX_MS`.
  - Accessibilité : contraste WCAG 2.1 AA sur les textes, toutes les actions accessibles au clavier sauf le glisser-déposer, qui a une alternative par formulaire.

## 4. Paramètres et valeurs de référence

Seule source de ces valeurs. Les features y renvoient par leur nom.

| Constante | Valeur | Unité | Usage |
|---|---|---|---|
| `JOURS_OUVRES` | lundi à vendredi | — | Semaine de travail par défaut (F06) |
| `HEURES_JOUR_DEFAUT` | 7 | h/jour | Capacité d'une personne sans valeur propre (F04, F08) — *Hypothèse H2* |
| `TAUX_UTILISATION_CIBLE` | 80 | % | Taux cible, sert à la capacité nette (F08) |
| `SEUIL_SOUS_UTILISATION` | 50 | % | En dessous : personne sous-utilisée (F08) — *Hypothèse H3* |
| `HEURES_AFFECTATION_MIN` | 0,25 | h/jour | Pas et minimum d'une affectation (F09) |
| `HEURES_AFFECTATION_MAX` | 24 | h/jour | Maximum d'une affectation (F09) |
| `LONGUEUR_NOM_MAX` | 200 | caractères | Nom de personne, projet, phase, tâche |
| `LONGUEUR_NOTE_MAX` | 2000 | caractères | Notes et descriptions |
| `NB_COULEURS_PROJET` | 12 | couleurs | Palette des projets (F05) |
| `MOCK_LATENCE_MS` | 300 | ms | Latence simulée de chaque appel mock (F02) |
| `MOCK_CLE_STOCKAGE` | `planif.mock-db.v1` | — | Clé localStorage des données mock (F02) |
| `SEED_NB_PERSONNES` | 12 | personnes | Jeu de démonstration (F02) |
| `SEED_NB_PROJETS` | 6 | projets | Jeu de démonstration (F02) |
| `VUE_SEMAINE_JOURS` | 7 | jours | Colonnes de la vue Semaine (F07) |
| `VUE_MOIS_JOURS` | nombre de jours du mois | jours | Colonnes de la vue Mois (F07) |
| `RECHERCHE_DEBOUNCE_MS` | 250 | ms | Délai avant filtrage par recherche texte (F04, F12) |
| `DEVISE` | EUR | — | Affichage des montants (F05, F21) — *Hypothèse H4* |
| `LARGEUR_MIN_PX` | 1280 | px | Largeur d'écran supportée |
| `PERF_NB_PERSONNES` | 50 | personnes | Seuil de performance du planning |
| `PERF_NB_JOURS` | 31 | jours | Seuil de performance du planning |
| `PERF_RENDU_MAX_MS` | 1000 | ms | Seuil de performance du planning |

## 5. Features

Convention : la **logique** (calculs, validations, services) est vérifiée en `auto` par des tests unitaires. Le **rendu** (couleurs, mise en page, glisser-déposer visuel) est vérifié en `manuelle`. Tous les messages entre guillemets sont à afficher tels quels.

---

### F01 — Socle de l'application et navigation
**Objectif :** donner accès à tous les modules depuis une navigation stable.
**User story :** En tant qu'utilisateur connecté, je veux une barre de navigation latérale afin d'aller d'un module à l'autre en un clic.
**Dépendances :** F03
**Priorité :** Indispensable
**Critères d'acceptation :**
| ID | Critère (mesurable) | Vérification |
|---|---|---|
| F01-C1 | Étant donné un utilisateur connecté, quand il ouvre l'application, alors une barre latérale affiche dans cet ordre : « Planning », « Projets », « Personnes », « Congés », « Temps », « Rapports », « Paramètres ». | auto |
| F01-C2 | Quand l'utilisateur clique un élément de la barre, alors l'URL devient respectivement `/planning`, `/projets`, `/personnes`, `/conges`, `/temps`, `/rapports`, `/parametres` et l'élément est marqué actif (`aria-current="page"`). | auto |
| F01-C3 | Quand l'utilisateur ouvre `/`, alors il est redirigé vers `/planning`. | auto |
| F01-C4 | Quand l'utilisateur ouvre une URL inconnue, alors il est redirigé vers `/planning`. | auto |
| F01-C5 | L'en-tête affiche le nom de l'utilisateur connecté et un bouton « Déconnexion ». | auto |
| F01-C6 | Le thème Angular Material est appliqué et la mise en page s'inspire de Float : barre latérale à icônes à gauche, contenu à droite, sans défilement horizontal de la page à `LARGEUR_MIN_PX`. | manuelle |
**Cas limites et erreurs :** chargement paresseux de chaque module ; une erreur de chargement d'un module affiche « Impossible de charger cette page. Réessayez. ».
**Hors périmètre :** barre latérale repliable, responsive mobile.

---

### F02 — Couche de services mockés et données de démonstration
**Objectif :** faire fonctionner toute la maquette sans back, en gardant des contrats de service réutilisables pour le futur back.
**User story :** En tant que développeur, je veux des services mock interchangeables avec des services HTTP afin de brancher le back plus tard sans toucher aux écrans.
**Dépendances :** aucune
**Priorité :** Indispensable
**Critères d'acceptation :**
| ID | Critère (mesurable) | Vérification |
|---|---|---|
| F02-C1 | Chaque service métier (personnes, projets, phases, jalons, tâches, affectations, congés, temps, paramètres) est un contrat abstrait avec une implémentation mock fournie dans `app.config.ts` ; aucun composant n'importe une implémentation mock. | auto |
| F02-C2 | Chaque méthode mock renvoie un `Observable` (ou une `Promise`) résolu après `MOCK_LATENCE_MS` (± 10 %). | auto |
| F02-C3 | Au premier lancement (rien sous `MOCK_CLE_STOCKAGE`), le jeu de démonstration contient `SEED_NB_PERSONNES` personnes, `SEED_NB_PROJETS` projets, au moins 2 phases et 1 jalon par projet, des affectations sur les 4 semaines autour de la date du jour, au moins 1 congé confirmé et 1 provisoire, au moins 1 personne en surallocation et 1 sous-utilisée cette semaine. | auto |
| F02-C4 | Toute écriture (création, modification, suppression) est enregistrée sous `MOCK_CLE_STOCKAGE` et retrouvée après rechargement de la page. | auto |
| F02-C5 | Dans Paramètres, le bouton « Réinitialiser les données de démonstration », après confirmation, remplace les données par le jeu initial. | auto |
| F02-C6 | Les identifiants sont des UUID générés côté mock ; les dates sont des chaînes ISO `AAAA-MM-JJ`. | auto |
| F02-C7 | Un mode de simulation d'erreur (activé par un paramètre de test) fait échouer l'appel ; l'écran appelant affiche alors une notification « Une erreur est survenue. Réessayez. » et ne perd pas la saisie en cours. | auto |
**Cas limites et erreurs :** localStorage indisponible ou plein → les données restent en mémoire pour la session et un bandeau affiche « Les modifications ne seront pas conservées après rechargement. ». Contenu stocké illisible → réinitialisation au jeu initial.
**Hors périmètre :** implémentations HTTP, synchronisation multi-onglets.
**Notes pour l'implémentation :** les contrats suivent la forme REST prévue (`list`, `get`, `create`, `update`, `delete`) pour faciliter la future implémentation HTTP. Les données de démonstration sont relatives à la date du jour pour que la maquette reste vivante.

---

### F03 — Authentification Entra ID simulée *(existant)*
**Objectif :** reproduire le parcours de connexion Entra ID sans dépendre d'Azure.
**User story :** En tant qu'utilisateur, je veux choisir un compte de démonstration afin d'entrer dans l'application comme le ferait un compte Microsoft.
**Dépendances :** aucune
**Priorité :** Indispensable
**Critères d'acceptation :**
| ID | Critère (mesurable) | Vérification |
|---|---|---|
| F03-C1 | Étant donné un utilisateur non connecté, quand il ouvre une page protégée, alors il est redirigé vers `/login?returnUrl=<page demandée>`. | auto |
| F03-C2 | Quand il choisit un compte sur `/login`, alors il est connecté et redirigé vers `returnUrl` (ou `/planning` si absent). | auto |
| F03-C3 | La session survit au rechargement de l'onglet (sessionStorage) et disparaît après « Déconnexion », qui renvoie vers `/login`. | auto |
| F03-C4 | Chaque requête HTTP sortante porte les en-têtes `Authorization: Bearer <jeton factice>` et `X-Fake-User: <objectId>`. | auto |
| F03-C5 | Les comptes proposés correspondent à des personnes du jeu de démonstration (même nom, même e-mail) pour que « Mon planning » ait un sens. | auto |
**Cas limites et erreurs :** identifiant de compte inconnu → reste sur `/login`.
**Hors périmètre :** MSAL, MFA, gestion des jetons expirés.
**Notes pour l'implémentation :** déjà livré dans `frontend/src/app/core/auth/`. Reste à faire : aligner les comptes avec le jeu de démonstration (F03-C5) et la redirection par défaut vers `/planning`.

---

### F04 — Gestion des personnes
**Objectif :** disposer d'un annuaire des ressources planifiables avec leurs compétences et leur capacité.
**User story :** En tant que chef de projet, je veux consulter et filtrer les personnes par compétence, équipe et lieu afin de trouver la bonne ressource.
**Dépendances :** F01, F02, F23
**Priorité :** Indispensable
**Critères d'acceptation :**
| ID | Critère (mesurable) | Vérification |
|---|---|---|
| F04-C1 | La page Personnes liste toutes les personnes actives avec : avatar (initiales), nom, rôle, équipe, lieu, tags, heures/jour. Tri par défaut : nom croissant. | auto |
| F04-C2 | Une recherche texte filtre sur nom, rôle et tags (insensible à la casse et aux accents) après `RECHERCHE_DEBOUNCE_MS`. | auto |
| F04-C3 | Des filtres par équipe, lieu et tag se cumulent (ET entre filtres de types différents, OU entre valeurs d'un même filtre). | auto |
| F04-C4 | Le formulaire de création/modification contient : nom (obligatoire, ≤ `LONGUEUR_NOM_MAX`), e-mail (obligatoire, format e-mail, unique), profil et compétences (*précisés par F23-C4*), équipe, lieu (liste des lieux de F06), heures/jour (défaut `HEURES_JOUR_DEFAUT`, entre 0,5 et 24), taux horaire en `DEVISE` (≥ 0, facultatif), type « Salarié » ou « Freelance ». | auto |
| F04-C5 | E-mail déjà utilisé → message sous le champ « Cet e-mail est déjà utilisé. » et enregistrement bloqué. | auto |
| F04-C6 | « Archiver » une personne la retire du planning et des listes de sélection sans supprimer ses affectations passées ; un filtre « Afficher les archivés » la fait réapparaître. | auto |
| F04-C7 | Liste vide après filtrage → « Aucune personne ne correspond à ces filtres. » et un bouton « Effacer les filtres ». | auto |
**Cas limites et erreurs :** heures/jour hors bornes → « Saisissez une valeur entre 0,5 et 24. ».
**Hors périmètre :** import CSV, photos de profil, suppression définitive.

---

### F05 — Gestion des projets (liste et fiche)
**Objectif :** voir tous les projets, leur état et leur budget d'un coup d'œil.
**User story :** En tant que chef de projet, je veux une liste des projets codés par couleur avec leur avancement budgétaire afin de repérer les projets à risque.
**Dépendances :** F01, F02
**Priorité :** Indispensable
**Critères d'acceptation :**
| ID | Critère (mesurable) | Vérification |
|---|---|---|
| F05-C1 | La page Projets liste les projets avec : pastille de couleur, nom, client, chef de projet, statut, date de début, date de fin, budget, % du budget planifié. | auto |
| F05-C2 | Statuts possibles : « Provisoire », « Confirmé », « Terminé », « Archivé ». Filtre par statut ; par défaut, les archivés sont masqués. | auto |
| F05-C3 | Le formulaire contient : nom (obligatoire, ≤ `LONGUEUR_NOM_MAX`, unique parmi les non archivés), client, couleur (une des `NB_COULEURS_PROJET` couleurs), chef de projet (personne), statut, dates de début et de fin (fin ≥ début), type de budget (« Aucun », « Heures », « Montant »), valeur du budget (≥ 0), facturable (oui/non), description (≤ `LONGUEUR_NOTE_MAX`). | auto |
| F05-C4 | % du budget planifié = heures planifiées sur le projet / budget en heures (type « Heures ») ou Σ(heures planifiées × taux horaire de la personne) / budget montant (type « Montant »), arrondi à l'entier. Type « Aucun » → « — ». | auto |
| F05-C5 | Date de fin antérieure au début → « La date de fin doit être postérieure ou égale à la date de début. ». | auto |
| F05-C6 | Cliquer un projet ouvre sa fiche `/projets/:id` avec les onglets « Plan », « Tâches », « Budget », « Baseline ». | auto |
| F05-C7 | Les pastilles et barres de % utilisent la couleur du projet ; une barre au-delà de 100 % est rouge. | manuelle |
**Cas limites et erreurs :** projet introuvable (`/projets/<id inconnu>`) → « Ce projet n'existe pas ou a été archivé. » et lien vers la liste.
**Hors périmètre :** clients comme entité à part entière, modèles de projet.

---

### F06 — Paramètres de travail, lieux et jours fériés
**Objectif :** définir le calendrier de travail qui sert au calcul de capacité.
**User story :** En tant qu'administrateur, je veux régler la semaine de travail, le taux cible et les jours fériés par lieu afin que la capacité affichée soit réaliste.
**Dépendances :** F01, F02
**Priorité :** Indispensable
**Critères d'acceptation :**
| ID | Critère (mesurable) | Vérification |
|---|---|---|
| F06-C1 | La page Paramètres permet de cocher les jours ouvrés (défaut `JOURS_OUVRES`), de saisir les heures/jour par défaut (défaut `HEURES_JOUR_DEFAUT`) et le taux d'utilisation cible (défaut `TAUX_UTILISATION_CIBLE`, entre 1 et 100). | auto |
| F06-C2 | Gestion des lieux : créer, renommer, supprimer un lieu. Suppression refusée si une personne y est rattachée : « Ce lieu est utilisé par N personne(s). ». | auto |
| F06-C3 | Gestion des jours fériés par lieu : date et libellé. Le jeu de démonstration contient les 11 jours fériés français de l'année en cours et de la suivante pour le lieu « France ». | auto |
| F06-C4 | Un jour férié ajouté au même lieu à une date déjà fériée est refusé : « Un jour férié existe déjà à cette date pour ce lieu. ». | auto |
| F06-C5 | Toute modification des paramètres est prise en compte par le planning et les rapports sans recharger la page. | auto |
**Cas limites et erreurs :** aucun jour ouvré coché → « Cochez au moins un jour ouvré. ».
**Hors périmètre :** calendriers de travail individuels (temps partiel par jour de la semaine), import iCal.

---

### F07 — Grille de planning d'équipe (affichage)
**Objectif :** voir en un écran qui travaille sur quoi, jour par jour.
**User story :** En tant que chef de projet, je veux une grille personnes × jours avec les affectations colorées afin de visualiser la charge de l'équipe.
**Dépendances :** F04, F05, F06, F08
**Priorité :** Indispensable
**Critères d'acceptation :**
| ID | Critère (mesurable) | Vérification |
|---|---|---|
| F07-C1 | La page Planning affiche une ligne par personne active (avatar, nom, rôle, tags) et une colonne par jour ; deux vues : « Semaine » (`VUE_SEMAINE_JOURS` colonnes) et « Mois » (`VUE_MOIS_JOURS` colonnes). Vue par défaut : Semaine contenant la date du jour. | auto |
| F07-C2 | Boutons « Précédent », « Suivant » (décalage d'une semaine ou d'un mois) et « Aujourd'hui » ; l'en-tête affiche la période (ex. « 23 – 29 nov. 2026 »). | auto |
| F07-C3 | Chaque affectation est un bloc couvrant ses jours, affichant le nom du projet, le libellé de la tâche s'il existe et « X h/j ». Plusieurs affectations le même jour sont empilées sans se chevaucher. | auto |
| F07-C4 | Chaque ligne affiche le total « heures planifiées / capacité » de la période visible et le taux d'utilisation en % (calculs de F08). | auto |
| F07-C5 | Les jours non ouvrés sont grisés ; les jours fériés affichent leur libellé au survol de l'en-tête ; les congés sont des blocs hachurés « Congé » ; la colonne du jour est mise en évidence. | manuelle |
| F07-C6 | Rendu inspiré de l'écran Schedule de Float : blocs aux couleurs du projet, % en rouge si > 100 %, en orange si < `SEUIL_SOUS_UTILISATION`. | manuelle |
| F07-C7 | Avec `PERF_NB_PERSONNES` personnes et `PERF_NB_JOURS` jours affichés, le rendu initial prend moins de `PERF_RENDU_MAX_MS` (mesuré hors latence mock). | auto |
| F07-C8 | Aucune personne active → « Aucune personne à planifier. Ajoutez des personnes dans l'onglet Personnes. ». | auto |
**Cas limites et erreurs :** affectation qui commence avant ou finit après la période visible → bloc tronqué au bord, avec un indicateur de continuité.
**Hors périmètre :** vue par trimestre, regroupement par projet (couvert par F15).

---

### F08 — Calcul de capacité et d'utilisation
**Objectif :** calculer de façon fiable et testable la capacité et la charge de chaque personne.
**User story :** En tant que chef de projet, je veux connaître la capacité réelle et le taux d'utilisation de chacun afin d'éviter la surcharge et la sous-utilisation.
**Dépendances :** F02, F04, F06
**Priorité :** Indispensable
**Critères d'acceptation :**
| ID | Critère (mesurable) | Vérification |
|---|---|---|
| F08-C1 | Capacité brute d'une personne pour un jour = ses heures/jour si le jour est ouvré, non férié pour son lieu et sans congé ; 0 sinon. Un congé partiel de N heures réduit la capacité de N heures (minimum 0). | auto |
| F08-C2 | Capacité nette = capacité brute × `TAUX_UTILISATION_CIBLE` / 100. Exemple de référence : 8 personnes à 6 h/j sur 5 jours avec un taux de 80 % → capacité brute 240 h, nette 192 h. | auto |
| F08-C3 | Heures planifiées d'un jour = somme des h/j des affectations de la personne couvrant ce jour, en ne comptant que les jours ouvrés non fériés et sans congé total. Les affectations provisoires sont comptées à part (planifié confirmé / planifié provisoire). | auto |
| F08-C4 | Taux d'utilisation d'une période = heures planifiées confirmées / capacité brute × 100, arrondi à l'entier ; capacité 0 → « — ». | auto |
| F08-C5 | Statut d'un jour : « Surallocation » si planifié confirmé > capacité brute ; statut d'une période : « Surallocation » si au moins un jour l'est, « Sous-utilisation » si taux < `SEUIL_SOUS_UTILISATION`, sinon « Normal ». | auto |
| F08-C6 | Les calculs sont des fonctions pures sans dépendance Angular, couvertes par des tests incluant : semaine normale, jour férié, congé total, congé partiel, temps partiel (4 h/j), affectation à cheval sur deux périodes, deux affectations le même jour. | auto |
**Cas limites et erreurs :** personne archivée → exclue des totaux d'équipe ; affectation de 0 jour ouvré (uniquement sur un week-end) → 0 h planifiée.
**Hors périmètre :** vélocité, story points, capacité par sprint.

---

### F09 — Créer, modifier et supprimer une affectation
**Objectif :** planifier le travail d'une personne sur un projet directement depuis la grille.
**User story :** En tant que chef de projet, je veux créer une affectation en cliquant dans la grille afin de planifier une personne en quelques secondes.
**Dépendances :** F07
**Priorité :** Indispensable
**Critères d'acceptation :**
| ID | Critère (mesurable) | Vérification |
|---|---|---|
| F09-C1 | Un clic sur une cellule vide ouvre le dialogue « Nouvelle affectation » prérempli avec la personne et la date (début = fin = jour cliqué). | auto |
| F09-C2 | Champs : personne (obligatoire), projet (obligatoire, projets non archivés), phase (facultative, phases du projet), tâche (facultative, tâches du projet ou libellé libre ≤ `LONGUEUR_NOM_MAX`), date de début et de fin (obligatoires, fin ≥ début), heures/jour (obligatoire, entre `HEURES_AFFECTATION_MIN` et `HEURES_AFFECTATION_MAX`, pas de `HEURES_AFFECTATION_MIN`), statut (« Confirmée » par défaut, ou « Provisoire »), note (≤ `LONGUEUR_NOTE_MAX`). | auto |
| F09-C3 | Le dialogue affiche en direct le total d'heures (h/j × jours ouvrés de la personne sur la période) et un avertissement « Cette affectation met <nom> en surallocation le <date>. » si au moins un jour le devient. L'avertissement ne bloque pas l'enregistrement. | auto |
| F09-C4 | Un clic sur un bloc existant ouvre le même dialogue en modification avec un bouton « Supprimer » ; la suppression demande confirmation « Supprimer cette affectation ? ». | auto |
| F09-C5 | Après enregistrement ou suppression, la grille et les totaux sont mis à jour sans recharger la page, et une notification « Affectation enregistrée. » ou « Affectation supprimée. » s'affiche pendant 3 s. | auto |
| F09-C6 | Heures hors bornes → « Saisissez une valeur entre 0,25 et 24 heures. » ; dates incohérentes → message de F05-C5. | auto |
**Cas limites et erreurs :** affectation hors des dates du projet → avertissement non bloquant « Cette affectation sort des dates du projet. ». Échec d'enregistrement → le dialogue reste ouvert avec la saisie (F02-C7).
**Hors périmètre :** affectations récurrentes, répartition automatique d'un total d'heures.

---

### F10 — Affectations provisoires
**Objectif :** préparer un planning sans engager les personnes.
**User story :** En tant que chef de projet, je veux poser des affectations provisoires afin de simuler un planning avant de le confirmer.
**Dépendances :** F09
**Priorité :** Important
**Critères d'acceptation :**
| ID | Critère (mesurable) | Vérification |
|---|---|---|
| F10-C1 | Une affectation provisoire n'entre pas dans le taux d'utilisation (F08-C4) ; la ligne de la personne affiche « + X h provisoires » si X > 0. | auto |
| F10-C2 | Le menu contextuel d'un bloc provisoire propose « Confirmer », qui le passe en « Confirmée » sans ouvrir le dialogue. | auto |
| F10-C3 | Un interrupteur « Afficher les provisoires » (activé par défaut) masque ou affiche les blocs provisoires. | auto |
| F10-C4 | Un bloc provisoire est rendu avec un contour en pointillés de la couleur du projet et un fond clair, comme sur les captures de Float. | manuelle |
**Cas limites et erreurs :** projet au statut « Provisoire » → toutes ses nouvelles affectations sont provisoires par défaut.
**Hors périmètre :** scénarios de planning multiples.

---

### F11 — Déplacer des affectations
**Objectif :** réorganiser le planning rapidement quand les priorités changent.
**User story :** En tant que chef de projet, je veux déplacer une ou plusieurs affectations afin de replanifier sans tout ressaisir.
**Dépendances :** F09
**Priorité :** Important
**Critères d'acceptation :**
| ID | Critère (mesurable) | Vérification |
|---|---|---|
| F11-C1 | Glisser un bloc horizontalement décale ses dates de N jours calendaires (durée conservée) ; le glisser sur une autre ligne change la personne. | manuelle |
| F11-C2 | La fonction de décalage (affectation, N jours, nouvelle personne facultative) produit les nouvelles dates et ne modifie pas les h/j ; N peut être négatif. | auto |
| F11-C3 | Ctrl+clic sélectionne plusieurs blocs ; l'action « Décaler la sélection… » demande un nombre de jours (entier entre -365 et 365) et décale tous les blocs sélectionnés. | auto |
| F11-C4 | Une poignée sur le bord droit d'un bloc permet d'allonger ou raccourcir sa date de fin (fin ≥ début). | manuelle |
| F11-C5 | Après un déplacement, une notification « Affectation déplacée. » propose « Annuler », qui restaure l'état précédent pendant 5 s. | auto |
**Cas limites et erreurs :** déposer sur une personne archivée ou hors de la grille → aucun changement.
**Hors périmètre :** déplacement groupé des phases et jalons (couvert par F13 si décidé, question Q6).

---

### F12 — Filtres du planning
**Objectif :** réduire la grille aux personnes et projets utiles.
**User story :** En tant que chef de projet, je veux filtrer le planning par projet, équipe, tag ou lieu afin de me concentrer sur mon périmètre.
**Dépendances :** F07
**Priorité :** Important
**Critères d'acceptation :**
| ID | Critère (mesurable) | Vérification |
|---|---|---|
| F12-C1 | Filtres disponibles : recherche par nom (après `RECHERCHE_DEBOUNCE_MS`), projet, équipe, lieu, tag, statut de charge (Surallocation / Sous-utilisation / Normal). Combinaison identique à F04-C3. | auto |
| F12-C2 | Le filtre projet n'affiche que les personnes ayant au moins une affectation sur ce projet dans la période visible, et ne montre que ces affectations. | auto |
| F12-C3 | « Mon planning » n'affiche que la ligne de l'utilisateur connecté (rapprochement par e-mail). | auto |
| F12-C4 | Les filtres actifs sont conservés dans l'URL (paramètres de requête) et restaurés au rechargement. | auto |
**Cas limites et erreurs :** aucun résultat → « Aucune personne ne correspond à ces filtres. » et « Effacer les filtres ».
**Hors périmètre :** filtres enregistrés nommés.

---

### F13 — Phases et jalons d'un projet
**Objectif :** structurer un projet dans le temps et marquer ses échéances clés.
**User story :** En tant que chef de projet, je veux découper mon projet en phases datées et poser des jalons afin de suivre les grandes étapes.
**Dépendances :** F05
**Priorité :** Important
**Critères d'acceptation :**
| ID | Critère (mesurable) | Vérification |
|---|---|---|
| F13-C1 | Dans la fiche projet, l'utilisateur crée, modifie et supprime des phases : nom (obligatoire, ≤ `LONGUEUR_NOM_MAX`), dates de début et de fin (fin ≥ début), couleur (défaut : couleur du projet), budget en heures facultatif. | auto |
| F13-C2 | Phase sortant des dates du projet → avertissement non bloquant « Cette phase sort des dates du projet. ». | auto |
| F13-C3 | L'utilisateur crée, modifie et supprime des jalons : nom (obligatoire), date (obligatoire), statut (« À venir », « Atteint », « Manqué »). Un jalon « À venir » dont la date est passée est affiché « En retard ». | auto |
| F13-C4 | Supprimer une phase utilisée par des affectations ou tâches demande confirmation « Cette phase est utilisée par N élément(s). Ils seront détachés de la phase. » puis détache ces éléments. | auto |
**Cas limites et erreurs :** phases qui se chevauchent → autorisé.
**Hors périmètre :** sous-phases, WBS hiérarchique.

---

### F14 — Tâches et dépendances
**Objectif :** lister le travail à faire et l'ordre imposé entre les tâches.
**User story :** En tant que chef de projet, je veux gérer les tâches et leurs dépendances afin de détecter les enchaînements impossibles.
**Dépendances :** F13
**Priorité :** Important
**Critères d'acceptation :**
| ID | Critère (mesurable) | Vérification |
|---|---|---|
| F14-C1 | L'onglet « Tâches » liste les tâches : nom, phase, personne assignée, dates, heures estimées, statut (« À faire », « En cours », « Terminée »). Tri par date de début. | auto |
| F14-C2 | Formulaire : nom (obligatoire, ≤ `LONGUEUR_NOM_MAX`), phase, personne, dates (fin ≥ début), heures estimées (≥ 0), statut, prédécesseurs (0 à n tâches du même projet). | auto |
| F14-C3 | Une dépendance est de type fin → début : si la tâche commence avant la fin d'un prédécesseur, la ligne affiche « Commence avant la fin de <prédécesseur>. ». | auto |
| F14-C4 | Ajouter un prédécesseur créant un cycle est refusé : « Cette dépendance créerait une boucle. ». | auto |
| F14-C5 | L'onglet affiche « Heures planifiées / estimées » par tâche (heures des affectations liées à la tâche). | auto |
**Cas limites et erreurs :** suppression d'une tâche ayant des successeurs → les dépendances sont supprimées après confirmation.
**Hors périmètre :** chemin critique, diagramme de Gantt interactif, autres types de dépendances (début → début, etc.).

---

### F15 — Vue « Plan de projet »
**Objectif :** voir le planning d'un seul projet avec ses phases, jalons et son budget restant.
**User story :** En tant que chef de projet, je veux une vue planning centrée sur mon projet afin de suivre qui y travaille et quand.
**Dépendances :** F07, F13
**Priorité :** Important
**Critères d'acceptation :**
| ID | Critère (mesurable) | Vérification |
|---|---|---|
| F15-C1 | L'onglet « Plan » de la fiche projet affiche la grille de F07 limitée aux personnes affectées au projet sur la période, avec en tête un bandeau des phases (barres) et des jalons (losanges datés). | auto |
| F15-C2 | Le panneau de gauche affiche le nom du projet et « Budget : X % restant » (100 − % de F05-C4, minimum 0), ou « Budget dépassé de X % » au-delà de 100 %. | auto |
| F15-C3 | La création, la modification et le déplacement d'affectations fonctionnent comme dans F09 et F11, avec le projet prérempli. | auto |
| F15-C4 | Les heures planifiées par d'autres projets sur une personne sont visibles en gris clair pour montrer sa disponibilité réelle. | manuelle |
**Cas limites et erreurs :** projet sans affectation → « Aucune affectation sur ce projet. Cliquez dans la grille pour en créer une. » avec une ligne par membre suggéré (chef de projet).
**Hors périmètre :** —

---

### F16 — Baseline et comparaison
**Objectif :** mesurer l'écart entre le plan validé et le plan actuel.
**User story :** En tant que chef de projet, je veux figer une baseline afin de comparer le planifié actuel au plan initial.
**Dépendances :** F13, F14
**Priorité :** Souhaitable
**Critères d'acceptation :**
| ID | Critère (mesurable) | Vérification |
|---|---|---|
| F16-C1 | Le bouton « Figer la baseline » enregistre, à la date du jour, les dates et heures planifiées du projet, de chaque phase et de chaque tâche. Une seule baseline active ; en figer une nouvelle remplace l'ancienne après confirmation « Remplacer la baseline du <date> ? ». | auto |
| F16-C2 | L'onglet « Baseline » affiche un tableau par phase et tâche : heures baseline, heures planifiées, écart en h et en % ; date de fin baseline, date de fin actuelle, écart en jours. | auto |
| F16-C3 | Un écart d'heures > 10 % ou un retard de date > 0 jour est signalé en rouge. *Hypothèse H6 sur le seuil.* | auto |
| F16-C4 | Sans baseline → « Aucune baseline. Figez-en une pour suivre les écarts. ». | auto |
**Cas limites et erreurs :** élément créé après la baseline → colonne baseline « — », marqué « Ajouté ». Élément supprimé → « Supprimé ».
**Hors périmètre :** historique de plusieurs baselines.

---

### F17 — Saisie des congés
**Objectif :** tenir compte des absences dans la capacité.
**User story :** En tant que membre, je veux déclarer mes congés afin que mon planning reflète ma disponibilité réelle.
**Dépendances :** F04, F08
**Priorité :** Important
**Critères d'acceptation :**
| ID | Critère (mesurable) | Vérification |
|---|---|---|
| F17-C1 | La page Congés liste les congés (personne, type, dates, durée, statut) avec filtres par personne et statut. | auto |
| F17-C2 | Formulaire : personne (défaut : utilisateur connecté), type (« Congés payés », « Maladie », « Autre »), dates de début et de fin (fin ≥ début), journée entière ou nombre d'heures par jour (entre `HEURES_AFFECTATION_MIN` et les heures/jour de la personne), note. | auto |
| F17-C3 | Un nouveau congé a le statut « En attente » ; il apparaît dans le planning en hachuré pointillé et ne réduit la capacité qu'une fois « Approuvé ». | auto |
| F17-C4 | Congé chevauchant un autre congé de la même personne → « Un congé existe déjà sur cette période. ». | auto |
| F17-C5 | Un congé se crée aussi depuis le planning (menu contextuel d'une cellule : « Ajouter un congé »). | auto |
**Cas limites et erreurs :** congé uniquement sur des jours non ouvrés → « Cette période ne contient aucun jour ouvré. ».
**Hors périmètre :** soldes de congés, congés d'équipe en une saisie.

---

### F18 — Approbation des congés
**Objectif :** valider les absences avant qu'elles n'impactent le planning.
**User story :** En tant que responsable, je veux approuver ou refuser les demandes de congé afin de garder la maîtrise de la capacité.
**Dépendances :** F17
**Priorité :** Souhaitable
**Critères d'acceptation :**
| ID | Critère (mesurable) | Vérification |
|---|---|---|
| F18-C1 | L'onglet « À approuver » liste les congés « En attente » ; un badge dans la barre latérale affiche leur nombre s'il est > 0. | auto |
| F18-C2 | « Approuver » passe le congé en « Approuvé » ; « Refuser » demande un motif facultatif et passe en « Refusé ». La capacité est recalculée immédiatement. | auto |
| F18-C3 | Un congé refusé n'apparaît plus dans le planning. | auto |
| F18-C4 | L'approbation d'un congé qui chevauche des affectations confirmées affiche « <nom> a N h planifiées pendant ce congé. » avant validation. | auto |
**Cas limites et erreurs :** qui peut approuver dépend de la décision Q1 ; en attendant, tout utilisateur peut approuver (*Hypothèse H1*).
**Hors périmètre :** circuit d'approbation à plusieurs niveaux.

---

### F19 — Saisie des temps réalisés
**Objectif :** comparer le temps réellement passé au temps planifié.
**User story :** En tant que membre, je veux saisir mes heures réalisées par projet afin d'alimenter le suivi du budget.
**Dépendances :** F09
**Priorité :** Souhaitable
**Critères d'acceptation :**
| ID | Critère (mesurable) | Vérification |
|---|---|---|
| F19-C1 | La page Temps affiche la semaine de l'utilisateur connecté : une ligne par affectation de la semaine, une colonne par jour ouvré, préremplie avec les heures planifiées en grisé. | auto |
| F19-C2 | L'utilisateur saisit des heures réalisées par jour (0 à 24, pas de 0,25) ; « Valider comme planifié » recopie le planifié en réalisé pour la semaine. | auto |
| F19-C3 | Une ligne libre permet de saisir du temps sur un projet sans affectation. | auto |
| F19-C4 | Le total par jour et par semaine est affiché ; un jour > 24 h est refusé : « Le total d'une journée ne peut pas dépasser 24 heures. ». | auto |
**Cas limites et erreurs :** saisie sur une semaine future → autorisée, marquée « Anticipé ».
**Hors périmètre :** chronomètre, validation des temps par un responsable.

---

### F20 — Rapport d'utilisation
**Objectif :** mesurer la charge de l'équipe sur une période.
**User story :** En tant que responsable, je veux un rapport capacité vs planifié par personne et par équipe afin de piloter les recrutements et les priorités.
**Dépendances :** F08
**Priorité :** Important
**Critères d'acceptation :**
| ID | Critère (mesurable) | Vérification |
|---|---|---|
| F20-C1 | Sélection de période : « Cette semaine », « Ce mois », « Les 3 prochains mois », ou dates libres. | auto |
| F20-C2 | Indicateurs globaux : capacité brute, capacité nette, heures planifiées confirmées, heures provisoires, taux d'utilisation, heures de congés approuvés. | auto |
| F20-C3 | Tableau par personne (regroupable par équipe) avec les mêmes colonnes et le statut de F08-C5, triable sur chaque colonne. | auto |
| F20-C4 | Un graphique en barres par semaine compare capacité nette et heures planifiées. | manuelle |
**Cas limites et erreurs :** période sans jour ouvré → « Aucun jour ouvré sur cette période. ».
**Hors périmètre :** export, rapports programmés.

---

### F21 — Rapport budgétaire de projet
**Objectif :** suivre la consommation du budget d'un projet.
**User story :** En tant que chef de projet, je veux comparer budget, planifié et réalisé afin d'anticiper un dépassement.
**Dépendances :** F05, F19
**Priorité :** Important
**Critères d'acceptation :**
| ID | Critère (mesurable) | Vérification |
|---|---|---|
| F21-C1 | L'onglet « Budget » affiche : budget, planifié total, réalisé à date, reste à planifier (budget − planifié), en heures et en `DEVISE` (montant = heures × taux horaire de la personne ; personne sans taux → 0 et mention « taux manquant »). | auto |
| F21-C2 | Détail par phase et par personne avec les mêmes colonnes. | auto |
| F21-C3 | Un graphique cumulatif par semaine montre budget (ligne), planifié cumulé et réalisé cumulé. | manuelle |
| F21-C4 | Projet sans budget → indicateurs de planifié et réalisé seuls, et « Aucun budget défini. ». | auto |
**Cas limites et erreurs :** budget dépassé → montant restant négatif en rouge.
**Hors périmètre :** marges, facturation, coûts autres que le temps.

---

### F22 — Rapport d'avancement hebdomadaire
**Objectif :** produire en un clic le point hebdomadaire d'un projet.
**User story :** En tant que chef de projet, je veux un rapport d'avancement hebdomadaire afin de l'envoyer aux parties prenantes sans le rédiger de zéro.
**Dépendances :** F13, F14, F21
**Priorité :** Souhaitable
**Critères d'acceptation :**
| ID | Critère (mesurable) | Vérification |
|---|---|---|
| F22-C1 | Depuis la fiche projet, « Rapport de la semaine » affiche pour la semaine choisie : tâches terminées, tâches en cours, jalons des 14 prochains jours et en retard, % du budget consommé, heures planifiées vs réalisées. | auto |
| F22-C2 | Deux champs libres « Risques » et « Actions » (≤ `LONGUEUR_NOTE_MAX` chacun) sont enregistrés avec le rapport de la semaine. | auto |
| F22-C3 | Le rapport a une mise en page imprimable via l'impression du navigateur (sans la barre latérale). | manuelle |
**Cas limites et erreurs :** semaine sans activité → sections vides avec « Rien à signaler. ».
**Hors périmètre :** envoi par e-mail, export PDF natif.

---

### F23 — Profils métier et compétences
**Objectif :** qualifier chaque personne par un profil métier et des compétences issues d'un catalogue commun, pour trouver la bonne ressource.
**User story :** En tant que chef de projet, je veux définir des profils (Chef de projet, Développeur full stack, Développeur front, Développeur back…) avec leurs compétences types afin d'attribuer à chaque personne un profil et des compétences cohérentes.
**Dépendances :** F01, F02. F04 dépend de F23.
**Priorité :** Important
**Critères d'acceptation :**
| ID | Critère (mesurable) | Vérification |
|---|---|---|
| F23-C1 | Dans Paramètres, l'onglet « Profils et compétences » permet de créer, renommer et supprimer des profils (nom obligatoire, ≤ `LONGUEUR_NOM_MAX`, unique sans tenir compte de la casse ni des accents) et des compétences du catalogue global (mêmes règles). | auto |
| F23-C2 | Chaque profil a une liste de compétences associées (0 à n), choisies dans le catalogue. Depuis cette liste, « Créer la compétence "<saisie>" » ajoute la compétence au catalogue et au profil en une action. | auto |
| F23-C3 | Le jeu de démonstration contient au minimum les profils et compétences listés dans `SEED_PROFILS` (section Notes) ; chaque personne du jeu a un profil et au moins 2 compétences ; chaque profil est porté par au moins 1 personne. | auto |
| F23-C4 | Dans le formulaire d'une personne (F04-C4), le champ « Profil » est obligatoire (liste des profils). La zone « Compétences » a deux groupes : « Compétences du profil » (cases à cocher, compétences du profil choisi) et « Autres compétences » (saisie avec autocomplétion sur le reste du catalogue). | auto |
| F23-C5 | Quand le profil d'une personne change, ses compétences déjà attribuées sont conservées ; celles qui n'appartiennent pas au nouveau profil passent dans « Autres compétences ». | auto |
| F23-C6 | Supprimer un profil porté par des personnes est refusé : « Ce profil est utilisé par N personne(s). ». Supprimer une compétence attribuée demande confirmation : « Cette compétence est attribuée à N personne(s) et liée à M profil(s). Elle leur sera retirée. ». | auto |
| F23-C7 | Nom en double → « Ce profil existe déjà. » ou « Cette compétence existe déjà. » et enregistrement bloqué. | auto |
| F23-C8 | Les profils et compétences sont référencés par identifiant : un renommage se voit immédiatement dans Personnes, Planning et Rapports. | auto |
| F23-C9 | Dans tout le CDC, le « rôle » d'une personne désigne son profil et ses « tags » désignent ses compétences : la recherche et les filtres de F04-C2, F04-C3 et F12-C1 portent sur le profil et les compétences ; F20-C3 permet aussi de regrouper par profil. | auto |
| F23-C10 | Dans la grille de planning et la liste des personnes, le profil s'affiche sous le nom et les compétences en puces (au-delà de 3 : « +N »), comme sur les captures de Float. | manuelle |
**Cas limites et erreurs :** profil sans compétence associée → autorisé, le groupe « Compétences du profil » affiche « Aucune compétence associée à ce profil. ».
**Hors périmètre :** niveau de compétence (débutant / confirmé / expert), plusieurs profils par personne, ressources génériques non nominatives (« placeholder »).
**Notes pour l'implémentation :** `SEED_PROFILS` (*Hypothèse H7*) :
- Chef de projet : Gestion de projet, Agile / Scrum, Planification, Suivi budgétaire, Communication.
- Développeur front : Angular, TypeScript, HTML / CSS, Accessibilité, Tests front.
- Développeur back : .NET / C#, SQL, API REST, Entity Framework, Tests back.
- Développeur full stack : Angular, TypeScript, .NET / C#, SQL, API REST.

Les compétences communes (Angular, SQL…) sont une seule entrée du catalogue, partagée entre profils.

---

## 6. Definition of Done

Applicable à chaque lot :
- [ ] Tous les critères `auto` du lot ont au moins un test qui passe (`ng test --watch=false`).
- [ ] Les critères `manuelle` du lot ont été vérifiés par l'utilisateur sur la maquette lancée (`ng serve`).
- [ ] `ng build` réussit sans erreur ni avertissement de budget.
- [ ] Le lint (ESLint) ne remonte aucune erreur.
- [ ] Aucun composant n'importe une implémentation mock (F02-C1).
- [ ] Tous les textes visibles sont en français et les messages correspondent mot pour mot au CDC.
- [ ] `LOTS.md` est à jour (statut, décisions prises pendant le lot).

## 7. Hypothèses et questions ouvertes

| # | Sujet | Hypothèse / question | Réponse par défaut | Décision |
|---|---|---|---|---|
| Q1 | Rôles et droits | Quels rôles et qui peut faire quoi (projets, affectations, approbation des congés, paramètres) ? | **H1** : aucun droit différencié dans la maquette, les rôles Entra (Admin, ProjectManager, Member) sont seulement affichés. | Non décidé (« je ne sais pas trop ») |
| Q2 | Heures/jour par défaut | 7 h (8 h moins la pause déjeuner, exemple Float) ou 8 h ? | **H2** : 7 h | À valider |
| Q3 | Seuil de sous-utilisation | En dessous de quel taux une personne est-elle sous-utilisée ? | **H3** : 50 % | À valider |
| Q4 | Devise | Montants en euros uniquement ? | **H4** : EUR, une seule devise | À valider |
| Q5 | Jeu de démonstration | Données fictives génériques ou inspirées de votre activité réelle (noms d'équipes, types de projets) ? | **H5** : données fictives génériques | À valider |
| Q6 | Déplacement groupé des phases et jalons | Float permet de décaler en bloc phases, jalons et affectations. Le veut-on dans la maquette ? | Non (hors périmètre F11) | À valider |
| Q7 | Seuil d'alerte baseline | Écart d'heures à partir duquel on alerte. | **H6** : 10 % | À valider |
| Q8 | Tests de bout en bout | Ajouter Playwright pour les parcours principaux ? | Oui, à partir du lot 3 | À valider |
| Q9 | Source « Management Plan » | Le guide « Project Management Plan » n'existe pas sur float.com ; le guide « Project planning » a été pris à la place. Un autre document est-il attendu ? | Garder « Project planning » | À valider |
| Q10 | Nom de l'application | « Planif » est un nom de travail. | Planif | À valider |
| Q11 | Profils et compétences de démonstration | Faut-il d'autres profils que les 4 demandés (Designer UX/UI, Testeur QA, DevOps…) et d'autres compétences ? | **H7** : les 4 profils et les compétences de `SEED_PROFILS` (F23) | Décidé : H7 retenue, rien de plus pour la maquette |

## 8. Journal des modifications

| Date | Modification | Features touchées | Décidé par |
|---|---|---|---|
| 2026-11-26 | Création du document (v0.1) : maquette front, tous les modules, unité heures/jour, Angular Material + grille maison | F01 à F22 | Utilisateur (cadrage) |
| 2026-11-26 | Ajout de F23 Profils métier et compétences (demande d'un collègue) : profil obligatoire par personne, compétences issues du catalogue du profil avec ajouts possibles. F04-C4 : les champs « rôle » et « tags » sont remplacés par profil et compétences. | F23 (nouvelle), F04, F12, F20 | Utilisateur |
