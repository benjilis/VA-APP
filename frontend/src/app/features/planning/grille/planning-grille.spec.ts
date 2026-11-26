import { ComponentFixture, TestBed } from '@angular/core/testing';
import { SEUIL_SOUS_UTILISATION } from '../../../core/domain/constantes';
import { Id, IsoDate } from '../../../core/domain/commun.model';
import { Personne } from '../../../core/domain/personne.model';
import { Affectation, Conge } from '../../../core/domain/planning.model';
import { Projet } from '../../../core/domain/projet.model';
import { capacitePeriode } from '../../../core/capacity';
import { joursEntre } from '../../../core/utils/dates';
import { DonneesPlanning } from '../planning.model';
import { PlanningGrille } from './planning-grille';

// Sélecteurs imposés (data-testid) :
//  entete-jour [data-date] (classes .non-ouvre .aujourdhui .ferie, attribut title = libellé du férié)
//  ligne-personne [data-personne-id] [data-statut = surallocation | sous_utilisation | normal]
//    avatar, nom-personne, profil-personne, competence-tag (xN), total-ligne, taux-ligne, provisoires-ligne
//    cellule [data-personne-id][data-date] (classes .non-ouvre .aujourdhui)
//    bloc-affectation [data-affectation-id][data-piste][data-debut-index][data-fin-index]
//      (classes .provisoire .tronque-avant .tronque-apres) contenant bloc-projet, bloc-libelle, bloc-heures,
//      continuite-avant, continuite-apres
//    bloc-conge (texte « Congé »)
//  aucune-personne

const SEMAINE: IsoDate[] = joursEntre('2026-11-23', '2026-11-29');
const AUJOURDHUI: IsoDate = '2026-11-26';

function personne(id: Id, over: Partial<Personne> = {}): Personne {
  return {
    id, nom: `Personne ${id}`, email: `${id}@test.test`, profilId: 'prof1', competenceIds: ['c1', 'c2'],
    equipeId: null, lieuId: 'lieu1', heuresParJour: 7, tauxHoraire: 50, type: 'salarie', archive: false, ...over,
  };
}

function projet(id: Id, nom: string, couleur = '#2F5FD0'): Projet {
  return {
    id, nom, client: 'Client', couleur, chefDeProjetId: null, statut: 'confirme', dateDebut: '2026-01-01',
    dateFin: '2026-12-31', typeBudget: 'aucun', budget: 0, facturable: true, description: '',
  };
}

function aff(id: Id, personneId: Id, projetId: Id, dateDebut: IsoDate, dateFin: IsoDate, over: Partial<Affectation> = {}): Affectation {
  return {
    id, personneId, projetId, phaseId: null, tacheId: null, libelle: null, dateDebut, dateFin,
    heuresParJour: 4, statut: 'confirmee', note: '', ...over,
  };
}

function donnees(over: Partial<DonneesPlanning> = {}): DonneesPlanning {
  return {
    personnes: [personne('p1'), personne('p2')],
    projets: [projet('proj1', 'Refonte Alpha'), projet('proj2', 'Migration Beta', '#B8337A')],
    profils: [{ id: 'prof1', nom: 'Développeur front', competenceIds: ['c1', 'c2'] }],
    competences: [{ id: 'c1', nom: 'Angular' }, { id: 'c2', nom: 'TypeScript' }],
    affectations: [], conges: [],
    joursFeries: [{ id: 'f1', lieuId: 'lieu1', date: '2026-11-25', libelle: 'Fête de test' }],
    parametres: { joursOuvres: [1, 2, 3, 4, 5], heuresParJourDefaut: 7, tauxUtilisationCible: 80 },
    ...over,
  };
}

function norm(s: string | null | undefined): string {
  return (s ?? '').replace(/\s+/g, ' ').trim();
}

async function creer(
  d: DonneesPlanning,
  opts: { jours?: IsoDate[]; afficherProvisoires?: boolean } = {},
): Promise<ComponentFixture<PlanningGrille>> {
  const fixture = TestBed.createComponent(PlanningGrille);
  fixture.componentRef.setInput('donnees', d);
  fixture.componentRef.setInput('jours', opts.jours ?? SEMAINE);
  if (opts.afficherProvisoires !== undefined) fixture.componentRef.setInput('afficherProvisoires', opts.afficherProvisoires);
  await fixture.whenStable();
  return fixture;
}

function tous(fixture: ComponentFixture<PlanningGrille>, testid: string, racine?: Element): HTMLElement[] {
  return Array.from((racine ?? (fixture.nativeElement as HTMLElement)).querySelectorAll<HTMLElement>(`[data-testid="${testid}"]`));
}

function un(fixture: ComponentFixture<PlanningGrille>, testid: string, racine?: Element): HTMLElement | null {
  return tous(fixture, testid, racine)[0] ?? null;
}

function ligne(fixture: ComponentFixture<PlanningGrille>, personneId: Id): HTMLElement {
  const l = tous(fixture, 'ligne-personne').find((e) => e.dataset['personneId'] === personneId);
  expect(l, `ligne de ${personneId}`).toBeTruthy();
  return l!;
}

function fmt(n: number): string {
  return String(Math.round(n * 100) / 100).replace('.', ',');
}

describe('PlanningGrille', () => {
  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({ imports: [PlanningGrille] });
  });

  describe('F07-C1 structure : lignes, colonnes, identité', () => {
    it('F07-C1 une ligne par personne et une colonne (en-tête) par jour, dans l\'ordre des jours', async () => {
      const fixture = await creer(donnees());
      expect(tous(fixture, 'ligne-personne').map((l) => l.dataset['personneId'])).toEqual(['p1', 'p2']);
      expect(tous(fixture, 'entete-jour').map((e) => e.dataset['date'])).toEqual(SEMAINE);
      for (const l of tous(fixture, 'ligne-personne')) expect(tous(fixture, 'cellule', l)).toHaveLength(7);
    });

    it('F07-C1 la ligne affiche avatar, nom, profil et compétences de la personne', async () => {
      const fixture = await creer(donnees());
      const l = ligne(fixture, 'p1');
      expect(un(fixture, 'avatar', l)).toBeTruthy();
      expect(norm(un(fixture, 'nom-personne', l)?.textContent)).toBe('Personne p1');
      expect(norm(un(fixture, 'profil-personne', l)?.textContent)).toBe('Développeur front');
      expect(tous(fixture, 'competence-tag', l).map((e) => norm(e.textContent))).toEqual(['Angular', 'TypeScript']);
    });

    it('F07-C1 le nombre de colonnes suit l\'input jours (vue mois : 30 colonnes)', async () => {
      const mois = joursEntre('2026-11-01', '2026-11-30');
      const fixture = await creer(donnees(), { jours: mois });
      expect(tous(fixture, 'entete-jour')).toHaveLength(30);
      expect(tous(fixture, 'cellule', ligne(fixture, 'p1'))).toHaveLength(30);
    });
  });

  describe('F07-C8 aucune personne', () => {
    it('F07-C8 sans personne, affiche le message exact et aucune ligne', async () => {
      const fixture = await creer(donnees({ personnes: [] }));
      expect(norm(un(fixture, 'aucune-personne')?.textContent)).toBe(
        'Aucune personne à planifier. Ajoutez des personnes dans l\'onglet Personnes.',
      );
      expect(tous(fixture, 'ligne-personne')).toHaveLength(0);
    });

    it('F07-C8 avec des personnes, le message est absent', async () => {
      const fixture = await creer(donnees());
      expect(un(fixture, 'aucune-personne')).toBeNull();
    });
  });

  describe('F07-C3 blocs d\'affectation', () => {
    it('F07-C3 un bloc par affectation, avec nom du projet, libellé et « X h/j », positionné sur ses jours', async () => {
      const fixture = await creer(
        donnees({ affectations: [aff('a1', 'p1', 'proj1', '2026-11-24', '2026-11-26', { libelle: 'Pilotage du projet', heuresParJour: 1.5 })] }),
      );
      const blocs = tous(fixture, 'bloc-affectation', ligne(fixture, 'p1'));
      expect(blocs).toHaveLength(1);
      const b = blocs[0];
      expect(b.dataset['affectationId']).toBe('a1');
      expect(b.dataset['debutIndex']).toBe('1');
      expect(b.dataset['finIndex']).toBe('3');
      expect(norm(un(fixture, 'bloc-projet', b)?.textContent)).toBe('Refonte Alpha');
      expect(norm(un(fixture, 'bloc-libelle', b)?.textContent)).toBe('Pilotage du projet');
      expect(norm(un(fixture, 'bloc-heures', b)?.textContent)).toBe('1,5 h/j');
    });

    it('F07-C3 heures entières affichées sans décimale (« 4 h/j ») et libellé absent si null', async () => {
      const fixture = await creer(donnees({ affectations: [aff('a1', 'p1', 'proj1', '2026-11-23', '2026-11-23')] }));
      const b = un(fixture, 'bloc-affectation')!;
      expect(norm(un(fixture, 'bloc-heures', b)?.textContent)).toBe('4 h/j');
      expect(un(fixture, 'bloc-libelle', b)).toBeNull();
    });

    it('F07-C3 les affectations d\'une autre personne ne figurent pas dans la ligne', async () => {
      const fixture = await creer(donnees({ affectations: [aff('a1', 'p2', 'proj1', '2026-11-23', '2026-11-24')] }));
      expect(tous(fixture, 'bloc-affectation', ligne(fixture, 'p1'))).toHaveLength(0);
      expect(tous(fixture, 'bloc-affectation', ligne(fixture, 'p2'))).toHaveLength(1);
    });

    it('F07-C3 deux affectations le même jour sont sur deux pistes distinctes (data-piste différent)', async () => {
      const fixture = await creer(
        donnees({
          affectations: [
            aff('a1', 'p1', 'proj1', '2026-11-23', '2026-11-25'),
            aff('a2', 'p1', 'proj2', '2026-11-25', '2026-11-27'),
            aff('a3', 'p1', 'proj2', '2026-11-28', '2026-11-29'),
          ],
        }),
      );
      const parId = new Map(tous(fixture, 'bloc-affectation', ligne(fixture, 'p1')).map((b) => [b.dataset['affectationId'], b.dataset['piste']]));
      expect(parId.get('a1')).not.toBe(parId.get('a2'));
      expect(parId.get('a3')).toBe(parId.get('a1')); // pas de chevauchement : la piste est réutilisée
    });
  });

  describe('F07 cas limite : affectation qui déborde de la période', () => {
    it('F07 bloc tronqué au bord gauche : indices bornés, classe tronque-avant et indicateur de continuité', async () => {
      const fixture = await creer(donnees({ affectations: [aff('a1', 'p1', 'proj1', '2026-11-16', '2026-11-25')] }));
      const b = un(fixture, 'bloc-affectation')!;
      expect(b.dataset['debutIndex']).toBe('0');
      expect(b.dataset['finIndex']).toBe('2');
      expect(b.classList.contains('tronque-avant')).toBe(true);
      expect(b.classList.contains('tronque-apres')).toBe(false);
      expect(un(fixture, 'continuite-avant', b)).toBeTruthy();
      expect(un(fixture, 'continuite-apres', b)).toBeNull();
    });

    it('F07 bloc tronqué au bord droit : classe tronque-apres et indicateur de continuité', async () => {
      const fixture = await creer(donnees({ affectations: [aff('a1', 'p1', 'proj1', '2026-11-27', '2026-12-10')] }));
      const b = un(fixture, 'bloc-affectation')!;
      expect(b.dataset['debutIndex']).toBe('4');
      expect(b.dataset['finIndex']).toBe('6');
      expect(b.classList.contains('tronque-apres')).toBe(true);
      expect(un(fixture, 'continuite-apres', b)).toBeTruthy();
      expect(un(fixture, 'continuite-avant', b)).toBeNull();
    });

    it('F07 affectation entièrement hors de la période : aucun bloc', async () => {
      const fixture = await creer(donnees({ affectations: [aff('a1', 'p1', 'proj1', '2026-10-01', '2026-10-09')] }));
      expect(tous(fixture, 'bloc-affectation')).toHaveLength(0);
    });
  });

  describe('F07-C4 total « heures planifiées / capacité » et taux', () => {
    it('F07-C4 la ligne affiche planifié confirmé / capacité brute et le taux calculés par capacitePeriode', async () => {
      const d = donnees({
        affectations: [
          aff('a1', 'p1', 'proj1', '2026-11-23', '2026-11-27', { heuresParJour: 3.5 }),
          aff('a2', 'p1', 'proj2', '2026-11-26', '2026-11-27', { heuresParJour: 2 }),
        ],
      });
      const fixture = await creer(d);
      const ctx = { parametres: d.parametres, joursFeries: d.joursFeries, conges: d.conges, affectations: d.affectations };
      const cap = capacitePeriode(d.personnes[0], SEMAINE[0], SEMAINE[6], ctx);
      const l = ligne(fixture, 'p1');
      expect(norm(un(fixture, 'total-ligne', l)?.textContent)).toContain(`${fmt(cap.planifieConfirme)} / ${fmt(cap.capaciteBrute)} h`);
      expect(norm(un(fixture, 'taux-ligne', l)?.textContent)).toContain(`${cap.tauxUtilisation} %`);
    });

    it('F07-C4 le congé approuvé et le jour férié réduisent la capacité affichée (valeur de capacitePeriode)', async () => {
      const conge: Conge = {
        id: 'cg1', personneId: 'p1', type: 'conges_payes', dateDebut: '2026-11-24', dateFin: '2026-11-24',
        heuresParJour: null, statut: 'approuve', note: '', motifRefus: null,
      };
      const d = donnees({ conges: [conge], affectations: [aff('a1', 'p1', 'proj1', '2026-11-23', '2026-11-23', { heuresParJour: 7 })] });
      const fixture = await creer(d);
      const ctx = { parametres: d.parametres, joursFeries: d.joursFeries, conges: d.conges, affectations: d.affectations };
      const cap = capacitePeriode(d.personnes[0], SEMAINE[0], SEMAINE[6], ctx);
      expect(cap.capaciteBrute).toBe(21); // 5 jours ouvrés - férié du 25 - congé du 24 = 3 j x 7 h
      expect(norm(un(fixture, 'total-ligne', ligne(fixture, 'p1'))?.textContent)).toContain(`7 / 21 h`);
      expect(norm(un(fixture, 'taux-ligne', ligne(fixture, 'p1'))?.textContent)).toContain(`${cap.tauxUtilisation} %`);
    });

    it('F07-C4 cas limite : capacité 0 sur la période (aucun jour ouvré) → taux affiché « — »', async () => {
      const fixture = await creer(donnees(), { jours: [SEMAINE[5], SEMAINE[6]] }); // samedi, dimanche
      expect(norm(un(fixture, 'taux-ligne', ligne(fixture, 'p1'))?.textContent)).toContain('—');
    });

    it('F07-C4 le total se limite à la période visible (affectation hors période ignorée)', async () => {
      const d = donnees({ affectations: [aff('a1', 'p1', 'proj1', '2026-11-02', '2026-11-06', { heuresParJour: 7 })] });
      const fixture = await creer(d);
      expect(norm(un(fixture, 'total-ligne', ligne(fixture, 'p1'))?.textContent)).toContain('0 / 28 h');
    });
  });

  describe('F07-C5 marqueurs de logique (jours non ouvrés, férié, congé, aujourd\'hui)', () => {
    it('F07-C5 les jours non ouvrés (samedi, dimanche) portent la classe non-ouvre, en-tête et cellules', async () => {
      const fixture = await creer(donnees());
      const entetes = tous(fixture, 'entete-jour');
      expect(entetes.map((e) => e.classList.contains('non-ouvre'))).toEqual([false, false, false, false, false, true, true]);
      const cellules = tous(fixture, 'cellule', ligne(fixture, 'p1'));
      expect(cellules.map((c) => c.classList.contains('non-ouvre'))).toEqual([false, false, false, false, false, true, true]);
    });

    it('F07-C5 les jours non ouvrés suivent parametres.joursOuvres (mardi retiré)', async () => {
      const d = donnees();
      d.parametres = { ...d.parametres, joursOuvres: [1, 3, 4, 5] };
      const fixture = await creer(d);
      expect(tous(fixture, 'entete-jour')[1].classList.contains('non-ouvre')).toBe(true);
    });

    it('F07-C5 le jour férié expose son libellé dans l\'attribut title de l\'en-tête, et seulement lui', async () => {
      const fixture = await creer(donnees());
      const entetes = tous(fixture, 'entete-jour');
      expect(entetes[2].dataset['date']).toBe('2026-11-25');
      expect(entetes[2].getAttribute('title')).toContain('Fête de test');
      expect(entetes[2].classList.contains('ferie')).toBe(true);
      expect(entetes[1].classList.contains('ferie')).toBe(false);
      expect(entetes[1].getAttribute('title') ?? '').not.toContain('Fête de test');
    });

    it('F07-C5 un congé approuvé est un bloc « Congé » dans la ligne de la personne concernée uniquement', async () => {
      const conge: Conge = {
        id: 'cg1', personneId: 'p1', type: 'conges_payes', dateDebut: '2026-11-26', dateFin: '2026-11-27',
        heuresParJour: null, statut: 'approuve', note: '', motifRefus: null,
      };
      const fixture = await creer(donnees({ conges: [conge] }));
      const blocs = tous(fixture, 'bloc-conge', ligne(fixture, 'p1'));
      expect(blocs).toHaveLength(1);
      expect(norm(blocs[0].textContent)).toContain('Congé');
      expect(tous(fixture, 'bloc-conge', ligne(fixture, 'p2'))).toHaveLength(0);
    });

    it('F07-C5 la colonne du jour (aujourd\'hui) est marquée : classe aujourdhui sur l\'en-tête et les cellules', async () => {
      vi.useFakeTimers({ now: new Date(2026, 10, 26), toFake: ['Date'] });
      try {
        const fixture = await creer(donnees());
        const marques = tous(fixture, 'entete-jour').filter((e) => e.classList.contains('aujourdhui'));
        expect(marques.map((e) => e.dataset['date'])).toEqual([AUJOURDHUI]);
        const cellules = tous(fixture, 'cellule', ligne(fixture, 'p1')).filter((c) => c.classList.contains('aujourdhui'));
        expect(cellules.map((c) => c.dataset['date'])).toEqual([AUJOURDHUI]);
      } finally {
        vi.useRealTimers();
      }
    });

    it('F07-C5 aucune colonne marquée « aujourd\'hui » quand la période n\'inclut pas la date du jour', async () => {
      vi.useFakeTimers({ now: new Date(2026, 10, 26), toFake: ['Date'] });
      try {
        const fixture = await creer(donnees(), { jours: joursEntre('2026-12-07', '2026-12-13') });
        expect(tous(fixture, 'entete-jour').some((e) => e.classList.contains('aujourdhui'))).toBe(false);
      } finally {
        vi.useRealTimers();
      }
    });
  });

  describe('F07-C6 état de charge (data-statut de la ligne)', () => {
    it('F07-C6 surallocation quand le planifié confirmé dépasse la capacité d\'un jour (> 100 %)', async () => {
      const d = donnees({ affectations: [aff('a1', 'p1', 'proj1', '2026-11-23', '2026-11-23', { heuresParJour: 9 })] });
      const fixture = await creer(d);
      expect(ligne(fixture, 'p1').dataset['statut']).toBe('surallocation');
    });

    it(`F07-C6 sous-utilisation quand le taux est inférieur à SEUIL_SOUS_UTILISATION (${SEUIL_SOUS_UTILISATION} %)`, async () => {
      const fixture = await creer(donnees({ affectations: [aff('a1', 'p1', 'proj1', '2026-11-23', '2026-11-23', { heuresParJour: 2 })] }));
      expect(ligne(fixture, 'p1').dataset['statut']).toBe('sous_utilisation');
    });

    it('F07-C6 normal entre le seuil de sous-utilisation et 100 %', async () => {
      const d = donnees({ affectations: [aff('a1', 'p1', 'proj1', '2026-11-23', '2026-11-27', { heuresParJour: 5 })] });
      const fixture = await creer(d);
      expect(ligne(fixture, 'p1').dataset['statut']).toBe('normal'); // 5 h/j sur 7 h/j (≈ 83 % / 71 %)
    });

    it('F07-C6 le statut de chaque ligne est indépendant', async () => {
      const d = donnees({ affectations: [aff('a1', 'p1', 'proj1', '2026-11-23', '2026-11-23', { heuresParJour: 9 })] });
      const fixture = await creer(d);
      expect(ligne(fixture, 'p2').dataset['statut']).toBe('sous_utilisation'); // 0 h planifiée sur capacité > 0
    });
  });

  describe('F10 provisoires', () => {
    const provisoire = aff('ap', 'p1', 'proj2', '2026-11-23', '2026-11-27', { statut: 'provisoire', heuresParJour: 2 });
    const confirmee = aff('ac', 'p1', 'proj1', '2026-11-23', '2026-11-27', { heuresParJour: 5 });

    it('F10-C1 les provisoires ne comptent pas dans le total ni dans le taux, et la ligne affiche « + X h provisoires »', async () => {
      const d = donnees({ affectations: [confirmee, provisoire] });
      const fixture = await creer(d);
      const ctx = { parametres: d.parametres, joursFeries: d.joursFeries, conges: d.conges, affectations: d.affectations };
      const cap = capacitePeriode(d.personnes[0], SEMAINE[0], SEMAINE[6], ctx);
      expect(cap.planifieProvisoire).toBeGreaterThan(0);
      const l = ligne(fixture, 'p1');
      expect(norm(un(fixture, 'total-ligne', l)?.textContent)).toContain(`${fmt(cap.planifieConfirme)} / ${fmt(cap.capaciteBrute)} h`);
      expect(norm(un(fixture, 'taux-ligne', l)?.textContent)).toContain(`${cap.tauxUtilisation} %`);
      expect(norm(un(fixture, 'provisoires-ligne', l)?.textContent)).toBe(`+ ${fmt(cap.planifieProvisoire)} h provisoires`);
    });

    it('F10-C1 cas limite : aucune heure provisoire → pas d\'indication « provisoires »', async () => {
      const fixture = await creer(donnees({ affectations: [confirmee] }));
      expect(un(fixture, 'provisoires-ligne', ligne(fixture, 'p1'))).toBeNull();
    });

    it('F10-C1 cas limite : une personne sans provisoire n\'affiche rien alors qu\'une autre l\'affiche', async () => {
      const fixture = await creer(donnees({ affectations: [provisoire] }));
      expect(un(fixture, 'provisoires-ligne', ligne(fixture, 'p1'))).toBeTruthy();
      expect(un(fixture, 'provisoires-ligne', ligne(fixture, 'p2'))).toBeNull();
    });

    it('F10-C4 le bloc provisoire porte la classe provisoire, le bloc confirmé non', async () => {
      const fixture = await creer(donnees({ affectations: [confirmee, provisoire] }));
      const blocs = tous(fixture, 'bloc-affectation');
      expect(blocs.find((b) => b.dataset['affectationId'] === 'ap')!.classList.contains('provisoire')).toBe(true);
      expect(blocs.find((b) => b.dataset['affectationId'] === 'ac')!.classList.contains('provisoire')).toBe(false);
    });

    it('F10-C3 afficherProvisoires vaut true par défaut : les blocs provisoires sont affichés', async () => {
      const fixture = await creer(donnees({ affectations: [confirmee, provisoire] }));
      expect(tous(fixture, 'bloc-affectation')).toHaveLength(2);
    });

    it('F10-C3 afficherProvisoires=false masque les blocs provisoires et garde les confirmés', async () => {
      const fixture = await creer(donnees({ affectations: [confirmee, provisoire] }), { afficherProvisoires: false });
      expect(tous(fixture, 'bloc-affectation').map((b) => b.dataset['affectationId'])).toEqual(['ac']);
    });

    it('F10-C3 le basculement de l\'input réaffiche les blocs', async () => {
      const fixture = await creer(donnees({ affectations: [confirmee, provisoire] }), { afficherProvisoires: false });
      fixture.componentRef.setInput('afficherProvisoires', true);
      await fixture.whenStable();
      expect(tous(fixture, 'bloc-affectation')).toHaveLength(2);
    });

    it('F10-C2 le menu contextuel d\'un bloc provisoire propose « Confirmer » ; le choix émet confirmerProvisoire avec l\'affectation', async () => {
      const fixture = await creer(donnees({ affectations: [confirmee, provisoire] }));
      const emis: Affectation[] = [];
      fixture.componentInstance.confirmerProvisoire.subscribe((a) => emis.push(a));
      const dialogues: Affectation[] = [];
      fixture.componentInstance.affectationClic.subscribe((e) => dialogues.push(e.affectation));

      const bloc = tous(fixture, 'bloc-affectation').find((b) => b.dataset['affectationId'] === 'ap')!;
      bloc.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 10, clientY: 10 }));
      await fixture.whenStable();
      const items = Array.from(document.body.querySelectorAll<HTMLElement>('[role="menuitem"]'));
      const confirmer = items.find((i) => norm(i.textContent).includes('Confirmer'));
      expect(confirmer, 'entrée de menu « Confirmer »').toBeTruthy();
      confirmer!.click();
      await fixture.whenStable();

      expect(emis.map((a) => a.id)).toEqual(['ap']);
      expect(dialogues).toHaveLength(0); // sans ouvrir le dialogue
    });

    it('F10-C2 cas limite : le menu contextuel d\'un bloc confirmé ne propose pas « Confirmer »', async () => {
      const fixture = await creer(donnees({ affectations: [confirmee] }));
      const emis: Affectation[] = [];
      fixture.componentInstance.confirmerProvisoire.subscribe((a) => emis.push(a));
      const bloc = un(fixture, 'bloc-affectation')!;
      bloc.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 10, clientY: 10 }));
      await fixture.whenStable();
      const items = Array.from(document.body.querySelectorAll<HTMLElement>('[role="menuitem"]'));
      expect(items.some((i) => norm(i.textContent).includes('Confirmer'))).toBe(false);
      expect(emis).toHaveLength(0);
    });
  });

  describe('§6 ter sorties : celluleClic et affectationClic', () => {
    it('F09-C1 (contrat) un clic sur une cellule vide émet celluleClic { personneId, date }', async () => {
      const fixture = await creer(donnees());
      const emis: { personneId: Id; date: IsoDate }[] = [];
      fixture.componentInstance.celluleClic.subscribe((c) => emis.push(c));
      const cellule = tous(fixture, 'cellule', ligne(fixture, 'p2')).find((c) => c.dataset['date'] === '2026-11-27')!;
      cellule.click();
      await fixture.whenStable();
      expect(emis).toEqual([{ personneId: 'p2', date: '2026-11-27' }]);
    });

    it('F09-C4 (contrat) un clic sur un bloc émet affectationClic { affectation, ctrl: false } sans émettre celluleClic', async () => {
      const a = aff('a1', 'p1', 'proj1', '2026-11-24', '2026-11-26');
      const fixture = await creer(donnees({ affectations: [a] }));
      const clics: { affectation: Affectation; ctrl: boolean }[] = [];
      const cellules: unknown[] = [];
      fixture.componentInstance.affectationClic.subscribe((e) => clics.push(e));
      fixture.componentInstance.celluleClic.subscribe((e) => cellules.push(e));
      un(fixture, 'bloc-affectation')!.click();
      await fixture.whenStable();
      expect(clics).toHaveLength(1);
      expect(clics[0].affectation.id).toBe('a1');
      expect(clics[0].ctrl).toBe(false);
      expect(cellules).toHaveLength(0);
    });

    it('F11-C3 (contrat) un clic avec Ctrl sur un bloc émet ctrl: true', async () => {
      const fixture = await creer(donnees({ affectations: [aff('a1', 'p1', 'proj1', '2026-11-24', '2026-11-26')] }));
      const clics: { affectation: Affectation; ctrl: boolean }[] = [];
      fixture.componentInstance.affectationClic.subscribe((e) => clics.push(e));
      un(fixture, 'bloc-affectation')!.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, ctrlKey: true }));
      await fixture.whenStable();
      expect(clics).toHaveLength(1);
      expect(clics[0].ctrl).toBe(true);
    });
  });

  describe('F07-C7 performance', () => {
    it('F07-C7 50 personnes x 31 jours : rendu initial < 1000 ms (hors latence mock)', async () => {
      const jours = joursEntre('2026-12-01', '2026-12-31');
      expect(jours).toHaveLength(31);
      const personnes = Array.from({ length: 50 }, (_, i) => personne(`pp${i}`, { competenceIds: ['c1', 'c2'] }));
      const affectations: Affectation[] = [];
      personnes.forEach((p, i) => {
        for (let k = 0; k < 5; k++) {
          const debut = joursEntre('2026-12-01', '2026-12-31')[(k * 6 + (i % 3)) % 28];
          const fin = joursEntre(debut, '2026-12-31')[Math.min(3, 30)] ?? '2026-12-31';
          affectations.push(aff(`a-${i}-${k}`, p.id, k % 2 ? 'proj1' : 'proj2', debut, fin, {
            heuresParJour: 2 + (k % 3), statut: k === 4 ? 'provisoire' : 'confirmee', libelle: `Tâche ${k}`,
          }));
        }
      });
      const t0 = performance.now();
      const fixture = TestBed.createComponent(PlanningGrille);
      fixture.componentRef.setInput('donnees', donnees({ personnes, affectations, joursFeries: [] }));
      fixture.componentRef.setInput('jours', jours);
      await fixture.whenStable();
      const duree = performance.now() - t0;
      expect(tous(fixture, 'ligne-personne')).toHaveLength(50);
      expect(tous(fixture, 'entete-jour')).toHaveLength(31);
      expect(duree).toBeLessThan(1000);
    });
  });
});
