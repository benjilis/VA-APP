import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { Id } from '../domain/commun.model';
import { Equipe } from '../domain/referentiel.model';
import { EquipeService } from '../services/equipe.service';
import { HttpCrud, RafraichissementDonnees, URL_API } from './http-crud';

@Injectable()
export class EquipeHttpService extends EquipeService {
  private readonly crud = new HttpCrud<Equipe>(inject(HttpClient), inject(RafraichissementDonnees), `${URL_API}/equipes`);

  list(): Observable<Equipe[]> {
    return this.crud.list();
  }

  get(id: Id): Observable<Equipe | undefined> {
    return this.crud.get(id);
  }

  watchAll(): Observable<Equipe[]> {
    return this.crud.watchAll();
  }

  create(data: Omit<Equipe, 'id'>): Observable<Equipe> {
    return this.crud.create(data);
  }

  update(entity: Equipe): Observable<Equipe> {
    return this.crud.update(entity);
  }

  delete(id: Id): Observable<void> {
    return this.crud.delete(id);
  }
}
