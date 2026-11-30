import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, RouterStateSnapshot, UrlTree, provideRouter } from '@angular/router';
import { Observable, of } from 'rxjs';
import { routes } from '../../app.routes';
import { AuthUser } from './auth.model';
import { authGuard, doitChangerGuard } from './auth.guard';
import { AuthService } from './auth.service';

/*
 * API imposée (B2-C5/C6) : `doitChangerGuard: CanActivateFn` exporté par `core/auth/auth.guard.ts` ;
 * route top-level `mot-de-passe` (authGuard seulement) ; `doitChangerGuard` sur la route racine du shell.
 */
class FauxAuth extends AuthService {
  override readonly doitChangerMotDePasse = signal(false);
  readonly user = () => ({ objectId: 'x', name: 'x', email: '', tenantId: '', roles: ['Member'] }) as AuthUser;
  readonly isAuthenticated = () => true;
  availableAccounts = () => [];
  login = () => false;
  logout = () => undefined;
  getAccessToken = () => null;
  connecter = (): Observable<void> => of(undefined);
  changerMotDePasse = (): Observable<void> => of(undefined);
}

describe('doitChangerGuard (B2-C6)', () => {
  let auth: FauxAuth;
  beforeEach(() => {
    auth = new FauxAuth();
    TestBed.configureTestingModule({ providers: [provideRouter([]), { provide: AuthService, useValue: auth }] });
  });
  const lancer = () =>
    TestBed.runInInjectionContext(() =>
      doitChangerGuard({} as ActivatedRouteSnapshot, { url: '/planning' } as RouterStateSnapshot),
    );

  it('B2-C6 laisse passer quand aucun changement n’est dû', () => {
    expect(lancer()).toBe(true);
  });

  it('B2-C6 redirige vers /mot-de-passe quand le changement est obligatoire', () => {
    auth.doitChangerMotDePasse.set(true);
    const r = lancer();
    expect(r).toBeInstanceOf(UrlTree);
    expect((r as UrlTree).toString()).toBe('/mot-de-passe');
  });

  it('B2-C6 suit le signal : de nouveau true une fois le mot de passe changé', () => {
    auth.doitChangerMotDePasse.set(true);
    auth.doitChangerMotDePasse.set(false);
    expect(lancer()).toBe(true);
  });
});

describe('routes : mot de passe et comptes (B2-C6)', () => {
  it('B2-C6 la route racine du shell est protégée par authGuard puis doitChangerGuard', () => {
    const shell = routes.find((r) => r.path === '' && r.children);
    expect(shell?.canActivate).toContain(authGuard);
    expect(shell?.canActivate).toContain(doitChangerGuard);
  });

  it('B2-C6 la route top-level /mot-de-passe existe, exige d’être connecté, sans doitChangerGuard (pas de boucle)', () => {
    const r = routes.find((x) => x.path === 'mot-de-passe');
    expect(r).toBeDefined();
    expect(r?.canActivate).toContain(authGuard);
    expect(r?.canActivate ?? []).not.toContain(doitChangerGuard);
  });

  it('B2-C6 la route /parametres/comptes est un enfant de /parametres (réservé Admin par parametresGuard)', () => {
    const parametres = routes.find((r) => r.path === '' && r.children)?.children?.find((c) => c.path === 'parametres');
    expect(parametres?.canActivate?.length ?? 0).toBeGreaterThan(0);
    expect(parametres?.children?.some((c) => c.path === 'comptes')).toBe(true);
  });
});
