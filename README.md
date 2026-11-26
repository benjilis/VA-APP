# Planif — gestion de projet et de capacité

- Cahier des charges : [CAHIER_DES_CHARGES.md](CAHIER_DES_CHARGES.md)
- Découpage en lots : [LOTS.md](LOTS.md)
- Sources d'inspiration (guides Float) : [docs/sources-float/float-guides.md](docs/sources-float/float-guides.md)

## Structure

| Dossier | Contenu |
|---|---|
| `frontend/` | Angular 22 (standalone, signals, Vitest). Authentification Entra ID simulée dans `src/app/core/auth/`. |
| `backend/` | .NET 10 Web API, EF Core SQLite (PostgreSQL prévu), authentification Entra ID simulée (`X-Fake-User`). |

## Lancer

```bash
cd frontend && npm start
```

```bash
cd backend && dotnet run --project src/ProjectManagement.Api
```

Front sur http://localhost:4200, API sur http://localhost:5160 (`/api/health`, `/api/me`).

## Tests

```bash
cd frontend && npx ng test --watch=false
```

```bash
cd backend && dotnet test
```
