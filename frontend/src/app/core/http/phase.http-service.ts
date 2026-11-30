import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { Id } from '../domain/commun.model';
import { Phase } from '../domain/projet.model';
import { PhaseService } from '../services/phase.service';
import { HttpCrud, RafraichissementDonnees, URL_API } from './http-crud';

@Injectable()
export class PhaseHttpService extends PhaseService {
  private readonly crud = new HttpCrud<Phase>(inject(HttpClient), inject(RafraichissementDonnees), `${URL_API}/phases`);

  list(): Observable<Phase[]> {
    return this.crud.list();
  }

  get(id: Id): Observable<Phase | undefined> {
    return this.crud.get(id);
  }

  watchAll(): Observable<Phase[]> {
    return this.crud.watchAll();
  }

  create(data: Omit<Phase, 'id'>): Observable<Phase> {
    return this.crud.create(data);
  }

  update(entity: Phase): Observable<Phase> {
    return this.crud.update(entity);
  }

  delete(id: Id): Observable<void> {
    return this.crud.delete(id);
  }
}
