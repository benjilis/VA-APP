import { Injectable, Signal, computed, signal } from '@angular/core';
import { Observable, of, throwError } from 'rxjs';
import { AuthUser } from './auth.model';
import { MOCK_TENANT_ID, MOCK_USERS } from './mock-users';

/**
 * Contrat d'authentification (B2). Deux implémentations :
 * - `MockEntraIdAuthService` (mode mocks) : sélecteur de comptes de démonstration ;
 * - `ApiAuthService` (mode api) : formulaire identifiant / mot de passe, session par cookie (`/api/auth/*`).
 * Les membres non abstraits ont une valeur par défaut adaptée au mode mocks.
 */
export abstract class AuthService {
  abstract readonly user: () => AuthUser | null;
  abstract readonly isAuthenticated: () => boolean;
  /** `selecteur` : liste de comptes de démonstration ; `formulaire` : identifiant et mot de passe. */
  readonly modeConnexion: 'selecteur' | 'formulaire' = 'selecteur';
  /** Vrai tant que l'utilisateur doit changer son mot de passe (compte admin par défaut, réinitialisation). */
  readonly doitChangerMotDePasse: Signal<boolean> = signal(false);
  /** Comptes proposés à la connexion (mode `selecteur`). */
  abstract availableAccounts(): AuthUser[];
  abstract login(objectId: string): boolean;
  abstract logout(): void;
  abstract getAccessToken(): string | null;
  /** Restaure la session au démarrage de l'application (mode api : `GET /api/auth/moi`). Ne doit jamais échouer. */
  initialiser(): Observable<void> {
    return of(undefined);
  }
  /** Mode `formulaire` : connexion. Échoue avec une `ErreurApi` dont le message est affichable. */
  abstract connecter(identifiant: string, motDePasse: string): Observable<void>;
  /** Mode `formulaire` : changement du mot de passe de l'utilisateur connecté. */
  abstract changerMotDePasse(actuel: string, nouveau: string): Observable<void>;
  /** Session expirée ou refusée par le serveur (401) : oublie l'utilisateur sans appeler le serveur. */
  oublierSession(): void {
    this.logout();
  }
  hasRole(role: string): boolean {
    return this.user()?.roles.includes(role) ?? false;
  }
}

const STORAGE_KEY = 'pm.mock-auth.oid';

@Injectable()
export class MockEntraIdAuthService extends AuthService {
  private readonly current = signal<AuthUser | null>(this.restore());

  readonly user = this.current.asReadonly();
  readonly isAuthenticated = computed(() => this.current() !== null);

  availableAccounts(): AuthUser[] {
    return MOCK_USERS;
  }

  login(objectId: string): boolean {
    const found = MOCK_USERS.find((u) => u.objectId === objectId) ?? null;
    this.current.set(found);
    this.persist(found?.objectId ?? null);
    return found !== null;
  }

  logout(): void {
    this.current.set(null);
    this.persist(null);
  }

  connecter(): Observable<void> {
    return throwError(() => new Error('Connexion par mot de passe indisponible en mode démonstration.'));
  }

  changerMotDePasse(): Observable<void> {
    return throwError(() => new Error('Changement de mot de passe indisponible en mode démonstration.'));
  }

  /** Jeton factice (non signé) : le back simulé identifie l'utilisateur via l'en-tête X-Fake-User. */
  getAccessToken(): string | null {
    const u = this.current();
    if (!u) return null;
    const payload = { oid: u.objectId, tid: MOCK_TENANT_ID, name: u.name, preferred_username: u.email, roles: u.roles };
    return `mock.${btoa(JSON.stringify(payload))}.signature`;
  }

  private restore(): AuthUser | null {
    try {
      const oid = sessionStorage.getItem(STORAGE_KEY);
      return MOCK_USERS.find((u) => u.objectId === oid) ?? null;
    } catch {
      return null;
    }
  }

  private persist(oid: string | null): void {
    try {
      if (oid) sessionStorage.setItem(STORAGE_KEY, oid);
      else sessionStorage.removeItem(STORAGE_KEY);
    } catch {
      /* stockage indisponible : la session reste en mémoire */
    }
  }
}
