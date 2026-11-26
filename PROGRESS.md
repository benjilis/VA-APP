# PROGRESS — mémoire de session

Réservé à l'orchestrateur.

## État courant
- Phase : 3 (skill de stack) puis vague 0.
- Vague : 0 (lot 1 : F01, F02, F03).
- Tâche en cours : vague 0, développeur (tests rouges écrits et commités).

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
