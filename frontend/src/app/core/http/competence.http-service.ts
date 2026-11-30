import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { Id } from '../domain/commun.model';
import { Competence } from '../domain/referentiel.model';
import { CompetenceService } from '../services/competence.service';
import { HttpCrud, RafraichissementDonnees, URL_API } from './http-crud';

@Injectable()
export class CompetenceHttpService extends CompetenceService {
  private readonly crud = new HttpCrud<Competence>(inject(HttpClient), inject(RafraichissementDonnees), `${URL_API}/competences`);

  list(): Observable<Competence[]> {
    return this.crud.list();
  }

  get(id: Id): Observable<Competence | undefined> {
    return this.crud.get(id);
  }

  watchAll(): Observable<Competence[]> {
    return this.crud.watchAll();
  }

  create(data: Omit<Competence, 'id'>): Observable<Competence> {
    return this.crud.create(data);
  }

  update(entity: Competence): Observable<Competence> {
    return this.crud.update(entity);
  }

  delete(id: Id): Observable<void> {
    return this.crud.delete(id);
  }
}
