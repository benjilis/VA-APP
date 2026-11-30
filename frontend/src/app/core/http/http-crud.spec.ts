import { HttpClient, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import {
  ErreurApi, HttpCrud, MESSAGE_ERREUR_RESEAU, RafraichissementDonnees, URL_API,
} from './http-crud';

interface Chose { id: string; nom: string }

describe('HttpCrud (B2-C2)', () => {
  const URL = `${URL_API}/choses`;
  const SANS_CONTENU = { status: 204, statusText: 'No Content' };
  let crud: HttpCrud<Chose>;
  let http: HttpTestingController;
  let rafraichissement: RafraichissementDonnees;
  const a: Chose = { id: 'a', nom: 'A' };
  const b: Chose = { id: 'b', nom: 'B' };

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    http = TestBed.inject(HttpTestingController);
    rafraichissement = TestBed.inject(RafraichissementDonnees);
    crud = new HttpCrud<Chose>(TestBed.inject(HttpClient), rafraichissement, URL);
  });

  afterEach(() => http.verify());

  it('B2-C2 URL_API vaut /api', () => {
    expect(URL_API).toBe('/api');
  });

  it('B2-C2 list : GET sur l\'URL', () => {
    let res: unknown;
    crud.list().subscribe((v) => (res = v));
    const req = http.expectOne(URL);
    expect(req.request.method).toBe('GET');
    req.flush([a, b]);
    expect(res).toEqual([a, b]);
  });

  it('B2-C2 get : GET /{id}', () => {
    let res: unknown;
    crud.get('a').subscribe((v) => (res = v));
    const req = http.expectOne(`${URL}/a`);
    expect(req.request.method).toBe('GET');
    req.flush(a);
    expect(res).toEqual(a);
  });

  it('B2-C2 get : renvoie undefined sur 404', () => {
    let res: unknown = 'non-emis';
    crud.get('zzz').subscribe((v) => (res = v));
    http.expectOne(`${URL}/zzz`).flush({ title: 'Not Found' }, { status: 404, statusText: 'Not Found' });
    expect(res).toBeUndefined();
  });

  it('B2-C2 get : une erreur autre que 404 devient une ErreurApi', () => {
    let erreur: unknown;
    crud.get('a').subscribe({ error: (e: unknown) => (erreur = e) });
    http.expectOne(`${URL}/a`).flush({ detail: 'Accès refusé.' }, { status: 403, statusText: 'Forbidden' });
    expect(erreur).toBeInstanceOf(ErreurApi);
    expect((erreur as ErreurApi).statut).toBe(403);
    expect((erreur as ErreurApi).message).toBe('Accès refusé.');
  });

  it('B2-C2 create : POST sur l\'URL avec le corps', () => {
    let res: unknown;
    crud.create({ nom: 'A' }).subscribe((v) => (res = v));
    const req = http.expectOne(URL);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ nom: 'A' });
    req.flush(a, { status: 201, statusText: 'Created' });
    expect(res).toEqual(a);
  });

  it('B2-C2 update : PUT /{id} avec l\'entité complète', () => {
    let res: unknown;
    crud.update(a).subscribe((v) => (res = v));
    const req = http.expectOne(`${URL}/a`);
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual(a);
    req.flush(a);
    expect(res).toEqual(a);
  });

  it('B2-C2 delete : DELETE /{id}', () => {
    let fini = false;
    crud.delete('a').subscribe({ complete: () => (fini = true) });
    const req = http.expectOne(`${URL}/a`);
    expect(req.request.method).toBe('DELETE');
    req.flush(null, SANS_CONTENU);
    expect(fini).toBe(true);
  });

  it('B2-C2 erreur 409 ProblemDetails : ErreurApi, message = detail, statut = 409', () => {
    let erreur: unknown;
    crud.create({ nom: 'A' }).subscribe({ error: (e: unknown) => (erreur = e) });
    http.expectOne(URL).flush(
      { title: 'Conflict', status: 409, detail: 'Cette compétence existe déjà.' },
      { status: 409, statusText: 'Conflict' },
    );
    expect(erreur).toBeInstanceOf(ErreurApi);
    expect((erreur as ErreurApi).message).toBe('Cette compétence existe déjà.');
    expect((erreur as ErreurApi).statut).toBe(409);
  });

  it('B2-C2 erreur 400 avec errors : message = premier message, erreurs conservées', () => {
    let erreur: unknown;
    const errors = { nom: ['Le nom est obligatoire.', 'Autre'], email: ['E-mail invalide.'] };
    crud.update(a).subscribe({ error: (e: unknown) => (erreur = e) });
    http.expectOne(`${URL}/a`).flush({ title: 'Validation', errors }, { status: 400, statusText: 'Bad Request' });
    expect((erreur as ErreurApi).message).toBe('Le nom est obligatoire.');
    expect((erreur as ErreurApi).statut).toBe(400);
    expect((erreur as ErreurApi).erreurs).toEqual(errors);
  });

  it('B2-C2 statut 0 : message réseau', () => {
    let erreur: unknown;
    crud.list().subscribe({ error: (e: unknown) => (erreur = e) });
    http.expectOne(URL).error(new ProgressEvent('error'), { status: 0, statusText: '' });
    expect(erreur).toBeInstanceOf(ErreurApi);
    expect((erreur as ErreurApi).message).toBe(MESSAGE_ERREUR_RESEAU);
    expect(MESSAGE_ERREUR_RESEAU).toBe('Le serveur est injoignable. Vérifiez votre connexion et réessayez.');
  });

  it('B2-C2 watchAll : une seule requête GET partagée entre deux abonnés', () => {
    const v1: unknown[] = [];
    const v2: unknown[] = [];
    crud.watchAll().subscribe((v) => v1.push(v));
    crud.watchAll().subscribe((v) => v2.push(v));
    const req = http.expectOne(URL);
    expect(req.request.method).toBe('GET');
    req.flush([a]);
    expect(v1).toEqual([[a]]);
    expect(v2).toEqual([[a]]);
  });

  it('B2-C2 watchAll : nouvelle requête GET après une écriture réussie', () => {
    const vues: unknown[] = [];
    crud.watchAll().subscribe((v) => vues.push(v));
    http.expectOne(URL).flush([a]);
    crud.create({ nom: 'B' }).subscribe();
    http.expectOne((r) => r.method === 'POST').flush(b, { status: 201, statusText: 'Created' });
    const relecture = http.expectOne(URL);
    expect(relecture.request.method).toBe('GET');
    relecture.flush([a, b]);
    expect(vues).toEqual([[a], [a, b]]);
  });

  it('B2-C2 watchAll : pas de nouvelle requête après une écriture en échec', () => {
    const vues: unknown[] = [];
    crud.watchAll().subscribe((v) => vues.push(v));
    http.expectOne(URL).flush([a]);
    crud.create({ nom: 'B' }).subscribe({ error: () => undefined });
    http.expectOne((r) => r.method === 'POST').flush({ detail: 'Conflit' }, { status: 409, statusText: 'Conflict' });
    http.expectNone(URL);
    expect(vues).toEqual([[a]]);
  });

  it('B2-C2 watchAll : relu après une écriture faite par UN AUTRE service (rafraîchissement global)', () => {
    const autre = new HttpCrud<Chose>(TestBed.inject(HttpClient), rafraichissement, `${URL_API}/autres`);
    const vues: unknown[] = [];
    crud.watchAll().subscribe((v) => vues.push(v));
    http.expectOne(URL).flush([a]);
    autre.delete('x').subscribe();
    http.expectOne(`${URL_API}/autres/x`).flush(null, SANS_CONTENU);
    http.expectOne(URL).flush([a, b]);
    expect(vues).toEqual([[a], [a, b]]);
  });

  it('B2-C2 watchAll : un GET en échec n\'interrompt pas le flux (relu après la prochaine écriture)', () => {
    const vues: unknown[] = [];
    let erreurFlux = false;
    crud.watchAll().subscribe({ next: (v) => vues.push(v), error: () => (erreurFlux = true) });
    http.expectOne(URL).flush({ detail: 'Panne' }, { status: 500, statusText: 'Server Error' });
    expect(erreurFlux).toBe(false);
    crud.delete('a').subscribe();
    http.expectOne(`${URL}/a`).flush(null, SANS_CONTENU);
    http.expectOne(URL).flush([b]);
    expect(erreurFlux).toBe(false);
    expect(vues).toEqual([[b]]);
  });

  it('B2-C2 ecrire : convertit l\'erreur en ErreurApi et notifie après succès', () => {
    let notifie = 0;
    rafraichissement.changements$.subscribe(() => notifie++);
    let erreur: unknown;
    crud.ecrire(TestBed.inject(HttpClient).post('/api/choses/x/action', {})).subscribe({ error: (e: unknown) => (erreur = e) });
    http.expectOne('/api/choses/x/action').flush({ detail: 'Non.' }, { status: 409, statusText: 'Conflict' });
    expect((erreur as ErreurApi).message).toBe('Non.');
    expect(notifie).toBe(0);
    crud.ecrire(TestBed.inject(HttpClient).post('/api/choses/x/action', {})).subscribe();
    http.expectOne('/api/choses/x/action').flush({});
    expect(notifie).toBe(1);
  });
});
