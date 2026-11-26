import { TestBed } from '@angular/core/testing';
import { MatDialog, MatDialogRef } from '@angular/material/dialog';
import { provideRouter } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { LONGUEUR_NOM_MAX } from '../../../../../core/domain/constantes';
import { Id } from '../../../../../core/domain/commun.model';
import { Phase, Projet, Tache } from '../../../../../core/domain/projet.model';
import { MOCK_LATENCE_MS } from '../../../../../core/mock/mock-tokens';
import { provideMockServices } from '../../../../../core/mock/provide-mock-services';
import { PersonneService } from '../../../../../core/services/personne.service';
import { PhaseService } from '../../../../../core/services/phase.service';
import { ProjetService } from '../../../../../core/services/projet.service';
import { TacheService } from '../../../../../core/services/tache.service';
import { TacheFormulaire } from './tache-formulaire';

const MSG_DATES = 'La date de fin doit être postérieure ou égale à la date de début.';
const MSG_BOUCLE = 'Cette dépendance créerait une boucle.';

// --- Aides de test (sélection par libellé accessible) ------------------------------------------------
const norm = (s: string | null | undefined): string => (s ?? '').replace(/[\s\u00a0\u202f]+/g, ' ').trim();
const texteDoc = (): string => norm(document.body.textContent);
const pause = (ms = 0): Promise<void> => new Promise((r) => setTimeout(r, ms));

function champ(libelle: string): HTMLElement {
  const parAria = document.querySelector<HTMLElement>(`[aria-label="${libelle}"]`);
  if (parAria) return parAria;
  for (const l of Array.from(document.querySelectorAll('label'))) {
    if (norm(l.textContent).replace(/\s*\*$/, '') !== libelle) continue;
    const cible = l.htmlFor ? document.getElementById(l.htmlFor) : l.querySelector<HTMLElement>('input,select,textarea');
    if (cible) return cible;
  }
  throw new Error(`Champ introuvable : « ${libelle} »`);
}

async function saisir(libelle: string, valeur: string): Promise<void> {
  const el = champ(libelle) as HTMLInputElement | HTMLTextAreaElement;
  el.value = valeur;
  el.dispatchEvent(new Event('input', { bubbles: true }));
  el.dispatchEvent(new Event('change', { bubbles: true }));
  el.dispatchEvent(new Event('blur', { bubbles: true }));
  await pause();
}

const optionsOuvertes = (): HTMLElement[] => Array.from(document.querySelectorAll<HTMLElement>('mat-option'));

/** Liste déroulante simple : `<select>` natif ou `mat-select`. */
async function choisir(libelle: string, option: string): Promise<void> {
  const el = champ(libelle);
  if (el instanceof HTMLSelectElement) {
    const o = Array.from(el.options).find((x) => norm(x.textContent) === option);
    if (!o) throw new Error(`Option introuvable : ${option}`);
    el.value = o.value;
    el.dispatchEvent(new Event('change', { bubbles: true }));
    await pause();
    return;
  }
  (el.querySelector<HTMLElement>('.mat-mdc-select-trigger') ?? el).click();
  await vi.waitFor(() => expect(optionsOuvertes().some((o) => norm(o.textContent) === option)).toBe(true));
  optionsOuvertes().find((o) => norm(o.textContent) === option)!.click();
  await vi.waitFor(() => expect(optionsOuvertes().length).toBe(0));
}

/** Liste à choix multiples : `<select multiple>` natif ou `mat-select multiple`. */
async function choisirPlusieurs(libelle: string, options: string[]): Promise<void> {
  const el = champ(libelle);
  if (el instanceof HTMLSelectElement) {
    for (const o of Array.from(el.options)) o.selected = options.includes(norm(o.textContent));
    el.dispatchEvent(new Event('change', { bubbles: true }));
    await pause();
    return;
  }
  (el.querySelector<HTMLElement>('.mat-mdc-select-trigger') ?? el).click();
  await vi.waitFor(() => expect(optionsOuvertes().length).toBeGreaterThan(0));
  for (const nom of options) {
    const o = optionsOuvertes().find((x) => norm(x.textContent) === nom);
    if (!o) throw new Error(`Option introuvable : ${nom}`);
    if (o.getAttribute('aria-selected') !== 'true') o.click();
    await pause();
  }
  document.querySelector<HTMLElement>('.cdk-overlay-backdrop')?.click();
  await vi.waitFor(() => expect(optionsOuvertes().length).toBe(0));
}

/** Noms des options proposées par une liste (ouverte puis refermée). */
async function optionsDe(libelle: string): Promise<string[]> {
  const el = champ(libelle);
  if (el instanceof HTMLSelectElement) return Array.from(el.options).map((o) => norm(o.textContent)).filter(Boolean);
  (el.querySelector<HTMLElement>('.mat-mdc-select-trigger') ?? el).click();
  await vi.waitFor(() => expect(optionsOuvertes().length).toBeGreaterThan(0));
  const noms = optionsOuvertes().map((o) => norm(o.textContent));
  document.querySelector<HTMLElement>('.cdk-overlay-backdrop')?.click();
  await vi.waitFor(() => expect(optionsOuvertes().length).toBe(0));
  return noms;
}

const bouton = (libelle: string): HTMLButtonElement | undefined =>
  Array.from(document.querySelectorAll('button')).find((b) => norm(b.getAttribute('aria-label') ?? b.textContent) === libelle);

async function enregistrer(): Promise<void> {
  const b = bouton('Enregistrer');
  expect(b, 'bouton « Enregistrer »').toBeDefined();
  expect(b!.disabled, 'le bouton « Enregistrer » ne doit pas être désactivé').toBe(false);
  b!.click();
  await pause(10);
}
const dialogueOuvert = (): boolean => document.querySelector('mat-dialog-container, .mat-mdc-dialog-container') !== null;

// --- Données ---------------------------------------------------------------------------------------
interface Monde { projet: Projet; autre: Projet; conception: Phase; realisation: Phase; a: Tache; b: Tache; c: Tache; autreTache: Tache }

const tacheDe = (projetId: Id, nom: string, extra: Partial<Omit<Tache, 'id'>> = {}): Omit<Tache, 'id'> => ({
  projetId, phaseId: null, nom, personneId: null, dateDebut: '2026-12-01', dateFin: '2026-12-04',
  heuresEstimees: 8, statut: 'a_faire', predecesseurIds: [], ...extra,
});

async function creerMonde(): Promise<Monde> {
  const projets = TestBed.inject(ProjetService);
  const modele: Omit<Projet, 'id'> = {
    nom: 'Projet formulaire tâches', client: 'Client', couleur: '#2563eb', chefDeProjetId: null, statut: 'confirme',
    dateDebut: '2026-11-02', dateFin: '2027-01-29', typeBudget: 'aucun', budget: 0, facturable: true, description: '',
  };
  const projet = await firstValueFrom(projets.create(modele));
  const autre = await firstValueFrom(projets.create({ ...modele, nom: 'Autre projet formulaire' }));
  const phases = TestBed.inject(PhaseService);
  const ph = (nom: string): Omit<Phase, 'id'> => ({ projetId: projet.id, nom, dateDebut: '2026-11-30', dateFin: '2026-12-31', couleur: '#16a34a', budgetHeures: null });
  const conception = await firstValueFrom(phases.create(ph('Conception')));
  const realisation = await firstValueFrom(phases.create(ph('Réalisation')));
  const taches = TestBed.inject(TacheService);
  const a = await firstValueFrom(taches.create(tacheDe(projet.id, 'Tâche A')));
  const b = await firstValueFrom(taches.create(tacheDe(projet.id, 'Tâche B', { predecesseurIds: [a.id] })));
  const c = await firstValueFrom(taches.create(tacheDe(projet.id, 'Tâche C', { predecesseurIds: [b.id] })));
  const autreTache = await firstValueFrom(taches.create(tacheDe(autre.id, 'Tâche étrangère')));
  return { projet, autre, conception, realisation, a, b, c, autreTache };
}

async function ouvrir(tache: Tache | null, projetId: Id): Promise<MatDialogRef<TacheFormulaire>> {
  const ref = TestBed.inject(MatDialog).open(TacheFormulaire, { data: { tache, projetId } });
  await vi.waitFor(() => expect(document.querySelector('mat-dialog-container, .mat-mdc-dialog-container')).not.toBeNull());
  await pause(20);
  return ref;
}
const toutes = (): Promise<Tache[]> => firstValueFrom(TestBed.inject(TacheService).list());
const parNom = async (nom: string): Promise<Tache | undefined> => (await toutes()).find((x) => x.nom === nom);

describe('TacheFormulaire (dialogue)', () => {
  let monde: Monde;

  beforeEach(async () => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideMockServices(), { provide: MOCK_LATENCE_MS, useValue: 0 }],
    });
    monde = await creerMonde();
  });
  afterEach(() => {
    TestBed.inject(MatDialog).closeAll();
    TestBed.resetTestingModule();
    document.body.innerHTML = '';
    localStorage.clear();
  });

  it('F14-C2 contient tous les champs demandés et les boutons « Annuler » et « Enregistrer »', async () => {
    await ouvrir(null, monde.projet.id);
    for (const l of ['Nom', 'Phase', 'Personne', 'Date de début', 'Date de fin', 'Heures estimées', 'Statut', 'Prédécesseurs']) {
      expect(() => champ(l), l).not.toThrow();
    }
    expect((champ('Date de début') as HTMLInputElement).type).toBe('date');
    expect((champ('Date de fin') as HTMLInputElement).type).toBe('date');
    expect(bouton('Annuler')).toBeDefined();
    expect(bouton('Enregistrer')).toBeDefined();
  });

  it('F14-C2 création nominale : la tâche est créée dans le projet avec phase, personne, dates, heures, statut et prédécesseurs', async () => {
    await ouvrir(null, monde.projet.id);
    const personnes = await firstValueFrom(TestBed.inject(PersonneService).list());
    const alice = personnes.find((p) => p.nom === 'Alice Admin')!;
    const avant = (await toutes()).length;

    await saisir('Nom', 'Nouvelle tâche');
    await choisir('Phase', 'Réalisation');
    await choisir('Personne', 'Alice Admin');
    await saisir('Date de début', '2026-12-07');
    await saisir('Date de fin', '2026-12-18');
    await saisir('Heures estimées', '24');
    await choisir('Statut', 'En cours');
    await choisirPlusieurs('Prédécesseurs', ['Tâche A']);
    await enregistrer();

    await vi.waitFor(async () => expect((await toutes()).length).toBe(avant + 1));
    expect(await parNom('Nouvelle tâche')).toMatchObject({
      projetId: monde.projet.id, phaseId: monde.realisation.id, personneId: alice.id,
      dateDebut: '2026-12-07', dateFin: '2026-12-18', heuresEstimees: 24, statut: 'en_cours', predecesseurIds: [monde.a.id],
    });
    await vi.waitFor(() => expect(dialogueOuvert()).toBe(false));
  });

  it('F14-C2 statuts proposés : « À faire », « En cours », « Terminée »', async () => {
    await ouvrir(null, monde.projet.id);
    const options = await optionsDe('Statut');
    for (const s of ['À faire', 'En cours', 'Terminée']) expect(options, s).toContain(s);
  });

  it('F14-C2 phases proposées : celles du projet uniquement', async () => {
    await ouvrir(null, monde.projet.id);
    const options = await optionsDe('Phase');
    expect(options).toContain('Conception');
    expect(options).toContain('Réalisation');
  });

  it('F14-C2 prédécesseurs proposés : tâches du même projet uniquement (pas celles d\'un autre projet)', async () => {
    await ouvrir(null, monde.projet.id);
    const options = await optionsDe('Prédécesseurs');
    for (const n of ['Tâche A', 'Tâche B', 'Tâche C']) expect(options, n).toContain(n);
    expect(options).not.toContain('Tâche étrangère');
  });

  it('F14-C2 prédécesseurs proposés en modification : la tâche elle-même est exclue', async () => {
    await ouvrir(monde.b, monde.projet.id);
    const options = await optionsDe('Prédécesseurs');
    expect(options).toContain('Tâche A');
    expect(options).toContain('Tâche C');
    expect(options).not.toContain('Tâche B');
  });

  it('F14-C2 modification : champs préremplis, enregistrement met à jour la même tâche', async () => {
    const total = (await toutes()).length;
    await ouvrir(monde.b, monde.projet.id);
    await vi.waitFor(() => expect((champ('Nom') as HTMLInputElement).value).toBe('Tâche B'));
    expect((champ('Date de début') as HTMLInputElement).value).toBe('2026-12-01');
    expect((champ('Date de fin') as HTMLInputElement).value).toBe('2026-12-04');
    expect((champ('Heures estimées') as HTMLInputElement).value).toBe('8');

    await saisir('Nom', 'Tâche B renommée');
    await enregistrer();
    await vi.waitFor(async () => expect((await toutes()).find((x) => x.id === monde.b.id)?.nom).toBe('Tâche B renommée'));
    const apres = (await toutes()).find((x) => x.id === monde.b.id)!;
    expect(apres.predecesseurIds).toEqual([monde.a.id]); // inchangé
    expect((await toutes()).length).toBe(total);
  });

  it('F14-C2 erreur : nom obligatoire (nom vide refusé, le dialogue reste ouvert)', async () => {
    await ouvrir(null, monde.projet.id);
    const avant = (await toutes()).length;
    await saisir('Date de début', '2026-12-07');
    await saisir('Date de fin', '2026-12-18');
    await enregistrer();
    await pause(50);
    expect((await toutes()).length).toBe(avant);
    expect(dialogueOuvert()).toBe(true);
  });

  it('F14-C2 limite : nom de LONGUEUR_NOM_MAX accepté, au-delà refusé', async () => {
    await ouvrir(null, monde.projet.id);
    const avant = (await toutes()).length;
    await saisir('Nom', 'x'.repeat(LONGUEUR_NOM_MAX + 1));
    await saisir('Date de début', '2026-12-07');
    await saisir('Date de fin', '2026-12-18');
    await enregistrer();
    await pause(50);
    expect((await toutes()).length).toBe(avant);
    expect(dialogueOuvert()).toBe(true);

    await saisir('Nom', 'y'.repeat(LONGUEUR_NOM_MAX));
    await enregistrer();
    await vi.waitFor(async () => expect((await toutes()).length).toBe(avant + 1));
  });

  it('F14-C2 erreur : date de fin antérieure au début → message de F05-C5 et rien n\'est enregistré', async () => {
    await ouvrir(null, monde.projet.id);
    const avant = (await toutes()).length;
    await saisir('Nom', 'Dates incohérentes');
    await saisir('Date de début', '2026-12-18');
    await saisir('Date de fin', '2026-12-07');
    await enregistrer();
    await vi.waitFor(() => expect(texteDoc()).toContain(MSG_DATES));
    expect((await toutes()).length).toBe(avant);
    expect(dialogueOuvert()).toBe(true);
  });

  it('F14-C2 limite : fin = début accepté (tâche d\'un jour)', async () => {
    await ouvrir(null, monde.projet.id);
    await saisir('Nom', 'Un jour');
    await saisir('Date de début', '2026-12-07');
    await saisir('Date de fin', '2026-12-07');
    await enregistrer();
    await vi.waitFor(async () => expect(await parNom('Un jour')).toMatchObject({ dateDebut: '2026-12-07', dateFin: '2026-12-07' }));
  });

  it('F14-C2 erreur : heures estimées négatives refusées ; 0 accepté', async () => {
    await ouvrir(null, monde.projet.id);
    const avant = (await toutes()).length;
    await saisir('Nom', 'Heures limites');
    await saisir('Date de début', '2026-12-07');
    await saisir('Date de fin', '2026-12-18');
    await saisir('Heures estimées', '-1');
    await enregistrer();
    await pause(50);
    expect((await toutes()).length).toBe(avant);
    expect(dialogueOuvert()).toBe(true);

    await saisir('Heures estimées', '0');
    await enregistrer();
    await vi.waitFor(async () => expect(await parNom('Heures limites')).toMatchObject({ heuresEstimees: 0 }));
  });

  it('F14-C4 cycle à 2 refusé : B dépend de A, donc A ne peut pas dépendre de B (« Cette dépendance créerait une boucle. »)', async () => {
    await ouvrir(monde.a, monde.projet.id);
    await choisirPlusieurs('Prédécesseurs', ['Tâche B']);
    await enregistrer();
    await vi.waitFor(() => expect(texteDoc()).toContain(MSG_BOUCLE));
    expect((await toutes()).find((x) => x.id === monde.a.id)!.predecesseurIds).toEqual([]);
    expect(dialogueOuvert()).toBe(true);
  });

  it('F14-C4 cycle à 3 refusé : A ← B ← C ; A ne peut pas dépendre de C', async () => {
    await ouvrir(monde.a, monde.projet.id);
    await choisirPlusieurs('Prédécesseurs', ['Tâche C']);
    await enregistrer();
    await vi.waitFor(() => expect(texteDoc()).toContain(MSG_BOUCLE));
    expect((await toutes()).find((x) => x.id === monde.a.id)!.predecesseurIds).toEqual([]);
    expect(dialogueOuvert()).toBe(true);
  });

  it('F14-C4 cas nominal : une dépendance sans boucle (C dépend aussi de A) est enregistrée sans message', async () => {
    await ouvrir(monde.c, monde.projet.id);
    await choisirPlusieurs('Prédécesseurs', ['Tâche A', 'Tâche B']);
    await enregistrer();
    await vi.waitFor(async () =>
      expect([...(await toutes()).find((x) => x.id === monde.c.id)!.predecesseurIds].sort()).toEqual([monde.a.id, monde.b.id].sort()),
    );
    expect(texteDoc()).not.toContain(MSG_BOUCLE);
  });

  it('F14-C2 « Annuler » ferme le dialogue sans rien enregistrer', async () => {
    await ouvrir(null, monde.projet.id);
    const avant = (await toutes()).length;
    await saisir('Nom', 'Abandonnée');
    bouton('Annuler')!.click();
    await vi.waitFor(() => expect(dialogueOuvert()).toBe(false));
    expect((await toutes()).length).toBe(avant);
  });
});
