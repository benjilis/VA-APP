import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { Id } from '../domain/commun.model';
import { RapportHebdo } from '../domain/projet.model';
import { RapportHebdoService } from '../services/rapport-hebdo.service';
import { HttpCrud, RafraichissementDonnees, URL_API } from './http-crud';

@Injectable()
export class RapportHebdoHttpService extends RapportHebdoService {
  private readonly crud = new HttpCrud<RapportHebdo>(inject(HttpClient), inject(RafraichissementDonnees), `${URL_API}/rapports-hebdo`);

  list(): Observable<RapportHebdo[]> {
    return this.crud.list();
  }

  get(id: Id): Observable<RapportHebdo | undefined> {
    return this.crud.get(id);
  }

  watchAll(): Observable<RapportHebdo[]> {
    return this.crud.watchAll();
  }

  create(data: Omit<RapportHebdo, 'id'>): Observable<RapportHebdo> {
    return this.crud.create(data);
  }

  update(entity: RapportHebdo): Observable<RapportHebdo> {
    return this.crud.update(entity);
  }

  delete(id: Id): Observable<void> {
    return this.crud.delete(id);
  }
}
