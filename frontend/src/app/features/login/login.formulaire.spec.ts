import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { Observable, of, throwError } from 'rxjs';
import { AuthUser } from '../../core/auth/auth.model';
import { AuthService } from '../../core/auth/auth.service';
import { ErreurApi } from '../../core/http/http-crud';
import { Login } from './login';

/*
 * API imposée (B2-C6), mode `formulaire` de la page /login :
 *  - champs natifs `input[data-testid="identifiant"]` et `input[data-testid="mot-de-passe"]` (type password) ;
 *  - bouton de texte exact « Se connecter » (désactivé ou sans effet tant qu'un champ est vide) ;
 *  - erreur du serveur dans un élément `[role="alert"]` ;
 *  - succès : navigation vers `returnUrl` (sinon `/`), ou vers `/mot-de-passe` si doitChangerMotDePasse ;
 *  - aucune liste `[data-testid="compte"]` en mode formulaire.
 */
@Component({ template: '' })
class Vide {}

class FauxAuth extends AuthService {
  override readonly modeConnexion = 'formulaire' as const;
  override readonly doitChangerMotDePasse = signal(false);
  readonly connecterSpy = vi.fn<(i: string, m: string) => Observable<void>>(() => of(undefined));
  readonly user = () => null as AuthUser | null;
  readonly isAuthenticated = () => false;
  availableAccounts = () => [];
  login = () => false;
  logout = () => undefined;
  getAccessToken = () => null;
  connecter = (i: string, m: string) => this.connecterSpy(i, m);
  changerMotDePasse = (): Observable<void> => of(undefined);
}

const pause = (ms = 0): Promise<void> => new Promise((r) => setTimeout(r, ms));
const norm = (s: string | null | undefined): string => (s ?? '').replace(/\s+/g, ' ').trim();

describe('Login en mode formulaire (B2-C6)', () => {
  let auth: FauxAuth;
  let harness: RouterTestingHarness;
  let racine: HTMLElement;

  async function ouvrir(url = '/login'): Promise<void> {
    auth = new FauxAuth();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          { path: 'login', component: Login },
          { path: 'projets', component: Vide },
          { path: 'mot-de-passe', component: Vide },
          { path: '', pathMatch: 'full', component: Vide },
        ]),
        { provide: AuthService, useValue: auth },
      ],
    });
    harness = await RouterTestingHarness.create();
    await harness.navigateByUrl(url);
    racine = harness.fixture.nativeElement as HTMLElement;
    await harness.fixture.whenStable();
  }
  const champ = (id: string): HTMLInputElement => racine.querySelector<HTMLInputElement>(`input[data-testid="${id}"]`)!;
  const bouton = (): HTMLButtonElement | undefined =>
    Array.from(racine.querySelectorAll('button')).find((b) => norm(b.textContent) === 'Se connecter');
  async function saisir(id: string, valeur: string): Promise<void> {
    const el = champ(id);
    expect(el, `champ ${id}`).not.toBeNull();
    el.value = valeur;
    el.dispatchEvent(new Event('input', { bubbles: true }));
    await harness.fixture.whenStable();
  }
  async function soumettre(identifiant = 'jdupont', motDePasse = 'MotDePasse-12345'): Promise<void> {
    await saisir('identifiant', identifiant);
    await saisir('mot-de-passe', motDePasse);
    bouton()!.click();
    await pause(20);
    await harness.fixture.whenStable();
  }
  const router = (): Router => TestBed.inject(Router);

  it('B2-C6 affiche identifiant, mot de passe (masqué) et « Se connecter », sans sélecteur de comptes', async () => {
    await ouvrir();
    expect(champ('identifiant')).not.toBeNull();
    expect(champ('mot-de-passe').type).toBe('password');
    expect(bouton()).toBeDefined();
    expect(racine.querySelectorAll('[data-testid="compte"]')).toHaveLength(0);
  });

  it('B2-C6 la connexion appelle connecter(identifiant, motDePasse)', async () => {
    await ouvrir();
    await soumettre('jdupont', 'MotDePasse-12345');
    expect(auth.connecterSpy).toHaveBeenCalledWith('jdupont', 'MotDePasse-12345');
  });

  it('B2-C6 succès sans returnUrl : navigation vers /', async () => {
    await ouvrir();
    await soumettre();
    await vi.waitFor(() => expect(router().url).toBe('/'));
  });

  it('B2-C6 succès avec returnUrl : navigation vers cette adresse', async () => {
    await ouvrir('/login?returnUrl=%2Fprojets');
    await soumettre();
    await vi.waitFor(() => expect(router().url).toBe('/projets'));
  });

  it('B2-C6 changement de mot de passe obligatoire : navigation vers /mot-de-passe', async () => {
    await ouvrir('/login?returnUrl=%2Fprojets');
    auth.connecterSpy.mockImplementation(() => {
      auth.doitChangerMotDePasse.set(true);
      return of(undefined);
    });
    await soumettre();
    await vi.waitFor(() => expect(router().url).toBe('/mot-de-passe'));
  });

  it('B2-C6 cas limite : champs vides, « Se connecter » n’appelle pas connecter', async () => {
    await ouvrir();
    bouton()!.click();
    await pause(20);
    expect(auth.connecterSpy).not.toHaveBeenCalled();
  });

  it('B2-C6 cas limite : mot de passe vide seul, aucun appel', async () => {
    await ouvrir();
    await saisir('identifiant', 'jdupont');
    bouton()!.click();
    await pause(20);
    expect(auth.connecterSpy).not.toHaveBeenCalled();
  });

  it('B2-C6 cas d’erreur : 401 → message du serveur dans [role="alert"], pas de navigation', async () => {
    await ouvrir();
    auth.connecterSpy.mockImplementation(() => throwError(() => new ErreurApi('Identifiant ou mot de passe incorrect.', 401)));
    await soumettre('jdupont', 'mauvais-mot-de-passe');
    await vi.waitFor(() => expect(norm(racine.querySelector('[role="alert"]')?.textContent)).toContain('Identifiant ou mot de passe incorrect.'));
    expect(router().url).toBe('/login');
  });

  it('B2-C6 cas d’erreur : 429 → message du serveur affiché', async () => {
    await ouvrir();
    auth.connecterSpy.mockImplementation(() =>
      throwError(() => new ErreurApi('Trop de tentatives. Réessayez dans quelques minutes.', 429)),
    );
    await soumettre();
    await vi.waitFor(() =>
      expect(norm(racine.querySelector('[role="alert"]')?.textContent)).toContain('Trop de tentatives. Réessayez dans quelques minutes.'),
    );
  });

  it('B2-C6 aucun [role="alert"] avant toute tentative', async () => {
    await ouvrir();
    expect(racine.querySelector('[role="alert"]')).toBeNull();
  });
});
