import { TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { firstValueFrom } from 'rxjs';
import { Id } from '../../../../../core/domain/commun.model';
import { Personne } from '../../../../../core/domain/personne.model';
import { Affectation } from '../../../../../core/domain/planning.model';
import { Baseline, Phase, Projet, Tache } from '../../../../../core/domain/projet.model';
import { MOCK_LATENCE_MS } from '../../../../../core/mock/mock-tokens';
import { provideMockServices } from '../../../../../core/mock/provide-mock-services';
import { AffectationService } from '../../../../../core/services/affectation.service';
import { BaselineService } from '../../../../../core/services/baseline.service';
import { PersonneService } from '../../../../../core/services/personne.service';
import { PhaseService } from '../../../../../core/services/phase.service';
import { ProjetService } from '../../../../../core/services/projet.service';
import { TacheService } from '../../../../../core/services/tache.service';
import { formatFr } from '../../../../../core/utils/dates';
import { ProjetFiche } from '../../projet-fiche';
import { ProjetBaseline } from './projet-baseline';

/*
 * Fourniture de l'id du projet (choix unique) : RouterTestingHarness sur `/projets/<id>/baseline` avec une route
 * parente `projets/:id` (la vraie ProjetFiche) et l'enfant `baseline` -> ProjetBaseline. L'id est lu sur la route PARENTE.
 */
const norm = (s: string | null | undefined): string => (s ?? '').replace(/[\s\u00a0\u202f]+/g, ' ').trim();
const pause = (ms = 0): Promise<void> => new Promise((r) => setTimeout(r, ms));
const texteDoc = (): string => norm(document.body.textContent);
const bouton = (libelle: string): HTMLButtonElement | undefined =>
  Array.from(document.querySelectorAll('button')).find((b) => norm(b.getAttribute('aria-label') ?? b.textContent) === libelle);
const dialogueOuvert = (): boolean => document.querySelector('mat-dialog-container, .mat-mdc-dialog-container') !== null;

const MSG_VIDE = 'Aucune baseline. Figez-en une pour suivre les écarts.';

interface Monde { projet: Projet; autreProjet: Projet; ph1: Phase; ph2: Phase; t1: Tache; t2: Tache; t3: Tache; x: Personne }

const affDe = (personneId: Id, projetId: Id, extra: Partial<Omit<Affectation, 'id'>>): Omit<Affectation, 'id'> => ({
  personneId, projetId, phaseId: null, tacheId: null, libelle: null, dateDebut: '2026-11-30', dateFin: '2026-12-04',
  heuresParJour: 4, statut: 'confirmee', note: '', ...extra,
});

/**
 * Projet P : phases Conception (30/11-04/12, 20 h) et Réalisation (07/12-11/12, 40 h) ; tâches Cadrage (20 h, fin 04/12),
 * Développement (40 h, fin 11/12) et Livraison (14-18/12, 0 h, créée après la baseline). Projet : 60 h.
 */
async function creerMonde(): Promise<Monde> {
  const projets = TestBed.inject(ProjetService);
  const modele: Omit<Projet, 'id'> = {
    nom: 'Projet baseline', client: 'Client', couleur: '#2563eb', chefDeProjetId: null, statut: 'confirme',
    dateDebut: '2026-11-02', dateFin: '2027-01-29', typeBudget: 'aucun', budget: 0, facturable: true, description: '',
  };
  const projet = await firstValueFrom(projets.create(modele));
  const autreProjet = await firstValueFrom(projets.create({ ...modele, nom: 'Projet voisin baseline' }));
  const personnes = TestBed.inject(PersonneService);
  const x = await firstValueFrom(
    personnes.create({
      nom: 'Zoé Testeuse', email: 'zoe.testeuse@example.test', profilId: (await firstValueFrom(personnes.list()))[0].profilId,
      competenceIds: [], equipeId: null, lieuId: null, heuresParJour: 7, tauxHoraire: null, type: 'salarie', archive: false,
    }),
  );
  const phases = TestBed.inject(PhaseService);
  const ph = (nom: string, dateDebut: string, dateFin: string): Omit<Phase, 'id'> => ({ projetId: projet.id, nom, dateDebut, dateFin, couleur: '#16a34a', budgetHeures: null });
  const ph1 = await firstValueFrom(phases.create(ph('Conception', '2026-11-30', '2026-12-04')));
  const ph2 = await firstValueFrom(phases.create(ph('Réalisation', '2026-12-07', '2026-12-11')));
  const taches = TestBed.inject(TacheService);
  const tc = (nom: string, phaseId: Id | null, dateDebut: string, dateFin: string): Omit<Tache, 'id'> => ({
    projetId: projet.id, phaseId, nom, personneId: null, dateDebut, dateFin, heuresEstimees: 8, statut: 'a_faire', predecesseurIds: [],
  });
  const t1 = await firstValueFrom(taches.create(tc('Cadrage', ph1.id, '2026-11-30', '2026-12-04')));
  const t2 = await firstValueFrom(taches.create(tc('Développement', ph2.id, '2026-12-07', '2026-12-11')));
  const t3 = await firstValueFrom(taches.create(tc('Livraison', null, '2026-12-14', '2026-12-18')));
  const aff = TestBed.inject(AffectationService);
  await firstValueFrom(aff.create(affDe(x.id, projet.id, { phaseId: ph1.id, tacheId: t1.id }))); // 5 j × 4 h = 20 h
  await firstValueFrom(aff.create(affDe(x.id, projet.id, { phaseId: ph2.id, tacheId: t2.id, dateDebut: '2026-12-07', dateFin: '2026-12-11', heuresParJour: 8 }))); // 40 h
  await firstValueFrom(aff.create(affDe(x.id, projet.id, { phaseId: ph1.id, statut: 'provisoire', heuresParJour: 10 }))); // ignorée
  return { projet, autreProjet, ph1, ph2, t1, t2, t3, x };
}

/** Baseline de référence : Cadrage en retard de 7 j, Développement +10 h (> 10 %), Conception inchangée, tâche supprimée. */
function baselineDe(m: Monde, dateCreation = '2026-11-10'): Omit<Baseline, 'id'> {
  return {
    projetId: m.projet.id, dateCreation,
    projet: { dateDebut: '2026-11-02', dateFin: '2027-01-29', heures: 60 },
    phases: [
      { phaseId: m.ph1.id, nom: 'Conception', dateDebut: '2026-11-30', dateFin: '2026-12-04', heures: 20 },
      { phaseId: m.ph2.id, nom: 'Réalisation', dateDebut: '2026-12-07', dateFin: '2026-12-11', heures: 38 }, // +2 h = 5,3 % : pas d'alerte
    ],
    taches: [
      { tacheId: m.t1.id, nom: 'Cadrage', dateDebut: '2026-11-23', dateFin: '2026-11-27', heures: 20 }, // fin actuelle 04/12 : +7 j
      { tacheId: m.t2.id, nom: 'Développement', dateDebut: '2026-12-07', dateFin: '2026-12-11', heures: 30 }, // 40 h : +10 h = +33 %
      { tacheId: 'tache-disparue', nom: 'Tâche disparue', dateDebut: '2026-12-01', dateFin: '2026-12-03', heures: 12 },
    ],
  };
}

async function ouvrir(projetId: Id): Promise<HTMLElement> {
  const harness = await RouterTestingHarness.create();
  await harness.navigateByUrl(`/projets/${projetId}/baseline`);
  return harness.routeNativeElement as HTMLElement;
}

const baselinesDe = async (projetId: Id): Promise<Baseline[]> =>
  (await firstValueFrom(TestBed.inject(BaselineService).list())).filter((b) => b.projetId === projetId);
/** Lignes du tableau : une `tr[data-type]` par phase ou tâche. */
const lignes = (el: HTMLElement): HTMLElement[] => Array.from(el.querySelectorAll<HTMLElement>('tr[data-type]'));
const ligneNom = (el: HTMLElement, nom: string): HTMLElement =>
  lignes(el).find((l) => norm(l.querySelector('[data-col="nom"]')?.textContent).includes(nom))!;
const cellule = (l: HTMLElement, col: string): string => norm(l.querySelector(`[data-col="${col}"]`)?.textContent);

describe('ProjetBaseline (/projets/:id/baseline)', () => {
  let monde: Monde;

  beforeEach(async () => {
    localStorage.clear();
    vi.useFakeTimers({ now: new Date(2026, 10, 26), toFake: ['Date'] });
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: 'projets/:id', component: ProjetFiche, children: [{ path: 'baseline', component: ProjetBaseline }] }]),
        provideMockServices(),
        { provide: MOCK_LATENCE_MS, useValue: 0 },
      ],
    });
    monde = await creerMonde();
  });
  afterEach(() => {
    TestBed.inject(MatDialog).closeAll();
    TestBed.resetTestingModule();
    document.body.innerHTML = '';
    vi.useRealTimers();
    localStorage.clear();
  });

  it('F16-C4 sans baseline : « Aucune baseline. Figez-en une pour suivre les écarts. » et pas de tableau', async () => {
    const el = await ouvrir(monde.projet.id);
    await vi.waitFor(() => expect(norm(el.textContent)).toContain(MSG_VIDE));
    expect(lignes(el)).toHaveLength(0);
    expect(bouton('Figer la baseline'), 'bouton « Figer la baseline »').toBeDefined();
  });

  it('F16-C4 limite : la baseline d\'un autre projet ne compte pas (le message reste affiché)', async () => {
    await firstValueFrom(TestBed.inject(BaselineService).create({ ...baselineDe(monde), projetId: monde.autreProjet.id, taches: [], phases: [] }));
    const el = await ouvrir(monde.projet.id);
    await vi.waitFor(() => expect(norm(el.textContent)).toContain(MSG_VIDE));
  });

  it('F16-C1 « Figer la baseline » enregistre, à la date du jour, dates et heures du projet, des phases et des tâches', async () => {
    const el = await ouvrir(monde.projet.id);
    await vi.waitFor(() => expect(bouton('Figer la baseline')).toBeDefined());
    bouton('Figer la baseline')!.click();
    await vi.waitFor(async () => expect(await baselinesDe(monde.projet.id)).toHaveLength(1));
    const b = (await baselinesDe(monde.projet.id))[0];
    expect(b.dateCreation).toBe('2026-11-26');
    expect(b.projet).toEqual({ dateDebut: '2026-11-02', dateFin: '2027-01-29', heures: 60 });
    expect(b.phases.map((p) => [p.phaseId, p.nom, p.dateDebut, p.dateFin, p.heures]).sort()).toEqual([
      [monde.ph1.id, 'Conception', '2026-11-30', '2026-12-04', 20],
      [monde.ph2.id, 'Réalisation', '2026-12-07', '2026-12-11', 40],
    ].sort());
    expect(b.taches.map((t) => [t.tacheId, t.nom, t.dateDebut, t.dateFin, t.heures]).sort()).toEqual([
      [monde.t1.id, 'Cadrage', '2026-11-30', '2026-12-04', 20],
      [monde.t2.id, 'Développement', '2026-12-07', '2026-12-11', 40],
      [monde.t3.id, 'Livraison', '2026-12-14', '2026-12-18', 0],
    ].sort());
    // sans baseline préexistante : aucune confirmation demandée, et le tableau remplace le message vide
    expect(dialogueOuvert()).toBe(false);
    await vi.waitFor(() => expect(norm(el.textContent)).not.toContain(MSG_VIDE));
  });

  it('F16-C1 en figer une nouvelle demande « Remplacer la baseline du <date> ? » puis remplace (une seule baseline active)', async () => {
    await firstValueFrom(TestBed.inject(BaselineService).create(baselineDe(monde, '2026-11-10')));
    const autre = await firstValueFrom(TestBed.inject(BaselineService).create({ ...baselineDe(monde, '2026-11-12'), projetId: monde.autreProjet.id, taches: [], phases: [] }));
    const el = await ouvrir(monde.projet.id);
    await vi.waitFor(() => expect(bouton('Figer la baseline')).toBeDefined());
    bouton('Figer la baseline')!.click();
    await vi.waitFor(() => expect(texteDoc()).toContain(`Remplacer la baseline du ${formatFr('2026-11-10')} ?`));
    expect((await baselinesDe(monde.projet.id))[0].dateCreation, 'rien n\'est remplacé avant confirmation').toBe('2026-11-10');

    bouton('Confirmer')!.click();
    await vi.waitFor(async () => expect((await baselinesDe(monde.projet.id)).map((b) => b.dateCreation)).toEqual(['2026-11-26']));
    expect((await baselinesDe(monde.projet.id))[0].projet.heures).toBe(60);
    // la baseline de l'autre projet est intacte
    expect(await baselinesDe(monde.autreProjet.id)).toEqual([autre]);
    await vi.waitFor(() => expect(lignes(el).length).toBeGreaterThan(0));
  });

  it('F16-C1 limite : annuler le remplacement conserve l\'ancienne baseline', async () => {
    await firstValueFrom(TestBed.inject(BaselineService).create(baselineDe(monde, '2026-11-10')));
    await ouvrir(monde.projet.id);
    await vi.waitFor(() => expect(bouton('Figer la baseline')).toBeDefined());
    bouton('Figer la baseline')!.click();
    await vi.waitFor(() => expect(bouton('Annuler')).toBeDefined());
    bouton('Annuler')!.click();
    await vi.waitFor(() => expect(dialogueOuvert()).toBe(false));
    await pause(30);
    expect((await baselinesDe(monde.projet.id)).map((b) => b.dateCreation)).toEqual(['2026-11-10']);
  });

  it('F16-C2 le tableau affiche heures baseline, heures planifiées, écarts en h et en %, fins baseline et actuelle, écart en jours', async () => {
    await firstValueFrom(TestBed.inject(BaselineService).create(baselineDe(monde)));
    const el = await ouvrir(monde.projet.id);
    await vi.waitFor(() => expect(ligneNom(el, 'Développement')).toBeDefined());
    const dev = ligneNom(el, 'Développement');
    expect(dev.dataset['type']).toBe('tache');
    expect(cellule(dev, 'heures-baseline')).toContain('30');
    expect(cellule(dev, 'heures-planifiees')).toContain('40');
    expect(cellule(dev, 'ecart-heures')).toContain('10');
    expect(cellule(dev, 'ecart-pourcent')).toContain('33');
    expect(cellule(dev, 'ecart-pourcent')).toContain('%');
    expect(cellule(dev, 'fin-baseline')).toContain(formatFr('2026-12-11'));
    expect(cellule(dev, 'fin-actuelle')).toContain(formatFr('2026-12-11'));
    expect(cellule(dev, 'ecart-jours')).toContain('0');

    const cadrage = ligneNom(el, 'Cadrage');
    expect(cellule(cadrage, 'fin-baseline')).toContain(formatFr('2026-11-27'));
    expect(cellule(cadrage, 'fin-actuelle')).toContain(formatFr('2026-12-04'));
    expect(cellule(cadrage, 'ecart-jours')).toContain('7');
  });

  it('F16-C2 une ligne par phase (data-type="phase") et par tâche (data-type="tache")', async () => {
    await firstValueFrom(TestBed.inject(BaselineService).create(baselineDe(monde)));
    const el = await ouvrir(monde.projet.id);
    await vi.waitFor(() => expect(lignes(el).length).toBeGreaterThan(0));
    expect(lignes(el).filter((l) => l.dataset['type'] === 'phase').map((l) => cellule(l, 'nom')).sort()).toEqual(['Conception', 'Réalisation']);
    expect(lignes(el).filter((l) => l.dataset['type'] === 'tache').map((l) => cellule(l, 'nom'))).toEqual(
      expect.arrayContaining(['Cadrage', 'Développement', 'Livraison']),
    );
  });

  it('F16-C3 écart d\'heures > 10 % → ligne marquée data-alerte="true" (Développement : +33 %)', async () => {
    await firstValueFrom(TestBed.inject(BaselineService).create(baselineDe(monde)));
    const el = await ouvrir(monde.projet.id);
    await vi.waitFor(() => expect(ligneNom(el, 'Développement')).toBeDefined());
    expect(ligneNom(el, 'Développement').dataset['alerte']).toBe('true');
  });

  it('F16-C3 retard de date > 0 jour sans écart d\'heures → ligne en alerte (Cadrage : +7 jours, 20 h = 20 h)', async () => {
    await firstValueFrom(TestBed.inject(BaselineService).create(baselineDe(monde)));
    const el = await ouvrir(monde.projet.id);
    await vi.waitFor(() => expect(ligneNom(el, 'Cadrage')).toBeDefined());
    expect(ligneNom(el, 'Cadrage').dataset['alerte']).toBe('true');
  });

  it('F16-C3 limite : écart ≤ 10 % et aucun retard → pas d\'alerte (phase Réalisation : +5 %, phase Conception : 0)', async () => {
    await firstValueFrom(TestBed.inject(BaselineService).create(baselineDe(monde)));
    const el = await ouvrir(monde.projet.id);
    await vi.waitFor(() => expect(ligneNom(el, 'Réalisation')).toBeDefined());
    expect(ligneNom(el, 'Réalisation').dataset['alerte']).not.toBe('true');
    expect(ligneNom(el, 'Conception').dataset['alerte']).not.toBe('true');
  });

  it('F16 cas limite : élément créé après la baseline → colonnes baseline « — » et marqué « Ajouté »', async () => {
    await firstValueFrom(TestBed.inject(BaselineService).create(baselineDe(monde)));
    const el = await ouvrir(monde.projet.id);
    await vi.waitFor(() => expect(ligneNom(el, 'Livraison')).toBeDefined());
    const l = ligneNom(el, 'Livraison');
    expect(norm(l.textContent)).toContain('Ajouté');
    expect(l.dataset['etat']).toBe('ajoute');
    expect(cellule(l, 'heures-baseline')).toBe('—');
    expect(cellule(l, 'fin-baseline')).toBe('—');
    expect(cellule(l, 'fin-actuelle')).toContain(formatFr('2026-12-18'));
  });

  it('F16 cas limite : élément supprimé depuis la baseline → ligne « Supprimé » avec son nom d\'origine', async () => {
    await firstValueFrom(TestBed.inject(BaselineService).create(baselineDe(monde)));
    const el = await ouvrir(monde.projet.id);
    await vi.waitFor(() => expect(ligneNom(el, 'Tâche disparue')).toBeDefined());
    const l = ligneNom(el, 'Tâche disparue');
    expect(norm(l.textContent)).toContain('Supprimé');
    expect(l.dataset['etat']).toBe('supprime');
    expect(cellule(l, 'heures-baseline')).toContain('12');
    expect(cellule(l, 'heures-planifiees')).toBe('—');
    expect(cellule(l, 'fin-actuelle')).toBe('—');
  });

  it('F16-C2 jeu de démo : la baseline du jeu de démo s\'affiche (pas de message vide) avec au moins une ligne en alerte', async () => {
    localStorage.clear();
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: 'projets/:id', component: ProjetFiche, children: [{ path: 'baseline', component: ProjetBaseline }] }]),
        provideMockServices(),
        { provide: MOCK_LATENCE_MS, useValue: 0 },
      ],
    });
    const demo = (await firstValueFrom(TestBed.inject(BaselineService).list()))[0];
    const el = await ouvrir(demo.projetId);
    await vi.waitFor(() => expect(lignes(el).length).toBeGreaterThan(0));
    expect(norm(el.textContent)).not.toContain(MSG_VIDE);
    expect(lignes(el).some((l) => l.dataset['alerte'] === 'true')).toBe(true);
  });
});
