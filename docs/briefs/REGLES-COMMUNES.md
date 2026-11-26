# Règles communes à tous les agents (testeurs et développeurs)

1. **Maquette front uniquement.** Aucun back, aucun appel HTTP réel. Toutes les données passent par les contrats de `core/services/` fournis par les mocks (`provideMockServices()`). Un composant n'importe jamais rien de `core/mock/`.
2. **Contrats.** `docs/CONTRATS.md` s'applique à la lettre. Si un contrat manque ou te paraît faux, ne l'invente pas en silence : fais le choix le plus simple, isole-le dans ton périmètre et signale-le dans DOUTES.
3. **Fichiers réservés** (ne pas modifier) : `app.routes.ts`, `app.config.ts`, `core/services/*`, `core/domain/*`, `core/mock/**` (dont le jeu de démo), `core/utils/*`, `shared/ui/*` existants, `layout/*`, `CAHIER_DES_CHARGES.md`, `LOTS.md`, `TRACE.md`, `PROGRESS.md`, `docs/*`. Si tu as besoin d'un changement là, demande-le dans DOUTES (l'orchestrateur le fera). Tu peux CRÉER de nouveaux composants partagés dans `shared/ui/` si ton brief le dit.
4. **Jeu de démo cohérent.** Si une donnée manque dans le jeu de démo pour illustrer ta feature, ne modifie pas le seed : décris dans DOUTES précisément ce qu'il faudrait ajouter.
5. **Tests.** Testeur : écrit les tests depuis les critères, sans implémentation ; chaque `it` cite l'ID (`F04-C2 …`), en français. Développeur : ne modifie jamais un test ; s'il le juge faux, il le signale dans DOUTES (nom du test, raison).
6. **Design.** Les développeurs qui font de l'UI chargent le skill `frontend-design` et respectent `docs/DESIGN.md` (tokens `--pl-*`, typographie, palette projets avec `texteSurCouleur()`). Ne pas réinventer la palette. Outil métier : dense, lisible, sobre.
7. **Textes** : français, messages exactement comme dans le CDC.
8. **Commandes** (depuis `<worktree>/frontend/`) : `npm run test:ci`, `npx ng test --watch=false --include <chemin>`, `npm run lint`, `npm run build`.
9. **Environnement** : ne tuer que les processus que tu as lancés, par PID, jamais par nom. Ne pas utiliser un serveur que tu n'as pas démarré. `ng serve` uniquement sur un port libre choisi par toi, arrêté par PID à la fin.
10. **Git** : travaille uniquement dans ton worktree. Ne commite pas, ne change pas de branche, ne touche pas aux autres worktrees ni au dépôt principal.
11. **Doutes métier** : si une règle est ambiguë, fais le choix le plus simple cohérent avec le CDC et liste-le dans DOUTES ; l'orchestrateur tranchera.
12. **Limites** : 3 approches maximum pour un même problème ; deux échecs identiques de suite → arrête et rapporte `bloqué`.

## Rapport imposé

```
STATUT : terminé | partiel | bloqué
FAIT : par exigence (ID → fichiers).
FICHIERS : créés / modifiés.
COMMANDES LANCÉES : et résultat brut tronqué aux lignes utiles (obligatoire).
DOUTES :
NON FAIT :
```
