import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { firstValueFrom } from 'rxjs';
import { routes } from '../app.routes';
import { AuthService, MockEntraIdAuthService } from '../core/auth/auth.service';
import { MOCK_USERS } from '../core/auth/mock-users';
import { MOCK_LATENCE_MS } from '../core/mock/mock-tokens';
import { provideMockServices } from '../core/mock/provide-mock-services';
import { CongeService } from '../core/services/conge.service';

// Sélecteur imposé : [data-testid="badge-conges"] dans le lien « Congés » de la barre latérale (nav),
// texte = nombre de congés `en_attente` ; absent du DOM quand ce nombre est 0.
describe('Shell : badge des congés en attente (F18-C1)', () => {
  let harness: RouterTestingHarness;
  let racine: HTMLElement;

  const lienConges = (): HTMLAnchorElement =>
    Array.from(racine.querySelectorAll<HTMLAnchorElement>('nav a')).find((a) => (a.textContent ?? '').includes('Congés'))!;
  const badge = (): HTMLElement | null => racine.querySelector<HTMLElement>('[data-testid="badge-conges"]');
  const stable = async (): Promise<void> => {
    for (let i = 0; i < 4; i++) {
      await new Promise<void>((r) => setTimeout(r, 0));
      await harness.fixture.whenStable();
      harness.fixture.detectChanges();
    }
  };

  beforeEach(async () => {
    localStorage.clear();
    sessionStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideRouter(routes),
        provideMockServices(),
        { provide: MOCK_LATENCE_MS, useValue: 0 },
        { provide: AuthService, useClass: MockEntraIdAuthService },
      ],
    });
    TestBed.inject(AuthService).login(MOCK_USERS[0].objectId);
    harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/planning');
    racine = harness.fixture.nativeElement as HTMLElement;
    await stable();
  });
  afterEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });

  it('F18-C1 le badge de l\'entrée « Congés » affiche le nombre de congés en attente (> 0)', async () => {
    const attente = (await firstValueFrom(TestBed.inject(CongeService).list())).filter((c) => c.statut === 'en_attente');
    expect(attente.length).toBeGreaterThan(0);
    expect(badge()).not.toBeNull();
    expect(lienConges().contains(badge())).toBe(true);
    expect((badge()!.textContent ?? '').trim()).toBe(String(attente.length));
  });

  it('F18-C1 le badge se met à jour quand un congé est traité', async () => {
    const service = TestBed.inject(CongeService);
    const attente = (await firstValueFrom(service.list())).filter((c) => c.statut === 'en_attente');
    await firstValueFrom(service.update({ ...attente[0], statut: 'approuve' }));
    await stable();
    expect(attente.length).toBeGreaterThan(1);
    expect((badge()!.textContent ?? '').trim()).toBe(String(attente.length - 1));
  });

  it('F18-C1 aucun badge quand plus aucun congé n\'est en attente', async () => {
    const service = TestBed.inject(CongeService);
    for (const c of (await firstValueFrom(service.list())).filter((x) => x.statut === 'en_attente')) {
      await firstValueFrom(service.update({ ...c, statut: 'approuve' }));
    }
    await stable();
    expect(badge()).toBeNull();
  });
});
