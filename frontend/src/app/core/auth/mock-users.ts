import { AuthUser } from './auth.model';

/** Mêmes comptes que la section FakeEntraId de backend/src/ProjectManagement.Api/appsettings.json. */
export const MOCK_TENANT_ID = '11111111-1111-1111-1111-111111111111';

/** Ordre stable (les tests utilisent les index 0 et 1). F24-C8 : 3 comptes, un par rôle. */
export const MOCK_USERS: AuthUser[] = [
  {
    objectId: 'aaaaaaaa-0000-0000-0000-000000000001',
    tenantId: MOCK_TENANT_ID,
    name: 'Alice Admin',
    email: 'alice.admin@contoso.test',
    roles: ['Admin', 'ProjectManager'],
  },
  {
    objectId: 'aaaaaaaa-0000-0000-0000-000000000002',
    tenantId: MOCK_TENANT_ID,
    name: 'Bob Membre',
    email: 'bob.membre@contoso.test',
    roles: ['Member'],
  },
  {
    objectId: 'aaaaaaaa-0000-0000-0000-000000000003',
    tenantId: MOCK_TENANT_ID,
    name: 'Camille Lefèvre',
    email: 'camille.lefevre@contoso.test',
    roles: ['ProjectManager'],
  },
];
