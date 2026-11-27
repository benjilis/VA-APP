import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AuthService, MockEntraIdAuthService } from '../../../core/auth/auth.service';
import { MOCK_USERS } from '../../../core/auth/mock-users';
import { MOCK_LATENCE_MS } from '../../../core/mock/mock-tokens';
import { provideMockServices } from '../../../core/mock/provide-mock-services';
import { ParametresProfils } from './parametres-profils';

/*
 * API imposée (F24-C7) : sans le droit « gerer_referentiels », ParametresProfils est en lecture seule :
 * listes .profil-ligne / .competence-ligne visibles ; aucun input de création (« Nom du nouveau profil », « Nom de la nouvelle compétence »),
 * aucun bouton « Ajouter un profil », « Ajouter une compétence », « Renommer », « Supprimer », ni input « Ajouter une compétence au profil ».
 */
const texte = (el: Element | null | undefined): string => (el?.textContent ?? '').replace(/\s+/g, ' ').trim();
const boutons = (libelle: string): HTMLButtonElement[] =>
  Array.from(document.querySelectorAll('button')).filter((b) => texte(b) === libelle);

async function ouvrir(compte: number): Promise<void> {
  localStorage.clear();
  sessionStorage.clear();
  TestBed.configureTestingModule({
    imports: [ParametresProfils],
    providers: [
      provideRouter([]),
      provideMockServices(),
      { provide: MOCK_LATENCE_MS, useValue: 0 },
      { provide: AuthService, useClass: MockEntraIdAuthService },
    ],
  });
  TestBed.inject(AuthService).login(MOCK_USERS[compte].objectId);
  const fixture = TestBed.createComponent(ParametresProfils);
  document.body.appendChild(fixture.nativeElement);
  await fixture.whenStable();
  await vi.waitFor(() => expect(document.querySelectorAll('.profil-ligne').length).toBeGreaterThan(0));
}

const EDITION = ['Ajouter un profil', 'Ajouter une compétence', 'Renommer', 'Supprimer'];

describe('Paramètres > Profils : droits (F24-C7)', () => {
  afterEach(() => {
    TestBed.resetTestingModule();
    document.body.innerHTML = '';
    localStorage.clear();
    sessionStorage.clear();
  });

  it('F24-C7 Bob (Membre) voit profils et compétences en lecture seule', async () => {
    await ouvrir(1);
    expect(document.querySelectorAll('.profil-ligne').length).toBeGreaterThan(0);
    expect(document.querySelectorAll('.competence-ligne').length).toBeGreaterThan(0);
  });

  it("F24-C7 Bob : aucun bouton d'ajout, de renommage ni de suppression", async () => {
    await ouvrir(1);
    for (const l of EDITION) expect(boutons(l), l).toHaveLength(0);
  });

  it("F24-C7 Bob : aucun champ de création ni d'ajout de compétence à un profil", async () => {
    await ouvrir(1);
    expect(document.querySelector('input[aria-label="Nom du nouveau profil"]')).toBeNull();
    expect(document.querySelector('input[aria-label="Nom de la nouvelle compétence"]')).toBeNull();
    expect(document.querySelector('input[aria-label="Ajouter une compétence au profil"]')).toBeNull();
  });

  it("F24-C7 Camille (Chef de projet) : lecture seule, aucun bouton d'édition", async () => {
    await ouvrir(2);
    for (const l of EDITION) expect(boutons(l), l).toHaveLength(0);
  });

  it("F24-C7 Alice (Admin) garde les boutons d'édition (non-régression)", async () => {
    await ouvrir(0);
    for (const l of EDITION) expect(boutons(l).length, l).toBeGreaterThan(0);
  });
});
