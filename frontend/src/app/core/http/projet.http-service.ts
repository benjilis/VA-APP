import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { Id } from '../domain/commun.model';
import { Projet } from '../domain/projet.model';
import { ProjetService } from '../services/projet.service';
import { HttpCrud, RafraichissementDonnees, URL_API } from './http-crud';

@Injectable()
export class ProjetHttpService extends ProjetService {
  private readonly crud = new HttpCrud<Projet>(inject(HttpClient), inject(RafraichissementDonnees), `${URL_API}/projets`);

  list(): Observable<Projet[]> {
    return this.crud.list();
  }

  get(id: Id): Observable<Projet | undefined> {
    return this.crud.get(id);
  }

  watchAll(): Observable<Projet[]> {
    return this.crud.watchAll();
  }

  create(data: Omit<Projet, 'id'>): Observable<Projet> {
    return this.crud.create(data);
  }

  update(entity: Projet): Observable<Projet> {
    return this.crud.update(entity);
  }

  delete(id: Id): Observable<void> {
    return this.crud.delete(id);
  }
}
