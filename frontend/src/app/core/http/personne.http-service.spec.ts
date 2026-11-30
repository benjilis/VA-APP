import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ErreurApi } from './http-crud';
import { PersonneHttpService } from './personne.http-service';

describe('PersonneHttpService (B2-C2)', () => {
  const ROUTE = '/api/personnes';
  let service: PersonneHttpService;
  let http: HttpTestingController;
  const entite = { id: 'id-1', nom: 'Alice' };

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(), PersonneHttpService] });
    service = TestBed.inject(PersonneHttpService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('B2-C2 list : demande les archivées (GET /api/personnes?archives=true)', () => {
    let res: unknown;
    service.list().subscribe((v) => (res = v));
    const req = http.expectOne(`${ROUTE}?archives=true`);
    expect(req.request.method).toBe('GET');
    req.flush([entite]);
    expect(res).toEqual([entite]);
  });

  it('B2-C2 watchAll : demande les archivées, puis relit avec archives=true après écriture', () => {
    const vues: unknown[] = [];
    service.watchAll().subscribe((v) => vues.push(v));
    http.expectOne(`${ROUTE}?archives=true`).flush([entite]);
    service.delete('id-1').subscribe();
    http.expectOne(`${ROUTE}/id-1`).flush(null, { status: 204, statusText: 'No Content' });
    http.expectOne(`${ROUTE}?archives=true`).flush([]);
    expect(vues).toEqual([[entite], []]);
  });

  it('B2-C2 get : GET /api/personnes/{id}, undefined sur 404', () => {
    let res: unknown = 'non-emis';
    service.get('id-1').subscribe((v) => (res = v));
    const req = http.expectOne(`${ROUTE}/id-1`);
    expect(req.request.method).toBe('GET');
    req.flush({}, { status: 404, statusText: 'Not Found' });
    expect(res).toBeUndefined();
  });

  it('B2-C2 create : POST /api/personnes avec le corps', () => {
    service.create({ nom: 'Alice' } as never).subscribe();
    const req = http.expectOne(ROUTE);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ nom: 'Alice' });
    req.flush(entite, { status: 201, statusText: 'Created' });
  });

  it('B2-C2 update : PUT /api/personnes/{id} avec l\'entité', () => {
    service.update(entite as never).subscribe();
    const req = http.expectOne(`${ROUTE}/id-1`);
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual(entite);
    req.flush(entite);
  });

  it('B2-C2 delete : DELETE /api/personnes/{id}', () => {
    service.delete('id-1').subscribe();
    const req = http.expectOne(`${ROUTE}/id-1`);
    expect(req.request.method).toBe('DELETE');
    req.flush(null, { status: 204, statusText: 'No Content' });
  });

  it('B2-C2 erreur 409 : convertie en ErreurApi', () => {
    let erreur: unknown;
    service.update(entite as never).subscribe({ error: (e: unknown) => (erreur = e) });
    http.expectOne(`${ROUTE}/id-1`).flush({ detail: 'Cet e-mail est déjà utilisé.' }, { status: 409, statusText: 'Conflict' });
    expect(erreur).toBeInstanceOf(ErreurApi);
    expect((erreur as ErreurApi).message).toBe('Cet e-mail est déjà utilisé.');
  });
});
