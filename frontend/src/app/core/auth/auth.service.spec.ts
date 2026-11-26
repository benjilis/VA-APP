import { MockEntraIdAuthService } from './auth.service';
import { MOCK_USERS } from './mock-users';

describe('MockEntraIdAuthService', () => {
  beforeEach(() => sessionStorage.clear());

  it('n est pas authentifié au départ', () => {
    const auth = new MockEntraIdAuthService();
    expect(auth.isAuthenticated()).toBe(false);
    expect(auth.getAccessToken()).toBeNull();
  });

  it('connecte un compte connu et expose ses rôles', () => {
    const auth = new MockEntraIdAuthService();
    expect(auth.login(MOCK_USERS[0].objectId)).toBe(true);
    expect(auth.user()?.name).toBe('Alice Admin');
    expect(auth.hasRole('Admin')).toBe(true);
    expect(auth.getAccessToken()).toMatch(/^mock\./);
  });

  it('refuse un compte inconnu', () => {
    const auth = new MockEntraIdAuthService();
    expect(auth.login('inconnu')).toBe(false);
    expect(auth.isAuthenticated()).toBe(false);
  });

  it('restaure la session et se déconnecte', () => {
    new MockEntraIdAuthService().login(MOCK_USERS[1].objectId);
    const restored = new MockEntraIdAuthService();
    expect(restored.user()?.name).toBe('Bob Membre');
    restored.logout();
    expect(new MockEntraIdAuthService().isAuthenticated()).toBe(false);
  });
});
