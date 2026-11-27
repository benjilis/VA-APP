import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AuthService, MockEntraIdAuthService } from '../../core/auth/auth.service';
import { MOCK_USERS } from '../../core/auth/mock-users';
import { MOCK_LATENCE_MS } from '../../core/mock/mock-tokens';
import { provideMockServices } from '../../core/mock/provide-mock-services';
import { PersonnesPage } from './personnes';

/*
 * API imposée (F24-C7) : sans le droit « gerer_referentiels » (tout sauf Admin), PersonnesPage n'affiche ni le bouton
 * « Ajouter une personne », ni les boutons « Modifier » / « Archiver » des lignes ; liste, recherche et filtres restent présents.
 */
const texte = (el: Element | null | undefined): string => (el?.textContent ?? '').replace(/\s+/g, ' ').trim();
const bouton = (libelle: string): HTMLButtonElement | undefined =>
  Array.from(document.querySelectorAll('button')).find((b) => texte(b) === libelle);

async function ouvrir(compte: number): Promise<void> {
  localStorage.clear();
  sessionStorage.clear();
  TestBed.configureTestingModule({
    imports: [PersonnesPage],
    providers: [
      provideRouter([]),
      provideMockServices(),
      { provide: MOCK_LATENCE_MS, useValue: 0 },
      { provide: AuthService, useClass: MockEntraIdAuthService },
    ],
  });
  TestBed.inject(AuthService).login(MOCK_USERS[compte].objectId);
  const fixture = TestBed.createComponent(PersonnesPage);
  document.body.appendChild(fixture.nativeElement);
  await fixture.whenStable();
  await vi.waitFor(() => expect(document.querySelectorAll('.personne-ligne').length).toBeGreaterThan(0));
}

describe('Page Personnes : droits (F24-C7)', () => {
  afterEach(() => {
    TestBed.resetTestingModule();
    document.body.innerHTML = '';
    localStorage.clear();
    sessionStorage.clear();
  });

  for (const [compte, nom] of [[1, 'Bob (Membre)'], [2, 'Camille (Chef de projet)']] as const) {
    it(`F24-C7 ${nom} : pas de « Ajouter une personne »`, async () => {
      await ouvrir(compte);
      expect(bouton('Ajouter une personne')).toBeUndefined();
    });

    it(`F24-C7 ${nom} : aucun bouton Modifier / Archiver sur les lignes`, async () => {
      await ouvrir(compte);
      expect(bouton('Modifier')).toBeUndefined();
      expect(bouton('Archiver')).toBeUndefined();
    });

    it(`F24-C7 ${nom} : liste, recherche et filtres restent présents (lecture seule)`, async () => {
      await ouvrir(compte);
      expect(document.querySelectorAll('.personne-ligne').length).toBeGreaterThan(0);
      expect(document.querySelector('input[aria-label="Rechercher une personne"]')).not.toBeNull();
      for (const f of ['équipe', 'lieu', 'profil', 'compétence']) {
        expect(document.querySelector(`mat-select[aria-label="Filtrer par ${f}"]`), f).not.toBeNull();
      }
    });
  }

  it('F24-C7 Alice (Admin) garde « Ajouter une personne », Modifier et Archiver (non-régression)', async () => {
    await ouvrir(0);
    expect(bouton('Ajouter une personne')).toBeDefined();
    expect(bouton('Modifier')).toBeDefined();
    expect(bouton('Archiver')).toBeDefined();
  });
});
