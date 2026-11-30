import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { lastValueFrom } from 'rxjs';
import { MODE_DONNEES_JETON } from '../config/mode-donnees.jeton';
import { ApiAuthService } from './api-auth.service';
import { authInterceptor } from './auth.interceptor';
import { AuthService, MockEntraIdAuthService } from './auth.service';
import { MOCK_USERS } from './mock-users';

/*
 * API imposée (B2-C5) : `MODE_DONNEES_JETON` (`core/config/mode-donnees.jeton.ts`, InjectionToken<ModeDonnees>,
 * factory → MODE_DONNEES) lu par `authInterceptor`. En mode api : pas d'en-têtes d'authentification ;
 * 401 hors /api/auth/connexion et /api/auth/moi → auth.oublierSession() puis navigation /login?returnUrl=<url courante> ;
 * 403 « Changement de mot de passe obligatoire. » → navigation /mot-de-passe ; l'erreur est toujours propagée.
 */
@Component({ template: '' })
class Vide {}

const ROUTES = ['planning', 'login', 'mot-de-passe'].map((path) => ({ path, component: Vide }));
const MOI = { id: 'cccccccc-0000-0000-0000-000000000001', identifiant: 'jdupont', role: 'membre', personneId: null, doitChangerMotDePasse: false };
const MSG_OBLIGATOIRE = 'Changement de mot de passe obligatoire.';
const pause = (ms = 20): Promise<void> => new Promise((r) => setTimeout(r, ms));

describe('authInterceptor : jeton de mode (B2-C5)', () => {
  it('B2-C5 le jeton MODE_DONNEES_JETON vaut « mocks » par défaut (MODE_DONNEES des tests)', () => {
    expect(TestBed.inject(MODE_DONNEES_JETON)).toBe('mocks');
  });
});

describe('authInterceptor en mode api (B2-C5)', () => {
  let http: HttpClient;
  let ctrl: HttpTestingController;
  let auth: AuthService;
  let router: Router;
  let oublier: ReturnType<typeof vi.spyOn>;

  beforeEach(async () => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter(ROUTES),
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
        { provide: MODE_DONNEES_JETON, useValue: 'api' },
        { provide: AuthService, useClass: ApiAuthService },
      ],
    });
    http = TestBed.inject(HttpClient);
    ctrl = TestBed.inject(HttpTestingController);
    auth = TestBed.inject(AuthService);
    router = TestBed.inject(Router);
    const p = lastValueFrom(auth.connecter('jdupont', 'MotDePasse-12345'), { defaultValue: undefined });
    ctrl.expectOne('/api/auth/connexion').flush(MOI);
    await p;
    await router.navigateByUrl('/planning');
    oublier = vi.spyOn(auth, 'oublierSession');
  });
  afterEach(() => ctrl.verify());

  const erreurDe = (url: string, statut: number, corps: object = {}) => {
    const recu = vi.fn();
    http.get(url).subscribe({ error: recu });
    ctrl.expectOne(url).flush(corps, { status: statut, statusText: 'Erreur' });
    return recu;
  };

  it('B2-C5 aucune en-tête Authorization ni X-Fake-User, même connecté', () => {
    http.get('/api/projets').subscribe();
    const req = ctrl.expectOne('/api/projets');
    expect(req.request.headers.has('Authorization')).toBe(false);
    expect(req.request.headers.has('X-Fake-User')).toBe(false);
    req.flush([]);
  });

  it('B2-C5 401 sur une route de données : oublierSession puis /login avec returnUrl, erreur propagée', async () => {
    const recu = erreurDe('/api/projets', 401, { detail: 'Non connecté.' });
    expect(oublier).toHaveBeenCalledTimes(1);
    expect(recu).toHaveBeenCalledTimes(1);
    await vi.waitFor(() => expect(router.url.startsWith('/login')).toBe(true));
    expect(router.parseUrl(router.url).queryParams['returnUrl']).toBe('/planning');
  });

  it.each(['/api/auth/connexion', '/api/auth/moi'])(
    'B2-C5 cas limite : 401 sur %s ne déclenche ni oubli de session ni navigation, erreur propagée',
    async (url) => {
      const recu = erreurDe(url, 401, { detail: 'Identifiant ou mot de passe incorrect.' });
      await pause();
      expect(oublier).not.toHaveBeenCalled();
      expect(router.url).toBe('/planning');
      expect(recu).toHaveBeenCalledTimes(1);
    },
  );

  it('B2-C5 403 « Changement de mot de passe obligatoire. » : navigation vers /mot-de-passe, erreur propagée', async () => {
    const recu = erreurDe('/api/projets', 403, { detail: MSG_OBLIGATOIRE });
    await vi.waitFor(() => expect(router.url).toBe('/mot-de-passe'));
    expect(recu).toHaveBeenCalledTimes(1);
    expect(oublier).not.toHaveBeenCalled();
  });

  it('B2-C5 cas limite : un autre 403 (droits) ne navigue pas et ne coupe pas la session', async () => {
    const recu = erreurDe('/api/projets', 403, { detail: "Vous n'avez pas accès à cette page." });
    await pause();
    expect(router.url).toBe('/planning');
    expect(oublier).not.toHaveBeenCalled();
    expect(recu).toHaveBeenCalledTimes(1);
  });

  it('B2-C5 cas d’erreur : un 500 est propagé sans effet de bord', async () => {
    const recu = erreurDe('/api/projets', 500, { detail: 'Boum' });
    await pause();
    expect(router.url).toBe('/planning');
    expect(oublier).not.toHaveBeenCalled();
    expect(recu).toHaveBeenCalledTimes(1);
  });
});

describe('authInterceptor en mode mocks (B2-C5 / B2-C1)', () => {
  let http: HttpClient;
  let ctrl: HttpTestingController;
  let router: Router;

  beforeEach(async () => {
    sessionStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideRouter(ROUTES),
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
        { provide: MODE_DONNEES_JETON, useValue: 'mocks' },
        { provide: AuthService, useClass: MockEntraIdAuthService },
      ],
    });
    http = TestBed.inject(HttpClient);
    ctrl = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
    TestBed.inject(AuthService).login(MOCK_USERS[0].objectId);
    await router.navigateByUrl('/planning');
  });
  afterEach(() => {
    ctrl.verify();
    sessionStorage.clear();
  });

  it('B2-C5 les en-têtes Authorization et X-Fake-User sont toujours posés', () => {
    http.get('/api/exemple').subscribe();
    const req = ctrl.expectOne('/api/exemple');
    expect(req.request.headers.get('X-Fake-User')).toBe(MOCK_USERS[0].objectId);
    expect(req.request.headers.get('Authorization')).toMatch(/^Bearer \S+/);
    req.flush({});
  });

  it('B2-C5 un 401 ne déconnecte pas et ne navigue pas (comportement actuel)', async () => {
    const auth = TestBed.inject(AuthService);
    const recu = vi.fn();
    http.get('/api/exemple').subscribe({ error: recu });
    ctrl.expectOne('/api/exemple').flush({}, { status: 401, statusText: 'Unauthorized' });
    await pause();
    expect(auth.isAuthenticated()).toBe(true);
    expect(router.url).toBe('/planning');
    expect(recu).toHaveBeenCalledTimes(1);
  });
});
