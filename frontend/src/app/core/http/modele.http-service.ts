import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { Id } from '../domain/commun.model';
import { ModeleProjet } from '../domain/modele.model';
import { ModeleService } from '../services/modele.service';
import { HttpCrud, RafraichissementDonnees, URL_API } from './http-crud';

@Injectable()
export class ModeleHttpService extends ModeleService {
  private readonly crud = new HttpCrud<ModeleProjet>(inject(HttpClient), inject(RafraichissementDonnees), `${URL_API}/modeles`);

  list(): Observable<ModeleProjet[]> {
    return this.crud.list();
  }

  get(id: Id): Observable<ModeleProjet | undefined> {
    return this.crud.get(id);
  }

  watchAll(): Observable<ModeleProjet[]> {
    return this.crud.watchAll();
  }

  create(data: Omit<ModeleProjet, 'id'>): Observable<ModeleProjet> {
    return this.crud.create(data);
  }

  update(entity: ModeleProjet): Observable<ModeleProjet> {
    return this.crud.update(entity);
  }

  delete(id: Id): Observable<void> {
    return this.crud.delete(id);
  }
}
