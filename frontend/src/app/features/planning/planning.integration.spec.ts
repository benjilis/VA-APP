import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { By } from '@angular/platform-browser';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { firstValueFrom, of } from 'rxjs';
import { routes } from '../../app.routes';
import { AuthService, MockEntraIdAuthService } from '../../core/auth/auth.service';
import { MOCK_USERS } from '../../core/auth/mock-users';
import { Id, IsoDate } from '../../core/domain/commun.model';
import { Affectation } from '../../core/domain/planning.model';
import { MOCK_LATENCE_MS } from '../../core/mock/mock-tokens';
import { provideMockServices } from '../../core/mock/provide-mock-services';
import { NotificationService } from '../../core/notifications/notification.service';
import { AffectationService } from '../../core/services/affectation.service';
import { PersonneService } from '../../core/services/personne.service';
import { ProjetService } from '../../core/services/projet.service';
import { CongeFormulaire } from '../conges/conge-formulaire';
import { AffectationFormulaire } from './affectation/affectation-formulaire';
import { DecalageDialog } from './deplacement/decalage-dialog';
import { SelectionPlanning } from './deplacement/selection-planning';
import { criteresVersParams } from './filtres/filtres.logique';
import { CriteresPlanning, criteresVides } from './filtres/filtres.model';
import { PlanningFiltres } from './filtres/planning-filtres';
import { PlanningGrille } from './grille/planning-grille';

/*
 * Sélecteurs / libellés NOUVEAUX imposés à la page Planning (branchement 2b) :
 *  - bloc sélectionné : [data-testid="bloc-affectation"] porte la classe `selectionne`
 *  - bouton de barre d'outils [data-testid="btn-decaler-selection"], texte « Décaler la sélection… »,
 *    présent dans le DOM seulement si SelectionPlanning.ids() n'est pas vide
 *  - <app-planning-filtres> placé avant <app-planning-grille> dans le DOM de la page
 *  - état vide de filtrage : [data-testid="aucun-resultat"] « Aucune personne ne correspond à ces filtres. »
 *    contenant le bouton [data-testid="effacer-filtres-vide"] « Effacer les filtres »
 *  - Échap (keydown sur document) vide la sélection
 *  - critères en URL : paramètres de requête de criteresVersParams (q, projets, profils, ...) sur /planning
 */

const AUJOURDHUI = new Date(2026, 10, 26);

const norm = (s: string | null | undefined): string => (s ?? '').replace(/\s+/g, ' ').trim();
const ctrlClic = (el: HTMLElement): void => {
  el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, ctrlKey: true }));
};

describe('PlanningPage : intégration des briques (étape 2b)', () => {
  let harness: RouterTestingHarness;
  let fixture: ComponentFixture<unknown>;
  let racine: HTMLElement;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let ouvrir: any;

  const tous = (testid: string, parent: Element = racine): HTMLElement[] =>
    Array.from(parent.querySelectorAll<HTMLElement>(`[data-testid="${testid}"]`));
  const un = (testid: string, parent: Element = racine): HTMLElement | null => tous(testid, parent)[0] ?? null;
  const stable = async (): Promise<void> => {
    for (let i = 0; i < 4; i++) {
      await new Promise<void>((r) => setTimeout(r, 0));
      await fixture.whenStable();
      fixture.detectChanges();
    }
  };
  const grille = (): PlanningGrille =>
    fixture.debugElement.query(By.directive(PlanningGrille)).componentInstance as PlanningGrille;
  const filtres = (): PlanningFiltres =>
    fixture.debugElement.query(By.directive(PlanningFiltres)).componentInstance as PlanningFiltres;
  const idsLignes = (): string[] => tous('ligne-personne').map((l) => l.dataset['personneId']!);
  const premiereLigne = (): string => tous('ligne-personne')[0].dataset['personneId']!;
  const bloc = (id: Id): HTMLElement | null =>
    tous('bloc-affectation').find((b) => b.dataset['affectationId'] === id) ?? null;
  const affService = (): AffectationService => TestBed.inject(AffectationService);
  const lire = (id: Id): Promise<Affectation | undefined> => firstValueFrom(affService().get(id));
  const poserCriteres = async (c: Partial<CriteresPlanning>): Promise<void> => {
    filtres().criteres.set({ ...criteresVides(), ...c });
    await stable();
  };

  async function creerAff(personneId: Id, dateDebut: IsoDate, dateFin: IsoDate): Promise<Affectation> {
    const projets = await firstValueFrom(TestBed.inject(ProjetService).list());
    const a = await firstValueFrom(
      affService().create({
        personneId, projetId: projets[0].id, phaseId: null, tacheId: null, libelle: null,
        dateDebut, dateFin, heuresParJour: 2, statut: 'confirmee', note: '',
      }),
    );
    await stable();
    return a;
  }
  async function personnesActives() {
    return (await firstValueFrom(TestBed.inject(PersonneService).list())).filter((p) => !p.archive);
  }
  /** Simule la fermeture des dialogues : DecalageDialog avec `jours`, formulaires avec `resultat`. */
  function simulerDialogues(jours: number | undefined, resultat?: unknown): void {
    ouvrir.mockImplementation((composant: unknown) => {
      if (composant === DecalageDialog) return { afterClosed: () => of(jours) };
      return { afterClosed: () => of(resultat) };
    });
  }

  beforeEach(async () => {
    localStorage.clear();
    sessionStorage.clear();
    vi.useFakeTimers({ now: AUJOURDHUI, toFake: ['Date'] });
    TestBed.configureTestingModule({
      providers: [
        provideRouter(routes),
        provideMockServices(),
        { provide: MOCK_LATENCE_MS, useValue: 0 },
        { provide: AuthService, useClass: MockEntraIdAuthService },
      ],
    });
    TestBed.inject(AuthService).login(MOCK_USERS[0].objectId); // Alice Admin
    ouvrir = vi.spyOn(TestBed.inject(MatDialog), 'open');
    simulerDialogues(undefined);
    harness = await RouterTestingHarness.create();
    fixture = harness.fixture;
    racine = fixture.nativeElement as HTMLElement;
    await harness.navigateByUrl('/planning');
    await stable();
  });

  afterEach(() => {
    TestBed.inject(SelectionPlanning).vider();
    vi.useRealTimers();
    vi.restoreAllMocks();
    localStorage.clear();
    sessionStorage.clear();
  });

  describe('F09 : dialogue d\'affectation', () => {
    it('F09-C1 un clic sur une cellule vide ouvre AffectationFormulaire en création avec personneId et date', async () => {
      const ligne = tous('ligne-personne')[0];
      tous('cellule', ligne).find((c) => c.dataset['date'] === '2026-11-27')!.click();
      await stable();
      expect(ouvrir).toHaveBeenCalledTimes(1);
      const [composant, config] = ouvrir.mock.calls[0];
      expect(composant).toBe(AffectationFormulaire);
      expect(config.data).toEqual({ affectation: null, personneId: ligne.dataset['personneId'], date: '2026-11-27' });
    });

    it('F09-C4 un clic sur un bloc (sans Ctrl) ouvre le dialogue en modification avec l\'affectation', async () => {
      const a = await creerAff(premiereLigne(), '2026-11-24', '2026-11-25');
      bloc(a.id)!.click();
      await stable();
      expect(ouvrir).toHaveBeenCalledTimes(1);
      const [composant, config] = ouvrir.mock.calls[0];
      expect(composant).toBe(AffectationFormulaire);
      expect(config.data.affectation.id).toBe(a.id);
    });

    it('F09-C5 une écriture faite par le dialogue (création puis suppression) est reflétée par la grille sans recharger', async () => {
      const avant = tous('bloc-affectation').length;
      const a = await creerAff(premiereLigne(), '2026-11-27', '2026-11-27');
      expect(bloc(a.id)).not.toBeNull();
      expect(tous('bloc-affectation')).toHaveLength(avant + 1);
      await firstValueFrom(affService().delete(a.id));
      await stable();
      expect(bloc(a.id)).toBeNull();
      expect(tous('bloc-affectation')).toHaveLength(avant);
    });
  });

  describe('F11 : sélection, décalage, déplacement, redimensionnement', () => {
    it('F11-C3 Ctrl+clic sur deux blocs sélectionne les deux ids et marque les blocs (classe .selectionne)', async () => {
      const pid = premiereLigne();
      const a1 = await creerAff(pid, '2026-11-24', '2026-11-24');
      const a2 = await creerAff(pid, '2026-11-26', '2026-11-26');
      for (const a of [a1, a2]) {
        ctrlClic(bloc(a.id)!);
        await stable();
      }
      expect(TestBed.inject(SelectionPlanning).ids()).toEqual([a1.id, a2.id]);
      expect(bloc(a1.id)!.classList.contains('selectionne')).toBe(true);
      expect(bloc(a2.id)!.classList.contains('selectionne')).toBe(true);
      expect(ouvrir).not.toHaveBeenCalled();
    });

    it('F11-C3 « Décaler la sélection… » n\'apparaît que si la sélection n\'est pas vide', async () => {
      expect(un('btn-decaler-selection')).toBeNull();
      const a = await creerAff(premiereLigne(), '2026-11-24', '2026-11-24');
      ctrlClic(bloc(a.id)!);
      await stable();
      expect(norm(un('btn-decaler-selection')?.textContent)).toBe('Décaler la sélection…');
    });

    it('F11-C3 le bouton ouvre DecalageDialog ; à la fermeture avec 2, la sélection est décalée de 2 jours puis vidée', async () => {
      const pid = premiereLigne();
      const a1 = await creerAff(pid, '2026-11-23', '2026-11-24');
      const a2 = await creerAff(pid, '2026-11-25', '2026-11-25');
      const a3 = await creerAff(pid, '2026-11-23', '2026-11-23');
      simulerDialogues(2);
      for (const a of [a1, a2]) {
        ctrlClic(bloc(a.id)!);
        await stable();
      }
      un('btn-decaler-selection')!.click();
      await stable();
      expect(ouvrir.mock.calls.some((c: unknown[]) => c[0] === DecalageDialog)).toBe(true);
      await vi.waitFor(async () => expect((await lire(a1.id))!.dateDebut).toBe('2026-11-25'));
      expect(await lire(a1.id)).toMatchObject({ dateDebut: '2026-11-25', dateFin: '2026-11-26' });
      expect(await lire(a2.id)).toMatchObject({ dateDebut: '2026-11-27', dateFin: '2026-11-27' });
      expect(await lire(a3.id)).toMatchObject({ dateDebut: '2026-11-23', dateFin: '2026-11-23' });
      expect(TestBed.inject(SelectionPlanning).ids()).toEqual([]);
    });

    it('F11-C3 (annulation) fermer DecalageDialog sans valeur ne modifie rien', async () => {
      const a = await creerAff(premiereLigne(), '2026-11-24', '2026-11-24');
      simulerDialogues(undefined);
      ctrlClic(bloc(a.id)!);
      await stable();
      un('btn-decaler-selection')!.click();
      await stable();
      expect(await lire(a.id)).toMatchObject({ dateDebut: '2026-11-24', dateFin: '2026-11-24' });
    });

    it('F11-C3 Échap vide la sélection', async () => {
      const a = await creerAff(premiereLigne(), '2026-11-24', '2026-11-24');
      ctrlClic(bloc(a.id)!);
      await stable();
      expect(TestBed.inject(SelectionPlanning).ids()).toEqual([a.id]);
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      await stable();
      expect(TestBed.inject(SelectionPlanning).ids()).toEqual([]);
      expect(bloc(a.id)!.classList.contains('selectionne')).toBe(false);
      expect(un('btn-decaler-selection')).toBeNull();
    });

    it('F11-C2 l\'output deplacement décale l\'affectation de N jours (durée conservée)', async () => {
      const pid = premiereLigne();
      const a = await creerAff(pid, '2026-11-24', '2026-11-25');
      grille().deplacement.emit({ affectation: a, jours: 2, personneId: null });
      await vi.waitFor(async () => expect((await lire(a.id))!.dateDebut).toBe('2026-11-26'));
      expect(await lire(a.id)).toMatchObject({ dateFin: '2026-11-27', personneId: pid });
    });

    it('F11-C1 l\'output deplacement avec une autre personne change la personne', async () => {
      const [p1, p2] = await personnesActives();
      const a = await creerAff(p1.id, '2026-11-24', '2026-11-24');
      grille().deplacement.emit({ affectation: a, jours: 0, personneId: p2.id });
      await vi.waitFor(async () => expect((await lire(a.id))!.personneId).toBe(p2.id));
      expect(await lire(a.id)).toMatchObject({ dateDebut: '2026-11-24', dateFin: '2026-11-24' });
    });

    it('F11-C1 déplacer vers une personne archivée est refusé (aucune mise à jour)', async () => {
      const [p1, p2] = await personnesActives();
      const a = await creerAff(p1.id, '2026-11-24', '2026-11-24');
      await firstValueFrom(TestBed.inject(PersonneService).update({ ...p2, archive: true }));
      await stable();
      const maj = vi.spyOn(affService(), 'update');
      grille().deplacement.emit({ affectation: a, jours: 1, personneId: p2.id });
      await stable();
      expect(maj).not.toHaveBeenCalled();
      expect(await lire(a.id)).toMatchObject({ personneId: p1.id, dateDebut: '2026-11-24' });
    });

    it('F11-C4 l\'output redimensionnement met à jour la date de fin', async () => {
      const a = await creerAff(premiereLigne(), '2026-11-24', '2026-11-24');
      grille().redimensionnement.emit({ affectation: a, nouvelleFin: '2026-11-27' });
      await vi.waitFor(async () => expect((await lire(a.id))!.dateFin).toBe('2026-11-27'));
      expect((await lire(a.id))!.dateDebut).toBe('2026-11-24');
    });

    it('F11-C4 une fin antérieure au début est ignorée', async () => {
      const a = await creerAff(premiereLigne(), '2026-11-25', '2026-11-26');
      const maj = vi.spyOn(affService(), 'update');
      grille().redimensionnement.emit({ affectation: a, nouvelleFin: '2026-11-24' });
      await stable();
      expect(maj).not.toHaveBeenCalled();
      expect(await lire(a.id)).toMatchObject({ dateDebut: '2026-11-25', dateFin: '2026-11-26' });
    });

    it('F11-C5 après un déplacement : succes(« Affectation déplacée. », action « Annuler ») ; l\'action restaure l\'état précédent', async () => {
      const notif = vi.spyOn(TestBed.inject(NotificationService), 'succes');
      const a = await creerAff(premiereLigne(), '2026-11-24', '2026-11-25');
      grille().deplacement.emit({ affectation: a, jours: 1, personneId: null });
      await vi.waitFor(() => expect(notif).toHaveBeenCalled());
      const [message, action] = notif.mock.calls[0];
      expect(message).toBe('Affectation déplacée.');
      expect(action?.libelle).toBe('Annuler');
      await vi.waitFor(async () => expect((await lire(a.id))!.dateDebut).toBe('2026-11-25'));
      action!.executer();
      await vi.waitFor(async () => expect((await lire(a.id))!.dateDebut).toBe('2026-11-24'));
      expect(await lire(a.id)).toMatchObject({ dateFin: '2026-11-25' });
    });
  });

  describe('F12 : filtres', () => {
    it('F12-C1 la barre app-planning-filtres est affichée au-dessus de la grille', () => {
      const barre = racine.querySelector('app-planning-filtres');
      const grilleEl = racine.querySelector('app-planning-grille');
      expect(barre).not.toBeNull();
      expect(grilleEl).not.toBeNull();
      expect(barre!.compareDocumentPosition(grilleEl!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    });

    it('F12-C2 filtrer par profil ne garde que les personnes de ce profil', async () => {
      const actives = await personnesActives();
      const profilId = actives[0].profilId;
      const attendu = actives.filter((p) => p.profilId === profilId).map((p) => p.id).sort();
      expect(attendu.length).toBeLessThan(actives.length);
      await poserCriteres({ profilIds: [profilId] });
      expect(idsLignes().sort()).toEqual(attendu);
    });

    it('F12-C2 filtrer par projet ne garde que les personnes affectées à ce projet sur la période', async () => {
      const pid = (await personnesActives())[0].id;
      const a = await creerAff(pid, '2026-11-24', '2026-11-24');
      const attendu = new Set(
        (await firstValueFrom(affService().list()))
          .filter((x) => x.projetId === a.projetId && x.dateDebut <= '2026-11-29' && x.dateFin >= '2026-11-23')
          .map((x) => x.personneId),
      );
      await poserCriteres({ projetIds: [a.projetId] });
      expect(idsLignes()).toContain(pid);
      expect(idsLignes().sort()).toEqual([...attendu].sort());
    });

    it('F12-C3 « Mon planning » n\'affiche que la ligne de l\'utilisateur connecté', async () => {
      await poserCriteres({ monPlanning: true });
      const alice = (await personnesActives()).find((p) => p.email === MOCK_USERS[0].email);
      expect(alice).toBeTruthy();
      expect(idsLignes()).toEqual([alice!.id]);
    });

    it('F12-C4 les critères sont écrits dans l\'URL (paramètres de requête)', async () => {
      const profilId = (await personnesActives())[0].profilId;
      const criteres = { ...criteresVides(), recherche: 'ali', profilIds: [profilId] };
      await poserCriteres(criteres);
      const router = TestBed.inject(Router);
      await vi.waitFor(() => expect(router.parseUrl(router.url).queryParams).toMatchObject(criteresVersParams(criteres)));
      expect(router.url).toContain('/planning');
    });

    it('F12-C4 une navigation vers /planning?profils=<id> restaure le filtre', async () => {
      const actives = await personnesActives();
      const profilId = actives[0].profilId;
      await harness.navigateByUrl(`/planning?profils=${profilId}`);
      await stable();
      expect(idsLignes().sort()).toEqual(actives.filter((p) => p.profilId === profilId).map((p) => p.id).sort());
      expect(filtres().criteres().profilIds).toEqual([profilId]);
    });

    it('F12 état vide : message exact et « Effacer les filtres » réaffiche toutes les lignes', async () => {
      const toutes = idsLignes().length;
      await poserCriteres({ recherche: 'zzzzzzzz' });
      expect(idsLignes()).toHaveLength(0);
      expect(norm(un('aucun-resultat')?.textContent)).toContain('Aucune personne ne correspond à ces filtres.');
      const effacer = un('effacer-filtres-vide')!;
      expect(norm(effacer.textContent)).toBe('Effacer les filtres');
      effacer.click();
      await stable();
      expect(idsLignes()).toHaveLength(toutes);
      expect(un('aucun-resultat')).toBeNull();
    });
  });

  describe('F17 : congés depuis la grille', () => {
    it('F17-C5 l\'output ajouterConge ouvre CongeFormulaire avec { conge: null, personneId, date }', async () => {
      grille().ajouterConge.emit({ personneId: 'pers-x', date: '2026-11-27' });
      await stable();
      expect(ouvrir).toHaveBeenCalledTimes(1);
      const [composant, config] = ouvrir.mock.calls[0];
      expect(composant).toBe(CongeFormulaire);
      expect(config.data).toEqual({ conge: null, personneId: 'pers-x', date: '2026-11-27' });
    });
  });
});
