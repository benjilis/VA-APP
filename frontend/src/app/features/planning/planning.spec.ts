import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { capacitePeriode, ContexteCapacite } from '../../core/capacity';
import { Id, IsoDate } from '../../core/domain/commun.model';
import { MOCK_LATENCE_MS } from '../../core/mock/mock-tokens';
import { provideMockServices } from '../../core/mock/provide-mock-services';
import { AffectationService } from '../../core/services/affectation.service';
import { CongeService } from '../../core/services/conge.service';
import { JourFerieService } from '../../core/services/jour-ferie.service';
import { ParametresService } from '../../core/services/parametres.service';
import { PersonneService } from '../../core/services/personne.service';
import { PlanningPage } from './planning';

// Sélecteurs imposés (data-testid) de la page, en plus de ceux de la grille (voir planning-grille.spec.ts) :
//  periode (libellé), btn-precedent, btn-suivant, btn-aujourdhui, vue-semaine, vue-mois (aria-pressed),
//  toggle-provisoires (hôte, ou bouton/input interne, cliquable ; libellé « Afficher les provisoires »)
// Date du jour : Date seule simulée par vi.useFakeTimers({ now: new Date(2026, 10, 26), toFake: ['Date'] })
// (jeudi 26/11/2026, semaine du 23 au 29 nov.). Le jeu de démo est relatif à cette date : lundi0 = 23/11/2026.

const AUJOURDHUI = new Date(2026, 10, 26);

function norm(s: string | null | undefined): string {
  return (s ?? '').replace(/\s+/g, ' ').trim();
}
function fmt(n: number): string {
  return String(Math.round(n * 100) / 100).replace('.', ',');
}
function tous(f: ComponentFixture<PlanningPage>, testid: string, racine?: Element): HTMLElement[] {
  return Array.from((racine ?? (f.nativeElement as HTMLElement)).querySelectorAll<HTMLElement>(`[data-testid="${testid}"]`));
}
function un(f: ComponentFixture<PlanningPage>, testid: string, racine?: Element): HTMLElement | null {
  return tous(f, testid, racine)[0] ?? null;
}
async function stable(f: ComponentFixture<PlanningPage>): Promise<void> {
  for (let i = 0; i < 4; i++) {
    await new Promise<void>((r) => setTimeout(r, 0));
    await f.whenStable();
    f.detectChanges();
  }
}
async function cliquer(f: ComponentFixture<PlanningPage>, testid: string): Promise<void> {
  const el = un(f, testid);
  expect(el, `élément ${testid}`).toBeTruthy();
  el!.click();
  await stable(f);
}
async function suivant(f: ComponentFixture<PlanningPage>, n: number): Promise<void> {
  for (let i = 0; i < n; i++) await cliquer(f, 'btn-suivant');
}
async function precedent(f: ComponentFixture<PlanningPage>, n: number): Promise<void> {
  for (let i = 0; i < n; i++) await cliquer(f, 'btn-precedent');
}
function periode(f: ComponentFixture<PlanningPage>): string {
  return norm(un(f, 'periode')?.textContent);
}
function dates(f: ComponentFixture<PlanningPage>): IsoDate[] {
  return tous(f, 'entete-jour').map((e) => e.dataset['date'] as IsoDate);
}

describe('PlanningPage', () => {
  let fixture: ComponentFixture<PlanningPage>;

  beforeEach(async () => {
    localStorage.clear();
    vi.useFakeTimers({ now: AUJOURDHUI, toFake: ['Date'] });
    TestBed.configureTestingModule({
      imports: [PlanningPage],
      providers: [provideRouter([]), provideMockServices(), { provide: MOCK_LATENCE_MS, useValue: 0 }],
    });
    fixture = TestBed.createComponent(PlanningPage);
    await stable(fixture);
  });

  afterEach(() => {
    vi.useRealTimers();
    localStorage.clear();
  });

  async function contexte(): Promise<ContexteCapacite> {
    return {
      parametres: await firstValueFrom(TestBed.inject(ParametresService).get()),
      joursFeries: await firstValueFrom(TestBed.inject(JourFerieService).list()),
      conges: await firstValueFrom(TestBed.inject(CongeService).list()),
      affectations: await firstValueFrom(TestBed.inject(AffectationService).list()),
    };
  }

  describe('F07-C1 lignes, vues et période par défaut', () => {
    it('F07-C1 une ligne par personne active du jeu de démo (12), avec avatar, nom, profil et compétences', async () => {
      const personnes = (await firstValueFrom(TestBed.inject(PersonneService).list())).filter((p) => !p.archive);
      const lignes = tous(fixture, 'ligne-personne');
      expect(lignes).toHaveLength(personnes.length);
      expect(lignes.map((l) => l.dataset['personneId']).sort()).toEqual(personnes.map((p) => p.id).sort());
      const alice = lignes.find((l) => norm(un(fixture, 'nom-personne', l)?.textContent) === 'Alice Admin')!;
      expect(alice).toBeTruthy();
      expect(un(fixture, 'avatar', alice)).toBeTruthy();
      expect(norm(un(fixture, 'profil-personne', alice)?.textContent)).toBe('Chef de projet');
      expect(tous(fixture, 'competence-tag', alice).map((e) => norm(e.textContent))).toContain('Planification');
    });

    it('F07-C1 les personnes archivées ne sont pas affichées', async () => {
      const service = TestBed.inject(PersonneService);
      const premiere = (await firstValueFrom(service.list()))[0];
      await firstValueFrom(service.update({ ...premiere, archive: true }));
      await stable(fixture);
      expect(tous(fixture, 'ligne-personne').some((l) => l.dataset['personneId'] === premiere.id)).toBe(false);
      expect(tous(fixture, 'ligne-personne')).toHaveLength(11);
    });

    it('F07-C1 vue par défaut : Semaine contenant la date du jour (7 colonnes du lundi 23/11 au dimanche 29/11/2026)', () => {
      expect(dates(fixture)).toEqual([
        '2026-11-23', '2026-11-24', '2026-11-25', '2026-11-26', '2026-11-27', '2026-11-28', '2026-11-29',
      ]);
      expect(un(fixture, 'vue-semaine')?.getAttribute('aria-pressed')).toBe('true');
      expect(un(fixture, 'vue-mois')?.getAttribute('aria-pressed')).toBe('false');
      expect(norm(un(fixture, 'vue-semaine')?.textContent)).toBe('Semaine');
      expect(norm(un(fixture, 'vue-mois')?.textContent)).toBe('Mois');
    });

    it('F07-C1 la vue Mois affiche autant de colonnes que de jours du mois (30 en novembre 2026)', async () => {
      await cliquer(fixture, 'vue-mois');
      expect(dates(fixture)).toHaveLength(30);
      expect(dates(fixture)[0]).toBe('2026-11-01');
      expect(dates(fixture)[29]).toBe('2026-11-30');
      expect(un(fixture, 'vue-mois')?.getAttribute('aria-pressed')).toBe('true');
    });

    it('F07-C1 on peut revenir de Mois à Semaine', async () => {
      await cliquer(fixture, 'vue-mois');
      await cliquer(fixture, 'vue-semaine');
      expect(dates(fixture)).toHaveLength(7);
    });
  });

  describe('F07-C2 navigation et libellé de période', () => {
    it('F07-C2 l\'en-tête affiche la période : « 23 – 29 nov. 2026 »', () => {
      expect(periode(fixture)).toBe('23 – 29 nov. 2026');
    });

    it('F07-C2 les boutons portent les libellés « Précédent », « Suivant », « Aujourd\'hui »', () => {
      expect(norm(un(fixture, 'btn-precedent')?.textContent)).toContain('Précédent');
      expect(norm(un(fixture, 'btn-suivant')?.textContent)).toContain('Suivant');
      expect(norm(un(fixture, 'btn-aujourdhui')?.textContent)).toContain('Aujourd\'hui');
    });

    it('F07-C2 « Suivant » décale d\'une semaine, « Précédent » revient', async () => {
      await cliquer(fixture, 'btn-suivant');
      expect(periode(fixture)).toBe('30 nov. – 6 déc. 2026');
      expect(dates(fixture)[0]).toBe('2026-11-30');
      await precedent(fixture, 2);
      expect(periode(fixture)).toBe('16 – 22 nov. 2026');
    });

    it('F07-C2 « Aujourd\'hui » ramène à la semaine courante', async () => {
      await suivant(fixture, 3);
      expect(periode(fixture)).not.toBe('23 – 29 nov. 2026');
      await cliquer(fixture, 'btn-aujourdhui');
      expect(periode(fixture)).toBe('23 – 29 nov. 2026');
    });

    it('F07-C2 vue Mois : libellé « 1 – 30 nov. 2026 », « Suivant » donne décembre (31 colonnes), « Précédent » octobre', async () => {
      await cliquer(fixture, 'vue-mois');
      expect(periode(fixture)).toBe('1 – 30 nov. 2026');
      await cliquer(fixture, 'btn-suivant');
      expect(periode(fixture)).toBe('1 – 31 déc. 2026');
      expect(dates(fixture)).toHaveLength(31);
      await precedent(fixture, 2);
      expect(periode(fixture)).toBe('1 – 31 oct. 2026');
    });

    it('F07-C2 « Aujourd\'hui » depuis la vue Mois revient au mois courant', async () => {
      await cliquer(fixture, 'vue-mois');
      await suivant(fixture, 2);
      await cliquer(fixture, 'btn-aujourdhui');
      expect(periode(fixture)).toBe('1 – 30 nov. 2026');
    });
  });

  describe('F07-C3 blocs d\'affectation (jeu de démo)', () => {
    it('F07-C3 la ligne d\'Alice affiche un bloc par affectation de la semaine, avec nom de projet et « X h/j », sur des pistes distinctes', async () => {
      const personnes = await firstValueFrom(TestBed.inject(PersonneService).list());
      const alice = personnes.find((p) => p.nom === 'Alice Admin')!;
      const ctx = await contexte();
      const attendues = ctx.affectations.filter((a) => a.personneId === alice.id && a.dateDebut <= '2026-11-29' && a.dateFin >= '2026-11-23');
      expect(attendues.length).toBeGreaterThanOrEqual(2);
      const ligne = tous(fixture, 'ligne-personne').find((l) => l.dataset['personneId'] === alice.id)!;
      const blocs = tous(fixture, 'bloc-affectation', ligne);
      expect(blocs.map((b) => b.dataset['affectationId']).sort()).toEqual(attendues.map((a) => a.id).sort());
      for (const b of blocs) {
        const a = attendues.find((x) => x.id === b.dataset['affectationId'])!;
        expect(norm(un(fixture, 'bloc-projet', b)?.textContent)).not.toBe('');
        expect(norm(un(fixture, 'bloc-heures', b)?.textContent)).toBe(`${fmt(a.heuresParJour)} h/j`);
      }
      // affectations simultanées : pistes toutes différentes quand elles se recouvrent
      expect(new Set(blocs.map((b) => b.dataset['piste'])).size).toBe(blocs.length);
    });

    it('F07-C3 une affectation à cheval sur la période est tronquée avec indicateur de continuité (semaine suivante)', async () => {
      // Dans le jeu de démo, Alice a une affectation sur le projet 1 de la semaine -2 à la semaine +4 : elle déborde des deux côtés.
      const ligneAlice = tous(fixture, 'ligne-personne').find((l) => norm(un(fixture, 'nom-personne', l)?.textContent) === 'Alice Admin')!;
      const tronquees = tous(fixture, 'bloc-affectation', ligneAlice).filter((b) => b.classList.contains('tronque-avant'));
      expect(tronquees.length).toBeGreaterThan(0);
      expect(tronquees.every((b) => un(fixture, 'continuite-avant', b) !== null)).toBe(true);
      expect(tronquees.some((b) => b.classList.contains('tronque-apres') && un(fixture, 'continuite-apres', b) !== null)).toBe(true);
    });
  });

  describe('F07-C4 total et taux par ligne (valeurs de capacitePeriode)', () => {
    it('F07-C4 chaque ligne affiche « planifié / capacité h » et le taux de la semaine visible', async () => {
      const ctx = await contexte();
      const personnes = (await firstValueFrom(TestBed.inject(PersonneService).list())).filter((p) => !p.archive);
      for (const p of personnes) {
        const cap = capacitePeriode(p, '2026-11-23', '2026-11-29', ctx);
        const l = tous(fixture, 'ligne-personne').find((e) => e.dataset['personneId'] === p.id)!;
        expect(norm(un(fixture, 'total-ligne', l)?.textContent), p.nom).toContain(`${fmt(cap.planifieConfirme)} / ${fmt(cap.capaciteBrute)} h`);
        const taux = cap.tauxUtilisation === null ? '—' : `${cap.tauxUtilisation} %`;
        expect(norm(un(fixture, 'taux-ligne', l)?.textContent), p.nom).toContain(taux);
      }
    });

    it('F07-C4 les totaux suivent la période visible (vue Mois, mois de novembre)', async () => {
      await cliquer(fixture, 'vue-mois');
      const ctx = await contexte();
      const personnes = (await firstValueFrom(TestBed.inject(PersonneService).list())).filter((p) => !p.archive);
      for (const p of personnes) {
        const cap = capacitePeriode(p, '2026-11-01', '2026-11-30', ctx);
        const l = tous(fixture, 'ligne-personne').find((e) => e.dataset['personneId'] === p.id)!;
        expect(norm(un(fixture, 'total-ligne', l)?.textContent), p.nom).toContain(`${fmt(cap.planifieConfirme)} / ${fmt(cap.capaciteBrute)} h`);
      }
    });
  });

  describe('F07-C5 marqueurs de logique (jeu de démo)', () => {
    it('F07-C5 la colonne du jour (jeudi 26/11) est marquée dans l\'en-tête', () => {
      const marques = tous(fixture, 'entete-jour').filter((e) => e.classList.contains('aujourdhui'));
      expect(marques.map((e) => e.dataset['date'])).toEqual(['2026-11-26']);
    });

    it('F07-C5 samedi et dimanche sont marqués non ouvrés', () => {
      const non = tous(fixture, 'entete-jour').filter((e) => e.classList.contains('non-ouvre'));
      expect(non.map((e) => e.dataset['date'])).toEqual(['2026-11-28', '2026-11-29']);
    });

    it('F07-C5 un jour férié du jeu de démo expose son libellé en title (semaine de Noël 2026)', async () => {
      const feries = await firstValueFrom(TestBed.inject(JourFerieService).list());
      const noel = feries.find((f) => f.date === '2026-12-25')!;
      expect(noel).toBeTruthy();
      await suivant(fixture, 4); // semaine du 21 au 27 déc.
      const entete = tous(fixture, 'entete-jour').find((e) => e.dataset['date'] === '2026-12-25')!;
      expect(entete.getAttribute('title') ?? '').toContain(noel.libelle);
    });

    it('F07-C5 un congé approuvé du jeu de démo est un bloc « Congé » (maladie d\'Alice, 3 semaines avant)', async () => {
      await precedent(fixture, 3);
      const alice = tous(fixture, 'ligne-personne').find((l) => norm(un(fixture, 'nom-personne', l)?.textContent) === 'Alice Admin')!;
      const conges = tous(fixture, 'bloc-conge', alice);
      expect(conges.length).toBeGreaterThan(0);
      expect(norm(conges[0].textContent)).toContain('Congé');
    });
  });

  describe('F07-C8 aucune personne', () => {
    it('F07-C8 sans aucune personne active : message exact, aucune ligne', async () => {
      const service = TestBed.inject(PersonneService);
      for (const p of await firstValueFrom(service.list())) await firstValueFrom(service.delete(p.id));
      await stable(fixture);
      expect(tous(fixture, 'ligne-personne')).toHaveLength(0);
      expect(norm(un(fixture, 'aucune-personne')?.textContent)).toBe(
        'Aucune personne à planifier. Ajoutez des personnes dans l\'onglet Personnes.',
      );
    });

    it('F07-C8 toutes les personnes archivées équivaut à aucune personne active', async () => {
      const service = TestBed.inject(PersonneService);
      for (const p of await firstValueFrom(service.list())) await firstValueFrom(service.update({ ...p, archive: true }));
      await stable(fixture);
      expect(tous(fixture, 'ligne-personne')).toHaveLength(0);
      expect(un(fixture, 'aucune-personne')).toBeTruthy();
    });

    it('F07-C8 avec des personnes actives, le message est absent', () => {
      expect(un(fixture, 'aucune-personne')).toBeNull();
    });
  });

  describe('F10 affectations provisoires (jeu de démo, semaine du 7 au 13 déc. : 2 semaines après)', () => {
    async function versSemainePlus2(): Promise<void> {
      await suivant(fixture, 2);
      expect(periode(fixture)).toBe('7 – 13 déc. 2026');
    }
    const blocsProvisoires = (): HTMLElement[] => tous(fixture, 'bloc-affectation').filter((b) => b.classList.contains('provisoire'));

    it('F10-C1 les provisoires restent hors du taux et la ligne affiche « + X h provisoires » (X = planifieProvisoire)', async () => {
      await versSemainePlus2();
      const ctx = await contexte();
      const personnes = (await firstValueFrom(TestBed.inject(PersonneService).list())).filter((p) => !p.archive);
      let vusAvecProvisoires = 0;
      for (const p of personnes) {
        const cap = capacitePeriode(p, '2026-12-07', '2026-12-13', ctx);
        const l = tous(fixture, 'ligne-personne').find((e) => e.dataset['personneId'] === p.id)!;
        expect(norm(un(fixture, 'total-ligne', l)?.textContent), p.nom).toContain(`${fmt(cap.planifieConfirme)} / ${fmt(cap.capaciteBrute)} h`);
        const ind = un(fixture, 'provisoires-ligne', l);
        if (cap.planifieProvisoire > 0) {
          vusAvecProvisoires++;
          expect(norm(ind?.textContent), p.nom).toBe(`+ ${fmt(cap.planifieProvisoire)} h provisoires`);
        } else {
          expect(ind, p.nom).toBeNull();
        }
      }
      expect(vusAvecProvisoires).toBeGreaterThan(0);
    });

    it('F10-C3 l\'interrupteur « Afficher les provisoires » existe et les blocs provisoires sont affichés par défaut', async () => {
      await versSemainePlus2();
      expect(norm(fixture.nativeElement.textContent)).toContain('Afficher les provisoires');
      expect(un(fixture, 'toggle-provisoires')).toBeTruthy();
      expect(blocsProvisoires().length).toBeGreaterThan(0);
    });

    it('F10-C3 désactiver l\'interrupteur masque les blocs provisoires, le réactiver les réaffiche', async () => {
      await versSemainePlus2();
      const avant = blocsProvisoires().length;
      expect(avant).toBeGreaterThan(0);
      const total = tous(fixture, 'bloc-affectation').length;
      const hote = un(fixture, 'toggle-provisoires')!;
      const cible = hote.matches('button, input') ? hote : (hote.querySelector('button, input') as HTMLElement);
      cible.click();
      await stable(fixture);
      expect(blocsProvisoires()).toHaveLength(0);
      expect(tous(fixture, 'bloc-affectation')).toHaveLength(total - avant);
      cible.click();
      await stable(fixture);
      expect(blocsProvisoires()).toHaveLength(avant);
    });

    it('F10-C2 « Confirmer » dans le menu contextuel d\'un bloc provisoire passe l\'affectation en « confirmee » via AffectationService', async () => {
      await versSemainePlus2();
      const bloc = blocsProvisoires()[0];
      const id: Id = bloc.dataset['affectationId']!;
      const avant = await firstValueFrom(TestBed.inject(AffectationService).get(id));
      expect(avant?.statut).toBe('provisoire');

      bloc.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 10, clientY: 10 }));
      await stable(fixture);
      const items = Array.from(document.body.querySelectorAll<HTMLElement>('[role="menuitem"]'));
      const confirmer = items.find((i) => norm(i.textContent).includes('Confirmer'));
      expect(confirmer, 'entrée « Confirmer »').toBeTruthy();
      const nbAvant = blocsProvisoires().length;
      confirmer!.click();
      await stable(fixture);

      const apres = await firstValueFrom(TestBed.inject(AffectationService).get(id));
      expect(apres?.statut).toBe('confirmee');
      expect({ ...apres, statut: 'provisoire' }).toEqual(avant); // seul le statut change
      expect(blocsProvisoires()).toHaveLength(nbAvant - 1);
      const blocApres = tous(fixture, 'bloc-affectation').find((b) => b.dataset['affectationId'] === id)!;
      expect(blocApres.classList.contains('provisoire')).toBe(false);
    });

    it('F10-C2 la confirmation fait entrer les heures dans le total de la ligne', async () => {
      await versSemainePlus2();
      const bloc = blocsProvisoires()[0];
      const id = bloc.dataset['affectationId']!;
      const a = (await firstValueFrom(TestBed.inject(AffectationService).get(id)))!;
      bloc.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 10, clientY: 10 }));
      await stable(fixture);
      Array.from(document.body.querySelectorAll<HTMLElement>('[role="menuitem"]'))
        .find((i) => norm(i.textContent).includes('Confirmer'))!.click();
      await stable(fixture);
      const ctx = await contexte();
      const p = (await firstValueFrom(TestBed.inject(PersonneService).get(a.personneId)))!;
      const cap = capacitePeriode(p, '2026-12-07', '2026-12-13', ctx);
      const l = tous(fixture, 'ligne-personne').find((e) => e.dataset['personneId'] === p.id)!;
      expect(norm(un(fixture, 'total-ligne', l)?.textContent)).toContain(`${fmt(cap.planifieConfirme)} / ${fmt(cap.capaciteBrute)} h`);
    });
  });
});
