import { Injectable, computed, signal } from '@angular/core';
import { AuthUser } from './auth.model';
import { MOCK_TENANT_ID, MOCK_USERS } from './mock-users';

/**
 * Contrat d'authentification. L'implémentation simulée sera remplacée par une
 * implémentation MSAL (@azure/msal-angular) branchée sur Entra ID, sans toucher aux consommateurs.
 */
export abstract class AuthService {
  abstract readonly user: () => AuthUser | null;
  abstract readonly isAuthenticated: () => boolean;
  /** Comptes proposés à la connexion (simulation du sélecteur de compte Microsoft). */
  abstract availableAccounts(): AuthUser[];
  abstract login(objectId: string): boolean;
  abstract logout(): void;
  abstract getAccessToken(): string | null;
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
