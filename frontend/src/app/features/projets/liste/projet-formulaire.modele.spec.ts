import { TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { provideRouter } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { ModeleProjet } from '../../../core/domain/modele.model';
import { MOCK_LATENCE_MS } from '../../../core/mock/mock-tokens';
import { provideMockServices } from '../../../core/mock/provide-mock-services';
import { JalonService } from '../../../core/services/jalon.service';
import { ModeleService } from '../../../core/services/modele.service';
import { PhaseService } from '../../../core/services/phase.service';
import { ProjetService } from '../../../core/services/projet.service';
import { TacheService } from '../../../core/services/tache.service';
import { ProjetFormulaire } from './projet-formulaire';

/*
 * API imposée (ProjetFormulaire, F29-C3), en création uniquement :
 *  - mat-select [aria-label="Partir d'un modèle"], option vide par défaut « Aucun », puis une option par modèle (texte = nom).
 *  - choisir un modèle ET saisir une date de début → « Date de fin » = début + dureeJours − 1 (dans les deux ordres).
 *  - à l'enregistrement : projet créé, puis PhaseService / JalonService / TacheService.create pour chaque élément du modèle
 *    (dates calculées, tâches « a_faire », prédécesseurs et phaseId recâblés sur les nouveaux ids).
 *  - en modification d'un projet existant, le champ n'est pas proposé.
 */
const norm = (s: string | null | undefined): string => (s ?? '').replace(/[\s  ]+/g, ' ').trim();
const pause = (ms = 0): Promise<void> => new Promise((r) => setTimeout(r, ms));
const champ = (libelle: string): HTMLElement => {
  const el = document.querySelector<HTMLElement>(`[aria-label="${libelle}"]`);
  if (!el) throw new Error(`Champ introuvable : « ${libelle} »`);
  return el;
};
async function saisir(libelle: string, valeur: string): Promise<void> {
  const el = champ(libelle) as HTMLInputElement;
  el.value = valeur;
  el.dispatchEvent(new Event('input', { bubbles: true }));
  el.dispatchEvent(new Event('change', { bubbles: true }));
  el.dispatchEvent(new Event('blur', { bubbles: true }));
  await pause();
}
const optionsOuvertes = (): HTMLElement[] => Array.from(document.querySelectorAll<HTMLElement>('mat-option'));
async function choisirModele(option: string): Promise<void> {
  const el = champ("Partir d'un modèle");
  (el.querySelector<HTMLElement>('.mat-mdc-select-trigger') ?? el).click();
  await vi.waitFor(() => expect(optionsOuvertes().some((o) => norm(o.textContent) === option)).toBe(true));
  optionsOuvertes().find((o) => norm(o.textContent) === option)!.click();
  await vi.waitFor(() => expect(optionsOuvertes().length).toBe(0));
  await pause();
}
const bouton = (libelle: string): HTMLButtonElement | undefined =>
  Array.from(document.querySelectorAll('button')).find((b) => norm(b.textContent) === libelle);

const MODELE: Omit<ModeleProjet, 'id'> = {
  nom: 'Site web', description: '', dureeJours: 20,
  phases: [
    { cle: 'ph1', nom: 'Conception', couleur: '#111111', decalageJours: 0, dureeJours: 10, budgetHeures: 40 },
    { cle: 'ph2', nom: 'Réalisation', couleur: '#222222', decalageJours: 10, dureeJours: 10, budgetHeures: null },
  ],
  jalons: [{ nom: 'Validation', decalageJours: 9 }, { nom: 'Livraison', decalageJours: 19 }],
  taches: [
    { cle: 't1', nom: 'Cadrage', phaseCle: 'ph1', decalageJours: 0, dureeJours: 3, heuresEstimees: 8, predecesseurCles: [] },
    { cle: 't2', nom: 'Maquettes', phaseCle: 'ph1', decalageJours: 3, dureeJours: 7, heuresEstimees: 16, predecesseurCles: ['t1'] },
    { cle: 't3', nom: 'Développement', phaseCle: 'ph2', decalageJours: 10, dureeJours: 10, heuresEstimees: 80, predecesseurCles: ['t2'] },
    { cle: 't4', nom: 'Recette', phaseCle: null, decalageJours: 17, dureeJours: 3, heuresEstimees: 12, predecesseurCles: ['t3', 't1'] },
  ],
};

async function ouvrir(modeles: Omit<ModeleProjet, 'id'>[] = [MODELE], projetExistant = false): Promise<void> {
  localStorage.clear();
  sessionStorage.clear();
  TestBed.configureTestingModule({
    providers: [provideRouter([]), provideMockServices(), { provide: MOCK_LATENCE_MS, useValue: 0 }],
  });
  const svc = TestBed.inject(ModeleService);
  for (const m of await firstValueFrom(svc.list())) await firstValueFrom(svc.delete(m.id));
  for (const m of modeles) await firstValueFrom(svc.create(m));
  const projet = projetExistant ? (await firstValueFrom(TestBed.inject(ProjetService).list()))[0] : null;
  TestBed.inject(MatDialog).open(ProjetFormulaire, { data: { projet } });
  await vi.waitFor(() => expect(document.querySelector('mat-dialog-container, .mat-mdc-dialog-container')).not.toBeNull());
  await pause(10);
}

describe('ProjetFormulaire : partir d\'un modèle (F29-C3)', () => {
  afterEach(() => {
    TestBed.inject(MatDialog).closeAll();
    TestBed.resetTestingModule();
    document.body.innerHTML = '';
    localStorage.clear();
    sessionStorage.clear();
  });

  it('F29-C3 propose « Partir d\'un modèle » : option vide « Aucun » par défaut puis les modèles', async () => {
    await ouvrir([MODELE, { ...MODELE, nom: 'Application mobile' }]);
    const el = champ("Partir d'un modèle");
    expect(norm(el.textContent)).not.toContain('Site web');
    (el.querySelector<HTMLElement>('.mat-mdc-select-trigger') ?? el).click();
    await vi.waitFor(() => expect(optionsOuvertes().length).toBe(3));
    expect(optionsOuvertes().map((o) => norm(o.textContent))).toEqual(['Aucun', 'Site web', 'Application mobile']);
  });

  it('F29-C3 cas limite : le champ n\'est pas proposé en modification d\'un projet', async () => {
    await ouvrir([MODELE], true);
    expect(document.querySelector(`[aria-label="Partir d'un modèle"]`)).toBeNull();
  });

  it('F29-C3 date de fin préremplie = début + durée − 1 (modèle choisi puis date saisie)', async () => {
    await ouvrir();
    await choisirModele('Site web');
    await saisir('Date de début', '2027-03-01');
    await vi.waitFor(() => expect((champ('Date de fin') as HTMLInputElement).value).toBe('2027-03-20'));
  });

  it('F29-C3 date de fin préremplie (date saisie puis modèle choisi)', async () => {
    await ouvrir();
    await saisir('Date de début', '2027-03-01');
    await choisirModele('Site web');
    await vi.waitFor(() => expect((champ('Date de fin') as HTMLInputElement).value).toBe('2027-03-20'));
  });

  it('F29-C3 cas limite : date de début un samedi, fin calendaire', async () => {
    await ouvrir();
    await choisirModele('Site web');
    await saisir('Date de début', '2027-03-06');
    await vi.waitFor(() => expect((champ('Date de fin') as HTMLInputElement).value).toBe('2027-03-25'));
  });

  it('F29-C3 sans modèle, la date de fin n\'est pas préremplie', async () => {
    await ouvrir();
    await saisir('Date de début', '2027-03-01');
    await pause(20);
    expect((champ('Date de fin') as HTMLInputElement).value).toBe('');
  });

  it('F29-C3 à l\'enregistrement : projet créé puis phases, jalons et tâches aux dates calculées, recâblés, « a_faire »', async () => {
    await ouvrir();
    await choisirModele('Site web');
    await saisir('Nom', 'Refonte du site client');
    await saisir('Date de début', '2027-03-01');
    await vi.waitFor(() => expect((champ('Date de fin') as HTMLInputElement).value).toBe('2027-03-20'));
    bouton('Enregistrer')!.click();

    const projets = TestBed.inject(ProjetService);
    await vi.waitFor(async () => {
      expect((await firstValueFrom(projets.list())).some((p) => p.nom === 'Refonte du site client')).toBe(true);
    });
    const projet = (await firstValueFrom(projets.list())).find((p) => p.nom === 'Refonte du site client')!;
    expect(projet.dateDebut).toBe('2027-03-01');
    expect(projet.dateFin).toBe('2027-03-20');

    await vi.waitFor(async () => {
      expect((await firstValueFrom(TestBed.inject(TacheService).list())).filter((t) => t.projetId === projet.id).length).toBe(4);
    });
    const phases = (await firstValueFrom(TestBed.inject(PhaseService).list())).filter((p) => p.projetId === projet.id);
    const jalons = (await firstValueFrom(TestBed.inject(JalonService).list())).filter((j) => j.projetId === projet.id);
    const taches = (await firstValueFrom(TestBed.inject(TacheService).list())).filter((t) => t.projetId === projet.id);

    expect(phases.map((p) => [p.nom, p.dateDebut, p.dateFin, p.couleur, p.budgetHeures]).sort()).toEqual(
      [['Conception', '2027-03-01', '2027-03-10', '#111111', 40], ['Réalisation', '2027-03-11', '2027-03-20', '#222222', null]].sort(),
    );
    expect(jalons.map((j) => [j.nom, j.date, j.statut]).sort()).toEqual(
      [['Livraison', '2027-03-20', 'a_venir'], ['Validation', '2027-03-10', 'a_venir']].sort(),
    );
    const t = (nom: string) => taches.find((x) => x.nom === nom)!;
    const ph = (nom: string) => phases.find((x) => x.nom === nom)!;
    expect(taches.every((x) => x.statut === 'a_faire' && x.personneId === null)).toBe(true);
    expect([t('Cadrage').dateDebut, t('Cadrage').dateFin, t('Cadrage').heuresEstimees]).toEqual(['2027-03-01', '2027-03-03', 8]);
    expect([t('Développement').dateDebut, t('Développement').dateFin]).toEqual(['2027-03-11', '2027-03-20']);
    expect(t('Cadrage').phaseId).toBe(ph('Conception').id);
    expect(t('Développement').phaseId).toBe(ph('Réalisation').id);
    expect(t('Recette').phaseId).toBeNull();
    // dépendances recâblées vers les NOUVEAUX ids
    expect(t('Cadrage').predecesseurIds).toEqual([]);
    expect(t('Maquettes').predecesseurIds).toEqual([t('Cadrage').id]);
    expect(t('Développement').predecesseurIds).toEqual([t('Maquettes').id]);
    expect([...t('Recette').predecesseurIds].sort()).toEqual([t('Développement').id, t('Cadrage').id].sort());
  });

  it('F29-C3 cas limite : modèle sans tâche, le projet reçoit phases et jalons seuls', async () => {
    await ouvrir([{ ...MODELE, nom: 'Léger', taches: [] }]);
    await choisirModele('Léger');
    await saisir('Nom', 'Projet léger');
    await saisir('Date de début', '2027-03-01');
    await vi.waitFor(() => expect((champ('Date de fin') as HTMLInputElement).value).toBe('2027-03-20'));
    bouton('Enregistrer')!.click();
    const projets = TestBed.inject(ProjetService);
    await vi.waitFor(async () => {
      expect((await firstValueFrom(projets.list())).some((p) => p.nom === 'Projet léger')).toBe(true);
    });
    const projet = (await firstValueFrom(projets.list())).find((p) => p.nom === 'Projet léger')!;
    await vi.waitFor(async () => {
      expect((await firstValueFrom(TestBed.inject(PhaseService).list())).filter((p) => p.projetId === projet.id).length).toBe(2);
    });
    expect((await firstValueFrom(TestBed.inject(JalonService).list())).filter((j) => j.projetId === projet.id).length).toBe(2);
    expect((await firstValueFrom(TestBed.inject(TacheService).list())).filter((t) => t.projetId === projet.id).length).toBe(0);
  });

  it('F29-C3 erreur : sans modèle choisi, aucune phase ni tâche n\'est créée', async () => {
    await ouvrir();
    const avantPhases = (await firstValueFrom(TestBed.inject(PhaseService).list())).length;
    const avantTaches = (await firstValueFrom(TestBed.inject(TacheService).list())).length;
    await saisir('Nom', 'Projet nu');
    await saisir('Date de début', '2027-03-01');
    await saisir('Date de fin', '2027-03-31');
    bouton('Enregistrer')!.click();
    await vi.waitFor(async () => {
      expect((await firstValueFrom(TestBed.inject(ProjetService).list())).some((p) => p.nom === 'Projet nu')).toBe(true);
    });
    await pause(30);
    expect((await firstValueFrom(TestBed.inject(PhaseService).list())).length).toBe(avantPhases);
    expect((await firstValueFrom(TestBed.inject(TacheService).list())).length).toBe(avantTaches);
  });
});
