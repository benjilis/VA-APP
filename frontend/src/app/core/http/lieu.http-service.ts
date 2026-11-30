import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { Id } from '../domain/commun.model';
import { Lieu } from '../domain/referentiel.model';
import { LieuService } from '../services/lieu.service';
import { HttpCrud, RafraichissementDonnees, URL_API } from './http-crud';

@Injectable()
export class LieuHttpService extends LieuService {
  private readonly crud = new HttpCrud<Lieu>(inject(HttpClient), inject(RafraichissementDonnees), `${URL_API}/lieux`);

  list(): Observable<Lieu[]> {
    return this.crud.list();
  }

  get(id: Id): Observable<Lieu | undefined> {
    return this.crud.get(id);
  }

  watchAll(): Observable<Lieu[]> {
    return this.crud.watchAll();
  }

  create(data: Omit<Lieu, 'id'>): Observable<Lieu> {
    return this.crud.create(data);
  }

  update(entity: Lieu): Observable<Lieu> {
    return this.crud.update(entity);
  }

  delete(id: Id): Observable<void> {
    return this.crud.delete(id);
  }
}
