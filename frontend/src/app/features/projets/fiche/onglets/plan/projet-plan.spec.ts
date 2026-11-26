import { registerLocaleData } from '@angular/common';
import localeFr from '@angular/common/locales/fr';
import { LOCALE_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { MatDialog, MatDialogRef } from '@angular/material/dialog';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { firstValueFrom, of } from 'rxjs';
import { Id, IsoDate } from '../../../../../core/domain/commun.model';
import { PALETTE_PROJETS } from '../../../../../core/domain/constantes';
import { Personne } from '../../../../../core/domain/personne.model';
import { Affectation } from '../../../../../core/domain/planning.model';
import { Phase, Projet, Tache, TypeBudget } from '../../../../../core/domain/projet.model';
import { MOCK_LATENCE_MS } from '../../../../../core/mock/mock-tokens';
import { provideMockServices } from '../../../../../core/mock/provide-mock-services';
import { AffectationService } from '../../../../../core/services/affectation.service';
import { JalonService } from '../../../../../core/services/jalon.service';
import { PersonneService } from '../../../../../core/services/personne.service';
import { PhaseService } from '../../../../../core/services/phase.service';
import { ProjetService } from '../../../../../core/services/projet.service';
import { TacheService } from '../../../../../core/services/tache.service';
import { formatFr } from '../../../../../core/utils/dates';
import { AffectationFormulaire } from '../../../../planning/affectation/affectation-formulaire';
import { PlanningGrille } from '../../../../planning/grille/planning-grille';
import { ProjetFiche } from '../../projet-fiche';
import { JalonFormulaire } from './jalon-formulaire';
import { PhaseFormulaire } from './phase-formulaire';
import { ProjetPlan } from './projet-plan';

registerLocaleData(localeFr);

// ---------------------------------------------------------------------------------------------------------------------
// FOURNIR LE PROJET À ProjetPlan : route réelle /projets/<id>/plan (RouterTestingHarness) avec le vrai ProjetFiche en parent
// (routes 'projets/:id' -> ProjetFiche, enfants '' et 'plan' -> ProjetPlan). ProjetPlan lit l'id dans le paramètre de route
// `id` du parent (ActivatedRoute.parent), s'abonne à ProjetService.watchAll() et n'a AUCUN input.
//
// SÉLECTEURS IMPOSÉS (data-testid, dans l'hôte de ProjetPlan) :
//  Panneau de gauche : plan-nom-projet (nom du projet), plan-budget (texte de libelleBudgetRestant ; ABSENT si pas de budget),
//    plan-vide (message « Aucune affectation sur ce projet. Cliquez dans la grille pour en créer une. », seulement si le projet
//    n'a aucune affectation, toutes périodes confondues).
//  Navigation de période (mêmes testids et comportement que PlanningPage) : periode, btn-precedent, btn-suivant, btn-aujourdhui,
//    vue-semaine, vue-mois (aria-pressed). Défaut : Semaine contenant aujourd'hui. Logique : grille.logique.ts.
//  Bandeau : plan-bandeau contient plan-phase-barre [data-phase-id] (phases qui chevauchent la période ; le nom de la phase
//    figure dans le texte, title ou aria-label) et plan-jalon-marqueur [data-jalon-id][data-date] (jalons dont la date est dans
//    la période ; le nom figure dans le texte, title ou aria-label).
//  Grille : <app-planning-grille> avec les sélecteurs de planning-grille.spec.ts (ligne-personne, nom-personne, cellule
//    [data-personne-id][data-date], bloc-affectation [data-affectation-id], entete-jour). Lignes = personnesDuPlan(...).
//  Panneau « Phases et jalons » : plan-panneau-phases-jalons (titre « Phases et jalons »),
//    btn-ajouter-phase (texte « Ajouter une phase »), phase-ligne [data-phase-id] (nom + dates JJ/MM/AAAA),
//    boutons aria-label « Modifier la phase <nom> » / « Supprimer la phase <nom> » ;
//    btn-ajouter-jalon (« Ajouter un jalon »), jalon-ligne [data-jalon-id] avec jalon-statut (« À venir », « Atteint »,
//    « Manqué » ou « En retard »), boutons aria-label « Modifier le jalon <nom> » / « Supprimer le jalon <nom> ».
//  Dialogues : MatDialog.open(PhaseFormulaire | JalonFormulaire, { data: { phase|jalon: X | null, projet } }).
//    Suppression d'une phase : confirmation (shared/ui confirmer) ; message « Cette phase est utilisée par N élément(s). Ils seront
//    détachés de la phase. » si N > 0, sinon « Supprimer cette phase ? ». Suppression d'un jalon : « Supprimer ce jalon ? ».
//  F15-C4 (manuelle) : la grille reçoit dans donnees.affectations les affectations de TOUS les projets des personnes affichées, et
//    la page pose l'attribut data-autre-projet="true" sur chaque bloc-affectation d'un autre projet que le projet courant
//    (les blocs du projet courant n'ont pas cet attribut) ; le gris clair est du style, vérifié à la main.
// ---------------------------------------------------------------------------------------------------------------------

const MSG_VIDE = 'Aucune affectation sur ce projet. Cliquez dans la grille pour en créer une.';
const MSG_PHASE_UTILISEE = 'Cette phase est utilisée par 2 élément(s). Ils seront détachés de la phase.';

const norm = (s: string | null | undefined): string => (s ?? '').replace(/\s+/g, ' ').trim();

interface Jeu {
  zoe: Personne; quentin: Personne;
  p: Projet; q: Projet; r: Projet; s: Projet; t: Projet; u: Projet;
  ph1: Phase; ph2: Phase;
  aP1: Affectation; aP2: Affectation; aR: Affectation;
  tP1: Tache;
}

let jeu: Jeu;
let harness: RouterTestingHarness;

async function preparer(): Promise<Jeu> {
  const personnes = TestBed.inject(PersonneService);
  const projets = TestBed.inject(ProjetService);
  const phases = TestBed.inject(PhaseService);
  const jalons = TestBed.inject(JalonService);
  const affs = TestBed.inject(AffectationService);
  const taches = TestBed.inject(TacheService);
  const profilId = (await firstValueFrom(personnes.list()))[0].profilId;

  const personne = (nom: string) =>
    firstValueFrom(personnes.create({
      nom, email: `${nom.length}${nom.charCodeAt(0)}@contoso.test`, profilId, competenceIds: [], equipeId: null, lieuId: null,
      heuresParJour: 7, tauxHoraire: null, type: 'salarie', archive: false,
    }));
  const projet = (nom: string, typeBudget: TypeBudget, budget: number, chef: Id | null) =>
    firstValueFrom(projets.create({
      nom, client: 'Client test', couleur: PALETTE_PROJETS[1], chefDeProjetId: chef, statut: 'confirme',
      dateDebut: '2026-11-02', dateFin: '2026-12-18', typeBudget, budget, facturable: false, description: '',
    }));
  const phase = (projetId: Id, nom: string, debut: IsoDate, fin: IsoDate) =>
    firstValueFrom(phases.create({ projetId, nom, dateDebut: debut, dateFin: fin, couleur: PALETTE_PROJETS[4], budgetHeures: null }));
  const jalon = (projetId: Id, nom: string, date: IsoDate, statut: 'a_venir' | 'atteint' | 'manque') =>
    firstValueFrom(jalons.create({ projetId, nom, date, statut }));
  const aff = (personneId: Id, projetId: Id, debut: IsoDate, fin: IsoDate, h: number, phaseId: Id | null = null) =>
    firstValueFrom(affs.create({
      personneId, projetId, phaseId, tacheId: null, libelle: null, dateDebut: debut, dateFin: fin, heuresParJour: h,
      statut: 'confirmee', note: '',
    }));

  const zoe = await personne('Zoé Testeuse');
  const quentin = await personne('Quentin Testeur');
  const p = await projet('Projet Plan Test', 'heures', 100, null);
  const q = await projet('Projet Vide', 'aucun', 0, quentin.id);
  const r = await projet('Projet Autre', 'aucun', 0, null);
  const s = await projet('Projet Budget Plein', 'heures', 20, null);
  const t = await projet('Projet Budget Dépassé', 'heures', 10, null);
  const u = await projet('Projet Sans Budget', 'aucun', 0, null);

  const ph1 = await phase(p.id, 'Cadrage', '2026-11-02', '2026-11-27');
  const ph2 = await phase(p.id, 'Réalisation', '2026-11-30', '2026-12-18');
  await jalon(p.id, 'Livraison maquettes', '2026-11-25', 'a_venir'); // en retard (aujourd'hui = 26/11)
  await jalon(p.id, 'Recette', '2026-11-27', 'a_venir');
  await jalon(p.id, 'Kick-off', '2026-11-03', 'atteint');
  await jalon(p.id, 'Pré-étude', '2026-11-10', 'manque');
  await jalon(p.id, 'Go live', '2026-12-15', 'a_venir');

  // Zoé : 4 h/j du lundi au vendredi sur P (20 h = 20 % du budget de 100 h), 3 h/j lundi à mercredi sur R (autre projet).
  const aP1 = await aff(zoe.id, p.id, '2026-11-23', '2026-11-27', 4, ph1.id);
  const aP2 = await aff(quentin.id, p.id, '2026-12-07', '2026-12-11', 4);
  const aR = await aff(zoe.id, r.id, '2026-11-23', '2026-11-25', 3);
  await aff(zoe.id, s.id, '2026-11-23', '2026-11-27', 4); // 20 h / 20 h = 100 %
  await aff(zoe.id, t.id, '2026-11-23', '2026-11-27', 4); // 20 h / 10 h = 200 %
  await aff(zoe.id, u.id, '2026-11-23', '2026-11-27', 1);
  const tP1 = await firstValueFrom(taches.create({
    projetId: p.id, phaseId: ph1.id, nom: 'Tâche cadrage', personneId: null, dateDebut: '2026-11-03', dateFin: '2026-11-05',
    heuresEstimees: 5, statut: 'a_faire', predecesseurIds: [],
  }));
  return { zoe, quentin, p, q, r, s, t, u, ph1, ph2, aP1, aP2, aR, tP1 };
}

const racine = (): HTMLElement => harness.routeNativeElement as HTMLElement;
const tous = (testid: string): HTMLElement[] => Array.from(racine().querySelectorAll<HTMLElement>(`[data-testid="${testid}"]`));
const un = (testid: string): HTMLElement | null => tous(testid)[0] ?? null;
const attendre = (cond: () => boolean): Promise<void> => vi.waitFor(() => expect(cond()).toBe(true));
const attendreStable = async (): Promise<void> => {
  for (let i = 0; i < 3; i++) {
    await new Promise<void>((r) => setTimeout(r, 0));
    await harness.fixture.whenStable();
    harness.detectChanges();
  }
};
async function cliquer(testid: string): Promise<void> {
  const el = un(testid);
  expect(el, testid).toBeTruthy();
  el!.click();
  await attendreStable();
}
async function cliquerAria(libelle: string): Promise<void> {
  const el = racine().querySelector<HTMLElement>(`[aria-label="${libelle}"]`);
  expect(el, libelle).toBeTruthy();
  el!.click();
  await attendreStable();
}
const nomsLignes = (): string[] => tous('ligne-personne').map((l) => norm(l.querySelector('[data-testid="nom-personne"]')?.textContent));

async function ouvrir(projet: Projet): Promise<void> {
  harness = await RouterTestingHarness.create();
  await harness.navigateByUrl(`/projets/${projet.id}/plan`);
  await attendre(() => un('plan-nom-projet') !== null);
  await attendreStable();
}

/** Espion MatDialog.open qui n'ouvre rien (pour vérifier le composant et les data). */
function espionnerDialogue() {
  return vi.spyOn(TestBed.inject(MatDialog), 'open').mockReturnValue({ afterClosed: () => of(undefined) } as unknown as MatDialogRef<unknown>);
}

const boutonDialogue = (libelle: string): HTMLButtonElement | undefined =>
  Array.from(document.querySelectorAll<HTMLButtonElement>('mat-dialog-container button')).find((b) => norm(b.textContent) === libelle);
const texteDialogue = (): string => norm(document.querySelector('mat-dialog-container')?.textContent);
async function repondreConfirmation(libelle: 'Confirmer' | 'Annuler'): Promise<void> {
  await vi.waitFor(() => expect(boutonDialogue(libelle)).toBeDefined());
  boutonDialogue(libelle)!.click();
  await vi.waitFor(() => expect(document.querySelector('mat-dialog-container')).toBeNull());
  await attendreStable();
}

describe('ProjetPlan (/projets/:id/plan)', () => {
  beforeEach(async () => {
    localStorage.clear();
    vi.useFakeTimers({ now: new Date(2026, 10, 26), toFake: ['Date'] });
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          {
            path: 'projets/:id',
            component: ProjetFiche,
            children: [
              { path: '', component: ProjetPlan },
              { path: 'plan', component: ProjetPlan },
            ],
          },
        ]),
        provideMockServices(),
        { provide: MOCK_LATENCE_MS, useValue: 0 },
        { provide: LOCALE_ID, useValue: 'fr-FR' },
      ],
    });
    jeu = await preparer();
  });
  afterEach(() => {
    TestBed.inject(MatDialog).closeAll();
    vi.restoreAllMocks();
    TestBed.resetTestingModule();
    document.body.innerHTML = '';
    vi.useRealTimers();
    localStorage.clear();
  });

  // ------------------------------------------------------------------------------------------------ F15-C1
  describe('F15-C1 grille du projet, bandeau, navigation de période', () => {
    it('F15-C1 affiche la grille limitée aux personnes affectées au projet sur la semaine courante (23-29/11/2026)', async () => {
      await ouvrir(jeu.p);
      expect(racine().querySelector('app-planning-grille')).not.toBeNull();
      expect(tous('entete-jour').map((e) => e.dataset['date'])).toEqual([
        '2026-11-23', '2026-11-24', '2026-11-25', '2026-11-26', '2026-11-27', '2026-11-28', '2026-11-29',
      ]);
      expect(nomsLignes()).toEqual(['Zoé Testeuse']);
    });

    it('F15-C1 le bandeau montre les phases et jalons de la période (semaine : Cadrage, Livraison maquettes, Recette)', async () => {
      await ouvrir(jeu.p);
      const barres = tous('plan-phase-barre');
      expect(barres.map((b) => b.dataset['phaseId'])).toEqual([jeu.ph1.id]);
      expect(norm(barres[0].textContent + barres[0].title + barres[0].getAttribute('aria-label'))).toContain('Cadrage');
      const marqueurs = tous('plan-jalon-marqueur');
      expect(marqueurs.map((m) => m.dataset['date']).sort()).toEqual(['2026-11-25', '2026-11-27']);
      const texte = marqueurs.map((m) => norm(m.textContent + m.title + m.getAttribute('aria-label'))).join('|');
      expect(texte).toContain('Livraison maquettes');
      expect(texte).toContain('Recette');
      expect(texte).not.toContain('Kick-off');
    });

    it('F15-C1 vue Mois (novembre) : 30 colonnes, phases Cadrage + Réalisation, jalons du mois uniquement', async () => {
      await ouvrir(jeu.p);
      await cliquer('vue-mois');
      expect(tous('entete-jour')).toHaveLength(30);
      expect(tous('plan-phase-barre').map((b) => b.dataset['phaseId']).sort()).toEqual([jeu.ph1.id, jeu.ph2.id].sort());
      expect(tous('plan-jalon-marqueur')).toHaveLength(4); // Livraison maquettes, Recette, Kick-off, Pré-étude (pas « Go live »)
      expect(un('vue-mois')!.getAttribute('aria-pressed')).toBe('true');
    });

    it('F15-C1 « Suivant » en vue Mois : décembre → seule Quentin (affectation du 07/12), phase Réalisation et jalon Go live', async () => {
      await ouvrir(jeu.p);
      await cliquer('vue-mois');
      await cliquer('btn-suivant');
      expect(tous('entete-jour')).toHaveLength(31);
      expect(nomsLignes()).toEqual(['Quentin Testeur']);
      expect(tous('plan-phase-barre').map((b) => b.dataset['phaseId'])).toEqual([jeu.ph2.id]);
      expect(tous('plan-jalon-marqueur').map((m) => m.dataset['date'])).toEqual(['2026-12-15']);
    });

    it('F15-C1 « Précédent » puis « Aujourd\'hui » : revient à la semaine courante', async () => {
      await ouvrir(jeu.p);
      const initiale = norm(un('periode')!.textContent);
      await cliquer('btn-precedent');
      expect(norm(un('periode')!.textContent)).not.toBe(initiale);
      expect(tous('entete-jour')[0].dataset['date']).toBe('2026-11-16');
      expect(nomsLignes()).toEqual([]);
      await cliquer('btn-aujourdhui');
      expect(norm(un('periode')!.textContent)).toBe(initiale);
      expect(nomsLignes()).toEqual(['Zoé Testeuse']);
    });

    it('F15-C1 limite : une personne n\'ayant que des affectations d\'autres projets n\'apparaît pas', async () => {
      await ouvrir(jeu.p);
      expect(nomsLignes()).not.toContain('Quentin Testeur'); // aucune affectation du tout en semaine du 23/11
    });

    it('F15-C1 erreur : projet inconnu → pas de plan (la fiche affiche « Projet introuvable »)', async () => {
      harness = await RouterTestingHarness.create();
      await harness.navigateByUrl('/projets/inconnu/plan');
      await attendre(() => norm(racine().textContent).includes('Projet introuvable'));
      expect(un('plan-nom-projet')).toBeNull();
    });
  });

  // ------------------------------------------------------------------------------------------------ F15-C2
  describe('F15-C2 panneau de gauche et budget', () => {
    it('F15-C2 affiche le nom du projet et « Budget : 60 % restant » (40 h planifiées sur 100 h : Zoé 20 h + Quentin 20 h)', async () => {
      await ouvrir(jeu.p);
      expect(norm(un('plan-nom-projet')!.textContent)).toBe('Projet Plan Test');
      expect(norm(un('plan-budget')!.textContent)).toBe('Budget : 60 % restant');
    });

    it('F15-C2 limite : budget consommé à 100 % → « Budget : 0 % restant »', async () => {
      await ouvrir(jeu.s);
      expect(norm(un('plan-budget')!.textContent)).toBe('Budget : 0 % restant');
    });

    it('F15-C2 budget dépassé (200 %) → « Budget dépassé de 100 % »', async () => {
      await ouvrir(jeu.t);
      expect(norm(un('plan-budget')!.textContent)).toBe('Budget dépassé de 100 %');
    });

    it('F15-C2 cas limite : projet sans budget → aucune ligne de budget', async () => {
      await ouvrir(jeu.u);
      expect(un('plan-nom-projet')).not.toBeNull();
      expect(un('plan-budget')).toBeNull();
      expect(norm(racine().textContent)).not.toContain('Budget :');
    });

    it('F15-C2 le budget suit les écritures sans recharger (nouvelle affectation confirmée de 7 h x 5 j → 75 % planifiés → 25 % restant)', async () => {
      await ouvrir(jeu.p);
      await firstValueFrom(TestBed.inject(AffectationService).create({
        personneId: jeu.zoe.id, projetId: jeu.p.id, phaseId: null, tacheId: null, libelle: null,
        dateDebut: '2026-11-30', dateFin: '2026-12-04', heuresParJour: 7, statut: 'confirmee', note: '',
      }));
      await attendre(() => norm(un('plan-budget')?.textContent) === 'Budget : 25 % restant');
    });
  });

  // ------------------------------------------------------------------------------------------------ F15-C3
  describe('F15-C3 création et modification d\'affectations depuis la grille', () => {
    it('F15-C3 clic sur une cellule → ouvre AffectationFormulaire avec projetId, personneId et date préremplis', async () => {
      await ouvrir(jeu.p);
      const ouvrirDialogue = espionnerDialogue();
      const cellule = racine().querySelector<HTMLElement>(
        `[data-testid="cellule"][data-personne-id="${jeu.zoe.id}"][data-date="2026-11-24"]`,
      )!;
      cellule.click();
      await attendreStable();
      expect(ouvrirDialogue).toHaveBeenCalledTimes(1);
      const [composant, config] = ouvrirDialogue.mock.calls[0];
      expect(composant).toBe(AffectationFormulaire);
      expect(config?.data).toMatchObject({ affectation: null, projetId: jeu.p.id, personneId: jeu.zoe.id, date: '2026-11-24' });
    });

    it('F15-C3 clic sur un bloc du projet → ouvre AffectationFormulaire en modification (affectation fournie)', async () => {
      await ouvrir(jeu.p);
      const ouvrirDialogue = espionnerDialogue();
      racine().querySelector<HTMLElement>(`[data-testid="bloc-affectation"][data-affectation-id="${jeu.aP1.id}"]`)!.click();
      await attendreStable();
      expect(ouvrirDialogue).toHaveBeenCalledTimes(1);
      const [composant, config] = ouvrirDialogue.mock.calls[0];
      expect(composant).toBe(AffectationFormulaire);
      const data = config?.data as { affectation: Affectation | null };
      expect(data.affectation?.id).toBe(jeu.aP1.id);
    });

    it('F15-C3 la grille est une PlanningGrille dont les outputs sont branchés (celluleClic, affectationClic)', async () => {
      await ouvrir(jeu.p);
      const grille = harness.fixture.debugElement.query(By.directive(PlanningGrille)).componentInstance as PlanningGrille;
      const ouvrirDialogue = espionnerDialogue();
      grille.celluleClic.emit({ personneId: jeu.zoe.id, date: '2026-11-26' });
      grille.affectationClic.emit({ affectation: jeu.aP1, ctrl: false });
      expect(ouvrirDialogue).toHaveBeenCalledTimes(2);
      expect(ouvrirDialogue.mock.calls[0][1]?.data).toMatchObject({ projetId: jeu.p.id, date: '2026-11-26' });
      expect((ouvrirDialogue.mock.calls[1][1]?.data as { affectation: Affectation }).affectation.id).toBe(jeu.aP1.id);
    });
  });

  // ------------------------------------------------------------------------------------------------ F15-C4 (manuelle)
  describe('F15-C4 (manuelle) heures des autres projets transmises à la grille', () => {
    it('F15-C4 la grille reçoit aussi les affectations des autres projets des personnes affichées', async () => {
      await ouvrir(jeu.p);
      const grille = harness.fixture.debugElement.query(By.directive(PlanningGrille)).componentInstance as PlanningGrille;
      const ids = grille.donnees().affectations.map((a) => a.id);
      expect(ids).toContain(jeu.aP1.id);
      expect(ids).toContain(jeu.aR.id);
    });

    it('F15-C4 les blocs d\'un autre projet portent data-autre-projet="true", pas ceux du projet courant', async () => {
      await ouvrir(jeu.p);
      const blocR = racine().querySelector<HTMLElement>(`[data-testid="bloc-affectation"][data-affectation-id="${jeu.aR.id}"]`);
      const blocP = racine().querySelector<HTMLElement>(`[data-testid="bloc-affectation"][data-affectation-id="${jeu.aP1.id}"]`);
      expect(blocR).not.toBeNull();
      expect(blocR!.getAttribute('data-autre-projet')).toBe('true');
      expect(blocP).not.toBeNull();
      expect(blocP!.hasAttribute('data-autre-projet')).toBe(false);
    });
  });

  // ------------------------------------------------------------------------------------------------ cas limite F15
  describe('F15 cas limite : projet sans affectation', () => {
    it('F15-C1 affiche « Aucune affectation sur ce projet. Cliquez dans la grille pour en créer une. » et une ligne pour le chef de projet', async () => {
      await ouvrir(jeu.q);
      expect(norm(un('plan-vide')!.textContent)).toBe(MSG_VIDE);
      expect(nomsLignes()).toEqual(['Quentin Testeur']);
    });

    it('F15-C1 projet sans affectation ni chef de projet : message affiché, aucune ligne', async () => {
      const sansChef = await firstValueFrom(TestBed.inject(ProjetService).create({
        nom: 'Projet orphelin', client: 'C', couleur: PALETTE_PROJETS[0], chefDeProjetId: null, statut: 'confirme',
        dateDebut: '2026-11-02', dateFin: '2026-12-18', typeBudget: 'aucun', budget: 0, facturable: false, description: '',
      }));
      await ouvrir(sansChef);
      expect(norm(un('plan-vide')!.textContent)).toBe(MSG_VIDE);
      expect(tous('ligne-personne')).toHaveLength(0);
    });

    it('F15-C1 le message n\'apparaît pas quand le projet a des affectations', async () => {
      await ouvrir(jeu.p);
      expect(un('plan-vide')).toBeNull();
    });

    it('F15-C3 dans le projet vide, un clic sur la cellule du chef de projet ouvre le dialogue avec le projet prérempli', async () => {
      await ouvrir(jeu.q);
      const ouvrirDialogue = espionnerDialogue();
      racine().querySelector<HTMLElement>(`[data-testid="cellule"][data-personne-id="${jeu.quentin.id}"][data-date="2026-11-24"]`)!.click();
      await attendreStable();
      expect(ouvrirDialogue.mock.calls[0][1]?.data).toMatchObject({ projetId: jeu.q.id, personneId: jeu.quentin.id, date: '2026-11-24' });
    });
  });

  // ------------------------------------------------------------------------------------------------ F13 panneau
  describe('F13 panneau « Phases et jalons »', () => {
    it('F13-C1 liste les phases du projet (nom et dates) avec « Ajouter une phase »', async () => {
      await ouvrir(jeu.p);
      const panneau = un('plan-panneau-phases-jalons')!;
      expect(norm(panneau.textContent)).toContain('Phases et jalons');
      expect(norm(un('btn-ajouter-phase')!.textContent)).toContain('Ajouter une phase');
      const lignes = tous('phase-ligne');
      expect(lignes.map((l) => l.dataset['phaseId']).sort()).toEqual([jeu.ph1.id, jeu.ph2.id].sort());
      const cadrage = lignes.find((l) => l.dataset['phaseId'] === jeu.ph1.id)!;
      expect(norm(cadrage.textContent)).toContain('Cadrage');
      expect(norm(cadrage.textContent)).toContain(formatFr('2026-11-02'));
      expect(norm(cadrage.textContent)).toContain(formatFr('2026-11-27'));
    });

    it('F13-C1 « Ajouter une phase » ouvre PhaseFormulaire en création avec le projet', async () => {
      await ouvrir(jeu.p);
      const ouvrirDialogue = espionnerDialogue();
      await cliquer('btn-ajouter-phase');
      expect(ouvrirDialogue).toHaveBeenCalledTimes(1);
      expect(ouvrirDialogue.mock.calls[0][0]).toBe(PhaseFormulaire);
      const data = ouvrirDialogue.mock.calls[0][1]?.data as { phase: Phase | null; projet: Projet };
      expect(data.phase).toBeNull();
      expect(data.projet.id).toBe(jeu.p.id);
    });

    it('F13-C1 « Modifier la phase Cadrage » ouvre PhaseFormulaire avec cette phase', async () => {
      await ouvrir(jeu.p);
      const ouvrirDialogue = espionnerDialogue();
      await cliquerAria('Modifier la phase Cadrage');
      expect(ouvrirDialogue.mock.calls[0][0]).toBe(PhaseFormulaire);
      expect((ouvrirDialogue.mock.calls[0][1]?.data as { phase: Phase }).phase.id).toBe(jeu.ph1.id);
    });

    it('F13-C1 la liste et le bandeau se mettent à jour après création d\'une phase (sans recharger)', async () => {
      await ouvrir(jeu.p);
      await firstValueFrom(TestBed.inject(PhaseService).create({
        projetId: jeu.p.id, nom: 'Recette utilisateur', dateDebut: '2026-11-23', dateFin: '2026-11-25', couleur: PALETTE_PROJETS[0], budgetHeures: null,
      }));
      await attendre(() => tous('phase-ligne').length === 3);
      await attendre(() => tous('plan-phase-barre').length === 2);
    });

    it('F13-C1 supprimer une phase inutilisée : confirmation « Supprimer cette phase ? » puis la phase disparaît', async () => {
      await ouvrir(jeu.p);
      await cliquerAria('Supprimer la phase Réalisation');
      await vi.waitFor(() => expect(texteDialogue()).toContain('Supprimer cette phase ?'));
      await repondreConfirmation('Confirmer');
      await attendre(() => tous('phase-ligne').length === 1);
      const restantes = (await firstValueFrom(TestBed.inject(PhaseService).list())).filter((x) => x.projetId === jeu.p.id);
      expect(restantes.map((x) => x.id)).toEqual([jeu.ph1.id]);
    });

    it('F13-C4 supprimer une phase utilisée (1 affectation + 1 tâche) : message de confirmation avec N = 2', async () => {
      await ouvrir(jeu.p);
      await cliquerAria('Supprimer la phase Cadrage');
      await vi.waitFor(() => expect(texteDialogue()).toContain(MSG_PHASE_UTILISEE));
      await repondreConfirmation('Annuler');
    });

    it('F13-C4 après confirmation : la phase est supprimée et l\'affectation et la tâche ont phaseId null', async () => {
      await ouvrir(jeu.p);
      await cliquerAria('Supprimer la phase Cadrage');
      await vi.waitFor(() => expect(texteDialogue()).toContain(MSG_PHASE_UTILISEE));
      await repondreConfirmation('Confirmer');
      await attendre(() => tous('phase-ligne').length === 1);
      const phases = await firstValueFrom(TestBed.inject(PhaseService).list());
      expect(phases.some((x) => x.id === jeu.ph1.id)).toBe(false);
      const aff = (await firstValueFrom(TestBed.inject(AffectationService).list())).find((a) => a.id === jeu.aP1.id)!;
      expect(aff.phaseId).toBeNull();
      expect(aff.projetId).toBe(jeu.p.id); // l'affectation elle-même est conservée
      const tache = (await firstValueFrom(TestBed.inject(TacheService).list())).find((x) => x.id === jeu.tP1.id)!;
      expect(tache.phaseId).toBeNull();
    });

    it('F13-C4 erreur/annulation : « Annuler » conserve la phase et ses rattachements', async () => {
      await ouvrir(jeu.p);
      await cliquerAria('Supprimer la phase Cadrage');
      await vi.waitFor(() => expect(texteDialogue()).toContain(MSG_PHASE_UTILISEE));
      await repondreConfirmation('Annuler');
      expect(tous('phase-ligne')).toHaveLength(2);
      const aff = (await firstValueFrom(TestBed.inject(AffectationService).list())).find((a) => a.id === jeu.aP1.id)!;
      expect(aff.phaseId).toBe(jeu.ph1.id);
      const tache = (await firstValueFrom(TestBed.inject(TacheService).list())).find((x) => x.id === jeu.tP1.id)!;
      expect(tache.phaseId).toBe(jeu.ph1.id);
    });

    it('F13-C3 liste les jalons avec leur statut : « En retard » (à venir daté du passé), « À venir », « Atteint », « Manqué »', async () => {
      await ouvrir(jeu.p);
      expect(norm(un('btn-ajouter-jalon')!.textContent)).toContain('Ajouter un jalon');
      const lignes = tous('jalon-ligne');
      expect(lignes).toHaveLength(5);
      const statut = (nom: string): string => {
        const l = lignes.find((x) => norm(x.textContent).includes(nom))!;
        expect(l, nom).toBeTruthy();
        return norm(l.querySelector('[data-testid="jalon-statut"]')?.textContent);
      };
      expect(statut('Livraison maquettes')).toBe('En retard'); // 25/11 < 26/11
      expect(statut('Recette')).toBe('À venir'); // 27/11
      expect(statut('Kick-off')).toBe('Atteint');
      expect(statut('Pré-étude')).toBe('Manqué');
      expect(statut('Go live')).toBe('À venir');
    });

    it('F13-C3 limite : un jalon « À venir » daté d\'aujourd\'hui n\'est pas « En retard »', async () => {
      await ouvrir(jeu.p);
      await firstValueFrom(TestBed.inject(JalonService).create({ projetId: jeu.p.id, nom: 'Aujourd\'hui même', date: '2026-11-26', statut: 'a_venir' }));
      await attendre(() => tous('jalon-ligne').length === 6);
      const l = tous('jalon-ligne').find((x) => norm(x.textContent).includes('Aujourd\'hui même'))!;
      expect(norm(l.querySelector('[data-testid="jalon-statut"]')!.textContent)).toBe('À venir');
    });

    it('F13-C3 « Ajouter un jalon » et « Modifier le jalon Recette » ouvrent JalonFormulaire (création / modification)', async () => {
      await ouvrir(jeu.p);
      const ouvrirDialogue = espionnerDialogue();
      await cliquer('btn-ajouter-jalon');
      await cliquerAria('Modifier le jalon Recette');
      expect(ouvrirDialogue).toHaveBeenCalledTimes(2);
      expect(ouvrirDialogue.mock.calls[0][0]).toBe(JalonFormulaire);
      const creation = ouvrirDialogue.mock.calls[0][1]?.data as { jalon: unknown; projet: Projet };
      expect(creation.jalon).toBeNull();
      expect(creation.projet.id).toBe(jeu.p.id);
      const modif = ouvrirDialogue.mock.calls[1][1]?.data as { jalon: { nom: string } };
      expect(modif.jalon.nom).toBe('Recette');
    });

    it('F13-C3 supprimer un jalon : confirmation « Supprimer ce jalon ? » puis il disparaît ; annuler le conserve', async () => {
      await ouvrir(jeu.p);
      await cliquerAria('Supprimer le jalon Recette');
      await vi.waitFor(() => expect(texteDialogue()).toContain('Supprimer ce jalon ?'));
      await repondreConfirmation('Annuler');
      expect(tous('jalon-ligne')).toHaveLength(5);
      await cliquerAria('Supprimer le jalon Recette');
      await vi.waitFor(() => expect(texteDialogue()).toContain('Supprimer ce jalon ?'));
      await repondreConfirmation('Confirmer');
      await attendre(() => tous('jalon-ligne').length === 4);
      const restants = (await firstValueFrom(TestBed.inject(JalonService).list())).filter((j) => j.projetId === jeu.p.id);
      expect(restants.some((j) => j.nom === 'Recette')).toBe(false);
    });

    it('F13-C3 le bandeau suit les changements de jalon (passage à « Atteint » sans recharger)', async () => {
      await ouvrir(jeu.p);
      const maquettes = (await firstValueFrom(TestBed.inject(JalonService).list())).find((j) => j.nom === 'Livraison maquettes')!;
      await firstValueFrom(TestBed.inject(JalonService).update({ ...maquettes, statut: 'atteint' }));
      await attendre(() => {
        const l = tous('jalon-ligne').find((x) => norm(x.textContent).includes('Livraison maquettes'));
        return norm(l?.querySelector('[data-testid="jalon-statut"]')?.textContent) === 'Atteint';
      });
    });
  });
});
