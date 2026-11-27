import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { firstValueFrom } from 'rxjs';
import { AuthService, MockEntraIdAuthService } from '../../../../../core/auth/auth.service';
import { MOCK_USERS } from '../../../../../core/auth/mock-users';
import { MOCK_LATENCE_MS } from '../../../../../core/mock/mock-tokens';
import { provideMockServices } from '../../../../../core/mock/provide-mock-services';
import { PersonneService } from '../../../../../core/services/personne.service';
import { ProjetService } from '../../../../../core/services/projet.service';
import { ProjetFiche } from '../../projet-fiche';
import { ProjetRapport } from './projet-rapport';

/*
 * F24 sur l'onglet Rapport. Sélecteurs de projet-rapport.spec.ts : textarea[aria-label="Risques"|"Actions"],
 * boutons « Enregistrer » et « Imprimer ». Lecture seule = textarea `readOnly` ou `disabled` (les champs restent affichés).
 */
const ALICE = 0;
const BOB = 1;
const CAMILLE = 2;

const norm = (s: string | null | undefined): string => (s ?? '').replace(/\s+/g, ' ').trim();
const bouton = (el: HTMLElement, libelle: string): HTMLButtonElement | undefined =>
  Array.from(el.querySelectorAll('button')).find((b) => norm(b.textContent) === libelle);
const champ = (el: HTMLElement, nom: string): HTMLTextAreaElement | null => el.querySelector(`textarea[aria-label="${nom}"]`);
const editable = (c: HTMLTextAreaElement): boolean => !c.readOnly && !c.disabled;

async function ouvrir(compte: number, chefNom: string | null): Promise<HTMLElement> {
  TestBed.inject(AuthService).login(MOCK_USERS[compte].objectId);
  const personnes = await firstValueFrom(TestBed.inject(PersonneService).list());
  const projet = await firstValueFrom(TestBed.inject(ProjetService).create({
    nom: 'Projet rapport droits', client: 'Client', couleur: '#0B7A75', chefDeProjetId: chefNom ? personnes.find((p) => p.nom === chefNom)!.id : null,
    statut: 'confirme', dateDebut: '2026-11-02', dateFin: '2026-12-18', typeBudget: 'heures', budget: 100, facturable: true, description: '',
  }));
  const h = await RouterTestingHarness.create();
  await h.navigateByUrl(`/projets/${projet.id}/rapport`);
  const el = h.routeNativeElement as HTMLElement;
  await vi.waitFor(() => expect(champ(el, 'Risques')).not.toBeNull());
  await vi.waitFor(() => expect(bouton(el, 'Imprimer')).toBeDefined());
  await new Promise<void>((r) => setTimeout(r, 20));
  return el;
}

describe('ProjetRapport : droits F24', () => {
  beforeEach(() => {
    sessionStorage.clear();
    localStorage.clear();
    vi.useFakeTimers({ now: new Date(2026, 10, 26), toFake: ['Date'] });
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: 'projets/:id', component: ProjetFiche, children: [{ path: 'rapport', component: ProjetRapport }] }]),
        provideMockServices(),
        { provide: AuthService, useClass: MockEntraIdAuthService },
        { provide: MOCK_LATENCE_MS, useValue: 0 },
      ],
    });
  });
  afterEach(() => {
    vi.useRealTimers();
    TestBed.resetTestingModule();
    sessionStorage.clear();
    localStorage.clear();
  });

  it('F24-C4 Membre : les champs Risques et Actions sont affichés en lecture seule', async () => {
    const el = await ouvrir(BOB, 'Camille Lefèvre');
    for (const nom of ['Risques', 'Actions']) {
      const c = champ(el, nom);
      expect(c, nom).not.toBeNull();
      expect(editable(c!), `${nom} ne doit pas être modifiable`).toBe(false);
    }
  });

  it('F24-C4 Membre : pas de bouton « Enregistrer », « Imprimer » reste disponible', async () => {
    const el = await ouvrir(BOB, 'Camille Lefèvre');
    expect(bouton(el, 'Enregistrer')).toBeUndefined();
    expect(bouton(el, 'Imprimer')).toBeDefined();
  });

  it('F24-C3 Cheffe sur SON projet : Risques et Actions modifiables et bouton « Enregistrer » présent', async () => {
    const el = await ouvrir(CAMILLE, 'Camille Lefèvre');
    expect(editable(champ(el, 'Risques')!)).toBe(true);
    expect(editable(champ(el, 'Actions')!)).toBe(true);
    expect(bouton(el, 'Enregistrer')).toBeDefined();
  });

  it('F24-C3 Cheffe sur un projet qui n\'est pas le sien : lecture seule, pas de « Enregistrer », « Imprimer » présent', async () => {
    const el = await ouvrir(CAMILLE, 'Alice Admin');
    expect(editable(champ(el, 'Risques')!)).toBe(false);
    expect(editable(champ(el, 'Actions')!)).toBe(false);
    expect(bouton(el, 'Enregistrer')).toBeUndefined();
    expect(bouton(el, 'Imprimer')).toBeDefined();
  });

  it('F24-C1 Admin : champs modifiables et « Enregistrer » présent sur un projet dont il n\'est pas chef', async () => {
    const el = await ouvrir(ALICE, 'Camille Lefèvre');
    expect(editable(champ(el, 'Risques')!)).toBe(true);
    expect(editable(champ(el, 'Actions')!)).toBe(true);
    expect(bouton(el, 'Enregistrer')).toBeDefined();
  });
});
