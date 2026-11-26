import { describe, expect, it } from 'vitest';
import { ContexteCapacite } from '../../../../../core/capacity';
import { Parametres } from '../../../../../core/domain/parametres.model';
import { Personne } from '../../../../../core/domain/personne.model';
import { Affectation, SaisieTemps } from '../../../../../core/domain/planning.model';
import { Jalon, Projet, StatutJalon, StatutTache, Tache } from '../../../../../core/domain/projet.model';
import { contenuRapport } from './rapport-hebdo.regles';

const AUJOURDHUI = '2026-11-26'; // jeudi ; lundi de la semaine : 2026-11-23
const SEMAINE = '2026-11-23';
const PARAMS: Parametres = { joursOuvres: [1, 2, 3, 4, 5], heuresParJourDefaut: 7, tauxUtilisationCible: 80 };
const ALICE: Personne = {
  id: 'alice', nom: 'Alice', email: 'a@example.test', profilId: 'pr1', competenceIds: [], equipeId: null, lieuId: null,
  heuresParJour: 7, tauxHoraire: 50, type: 'salarie', archive: false,
};
let seq = 0;
function tache(nom: string, statut: StatutTache, dateDebut: string, dateFin: string, over: Partial<Tache> = {}): Tache {
  seq++;
  return { id: `t${seq}`, projetId: 'p1', phaseId: null, nom, personneId: null, dateDebut, dateFin, heuresEstimees: 8, statut, predecesseurIds: [], ...over };
}
function jalon(nom: string, date: string, statut: StatutJalon = 'a_venir', over: Partial<Jalon> = {}): Jalon {
  seq++;
  return { id: `j${seq}`, projetId: 'p1', nom, date, statut, ...over };
}
function affectation(over: Partial<Affectation>): Affectation {
  seq++;
  return {
    id: `a${seq}`, personneId: 'alice', projetId: 'p1', phaseId: null, tacheId: null, libelle: null,
    dateDebut: '2026-11-23', dateFin: '2026-11-27', heuresParJour: 4, statut: 'confirmee', note: '', ...over,
  };
}
function saisie(date: string, heures: number, over: Partial<SaisieTemps> = {}): SaisieTemps {
  seq++;
  return { id: `s${seq}`, personneId: 'alice', projetId: 'p1', affectationId: null, date, heures, ...over };
}
function projet(over: Partial<Projet> = {}): Projet {
  return {
    id: 'p1', nom: 'Projet', client: 'Client', couleur: '#0B7A75', chefDeProjetId: null, statut: 'confirme',
    dateDebut: '2026-11-02', dateFin: '2026-12-18', typeBudget: 'heures', budget: 100, facturable: true, description: '', ...over,
  };
}
const ctx = (a: Affectation[]): ContexteCapacite => ({ parametres: PARAMS, joursFeries: [], conges: [], affectations: a });

const TERMINEE = tache('Finie cette semaine', 'terminee', '2026-11-16', '2026-11-24');
const ANCIENNE = tache('Finie avant', 'terminee', '2026-11-02', '2026-11-10');
const EN_COURS = tache('En cours', 'en_cours', '2026-11-20', '2026-12-04');
const EN_COURS_HORS = tache('En cours hors semaine', 'en_cours', '2026-10-01', '2026-10-15');
const A_FAIRE = tache('À faire', 'a_faire', '2026-11-24', '2026-11-25');
const AUTRE_PROJET = tache('Autre projet', 'terminee', '2026-11-23', '2026-11-24', { projetId: 'autre' });
const TACHES = [TERMINEE, ANCIENNE, EN_COURS, EN_COURS_HORS, A_FAIRE, AUTRE_PROJET];

const J_PROCHE = jalon('Proche', '2026-12-03');
const J_LIMITE = jalon('Limite +14', '2026-12-10');
const J_LOIN = jalon('Trop loin +15', '2026-12-11');
const J_AUJ = jalon('Aujourd\'hui', AUJOURDHUI);
const J_RETARD = jalon('En retard', '2026-11-20');
const J_ATTEINT = jalon('Atteint', '2026-11-10', 'atteint');
const J_MANQUE = jalon('Manqué', '2026-11-12', 'manque');
const J_AUTRE = jalon('Autre projet', '2026-12-01', 'a_venir', { projetId: 'autre' });
const JALONS = [J_LOIN, J_PROCHE, J_LIMITE, J_AUJ, J_RETARD, J_ATTEINT, J_MANQUE, J_AUTRE];

const AFFS = [
  affectation({}),
  affectation({ statut: 'provisoire', dateDebut: '2026-11-23', dateFin: '2026-11-23' }),
  affectation({ projetId: 'autre' }),
];
const SAIS = [
  saisie('2026-11-24', 5),
  saisie('2026-11-26', 3),
  saisie('2026-11-18', 4),
  saisie('2026-11-27', 2), // futur : exclu du réalisé
  saisie('2026-11-24', 9, { projetId: 'autre' }),
];

function contenu(p: Projet = projet(), semaine = SEMAINE) {
  return contenuRapport(p, semaine, TACHES, JALONS, AFFS, SAIS, [ALICE], ctx(AFFS), AUJOURDHUI);
}

describe('contenuRapport', () => {
  it('F22-C1 tâches terminées : celles du projet dont la fin tombe dans la semaine choisie', () => {
    expect(contenu().tachesTerminees.map((t) => t.nom)).toEqual(['Finie cette semaine']);
  });

  it('F22-C1 tâches en cours : statut « en cours » dont la période recoupe la semaine', () => {
    expect(contenu().tachesEnCours.map((t) => t.nom)).toEqual(['En cours']);
  });

  it('F22-C1 jalons à venir : « a_venir » de aujourd\'hui à aujourd\'hui + 14 jours inclus, triés par date', () => {
    expect(contenu().jalonsAVenir.map((j) => j.nom)).toEqual(['Aujourd\'hui', 'Proche', 'Limite +14']);
  });

  it('F22-C1 jalons en retard : « a_venir » dont la date est passée (atteints et manqués exclus)', () => {
    expect(contenu().jalonsEnRetard.map((j) => j.nom)).toEqual(['En retard']);
  });

  it('F22-C1 % du budget consommé (type heures) = réalisé à date / budget, arrondi (12 h / 100 h → 12)', () => {
    expect(contenu().pourcentageBudgetConsomme).toBe(12);
  });

  it('F22-C1 % du budget consommé (type montant) = réalisé en DEVISE / budget (12 h x 50 / 1000 → 60)', () => {
    expect(contenu(projet({ typeBudget: 'montant', budget: 1000 })).pourcentageBudgetConsomme).toBe(60);
  });

  it('F22-C1 cas limite : sans budget, pourcentageBudgetConsomme est null', () => {
    expect(contenu(projet({ typeBudget: 'aucun', budget: 0 })).pourcentageBudgetConsomme).toBeNull();
  });

  it('F22-C1 heures planifiées (confirmées, 5 j x 4 h = 20) vs réalisées (saisies de la semaine, 5 + 3 = 8)', () => {
    const c = contenu();
    expect(c.heuresPlanifiees).toBe(20);
    expect(c.heuresRealisees).toBe(8);
  });

  it('F22-C1 le rapport est calculé pour la semaine choisie (semaine précédente : saisie du 18/11 seule)', () => {
    const c = contenu(projet(), '2026-11-16');
    expect(c.semaine).toBe('2026-11-16');
    expect(c.heuresRealisees).toBe(4);
    expect(c.heuresPlanifiees).toBe(0);
    expect(c.tachesTerminees).toEqual([]);
  });

  it('F22 cas limite : sans aucune donnée, tout est vide et vide = true', () => {
    const c = contenuRapport(projet(), SEMAINE, [], [], [], [], [ALICE], ctx([]), AUJOURDHUI);
    expect(c.tachesTerminees).toEqual([]);
    expect(c.tachesEnCours).toEqual([]);
    expect(c.jalonsAVenir).toEqual([]);
    expect(c.jalonsEnRetard).toEqual([]);
    expect(c.heuresPlanifiees).toBe(0);
    expect(c.heuresRealisees).toBe(0);
    expect(c.vide).toBe(true);
  });

  it('F22 vide = false dès qu\'une section ou une heure est renseignée', () => {
    expect(contenu().vide).toBe(false);
  });
});
