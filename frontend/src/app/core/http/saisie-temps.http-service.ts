import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { Id } from '../domain/commun.model';
import { SaisieTemps } from '../domain/planning.model';
import { SaisieTempsService } from '../services/saisie-temps.service';
import { HttpCrud, RafraichissementDonnees, URL_API } from './http-crud';

@Injectable()
export class SaisieTempsHttpService extends SaisieTempsService {
  private readonly crud = new HttpCrud<SaisieTemps>(inject(HttpClient), inject(RafraichissementDonnees), `${URL_API}/saisies-temps`);

  list(): Observable<SaisieTemps[]> {
    return this.crud.list();
  }

  get(id: Id): Observable<SaisieTemps | undefined> {
    return this.crud.get(id);
  }

  watchAll(): Observable<SaisieTemps[]> {
    return this.crud.watchAll();
  }

  create(data: Omit<SaisieTemps, 'id'>): Observable<SaisieTemps> {
    return this.crud.create(data);
  }

  update(entity: SaisieTemps): Observable<SaisieTemps> {
    return this.crud.update(entity);
  }

  delete(id: Id): Observable<void> {
    return this.crud.delete(id);
  }
}
