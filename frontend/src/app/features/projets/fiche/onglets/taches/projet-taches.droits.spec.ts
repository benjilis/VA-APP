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
import { TacheService } from '../../../../../core/services/tache.service';
import { ProjetFiche } from '../../projet-fiche';
import { ProjetTaches } from './projet-taches';

/* F24 sur l'onglet Tâches. Boutons : « Ajouter une tâche », « Modifier <nom> », « Supprimer <nom> » (texte ou aria-label). */
const ALICE = 0;
const BOB = 1;
const CAMILLE = 2;

const norm = (s: string | null | undefined): string => (s ?? '').replace(/\s+/g, ' ').trim();
const bouton = (libelle: string): HTMLButtonElement | undefined =>
  Array.from(document.querySelectorAll('button')).find((b) => norm(b.getAttribute('aria-label') ?? b.textContent) === libelle);

async function ficheDe(nom: string): Promise<Id> {
  const p = (await firstValueFrom(TestBed.inject(PersonneService).list())).find((x) => x.nom === nom);
  expect(p, nom).toBeDefined();
  return p!.id;
}

async function ouvrir(compte: number, chefNom: string | null): Promise<HTMLElement> {
  TestBed.inject(AuthService).login(MOCK_USERS[compte].objectId);
  const projet = await firstValueFrom(TestBed.inject(ProjetService).create({
    nom: 'Projet tâches droits', client: 'Client', couleur: '#2563eb', chefDeProjetId: chefNom ? await ficheDe(chefNom) : null,
    statut: 'confirme', dateDebut: '2026-11-02', dateFin: '2027-01-29', typeBudget: 'aucun', budget: 0, facturable: true, description: '',
  }));
  await firstValueFrom(TestBed.inject(TacheService).create({
    projetId: projet.id, phaseId: null, nom: 'Cadrage', personneId: null, dateDebut: '2026-12-01', dateFin: '2026-12-04',
    heuresEstimees: 8, statut: 'a_faire', predecesseurIds: [],
  }));
  const harness = await RouterTestingHarness.create();
  await harness.navigateByUrl(`/projets/${projet.id}/taches`);
  const el = harness.routeNativeElement as HTMLElement;
  await vi.waitFor(() => expect(el.querySelectorAll('[data-tache-id]')).toHaveLength(1));
  await new Promise<void>((r) => setTimeout(r, 20));
  return el;
}

describe('ProjetTaches : droits F24', () => {
  beforeEach(() => {
    sessionStorage.clear();
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: 'projets/:id', component: ProjetFiche, children: [{ path: 'taches', component: ProjetTaches }] }]),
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

  it('F24-C4 Membre : ni « Ajouter une tâche » ni boutons Modifier / Supprimer sur les lignes (la liste reste visible)', async () => {
    const el = await ouvrir(BOB, 'Camille Lefèvre');
    expect(bouton('Ajouter une tâche')).toBeUndefined();
    expect(bouton('Modifier Cadrage')).toBeUndefined();
    expect(bouton('Supprimer Cadrage')).toBeUndefined();
    expect(norm(el.textContent)).toContain('Cadrage');
  });

  it('F24-C3 Cheffe sur SON projet : « Ajouter une tâche », « Modifier Cadrage » et « Supprimer Cadrage » sont présents', async () => {
    await ouvrir(CAMILLE, 'Camille Lefèvre');
    expect(bouton('Ajouter une tâche')).toBeDefined();
    expect(bouton('Modifier Cadrage')).toBeDefined();
    expect(bouton('Supprimer Cadrage')).toBeDefined();
  });

  it('F24-C3 Cheffe sur un projet qui n\'est pas le sien : aucun bouton d\'édition', async () => {
    await ouvrir(CAMILLE, 'Alice Admin');
    expect(bouton('Ajouter une tâche')).toBeUndefined();
    expect(bouton('Modifier Cadrage')).toBeUndefined();
    expect(bouton('Supprimer Cadrage')).toBeUndefined();
  });

  it('F24-C3 Cheffe sur un projet sans chef : aucun bouton d\'édition', async () => {
    await ouvrir(CAMILLE, null);
    expect(bouton('Ajouter une tâche')).toBeUndefined();
  });

  it('F24-C1 Admin : tous les boutons d\'édition sont présents sur un projet dont il n\'est pas chef', async () => {
    await ouvrir(ALICE, 'Camille Lefèvre');
    expect(bouton('Ajouter une tâche')).toBeDefined();
    expect(bouton('Modifier Cadrage')).toBeDefined();
    expect(bouton('Supprimer Cadrage')).toBeDefined();
  });
});
