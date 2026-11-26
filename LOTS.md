# Découpage en lots — Planif (maquette front)

Référence : [CAHIER_DES_CHARGES.md](CAHIER_DES_CHARGES.md). Statut du découpage : **validé, développé** (maquette front livrée le 2026-11-26).
Chaque lot est livrable et vérifiable seul, dans l'ordre des dépendances. Les données passent toutes par les services mockés (F02).

| Lot | Titre | Features | Statut |
|---|---|---|---|
| 1 | Fondations | F01, F02, F03 | Livré |
| 2 | Référentiels et moteur de capacité | F23, F04, F05, F06, F08 | Livré |
| 3 | Planning d'équipe | F07, F09, F10, F11, F12 | Livré |
| 4 | Projets détaillés | F13, F14, F15, F16 | Livré |
| 5 | Congés et temps | F17, F18, F19 | Livré |
| 6 | Rapports | F20, F21, F22 | Livré |

---

## Lot 1 — Fondations
**Features :** F01 Socle et navigation, F02 Services mockés et données de démonstration, F03 Auth simulée (alignement des comptes, redirection vers `/planning`).
**Valeur livrée :** l'application démarre, on se connecte, on navigue entre des modules vides, les données de démonstration existent.
**Risques :** contrats de service mal pensés, qui obligeraient à tout reprendre au branchement du back → les calquer sur une API REST simple dès maintenant.
**Definition of Ready :**
- Installation d'Angular Material et d'ESLint acceptée.
- Q5 (jeu de démonstration) tranchée ou réponse par défaut acceptée.

## Lot 2 — Référentiels et moteur de capacité
**Features :** F23 Profils métier et compétences, F04 Personnes, F05 Projets, F06 Paramètres et jours fériés, F08 Calcul de capacité et d'utilisation. F23 passe avant F04, dont le formulaire utilise les profils.
**Valeur livrée :** on gère profils, compétences, personnes, projets et calendrier de travail ; les calculs de capacité sont prouvés par tests avant d'être affichés.
**Risques :** règles de calcul ambiguës (congés partiels, temps partiel) → couvertes par les cas de test imposés en F08-C6. F08 lit les congés du jeu de démonstration avant que leur écran (F17) existe.
**Definition of Ready :** Q2 (heures/jour), Q3 (seuil de sous-utilisation), Q4 (devise), Q11 (profils et compétences de démonstration) tranchées ou réponses par défaut acceptées.

## Lot 3 — Planning d'équipe
**Features :** F07 Grille de planning, F09 Affectations, F10 Affectations provisoires, F11 Déplacement, F12 Filtres.
**Valeur livrée :** l'écran central inspiré du Schedule de Float est utilisable de bout en bout.
**Risques :** performance de la grille (F07-C7) et complexité du glisser-déposer (F11) → la logique de décalage est une fonction pure testée, le rendu est validé à la main.
**Definition of Ready :** Q6 (déplacement groupé des phases) et Q8 (Playwright) tranchées.

## Lot 4 — Projets détaillés
**Features :** F13 Phases et jalons, F14 Tâches et dépendances, F15 Vue Plan de projet, F16 Baseline.
**Valeur livrée :** un chef de projet structure et suit un projet dans le temps.
**Risques :** F15 réutilise la grille de F07 → elle doit accepter un filtre projet et un bandeau d'en-tête sans duplication.
**Definition of Ready :** Q7 (seuil d'alerte baseline) tranchée.

## Lot 5 — Congés et temps
**Features :** F17 Saisie des congés, F18 Approbation, F19 Saisie des temps.
**Valeur livrée :** la capacité tient compte des absences validées ; le réalisé est disponible pour le budget.
**Risques :** droits d'approbation non définis.
**Definition of Ready :** Q1 (rôles et droits) tranchée, ou hypothèse H1 (tout le monde approuve) acceptée explicitement.

## Lot 6 — Rapports
**Features :** F20 Utilisation, F21 Budget de projet, F22 Rapport d'avancement hebdomadaire.
**Valeur livrée :** pilotage de la charge et du budget.
**Risques :** choix de la bibliothèque de graphiques (aucune imposée) → à proposer en début de lot.
**Definition of Ready :** bibliothèque de graphiques choisie.

---

## Proposition d'orchestration (à valider)

### Équipe
- **Orchestrateur (Opus, session principale)** : découpe, attribue les fichiers, vérifie les critères, fusionne les branches, juge les critères `manuelle` avec l'utilisateur.
- **Duo = 1 développeur Sonnet + 1 testeur Sonnet**, sur une feature ou un groupe de features, dans son propre worktree git.
  1. Le testeur écrit les tests à partir des critères `auto` (ils échouent au départ).
  2. Le développeur implémente jusqu'à ce que les tests passent, sans modifier les tests.
  3. Le testeur relit, ajoute les cas limites et d'erreur manquants, et renvoie au développeur si besoin (2 allers-retours au maximum, sinon retour à l'orchestrateur).
- **Contrôleur (Haiku)** : après chaque duo, lance `ng test`, `ng build` et le lint, puis rend un résumé factuel.
- **Parallélisme recommandé : 4 duos au maximum (8 Sonnet + 1 Haiku).** Au-delà, les conflits sur les fichiers partagés et la relecture par l'orchestrateur coûtent plus que ce que le parallélisme fait gagner.

### Règle des fichiers partagés
Le lot 1 crée à l'avance toutes les routes, toutes les entrées de navigation, tous les contrats de service, les modèles du domaine et des composants vides pour chaque page et chaque onglet (y compris les onglets de Paramètres et de la fiche projet). Ensuite, `app.routes.ts`, `app.config.ts`, les contrats et le jeu de démonstration appartiennent à l'orchestrateur : un duo qui a besoin d'y toucher le demande, il ne modifie pas lui-même.

### Vagues

| Vague | Lot | Duos en parallèle | Contenu par duo | Condition de départ |
|---|---|---|---|---|
| 0 | 1 | 1 | **D1** F01 + F02 + F03 : socle, Material, ESLint, contrats, modèles, jeu de démonstration, pages vides | Découpage validé |
| 1 | 2 | 3 | **D1** F23 + F04 (profils, compétences, personnes) · **D2** F05 + F06 (projets, paramètres) · **D3** F08 (moteur de capacité, fonctions pures) | Vague 0 fusionnée |
| 2 | 3 | 3 | **D1** F07 + F10 (grille et rendu des provisoires) · **D2** F09 (dialogue d'affectation, autonome) · **D3** F11 logique + F12 (décalage, sélection, filtres) | Vague 1 fusionnée |
| 2b | 3 | 1 | **D1** intégration : branche F09 et F11 sur la grille (clics, glisser-déposer, poignée) | Vague 2 fusionnée |
| 3 | 4, 5, 6 | 4 | **D1** F13 + F15 (phases, jalons, vue Plan) · **D2** F14 + F16 (tâches, dépendances, baseline) · **D3** F17 + F18 (congés) · **D4** F19 + F20 (temps, rapport d'utilisation) | Vague 2b fusionnée |
| 4 | 6 | 2 | **D1** F21 (budget) · **D2** F22 (rapport hebdomadaire) | Vague 3 fusionnée |

Pic : 4 duos (vague 3). Total : 14 passages de duo.

### Skills chargés par les agents
- Développeurs : `role-developpeur-fullstack`, plus `frontend-design` si installé.
- Testeurs : `role-testeur`.
- Contrôleur : `role-controleur-mecanique`.
- Orchestrateur, en fin de vague, sur la maquette lancée : `design:design-critique` (critères `manuelle`) et `design:accessibility-review` (contraste AA, clavier). `design:ux-copy` si des messages sont à revoir.

---

## Après la maquette (hors périmètre actuel)
- Back-end .NET : implémentations HTTP des contrats de F02, API et persistance SQLite puis PostgreSQL.
- Authentification Entra ID réelle (MSAL côté front, Microsoft.Identity.Web côté back).
- Droits par rôle selon la décision Q1.
