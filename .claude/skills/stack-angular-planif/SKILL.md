---
name: stack-angular-planif
description: Stack, commandes, structure et conventions du front Planif (Angular 22) ; à charger avant de coder ou tester dans frontend/.
---

# Stack front Planif (`frontend/`)

Maquette front, AUCUN back : tous les services sont mockés.

## Versions (package.json)
- Angular 22.3.0 (standalone, signals, **zoneless** : pas de zone.js), Angular Material + CDK 22.3.0
- TypeScript 6.0.3, SCSS, RxJS 7.8
- Tests : Vitest 5.1.2 via `@angular/build:unit-test` (jsdom 31)
- Lint : ESLint 10.15 + angular-eslint 22.8.0 + typescript-eslint 8.72 (`eslint.config.js`)

## Commandes (depuis `frontend/`, shell Git Bash, chemin entre guillemets)
- Install : `npm ci`
- Tests : `npm run test:ci` (= `ng test --watch=false`)
- Un seul fichier : `npx ng test --watch=false --include src/app/core/auth/auth.service.spec.ts` (vérifié : n'exécute que ce fichier ; `--include` accepte aussi un glob)
- Lint : `npm run lint` (= `ng lint`, couvre `src/**/*.ts` et `*.html`)
- Build : `npm run build` (sortie `dist/frontend`)
- Serve : `npm start` (port 4200 par défaut ; sinon `npx ng serve --port <port libre>`)

## Structure imposée
- `src/app/core/domain/` : modèles du domaine (`*.model.ts`, interfaces, dates en chaînes ISO `AAAA-MM-JJ`, ids UUID string).
- `src/app/core/services/` : contrats de service = classes abstraites `XxxService` (méthodes `list/get/create/update/delete` renvoyant des `Observable`). Les composants n'injectent QUE ces contrats.
- `src/app/core/mock/` : implémentations mock (`xxx.mock-service.ts`), base en mémoire persistée en localStorage, jeu de démonstration dans `core/mock/seed/`. Latence simulée injectée par un token `MOCK_LATENCE_MS` (mettre 0 dans les tests).
- `src/app/core/capacity/` : fonctions pures de calcul de capacité (sans Angular).
- `src/app/core/auth/` : authentification Entra ID simulée (existe déjà).
- `src/app/features/<module>/` avec modules `planning`, `projets`, `personnes`, `conges`, `temps`, `rapports`, `parametres`.
- `src/app/shared/ui/` : composants réutilisables.
- `app.routes.ts`, `app.config.ts`, contrats `core/services/*` et `core/mock/seed/*` : fichiers réservés à l'orchestrateur après la vague 0 ; un agent ne les modifie que si son brief l'y autorise explicitement.

(Existant aujourd'hui : `core/auth`, `features/home`, `features/login`, `layout/shell.ts`.)

## Conventions
- Composants standalone, `ChangeDetectionStrategy.OnPush`, signals et `inject()`, nouveau control flow (`@if`, `@for` avec `track`, `@empty`).
- Formulaires réactifs typés (`FormControl<string>`, `nonNullable`).
- Textes UI en français. Locale `fr-FR` déjà enregistrée dans `app.config.ts` (pipes `date`, `number`, `currency` en français).
- Tests `*.spec.ts` à côté du fichier testé, noms de `describe`/`it` en français.
- Le lint doit passer sans désactiver de règle.

## Tester
- `TestBed.configureTestingModule({ imports: [Composant], providers: [provideRouter([]), { provide: XxxService, useClass: XxxMockService }, { provide: MOCK_LATENCE_MS, useValue: 0 }] })`.
- Fournir le contrat abstrait avec le mock ou une doublure, jamais l'implémentation réelle ailleurs.
- Attendre le rendu avec `await fixture.whenStable()` (zoneless : pas de `fakeAsync`/`tick` lié à zone ; `fixture.detectChanges()` reste utilisable).

Exemple service (vérifié, passe) :
```ts
describe('ExempleService (mock)', () => {
  it('renvoie la liste', async () => {
    TestBed.configureTestingModule({ providers: [{ provide: ExempleService, useClass: ExempleMockService }] });
    expect(await firstValueFrom(TestBed.inject(ExempleService).list())).toEqual(['Alpha', 'Beta']);
  });
});
```
Exemple composant (vérifié, avec un bouton `mat-button` et un `@for ... @empty`) :
```ts
beforeEach(() => TestBed.configureTestingModule({
  imports: [ExempleComponent],
  providers: [provideRouter([]), { provide: ExempleService, useClass: ExempleMockService }],
}));
it('affiche le message vide puis la liste après clic', async () => {
  const fixture = TestBed.createComponent(ExempleComponent);
  await fixture.whenStable();
  const el: HTMLElement = fixture.nativeElement;
  expect(el.querySelector('.vide')?.textContent).toContain('Aucun élément');
  el.querySelector('button')!.click();
  await fixture.whenStable();
  expect(Array.from(el.querySelectorAll('.nom')).map((e) => e.textContent)).toEqual(['Alpha', 'Beta']);
});
```

## Pièges connus
- Zoneless : un changement d'état hors signal/`markForCheck` n'est pas rendu ; utiliser des signals. En test, `await fixture.whenStable()` après chaque action.
- `ng add` a déjà créé le script `lint` ; ne pas le dupliquer dans package.json (clé JSON en double = avertissement de build).
- `ng test` sans `--watch=false` reste en mode watch : toujours `test:ci` en automatisation.
- Les composants Material (ex. `MatButtonModule`) se rendent correctement sous jsdom pour des tests simples ; pas d'animations/overlays testés finement (mettre des assertions sur le DOM, pas sur le style calculé).
- jsdom n'a pas de layout : `getBoundingClientRect`, tailles et `ResizeObserver` ne sont pas fiables.
- localStorage existe sous jsdom et persiste entre tests d'un même fichier : le vider (`localStorage.clear()`) dans `beforeEach`.
- Le thème Material par défaut est dans `src/styles.scss` (sera personnalisé plus tard).

## Règles d'environnement
- Ne tuer que les processus qu'on a lancés soi-même, par PID, jamais par nom (`taskkill /IM`, `pkill node` interdits).
- Ne pas utiliser un serveur qu'on n'a pas démarré.
- Pour `ng serve`, choisir un port libre (`--port`), et l'arrêter par PID à la fin.

## Contrats
Les modèles, services, mocks, utilitaires et routes sont définis dans `docs/CONTRATS.md` : à lire et respecter à la lettre. Exigences : `CAHIER_DES_CHARGES.md` (IDs Fxx-Cy).
