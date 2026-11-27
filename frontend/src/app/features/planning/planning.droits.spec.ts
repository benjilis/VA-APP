import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { By } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';
import { firstValueFrom, of } from 'rxjs';
import { AuthService, MockEntraIdAuthService } from '../../core/auth/auth.service';
import { MOCK_USERS } from '../../core/auth/mock-users';
import { Id, IsoDate } from '../../core/domain/commun.model';
import { Affectation } from '../../core/domain/planning.model';
import { Projet } from '../../core/domain/projet.model';
import { MOCK_LATENCE_MS } from '../../core/mock/mock-tokens';
import { provideMockServices } from '../../core/mock/provide-mock-services';
import { AffectationService } from '../../core/services/affectation.service';
import { PersonneService } from '../../core/services/personne.service';
import { ProjetService } from '../../core/services/projet.service';
import { CongeFormulaire } from '../conges/conge-formulaire';
import { AffectationFormulaire } from './affectation/affectation-formulaire';
import { SelectionPlanning } from './deplacement/selection-planning';
import { PlanningGrille } from './grille/planning-grille';
import { PlanningPage } from './planning';

/*
 * F24 appliqué à la page Planning. Sélecteurs / comportements NOUVEAUX imposés :
 *  - [data-testid="bloc-affectation"] porte data-modifiable="true" | "false" (droit 'modifier_projet' sur le projet du bloc)
 *  - bloc non modifiable : pas de [data-testid="poignee-redimensionnement"], pas de glisser-déposer, clic sans effet
 *  - page : celluleClic / affectationClic (sans Ctrl) n'ouvrent rien sans droit ; deplacement, redimensionnement et
 *    confirmerProvisoire émis de force ne déclenchent aucun AffectationService.update sur un bloc non modifiable
 *  - menu contextuel d'un bloc non modifiable : ni « Confirmer » ni « Modifier l'affectation »
 *  - menu contextuel de cellule : « Ajouter un congé » seulement sur la ligne de l'utilisateur ou pour l'Admin
 *  - ajouterConge émis de force pour une autre personne : pas de CongeFormulaire hors Admin
 *  - « Décaler la sélection… » jamais affiché pour un Membre
 */

const AUJOURDHUI = new Date(2026, 10, 26);
const norm = (s: string | null | undefined): string => (s ?? '').replace(/\s+/g, ' ').trim();

describe('PlanningPage : droits (F24)', () => {
  let fixture: ComponentFixture<PlanningPage>;
  let racine: HTMLElement;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let ouvrir: any;
  let projetCamille: Projet;
  let projetAutre: Projet;
  let personneLigne: Id; // personne portant les blocs (ni Alice, ni Bob, ni Camille)
  let bobId: Id;
  let camilleId: Id;
  let aliceId: Id;

  const tous = (testid: string, parent: Element = racine): HTMLElement[] =>
    Array.from(parent.querySelectorAll<HTMLElement>(`[data-testid="${testid}"]`));
  const stable = async (): Promise<void> => {
    for (let i = 0; i < 4; i++) {
      await new Promise<void>((r) => setTimeout(r, 0));
      await fixture.whenStable();
      fixture.detectChanges();
    }
  };
  const grille = (): PlanningGrille =>
    fixture.debugElement.query(By.directive(PlanningGrille)).componentInstance as PlanningGrille;
  const bloc = (id: Id): HTMLElement => {
    const b = tous('bloc-affectation').find((x) => x.dataset['affectationId'] === id);
    expect(b, `bloc ${id}`).toBeTruthy();
    return b!;
  };
  const ligne = (personneId: Id): HTMLElement =>
    tous('ligne-personne').find((l) => l.dataset['personneId'] === personneId)!;
  const cellule = (personneId: Id, date: IsoDate): HTMLElement =>
    tous('cellule', ligne(personneId)).find((c) => c.dataset['date'] === date)!;
  const service = (): AffectationService => TestBed.inject(AffectationService);
  const lire = (id: Id): Promise<Affectation | undefined> => firstValueFrom(service().get(id));
  const viderOverlay = (): void => {
    document.querySelectorAll('.cdk-overlay-container').forEach((o) => (o.innerHTML = ''));
  };

  async function creerAff(
    projet: Projet,
    date: IsoDate,
    statut: 'confirmee' | 'provisoire' = 'confirmee',
  ): Promise<Affectation> {
    const a = await firstValueFrom(
      service().create({
        personneId: personneLigne, projetId: projet.id, phaseId: null, tacheId: null, libelle: null,
        dateDebut: date, dateFin: date, heuresParJour: 2, statut, note: '',
      }),
    );
    await stable();
    return a;
  }

  async function menuContextuel(el: HTMLElement): Promise<string[]> {
    el.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 10, clientY: 10 }));
    await stable();
    return Array.from(document.body.querySelectorAll<HTMLElement>('[role="menuitem"]')).map((i) => norm(i.textContent));
  }

  /** Démarre la page connectée avec MOCK_USERS[index]. */
  async function demarrer(index: number): Promise<void> {
    TestBed.inject(AuthService).login(MOCK_USERS[index].objectId);
    const personnes = (await firstValueFrom(TestBed.inject(PersonneService).list())).filter((p) => !p.archive);
    const parEmail = (email: string): Id => personnes.find((p) => p.email === email)!.id;
    aliceId = parEmail(MOCK_USERS[0].email);
    bobId = parEmail(MOCK_USERS[1].email);
    camilleId = parEmail(MOCK_USERS[2].email);
    personneLigne = personnes.find((p) => ![aliceId, bobId, camilleId].includes(p.id))!.id;
    const projets = (await firstValueFrom(TestBed.inject(ProjetService).list())).filter((p) => p.statut !== 'archive');
    projetCamille = projets.find((p) => p.chefDeProjetId === camilleId)!;
    projetAutre = projets.find((p) => p.chefDeProjetId !== camilleId)!;
    fixture = TestBed.createComponent(PlanningPage);
    racine = fixture.nativeElement as HTMLElement;
    await stable();
  }

  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    vi.useFakeTimers({ now: AUJOURDHUI, toFake: ['Date'] });
    TestBed.configureTestingModule({
      imports: [PlanningPage],
      providers: [
        provideRouter([]),
        provideMockServices(),
        { provide: MOCK_LATENCE_MS, useValue: 0 },
        { provide: AuthService, useClass: MockEntraIdAuthService },
      ],
    });
    ouvrir = vi.spyOn(TestBed.inject(MatDialog), 'open');
    ouvrir.mockImplementation(() => ({ afterClosed: () => of(undefined) }));
  });

  afterEach(() => {
    TestBed.inject(SelectionPlanning).vider();
    viderOverlay();
    vi.useRealTimers();
    vi.restoreAllMocks();
    localStorage.clear();
    sessionStorage.clear();
  });

  describe('F24-C4 Membre (Bob)', () => {
    beforeEach(() => demarrer(1));

    it('F24-C4 un clic sur une cellule vide n\'ouvre aucun dialogue', async () => {
      cellule(personneLigne, '2026-11-27').click();
      await stable();
      expect(ouvrir).not.toHaveBeenCalled();
    });

    it('F24-C4 un clic sur un bloc n\'ouvre aucun dialogue de modification', async () => {
      const a = await creerAff(projetAutre, '2026-11-24');
      bloc(a.id).click();
      await stable();
      expect(ouvrir).not.toHaveBeenCalled();
    });

    it('F24-C4 aucun bloc n\'est modifiable : data-modifiable="false", sans poignée de redimensionnement', async () => {
      const a1 = await creerAff(projetAutre, '2026-11-24');
      const a2 = await creerAff(projetCamille, '2026-11-25');
      for (const a of [a1, a2]) {
        expect(bloc(a.id).dataset['modifiable']).toBe('false');
        expect(tous('poignee-redimensionnement', bloc(a.id))).toHaveLength(0);
      }
      expect(tous('bloc-affectation').every((b) => b.dataset['modifiable'] === 'false')).toBe(true);
      expect(tous('poignee-redimensionnement')).toHaveLength(0);
    });

    it('F24-C4 le menu contextuel d\'un bloc provisoire n\'offre pas « Confirmer » (ni « Modifier l\'affectation »)', async () => {
      const a = await creerAff(projetAutre, '2026-11-24', 'provisoire');
      const items = await menuContextuel(bloc(a.id));
      expect(items.some((i) => i.includes('Confirmer'))).toBe(false);
      expect(items.some((i) => i.includes('Modifier l\'affectation'))).toBe(false);
    });

    it('F24-C4 un deplacement émis de force par la grille ne provoque aucun update', async () => {
      const a = await creerAff(projetAutre, '2026-11-24');
      const maj = vi.spyOn(service(), 'update');
      grille().deplacement.emit({ affectation: a, jours: 2, personneId: null });
      grille().deplacement.emit({ affectation: a, jours: 0, personneId: bobId });
      await stable();
      expect(maj).not.toHaveBeenCalled();
      expect(await lire(a.id)).toMatchObject({ dateDebut: '2026-11-24', personneId: personneLigne });
    });

    it('F24-C4 un redimensionnement ou une confirmation émis de force ne provoquent aucun update', async () => {
      const a = await creerAff(projetAutre, '2026-11-24');
      const p = await creerAff(projetAutre, '2026-11-25', 'provisoire');
      const maj = vi.spyOn(service(), 'update');
      grille().redimensionnement.emit({ affectation: a, nouvelleFin: '2026-11-27' });
      grille().confirmerProvisoire.emit(p);
      await stable();
      expect(maj).not.toHaveBeenCalled();
      expect(await lire(a.id)).toMatchObject({ dateFin: '2026-11-24' });
      expect((await lire(p.id))!.statut).toBe('provisoire');
    });

    it('F24-C4 le bouton « Décaler la sélection… » n\'apparaît jamais, même après un Ctrl+clic sur un bloc', async () => {
      const a = await creerAff(projetAutre, '2026-11-24');
      bloc(a.id).dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, ctrlKey: true }));
      await stable();
      expect(tous('btn-decaler-selection')).toHaveLength(0);
    });

    it('F24-C4 « Ajouter un congé » est proposé sur sa propre ligne', async () => {
      const items = await menuContextuel(cellule(bobId, '2026-11-27'));
      expect(items.some((i) => i.includes('Ajouter un congé'))).toBe(true);
    });

    it('F24-C4 « Ajouter un congé » n\'est pas proposé sur la ligne d\'une autre personne', async () => {
      const items = await menuContextuel(cellule(personneLigne, '2026-11-27'));
      expect(items.some((i) => i.includes('Ajouter un congé'))).toBe(false);
    });

    it('F24-C6 un ajouterConge émis de force pour une autre personne n\'ouvre pas le formulaire de congé', async () => {
      grille().ajouterConge.emit({ personneId: personneLigne, date: '2026-11-27' });
      await stable();
      expect(ouvrir.mock.calls.some((c: unknown[]) => c[0] === CongeFormulaire)).toBe(false);
    });
  });

  describe('F24-C3 Cheffe de projet (Camille)', () => {
    beforeEach(() => demarrer(2));

    it('F24-C3 les blocs de ses projets sont modifiables, ceux des autres projets ne le sont pas', async () => {
      const mien = await creerAff(projetCamille, '2026-11-24');
      const autre = await creerAff(projetAutre, '2026-11-25');
      expect(bloc(mien.id).dataset['modifiable']).toBe('true');
      expect(bloc(autre.id).dataset['modifiable']).toBe('false');
      expect(tous('poignee-redimensionnement', bloc(autre.id))).toHaveLength(0);
      expect(tous('poignee-redimensionnement', bloc(mien.id)).length).toBeGreaterThan(0);
    });

    it('F24-C3 un clic sur un bloc de son projet ouvre le dialogue de modification', async () => {
      const mien = await creerAff(projetCamille, '2026-11-24');
      bloc(mien.id).click();
      await stable();
      expect(ouvrir).toHaveBeenCalledTimes(1);
      expect(ouvrir.mock.calls[0][0]).toBe(AffectationFormulaire);
      expect(ouvrir.mock.calls[0][1].data.affectation.id).toBe(mien.id);
    });

    it('F24-C3 un clic sur un bloc d\'un autre projet n\'ouvre pas le dialogue', async () => {
      const autre = await creerAff(projetAutre, '2026-11-25');
      bloc(autre.id).click();
      await stable();
      expect(ouvrir).not.toHaveBeenCalled();
    });

    it('F24-C3 un deplacement d\'un bloc d\'un autre projet ne provoque aucun update', async () => {
      const autre = await creerAff(projetAutre, '2026-11-25');
      const maj = vi.spyOn(service(), 'update');
      grille().deplacement.emit({ affectation: autre, jours: 1, personneId: null });
      grille().redimensionnement.emit({ affectation: autre, nouvelleFin: '2026-11-27' });
      await stable();
      expect(maj).not.toHaveBeenCalled();
      expect(await lire(autre.id)).toMatchObject({ dateDebut: '2026-11-25', dateFin: '2026-11-25' });
    });

    it('F24-C3 un deplacement d\'un bloc de son projet est appliqué', async () => {
      const mien = await creerAff(projetCamille, '2026-11-24');
      grille().deplacement.emit({ affectation: mien, jours: 1, personneId: null });
      await vi.waitFor(async () => expect((await lire(mien.id))!.dateDebut).toBe('2026-11-25'));
    });

    it('F24-C3 le menu contextuel d\'un provisoire de son projet propose « Confirmer »', async () => {
      const mien = await creerAff(projetCamille, '2026-11-24', 'provisoire');
      expect((await menuContextuel(bloc(mien.id))).some((i) => i.includes('Confirmer'))).toBe(true);
    });

    it('F24-C3 le menu contextuel d\'un provisoire d\'un autre projet ne propose pas « Confirmer »', async () => {
      const autre = await creerAff(projetAutre, '2026-11-25', 'provisoire');
      expect((await menuContextuel(bloc(autre.id))).some((i) => i.includes('Confirmer'))).toBe(false);
    });

    it('F24-C3 un clic sur une cellule vide ouvre le dialogue de création', async () => {
      cellule(personneLigne, '2026-11-27').click();
      await stable();
      expect(ouvrir).toHaveBeenCalledTimes(1);
      const [composant, config] = ouvrir.mock.calls[0];
      expect(composant).toBe(AffectationFormulaire);
      expect(config.data).toEqual({ affectation: null, personneId: personneLigne, date: '2026-11-27' });
    });

    it('F24-C6 « Ajouter un congé » est proposé sur sa propre ligne', async () => {
      const items = await menuContextuel(cellule(camilleId, '2026-11-27'));
      expect(items.some((i) => i.includes('Ajouter un congé'))).toBe(true);
    });

    it('F24-C6 « Ajouter un congé » n\'est pas proposé sur la ligne d\'une autre personne', async () => {
      const items = await menuContextuel(cellule(personneLigne, '2026-11-27'));
      expect(items.some((i) => i.includes('Ajouter un congé'))).toBe(false);
    });
  });

  describe('F24-C1 Admin (Alice)', () => {
    beforeEach(() => demarrer(0));

    it('F24-C1 tous les blocs sont modifiables (data-modifiable="true"), avec poignée', async () => {
      const a1 = await creerAff(projetCamille, '2026-11-24');
      const a2 = await creerAff(projetAutre, '2026-11-25');
      for (const a of [a1, a2]) {
        expect(bloc(a.id).dataset['modifiable']).toBe('true');
        expect(tous('poignee-redimensionnement', bloc(a.id)).length).toBeGreaterThan(0);
      }
    });

    it('F24-C1 un clic sur une cellule vide ouvre le dialogue de création', async () => {
      cellule(personneLigne, '2026-11-27').click();
      await stable();
      expect(ouvrir).toHaveBeenCalledTimes(1);
      expect(ouvrir.mock.calls[0][0]).toBe(AffectationFormulaire);
    });

    it('F24-C1 un clic sur un bloc de n\'importe quel projet ouvre le dialogue de modification', async () => {
      const a = await creerAff(projetAutre, '2026-11-25');
      bloc(a.id).click();
      await stable();
      expect(ouvrir).toHaveBeenCalledTimes(1);
      expect(ouvrir.mock.calls[0][1].data.affectation.id).toBe(a.id);
    });

    it('F24-C1 « Décaler la sélection… » apparaît après un Ctrl+clic sur un bloc', async () => {
      const a = await creerAff(projetAutre, '2026-11-24');
      bloc(a.id).dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, ctrlKey: true }));
      await stable();
      expect(norm(tous('btn-decaler-selection')[0]?.textContent)).toBe('Décaler la sélection…');
    });

    it('F24-C6 « Ajouter un congé » est proposé sur la ligne d\'une autre personne', async () => {
      const items = await menuContextuel(cellule(personneLigne, '2026-11-27'));
      expect(items.some((i) => i.includes('Ajouter un congé'))).toBe(true);
    });

    it('F24-C6 « Ajouter un congé » est proposé sur la ligne d\'un membre (Bob)', async () => {
      const items = await menuContextuel(cellule(bobId, '2026-11-27'));
      expect(items.some((i) => i.includes('Ajouter un congé'))).toBe(true);
    });

    it('F24-C6 un ajouterConge émis pour une autre personne ouvre le formulaire de congé', async () => {
      grille().ajouterConge.emit({ personneId: personneLigne, date: '2026-11-27' });
      await stable();
      expect(ouvrir.mock.calls.some((c: unknown[]) => c[0] === CongeFormulaire)).toBe(true);
    });
  });
});
