import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { routes } from './app.routes';
import { AuthService, MockEntraIdAuthService } from './core/auth/auth.service';
import { parametresGuard } from './core/auth/droits.guard';
import { MOCK_USERS } from './core/auth/mock-users';
import { MOCK_LATENCE_MS } from './core/mock/mock-tokens';
import { provideMockServices } from './core/mock/provide-mock-services';
import { NotificationService } from './core/notifications/notification.service';

/*
 * API imposée : core/auth/droits.guard.ts exporte `parametresGuard: CanActivateFn`, branchée sur la route `parametres` de app.routes.ts
 * (canActivate). Elle renvoie true pour l'Admin ; sinon notifie « Vous n'avez pas accès à cette page. » et redirige vers /planning.
 */
function configurer(compte: number): void {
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
  TestBed.inject(AuthService).login(MOCK_USERS[compte].objectId);
}
const routeParametres = () => routes.flatMap((r) => r.children ?? []).find((r) => r.path === 'parametres');

describe('Routes : garde Paramètres (F24-C5)', () => {
  afterEach(() => {
    sessionStorage.clear();
    localStorage.clear();
  });

  it('F24-C5 la route « parametres » est protégée par parametresGuard', () => {
    expect(routeParametres()?.canActivate).toContain(parametresGuard);
  });

  it('F24-C5 la garde est une fonction exportée par core/auth/droits.guard', () => {
    expect(typeof parametresGuard).toBe('function');
  });

  it("F24-C5 Bob : /parametres redirige vers /planning avec la notification d'erreur", async () => {
    configurer(1);
    const erreur = vi.spyOn(TestBed.inject(NotificationService), 'erreur');
    await (await RouterTestingHarness.create()).navigateByUrl('/parametres');
    expect(TestBed.inject(Router).url).toBe('/planning');
    expect(erreur).toHaveBeenCalledWith("Vous n'avez pas accès à cette page.");
  });

  it("F24-C5 Camille : /parametres/lieux redirige vers /planning avec la notification d'erreur", async () => {
    configurer(2);
    const erreur = vi.spyOn(TestBed.inject(NotificationService), 'erreur');
    await (await RouterTestingHarness.create()).navigateByUrl('/parametres/lieux');
    expect(TestBed.inject(Router).url).toBe('/planning');
    expect(erreur).toHaveBeenCalledWith("Vous n'avez pas accès à cette page.");
  });

  it('F24-C5 Alice : /parametres/lieux reste accessible, sans notification', async () => {
    configurer(0);
    const erreur = vi.spyOn(TestBed.inject(NotificationService), 'erreur');
    await (await RouterTestingHarness.create()).navigateByUrl('/parametres/lieux');
    expect(TestBed.inject(Router).url).toBe('/parametres/lieux');
    expect(erreur).not.toHaveBeenCalled();
  });
});
