import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { provideRouter } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { AuthService, MockEntraIdAuthService } from '../../../core/auth/auth.service';
import { MOCK_USERS } from '../../../core/auth/mock-users';
import { Projet } from '../../../core/domain/projet.model';
import { MOCK_LATENCE_MS } from '../../../core/mock/mock-tokens';
import { provideMockServices } from '../../../core/mock/provide-mock-services';
import { PersonneService } from '../../../core/services/personne.service';
import { ProjetService } from '../../../core/services/projet.service';
import { ProjetsListe } from './projets-liste';

@Component({ selector: 'app-stub', template: '' })
class Stub {}

/*
 * F24 sur la page Projets. SÉLECTEUR NOUVEAU : [data-testid="budget"] dans chaque ligne [data-testid="projet"] (cellule budget).
 * Existants : [data-testid="projet"], [data-testid="pourcentage"], bouton « Nouveau projet », champ « Chef de projet ».
 */
const ALICE = 0;
const BOB = 1;
const CAMILLE = 2;
const P_MONTANT = 'Application mobile de suivi de livraisons'; // budget montant 96000, chef : Camille
const P_HEURES = 'Refonte du site e-commerce Delorme'; // budget heures 1400, chef : Alice

const norm = (s: string | null | undefined): string => (s ?? '').replace(/\s+/g, ' ').trim();
const sansEspaces = (s: string | null | undefined): string => (s ?? '').replace(/\s+/g, '');
const pause = (ms = 0): Promise<void> => new Promise((r) => setTimeout(r, ms));
const lignes = (): HTMLElement[] => Array.from(document.querySelectorAll<HTMLElement>('[data-testid="projet"]'));
const ligne = (nom: string): HTMLElement => {
  const l = lignes().find((x) => norm(x.textContent).includes(nom));
  if (!l) throw new Error(`Ligne introuvable : ${nom}`);
  return l;
};
const boutonNouveau = (): HTMLButtonElement | undefined =>
  Array.from(document.querySelectorAll('button')).find((b) => norm(b.textContent).includes('Nouveau projet'));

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

async function ouvrir(compte: number): Promise<void> {
  TestBed.inject(AuthService).login(MOCK_USERS[compte].objectId);
  const fixture = TestBed.createComponent(ProjetsListe);
  document.body.appendChild(fixture.nativeElement);
  await fixture.whenStable();
  await vi.waitFor(() => expect(lignes().length).toBeGreaterThan(0));
  await pause(20);
}

const projets = (): Promise<Projet[]> => firstValueFrom(TestBed.inject(ProjetService).list());

describe('ProjetsListe : droits F24', () => {
  beforeEach(() => {
    sessionStorage.clear();
    localStorage.clear();
    TestBed.configureTestingModule({
      imports: [ProjetsListe],
      providers: [
        provideRouter([{ path: 'projets/:id', component: Stub }, { path: 'projets', component: Stub }]),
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

  it('F24-C4 Membre : pas de bouton « Nouveau projet » (la liste reste affichée)', async () => {
    await ouvrir(BOB);
    expect(boutonNouveau()).toBeUndefined();
    expect(lignes().length).toBeGreaterThan(0);
  });

  it('F24-C4 Membre : la cellule budget d\'un projet à budget montant affiche « — » (le montant n\'apparaît nulle part dans la ligne)', async () => {
    await ouvrir(BOB);
    const l = ligne(P_MONTANT);
    expect(norm(l.querySelector('[data-testid="budget"]')?.textContent)).toBe('—');
    expect(sansEspaces(l.textContent)).not.toContain('96000');
  });

  it('F24-C4 Membre : le pourcentage de budget planifié reste affiché pour le projet à budget montant', async () => {
    await ouvrir(BOB);
    expect(sansEspaces(ligne(P_MONTANT).querySelector('[data-testid="pourcentage"]')?.textContent)).toMatch(/^\d+%$/);
  });

  it('F24-C4 Membre : un budget en heures reste affiché normalement (seuls les montants sont masqués)', async () => {
    await ouvrir(BOB);
    expect(sansEspaces(ligne(P_HEURES).textContent)).toContain('1400');
  });

  it('F24-C3 Cheffe : le bouton « Nouveau projet » est présent', async () => {
    await ouvrir(CAMILLE);
    expect(boutonNouveau()).toBeDefined();
  });

  it('F24-C3 Cheffe : les montants restent visibles (budget montant affiché, pas « — »)', async () => {
    await ouvrir(CAMILLE);
    const l = ligne(P_MONTANT);
    expect(sansEspaces(l.querySelector('[data-testid="budget"]')?.textContent)).toContain('96000');
    expect(sansEspaces(ligne(P_HEURES).querySelector('[data-testid="budget"]')?.textContent)).toContain('1400');
  });

  it('F24-C3 Cheffe : à la création, le champ « Chef de projet » est prérempli avec sa fiche', async () => {
    await ouvrir(CAMILLE);
    boutonNouveau()!.click();
    await vi.waitFor(() => expect(document.querySelector('mat-dialog-container, .mat-mdc-dialog-container')).not.toBeNull());
    await pause(30);
    expect(norm(champ('Chef de projet').textContent)).toContain('Camille Lefèvre');
  });

  it('F24-C3 Cheffe : le projet créé a chefDeProjetId = sa fiche Personne', async () => {
    await ouvrir(CAMILLE);
    const camille = (await firstValueFrom(TestBed.inject(PersonneService).list())).find((p) => p.nom === 'Camille Lefèvre')!;
    boutonNouveau()!.click();
    await vi.waitFor(() => expect(document.querySelector('mat-dialog-container, .mat-mdc-dialog-container')).not.toBeNull());
    await pause(30);
    await saisir('Nom', 'Projet créé par Camille');
    await saisir('Date de début', '2026-03-02');
    await saisir('Date de fin', '2026-04-30');
    const enregistrer = Array.from(document.querySelectorAll('button')).find((b) => norm(b.textContent) === 'Enregistrer')!;
    expect(enregistrer.disabled).toBe(false);
    enregistrer.click();
    await vi.waitFor(async () => expect((await projets()).some((p) => p.nom === 'Projet créé par Camille')).toBe(true));
    expect((await projets()).find((p) => p.nom === 'Projet créé par Camille')!.chefDeProjetId).toBe(camille.id);
  });

  it('F24-C1 Admin : « Nouveau projet » présent et montants visibles sur tous les projets', async () => {
    await ouvrir(ALICE);
    expect(boutonNouveau()).toBeDefined();
    expect(sansEspaces(ligne(P_MONTANT).querySelector('[data-testid="budget"]')?.textContent)).toContain('96000');
    expect(sansEspaces(ligne(P_HEURES).querySelector('[data-testid="budget"]')?.textContent)).toContain('1400');
  });
});
