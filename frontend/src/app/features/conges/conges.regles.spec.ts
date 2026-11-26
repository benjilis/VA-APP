import { ContexteCapacite } from '../../core/capacity';
import { Parametres } from '../../core/domain/parametres.model';
import { Personne } from '../../core/domain/personne.model';
import { Affectation, Conge } from '../../core/domain/planning.model';
import {
  chevaucheUnCongeExistant,
  contientUnJourOuvre,
  dureeConge,
  heuresPlanifieesPendant,
  nombreEnAttente,
} from './conges.regles';

/*
 * API imposée (conges.regles.ts, fonctions pures) :
 *  - chevaucheUnCongeExistant(candidat: { id?: Id; personneId: Id; dateDebut: IsoDate; dateFin: IsoDate }, conges: Conge[]): boolean
 *      (même personne, congés non refusés, hors congé de même id, bornes incluses)
 *  - contientUnJourOuvre(dateDebut: IsoDate, dateFin: IsoDate, parametres: Parametres): boolean   (jours ouvrés des paramètres uniquement)
 *  - dureeConge(conge: Conge, personne: Personne, ctx: ContexteCapacite): number   (heures : jours ouvrés non fériés du lieu × (heuresParJour ?? heures/jour de la personne))
 *  - heuresPlanifieesPendant(conge: Conge, personne: Personne, ctx: ContexteCapacite): number   (Σ h/j des affectations CONFIRMÉES de la personne sur les jours ouvrés du congé)
 *  - nombreEnAttente(conges: Conge[]): number
 */

const parametres: Parametres = { joursOuvres: [1, 2, 3, 4, 5], heuresParJourDefaut: 7, tauxUtilisationCible: 80 };
const personne: Personne = {
  id: 'p1', nom: 'Zoé Test', email: 'zoe@contoso.test', profilId: 'pr', competenceIds: [], equipeId: null, lieuId: 'L1',
  heuresParJour: 7, tauxHoraire: null, type: 'salarie', archive: false,
};
const conge = (o: Partial<Conge>): Conge => ({
  id: 'c', personneId: 'p1', type: 'conges_payes', dateDebut: '2027-03-01', dateFin: '2027-03-03',
  heuresParJour: null, statut: 'en_attente', note: '', motifRefus: null, ...o,
});
const affectation = (o: Partial<Affectation>): Affectation => ({
  id: 'a', personneId: 'p1', projetId: 'pj', phaseId: null, tacheId: null, libelle: null,
  dateDebut: '2027-03-01', dateFin: '2027-03-05', heuresParJour: 4, statut: 'confirmee', note: '', ...o,
});
const ctx = (o: Partial<ContexteCapacite> = {}): ContexteCapacite => ({ parametres, joursFeries: [], conges: [], affectations: [], ...o });

// 2027-03-01 = lundi

describe('F17-C4 chevaucheUnCongeExistant', () => {
  const existant = conge({ id: 'e', dateDebut: '2027-03-10', dateFin: '2027-03-12', statut: 'approuve' });
  const cand = (debut: string, fin: string, o: object = {}) => ({ personneId: 'p1', dateDebut: debut, dateFin: fin, ...o });

  it('F17-C4 détecte un chevauchement partiel', () => {
    expect(chevaucheUnCongeExistant(cand('2027-03-11', '2027-03-15'), [existant])).toBe(true);
  });
  it('F17-C4 les bornes sont incluses (fin = début existant)', () => {
    expect(chevaucheUnCongeExistant(cand('2027-03-08', '2027-03-10'), [existant])).toBe(true);
    expect(chevaucheUnCongeExistant(cand('2027-03-12', '2027-03-14'), [existant])).toBe(true);
  });
  it('F17-C4 pas de chevauchement quand les périodes sont adjacentes', () => {
    expect(chevaucheUnCongeExistant(cand('2027-03-08', '2027-03-09'), [existant])).toBe(false);
    expect(chevaucheUnCongeExistant(cand('2027-03-13', '2027-03-14'), [existant])).toBe(false);
  });
  it('F17-C4 un congé en attente compte aussi', () => {
    expect(chevaucheUnCongeExistant(cand('2027-03-11', '2027-03-11'), [{ ...existant, statut: 'en_attente' }])).toBe(true);
  });
  it('F17-C4 un congé refusé ne compte pas', () => {
    expect(chevaucheUnCongeExistant(cand('2027-03-11', '2027-03-11'), [{ ...existant, statut: 'refuse' }])).toBe(false);
  });
  it("F17-C4 le congé d'une autre personne ne compte pas", () => {
    expect(chevaucheUnCongeExistant(cand('2027-03-11', '2027-03-11'), [{ ...existant, personneId: 'autre' }])).toBe(false);
  });
  it('F17-C4 en modification, le congé lui-même (même id) est ignoré', () => {
    expect(chevaucheUnCongeExistant(cand('2027-03-11', '2027-03-11', { id: 'e' }), [existant])).toBe(false);
  });
  it('F17-C4 aucun congé : pas de chevauchement', () => {
    expect(chevaucheUnCongeExistant(cand('2027-03-11', '2027-03-11'), [])).toBe(false);
  });
});

describe('F17 contientUnJourOuvre (cas limite : aucun jour ouvré)', () => {
  it('F17 samedi-dimanche : aucun jour ouvré', () => {
    expect(contientUnJourOuvre('2027-03-06', '2027-03-07', parametres)).toBe(false);
  });
  it('F17 un seul jour ouvré suffit (vendredi-samedi)', () => {
    expect(contientUnJourOuvre('2027-03-05', '2027-03-06', parametres)).toBe(true);
  });
  it('F17 un jour ouvré unique', () => {
    expect(contientUnJourOuvre('2027-03-01', '2027-03-01', parametres)).toBe(true);
  });
  it('F17 respecte les jours ouvrés des paramètres (samedi ouvré)', () => {
    expect(contientUnJourOuvre('2027-03-06', '2027-03-07', { ...parametres, joursOuvres: [1, 2, 3, 4, 5, 6] })).toBe(true);
  });
});

describe('F17-C1 dureeConge', () => {
  it('F17-C1 journée entière : jours ouvrés × heures/jour de la personne', () => {
    expect(dureeConge(conge({}), personne, ctx())).toBe(21);
  });
  it('F17-C1 congé partiel : jours ouvrés × heures/jour du congé', () => {
    expect(dureeConge(conge({ heuresParJour: 3.5 }), personne, ctx())).toBe(10.5);
  });
  it('F17-C1 les week-ends ne comptent pas', () => {
    expect(dureeConge(conge({ dateDebut: '2027-03-05', dateFin: '2027-03-08' }), personne, ctx())).toBe(14);
  });
  it('F17-C1 un jour férié du lieu ne compte pas', () => {
    const feries = [{ id: 'f', lieuId: 'L1', date: '2027-03-02', libelle: 'Férié' }];
    expect(dureeConge(conge({}), personne, ctx({ joursFeries: feries }))).toBe(14);
  });
  it('F17-C1 période sans jour ouvré : 0 h', () => {
    expect(dureeConge(conge({ dateDebut: '2027-03-06', dateFin: '2027-03-07' }), personne, ctx())).toBe(0);
  });
});

describe('F18-C1 nombreEnAttente', () => {
  it('F18-C1 compte uniquement les congés en attente', () => {
    const l = [conge({ id: '1' }), conge({ id: '2', statut: 'approuve' }), conge({ id: '3' }), conge({ id: '4', statut: 'refuse' })];
    expect(nombreEnAttente(l)).toBe(2);
  });
  it('F18-C1 liste vide : 0', () => {
    expect(nombreEnAttente([])).toBe(0);
  });
  it('F18-C1 aucun en attente : 0 (pas de badge)', () => {
    expect(nombreEnAttente([conge({ statut: 'approuve' })])).toBe(0);
  });
});

describe('F18-C4 heuresPlanifieesPendant', () => {
  it('F18-C4 somme les heures confirmées sur les jours du congé (3 j × 4 h = 12 h)', () => {
    expect(heuresPlanifieesPendant(conge({}), personne, ctx({ affectations: [affectation({})] }))).toBe(12);
  });
  it('F18-C4 additionne plusieurs affectations confirmées', () => {
    const a = [affectation({}), affectation({ id: 'b', heuresParJour: 2 })];
    expect(heuresPlanifieesPendant(conge({}), personne, ctx({ affectations: a }))).toBe(18);
  });
  it('F18-C4 ignore les affectations provisoires', () => {
    const a = [affectation({}), affectation({ id: 'b', statut: 'provisoire', heuresParJour: 6 })];
    expect(heuresPlanifieesPendant(conge({}), personne, ctx({ affectations: a }))).toBe(12);
  });
  it("F18-C4 ignore les affectations d'une autre personne", () => {
    expect(heuresPlanifieesPendant(conge({}), personne, ctx({ affectations: [affectation({ personneId: 'x' })] }))).toBe(0);
  });
  it('F18-C4 ne compte que les jours en commun (affectation du 3 au 5, congé du 1 au 3 : 1 jour)', () => {
    const a = affectation({ dateDebut: '2027-03-03', dateFin: '2027-03-05' });
    expect(heuresPlanifieesPendant(conge({}), personne, ctx({ affectations: [a] }))).toBe(4);
  });
  it('F18-C4 ne compte que les jours ouvrés du congé (vendredi à lundi, affectation sur toute la période)', () => {
    const c = conge({ dateDebut: '2027-03-05', dateFin: '2027-03-08' });
    const a = affectation({ dateDebut: '2027-03-05', dateFin: '2027-03-08' });
    expect(heuresPlanifieesPendant(c, personne, ctx({ affectations: [a] }))).toBe(8);
  });
  it('F18-C4 aucune affectation : 0', () => {
    expect(heuresPlanifieesPendant(conge({}), personne, ctx())).toBe(0);
  });
});
