/** Utilisateur authentifié, aligné sur les claims d'un jeton Entra ID (oid, tid, name, preferred_username, roles). */
export interface AuthUser {
  objectId: string;
  tenantId: string;
  name: string;
  email: string;
  roles: string[];
}

export type AppRole = 'Admin' | 'ProjectManager' | 'Member';
