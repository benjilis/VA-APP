import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { authInterceptor } from './auth.interceptor';
import { AuthService, MockEntraIdAuthService } from './auth.service';
import { MOCK_USERS } from './mock-users';

describe('authInterceptor', () => {
  let http: HttpClient;
  let controller: HttpTestingController;

  beforeEach(() => {
    sessionStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
        { provide: AuthService, useClass: MockEntraIdAuthService },
      ],
    });
    http = TestBed.inject(HttpClient);
    controller = TestBed.inject(HttpTestingController);
  });
  afterEach(() => {
    controller.verify();
    sessionStorage.clear();
  });

  it('F03-C4 une requête sortante porte Authorization: Bearer <jeton> et X-Fake-User: <objectId>', () => {
    const auth = TestBed.inject(AuthService);
    auth.login(MOCK_USERS[0].objectId);
    http.get('/api/exemple').subscribe();
    const req = controller.expectOne('/api/exemple');
    expect(req.request.headers.get('Authorization')).toBe(`Bearer ${auth.getAccessToken()}`);
    expect(req.request.headers.get('Authorization')).toMatch(/^Bearer \S+/);
    expect(req.request.headers.get('X-Fake-User')).toBe(MOCK_USERS[0].objectId);
    req.flush({});
  });

  it('F03-C4 les en-têtes suivent le compte connecté (second compte), sur POST comme sur GET', () => {
    TestBed.inject(AuthService).login(MOCK_USERS[1].objectId);
    http.post('/api/autre', {}).subscribe();
    const req = controller.expectOne('/api/autre');
    expect(req.request.headers.get('X-Fake-User')).toBe(MOCK_USERS[1].objectId);
    expect(req.request.headers.has('Authorization')).toBe(true);
    req.flush({});
  });

  it('F03-C4 cas limite : sans utilisateur connecté, aucun en-tête d authentification n est ajouté', () => {
    http.get('/api/public').subscribe();
    const req = controller.expectOne('/api/public');
    expect(req.request.headers.has('Authorization')).toBe(false);
    expect(req.request.headers.has('X-Fake-User')).toBe(false);
    req.flush({});
  });
});
