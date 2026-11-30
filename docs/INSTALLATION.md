# Installation de Planif (Docker)

Planif se déploie avec Docker Compose : trois conteneurs (`db` PostgreSQL 17, `api` ASP.NET Core, `web` Nginx qui sert le front et relaie `/api`). Seul le port du service `web` est publié ; la base n'est pas accessible depuis l'extérieur.

## Prérequis

- Linux avec Docker Engine 24+ et le plugin Compose v2 (`docker compose version`).
- Accès Internet au moment du build (images de base, paquets npm et NuGet) ; les navigateurs des utilisateurs chargent aussi les polices Google (fonts.googleapis.com, fonts.gstatic.com).
- Environ 2 Go de disque pour les images, 1 Go de RAM libre pour le build.
- Git pour récupérer le dépôt.

## Installation

```bash
git clone <url-du-depot> planif && cd planif
cp .env.exemple .env
```

Éditer `.env` (ce fichier n'est jamais versionné) :

| Variable | Rôle |
|---|---|
| `POSTGRES_PASSWORD` | Mot de passe de la base. Choisir une valeur longue et aléatoire (`openssl rand -hex 24`). Ne plus la changer après le premier démarrage (la base est déjà initialisée avec). |
| `ADMIN_MOT_DE_PASSE` | Mot de passe initial du compte `admin` (12 caractères minimum). Sans effet une fois un compte créé. |
| `PLANIF_PORT` | Port publié sur l'hôte (défaut 8080). |
| `COOKIE_SECURISE` | `false` en HTTP simple, `true` derrière HTTPS (voir plus bas). |
| `DONNEES_DEMO` | `true` (défaut) : charge le jeu de démonstration si la base est vide. `false` pour une base vierge. |
| `MOT_DE_PASSE_COMPTES_DEMO` | Facultatif (12 caractères minimum) : crée les comptes de démonstration `camille` (chef de projet) et `bob` (membre). À laisser vide en production. |

Puis :

```bash
docker compose up -d --build
docker compose ps        # attendre que les trois services soient « healthy »
```

Les migrations de la base sont appliquées automatiquement au démarrage de l'API. L'application est servie sur `http://<serveur>:<PLANIF_PORT>/`.

## Première connexion

1. Ouvrir l'application, se connecter avec l'identifiant `admin` et le mot de passe `ADMIN_MOT_DE_PASSE`.
2. Le changement du mot de passe est obligatoire à la première connexion (12 caractères minimum) ; tant qu'il n'est pas fait, le reste de l'API est refusé.
3. Créer ensuite les comptes des utilisateurs depuis l'écran de gestion des comptes (réservé à l'administrateur).

## Mise à jour

```bash
git pull
docker compose up -d --build
```

Les données (volume `planif-pgdata`) sont conservées et les nouvelles migrations sont appliquées au redémarrage de l'API. Faire une sauvegarde avant chaque mise à jour.

## Sauvegarde et restauration

Sauvegarde (à planifier avec cron, par exemple chaque nuit) :

```bash
docker compose exec -T db pg_dump -U planif -d planif --clean --if-exists \
  | gzip > "planif-$(date +%F).sql.gz"
```

Restauration (sur une installation en marche ; les tables sont recréées par `--clean`) :

```bash
docker compose stop api web
gunzip -c planif-AAAA-MM-JJ.sql.gz | docker compose exec -T db psql -U planif -d planif
docker compose start api web
```

Pour repartir d'une base totalement vide avant de restaurer : `docker compose down`, `docker volume rm <projet>_planif-pgdata` (le nom exact est donné par `docker volume ls`), `docker compose up -d db`, puis restaurer comme ci-dessus et relancer `docker compose up -d`. Conserver les sauvegardes hors du serveur.

## HTTPS derrière votre proxy

Le conteneur `web` parle en HTTP. Pour exposer Planif en HTTPS, placer un proxy inverse (Nginx, Traefik, Caddy...) devant `PLANIF_PORT` et faire terminer TLS sur ce proxy. Il doit transmettre `Host`, `X-Forwarded-For` et `X-Forwarded-Proto: https` (le `web` les relaie à l'API ; sans `X-Forwarded-Proto`, il transmet le schéma de sa propre connexion, donc `http`).

Exemple Nginx côté hôte :

```nginx
location / {
    proxy_pass http://127.0.0.1:8080;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
}
```

Une fois le HTTPS en place, mettre `COOKIE_SECURISE=true` dans `.env` et recréer l'API : `docker compose up -d`. Le cookie de session n'est alors accepté que sur HTTPS ; **ne pas activer ce réglage tant que le HTTPS n'est pas opérationnel**, sinon plus personne ne peut se connecter.

## Dépannage

| Symptôme | Piste |
|---|---|
| `POSTGRES_PASSWORD manquant` / `ADMIN_MOT_DE_PASSE manquant` | Le fichier `.env` est absent ou incomplet (il doit se trouver à côté de `docker-compose.yml`). |
| `api` redémarre en boucle | `docker compose logs api`. Cause fréquente : mot de passe de base différent de celui avec lequel le volume a été initialisé (`password authentication failed`). Remettre l'ancienne valeur, ou supprimer le volume si les données sont inutiles. |
| `web` ne démarre pas | Il attend que `api` soit « healthy » : voir ci-dessus. |
| Connexion impossible, aucune erreur visible | `COOKIE_SECURISE=true` alors que l'accès se fait en HTTP. |
| Erreur 429 à la connexion | Plus de 5 échecs en 15 minutes pour cet identifiant : attendre quelques minutes. |
| Mot de passe admin oublié | Si c'est le seul admin : sauvegarder, puis `docker compose exec db psql -U planif -d planif -c "DELETE FROM comptes;"` (les fiches personnes et projets sont conservées), changer `ADMIN_MOT_DE_PASSE` et `docker compose up -d` : l'admin est recréé avec changement obligatoire. |
| Port déjà utilisé | Changer `PLANIF_PORT`. |
| Voir l'état et les journaux | `docker compose ps`, `docker compose logs -f api`. |
| Tout supprimer (données comprises) | `docker compose down -v` (irréversible). |
