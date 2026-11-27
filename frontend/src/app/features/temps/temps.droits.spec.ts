import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { AuthService, MockEntraIdAuthService } from '../../core/auth/auth.service';
import { MOCK_USERS } from '../../core/auth/mock-users';
import { MOCK_LATENCE_MS } from '../../core/mock/mock-tokens';
import { provideMockServices } from '../../core/mock/provide-mock-services';
import { PersonneService } from '../../core/services/personne.service';
import { SaisieTempsService } from '../../core/services/saisie-temps.service';
import { TempsPage } from './temps';

/* F24-C4 (non-régression) : chacun saisit ses propres temps, y compris un Membre. */
describe('Page Temps : droits (F24-C4)', () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: new Date(2026, 10, 26), toFake: ['Date'] });
    localStorage.clear();
    sessionStorage.clear();
  });
  afterEach(() => {
    TestBed.resetTestingModule();
    document.body.innerHTML = '';
    vi.useRealTimers();
  });

  it('F24-C4 Bob (Membre) saisit ses propres temps : saisie active et enregistrée à son nom', async () => {
    TestBed.configureTestingModule({
      imports: [TempsPage],
      providers: [
        provideRouter([]),
        provideMockServices(),
        { provide: MOCK_LATENCE_MS, useValue: 0 },
        { provide: AuthService, useClass: MockEntraIdAuthService },
      ],
    });
    TestBed.inject(AuthService).login(MOCK_USERS[1].objectId);
    const fixture = TestBed.createComponent(TempsPage);
    document.body.appendChild(fixture.nativeElement);
    await fixture.whenStable();
    await vi.waitFor(() => expect(document.querySelectorAll('.temps-ligne').length).toBeGreaterThan(0));

    const input = document.querySelector('.temps-ligne input[data-testid="saisie-2026-11-24"]') as HTMLInputElement;
    expect(input.disabled).toBe(false);
    input.value = '3';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
    await vi.waitFor(async () => {
      const bob = (await firstValueFrom(TestBed.inject(PersonneService).list())).find((p) => p.email === MOCK_USERS[1].email)!;
      const saisies = await firstValueFrom(TestBed.inject(SaisieTempsService).list());
      expect(saisies.some((s) => s.personneId === bob.id && s.date === '2026-11-24' && s.heures === 3)).toBe(true);
    });
  });
});
