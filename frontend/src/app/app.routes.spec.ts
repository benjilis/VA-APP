import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { routes } from './app.routes';
import { AuthService, MockEntraIdAuthService } from './core/auth/auth.service';
import { MOCK_USERS } from './core/auth/mock-users';
import { MOCK_LATENCE_MS } from './core/mock/mock-tokens';
import { provideMockServices } from './core/mock/provide-mock-services';

const PAGES = [
  '/planning', '/projets', '/personnes', '/conges', '/temps', '/rapports', '/parametres',
  '/parametres/general', '/parametres/lieux', '/parametres/profils', '/parametres/donnees',
  '/projets/abc', '/projets/abc/plan', '/projets/abc/taches', '/projets/abc/budget',
  '/projets/abc/baseline', '/projets/abc/rapport',
];

describe('Routes de l application', () => {
  let harness: RouterTestingHarness;
  const router = (): Router => TestBed.inject(Router);

  const configurer = async (connecte: boolean): Promise<void> => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter(routes),
        provideMockServices(),
        { provide: MOCK_LATENCE_MS, useValue: 0 },
        { provide: AuthService, useClass: MockEntraIdAuthService },
      ],
    });
    if (connecte) TestBed.inject(AuthService).login(MOCK_USERS[0].objectId);
    harness = await RouterTestingHarness.create();
  };

  beforeEach(() => {
    sessionStorage.clear();
    localStorage.clear();
  });
  afterEach(() => {
    sessionStorage.clear();
    localStorage.clear();
  });

  describe('redirections (utilisateur connecté)', () => {
    it('F01-C3 ouvrir / redirige vers /planning', async () => {
      await configurer(true);
      await harness.navigateByUrl('/');
      expect(router().url).toBe('/planning');
    });

    it('F01-C4 une URL inconnue redirige vers /planning', async () => {
      await configurer(true);
      await harness.navigateByUrl('/cette-page-nexiste-pas');
      expect(router().url).toBe('/planning');
    });

    it('F01-C4 une URL inconnue profonde redirige aussi vers /planning', async () => {
      await configurer(true);
      await harness.navigateByUrl('/projets/abc/inconnu/encore');
      expect(router().url).toBe('/planning');
    });

    it.each(PAGES)('F01-C2 la route %s existe (pas de redirection vers /planning)', async (url) => {
      await configurer(true);
      await harness.navigateByUrl(url);
      expect(router().url).toBe(url);
    });
  });

  describe('authentification (F03)', () => {
    it('F03-C1 un utilisateur non connecté ouvrant /projets est redirigé vers /login?returnUrl=/projets', async () => {
      await configurer(false);
      await harness.navigateByUrl('/projets');
      const arbre = router().parseUrl(router().url);
      expect(arbre.root.children['primary'].segments.map((s) => s.path)).toEqual(['login']);
      expect(arbre.queryParams['returnUrl']).toBe('/projets');
    });

    it('F03-C1 returnUrl conserve la page demandée y compris une URL profonde', async () => {
      await configurer(false);
      await harness.navigateByUrl('/projets/abc/budget');
      expect(router().parseUrl(router().url).queryParams['returnUrl']).toBe('/projets/abc/budget');
    });

    it('F03-C1 la racine / non connecté est aussi protégée', async () => {
      await configurer(false);
      await harness.navigateByUrl('/');
      expect(router().url).toMatch(/^\/login\?returnUrl=/);
    });

    it('F03-C1 /login reste accessible sans connexion', async () => {
      await configurer(false);
      await harness.navigateByUrl('/login');
      expect(router().url).toBe('/login');
    });

    it('F03-C2 choisir un compte sur /login?returnUrl=/personnes connecte et redirige vers /personnes', async () => {
      await configurer(false);
      await harness.navigateByUrl('/personnes');
      expect(router().url).toMatch(/^\/login/);

      cliquerCompte(harness.fixture.nativeElement as HTMLElement, MOCK_USERS[0].name);
      await vi.waitFor(() => expect(router().url).toBe('/personnes'));
      expect(TestBed.inject(AuthService).isAuthenticated()).toBe(true);
      expect(TestBed.inject(AuthService).user()?.name).toBe(MOCK_USERS[0].name);
    });

    it('F03-C2 sans returnUrl, le compte choisi arrive sur /planning', async () => {
      await configurer(false);
      await harness.navigateByUrl('/login');
      cliquerCompte(harness.fixture.nativeElement as HTMLElement, MOCK_USERS[1].name);
      await vi.waitFor(() => expect(router().url).toBe('/planning'));
      expect(TestBed.inject(AuthService).user()?.name).toBe(MOCK_USERS[1].name);
    });

    it('F03-C2 /login propose un bouton par compte de MOCK_USERS', async () => {
      await configurer(false);
      await harness.navigateByUrl('/login');
      const texte = (harness.fixture.nativeElement as HTMLElement).textContent ?? '';
      for (const u of MOCK_USERS) {
        expect(texte).toContain(u.name);
        expect(texte).toContain(u.email);
      }
    });

    it('F03-C3 la session survit au rechargement : nouvelle application, même sessionStorage, pas de redirection vers /login', async () => {
      await configurer(true);
      TestBed.resetTestingModule();
      await configurer(false); // « rechargement » : aucun login explicite, seul le sessionStorage subsiste
      await harness.navigateByUrl('/temps');
      expect(router().url).toBe('/temps');
    });

    it('F03-C3 après déconnexion, une page protégée renvoie vers /login', async () => {
      await configurer(true);
      TestBed.inject(AuthService).logout();
      await harness.navigateByUrl('/rapports');
      expect(router().url).toMatch(/^\/login\?returnUrl=/);
    });

    it('F03-C2 cas limite : identifiant de compte inconnu, on reste sur /login', async () => {
      await configurer(false);
      await harness.navigateByUrl('/login');
      expect(TestBed.inject(AuthService).login('inconnu')).toBe(false);
      expect(router().url).toBe('/login');
    });
  });
});

function cliquerCompte(racine: HTMLElement, nom: string): void {
  const bouton = Array.from(racine.querySelectorAll('button')).find((b) => (b.textContent ?? '').includes(nom));
  expect(bouton, `bouton du compte ${nom}`).toBeDefined();
  bouton!.click();
}
