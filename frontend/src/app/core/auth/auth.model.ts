/** Utilisateur authentifié, aligné sur les claims d'un jeton Entra ID (oid, tid, name, preferred_username, roles). */
export interface AuthUser {
  objectId: string;
  tenantId: string;
  name: string;
  email: string;
  roles: string[];
  /** Fiche Personne liée au compte (mode api). Absent en mode mocks : la fiche est rapprochée par e-mail. */
  personneId?: string | null;
}

export type AppRole = 'Admin' | 'ProjectManager' | 'Member';
