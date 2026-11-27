import { TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { firstValueFrom } from 'rxjs';
import { AuthService, MockEntraIdAuthService } from '../../../../../core/auth/auth.service';
import { MOCK_USERS } from '../../../../../core/auth/mock-users';
import { Id } from '../../../../../core/domain/commun.model';
import { MOCK_LATENCE_MS } from '../../../../../core/mock/mock-tokens';
import { provideMockServices } from '../../../../../core/mock/provide-mock-services';
import { PersonneService } from '../../../../../core/services/personne.service';
import { ProjetService } from '../../../../../core/services/projet.service';
import { ProjetFiche } from '../../projet-fiche';
import { ProjetBaseline } from './projet-baseline';

/* F24 sur l'onglet Baseline : bouton « Figer la baseline ». */
const ALICE = 0;
const BOB = 1;
const CAMILLE = 2;

const MSG_VIDE = 'Aucune baseline. Figez-en une pour suivre les écarts.';
const norm = (s: string | null | undefined): string => (s ?? '').replace(/\s+/g, ' ').trim();
const bouton = (libelle: string): HTMLButtonElement | undefined =>
  Array.from(document.querySelectorAll('button')).find((b) => norm(b.getAttribute('aria-label') ?? b.textContent) === libelle);

async function ouvrir(compte: number, chefNom: string | null): Promise<void> {
  TestBed.inject(AuthService).login(MOCK_USERS[compte].objectId);
  const personnes = await firstValueFrom(TestBed.inject(PersonneService).list());
  const chef: Id | null = chefNom ? personnes.find((p) => p.nom === chefNom)!.id : null;
  const projet = await firstValueFrom(TestBed.inject(ProjetService).create({
    nom: 'Projet baseline droits', client: 'Client', couleur: '#2563eb', chefDeProjetId: chef, statut: 'confirme',
    dateDebut: '2026-11-02', dateFin: '2027-01-29', typeBudget: 'aucun', budget: 0, facturable: true, description: '',
  }));
  const harness = await RouterTestingHarness.create();
  await harness.navigateByUrl(`/projets/${projet.id}/baseline`);
  const el = harness.routeNativeElement as HTMLElement;
  await vi.waitFor(() => expect(norm(el.textContent)).toContain(MSG_VIDE));
  await new Promise<void>((r) => setTimeout(r, 20));
}

describe('ProjetBaseline : droits F24', () => {
  beforeEach(() => {
    sessionStorage.clear();
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: 'projets/:id', component: ProjetFiche, children: [{ path: 'baseline', component: ProjetBaseline }] }]),
        provideMockServices(),
        { provide: AuthService, useClass: MockEntraIdAuthService },
        { provide: MOCK_LATENCE_MS, useValue: 0 },
      ],
    });
  });
  afterEach(() => {
    TestBed.inject(MatDialog).closeAll();
    TestBed.resetTestingModule();
    document.body.innerHTML = '';
    sessionStorage.clear();
    localStorage.clear();
  });

  it('F24-C4 Membre : pas de bouton « Figer la baseline » (le message « Aucune baseline… » reste affiché)', async () => {
    await ouvrir(BOB, 'Camille Lefèvre');
    expect(bouton('Figer la baseline')).toBeUndefined();
  });

  it('F24-C3 Cheffe sur SON projet : « Figer la baseline » est présent', async () => {
    await ouvrir(CAMILLE, 'Camille Lefèvre');
    expect(bouton('Figer la baseline')).toBeDefined();
  });

  it('F24-C3 Cheffe sur un projet qui n\'est pas le sien : pas de « Figer la baseline »', async () => {
    await ouvrir(CAMILLE, 'Alice Admin');
    expect(bouton('Figer la baseline')).toBeUndefined();
  });

  it('F24-C1 Admin : « Figer la baseline » est présent sur un projet dont il n\'est pas chef', async () => {
    await ouvrir(ALICE, 'Camille Lefèvre');
    expect(bouton('Figer la baseline')).toBeDefined();
  });
});
