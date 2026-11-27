import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { routes } from '../../app.routes';
import { AuthService, MockEntraIdAuthService } from '../../core/auth/auth.service';
import { MOCK_USERS } from '../../core/auth/mock-users';
import { MOCK_LATENCE_MS } from '../../core/mock/mock-tokens';
import { provideMockServices } from '../../core/mock/provide-mock-services';

/*
 * Contrat DOM des onglets de RapportsPage — imposé :
 *  - deux éléments [role="tab"] : « Utilisation » et « Planifié vs réalisé » (texte exact, trim) ; aria-selected="true" sur l'actif ;
 *  - seul le contenu de l'onglet actif est dans le DOM : [data-testid="tableau-utilisation"] (F20) ou [data-testid="tableau-realise"] ;
 *  - URL : onglet Utilisation = /rapports (sans paramètre vue) ; onglet réalisé = /rapports?vue=realise ; une valeur de vue inconnue → Utilisation.
 */

const texte = (el: Element | null | undefined): string => (el?.textContent ?? '').replace(/\s+/g, ' ').trim();
const onglets = (): HTMLElement[] => Array.from(document.querySelectorAll('[role="tab"]'));
const onglet = (nom: string): HTMLElement => onglets().find((o) => texte(o) === nom)!;
const actif = (): string | undefined => texte(onglets().find((o) => o.getAttribute('aria-selected') === 'true'));
const utilisation = () => document.querySelector('[data-testid="tableau-utilisation"]');
const realise = () => document.querySelector('[data-testid="tableau-realise"], [data-testid="realise-vide"]');

let harness: RouterTestingHarness;
const stable = async (): Promise<void> => {
  await harness.fixture.whenStable();
  await new Promise<void>((r) => setTimeout(r, 0));
  await harness.fixture.whenStable();
};
async function ouvrir(url: string): Promise<void> {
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
  document.body.appendChild(harness.fixture.nativeElement);
  await harness.navigateByUrl(url);
  await stable();
}

describe('RapportsPage — onglets (F28-C1)', () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: new Date(2026, 10, 26), toFake: ['Date'] });
    localStorage.clear();
    sessionStorage.clear();
  });
  afterEach(() => {
    harness?.fixture.nativeElement.remove();
    TestBed.resetTestingModule();
    vi.useRealTimers();
  });

  it('F28-C1 deux onglets « Utilisation » et « Planifié vs réalisé », Utilisation par défaut avec le contenu F20', async () => {
    await ouvrir('/rapports');
    expect(onglets().map(texte)).toEqual(['Utilisation', 'Planifié vs réalisé']);
    expect(actif()).toBe('Utilisation');
    await vi.waitFor(() => expect(utilisation()).not.toBeNull());
    expect(realise()).toBeNull();
    expect(TestBed.inject(Router).url).toBe('/rapports');
  });

  it('F28-C1 choisir « Planifié vs réalisé » met ?vue=realise dans l\'URL et affiche le rapport', async () => {
    await ouvrir('/rapports');
    onglet('Planifié vs réalisé').click();
    await stable();
    expect(TestBed.inject(Router).url).toBe('/rapports?vue=realise');
    expect(actif()).toBe('Planifié vs réalisé');
    await vi.waitFor(() => expect(realise()).not.toBeNull());
    expect(utilisation()).toBeNull();
  });

  it('F28-C1 revenir à « Utilisation » retire le paramètre vue', async () => {
    await ouvrir('/rapports?vue=realise');
    onglet('Utilisation').click();
    await stable();
    expect(TestBed.inject(Router).url).toBe('/rapports');
    expect(actif()).toBe('Utilisation');
    await vi.waitFor(() => expect(utilisation()).not.toBeNull());
    expect(realise()).toBeNull();
  });

  it('F28-C1 ouvrir /rapports?vue=realise affiche directement « Planifié vs réalisé » (restauré au rechargement)', async () => {
    await ouvrir('/rapports?vue=realise');
    expect(actif()).toBe('Planifié vs réalisé');
    await vi.waitFor(() => expect(realise()).not.toBeNull());
    expect(utilisation()).toBeNull();
  });

  it('F28-C1 une valeur de vue inconnue retombe sur « Utilisation »', async () => {
    await ouvrir('/rapports?vue=nimporte');
    expect(actif()).toBe('Utilisation');
    await vi.waitFor(() => expect(utilisation()).not.toBeNull());
  });
});
