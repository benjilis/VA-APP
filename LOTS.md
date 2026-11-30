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
| 7 | Rôles et droits (lot 2 de la maquette) | F24 | Livré |
| 8 | Ordonnancement : Gantt, chemin critique, cascade | F25, F26, F27 | Livré |
| 9 | Pilotage et modèles | F28, F29 | Livré |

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

## Lot 2 de la maquette (CDC v0.2) — livré le 2026-11-27

### Lot 7 — Rôles et droits
**Features :** F24.
**Valeur livrée :** la maquette se comporte différemment selon le compte (Admin, Chef de projet, Membre) ; Q1 est fermée.
**Pourquoi en premier :** F24 touche presque tous les écrans existants (boutons d'édition, montants, Paramètres, congés). Le faire avant les lots 8 et 9 évite de modifier deux fois les mêmes fichiers, et les nouveaux écrans naissent déjà soumis aux droits.
**Risques :** beaucoup de fichiers touchés en même temps → un seul service de droits (`peut(...)`) et une directive ou un helper unique pour masquer les actions ; découpage en 3 duos par zone d'écrans (planning ; projets et fiche ; personnes, congés, temps, rapports, paramètres, shell) avec le service de droits livré en premier par l'orchestrateur.
**Definition of Ready :** Q13 (matrice des droits) validée ou H8 acceptée.

### Lot 8 — Ordonnancement
**Features :** F25 Vue Gantt, F26 Chemin critique, F27 Cascade.
**Valeur livrée :** un chef de projet voit l'enchaînement de son projet, son chemin critique, et retarder une tâche décale proprement ses successeurs.
**Risques :** calculs de dates en jours ouvrés (F26) → fonctions pures testées avec l'exemple de référence F26-C3 ; glisser-déposer dans le Gantt (manuel).
**Definition of Ready :** lot 7 fusionné ; Q12 tranchée.

### Lot 9 — Pilotage et modèles
**Features :** F28 Planifié vs réalisé, F29 Modèles de projet.
**Valeur livrée :** suivi de l'écart prévu / réalisé et de la part facturable ; création de projet à partir d'un modèle.
**Risques :** F29 touche le jeu de démo (2 modèles) et le dialogue « Nouveau projet » → contrat du modèle écrit par l'orchestrateur avant le lancement.
**Definition of Ready :** lot 7 fusionné ; Q14 tranchée.

### Proposition d'orchestration du lot 2
Même fonctionnement que le lot 1 (duos testeur + développeur Sonnet, contrôle Haiku, 4 duos au maximum).

| Vague | Lot | Duos en parallèle | Contenu par duo |
|---|---|---|---|
| 5 | 7 | 3 | **D1** droits du planning (grille, dialogue, filtres) · **D2** projets, fiche et onglets · **D3** personnes, profils, congés, temps, rapports, paramètres, shell et comptes simulés |
| 6 | 8 et 9 | 4 | **D1** F25 Gantt · **D2** F26 chemin critique (fonctions pures) puis branchement · **D3** F28 planifié vs réalisé · **D4** F29 modèles de projet |
| 6b | 8 | 1 | **D1** F27 cascade (formulaire de tâche + Gantt), après fusion de F25 et F26 |

Pic : 4 duos. Avant la vague 5, l'orchestrateur écrit le service de droits (`peut(...)`, matrice H8) et le troisième compte simulé, pour que les 3 duos partent sur la même base.

---

## Après la maquette (hors périmètre actuel)
- Back-end : plan de développement dans [docs/PLAN-BACK-END.md](docs/PLAN-BACK-END.md) (vagues B0 à B3, PostgreSQL en conteneur) ; préparation dans [docs/BACK-END-A-FAIRE.md](docs/BACK-END-A-FAIRE.md) (décisions prises, chantiers, estimation, questions de cadrage). Cadrage précis à faire avant le cahier des charges du back.
- Décisions du 2026-11-28 : hébergement Docker sur une machine Linux d'un collègue (un seul environnement), PostgreSQL, **pas d'Entra ID** (authentification locale avec page de connexion et compte par défaut), jeu de données initial, branchement du front endpoint par endpoint, sécurité et tests d'intégration inclus.
