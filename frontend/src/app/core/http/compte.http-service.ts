import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { Id } from '../domain/commun.model';
import { Compte, ModificationCompte, NouveauCompte } from '../domain/compte.model';
import { CompteService } from '../services/compte.service';
import { HttpCrud, RafraichissementDonnees, URL_API } from './http-crud';

const URL_COMPTES = `${URL_API}/comptes`;

/** Comptes via `/api/comptes` (admin). */
@Injectable()
export class CompteHttpService extends CompteService {
  private readonly http = inject(HttpClient);
  private readonly crud = new HttpCrud<Compte>(this.http, inject(RafraichissementDonnees), URL_COMPTES);

  watchAll(): Observable<Compte[]> {
    return this.crud.watchAll();
  }

  create(donnees: NouveauCompte): Observable<Compte> {
    return this.crud.ecrire(this.http.post<Compte>(URL_COMPTES, donnees));
  }

  update(id: Id, donnees: ModificationCompte): Observable<Compte> {
    return this.crud.ecrire(this.http.put<Compte>(`${URL_COMPTES}/${id}`, donnees));
  }

  reinitialiser(id: Id, nouveau: string): Observable<unknown> {
    return this.crud
      .ecrire(this.http.post<void>(`${URL_COMPTES}/${id}/reinitialiser-mot-de-passe`, { nouveau }))
      .pipe(map(() => undefined));
  }
}
