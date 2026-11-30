import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { EMPTY, Observable, catchError, shareReplay, startWith, switchMap, throwError } from 'rxjs';
import { Parametres } from '../domain/parametres.model';
import { ParametresService } from '../services/parametres.service';
import { HttpCrud, RafraichissementDonnees, URL_API, versErreurApi } from './http-crud';

@Injectable()
export class ParametresHttpService extends ParametresService {
  private readonly http = inject(HttpClient);
  private readonly url = `${URL_API}/parametres`;
  // Sert uniquement à `ecrire` (conversion d'erreur + rafraîchissement global).
  private readonly crud = new HttpCrud<{ id: string }>(this.http, inject(RafraichissementDonnees), this.url);
  private readonly flux$ = inject(RafraichissementDonnees).changements$.pipe(
    startWith(undefined),
    switchMap(() => this.http.get<Parametres>(this.url).pipe(catchError(() => EMPTY))),
    shareReplay({ bufferSize: 1, refCount: true }),
  );

  get(): Observable<Parametres> {
    return this.http.get<Parametres>(this.url).pipe(catchError((e: unknown) => throwError(() => versErreurApi(e))));
  }

  watch(): Observable<Parametres> {
    return this.flux$;
  }

  update(p: Parametres): Observable<Parametres> {
    return this.crud.ecrire(this.http.put<Parametres>(this.url, p));
  }
}
