import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { lastValueFrom } from 'rxjs';
import { ApiAuthService } from './api-auth.service';
import { AuthService } from './auth.service';

/*
 * API imposée (B2-C4) : `ApiAuthService extends AuthService` (`core/auth/api-auth.service.ts`, `@Injectable()`),
 * `modeConnexion = 'formulaire'`, routes /api/auth/{moi,connexion,deconnexion,mot-de-passe} (CONTRATS-API §2.3 et §3.3).
 */
const ID = 'cccccccc-0000-0000-0000-000000000001';
const PERSONNE = 'dddddddd-0000-0000-0000-000000000001';
const MOI = { id: ID, identifiant: 'jdupont', role: 'chef_de_projet', personneId: PERSONNE, doitChangerMotDePasse: false };

describe('ApiAuthService (B2-C4)', () => {
  let auth: AuthService;
  let ctrl: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), { provide: AuthService, useClass: ApiAuthService }],
    });
    auth = TestBed.inject(AuthService);
    ctrl = TestBed.inject(HttpTestingController);
  });
  afterEach(() => ctrl.verify());

  const attendre = (o: ReturnType<AuthService['initialiser']>) => lastValueFrom(o, { defaultValue: undefined });

  async function connecterMoi(corps: object = MOI): Promise<void> {
    const p = attendre(auth.connecter('jdupont', 'MotDePasse-12345'));
    ctrl.expectOne('/api/auth/connexion').flush(corps);
    await p;
  }

  it('B2-C4 est une implémentation de AuthService en mode formulaire, sans sélecteur de comptes', () => {
    expect(auth).toBeInstanceOf(ApiAuthService);
    expect(auth.modeConnexion).toBe('formulaire');
    expect(auth.availableAccounts()).toEqual([]);
    expect(auth.login('x')).toBe(false);
    expect(auth.getAccessToken()).toBeNull();
    expect(auth.user()).toBeNull();
    expect(auth.isAuthenticated()).toBe(false);
    expect(auth.doitChangerMotDePasse()).toBe(false);
  });

  describe('initialiser', () => {
    it('B2-C4 GET /api/auth/moi : 200 restaure la session (utilisateur converti)', async () => {
      const p = attendre(auth.initialiser());
      const req = ctrl.expectOne('/api/auth/moi');
      expect(req.request.method).toBe('GET');
      req.flush(MOI);
      await p;
      expect(auth.isAuthenticated()).toBe(true);
      expect(auth.user()).toEqual({
        objectId: ID,
        name: 'jdupont',
        email: '',
        tenantId: '',
        roles: ['ProjectManager'],
        personneId: PERSONNE,
      });
    });

    it('B2-C4 la session restaurée reprend doitChangerMotDePasse', async () => {
      const p = attendre(auth.initialiser());
      ctrl.expectOne('/api/auth/moi').flush({ ...MOI, doitChangerMotDePasse: true });
      await p;
      expect(auth.doitChangerMotDePasse()).toBe(true);
    });

    it('B2-C4 401 : non connecté et l’observable se termine sans erreur', async () => {
      const p = attendre(auth.initialiser());
      ctrl.expectOne('/api/auth/moi').flush({ title: 'Non autorisé' }, { status: 401, statusText: 'Unauthorized' });
      await expect(p).resolves.toBeUndefined();
      expect(auth.isAuthenticated()).toBe(false);
      expect(auth.user()).toBeNull();
    });

    it('B2-C4 erreur réseau : non connecté, sans erreur', async () => {
      const p = attendre(auth.initialiser());
      ctrl.expectOne('/api/auth/moi').error(new ProgressEvent('error'));
      await expect(p).resolves.toBeUndefined();
      expect(auth.isAuthenticated()).toBe(false);
    });
  });

  describe('conversion des rôles', () => {
    it.each([
      ['admin', ['Admin']],
      ['chef_de_projet', ['ProjectManager']],
      ['membre', ['Member']],
    ])('B2-C4 rôle %s → %j', async (role, attendu) => {
      await connecterMoi({ ...MOI, role });
      expect(auth.user()?.roles).toEqual(attendu);
    });

    it('B2-C4 un compte sans fiche liée a personneId null', async () => {
      await connecterMoi({ ...MOI, personneId: null });
      expect(auth.user()?.personneId).toBeNull();
    });
  });

  describe('connecter', () => {
    it('B2-C4 POST /api/auth/connexion {identifiant, motDePasse} → utilisateur connecté', async () => {
      const p = attendre(auth.connecter('jdupont', 'MotDePasse-12345'));
      const req = ctrl.expectOne('/api/auth/connexion');
      expect(req.request.method).toBe('POST');
      expect(req.request.body).toEqual({ identifiant: 'jdupont', motDePasse: 'MotDePasse-12345' });
      req.flush(MOI);
      await p;
      expect(auth.isAuthenticated()).toBe(true);
      expect(auth.user()?.name).toBe('jdupont');
      expect(auth.user()?.objectId).toBe(ID);
      expect(auth.doitChangerMotDePasse()).toBe(false);
    });

    it('B2-C4 doitChangerMotDePasse vrai renvoyé par le serveur est exposé', async () => {
      await connecterMoi({ ...MOI, role: 'admin', doitChangerMotDePasse: true });
      expect(auth.doitChangerMotDePasse()).toBe(true);
    });

    it('B2-C4 401 : erreur dont le message est le detail du serveur, non connecté', async () => {
      const p = lastValueFrom(auth.connecter('jdupont', 'mauvais'));
      ctrl
        .expectOne('/api/auth/connexion')
        .flush({ detail: 'Identifiant ou mot de passe incorrect.' }, { status: 401, statusText: 'Unauthorized' });
      await expect(p).rejects.toMatchObject({ message: 'Identifiant ou mot de passe incorrect.', statut: 401 });
      expect(auth.isAuthenticated()).toBe(false);
    });

    it('B2-C4 429 : erreur dont le message est le detail du serveur', async () => {
      const p = lastValueFrom(auth.connecter('jdupont', 'x'));
      ctrl
        .expectOne('/api/auth/connexion')
        .flush({ detail: 'Trop de tentatives. Réessayez dans quelques minutes.' }, { status: 429, statusText: 'Too Many Requests' });
      await expect(p).rejects.toMatchObject({ message: 'Trop de tentatives. Réessayez dans quelques minutes.', statut: 429 });
    });
  });

  describe('logout', () => {
    it('B2-C4 POST /api/auth/deconnexion puis oubli local', async () => {
      await connecterMoi();
      auth.logout();
      const req = ctrl.expectOne('/api/auth/deconnexion');
      expect(req.request.method).toBe('POST');
      req.flush(null, { status: 204, statusText: 'No Content' });
      await vi.waitFor(() => expect(auth.isAuthenticated()).toBe(false));
      expect(auth.user()).toBeNull();
    });

    it('B2-C4 cas d’erreur : l’appel échoue (500) mais l’utilisateur est quand même oublié', async () => {
      await connecterMoi();
      auth.logout();
      ctrl.expectOne('/api/auth/deconnexion').flush({}, { status: 500, statusText: 'Server Error' });
      await vi.waitFor(() => expect(auth.isAuthenticated()).toBe(false));
      expect(auth.user()).toBeNull();
    });

    it('B2-C4 cas d’erreur : serveur injoignable, l’utilisateur est quand même oublié', async () => {
      await connecterMoi();
      auth.logout();
      ctrl.expectOne('/api/auth/deconnexion').error(new ProgressEvent('error'));
      await vi.waitFor(() => expect(auth.isAuthenticated()).toBe(false));
    });
  });

  describe('changerMotDePasse', () => {
    it('B2-C4 POST /api/auth/mot-de-passe {actuel, nouveau} et remet le drapeau à faux', async () => {
      await connecterMoi({ ...MOI, doitChangerMotDePasse: true });
      expect(auth.doitChangerMotDePasse()).toBe(true);
      const p = attendre(auth.changerMotDePasse('Ancien-12345678', 'Nouveau-12345678'));
      const req = ctrl.expectOne('/api/auth/mot-de-passe');
      expect(req.request.method).toBe('POST');
      expect(req.request.body).toEqual({ actuel: 'Ancien-12345678', nouveau: 'Nouveau-12345678' });
      req.flush(null, { status: 204, statusText: 'No Content' });
      await p;
      expect(auth.doitChangerMotDePasse()).toBe(false);
      expect(auth.isAuthenticated()).toBe(true);
    });

    it('B2-C4 cas d’erreur : 400 → message du serveur, le drapeau reste vrai', async () => {
      await connecterMoi({ ...MOI, doitChangerMotDePasse: true });
      const p = lastValueFrom(auth.changerMotDePasse('faux', 'Nouveau-12345678'));
      ctrl
        .expectOne('/api/auth/mot-de-passe')
        .flush({ detail: 'Mot de passe actuel incorrect.' }, { status: 400, statusText: 'Bad Request' });
      await expect(p).rejects.toMatchObject({ message: 'Mot de passe actuel incorrect.', statut: 400 });
      expect(auth.doitChangerMotDePasse()).toBe(true);
    });
  });

  describe('oublierSession', () => {
    it('B2-C4 oublie l’utilisateur sans aucun appel HTTP', async () => {
      await connecterMoi();
      auth.oublierSession();
      expect(auth.user()).toBeNull();
      expect(auth.isAuthenticated()).toBe(false);
      ctrl.expectNone('/api/auth/deconnexion');
    });
  });
});
