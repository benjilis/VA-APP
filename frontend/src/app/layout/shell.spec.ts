import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { routes } from '../app.routes';
import { AuthService, MockEntraIdAuthService } from '../core/auth/auth.service';
import { MOCK_USERS } from '../core/auth/mock-users';
import { MOCK_LATENCE_MS } from '../core/mock/mock-tokens';
import { provideMockServices } from '../core/mock/provide-mock-services';

const MENU: { libelle: string; url: string }[] = [
  { libelle: 'Planning', url: '/planning' },
  { libelle: 'Projets', url: '/projets' },
  { libelle: 'Personnes', url: '/personnes' },
  { libelle: 'Congés', url: '/conges' },
  { libelle: 'Temps', url: '/temps' },
  { libelle: 'Rapports', url: '/rapports' },
  { libelle: 'Paramètres', url: '/parametres' },
];

describe('Shell (barre latérale et en-tête)', () => {
  let harness: RouterTestingHarness;
  let racine: HTMLElement;

  /** Liens de la barre latérale, dans l'ordre du DOM, avec le libellé du menu qu'ils portent. */
  const liensMenu = (): { libelle: string; lien: HTMLAnchorElement }[] => {
    const trouves: { libelle: string; lien: HTMLAnchorElement }[] = [];
    racine.querySelectorAll<HTMLAnchorElement>('nav a').forEach((lien) => {
      const texte = (lien.textContent ?? '').replace(/\s+/g, ' ');
      const entree = MENU.find((m) => texte.includes(m.libelle));
      if (entree) trouves.push({ libelle: entree.libelle, lien });
    });
    return trouves;
  };

  beforeEach(async () => {
    sessionStorage.clear();
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideRouter(routes),
        provideMockServices(),
        { provide: MOCK_LATENCE_MS, useValue: 0 },
        { provide: AuthService, useClass: MockEntraIdAuthService },
      ],
    });
    TestBed.inject(AuthService).login(MOCK_USERS[0].objectId);
    harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/planning');
    racine = harness.fixture.nativeElement as HTMLElement;
  });
  afterEach(() => {
    sessionStorage.clear();
    localStorage.clear();
  });

  it('F01-C1 la barre latérale affiche Planning, Projets, Personnes, Congés, Temps, Rapports, Paramètres dans cet ordre', () => {
    expect(liensMenu().map((l) => l.libelle)).toEqual(MENU.map((m) => m.libelle));
  });

  it('F01-C1 chaque libellé n apparaît qu une fois dans la barre latérale', () => {
    expect(liensMenu()).toHaveLength(MENU.length);
  });

  it.each(MENU)('F01-C2 cliquer « $libelle » navigue vers $url et marque l élément actif', async ({ libelle, url }) => {
    const cible = liensMenu().find((l) => l.libelle === libelle)!.lien;
    cible.click();
    await harness.fixture.whenStable();
    await vi.waitFor(() => expect(TestBed.inject(Router).url).toBe(url));

    const apres = liensMenu();
    expect(apres.find((l) => l.libelle === libelle)!.lien.getAttribute('aria-current')).toBe('page');
    for (const autre of apres.filter((l) => l.libelle !== libelle)) {
      expect(autre.lien.getAttribute('aria-current'), autre.libelle).not.toBe('page');
    }
  });

  it('F01-C2 les liens portent les bons href', () => {
    for (const { libelle, lien } of liensMenu()) {
      expect(lien.getAttribute('href'), libelle).toBe(MENU.find((m) => m.libelle === libelle)!.url);
    }
  });

  it('F01-C2 l élément actif suit la navigation : un seul aria-current="page" à la fois', async () => {
    liensMenu().find((l) => l.libelle === 'Congés')!.lien.click();
    await vi.waitFor(() => expect(TestBed.inject(Router).url).toBe('/conges'));
    await harness.fixture.whenStable();
    const actifs = liensMenu().filter((l) => l.lien.getAttribute('aria-current') === 'page');
    expect(actifs.map((l) => l.libelle)).toEqual(['Congés']);
  });

  it('F01-C5 l en-tête affiche le nom de l utilisateur connecté', () => {
    expect(racine.textContent).toContain(MOCK_USERS[0].name);
  });

  it('F01-C5 l en-tête affiche le nom du compte connecté, pas un nom figé (autre compte)', async () => {
    TestBed.inject(AuthService).login(MOCK_USERS[1].objectId);
    harness.fixture.detectChanges();
    await harness.fixture.whenStable();
    expect(racine.textContent).toContain(MOCK_USERS[1].name);
  });

  it('F01-C5 l en-tête contient un bouton « Déconnexion »', () => {
    const boutons = Array.from(racine.querySelectorAll('button')).filter((b) => (b.textContent ?? '').trim() === 'Déconnexion');
    expect(boutons).toHaveLength(1);
  });

  it('F03-C3 « Déconnexion » termine la session et renvoie vers /login', async () => {
    const bouton = Array.from(racine.querySelectorAll('button')).find((b) => (b.textContent ?? '').trim() === 'Déconnexion')!;
    bouton.click();
    await vi.waitFor(() => expect(TestBed.inject(Router).url).toMatch(/^\/login/));
    expect(TestBed.inject(AuthService).isAuthenticated()).toBe(false);
    expect(new MockEntraIdAuthService().isAuthenticated()).toBe(false);
  });
});
