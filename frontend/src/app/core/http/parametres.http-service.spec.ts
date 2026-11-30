import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ErreurApi } from './http-crud';
import { ParametresHttpService } from './parametres.http-service';

describe('ParametresHttpService (B2-C3)', () => {
  const ROUTE = '/api/parametres';
  let service: ParametresHttpService;
  let http: HttpTestingController;
  const params = { joursOuvres: [1, 2, 3, 4, 5], heuresParJourDefaut: 7.5, tauxUtilisationCible: 80 };

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(), ParametresHttpService] });
    service = TestBed.inject(ParametresHttpService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('B2-C3 get : GET /api/parametres (sans id)', () => {
    let res: unknown;
    service.get().subscribe((v) => (res = v));
    const req = http.expectOne(ROUTE);
    expect(req.request.method).toBe('GET');
    req.flush(params);
    expect(res).toEqual(params);
  });

  it('B2-C3 update : PUT /api/parametres avec le corps', () => {
    const modifies = { ...params, tauxUtilisationCible: 90 };
    let res: unknown;
    service.update(modifies).subscribe((v) => (res = v));
    const req = http.expectOne(ROUTE);
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual(modifies);
    req.flush(modifies);
    expect(res).toEqual(modifies);
  });

  it('B2-C3 watch : émet la valeur serveur puis réémet après update', () => {
    const vues: unknown[] = [];
    service.watch().subscribe((v) => vues.push(v));
    http.expectOne(ROUTE).flush(params);
    const modifies = { ...params, tauxUtilisationCible: 90 };
    service.update(modifies).subscribe();
    http.expectOne((r) => r.method === 'PUT').flush(modifies);
    const relecture = http.expectOne(ROUTE);
    expect(relecture.request.method).toBe('GET');
    relecture.flush(modifies);
    expect(vues).toEqual([params, modifies]);
  });

  it('B2-C3 watch : une seule requête GET partagée entre deux abonnés', () => {
    service.watch().subscribe();
    service.watch().subscribe();
    http.expectOne(ROUTE).flush(params);
  });

  it('B2-C3 update en erreur 400 : ErreurApi avec le premier message de errors, sans relecture', () => {
    service.watch().subscribe();
    http.expectOne(ROUTE).flush(params);
    let erreur: unknown;
    service.update(params).subscribe({ error: (e: unknown) => (erreur = e) });
    http.expectOne((r) => r.method === 'PUT').flush(
      { errors: { joursOuvres: ['Cochez au moins un jour ouvré.'] } },
      { status: 400, statusText: 'Bad Request' },
    );
    expect(erreur).toBeInstanceOf(ErreurApi);
    expect((erreur as ErreurApi).message).toBe('Cochez au moins un jour ouvré.');
    http.expectNone(ROUTE);
  });
});
