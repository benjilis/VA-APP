# Planif — gestion de projet et de capacité

Maquette front Angular d'une application de planification de projets et de capacité d'équipe, inspirée de Float. **Aucun back n'est appelé** : toutes les données passent par des services mockés côté front (persistés dans le localStorage du navigateur).

- Cahier des charges : [CAHIER_DES_CHARGES.md](CAHIER_DES_CHARGES.md)
- Découpage en lots : [LOTS.md](LOTS.md)
- Traçabilité exigences → tests : [TRACE.md](TRACE.md)
- Checklist de validation manuelle : [docs/CHECKLIST-MANUELLE.md](docs/CHECKLIST-MANUELLE.md)
- Contrats d'interface (modèles, services, planning) : [docs/CONTRATS.md](docs/CONTRATS.md)
- Identité visuelle : [docs/DESIGN.md](docs/DESIGN.md)
- Sources d'inspiration (guides Float) : [docs/sources-float/float-guides.md](docs/sources-float/float-guides.md)

## Lancer la maquette

```bash
cd frontend && npm ci && npm start
```

Puis http://localhost:4200 et choisir un compte de démonstration (authentification Entra ID simulée).
Réinitialiser les données : Paramètres → Données → « Réinitialiser les données de démonstration ».

## Modules

| Module | Contenu |
|---|---|
| Planning | Grille personnes × jours (semaine / mois), capacité et taux d'utilisation, affectations confirmées et provisoires, glisser-déposer, poignée, sélection multiple et décalage, filtres mémorisés dans l'URL, congé depuis la grille |
| Projets | Liste avec % de budget, fiche avec onglets Plan (phases, jalons, vue planning du projet), Tâches (dépendances), Gantt (chemin critique, marges, glisser-déposer avec décalage en cascade), Budget (indicateurs, graphique cumulé), Baseline (écarts), Rapport hebdomadaire imprimable ; modèles de projet (page /modeles, « Partir d'un modèle ») |
| Personnes | Annuaire, profils métier et compétences, filtres, archivage |
| Congés | Saisie, approbation / refus, impact sur la capacité, badge des demandes en attente |
| Temps | Feuille de temps hebdomadaire préremplie avec le planifié |
| Rapports | Onglet Utilisation (indicateurs, graphique, tableau triable, regroupement par équipe ou profil) et onglet Planifié vs réalisé (écarts, part facturable) |
| Rôles | 3 comptes simulés : Administrateur (tout), Chef de projet (modifie ses projets), Membre (lecture seule, ses congés et ses temps, aucun montant) |
| Paramètres | Semaine de travail, taux cible, lieux et jours fériés, profils et compétences, données de démo |

## Structure

| Dossier | Contenu |
|---|---|
| `frontend/` | Angular 22 (standalone, signals, zoneless), Angular Material, Vitest, ESLint. Conventions : skill `.claude/skills/stack-angular-planif/`. |
| `backend/` | .NET 10 Web API, EF Core SQLite (PostgreSQL prévu), authentification Entra ID simulée (`X-Fake-User`). Non utilisé par la maquette. |

## Tests et qualité

```bash
cd frontend && npm run test:ci
```

```bash
cd frontend && npm run lint
```

```bash
cd frontend && npm run build
```

```bash
cd backend && dotnet test
```

État au 2026-11-27 (lot 2 livré) : 1511 tests front verts, lint propre, build sans avertissement ; 147 critères automatiques vérifiés, 16 critères visuels à valider (checklist manuelle).
