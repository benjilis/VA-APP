import { TestBed } from '@angular/core/testing';
import { MatDialog, MatDialogRef } from '@angular/material/dialog';
import { provideRouter } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { LONGUEUR_NOM_MAX, LONGUEUR_NOTE_MAX, NB_COULEURS_PROJET, PALETTE_PROJETS } from '../../../core/domain/constantes';
import { Projet } from '../../../core/domain/projet.model';
import { MOCK_LATENCE_MS } from '../../../core/mock/mock-tokens';
import { provideMockServices } from '../../../core/mock/provide-mock-services';
import { PersonneService } from '../../../core/services/personne.service';
import { ProjetService } from '../../../core/services/projet.service';
import { ProjetFormulaire } from './projet-formulaire';

const MSG_DATES = 'La date de fin doit être postérieure ou égale à la date de début.';

// --- Aides de test (sélection par libellé accessible, sans dépendre des classes CSS) ---------------
const norm = (s: string | null | undefined): string => (s ?? '').replace(/[\s\u00a0\u202f]+/g, ' ').trim();
const texteDoc = (): string => norm(document.body.textContent);

/** Contrôle dont le libellé (label, sans « * » final) ou l'aria-label vaut `libelle`. */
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
const pause = (ms = 0): Promise<void> => new Promise((r) => setTimeout(r, ms));

async function saisir(libelle: string, valeur: string): Promise<void> {
  const el = champ(libelle) as HTMLInputElement | HTMLTextAreaElement;
  el.value = valeur;
  el.dispatchEvent(new Event('input', { bubbles: true }));
  el.dispatchEvent(new Event('change', { bubbles: true }));
  el.dispatchEvent(new Event('blur', { bubbles: true }));
  await pause();
}

/** Liste déroulante : `<select>` natif ou `mat-select` (options `mat-option` dans l'overlay). */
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
  await vi.waitFor(() => expect(Array.from(document.querySelectorAll('mat-option')).some((o) => norm(o.textContent) === option)).toBe(true));
  Array.from(document.querySelectorAll<HTMLElement>('mat-option')).find((o) => norm(o.textContent) === option)!.click();
  await vi.waitFor(() => expect(document.querySelectorAll('mat-option').length).toBe(0));
}

async function cocher(libelle: string, etat: boolean): Promise<void> {
  const el = champ(libelle) as HTMLInputElement;
  if (el.checked !== etat) el.click();
  await pause();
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

// --- Mise en place ---------------------------------------------------------------------------------
async function ouvrir(projet: Projet | null): Promise<MatDialogRef<ProjetFormulaire>> {
  TestBed.configureTestingModule({
    providers: [provideRouter([]), provideMockServices(), { provide: MOCK_LATENCE_MS, useValue: 0 }],
  });
  const ref = TestBed.inject(MatDialog).open(ProjetFormulaire, { data: { projet } });
  await vi.waitFor(() => expect(document.querySelector('mat-dialog-container, .mat-mdc-dialog-container')).not.toBeNull());
  await pause(10);
  return ref;
}
const dialogueOuvert = (): boolean => document.querySelector('mat-dialog-container, .mat-mdc-dialog-container') !== null;
const projets = (): Promise<Projet[]> => firstValueFrom(TestBed.inject(ProjetService).list());

/** Remplit les champs obligatoires avec des valeurs valides. */
async function remplirMinimum(nom = 'Projet de test'): Promise<void> {
  await saisir('Nom', nom);
  await saisir('Date de début', '2026-03-02');
  await saisir('Date de fin', '2026-04-30');
}

describe('ProjetFormulaire (dialogue)', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => {
    TestBed.inject(MatDialog).closeAll();
    TestBed.resetTestingModule();
    document.body.innerHTML = '';
    localStorage.clear();
  });

  it('F05-C3 contient tous les champs demandés et les boutons « Annuler » et « Enregistrer »', async () => {
    await ouvrir(null);
    for (const l of ['Nom', 'Client', 'Chef de projet', 'Statut', 'Date de début', 'Date de fin', 'Type de budget', 'Budget', 'Facturable', 'Description']) {
      expect(() => champ(l), l).not.toThrow();
    }
    expect(bouton('Annuler')).toBeDefined();
    expect(bouton('Enregistrer')).toBeDefined();
  });

  it('F05-C3 propose exactement NB_COULEURS_PROJET couleurs de la palette (éléments [data-couleur])', async () => {
    await ouvrir(null);
    const couleurs = Array.from(document.querySelectorAll<HTMLElement>('[data-couleur]')).map((e) => e.dataset['couleur']);
    expect(couleurs).toHaveLength(NB_COULEURS_PROJET);
    expect(couleurs).toEqual([...PALETTE_PROJETS]);
  });

  it('F05-C3 création nominale : le projet est créé avec les valeurs saisies puis le dialogue se ferme', async () => {
    await ouvrir(null);
    const personnes = await firstValueFrom(TestBed.inject(PersonneService).list());
    const alice = personnes.find((p) => p.nom === 'Alice Admin')!;
    const avant = (await projets()).length;

    await saisir('Nom', 'Nouveau projet de test');
    await saisir('Client', 'Client Test');
    document.querySelector<HTMLElement>(`[data-couleur="${PALETTE_PROJETS[3]}"]`)!.click();
    await choisir('Chef de projet', 'Alice Admin');
    await choisir('Statut', 'Confirmé');
    await saisir('Date de début', '2026-03-02');
    await saisir('Date de fin', '2026-04-30');
    await choisir('Type de budget', 'Heures');
    await saisir('Budget', '120');
    await cocher('Facturable', false);
    await saisir('Description', 'Une description');
    await enregistrer();

    await vi.waitFor(async () => expect((await projets()).length).toBe(avant + 1));
    const cree = (await projets()).find((p) => p.nom === 'Nouveau projet de test')!;
    expect(cree).toMatchObject({
      client: 'Client Test', couleur: PALETTE_PROJETS[3], chefDeProjetId: alice.id, statut: 'confirme',
      dateDebut: '2026-03-02', dateFin: '2026-04-30', typeBudget: 'heures', budget: 120, facturable: false,
      description: 'Une description',
    });
    await vi.waitFor(() => expect(dialogueOuvert()).toBe(false));
  });

  it('F05-C3 types de budget « Montant » et « Aucun » (budget 0)', async () => {
    await ouvrir(null);
    await remplirMinimum('Projet montant');
    await choisir('Type de budget', 'Montant');
    await saisir('Budget', '5000');
    await enregistrer();
    await vi.waitFor(async () => expect((await projets()).some((p) => p.nom === 'Projet montant')).toBe(true));
    expect((await projets()).find((p) => p.nom === 'Projet montant')).toMatchObject({ typeBudget: 'montant', budget: 5000 });

    TestBed.inject(MatDialog).closeAll();
    await vi.waitFor(() => expect(dialogueOuvert()).toBe(false));
    TestBed.inject(MatDialog).open(ProjetFormulaire, { data: { projet: null } });
    await vi.waitFor(() => expect(dialogueOuvert()).toBe(true));
    await pause(10);
    await remplirMinimum('Projet sans budget');
    await choisir('Type de budget', 'Aucun');
    await enregistrer();
    await vi.waitFor(async () => expect((await projets()).some((p) => p.nom === 'Projet sans budget')).toBe(true));
    expect((await projets()).find((p) => p.nom === 'Projet sans budget')).toMatchObject({ typeBudget: 'aucun', budget: 0 });
  });

  it('F05-C3 modification : champs préremplis, enregistrement met à jour le même projet', async () => {
    await ouvrir(null);
    TestBed.inject(MatDialog).closeAll();
    const existant = (await projets())[0];
    const total = (await projets()).length;
    TestBed.inject(MatDialog).open(ProjetFormulaire, { data: { projet: existant } });
    await vi.waitFor(() => expect((champ('Nom') as HTMLInputElement).value).toBe(existant.nom));
    expect((champ('Client') as HTMLInputElement).value).toBe(existant.client);
    expect((champ('Date de début') as HTMLInputElement).value).toBe(existant.dateDebut);
    expect((champ('Date de fin') as HTMLInputElement).value).toBe(existant.dateFin);

    await saisir('Client', 'Client modifié');
    await enregistrer(); // le nom inchangé ne doit pas être vu comme un doublon de lui-même
    await vi.waitFor(async () => expect((await projets()).find((p) => p.id === existant.id)?.client).toBe('Client modifié'));
    expect((await projets()).length).toBe(total);
  });

  it('F05-C3 erreur : nom obligatoire (nom vide refusé, le dialogue reste ouvert)', async () => {
    await ouvrir(null);
    const avant = (await projets()).length;
    await saisir('Date de début', '2026-03-02');
    await saisir('Date de fin', '2026-04-30');
    await enregistrer();
    await pause(50);
    expect((await projets()).length).toBe(avant);
    expect(dialogueOuvert()).toBe(true);
  });

  it('F05-C3 limite : nom de LONGUEUR_NOM_MAX accepté, au-delà refusé', async () => {
    await ouvrir(null);
    const avant = (await projets()).length;
    await remplirMinimum('x'.repeat(LONGUEUR_NOM_MAX + 1));
    await enregistrer();
    await pause(50);
    expect((await projets()).length).toBe(avant);
    expect(dialogueOuvert()).toBe(true);

    await saisir('Nom', 'y'.repeat(LONGUEUR_NOM_MAX));
    await enregistrer();
    await vi.waitFor(async () => expect((await projets()).length).toBe(avant + 1));
  });

  it('F05-C3 erreur : nom déjà pris par un projet non archivé refusé (insensible à la casse)', async () => {
    await ouvrir(null);
    const existant = (await projets())[0];
    const avant = (await projets()).length;
    await remplirMinimum(existant.nom.toUpperCase());
    await enregistrer();
    await pause(50);
    expect((await projets()).length).toBe(avant);
    expect(dialogueOuvert()).toBe(true);
  });

  it('F05-C3 limite : le nom d\'un projet archivé peut être réutilisé', async () => {
    await ouvrir(null);
    const modele: Partial<Projet> = { ...(await projets())[0] };
    delete modele.id;
    await firstValueFrom(
      TestBed.inject(ProjetService).create({ ...(modele as Omit<Projet, 'id'>), nom: 'Nom réutilisable', statut: 'archive' }),
    );
    const avant = (await projets()).length;
    await remplirMinimum('Nom réutilisable');
    await enregistrer();
    await vi.waitFor(async () => expect((await projets()).length).toBe(avant + 1));
  });

  it('F05-C3 erreur : budget négatif refusé', async () => {
    await ouvrir(null);
    const avant = (await projets()).length;
    await remplirMinimum('Budget négatif');
    await choisir('Type de budget', 'Heures');
    await saisir('Budget', '-5');
    await enregistrer();
    await pause(50);
    expect((await projets()).length).toBe(avant);
    expect(dialogueOuvert()).toBe(true);
  });

  it('F05-C3 limite : description de LONGUEUR_NOTE_MAX acceptée, au-delà refusée', async () => {
    await ouvrir(null);
    const avant = (await projets()).length;
    await remplirMinimum('Description longue');
    await saisir('Description', 'd'.repeat(LONGUEUR_NOTE_MAX + 1));
    await enregistrer();
    await pause(50);
    expect((await projets()).length).toBe(avant);

    await saisir('Description', 'd'.repeat(LONGUEUR_NOTE_MAX));
    await enregistrer();
    await vi.waitFor(async () => expect((await projets()).length).toBe(avant + 1));
  });

  it('F05-C5 date de fin antérieure au début : message exact affiché et projet non créé', async () => {
    await ouvrir(null);
    const avant = (await projets()).length;
    await remplirMinimum('Dates inversées');
    await saisir('Date de début', '2026-05-10');
    await saisir('Date de fin', '2026-05-01');
    await enregistrer();
    await vi.waitFor(() => expect(texteDoc()).toContain(MSG_DATES));
    expect((await projets()).length).toBe(avant);
    expect(dialogueOuvert()).toBe(true);
  });

  it('F05-C5 limite : fin égale au début acceptée, sans message', async () => {
    await ouvrir(null);
    const avant = (await projets()).length;
    await remplirMinimum('Même jour');
    await saisir('Date de début', '2026-05-10');
    await saisir('Date de fin', '2026-05-10');
    await enregistrer();
    await vi.waitFor(async () => expect((await projets()).length).toBe(avant + 1));
    expect(texteDoc()).not.toContain(MSG_DATES);
  });

  it('F05-C3 « Annuler » ferme le dialogue sans rien créer', async () => {
    await ouvrir(null);
    const avant = (await projets()).length;
    await remplirMinimum('Abandonné');
    bouton('Annuler')!.click();
    await vi.waitFor(() => expect(dialogueOuvert()).toBe(false));
    expect((await projets()).length).toBe(avant);
  });
});
