import { TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { firstValueFrom } from 'rxjs';
import { Id } from '../../../../../core/domain/commun.model';
import { Personne } from '../../../../../core/domain/personne.model';
import { Affectation } from '../../../../../core/domain/planning.model';
import { Phase, Projet, Tache } from '../../../../../core/domain/projet.model';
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
import { ProjetTaches } from './projet-taches';

/*
 * Fourniture de l'id du projet (choix unique) : RouterTestingHarness sur `/projets/<id>/taches` avec une route
 * parente `projets/:id` (la vraie ProjetFiche) et l'enfant `taches` -> ProjetTaches, comme dans app.routes.ts.
 * ProjetTaches lit donc l'id depuis la route PARENTE (`:id`), jamais depuis un input.
 */
const norm = (s: string | null | undefined): string => (s ?? '').replace(/[\s\u00a0\u202f]+/g, ' ').trim();
const pause = (ms = 0): Promise<void> => new Promise((r) => setTimeout(r, ms));
const bouton = (libelle: string): HTMLButtonElement | undefined =>
  Array.from(document.querySelectorAll('button')).find((b) => norm(b.getAttribute('aria-label') ?? b.textContent) === libelle);
const dialogueOuvert = (): boolean => document.querySelector('mat-dialog-container, .mat-mdc-dialog-container') !== null;

interface Monde {
  projet: Projet; conception: Phase; alice: Personne;
  t1: Tache; t2: Tache; t3: Tache; t4: Tache; autre: Tache;
}

const tacheDe = (projetId: Id, nom: string, extra: Partial<Omit<Tache, 'id'>> = {}): Omit<Tache, 'id'> => ({
  projetId, phaseId: null, nom, personneId: null, dateDebut: '2026-12-01', dateFin: '2026-12-04',
  heuresEstimees: 8, statut: 'a_faire', predecesseurIds: [], ...extra,
});
const affDe = (personneId: Id, projetId: Id, extra: Partial<Omit<Affectation, 'id'>>): Omit<Affectation, 'id'> => ({
  personneId, projetId, phaseId: null, tacheId: null, libelle: null, dateDebut: '2026-12-01', dateFin: '2026-12-04',
  heuresParJour: 5, statut: 'confirmee', note: '', ...extra,
});

async function creerMonde(): Promise<Monde> {
  const projets = TestBed.inject(ProjetService);
  const modele: Omit<Projet, 'id'> = {
    nom: 'Projet onglet tâches', client: 'Client', couleur: '#2563eb', chefDeProjetId: null, statut: 'confirme',
    dateDebut: '2026-11-02', dateFin: '2027-01-29', typeBudget: 'aucun', budget: 0, facturable: true, description: '',
  };
  const projet = await firstValueFrom(projets.create(modele));
  const autreProjet = await firstValueFrom(projets.create({ ...modele, nom: 'Projet voisin' }));
  const conception = await firstValueFrom(
    TestBed.inject(PhaseService).create({ projetId: projet.id, nom: 'Conception', dateDebut: '2026-11-30', dateFin: '2026-12-31', couleur: '#16a34a', budgetHeures: null }),
  );
  const alice = await firstValueFrom(
    TestBed.inject(PersonneService).create({
      nom: 'Zoé Testeuse', email: 'zoe.testeuse@example.test', profilId: (await firstValueFrom(TestBed.inject(PersonneService).list()))[0].profilId,
      competenceIds: [], equipeId: null, lieuId: null, heuresParJour: 7, tauxHoraire: null, type: 'salarie', archive: false,
    }),
  );
  const taches = TestBed.inject(TacheService);
  // Créées dans le désordre pour vérifier le tri par date de début.
  const t3 = await firstValueFrom(taches.create(tacheDe(projet.id, 'Livraison', { dateDebut: '2026-12-14', dateFin: '2026-12-18', heuresEstimees: 16, statut: 'terminee' })));
  const t1 = await firstValueFrom(
    taches.create(tacheDe(projet.id, 'Cadrage', { phaseId: conception.id, personneId: alice.id, dateDebut: '2026-12-01', dateFin: '2026-12-04', heuresEstimees: 24, statut: 'en_cours' })),
  );
  const t2 = await firstValueFrom(
    taches.create(tacheDe(projet.id, 'Développement', { dateDebut: '2026-12-07', dateFin: '2026-12-11', heuresEstimees: 40, predecesseurIds: [t1.id] })),
  );
  // Commence le 03/12 alors que « Cadrage » finit le 04/12 : conflit de dépendance.
  const t4 = await firstValueFrom(
    taches.create(tacheDe(projet.id, 'Recette', { dateDebut: '2026-12-03', dateFin: '2026-12-10', heuresEstimees: 8, predecesseurIds: [t1.id] })),
  );
  const autre = await firstValueFrom(taches.create(tacheDe(autreProjet.id, 'Tâche du projet voisin')));

  const affectations = TestBed.inject(AffectationService);
  // Cadrage : 4 jours (mar-ven) × 5 h = 20 h confirmées ; une provisoire de 40 h est ignorée.
  await firstValueFrom(affectations.create(affDe(alice.id, projet.id, { tacheId: t1.id })));
  await firstValueFrom(affectations.create(affDe(alice.id, projet.id, { tacheId: t1.id, statut: 'provisoire', heuresParJour: 10 })));
  // Développement : lundi-mardi × 3 h = 6 h.
  await firstValueFrom(affectations.create(affDe(alice.id, projet.id, { tacheId: t2.id, dateDebut: '2026-12-07', dateFin: '2026-12-08', heuresParJour: 3 })));
  return { projet, conception, alice, t1, t2, t3, t4, autre };
}

async function ouvrir(projetId: Id): Promise<HTMLElement> {
  const harness = await RouterTestingHarness.create();
  await harness.navigateByUrl(`/projets/${projetId}/taches`);
  return harness.routeNativeElement as HTMLElement;
}

const lignes = (el: HTMLElement): HTMLElement[] => Array.from(el.querySelectorAll<HTMLElement>('[data-tache-id]'));
const ligne = (el: HTMLElement, id: Id): HTMLElement => el.querySelector<HTMLElement>(`[data-tache-id="${id}"]`)!;
const cellule = (l: HTMLElement, col: string): string => norm(l.querySelector(`[data-col="${col}"]`)?.textContent);

describe('ProjetTaches (/projets/:id/taches)', () => {
  let monde: Monde;

  beforeEach(async () => {
    localStorage.clear();
    vi.useFakeTimers({ now: new Date(2026, 10, 26), toFake: ['Date'] });
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          { path: 'projets/:id', component: ProjetFiche, children: [{ path: 'taches', component: ProjetTaches }] },
          { path: 'projets', component: ProjetTaches },
        ]),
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

  it('F14-C1 liste uniquement les tâches du projet, triées par date de début', async () => {
    const el = await ouvrir(monde.projet.id);
    await vi.waitFor(() => expect(lignes(el)).toHaveLength(4));
    expect(lignes(el).map((l) => l.dataset['tacheId'])).toEqual([monde.t1.id, monde.t4.id, monde.t2.id, monde.t3.id]);
    expect(norm(el.textContent)).not.toContain('Tâche du projet voisin');
  });

  it('F14-C1 chaque ligne affiche nom, phase, personne, dates, heures estimées et statut', async () => {
    const el = await ouvrir(monde.projet.id);
    await vi.waitFor(() => expect(lignes(el)).toHaveLength(4));
    const l = ligne(el, monde.t1.id);
    expect(cellule(l, 'nom')).toContain('Cadrage');
    expect(cellule(l, 'phase')).toContain('Conception');
    expect(cellule(l, 'personne')).toContain('Zoé Testeuse');
    expect(cellule(l, 'debut')).toContain(formatFr('2026-12-01'));
    expect(cellule(l, 'fin')).toContain(formatFr('2026-12-04'));
    expect(cellule(l, 'heures')).toContain('24');
    expect(cellule(l, 'statut')).toContain('En cours');
  });

  it('F14-C1 libellés de statut : « À faire », « En cours », « Terminée »', async () => {
    const el = await ouvrir(monde.projet.id);
    await vi.waitFor(() => expect(lignes(el)).toHaveLength(4));
    expect(cellule(ligne(el, monde.t2.id), 'statut')).toContain('À faire');
    expect(cellule(ligne(el, monde.t1.id), 'statut')).toContain('En cours');
    expect(cellule(ligne(el, monde.t3.id), 'statut')).toContain('Terminée');
  });

  it('F14-C3 une tâche qui commence avant la fin de son prédécesseur affiche « Commence avant la fin de <prédécesseur>. »', async () => {
    const el = await ouvrir(monde.projet.id);
    await vi.waitFor(() => expect(lignes(el)).toHaveLength(4));
    expect(norm(ligne(el, monde.t4.id).textContent)).toContain('Commence avant la fin de Cadrage.');
  });

  it('F14-C3 limite : une tâche qui commence après la fin de son prédécesseur (ou sans prédécesseur) n\'affiche pas de conflit', async () => {
    const el = await ouvrir(monde.projet.id);
    await vi.waitFor(() => expect(lignes(el)).toHaveLength(4));
    expect(norm(ligne(el, monde.t2.id).textContent)).not.toContain('Commence avant la fin');
    expect(norm(ligne(el, monde.t1.id).textContent)).not.toContain('Commence avant la fin');
  });

  it('F14-C5 « Heures planifiées / estimées » : colonne titrée et valeur « <planifiées> / <estimées> » par tâche', async () => {
    const el = await ouvrir(monde.projet.id);
    await vi.waitFor(() => expect(lignes(el)).toHaveLength(4));
    expect(norm(el.textContent)).toContain('Heures planifiées / estimées');
    expect(cellule(ligne(el, monde.t1.id), 'heures')).toContain('20 / 24'); // la provisoire n'est pas comptée
    expect(cellule(ligne(el, monde.t2.id), 'heures')).toContain('6 / 40');
  });

  it('F14-C5 limite : tâche sans affectation → « 0 / <estimées> »', async () => {
    const el = await ouvrir(monde.projet.id);
    await vi.waitFor(() => expect(lignes(el)).toHaveLength(4));
    expect(cellule(ligne(el, monde.t3.id), 'heures')).toContain('0 / 16');
  });

  it('F14-C2 « Ajouter une tâche » ouvre le formulaire ; la tâche enregistrée apparaît dans la liste', async () => {
    const el = await ouvrir(monde.projet.id);
    await vi.waitFor(() => expect(lignes(el)).toHaveLength(4));
    expect(bouton('Ajouter une tâche'), 'bouton « Ajouter une tâche »').toBeDefined();
    bouton('Ajouter une tâche')!.click();
    await vi.waitFor(() => expect(dialogueOuvert()).toBe(true));
    await pause(20);
    const nom = document.querySelector<HTMLInputElement>('input[aria-label="Nom"]') ??
      Array.from(document.querySelectorAll('label')).filter((l) => norm(l.textContent).replace(/\s*\*$/, '') === 'Nom').map((l) => document.getElementById(l.htmlFor) as HTMLInputElement)[0];
    nom.value = 'Tâche ajoutée';
    nom.dispatchEvent(new Event('input', { bubbles: true }));
    await pause();
    for (const [libelle, valeur] of [['Date de début', '2026-12-21'], ['Date de fin', '2026-12-22']]) {
      const champ = Array.from(document.querySelectorAll('label')).filter((l) => norm(l.textContent).replace(/\s*\*$/, '') === libelle).map((l) => document.getElementById(l.htmlFor) as HTMLInputElement)[0];
      champ.value = valeur;
      champ.dispatchEvent(new Event('input', { bubbles: true }));
      champ.dispatchEvent(new Event('change', { bubbles: true }));
      await pause();
    }
    bouton('Enregistrer')!.click();
    await vi.waitFor(() => expect(lignes(el)).toHaveLength(5));
    expect(norm(el.textContent)).toContain('Tâche ajoutée');
    expect((await firstValueFrom(TestBed.inject(TacheService).list())).find((x) => x.nom === 'Tâche ajoutée')?.projetId).toBe(monde.projet.id);
  });

  it('F14-C2 « Modifier <nom> » ouvre le formulaire prérempli avec la tâche', async () => {
    const el = await ouvrir(monde.projet.id);
    await vi.waitFor(() => expect(lignes(el)).toHaveLength(4));
    expect(bouton('Modifier Cadrage'), 'bouton « Modifier Cadrage »').toBeDefined();
    bouton('Modifier Cadrage')!.click();
    await vi.waitFor(() => expect(dialogueOuvert()).toBe(true));
    await pause(20);
    const valeurs = Array.from(document.querySelectorAll<HTMLInputElement>('mat-dialog-container input, .mat-mdc-dialog-container input')).map((i) => i.value);
    expect(valeurs).toContain('Cadrage');
    expect(valeurs).toContain('2026-12-01');
  });

  it('F14 cas limite : supprimer une tâche ayant des successeurs demande confirmation, puis retire les dépendances vers elle', async () => {
    const el = await ouvrir(monde.projet.id);
    await vi.waitFor(() => expect(lignes(el)).toHaveLength(4));
    expect(bouton('Supprimer Cadrage'), 'bouton « Supprimer Cadrage »').toBeDefined();
    bouton('Supprimer Cadrage')!.click();
    await vi.waitFor(() => expect(bouton('Confirmer')).toBeDefined());
    expect((await firstValueFrom(TestBed.inject(TacheService).list())).some((x) => x.id === monde.t1.id), 'pas de suppression avant confirmation').toBe(true);

    bouton('Confirmer')!.click();
    await vi.waitFor(() => expect(lignes(el)).toHaveLength(3));
    const apres = await firstValueFrom(TestBed.inject(TacheService).list());
    expect(apres.some((x) => x.id === monde.t1.id)).toBe(false);
    expect(apres.find((x) => x.id === monde.t2.id)!.predecesseurIds).toEqual([]);
    expect(apres.find((x) => x.id === monde.t4.id)!.predecesseurIds).toEqual([]);
    await vi.waitFor(() => expect(norm(el.textContent)).not.toContain('Commence avant la fin de Cadrage.'));
  });

  it('F14 cas limite : annuler la confirmation conserve la tâche et ses dépendances', async () => {
    const el = await ouvrir(monde.projet.id);
    await vi.waitFor(() => expect(lignes(el)).toHaveLength(4));
    bouton('Supprimer Cadrage')!.click();
    await vi.waitFor(() => expect(bouton('Annuler')).toBeDefined());
    bouton('Annuler')!.click();
    await vi.waitFor(() => expect(dialogueOuvert()).toBe(false));
    const apres = await firstValueFrom(TestBed.inject(TacheService).list());
    expect(apres.some((x) => x.id === monde.t1.id)).toBe(true);
    expect(apres.find((x) => x.id === monde.t2.id)!.predecesseurIds).toEqual([monde.t1.id]);
    expect(lignes(el)).toHaveLength(4);
  });

  it('F14-C1 jeu de démo : l\'onglet liste les tâches du projet de la baseline de démo, triées par date de début', async () => {
    const baselines = await firstValueFrom(TestBed.inject(BaselineService).list());
    const projetId = baselines[0].projetId;
    const attendues = (await firstValueFrom(TestBed.inject(TacheService).list())).filter((x) => x.projetId === projetId);
    expect(attendues.length).toBeGreaterThan(0);
    const el = await ouvrir(projetId);
    await vi.waitFor(() => expect(lignes(el)).toHaveLength(attendues.length));
    const debuts = lignes(el).map((l) => attendues.find((x) => x.id === l.dataset['tacheId'])!.dateDebut);
    expect(debuts).toEqual([...debuts].sort());
  });
});
