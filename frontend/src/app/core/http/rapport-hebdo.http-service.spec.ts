import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ErreurApi } from './http-crud';
import { RapportHebdoHttpService } from './rapport-hebdo.http-service';

describe('RapportHebdoHttpService (B2-C2)', () => {
  const ROUTE = '/api/rapports-hebdo';
  let service: RapportHebdoHttpService;
  let http: HttpTestingController;
  const entite = { id: 'id-1', nom: 'Exemple' };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), RapportHebdoHttpService],
    });
    service = TestBed.inject(RapportHebdoHttpService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('B2-C2 list : GET sur la route de la ressource et renvoie le corps', () => {
    let res: unknown;
    service.list().subscribe((v) => (res = v));
    const req = http.expectOne(ROUTE);
    expect(req.request.method).toBe('GET');
    req.flush([entite]);
    expect(res).toEqual([entite]);
  });

  it('B2-C2 get : GET sur /{id} et renvoie undefined sur 404', () => {
    let res: unknown = 'non-emis';
    service.get('id-1').subscribe((v) => (res = v));
    const req = http.expectOne(`${ROUTE}/id-1`);
    expect(req.request.method).toBe('GET');
    req.flush({ title: 'Introuvable' }, { status: 404, statusText: 'Not Found' });
    expect(res).toBeUndefined();
  });

  it('B2-C2 create : POST sur la route avec le corps sans id', () => {
    let res: unknown;
    service.create({ nom: 'Exemple' } as never).subscribe((v) => (res = v));
    const req = http.expectOne(ROUTE);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ nom: 'Exemple' });
    req.flush(entite, { status: 201, statusText: 'Created' });
    expect(res).toEqual(entite);
  });

  it('B2-C2 update : PUT sur /{id} avec l\'entité complète', () => {
    let res: unknown;
    service.update(entite as never).subscribe((v) => (res = v));
    const req = http.expectOne(`${ROUTE}/id-1`);
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual(entite);
    req.flush(entite);
    expect(res).toEqual(entite);
  });

  it('B2-C2 delete : DELETE sur /{id}', () => {
    let fini = false;
    service.delete('id-1').subscribe({ complete: () => (fini = true) });
    const req = http.expectOne(`${ROUTE}/id-1`);
    expect(req.request.method).toBe('DELETE');
    req.flush(null, { status: 204, statusText: 'No Content' });
    expect(fini).toBe(true);
  });

  it('B2-C2 erreur 409 : convertie en ErreurApi avec le detail du ProblemDetails', () => {
    let erreur: unknown;
    service.create({ nom: 'Exemple' } as never).subscribe({ error: (e: unknown) => (erreur = e) });
    http.expectOne(ROUTE).flush({ detail: 'Conflit métier.' }, { status: 409, statusText: 'Conflict' });
    expect(erreur).toBeInstanceOf(ErreurApi);
    expect((erreur as ErreurApi).message).toBe('Conflit métier.');
    expect((erreur as ErreurApi).statut).toBe(409);
  });

  it('B2-C2 watchAll : GET unique puis nouveau GET après une écriture réussie', () => {
    const vues: unknown[] = [];
    service.watchAll().subscribe((v) => vues.push(v));
    const lecture = http.expectOne(ROUTE);
    expect(lecture.request.method).toBe('GET');
    lecture.flush([entite]);
    service.delete('id-1').subscribe();
    http.expectOne(`${ROUTE}/id-1`).flush(null, { status: 204, statusText: 'No Content' });
    const relecture = http.expectOne(ROUTE);
    expect(relecture.request.method).toBe('GET');
    relecture.flush([]);
    expect(vues).toEqual([[entite], []]);
  });
});
