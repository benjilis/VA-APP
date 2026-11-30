import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, switchMap } from 'rxjs';
import { Id } from '../domain/commun.model';
import { Conge } from '../domain/planning.model';
import { CongeService } from '../services/conge.service';
import { HttpCrud, RafraichissementDonnees, URL_API } from './http-crud';

@Injectable()
export class CongeHttpService extends CongeService {
  private readonly http = inject(HttpClient);
  private readonly url = `${URL_API}/conges`;
  private readonly crud = new HttpCrud<Conge>(this.http, inject(RafraichissementDonnees), this.url);

  list(): Observable<Conge[]> {
    return this.crud.list();
  }

  get(id: Id): Observable<Conge | undefined> {
    return this.crud.get(id);
  }

  watchAll(): Observable<Conge[]> {
    return this.crud.watchAll();
  }

  create(data: Omit<Conge, 'id'>): Observable<Conge> {
    return this.crud.create(data);
  }

  /** Un passage à « approuvé » ou « refusé » passe par les routes dédiées (droits et règles côté serveur). */
  update(entity: Conge): Observable<Conge> {
    return this.crud.ecrire(
      this.crud.get(entity.id).pipe(
        switchMap((actuel) => {
          const cible = `${this.url}/${entity.id}`;
          if (entity.statut === 'approuve' && actuel?.statut !== 'approuve') {
            return this.http.post<Conge>(`${cible}/approuver`, {});
          }
          if (entity.statut === 'refuse' && actuel?.statut !== 'refuse') {
            return this.http.post<Conge>(`${cible}/refuser`, { motif: entity.motifRefus });
          }
          return this.http.put<Conge>(cible, entity);
        }),
      ),
    );
  }

  delete(id: Id): Observable<void> {
    return this.crud.delete(id);
  }
}
