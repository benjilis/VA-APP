import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { Id } from '../domain/commun.model';
import { Tache } from '../domain/projet.model';
import { TacheService } from '../services/tache.service';
import { HttpCrud, RafraichissementDonnees, URL_API } from './http-crud';

@Injectable()
export class TacheHttpService extends TacheService {
  private readonly crud = new HttpCrud<Tache>(inject(HttpClient), inject(RafraichissementDonnees), `${URL_API}/taches`);

  list(): Observable<Tache[]> {
    return this.crud.list();
  }

  get(id: Id): Observable<Tache | undefined> {
    return this.crud.get(id);
  }

  watchAll(): Observable<Tache[]> {
    return this.crud.watchAll();
  }

  create(data: Omit<Tache, 'id'>): Observable<Tache> {
    return this.crud.create(data);
  }

  update(entity: Tache): Observable<Tache> {
    return this.crud.update(entity);
  }

  delete(id: Id): Observable<void> {
    return this.crud.delete(id);
  }
}
