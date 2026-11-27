import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { routes } from '../app.routes';
import { AuthService, MockEntraIdAuthService } from '../core/auth/auth.service';
import { MOCK_USERS } from '../core/auth/mock-users';
import { MOCK_LATENCE_MS } from '../core/mock/mock-tokens';
import { provideMockServices } from '../core/mock/provide-mock-services';
import { NotificationService } from '../core/notifications/notification.service';

/*
 * API imposée (F24) :
 *  - garde de route `parametresGuard: CanActivateFn` dans core/auth/droits.guard.ts, branchée sur la route `parametres`
 *    (redirection vers /planning + NotificationService.erreur("Vous n'avez pas accès à cette page.") si !DroitsService.accederParametres())
 *  - lien « Paramètres » de la barre latérale (nav a) absent du DOM pour un non-Admin
 *  - en-tête : [data-testid="role-utilisateur"] = libellé du rôle principal (« Administrateur », « Chef de projet », « Membre »)
 *  - badge [data-testid="badge-conges"] (existant) absent pour un Membre, présent pour Admin et Chef de projet
 */
const ALICE = 0;
const BOB = 1;
const CAMILLE = 2;
const MESSAGE_REFUS = "Vous n'avez pas accès à cette page.";

let harness: RouterTestingHarness;
let racine: HTMLElement;
let erreur: ReturnType<typeof vi.spyOn>;

const stable = async (): Promise<void> => {
  for (let i = 0; i < 4; i++) {
    await new Promise<void>((r) => setTimeout(r, 0));
    await harness.fixture.whenStable();
    harness.fixture.detectChanges();
  }
};
const liens = (): string[] =>
  Array.from(racine.querySelectorAll<HTMLAnchorElement>('nav a')).map((a) => (a.textContent ?? '').replace(/\s+/g, ' ').trim());
const aLien = (libelle: string): boolean => liens().some((t) => t.includes(libelle));
const role = (): string => (racine.querySelector('[data-testid="role-utilisateur"]')?.textContent ?? '').trim();

async function ouvrir(compte: number, url = '/planning'): Promise<void> {
  TestBed.configureTestingModule({
    providers: [
      provideRouter(routes),
      provideMockServices(),
      { provide: MOCK_LATENCE_MS, useValue: 0 },
      { provide: AuthService, useClass: MockEntraIdAuthService },
    ],
  });
  TestBed.inject(AuthService).login(MOCK_USERS[compte].objectId);
  erreur = vi.spyOn(TestBed.inject(NotificationService), 'erreur');
  harness = await RouterTestingHarness.create();
  await harness.navigateByUrl(url);
  racine = harness.fixture.nativeElement as HTMLElement;
  await stable();
}

describe('Shell et route Paramètres : droits (F24)', () => {
  beforeEach(() => {
    sessionStorage.clear();
    localStorage.clear();
  });
  afterEach(() => {
    sessionStorage.clear();
    localStorage.clear();
  });

  it("F24-C5 Alice (Admin) voit l'entrée « Paramètres » dans la barre latérale", async () => {
    await ouvrir(ALICE);
    expect(aLien('Paramètres')).toBe(true);
  });

  it("F24-C5 Bob (Membre) ne voit pas l'entrée « Paramètres » mais voit les autres entrées", async () => {
    await ouvrir(BOB);
    expect(aLien('Paramètres')).toBe(false);
    for (const l of ['Planning', 'Projets', 'Personnes', 'Congés', 'Temps', 'Rapports']) expect(aLien(l), l).toBe(true);
  });

  it("F24-C5 Camille (Chef de projet) ne voit pas l'entrée « Paramètres »", async () => {
    await ouvrir(CAMILLE);
    expect(aLien('Paramètres')).toBe(false);
  });

  it('F24-C5 Alice ouvre /parametres sans redirection ni notification', async () => {
    await ouvrir(ALICE, '/parametres');
    expect(TestBed.inject(Router).url).toContain('/parametres');
    expect(erreur).not.toHaveBeenCalled();
  });

  it('F24-C5 Alice ouvre /parametres/lieux sans redirection', async () => {
    await ouvrir(ALICE, '/parametres/lieux');
    expect(TestBed.inject(Router).url).toBe('/parametres/lieux');
    expect(erreur).not.toHaveBeenCalled();
  });

  it("F24-C5 Bob ouvrant /parametres est redirigé vers /planning avec « Vous n'avez pas accès à cette page. »", async () => {
    await ouvrir(BOB, '/parametres');
    expect(TestBed.inject(Router).url).toBe('/planning');
    expect(erreur).toHaveBeenCalledWith(MESSAGE_REFUS);
  });

  it('F24-C5 Camille ouvrant /parametres/lieux (sous-route) est redirigée vers /planning avec la notification', async () => {
    await ouvrir(CAMILLE, '/parametres/lieux');
    expect(TestBed.inject(Router).url).toBe('/planning');
    expect(erreur).toHaveBeenCalledWith(MESSAGE_REFUS);
  });

  it('F24-C5 Bob ouvrant /parametres/profils est redirigé vers /planning', async () => {
    await ouvrir(BOB, '/parametres/profils');
    expect(TestBed.inject(Router).url).toBe('/planning');
    expect(erreur).toHaveBeenCalledWith(MESSAGE_REFUS);
  });

  it("F24-C5 une navigation vers une page autorisée (/conges) n'émet aucune notification pour Bob", async () => {
    await ouvrir(BOB, '/conges');
    expect(TestBed.inject(Router).url).toBe('/conges');
    expect(erreur).not.toHaveBeenCalled();
  });

  it("F24-C9 l'en-tête affiche « Administrateur » pour Alice", async () => {
    await ouvrir(ALICE);
    expect(role()).toBe('Administrateur');
  });

  it("F24-C9 l'en-tête affiche « Membre » pour Bob", async () => {
    await ouvrir(BOB);
    expect(role()).toBe('Membre');
  });

  it("F24-C9 l'en-tête affiche « Chef de projet » pour Camille", async () => {
    await ouvrir(CAMILLE);
    expect(role()).toBe('Chef de projet');
  });

  it('F24-C6 le badge des congés est présent pour Alice quand des congés sont en attente', async () => {
    await ouvrir(ALICE);
    expect(racine.querySelector('[data-testid="badge-conges"]')).not.toBeNull();
  });

  it('F24-C6 le badge des congés est présent pour Camille (Chef de projet)', async () => {
    await ouvrir(CAMILLE);
    expect(racine.querySelector('[data-testid="badge-conges"]')).not.toBeNull();
  });

  it('F24-C6 le badge des congés est absent pour Bob (Membre) même avec des congés en attente', async () => {
    await ouvrir(BOB);
    expect(racine.querySelector('[data-testid="badge-conges"]')).toBeNull();
    expect(aLien('Congés')).toBe(true);
  });
});
