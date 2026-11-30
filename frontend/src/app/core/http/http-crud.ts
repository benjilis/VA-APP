import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { EMPTY, Observable, Subject, catchError, of, shareReplay, startWith, switchMap, tap, throwError } from 'rxjs';
import { Id } from '../domain/commun.model';

/** Préfixe des routes de l'API (relais `/api` : proxy en développement, Nginx en production). */
export const URL_API = '/api';

/**
 * B2 — Signal global « les données ont changé ». Toute écriture réussie le déclenche ; chaque flux vivant
 * (`watchAll`) encore observé relit alors sa liste. Le serveur applique des effets en cascade
 * (détachement de phase, prédécesseurs, upserts) : tout relire évite les caches incohérents.
 */
@Injectable({ providedIn: 'root' })
export class RafraichissementDonnees {
  private readonly sujet = new Subject<void>();
  readonly changements$: Observable<void> = this.sujet.asObservable();

  notifier(): void {
    this.sujet.next();
  }
}

/** Erreur de l'API rendue aux écrans : `message` = texte métier (ProblemDetails `detail` ou premier message de `errors`). */
export class ErreurApi extends Error {
  constructor(
    message: string,
    readonly statut: number,
    readonly erreurs: Record<string, string[]> = {},
  ) {
    super(message);
    this.name = 'ErreurApi';
  }
}

export const MESSAGE_ERREUR_RESEAU = 'Le serveur est injoignable. Vérifiez votre connexion et réessayez.';
export const MESSAGE_ERREUR_INCONNUE = 'Une erreur est survenue. Réessayez.';

/** Convertit une réponse d'erreur HTTP (ProblemDetails) en `ErreurApi`. */
export function versErreurApi(e: unknown): ErreurApi {
  if (e instanceof ErreurApi) return e;
  if (!(e instanceof HttpErrorResponse)) return new ErreurApi(MESSAGE_ERREUR_INCONNUE, 0);
  if (e.status === 0) return new ErreurApi(MESSAGE_ERREUR_RESEAU, 0);
  const corps = (e.error ?? {}) as { detail?: string; title?: string; errors?: Record<string, string[]> };
  const erreurs = corps.errors ?? {};
  const premier = Object.values(erreurs).flat()[0];
  return new ErreurApi(corps.detail ?? premier ?? corps.title ?? MESSAGE_ERREUR_INCONNUE, e.status, erreurs);
}

/**
 * Implémentation HTTP commune des contrats `CrudService<T>` (routes du contrat B1 §2.2).
 * Chaque service HTTP délègue à une instance : `new HttpCrud<T>(http, rafraichissement, `${URL_API}/projets`)`.
 */
export class HttpCrud<T extends { id: Id }> {
  private readonly flux$: Observable<T[]>;

  constructor(
    private readonly http: HttpClient,
    private readonly rafraichissement: RafraichissementDonnees,
    private readonly url: string,
  ) {
    this.flux$ = this.rafraichissement.changements$.pipe(
      startWith(undefined),
      // Un échec de lecture n'interrompt pas le flux : la prochaine écriture relancera la lecture.
      switchMap(() => this.http.get<T[]>(this.url).pipe(catchError(() => EMPTY))),
      shareReplay({ bufferSize: 1, refCount: true }),
    );
  }

  list(): Observable<T[]> {
    return this.http.get<T[]>(this.url).pipe(catchError((e: unknown) => throwError(() => versErreurApi(e))));
  }

  get(id: Id): Observable<T | undefined> {
    return this.http.get<T>(`${this.url}/${id}`).pipe(
      catchError((e: unknown) =>
        e instanceof HttpErrorResponse && e.status === 404 ? of(undefined) : throwError(() => versErreurApi(e)),
      ),
    );
  }

  watchAll(): Observable<T[]> {
    return this.flux$;
  }

  create(data: Omit<T, 'id'>): Observable<T> {
    return this.ecrire(this.http.post<T>(this.url, data));
  }

  update(entity: T): Observable<T> {
    return this.ecrire(this.http.put<T>(`${this.url}/${entity.id}`, entity));
  }

  delete(id: Id): Observable<void> {
    return this.ecrire(this.http.delete<void>(`${this.url}/${id}`));
  }

  /** Requête d'écriture : erreur convertie en `ErreurApi`, rafraîchissement global après succès. */
  ecrire<R>(requete: Observable<R>): Observable<R> {
    return requete.pipe(
      catchError((e: unknown) => throwError(() => versErreurApi(e))),
      tap(() => this.rafraichissement.notifier()),
    );
  }
}
