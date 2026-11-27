import { TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { provideRouter } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { AuthService, MockEntraIdAuthService } from '../../core/auth/auth.service';
import { MOCK_USERS } from '../../core/auth/mock-users';
import { ModeleProjet } from '../../core/domain/modele.model';
import { MOCK_LATENCE_MS } from '../../core/mock/mock-tokens';
import { provideMockServices } from '../../core/mock/provide-mock-services';
import { ModeleService } from '../../core/services/modele.service';
import { ModelesPage } from './modeles';

/*
 * API imposée (ModelesPage, F29-C4) :
 *  - une ligne par modèle : [data-testid="modele"] contenant le nom, et les éléments
 *    [data-testid="modele-nb-phases"], [data-testid="modele-nb-jalons"], [data-testid="modele-nb-taches"], [data-testid="modele-duree"]
 *    dont le texte contient le nombre (durée en jours).
 *  - aperçu : un clic sur le bouton [data-testid="modele-nom"] de la ligne affiche [data-testid="modele-apercu"]
 *    avec les noms des phases, jalons et tâches du modèle.
 *  - boutons « Renommer » et « Supprimer » (texte exact ou aria-label commençant par ce mot) dans chaque ligne, absents sans droit « gerer_modeles ».
 *  - Renommer : dialogue avec champ [aria-label="Nom du modèle"] prérempli, boutons « Annuler » et « Enregistrer » ;
 *    doublon → « Un modèle porte déjà ce nom. ».
 *  - Supprimer : confirmer() avec le message « Supprimer le modèle « <nom> » ? » puis bouton « Confirmer ».
 */
const ALICE = 0;
const BOB = 1;
const CAMILLE = 2;

const norm = (s: string | null | undefined): string => (s ?? '').replace(/[\s  ]+/g, ' ').trim();
const pause = (ms = 0): Promise<void> => new Promise((r) => setTimeout(r, ms));
const lignes = (): HTMLElement[] => Array.from(document.querySelectorAll<HTMLElement>('[data-testid="modele"]'));
const ligne = (nom: string): HTMLElement => {
  const l = lignes().find((x) => norm(x.textContent).includes(nom));
  if (!l) throw new Error(`Ligne introuvable : ${nom}`);
  return l;
};
const boutonDans = (racine: ParentNode, mot: string): HTMLButtonElement | undefined =>
  Array.from(racine.querySelectorAll('button')).find((b) => {
    const t = norm(b.getAttribute('aria-label') ?? b.textContent);
    return t === mot || t.startsWith(`${mot} `);
  });
const boutonDoc = (libelle: string): HTMLButtonElement | undefined =>
  Array.from(document.querySelectorAll('button')).find((b) => norm(b.textContent) === libelle);

const modele = (nom: string, o: Partial<ModeleProjet> = {}): Omit<ModeleProjet, 'id'> => ({
  nom, description: '', dureeJours: 90,
  phases: [
    { cle: 'a', nom: 'Cadrage', couleur: '#111111', decalageJours: 0, dureeJours: 30, budgetHeures: null },
    { cle: 'b', nom: 'Réalisation', couleur: '#222222', decalageJours: 30, dureeJours: 30, budgetHeures: null },
    { cle: 'c', nom: 'Recette', couleur: '#333333', decalageJours: 60, dureeJours: 30, budgetHeures: null },
    { cle: 'd', nom: 'Déploiement', couleur: '#444444', decalageJours: 80, dureeJours: 10, budgetHeures: null },
  ],
  jalons: [{ nom: 'Jalon alpha', decalageJours: 29 }, { nom: 'Jalon bêta', decalageJours: 59 }],
  taches: [
    { cle: 'x1', nom: 'Tâche un', phaseCle: 'a', decalageJours: 0, dureeJours: 5, heuresEstimees: 8, predecesseurCles: [] },
    { cle: 'x2', nom: 'Tâche deux', phaseCle: 'b', decalageJours: 5, dureeJours: 5, heuresEstimees: 8, predecesseurCles: ['x1'] },
    { cle: 'x3', nom: 'Tâche trois', phaseCle: 'b', decalageJours: 10, dureeJours: 5, heuresEstimees: 8, predecesseurCles: ['x2'] },
    { cle: 'x4', nom: 'Tâche quatre', phaseCle: 'c', decalageJours: 60, dureeJours: 5, heuresEstimees: 8, predecesseurCles: [] },
    { cle: 'x5', nom: 'Tâche cinq', phaseCle: 'c', decalageJours: 65, dureeJours: 5, heuresEstimees: 8, predecesseurCles: ['x4'] },
    { cle: 'x6', nom: 'Tâche six', phaseCle: 'd', decalageJours: 80, dureeJours: 5, heuresEstimees: 8, predecesseurCles: ['x5'] },
    { cle: 'x7', nom: 'Tâche sept', phaseCle: null, decalageJours: 85, dureeJours: 5, heuresEstimees: 8, predecesseurCles: [] },
  ],
  ...o,
});

async function ouvrir(compte: number): Promise<void> {
  localStorage.clear();
  sessionStorage.clear();
  TestBed.configureTestingModule({
    imports: [ModelesPage],
    providers: [
      provideRouter([]),
      provideMockServices(),
      { provide: MOCK_LATENCE_MS, useValue: 0 },
      { provide: AuthService, useClass: MockEntraIdAuthService },
    ],
  });
  TestBed.inject(AuthService).login(MOCK_USERS[compte].objectId);
  const svc = TestBed.inject(ModeleService);
  for (const m of await firstValueFrom(svc.list())) await firstValueFrom(svc.delete(m.id));
  await firstValueFrom(svc.create(modele('Alpha')));
  await firstValueFrom(svc.create(modele('Bravo', { dureeJours: 45, taches: [], jalons: [{ nom: 'Seul', decalageJours: 1 }] })));
  const fixture = TestBed.createComponent(ModelesPage);
  document.body.appendChild(fixture.nativeElement);
  await fixture.whenStable();
  await vi.waitFor(() => expect(lignes().length).toBe(2));
}

describe('ModelesPage (/modeles)', () => {
  afterEach(() => {
    TestBed.inject(MatDialog).closeAll();
    TestBed.resetTestingModule();
    document.body.innerHTML = '';
    localStorage.clear();
    sessionStorage.clear();
  });

  it('F29-C4 liste un [data-testid="modele"] par modèle avec son nom', async () => {
    await ouvrir(ALICE);
    expect(lignes().map((l) => norm(l.textContent))).toEqual([expect.stringContaining('Alpha'), expect.stringContaining('Bravo')]);
  });

  it('F29-C4 affiche nombre de phases, de jalons, de tâches et durée', async () => {
    await ouvrir(ALICE);
    const a = ligne('Alpha');
    expect(norm(a.querySelector('[data-testid="modele-nb-phases"]')?.textContent)).toMatch(/\b4\b/);
    expect(norm(a.querySelector('[data-testid="modele-nb-jalons"]')?.textContent)).toMatch(/\b2\b/);
    expect(norm(a.querySelector('[data-testid="modele-nb-taches"]')?.textContent)).toMatch(/\b7\b/);
    expect(norm(a.querySelector('[data-testid="modele-duree"]')?.textContent)).toMatch(/\b90\b/);
  });

  it('F29-C4 cas limite : modèle sans tâche affiche 0 tâche', async () => {
    await ouvrir(ALICE);
    expect(norm(ligne('Bravo').querySelector('[data-testid="modele-nb-taches"]')?.textContent)).toMatch(/\b0\b/);
    expect(norm(ligne('Bravo').querySelector('[data-testid="modele-duree"]')?.textContent)).toMatch(/\b45\b/);
  });

  it('F29-C4 aperçu de la structure au clic sur le nom', async () => {
    await ouvrir(ALICE);
    expect(document.querySelector('[data-testid="modele-apercu"]')).toBeNull();
    ligne('Alpha').querySelector<HTMLElement>('[data-testid="modele-nom"]')!.click();
    await vi.waitFor(() => expect(document.querySelector('[data-testid="modele-apercu"]')).not.toBeNull());
    const t = norm(document.querySelector('[data-testid="modele-apercu"]')!.textContent);
    for (const n of ['Cadrage', 'Réalisation', 'Recette', 'Déploiement', 'Jalon alpha', 'Jalon bêta', 'Tâche un', 'Tâche sept']) {
      expect(t, n).toContain(n);
    }
  });

  for (const [compte, nom] of [[ALICE, 'Alice (Admin)'], [CAMILLE, 'Camille (cheffe de projet)']] as const) {
    it(`F29-C4 F24 « Renommer » et « Supprimer » visibles pour ${nom}`, async () => {
      await ouvrir(compte);
      for (const l of lignes()) {
        expect(boutonDans(l, 'Renommer'), 'Renommer').toBeDefined();
        expect(boutonDans(l, 'Supprimer'), 'Supprimer').toBeDefined();
      }
    });
  }

  it('F29-C4 F24 Bob (Membre) lit la liste sans « Renommer » ni « Supprimer »', async () => {
    await ouvrir(BOB);
    expect(lignes().length).toBe(2);
    for (const l of lignes()) {
      expect(boutonDans(l, 'Renommer')).toBeUndefined();
      expect(boutonDans(l, 'Supprimer')).toBeUndefined();
    }
  });

  it('F29-C4 « Supprimer » demande « Supprimer le modèle « Alpha » ? » puis supprime après confirmation', async () => {
    await ouvrir(ALICE);
    boutonDans(ligne('Alpha'), 'Supprimer')!.click();
    await vi.waitFor(() => expect(norm(document.body.textContent)).toContain('Supprimer le modèle « Alpha » ?'));
    boutonDoc('Confirmer')!.click();
    await vi.waitFor(() => expect(lignes().length).toBe(1));
    const restants = await firstValueFrom(TestBed.inject(ModeleService).list());
    expect(restants.map((m) => m.nom)).toEqual(['Bravo']);
  });

  it('F29-C4 cas limite : annuler la confirmation conserve le modèle', async () => {
    await ouvrir(ALICE);
    boutonDans(ligne('Alpha'), 'Supprimer')!.click();
    await vi.waitFor(() => expect(norm(document.body.textContent)).toContain('Supprimer le modèle « Alpha » ?'));
    boutonDoc('Annuler')!.click();
    await pause(20);
    expect(lignes().length).toBe(2);
    expect((await firstValueFrom(TestBed.inject(ModeleService).list())).length).toBe(2);
  });

  async function ouvrirRenommage(nom: string): Promise<HTMLInputElement> {
    boutonDans(ligne(nom), 'Renommer')!.click();
    await vi.waitFor(() => expect(document.querySelector('[aria-label="Nom du modèle"]')).not.toBeNull());
    return document.querySelector<HTMLInputElement>('[aria-label="Nom du modèle"]')!;
  }
  async function saisirNom(el: HTMLInputElement, v: string): Promise<void> {
    el.value = v;
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('blur', { bubbles: true }));
    await pause();
  }

  it('F29-C4 « Renommer » ouvre un dialogue prérempli et enregistre le nouveau nom', async () => {
    await ouvrir(ALICE);
    const champ = await ouvrirRenommage('Alpha');
    expect(champ.value).toBe('Alpha');
    await saisirNom(champ, 'Gamma');
    boutonDoc('Enregistrer')!.click();
    await vi.waitFor(async () => {
      const noms = (await firstValueFrom(TestBed.inject(ModeleService).list())).map((m) => m.nom);
      expect(noms).toContain('Gamma');
      expect(noms).not.toContain('Alpha');
    });
    await vi.waitFor(() => expect(lignes().map((l) => norm(l.textContent)).join('|')).toContain('Gamma'));
  });

  it('F29-C6 renommer avec le nom d\'un autre modèle (casse et accents ignorés) affiche « Un modèle porte déjà ce nom. »', async () => {
    await ouvrir(ALICE);
    const champ = await ouvrirRenommage('Alpha');
    await saisirNom(champ, 'BRAVO');
    boutonDoc('Enregistrer')!.click();
    await vi.waitFor(() => expect(norm(document.body.textContent)).toContain('Un modèle porte déjà ce nom.'));
    const noms = (await firstValueFrom(TestBed.inject(ModeleService).list())).map((m) => m.nom);
    expect(noms).toContain('Alpha');
  });

  it('F29-C4 cas limite : renommer avec son propre nom (autre casse) est accepté', async () => {
    await ouvrir(ALICE);
    const champ = await ouvrirRenommage('Alpha');
    await saisirNom(champ, 'ALPHA');
    boutonDoc('Enregistrer')!.click();
    await vi.waitFor(async () => {
      expect((await firstValueFrom(TestBed.inject(ModeleService).list())).map((m) => m.nom)).toContain('ALPHA');
    });
  });

  it('F29-C1 renommer avec un nom vide est refusé', async () => {
    await ouvrir(ALICE);
    const champ = await ouvrirRenommage('Alpha');
    await saisirNom(champ, '   ');
    boutonDoc('Enregistrer')!.click();
    await pause(30);
    expect((await firstValueFrom(TestBed.inject(ModeleService).list())).map((m) => m.nom)).toContain('Alpha');
    expect(document.querySelector('[aria-label="Nom du modèle"]')).not.toBeNull();
  });
});
