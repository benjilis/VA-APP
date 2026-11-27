import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { MatDialog, MatDialogRef } from '@angular/material/dialog';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { firstValueFrom, of } from 'rxjs';
import { AuthService, MockEntraIdAuthService } from '../../../../../core/auth/auth.service';
import { MOCK_USERS } from '../../../../../core/auth/mock-users';
import { Id } from '../../../../../core/domain/commun.model';
import { PALETTE_PROJETS } from '../../../../../core/domain/constantes';
import { Projet } from '../../../../../core/domain/projet.model';
import { MOCK_LATENCE_MS } from '../../../../../core/mock/mock-tokens';
import { provideMockServices } from '../../../../../core/mock/provide-mock-services';
import { AffectationService } from '../../../../../core/services/affectation.service';
import { JalonService } from '../../../../../core/services/jalon.service';
import { PersonneService } from '../../../../../core/services/personne.service';
import { PhaseService } from '../../../../../core/services/phase.service';
import { ProjetService } from '../../../../../core/services/projet.service';
import { ajouterJours, lundiDe, versIso } from '../../../../../core/utils/dates';
import { PlanningGrille } from '../../../../planning/grille/planning-grille';
import { ProjetFiche } from '../../projet-fiche';
import { ProjetPlan } from './projet-plan';

/*
 * F24 sur l'onglet Plan. Sélecteurs repris de projet-plan.spec.ts (btn-ajouter-phase, btn-ajouter-jalon,
 * aria-label « Modifier/Supprimer la phase|le jalon <nom> », cellule, bloc-affectation, PlanningGrille).
 * Comptes : [0] Alice (Admin), [1] Bob (Membre), [2] Camille (cheffe).
 */
const ALICE = 0;
const BOB = 1;
const CAMILLE = 2;

let harness: RouterTestingHarness;
const racine = (): HTMLElement => harness.routeNativeElement as HTMLElement;
const pause = (ms = 0): Promise<void> => new Promise((r) => setTimeout(r, ms));
const stable = async (): Promise<void> => {
  for (let i = 0; i < 3; i++) {
    await pause();
    await harness.fixture.whenStable();
    harness.detectChanges();
  }
};
const parTestid = (id: string): HTMLElement[] => Array.from(racine().querySelectorAll<HTMLElement>(`[data-testid="${id}"]`));
/** Bloc d'une affectation du projet courant (les blocs des autres projets portent data-autre-projet="true"). */
const blocsDuProjet = (): HTMLElement[] => parTestid('bloc-affectation').filter((b) => b.getAttribute('data-autre-projet') !== 'true');
const parAria = (libelle: string): HTMLElement | null => racine().querySelector<HTMLElement>(`[aria-label="${libelle}"]`);
function espionnerDialogue() {
  return vi.spyOn(TestBed.inject(MatDialog), 'open').mockReturnValue({ afterClosed: () => of(undefined) } as unknown as MatDialogRef<unknown>);
}

async function ficheDe(nom: string): Promise<Id> {
  const p = (await firstValueFrom(TestBed.inject(PersonneService).list())).find((x) => x.nom === nom);
  expect(p, nom).toBeDefined();
  return p!.id;
}

/** Projet de test avec une phase « Phase droits », un jalon « Jalon droits » et une affectation de Bob cette semaine. */
async function creerProjet(chef: Id | null): Promise<Projet> {
  const aujourdhui = versIso(new Date());
  const projet = await firstValueFrom(TestBed.inject(ProjetService).create({
    nom: 'Projet plan droits', client: 'Client', couleur: PALETTE_PROJETS[1], chefDeProjetId: chef, statut: 'confirme',
    dateDebut: ajouterJours(aujourdhui, -30), dateFin: ajouterJours(aujourdhui, 60),
    typeBudget: 'aucun', budget: 0, facturable: false, description: '',
  }));
  await firstValueFrom(TestBed.inject(PhaseService).create({
    projetId: projet.id, nom: 'Phase droits', dateDebut: ajouterJours(aujourdhui, -10), dateFin: ajouterJours(aujourdhui, 20),
    couleur: PALETTE_PROJETS[4], budgetHeures: null,
  }));
  await firstValueFrom(TestBed.inject(JalonService).create({ projetId: projet.id, nom: 'Jalon droits', date: aujourdhui, statut: 'a_venir' }));
  const bob = await ficheDe('Bob Membre');
  const lundi = lundiDe(aujourdhui);
  await firstValueFrom(TestBed.inject(AffectationService).create({
    personneId: bob, projetId: projet.id, phaseId: null, tacheId: null, libelle: null,
    dateDebut: lundi, dateFin: ajouterJours(lundi, 4), heuresParJour: 4, statut: 'confirmee', note: '',
  }));
  return projet;
}

/** Se connecte avec le compte `compte`, crée un projet dont `chefNom` est chef (ou null), ouvre l'onglet Plan. */
async function ouvrir(compte: number, chefNom: string | null): Promise<void> {
  TestBed.inject(AuthService).login(MOCK_USERS[compte].objectId);
  const projet = await creerProjet(chefNom ? await ficheDe(chefNom) : null);
  harness = await RouterTestingHarness.create();
  await harness.navigateByUrl(`/projets/${projet.id}/plan`);
  await vi.waitFor(() => expect(parTestid('plan-nom-projet').length).toBe(1));
  await vi.waitFor(() => expect(parTestid('phase-ligne').length).toBe(1));
  await vi.waitFor(() => expect(parTestid('jalon-ligne').length).toBe(1));
  await stable();
}

function boutonsEdition() {
  return {
    ajouterPhase: parTestid('btn-ajouter-phase').length > 0,
    ajouterJalon: parTestid('btn-ajouter-jalon').length > 0,
    modPhase: parAria('Modifier la phase Phase droits') !== null,
    supPhase: parAria('Supprimer la phase Phase droits') !== null,
    modJalon: parAria('Modifier le jalon Jalon droits') !== null,
    supJalon: parAria('Supprimer le jalon Jalon droits') !== null,
  };
}
const TOUS = { ajouterPhase: true, ajouterJalon: true, modPhase: true, supPhase: true, modJalon: true, supJalon: true };
const AUCUN = { ajouterPhase: false, ajouterJalon: false, modPhase: false, supPhase: false, modJalon: false, supJalon: false };

describe('ProjetPlan : droits F24', () => {
  beforeEach(() => {
    sessionStorage.clear();
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          {
            path: 'projets/:id',
            component: ProjetFiche,
            children: [{ path: '', component: ProjetPlan }, { path: 'plan', component: ProjetPlan }],
          },
        ]),
        provideMockServices(),
        { provide: AuthService, useClass: MockEntraIdAuthService },
        { provide: MOCK_LATENCE_MS, useValue: 0 },
      ],
    });
  });
  afterEach(() => {
    TestBed.inject(MatDialog).closeAll();
    vi.restoreAllMocks();
    TestBed.resetTestingModule();
    document.body.innerHTML = '';
    sessionStorage.clear();
    localStorage.clear();
  });

  it('F24-C4 Membre : aucun bouton d\'ajout, de modification ni de suppression de phases et de jalons (les lignes restent visibles)', async () => {
    await ouvrir(BOB, 'Camille Lefèvre');
    expect(boutonsEdition()).toEqual(AUCUN);
    expect(parTestid('phase-ligne')).toHaveLength(1);
    expect(parTestid('jalon-ligne')).toHaveLength(1);
  });

  it('F24-C4 Membre : un clic sur une cellule ou sur un bloc de la grille n\'ouvre aucun dialogue', async () => {
    await ouvrir(BOB, 'Camille Lefèvre');
    const dialogue = espionnerDialogue();
    const cellules = parTestid('cellule');
    const blocs = blocsDuProjet();
    expect(cellules.length).toBeGreaterThan(0);
    expect(blocs.length).toBeGreaterThan(0);
    cellules[0].click();
    blocs[0].click();
    await stable();
    expect(dialogue).not.toHaveBeenCalled();
  });

  it('F24-C4 Membre : même en émettant celluleClic / affectationClic depuis la grille, aucun dialogue ne s\'ouvre', async () => {
    await ouvrir(BOB, 'Camille Lefèvre');
    const grille = harness.fixture.debugElement.query(By.directive(PlanningGrille)).componentInstance as PlanningGrille;
    const dialogue = espionnerDialogue();
    const cellule = parTestid('cellule')[0];
    grille.celluleClic.emit({ personneId: cellule.dataset['personneId']!, date: cellule.dataset['date']! });
    const affectation = (await firstValueFrom(TestBed.inject(AffectationService).list()))[0];
    grille.affectationClic.emit({ affectation, ctrl: false });
    await stable();
    expect(dialogue).not.toHaveBeenCalled();
  });

  it('F24-C3 Cheffe sur SON projet : tous les boutons d\'édition sont présents', async () => {
    await ouvrir(CAMILLE, 'Camille Lefèvre');
    expect(boutonsEdition()).toEqual(TOUS);
  });

  it('F24-C3 Cheffe sur SON projet : un clic sur une cellule et sur un bloc ouvre le dialogue d\'affectation', async () => {
    await ouvrir(CAMILLE, 'Camille Lefèvre');
    const dialogue = espionnerDialogue();
    parTestid('cellule')[0].click();
    await stable();
    expect(dialogue).toHaveBeenCalledTimes(1);
    blocsDuProjet()[0].click();
    await stable();
    expect(dialogue).toHaveBeenCalledTimes(2);
  });

  it('F24-C3 Cheffe sur un projet qui n\'est pas le sien : aucun bouton d\'édition (comme un membre)', async () => {
    await ouvrir(CAMILLE, 'Alice Admin');
    expect(boutonsEdition()).toEqual(AUCUN);
  });

  it('F24-C3 Cheffe sur un projet qui n\'est pas le sien : cellules et blocs de la grille n\'ouvrent aucun dialogue', async () => {
    await ouvrir(CAMILLE, 'Alice Admin');
    const dialogue = espionnerDialogue();
    const grille = harness.fixture.debugElement.query(By.directive(PlanningGrille)).componentInstance as PlanningGrille;
    const cellule = parTestid('cellule')[0];
    cellule.click();
    blocsDuProjet()[0].click();
    grille.celluleClic.emit({ personneId: cellule.dataset['personneId']!, date: cellule.dataset['date']! });
    grille.affectationClic.emit({ affectation: (await firstValueFrom(TestBed.inject(AffectationService).list()))[0], ctrl: false });
    await stable();
    expect(dialogue).not.toHaveBeenCalled();
  });

  it('F24-C3 Cheffe sur un projet sans chef : aucun bouton d\'édition', async () => {
    await ouvrir(CAMILLE, null);
    expect(boutonsEdition()).toEqual(AUCUN);
  });

  it('F24-C1 Admin : tous les boutons d\'édition sont présents sur un projet dont il n\'est pas chef', async () => {
    await ouvrir(ALICE, 'Camille Lefèvre');
    expect(boutonsEdition()).toEqual(TOUS);
  });

  it('F24-C1 Admin : un clic sur une cellule de la grille ouvre le dialogue d\'affectation', async () => {
    await ouvrir(ALICE, 'Camille Lefèvre');
    const dialogue = espionnerDialogue();
    parTestid('cellule')[0].click();
    await stable();
    expect(dialogue).toHaveBeenCalledTimes(1);
  });
});
