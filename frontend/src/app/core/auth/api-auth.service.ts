import { HttpClient } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { Observable, catchError, finalize, map, of, tap, throwError } from 'rxjs';
import { RoleCompte } from '../domain/compte.model';
import { URL_API, versErreurApi } from '../http/http-crud';
import { AuthUser } from './auth.model';
import { AuthService } from './auth.service';

/** Réponse de `/api/auth/connexion` et `/api/auth/moi`. */
interface MoiApi {
  id: string;
  identifiant: string;
  role: RoleCompte;
  personneId: string | null;
  doitChangerMotDePasse: boolean;
}

const ROLES_FRONT: Record<RoleCompte, string> = {
  admin: 'Admin',
  chef_de_projet: 'ProjectManager',
  membre: 'Member',
};

const URL_AUTH = `${URL_API}/auth`;

/** Authentification par l'API : identifiant et mot de passe, session par cookie HttpOnly (mode api). */
@Injectable()
export class ApiAuthService extends AuthService {
  private readonly http = inject(HttpClient);
  private readonly courant = signal<AuthUser | null>(null);
  private readonly doitChanger = signal(false);

  readonly user = this.courant.asReadonly();
  readonly isAuthenticated = computed(() => this.courant() !== null);
  override readonly modeConnexion = 'formulaire' as const;
  override readonly doitChangerMotDePasse = this.doitChanger.asReadonly();

  availableAccounts(): AuthUser[] {
    return [];
  }

  login(): boolean {
    return false;
  }

  getAccessToken(): string | null {
    return null;
  }

  override initialiser(): Observable<void> {
    return this.http.get<MoiApi>(`${URL_AUTH}/moi`).pipe(
      tap((moi) => this.appliquer(moi)),
      map(() => undefined),
      // Non connecté (401) ou serveur injoignable : on démarre simplement sans session.
      catchError(() => of(undefined)),
    );
  }

  connecter(identifiant: string, motDePasse: string): Observable<void> {
    return this.http.post<MoiApi>(`${URL_AUTH}/connexion`, { identifiant, motDePasse }).pipe(
      tap((moi) => this.appliquer(moi)),
      map(() => undefined),
      catchError((e: unknown) => throwError(() => versErreurApi(e))),
    );
  }

  /** Demande la fin de session au serveur ; l'utilisateur est oublié localement même si l'appel échoue. */
  logout(): void {
    this.http
      .post<void>(`${URL_AUTH}/deconnexion`, null)
      .pipe(
        catchError(() => of(undefined)),
        finalize(() => this.oublierSession()),
      )
      .subscribe();
  }

  changerMotDePasse(actuel: string, nouveau: string): Observable<void> {
    return this.http.post<void>(`${URL_AUTH}/mot-de-passe`, { actuel, nouveau }).pipe(
      tap(() => this.doitChanger.set(false)),
      map(() => undefined),
      catchError((e: unknown) => throwError(() => versErreurApi(e))),
    );
  }

  override oublierSession(): void {
    this.courant.set(null);
    this.doitChanger.set(false);
  }

  /** Le serveur exige un changement de mot de passe (403) : l'obligation est mémorisée côté front. */
  exigerChangementMotDePasse(): void {
    this.doitChanger.set(true);
  }

  private appliquer(moi: MoiApi): void {
    this.courant.set({
      objectId: moi.id,
      name: moi.identifiant,
      email: '',
      tenantId: '',
      roles: [ROLES_FRONT[moi.role]],
      personneId: moi.personneId,
    });
    this.doitChanger.set(moi.doitChangerMotDePasse);
  }
}
