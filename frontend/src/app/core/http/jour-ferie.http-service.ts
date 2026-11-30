import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { Id } from '../domain/commun.model';
import { JourFerie } from '../domain/referentiel.model';
import { JourFerieService } from '../services/jour-ferie.service';
import { HttpCrud, RafraichissementDonnees, URL_API } from './http-crud';

@Injectable()
export class JourFerieHttpService extends JourFerieService {
  private readonly crud = new HttpCrud<JourFerie>(inject(HttpClient), inject(RafraichissementDonnees), `${URL_API}/jours-feries`);

  list(): Observable<JourFerie[]> {
    return this.crud.list();
  }

  get(id: Id): Observable<JourFerie | undefined> {
    return this.crud.get(id);
  }

  watchAll(): Observable<JourFerie[]> {
    return this.crud.watchAll();
  }

  create(data: Omit<JourFerie, 'id'>): Observable<JourFerie> {
    return this.crud.create(data);
  }

  update(entity: JourFerie): Observable<JourFerie> {
    return this.crud.update(entity);
  }

  delete(id: Id): Observable<void> {
    return this.crud.delete(id);
  }
}
