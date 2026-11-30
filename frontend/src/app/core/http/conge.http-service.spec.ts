import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ErreurApi } from './http-crud';
import { CongeHttpService } from './conge.http-service';

describe('CongeHttpService (B2-C2, B2-C3)', () => {
  const ROUTE = '/api/conges';
  let service: CongeHttpService;
  let http: HttpTestingController;
  const conge = {
    id: 'c1', personneId: 'p1', type: 'conge_paye', dateDebut: '2026-07-01', dateFin: '2026-07-05',
    heuresParJour: null, statut: 'en_attente', note: '', motifRefus: null,
  };

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(), CongeHttpService] });
    service = TestBed.inject(CongeHttpService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('B2-C2 list : GET /api/conges', () => {
    let res: unknown;
    service.list().subscribe((v) => (res = v));
    const req = http.expectOne(ROUTE);
    expect(req.request.method).toBe('GET');
    req.flush([conge]);
    expect(res).toEqual([conge]);
  });

  it('B2-C2 get : GET /api/conges/{id}, undefined sur 404', () => {
    let res: unknown = 'non-emis';
    service.get('c1').subscribe((v) => (res = v));
    http.expectOne(`${ROUTE}/c1`).flush({}, { status: 404, statusText: 'Not Found' });
    expect(res).toBeUndefined();
  });

  it('B2-C2 create : POST /api/conges avec le corps', () => {
    const sansId: Record<string, unknown> = { ...conge };
    delete sansId['id'];
    service.create(sansId as never).subscribe();
    const req = http.expectOne(ROUTE);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual(sansId);
    req.flush(conge, { status: 201, statusText: 'Created' });
  });

  it('B2-C2 delete : DELETE /api/conges/{id}', () => {
    service.delete('c1').subscribe();
    const req = http.expectOne(`${ROUTE}/c1`);
    expect(req.request.method).toBe('DELETE');
    req.flush(null, { status: 204, statusText: 'No Content' });
  });

  it('B2-C2 update sans changement de statut : lit le congé (GET) puis PUT /api/conges/{id}', () => {
    const modifie = { ...conge, note: 'Vacances' };
    let res: unknown;
    service.update(modifie as never).subscribe((v) => (res = v));
    const lecture = http.expectOne(`${ROUTE}/c1`);
    expect(lecture.request.method).toBe('GET');
    lecture.flush(conge);
    const ecriture = http.expectOne(`${ROUTE}/c1`);
    expect(ecriture.request.method).toBe('PUT');
    expect(ecriture.request.body).toEqual(modifie);
    ecriture.flush(modifie);
    expect(res).toEqual(modifie);
  });

  it('B2-C3 update vers approuve : GET puis POST /api/conges/{id}/approuver, jamais de PUT', () => {
    let res: unknown;
    const approuve = { ...conge, statut: 'approuve' };
    service.update(approuve as never).subscribe((v) => (res = v));
    const lecture = http.expectOne(`${ROUTE}/c1`);
    expect(lecture.request.method).toBe('GET');
    lecture.flush(conge);
    const req = http.expectOne(`${ROUTE}/c1/approuver`);
    expect(req.request.method).toBe('POST');
    req.flush(approuve);
    http.expectNone((r) => r.method === 'PUT');
    expect(res).toEqual(approuve);
  });

  it('B2-C3 update vers refuse : GET puis POST /api/conges/{id}/refuser avec { motif }', () => {
    const refuse = { ...conge, statut: 'refuse', motifRefus: 'Période de forte charge' };
    service.update(refuse as never).subscribe();
    http.expectOne(`${ROUTE}/c1`).flush(conge);
    const req = http.expectOne(`${ROUTE}/c1/refuser`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ motif: 'Période de forte charge' });
    req.flush(refuse);
    http.expectNone((r) => r.method === 'PUT');
  });

  it('B2-C3 update d\'un congé déjà approuvé (statut inchangé) : PUT et pas de route approuver', () => {
    const deja = { ...conge, statut: 'approuve' };
    const modifie = { ...deja, note: 'Précision' };
    service.update(modifie as never).subscribe();
    http.expectOne(`${ROUTE}/c1`).flush(deja);
    const req = http.expectOne(`${ROUTE}/c1`);
    expect(req.request.method).toBe('PUT');
    req.flush(modifie);
    http.expectNone(`${ROUTE}/c1/approuver`);
  });

  it('B2-C3 refus sans motif (motifRefus null) : POST refuser avec motif null', () => {
    const refuse = { ...conge, statut: 'refuse', motifRefus: null };
    service.update(refuse as never).subscribe();
    http.expectOne(`${ROUTE}/c1`).flush(conge);
    const req = http.expectOne(`${ROUTE}/c1/refuser`);
    expect((req.request.body as { motif: unknown }).motif).toBeNull();
    req.flush(refuse);
  });

  it('B2-C3 approbation en erreur 403 : ErreurApi et pas de rafraîchissement des flux', () => {
    const vues: unknown[] = [];
    service.watchAll().subscribe((v) => vues.push(v));
    http.expectOne(ROUTE).flush([conge]);
    let erreur: unknown;
    service.update({ ...conge, statut: 'approuve' } as never).subscribe({ error: (e: unknown) => (erreur = e) });
    http.expectOne(`${ROUTE}/c1`).flush(conge);
    http.expectOne(`${ROUTE}/c1/approuver`).flush({ detail: 'Droits insuffisants.' }, { status: 403, statusText: 'Forbidden' });
    expect(erreur).toBeInstanceOf(ErreurApi);
    expect((erreur as ErreurApi).statut).toBe(403);
    http.expectNone(ROUTE);
    expect(vues.length).toBe(1);
  });

  it('B2-C3 approbation réussie : les flux watchAll sont relus', () => {
    const vues: unknown[] = [];
    service.watchAll().subscribe((v) => vues.push(v));
    http.expectOne(ROUTE).flush([conge]);
    service.update({ ...conge, statut: 'approuve' } as never).subscribe();
    http.expectOne(`${ROUTE}/c1`).flush(conge);
    http.expectOne(`${ROUTE}/c1/approuver`).flush({ ...conge, statut: 'approuve' });
    http.expectOne(ROUTE).flush([{ ...conge, statut: 'approuve' }]);
    expect(vues.length).toBe(2);
  });

  it('B2-C2 erreur 409 : ErreurApi avec le message du serveur', () => {
    let erreur: unknown;
    service.create({ ...conge } as never).subscribe({ error: (e: unknown) => (erreur = e) });
    http.expectOne(ROUTE).flush({ detail: 'Un congé existe déjà sur cette période.' }, { status: 409, statusText: 'Conflict' });
    expect((erreur as ErreurApi).message).toBe('Un congé existe déjà sur cette période.');
  });
});
