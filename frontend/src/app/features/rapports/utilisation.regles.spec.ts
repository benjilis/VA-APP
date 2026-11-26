import { CapacitePeriode, ContexteCapacite } from '../../core/capacity';
import { Equipe, Profil } from '../../core/domain/referentiel.model';
import { Affectation } from '../../core/domain/planning.model';
import { Personne } from '../../core/domain/personne.model';
import {
  indicateursGlobaux, lignesParPersonne, periodePredefinie, regrouper, seriesParSemaine, trier,
} from './utilisation.regles';

/*
 * API imposée (features/rapports/utilisation.regles.ts) :
 *  ChoixPeriode = 'semaine' | 'mois' | 'trois_mois'
 *  periodePredefinie(choix, aujourdhui: IsoDate): { debut: IsoDate; fin: IsoDate }
 *    semaine = lundi..dimanche de la semaine courante ; mois = 1er..dernier jour du mois courant ;
 *    trois_mois = aujourdhui .. (aujourdhui + 3 mois - 1 jour).
 *  Indicateurs = { capaciteBrute, capaciteNette, planifieConfirme, planifieProvisoire, tauxUtilisation: number | null, heuresConge }
 *  indicateursGlobaux(periodes: CapacitePeriode[]): Indicateurs   (taux = round(Σ confirmé / Σ brute × 100), null si Σ brute = 0)
 *  LignePersonne = { personne: Personne; periode: CapacitePeriode }
 *  lignesParPersonne(personnes, debut, fin, ctx): LignePersonne[]   (personnes archivées exclues, ordre d'entrée conservé)
 *  Colonne = 'nom' | 'capaciteBrute' | 'capaciteNette' | 'planifieConfirme' | 'planifieProvisoire' | 'tauxUtilisation' | 'heuresConge' | 'statut'
 *  trier(lignes, colonne, sens: 'asc' | 'desc'): LignePersonne[]   (nouveau tableau ; taux null toujours en dernier ; nom et statut en ordre alphabétique fr)
 *  GroupeUtilisation = { cle: string; libelle: string; lignes: LignePersonne[]; sousTotaux: Indicateurs }
 *  regrouper(lignes, par: 'aucun' | 'equipe' | 'profil', { equipes, profils }): GroupeUtilisation[]
 *    'aucun' → un seul groupe (libelle « Toutes les personnes ») ; sinon un groupe par équipe / profil présent, trié par libellé,
 *    « Sans équipe » pour equipeId null.
 *  seriesParSemaine(personnes, debut, fin, ctx): { semaine: IsoDate /* lundi *\/; capaciteNette: number; planifie: number }[]
 *    une entrée par semaine touchée par la période, calculée sur l'intersection semaine ∩ période, personnes actives uniquement ;
 *    planifie = heures planifiées CONFIRMÉES.
 */

const personne = (id: string, extra: Partial<Personne> = {}): Personne => ({
  id, nom: id, email: `${id}@x.test`, profilId: 'pf1', competenceIds: [], equipeId: null, lieuId: null,
  heuresParJour: 7, tauxHoraire: null, type: 'salarie', archive: false, ...extra,
});
const aff = (id: string, personneId: string, dateDebut: string, dateFin: string, heuresParJour: number, statut: 'confirmee' | 'provisoire' = 'confirmee'): Affectation => ({
  id, personneId, projetId: 'prj', phaseId: null, tacheId: null, libelle: null, dateDebut, dateFin, heuresParJour, statut, note: '',
});
const ctx = (affectations: Affectation[]): ContexteCapacite => ({
  parametres: { joursOuvres: [1, 2, 3, 4, 5], heuresParJourDefaut: 7, tauxUtilisationCible: 80 },
  joursFeries: [], conges: [], affectations,
});
const periode = (p: Partial<CapacitePeriode> & { personneId: string }): CapacitePeriode => ({
  jours: [], capaciteBrute: 0, capaciteNette: 0, planifieConfirme: 0, planifieProvisoire: 0, heuresConge: 0,
  tauxUtilisation: null, statut: 'normal', ...p,
});

describe('utilisation.regles', () => {
  describe('periodePredefinie', () => {
    it('F20-C1 « Cette semaine » : du lundi au dimanche de la semaine courante', () => {
      expect(periodePredefinie('semaine', '2026-11-26')).toEqual({ debut: '2026-11-23', fin: '2026-11-29' });
      expect(periodePredefinie('semaine', '2026-11-23')).toEqual({ debut: '2026-11-23', fin: '2026-11-29' });
      expect(periodePredefinie('semaine', '2026-11-29')).toEqual({ debut: '2026-11-23', fin: '2026-11-29' });
    });
    it('F20-C1 « Ce mois » : du 1er au dernier jour du mois (février bissextile inclus)', () => {
      expect(periodePredefinie('mois', '2026-11-26')).toEqual({ debut: '2026-11-01', fin: '2026-11-30' });
      expect(periodePredefinie('mois', '2028-02-10')).toEqual({ debut: '2028-02-01', fin: '2028-02-29' });
    });
    it('F20-C1 « Les 3 prochains mois » : d\'aujourd\'hui à + 3 mois - 1 jour', () => {
      expect(periodePredefinie('trois_mois', '2026-11-26')).toEqual({ debut: '2026-11-26', fin: '2027-02-25' });
    });
  });

  describe('indicateursGlobaux', () => {
    it('F20-C2 additionne les périodes et calcule le taux global', () => {
      const r = indicateursGlobaux([
        periode({ personneId: 'a', capaciteBrute: 35, capaciteNette: 28, planifieConfirme: 20, planifieProvisoire: 5, heuresConge: 7 }),
        periode({ personneId: 'b', capaciteBrute: 25, capaciteNette: 20, planifieConfirme: 10, planifieProvisoire: 0, heuresConge: 0 }),
      ]);
      expect(r).toEqual({ capaciteBrute: 60, capaciteNette: 48, planifieConfirme: 30, planifieProvisoire: 5, tauxUtilisation: 50, heuresConge: 7 });
    });
    it('F20-C2 capacité brute totale 0 : taux null ; liste vide : tout à 0', () => {
      expect(indicateursGlobaux([]).tauxUtilisation).toBeNull();
      expect(indicateursGlobaux([]).capaciteBrute).toBe(0);
      expect(indicateursGlobaux([periode({ personneId: 'a', planifieConfirme: 4 })]).tauxUtilisation).toBeNull();
    });
  });

  describe('lignesParPersonne', () => {
    it('F20-C2 exclut les personnes archivées et calcule la période de chacune', () => {
      const ps = [personne('a'), personne('b', { archive: true }), personne('c', { heuresParJour: 4 })];
      const l = lignesParPersonne(ps, '2026-11-23', '2026-11-27', ctx([aff('x', 'a', '2026-11-23', '2026-11-24', 3)]));
      expect(l.map((x) => x.personne.id)).toEqual(['a', 'c']);
      expect(l[0].periode.capaciteBrute).toBe(35);
      expect(l[0].periode.planifieConfirme).toBe(6);
      expect(l[1].periode.capaciteBrute).toBe(20);
    });
  });

  describe('trier', () => {
    const lignes = [
      { personne: personne('Zoe'), periode: periode({ personneId: 'Zoe', capaciteBrute: 10, tauxUtilisation: 50, statut: 'normal' }) },
      { personne: personne('Éva'), periode: periode({ personneId: 'Éva', capaciteBrute: 30, tauxUtilisation: null, statut: 'surallocation' }) },
      { personne: personne('Bob'), periode: periode({ personneId: 'Bob', capaciteBrute: 20, tauxUtilisation: 90, statut: 'sous_utilisation' }) },
    ];
    const ids = (l: { personne: Personne }[]) => l.map((x) => x.personne.id);

    it('F20-C3 tri par nom (alphabétique français) dans les deux sens, sans modifier l\'entrée', () => {
      const copie = [...lignes];
      expect(ids(trier(lignes, 'nom', 'asc'))).toEqual(['Bob', 'Éva', 'Zoe']);
      expect(ids(trier(lignes, 'nom', 'desc'))).toEqual(['Zoe', 'Éva', 'Bob']);
      expect(lignes).toEqual(copie);
    });
    it('F20-C3 tri numérique par capacité brute', () => {
      expect(ids(trier(lignes, 'capaciteBrute', 'asc'))).toEqual(['Zoe', 'Bob', 'Éva']);
      expect(ids(trier(lignes, 'capaciteBrute', 'desc'))).toEqual(['Éva', 'Bob', 'Zoe']);
    });
    it('F20-C3 taux null toujours en dernier', () => {
      expect(ids(trier(lignes, 'tauxUtilisation', 'asc'))).toEqual(['Zoe', 'Bob', 'Éva']);
      expect(ids(trier(lignes, 'tauxUtilisation', 'desc'))).toEqual(['Bob', 'Zoe', 'Éva']);
    });
    it('F20-C3 tri par statut et par chaque colonne numérique reste une permutation', () => {
      for (const col of ['capaciteNette', 'planifieConfirme', 'planifieProvisoire', 'heuresConge', 'statut'] as const) {
        expect(ids(trier(lignes, col, 'asc')).sort(), col).toEqual(['Bob', 'Zoe', 'Éva'].sort());
      }
    });
  });

  describe('regrouper', () => {
    const equipes: Equipe[] = [{ id: 'e1', nom: 'Produit' }, { id: 'e2', nom: 'Delivery' }];
    const profils: Profil[] = [{ id: 'pf1', nom: 'Dev', competenceIds: [] }, { id: 'pf2', nom: 'Chef de projet', competenceIds: [] }];
    const l = (id: string, extra: Partial<Personne>, p: Partial<CapacitePeriode>) => ({ personne: personne(id, extra), periode: periode({ personneId: id, ...p }) });
    const lignes = [
      l('a', { equipeId: 'e1', profilId: 'pf1' }, { capaciteBrute: 10, planifieConfirme: 5 }),
      l('b', { equipeId: 'e2', profilId: 'pf2' }, { capaciteBrute: 20, planifieConfirme: 10 }),
      l('c', { equipeId: 'e1', profilId: 'pf2' }, { capaciteBrute: 30, planifieConfirme: 3 }),
      l('d', { equipeId: null, profilId: 'pf1' }, { capaciteBrute: 40, planifieConfirme: 4 }),
    ];

    it('F20-C3 « aucun » renvoie un seul groupe contenant toutes les lignes', () => {
      const g = regrouper(lignes, 'aucun', { equipes, profils });
      expect(g).toHaveLength(1);
      expect(g[0].lignes).toHaveLength(4);
      expect(g[0].sousTotaux.capaciteBrute).toBe(100);
    });
    it('F20-C3 regroupement par équipe : groupes triés par libellé, « Sans équipe » pour les non rattachés, sous-totaux par groupe', () => {
      const g = regrouper(lignes, 'equipe', { equipes, profils });
      expect(g.map((x) => x.libelle)).toEqual(['Delivery', 'Produit', 'Sans équipe']);
      const produit = g.find((x) => x.libelle === 'Produit')!;
      expect(produit.lignes.map((x) => x.personne.id)).toEqual(['a', 'c']);
      expect(produit.sousTotaux).toMatchObject({ capaciteBrute: 40, planifieConfirme: 8, tauxUtilisation: 20 });
    });
    it('F20-C3 / F23-C9 regroupement par profil', () => {
      const g = regrouper(lignes, 'profil', { equipes, profils });
      expect(g.map((x) => x.libelle)).toEqual(['Chef de projet', 'Dev']);
      expect(g.find((x) => x.libelle === 'Dev')!.sousTotaux).toMatchObject({ capaciteBrute: 50, planifieConfirme: 9 });
    });
    it('F20-C3 un groupe sans capacité a un taux null (liste vide : aucun groupe pour equipe)', () => {
      expect(regrouper([], 'equipe', { equipes, profils })).toEqual([]);
    });
  });

  describe('seriesParSemaine', () => {
    const personnes = [personne('a'), personne('arch', { archive: true })];
    const affectations = [
      aff('x1', 'a', '2026-11-23', '2026-11-27', 2),
      aff('x2', 'a', '2026-12-01', '2026-12-02', 4),
      aff('x3', 'a', '2026-11-24', '2026-11-24', 5, 'provisoire'),
      aff('x4', 'arch', '2026-11-23', '2026-11-27', 6),
    ];

    it('F20-C4 une entrée par semaine : capacité nette et heures planifiées confirmées', () => {
      const s = seriesParSemaine(personnes, '2026-11-23', '2026-12-06', ctx(affectations));
      expect(s.map((x) => x.semaine)).toEqual(['2026-11-23', '2026-11-30']);
      expect(s[0].capaciteNette).toBeCloseTo(28);
      expect(s[0].planifie).toBe(10);
      expect(s[1].capaciteNette).toBeCloseTo(28);
      expect(s[1].planifie).toBe(8);
    });
    it('F20-C4 les semaines partielles sont limitées à la période', () => {
      const s = seriesParSemaine(personnes, '2026-11-25', '2026-12-02', ctx(affectations));
      expect(s.map((x) => x.semaine)).toEqual(['2026-11-23', '2026-11-30']);
      expect(s[0].capaciteNette).toBeCloseTo(16.8);
      expect(s[0].planifie).toBe(6);
      expect(s[1].capaciteNette).toBeCloseTo(16.8);
      expect(s[1].planifie).toBe(8);
    });
    it('F20-C4 une période d\'un seul week-end donne une semaine à 0', () => {
      const s = seriesParSemaine(personnes, '2026-11-28', '2026-11-29', ctx(affectations));
      expect(s).toEqual([{ semaine: '2026-11-23', capaciteNette: 0, planifie: 0 }]);
    });
  });
});
