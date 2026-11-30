import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { Id } from '../domain/commun.model';
import { Personne } from '../domain/personne.model';
import { PersonneService } from '../services/personne.service';
import { HttpCrud, RafraichissementDonnees, URL_API } from './http-crud';

@Injectable()
export class PersonneHttpService extends PersonneService {
  private readonly http = inject(HttpClient);
  private readonly rafraichissement = inject(RafraichissementDonnees);
  /** Écritures et lecture unitaire : route sans paramètre. */
  private readonly crud = new HttpCrud<Personne>(this.http, this.rafraichissement, `${URL_API}/personnes`);
  /** Lectures de liste : le front filtre lui-même, il demande donc aussi les personnes archivées. */
  private readonly lecture = new HttpCrud<Personne>(this.http, this.rafraichissement, `${URL_API}/personnes?archives=true`);

  list(): Observable<Personne[]> {
    return this.lecture.list();
  }

  get(id: Id): Observable<Personne | undefined> {
    return this.crud.get(id);
  }

  watchAll(): Observable<Personne[]> {
    return this.lecture.watchAll();
  }

  create(data: Omit<Personne, 'id'>): Observable<Personne> {
    return this.crud.create(data);
  }

  update(entity: Personne): Observable<Personne> {
    return this.crud.update(entity);
  }

  delete(id: Id): Observable<void> {
    return this.crud.delete(id);
  }
}
