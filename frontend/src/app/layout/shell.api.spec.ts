import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Observable, of } from 'rxjs';
import { AuthUser } from '../core/auth/auth.model';
import { AuthService } from '../core/auth/auth.service';
import { ModeDonnees } from '../core/config/mode-donnees.model';
import { MODE_DONNEES_JETON } from '../core/config/mode-donnees.jeton';
import { MOCK_LATENCE_MS } from '../core/mock/mock-tokens';
import { provideMockServices } from '../core/mock/provide-mock-services';
import { Shell } from './shell';

/*
 * API imposée (B2-C6) : dans le Shell, un lien (`a`) « Changer mon mot de passe » vers `/mot-de-passe` quand
 * `auth.modeConnexion === 'formulaire'` ; un lien « Comptes » vers `/parametres/comptes` seulement si le mode de
 * données (MODE_DONNEES_JETON) est `api` ET que l'utilisateur est Admin. « Déconnexion » appelle auth.logout().
 */
class FauxAuth extends AuthService {
  override readonly doitChangerMotDePasse = signal(false);
  readonly logoutSpy = vi.fn();
  override readonly modeConnexion: 'selecteur' | 'formulaire';
  private readonly roles: string[];
  constructor(mode: 'selecteur' | 'formulaire', roles: string[]) {
    super();
    this.modeConnexion = mode;
    this.roles = roles;
  }
  readonly user = () => ({ objectId: 'c1', name: 'jdupont', email: '', tenantId: '', roles: this.roles }) as AuthUser;
  readonly isAuthenticated = () => true;
  availableAccounts = () => [];
  login = () => false;
  logout = () => this.logoutSpy();
  getAccessToken = () => null;
  connecter = (): Observable<void> => of(undefined);
  changerMotDePasse = (): Observable<void> => of(undefined);
}

async function rendre(mode: ModeDonnees, connexion: 'selecteur' | 'formulaire', roles: string[]) {
  const auth = new FauxAuth(connexion, roles);
  TestBed.configureTestingModule({
    imports: [Shell],
    providers: [
      provideRouter([]),
      provideMockServices(),
      { provide: MOCK_LATENCE_MS, useValue: 0 },
      { provide: AuthService, useValue: auth },
      { provide: MODE_DONNEES_JETON, useValue: mode },
    ],
  });
  const fixture = TestBed.createComponent(Shell);
  await fixture.whenStable();
  fixture.detectChanges();
  const racine = fixture.nativeElement as HTMLElement;
  const liens = Array.from(racine.querySelectorAll<HTMLAnchorElement>('a'));
  const lien = (libelle: string) => liens.find((a) => (a.textContent ?? '').replace(/\s+/g, ' ').includes(libelle));
  return { auth, racine, lien };
}

describe('Shell : menu en mode api (B2-C6)', () => {
  beforeEach(() => localStorage.clear());

  it('B2-C6 mode formulaire : lien « Changer mon mot de passe » vers /mot-de-passe', async () => {
    const { lien } = await rendre('api', 'formulaire', ['Member']);
    expect(lien('Changer mon mot de passe')?.getAttribute('href')).toBe('/mot-de-passe');
  });

  it('B2-C6 mode sélecteur : pas de « Changer mon mot de passe »', async () => {
    const { lien } = await rendre('mocks', 'selecteur', ['Admin']);
    expect(lien('Changer mon mot de passe')).toBeUndefined();
  });

  it('B2-C6 admin en mode api : lien « Comptes » vers /parametres/comptes', async () => {
    const { lien } = await rendre('api', 'formulaire', ['Admin']);
    expect(lien('Comptes')?.getAttribute('href')).toBe('/parametres/comptes');
  });

  it('B2-C6 cas limite : admin en mode mocks, « Comptes » est masqué', async () => {
    const { lien } = await rendre('mocks', 'selecteur', ['Admin']);
    expect(lien('Comptes')).toBeUndefined();
  });

  it.each([['ProjectManager'], ['Member']])('B2-C6 cas limite : %s en mode api, « Comptes » est masqué', async (role) => {
    const { lien } = await rendre('api', 'formulaire', [role]);
    expect(lien('Comptes')).toBeUndefined();
  });

  it('B2-C6 « Déconnexion » appelle auth.logout()', async () => {
    const { auth, racine } = await rendre('api', 'formulaire', ['Member']);
    const b = Array.from(racine.querySelectorAll('button')).find((x) => (x.textContent ?? '').trim() === 'Déconnexion');
    b!.click();
    expect(auth.logoutSpy).toHaveBeenCalledTimes(1);
  });
});
