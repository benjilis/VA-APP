import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { Id } from '../domain/commun.model';
import { Baseline } from '../domain/projet.model';
import { BaselineService } from '../services/baseline.service';
import { HttpCrud, RafraichissementDonnees, URL_API } from './http-crud';

@Injectable()
export class BaselineHttpService extends BaselineService {
  private readonly crud = new HttpCrud<Baseline>(inject(HttpClient), inject(RafraichissementDonnees), `${URL_API}/baselines`);

  list(): Observable<Baseline[]> {
    return this.crud.list();
  }

  get(id: Id): Observable<Baseline | undefined> {
    return this.crud.get(id);
  }

  watchAll(): Observable<Baseline[]> {
    return this.crud.watchAll();
  }

  create(data: Omit<Baseline, 'id'>): Observable<Baseline> {
    return this.crud.create(data);
  }

  update(entity: Baseline): Observable<Baseline> {
    return this.crud.update(entity);
  }

  delete(id: Id): Observable<void> {
    return this.crud.delete(id);
  }
}
