import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { Id } from '../domain/commun.model';
import { Jalon } from '../domain/projet.model';
import { JalonService } from '../services/jalon.service';
import { HttpCrud, RafraichissementDonnees, URL_API } from './http-crud';

@Injectable()
export class JalonHttpService extends JalonService {
  private readonly crud = new HttpCrud<Jalon>(inject(HttpClient), inject(RafraichissementDonnees), `${URL_API}/jalons`);

  list(): Observable<Jalon[]> {
    return this.crud.list();
  }

  get(id: Id): Observable<Jalon | undefined> {
    return this.crud.get(id);
  }

  watchAll(): Observable<Jalon[]> {
    return this.crud.watchAll();
  }

  create(data: Omit<Jalon, 'id'>): Observable<Jalon> {
    return this.crud.create(data);
  }

  update(entity: Jalon): Observable<Jalon> {
    return this.crud.update(entity);
  }

  delete(id: Id): Observable<void> {
    return this.crud.delete(id);
  }
}
