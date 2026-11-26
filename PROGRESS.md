# PROGRESS — mémoire de session

Réservé à l'orchestrateur.

## État courant
- Phase : 4 (tests puis code), vague 1.
- Vague : 1 (lot 2 : F23, F04, F05, F06, F08). Vague 0 terminée et commitée (1503ce1).
- Tâche en cours : vague 1 (D3 fusionné ; développeurs D1 et D2 en cours) ET vague 2 lancée en parallèle à la demande de l'utilisateur (testeurs v2-d1-grille et v2-d2-affectation). Le 3e duo de la vague 2 (déplacement + filtres) part quand un duo de la vague 1 se libère (plafond de 4 duos).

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
