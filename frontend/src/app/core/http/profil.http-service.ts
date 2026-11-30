import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { Id } from '../domain/commun.model';
import { Profil } from '../domain/referentiel.model';
import { ProfilService } from '../services/profil.service';
import { HttpCrud, RafraichissementDonnees, URL_API } from './http-crud';

@Injectable()
export class ProfilHttpService extends ProfilService {
  private readonly crud = new HttpCrud<Profil>(inject(HttpClient), inject(RafraichissementDonnees), `${URL_API}/profils`);

  list(): Observable<Profil[]> {
    return this.crud.list();
  }

  get(id: Id): Observable<Profil | undefined> {
    return this.crud.get(id);
  }

  watchAll(): Observable<Profil[]> {
    return this.crud.watchAll();
  }

  create(data: Omit<Profil, 'id'>): Observable<Profil> {
    return this.crud.create(data);
  }

  update(entity: Profil): Observable<Profil> {
    return this.crud.update(entity);
  }

  delete(id: Id): Observable<void> {
    return this.crud.delete(id);
  }
}
