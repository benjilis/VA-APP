# Back-end — ce qu'il y a à faire (préparation)

> Document de préparation, mis à jour le 2026-11-28. **Ce n'est pas un cahier des charges** : un cadrage précis aura lieu avant de rédiger le CDC du back, qui porte beaucoup plus de logique que la maquette.
> État actuel : la maquette front (lots 1 et 2, F01 à F29) tourne entièrement sur des services mockés. Le dossier `backend/` contient un squelette .NET 10 (EF Core SQLite, authentification Entra ID simulée) non branché au front.

## Décisions déjà prises

| Sujet | Décision |
|---|---|
| Hébergement | Sur une machine Linux d'un collègue (pas de cloud), qui fait tourner des conteneurs Docker. |
| Environnements | Un seul environnement. |
| Base de données | PostgreSQL **en conteneur Docker** dès le développement, dans les tests d'intégration et en production (la base SQLite du squelette est retirée). Plan détaillé : [PLAN-BACK-END.md](PLAN-BACK-END.md). |
| Conteneurisation | Tout conteneurisé : API, front, base. |
| Authentification | **Pas d'Entra ID** (pas de tenant personnel, celui de l'entreprise n'est pas utilisable pour ce projet). Authentification locale : page de connexion simple et compte par défaut. |
| Données au démarrage | Un jeu de données initial (seed) pour que l'application ne soit pas vide une fois hébergée. |
| Branchement du front | Endpoint par endpoint : chaque contrat de service du front (`core/services/*`) reçoit une implémentation HTTP qui remplace son mock, sans toucher aux écrans. |
| Tests | Tests d'intégration de l'API, en plus des tests unitaires. |

## Chantiers identifiés

1. **Socle de l'API .NET.** Structure du projet, gestion des erreurs, validation des entrées, journalisation, configuration par variables d'environnement.
2. **Persistance.** Modèle EF Core d'une quinzaine d'entités (personnes, profils, compétences, équipes, lieux, jours fériés, projets, phases, jalons, tâches, baselines, rapports hebdomadaires, affectations, congés, saisies de temps, modèles de projet, paramètres) et migrations PostgreSQL.
3. **Endpoints CRUD.** Calqués sur les contrats déjà définis côté front (`list`, `get`, `create`, `update`, `delete`) ; voir `docs/CONTRATS.md`.
4. **Règles métier côté serveur.** Aujourd'hui elles ne sont vérifiées que dans le front (contournables). Exemples : unicités (e-mail, noms), dates cohérentes, dépendances de tâches sans cycle, chevauchement de congés, suppressions en cascade.
5. **Authentification locale.**
   - Page de connexion simple (identifiant et mot de passe) qui remplace le sélecteur de comptes simulé.
   - Compte par défaut créé au premier démarrage (mot de passe fourni par configuration, à changer).
   - Mots de passe hachés (algorithme standard type PBKDF2 / Argon2), jamais stockés en clair.
   - Session par jeton (JWT) ou cookie sécurisé : à trancher au cadrage.
6. **Droits côté serveur.** Reprendre la matrice F24 (Administrateur, Chef de projet, Membre ; voir `core/auth/droits.ts` côté front) et l'appliquer à chaque endpoint, y compris « un chef de projet ne modifie que ses projets » et « un membre ne voit aucun montant ».
7. **Sécurité** (« pas un gruyère »).
   - Authentification et autorisation sur chaque endpoint, refus par défaut.
   - Validation et assainissement des entrées, requêtes paramétrées (EF Core).
   - Protection contre le brute force de la page de connexion (limitation des tentatives).
   - CORS restreint au front, en-têtes de sécurité (CSP, HSTS si HTTPS), HTTPS devant les conteneurs.
   - Secrets hors du dépôt (variables d'environnement ou fichier `.env` non versionné).
   - Pas de données sensibles dans les journaux ; mise à jour des dépendances.
8. **Branchement du front.** Implémentations HTTP des contrats endpoint par endpoint ; gestion du rafraîchissement en direct aujourd'hui assuré par `watchAll()` (rechargement après écriture ou mécanisme à choisir) ; gestion des erreurs réseau.
9. **Tests d'intégration.** API testée de bout en bout sur une vraie base PostgreSQL lancée en conteneur jetable (Testcontainers).
10. **Jeu de données initial.** Reprendre le jeu de démo du front (`core/mock/seed/jeu-demo.ts`) côté serveur, chargé au premier démarrage si la base est vide.
11. **Conteneurisation et déploiement.**
    - Images Docker : API .NET, front (fichiers statiques servis par un serveur web type Nginx, qui peut aussi relayer `/api` vers l'API), PostgreSQL.
    - `docker-compose` pour lancer l'ensemble, volume persistant pour la base, sauvegarde de la base à prévoir.
    - Migrations appliquées au démarrage ou par une commande dédiée.
    - Procédure de mise à jour sur la machine du collègue.

## Estimation à la volée (à confirmer après le cadrage)

| Mode | Ordre de grandeur |
|---|---|
| Avec le workflow d'agents (duos testeur et développeur, 4 en parallèle) | 1 à 2 jours pour le code et les tests ; un peu plus avec la sécurité et la conteneurisation |
| Un développeur seul, classiquement | 3 à 5 semaines |

## Objectif du projet (à garder en tête au cadrage)

Démontrer qu'on peut produire, avec l'IA, une application complète en une semaine, mieux finie que ce qui se fait habituellement en entreprise. La priorité est la démonstration : une section qui n'est pas terminée à 100 % n'est pas bloquante. Arbitrer en faveur de ce qui se voit et fonctionne de bout en bout.

## Questions pour le cadrage

| # | Question | Réponse (2026-11-28) |
|---|---|---|
| B1 | Session par JWT ou par cookie ? Durée de session ? | **Cookie** (jugé plus sûr : cookie HttpOnly, Secure, SameSite). Durée de session : à fixer au cadrage. |
| B2 | Gestion des comptes : qui crée les utilisateurs, réinitialisation de mot de passe ? | **Un compte administrateur par défaut** créé au démarrage ; ensuite, c'est la personne qui teste l'application qui crée les comptes (écran de gestion des comptes à prévoir). Réinitialisation de mot de passe : à préciser. |
| B3 | HTTPS : qui fournit le certificat et le nom de domaine ? | **Le collègue** qui héberge. Reporté : HTTPS traité plus tard, pas bloquant pour la démonstration. |
| B4 | Sauvegarde de la base : fréquence, où ? | Ouverte. |
| B5 | Règles de suppression : que deviennent les données liées quand on supprime un projet ou une personne ? | **À décider côté métier** au moment de développer chaque suppression. |
| B6 | Jeu de données initial : données fictives de la maquette telles quelles, ou un jeu plus réaliste ? | Ouverte (par défaut : reprendre le jeu de démo de la maquette). |
| B7 | Version de PostgreSQL et contraintes de la machine hôte ? | **Inconnues pour l'instant** ; on s'adaptera (prévoir une configuration simple et légère, ports et ressources configurables). |
| B8 | La maquette GitHub Pages (version mockée) reste-t-elle en ligne en parallèle ? | Ouverte. |
