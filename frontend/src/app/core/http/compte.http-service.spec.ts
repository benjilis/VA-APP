import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Subscription, lastValueFrom } from 'rxjs';
import { Compte } from '../domain/compte.model';
import { CompteService } from '../services/compte.service';
import { CompteHttpService } from './compte.http-service';
import { ErreurApi } from './http-crud';

/*
 * API imposée (B2-C6) : `CompteService` (contrat abstrait) et `CompteHttpService` (`core/http/compte.http-service.ts`),
 * fourni via `{ provide: CompteService, useClass: CompteHttpService }`. Routes : GET/POST /api/comptes,
 * PUT /api/comptes/{id} (corps {role, personneId, actif}), POST /api/comptes/{id}/reinitialiser-mot-de-passe {nouveau}.
 */
const ALICE: Compte = { id: 'c1', identifiant: 'admin', role: 'admin', personneId: null, actif: true, doitChangerMotDePasse: false };
const BOB: Compte = { id: 'c2', identifiant: 'bob', role: 'membre', personneId: 'p1', actif: true, doitChangerMotDePasse: true };

describe('CompteHttpService (B2-C6)', () => {
  let service: CompteService;
  let ctrl: HttpTestingController;
  const abonnements: Subscription[] = [];

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), { provide: CompteService, useClass: CompteHttpService }],
    });
    service = TestBed.inject(CompteService);
    ctrl = TestBed.inject(HttpTestingController);
  });
  afterEach(() => {
    abonnements.splice(0).forEach((s) => s.unsubscribe());
    ctrl.verify();
  });

  it('B2-C6 watchAll : GET /api/comptes et émet la liste', () => {
    const recu: Compte[][] = [];
    abonnements.push(service.watchAll().subscribe((l) => recu.push(l)));
    const req = ctrl.expectOne('/api/comptes');
    expect(req.request.method).toBe('GET');
    req.flush([ALICE, BOB]);
    expect(recu).toEqual([[ALICE, BOB]]);
  });

  it('B2-C6 create : POST /api/comptes avec le corps complet, renvoie le compte créé', async () => {
    const donnees = { identifiant: 'bob', motDePasse: 'MotDePasse-12345', role: 'membre' as const, personneId: 'p1' };
    const p = lastValueFrom(service.create(donnees));
    const req = ctrl.expectOne('/api/comptes');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual(donnees);
    req.flush(BOB, { status: 201, statusText: 'Created' });
    expect(await p).toEqual(BOB);
  });

  it('B2-C6 create sans fiche : personneId null transmis tel quel', async () => {
    const p = lastValueFrom(service.create({ identifiant: 'x', motDePasse: 'MotDePasse-12345', role: 'admin', personneId: null }));
    const req = ctrl.expectOne('/api/comptes');
    expect(req.request.body.personneId).toBeNull();
    req.flush(ALICE, { status: 201, statusText: 'Created' });
    await p;
  });

  it('B2-C6 update : PUT /api/comptes/{id} avec {role, personneId, actif} seulement', async () => {
    const p = lastValueFrom(service.update('c2', { role: 'chef_de_projet', personneId: null, actif: false }));
    const req = ctrl.expectOne('/api/comptes/c2');
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual({ role: 'chef_de_projet', personneId: null, actif: false });
    req.flush({ ...BOB, role: 'chef_de_projet', personneId: null, actif: false });
    expect((await p).role).toBe('chef_de_projet');
  });

  it('B2-C6 reinitialiser : POST /api/comptes/{id}/reinitialiser-mot-de-passe {nouveau}', async () => {
    const p = lastValueFrom(service.reinitialiser('c2', 'Provisoire-12345'), { defaultValue: undefined });
    const req = ctrl.expectOne('/api/comptes/c2/reinitialiser-mot-de-passe');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ nouveau: 'Provisoire-12345' });
    req.flush(null, { status: 204, statusText: 'No Content' });
    await expect(p).resolves.toBeUndefined();
  });

  it.each([
    ['create', () => (s: CompteService) => s.create({ identifiant: 'a', motDePasse: 'MotDePasse-12345', role: 'membre', personneId: null }), '/api/comptes'],
    ['update', () => (s: CompteService) => s.update('c2', { role: 'membre', personneId: null, actif: true }), '/api/comptes/c2'],
    ['reinitialiser', () => (s: CompteService) => s.reinitialiser('c2', 'Provisoire-12345'), '/api/comptes/c2/reinitialiser-mot-de-passe'],
  ])('B2-C6 après une écriture réussie (%s), la liste observée est relue (GET /api/comptes)', async (_nom, fabrique, url) => {
    const recu: Compte[][] = [];
    abonnements.push(service.watchAll().subscribe((l) => recu.push(l)));
    ctrl.expectOne('/api/comptes').flush([ALICE]);
    const p = lastValueFrom(fabrique()(service), { defaultValue: undefined });
    ctrl.expectOne(url).flush(ALICE);
    await p;
    ctrl.expectOne('/api/comptes').flush([ALICE, BOB]);
    expect(recu).toEqual([[ALICE], [ALICE, BOB]]);
  });

  it('B2-C6 cas d’erreur : 409 → ErreurApi avec le detail du serveur et le statut, pas de relecture', async () => {
    const p = lastValueFrom(service.create({ identifiant: 'bob', motDePasse: 'MotDePasse-12345', role: 'membre', personneId: null }));
    ctrl
      .expectOne('/api/comptes')
      .flush({ detail: 'Cet identifiant est déjà utilisé.' }, { status: 409, statusText: 'Conflict' });
    const e = await p.catch((x: unknown) => x);
    expect(e).toBeInstanceOf(ErreurApi);
    expect(e).toMatchObject({ message: 'Cet identifiant est déjà utilisé.', statut: 409 });
  });

  it('B2-C6 cas d’erreur : réinitialisation refusée (400 avec errors) → premier message en ErreurApi', async () => {
    const p = lastValueFrom(service.reinitialiser('c2', 'court'));
    ctrl
      .expectOne('/api/comptes/c2/reinitialiser-mot-de-passe')
      .flush({ errors: { nouveau: ['Le mot de passe doit contenir au moins 12 caractères.'] } }, { status: 400, statusText: 'Bad Request' });
    await expect(p).rejects.toMatchObject({ message: 'Le mot de passe doit contenir au moins 12 caractères.', statut: 400 });
  });

  it('B2-C6 cas d’erreur : serveur injoignable → message réseau standard', async () => {
    const p = lastValueFrom(service.update('c2', { role: 'membre', personneId: null, actif: true }));
    ctrl.expectOne('/api/comptes/c2').error(new ProgressEvent('error'));
    await expect(p).rejects.toMatchObject({ message: 'Le serveur est injoignable. Vérifiez votre connexion et réessayez.', statut: 0 });
  });
});
