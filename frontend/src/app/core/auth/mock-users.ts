import { AuthUser } from './auth.model';

/** Mêmes comptes que la section FakeEntraId de backend/src/ProjectManagement.Api/appsettings.json. */
export const MOCK_TENANT_ID = '11111111-1111-1111-1111-111111111111';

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
];
