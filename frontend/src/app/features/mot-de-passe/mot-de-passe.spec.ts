import { signal } from '@angular/core';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { Observable, of, throwError } from 'rxjs';
import { AuthUser } from '../../core/auth/auth.model';
import { AuthService } from '../../core/auth/auth.service';
import { ErreurApi } from '../../core/http/http-crud';
import { NotificationService } from '../../core/notifications/notification.service';
import { MotDePasse } from './mot-de-passe';

/*
 * API imposée (B2-C6) : composant `MotDePasse` (`features/mot-de-passe/mot-de-passe.ts`), route `/mot-de-passe` ;
 *  - champs natifs `input[data-testid="mot-de-passe-actuel"]`, `input[data-testid="mot-de-passe-nouveau"]`,
 *    `input[data-testid="mot-de-passe-confirmation"]` ;
 *  - bouton de texte exact « Changer le mot de passe » ;
 *  - messages (dans le texte du composant) : « Le mot de passe doit contenir au moins 12 caractères. »,
 *    « Les deux mots de passe ne correspondent pas. », erreur serveur ; en cas d'erreur, `[role="alert"]` contient le message serveur ;
 *  - obligation active : texte « Vous devez changer votre mot de passe avant de continuer. » ;
 *  - succès : NotificationService.succes('Mot de passe modifié.') puis navigation vers `/`.
 */
@Component({ template: '' })
class Vide {}

class FauxAuth extends AuthService {
  override readonly modeConnexion = 'formulaire' as const;
  override readonly doitChangerMotDePasse = signal(false);
  readonly changerSpy = vi.fn<(a: string, n: string) => Observable<void>>(() => of(undefined));
  readonly user = () => ({ objectId: 'c1', name: 'jdupont', email: '', tenantId: '', roles: ['Member'] }) as AuthUser;
  readonly isAuthenticated = () => true;
  availableAccounts = () => [];
  login = () => false;
  logout = () => undefined;
  getAccessToken = () => null;
  connecter = (): Observable<void> => of(undefined);
  changerMotDePasse = (a: string, n: string) => this.changerSpy(a, n);
}

const MSG_COURT = 'Le mot de passe doit contenir au moins 12 caractères.';
const MSG_DIFF = 'Les deux mots de passe ne correspondent pas.';
const MSG_OBLIGATION = 'Vous devez changer votre mot de passe avant de continuer.';
const pause = (ms = 0): Promise<void> => new Promise((r) => setTimeout(r, ms));
const norm = (s: string | null | undefined): string => (s ?? '').replace(/\s+/g, ' ').trim();

describe('Page /mot-de-passe (B2-C6)', () => {
  let auth: FauxAuth;
  let harness: RouterTestingHarness;
  let racine: HTMLElement;
  let succes: ReturnType<typeof vi.spyOn>;

  async function ouvrir(obligatoire = false): Promise<void> {
    auth = new FauxAuth();
    auth.doitChangerMotDePasse.set(obligatoire);
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          { path: 'mot-de-passe', component: MotDePasse },
          { path: '', pathMatch: 'full', component: Vide },
        ]),
        { provide: AuthService, useValue: auth },
      ],
    });
    succes = vi.spyOn(TestBed.inject(NotificationService), 'succes').mockImplementation(() => undefined);
    harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/mot-de-passe');
    racine = harness.fixture.nativeElement as HTMLElement;
    await harness.fixture.whenStable();
  }
  const texte = (): string => norm(racine.textContent);
  async function saisir(id: string, valeur: string): Promise<void> {
    const el = racine.querySelector<HTMLInputElement>(`input[data-testid="${id}"]`);
    expect(el, `champ ${id}`).not.toBeNull();
    el!.value = valeur;
    el!.dispatchEvent(new Event('input', { bubbles: true }));
    el!.dispatchEvent(new Event('blur', { bubbles: true }));
    await harness.fixture.whenStable();
  }
  async function valider(actuel: string, nouveau: string, confirmation: string): Promise<void> {
    await saisir('mot-de-passe-actuel', actuel);
    await saisir('mot-de-passe-nouveau', nouveau);
    await saisir('mot-de-passe-confirmation', confirmation);
    const b = Array.from(racine.querySelectorAll('button')).find((x) => norm(x.textContent) === 'Changer le mot de passe');
    expect(b, 'bouton « Changer le mot de passe »').toBeDefined();
    b!.click();
    await pause(20);
    await harness.fixture.whenStable();
  }

  it('B2-C6 affiche les trois champs, sans texte d’obligation quand elle n’est pas active', async () => {
    await ouvrir(false);
    for (const id of ['mot-de-passe-actuel', 'mot-de-passe-nouveau', 'mot-de-passe-confirmation']) {
      expect(racine.querySelector<HTMLInputElement>(`input[data-testid="${id}"]`)?.type, id).toBe('password');
    }
    expect(texte()).not.toContain(MSG_OBLIGATION);
  });

  it('B2-C6 obligation active : le texte explicatif est affiché', async () => {
    await ouvrir(true);
    expect(texte()).toContain(MSG_OBLIGATION);
  });

  it('B2-C6 succès : changerMotDePasse(actuel, nouveau), notification « Mot de passe modifié. », retour à /', async () => {
    await ouvrir(true);
    await valider('Ancien-12345678', 'Nouveau-12345678', 'Nouveau-12345678');
    expect(auth.changerSpy).toHaveBeenCalledWith('Ancien-12345678', 'Nouveau-12345678');
    expect(succes).toHaveBeenCalledWith('Mot de passe modifié.');
    await vi.waitFor(() => expect(TestBed.inject(Router).url).toBe('/'));
  });

  it('B2-C6 cas limite : exactement 12 caractères est accepté', async () => {
    await ouvrir();
    await valider('Ancien-12345678', '123456789012', '123456789012');
    expect(auth.changerSpy).toHaveBeenCalledWith('Ancien-12345678', '123456789012');
  });

  it('B2-C6 cas limite : 11 caractères → « au moins 12 caractères », aucun appel', async () => {
    await ouvrir();
    await valider('Ancien-12345678', '12345678901', '12345678901');
    expect(texte()).toContain(MSG_COURT);
    expect(auth.changerSpy).not.toHaveBeenCalled();
    expect(succes).not.toHaveBeenCalled();
  });

  it('B2-C6 confirmation différente → « Les deux mots de passe ne correspondent pas. », aucun appel', async () => {
    await ouvrir();
    await valider('Ancien-12345678', 'Nouveau-12345678', 'Nouveau-12345679');
    expect(texte()).toContain(MSG_DIFF);
    expect(auth.changerSpy).not.toHaveBeenCalled();
  });

  it('B2-C6 cas limite : champs vides, aucun appel', async () => {
    await ouvrir();
    await valider('', '', '');
    expect(auth.changerSpy).not.toHaveBeenCalled();
  });

  it('B2-C6 cas d’erreur : le message du serveur est affiché, pas de navigation ni de notification de succès', async () => {
    await ouvrir(true);
    auth.changerSpy.mockImplementation(() => throwError(() => new ErreurApi('Mot de passe actuel incorrect.', 400)));
    await valider('faux', 'Nouveau-12345678', 'Nouveau-12345678');
    await vi.waitFor(() => expect(norm(racine.querySelector('[role="alert"]')?.textContent)).toContain('Mot de passe actuel incorrect.'));
    expect(succes).not.toHaveBeenCalled();
    expect(TestBed.inject(Router).url).toBe('/mot-de-passe');
  });
});
