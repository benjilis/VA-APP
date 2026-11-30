import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { Id } from '../domain/commun.model';
import { Affectation } from '../domain/planning.model';
import { AffectationService } from '../services/affectation.service';
import { HttpCrud, RafraichissementDonnees, URL_API } from './http-crud';

@Injectable()
export class AffectationHttpService extends AffectationService {
  private readonly crud = new HttpCrud<Affectation>(inject(HttpClient), inject(RafraichissementDonnees), `${URL_API}/affectations`);

  list(): Observable<Affectation[]> {
    return this.crud.list();
  }

  get(id: Id): Observable<Affectation | undefined> {
    return this.crud.get(id);
  }

  watchAll(): Observable<Affectation[]> {
    return this.crud.watchAll();
  }

  create(data: Omit<Affectation, 'id'>): Observable<Affectation> {
    return this.crud.create(data);
  }

  update(entity: Affectation): Observable<Affectation> {
    return this.crud.update(entity);
  }

  delete(id: Id): Observable<void> {
    return this.crud.delete(id);
  }
}
