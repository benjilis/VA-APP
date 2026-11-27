import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { firstValueFrom } from 'rxjs';
import { AuthService, MockEntraIdAuthService } from '../../../core/auth/auth.service';
import { MOCK_USERS } from '../../../core/auth/mock-users';
import { Projet } from '../../../core/domain/projet.model';
import { MOCK_LATENCE_MS } from '../../../core/mock/mock-tokens';
import { provideMockServices } from '../../../core/mock/provide-mock-services';
import { JalonService } from '../../../core/services/jalon.service';
import { ModeleService } from '../../../core/services/modele.service';
import { PersonneService } from '../../../core/services/personne.service';
import { PhaseService } from '../../../core/services/phase.service';
import { ProjetService } from '../../../core/services/projet.service';
import { TacheService } from '../../../core/services/tache.service';
import { ProjetFiche } from './projet-fiche';

/*
 * API imposée (ProjetFiche, F29-C2) :
 *  - bouton « Enregistrer comme modèle » (texte exact) dans l'en-tête, visible pour qui a le droit « gerer_modeles »
 *    (Admin, chef de projet), absent pour un Membre.
 *  - au clic : dialogue avec champs [aria-label="Nom du modèle"] et [aria-label="Description"], boutons « Annuler » et « Enregistrer ».
 *  - enregistrement : ModeleService.create(modeleDepuisProjet(...)) ; nom en double → « Un modèle porte déjà ce nom. » (dialogue reste ouvert).
 */
@Component({ selector: 'app-stub', template: '<p>onglet</p>' })
class Stub {}

const ALICE = 0;
const BOB = 1;
const CAMILLE = 2;
const LIBELLE = 'Enregistrer comme modèle';

const norm = (s: string | null | undefined): string => (s ?? '').replace(/[\s  ]+/g, ' ').trim();
const pause = (ms = 0): Promise<void> => new Promise((r) => setTimeout(r, ms));
const bouton = (libelle: string): HTMLButtonElement | undefined =>
  Array.from(document.querySelectorAll('button')).find((b) => norm(b.getAttribute('aria-label') ?? b.textContent) === libelle);
const champ = (libelle: string): HTMLInputElement => document.querySelector<HTMLInputElement>(`[aria-label="${libelle}"]`)!;
async function saisir(libelle: string, valeur: string): Promise<void> {
  const el = champ(libelle);
  el.value = valeur;
  el.dispatchEvent(new Event('input', { bubbles: true }));
  el.dispatchEvent(new Event('blur', { bubbles: true }));
  await pause();
}

/** Projet de Camille qui a phases et tâches ; ouvre sa fiche avec le compte donné. */
async function ouvrir(compte: number): Promise<{ projet: Projet; el: HTMLElement }> {
  localStorage.clear();
  sessionStorage.clear();
  TestBed.configureTestingModule({
    providers: [
      provideRouter([
        {
          path: 'projets/:id',
          component: ProjetFiche,
          children: ['', 'plan', 'taches', 'budget', 'baseline', 'rapport'].map((path) => ({ path, component: Stub })),
        },
        { path: 'projets', component: Stub },
      ]),
      provideMockServices(),
      { provide: MOCK_LATENCE_MS, useValue: 0 },
      { provide: AuthService, useClass: MockEntraIdAuthService },
    ],
  });
  TestBed.inject(AuthService).login(MOCK_USERS[compte].objectId);
  const personnes = await firstValueFrom(TestBed.inject(PersonneService).list());
  const camille = personnes.find((p) => p.email === MOCK_USERS[CAMILLE].email)!;
  const phases = await firstValueFrom(TestBed.inject(PhaseService).list());
  const taches = await firstValueFrom(TestBed.inject(TacheService).list());
  const projets = await firstValueFrom(TestBed.inject(ProjetService).list());
  const projet = projets.find(
    (p) => p.chefDeProjetId === camille.id && phases.some((x) => x.projetId === p.id) && taches.some((t) => t.projetId === p.id),
  );
  if (!projet) throw new Error('Jeu de démo : aucun projet de Camille avec phases et tâches');
  const h = await RouterTestingHarness.create();
  await h.navigateByUrl(`/projets/${projet.id}`);
  const el = h.routeNativeElement as HTMLElement;
  document.body.appendChild(el);
  await vi.waitFor(() => expect(norm(el.textContent)).toContain(projet.nom));
  return { projet, el };
}

const modeles = (): Promise<import('../../../core/domain/modele.model').ModeleProjet[]> =>
  firstValueFrom(TestBed.inject(ModeleService).list());

describe('ProjetFiche : « Enregistrer comme modèle » (F29-C2)', () => {
  afterEach(() => {
    TestBed.inject(MatDialog).closeAll();
    TestBed.resetTestingModule();
    document.body.innerHTML = '';
    localStorage.clear();
    sessionStorage.clear();
  });

  it('F29-C2 F24 le bouton est visible pour Alice (Admin)', async () => {
    const { el } = await ouvrir(ALICE);
    expect(Array.from(el.querySelectorAll('button')).some((b) => norm(b.textContent) === LIBELLE)).toBe(true);
  });

  it('F29-C2 F24 le bouton est visible pour Camille, cheffe du projet', async () => {
    const { el } = await ouvrir(CAMILLE);
    expect(Array.from(el.querySelectorAll('button')).some((b) => norm(b.textContent) === LIBELLE)).toBe(true);
  });

  it('F29-C2 F24 le bouton est absent pour Bob (Membre)', async () => {
    const { el } = await ouvrir(BOB);
    expect(Array.from(el.querySelectorAll('button')).some((b) => norm(b.textContent) === LIBELLE)).toBe(false);
  });

  it('F29-C2 le clic ouvre un dialogue avec « Nom du modèle », « Description », « Annuler » et « Enregistrer »', async () => {
    await ouvrir(ALICE);
    bouton(LIBELLE)!.click();
    await vi.waitFor(() => expect(document.querySelector('[aria-label="Nom du modèle"]')).not.toBeNull());
    expect(champ('Description')).not.toBeNull();
    expect(bouton('Annuler')).toBeDefined();
    expect(bouton('Enregistrer')).toBeDefined();
  });

  it('F29-C2 enregistrer crée un modèle avec phases, jalons et tâches du projet, sans personne ni date', async () => {
    const { projet } = await ouvrir(ALICE);
    const avant = (await modeles()).length;
    const phases = (await firstValueFrom(TestBed.inject(PhaseService).list())).filter((p) => p.projetId === projet.id);
    const jalons = (await firstValueFrom(TestBed.inject(JalonService).list())).filter((j) => j.projetId === projet.id);
    const taches = (await firstValueFrom(TestBed.inject(TacheService).list())).filter((t) => t.projetId === projet.id);
    bouton(LIBELLE)!.click();
    await vi.waitFor(() => expect(champ('Nom du modèle')).not.toBeNull());
    await saisir('Nom du modèle', 'Mon nouveau modèle');
    await saisir('Description', 'Issu de la fiche');
    bouton('Enregistrer')!.click();
    await vi.waitFor(async () => expect((await modeles()).length).toBe(avant + 1));
    const m = (await modeles()).find((x) => x.nom === 'Mon nouveau modèle')!;
    expect(m.description).toBe('Issu de la fiche');
    expect(m.phases.length).toBe(phases.length);
    expect(m.jalons.length).toBe(jalons.length);
    expect(m.taches.length).toBe(taches.length);
    expect(m.taches.reduce((s, t) => s + t.predecesseurCles.length, 0)).toBe(taches.reduce((s, t) => s + t.predecesseurIds.length, 0));
    const json = JSON.stringify(m);
    expect(json).not.toMatch(/\d{4}-\d{2}-\d{2}/);
    expect(json).not.toContain('personneId');
    await vi.waitFor(() => expect(document.querySelector('[aria-label="Nom du modèle"]')).toBeNull());
  });

  it('F29-C6 un nom déjà pris (casse et accents ignorés) affiche « Un modèle porte déjà ce nom. »', async () => {
    await ouvrir(ALICE);
    await firstValueFrom(TestBed.inject(ModeleService).create({
      nom: 'Déjà là', description: '', dureeJours: 1, phases: [], jalons: [], taches: [],
    }));
    const avant = (await modeles()).length;
    bouton(LIBELLE)!.click();
    await vi.waitFor(() => expect(champ('Nom du modèle')).not.toBeNull());
    await saisir('Nom du modèle', 'DEJA LA');
    bouton('Enregistrer')!.click();
    await vi.waitFor(() => expect(norm(document.body.textContent)).toContain('Un modèle porte déjà ce nom.'));
    expect((await modeles()).length).toBe(avant);
    expect(champ('Nom du modèle')).not.toBeNull();
  });

  it('F29-C1 un nom vide est refusé, aucun modèle créé', async () => {
    await ouvrir(ALICE);
    const avant = (await modeles()).length;
    bouton(LIBELLE)!.click();
    await vi.waitFor(() => expect(champ('Nom du modèle')).not.toBeNull());
    await saisir('Nom du modèle', '  ');
    bouton('Enregistrer')!.click();
    await pause(30);
    expect((await modeles()).length).toBe(avant);
    expect(champ('Nom du modèle')).not.toBeNull();
  });

  it('F29-C2 « Annuler » ferme sans créer de modèle', async () => {
    await ouvrir(ALICE);
    const avant = (await modeles()).length;
    bouton(LIBELLE)!.click();
    await vi.waitFor(() => expect(champ('Nom du modèle')).not.toBeNull());
    await saisir('Nom du modèle', 'Abandonné');
    bouton('Annuler')!.click();
    await vi.waitFor(() => expect(document.querySelector('[aria-label="Nom du modèle"]')).toBeNull());
    expect((await modeles()).length).toBe(avant);
  });
});
